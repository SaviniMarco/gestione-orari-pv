'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),{spawn}=require('child_process'),{DatabaseSync}=require('node:sqlite');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'orari-test-'));fs.mkdirSync(path.join(root,'Documents'));const env={...process.env,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root};
let proc,info,passed=0;const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function start(){proc=spawn(process.execPath,['--no-warnings',path.resolve('app/server.js')],{env,stdio:['ignore','pipe','pipe']});proc.stderr.on('data',c=>process.stderr.write(c));for(let i=0;i<60;i++){try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV/server.json')));return;}catch{await pause(50);}}throw Error('avvio non riuscito');}
async function stop(){const p=proc;await new Promise(r=>{p.once('exit',r);p.kill('SIGTERM');});}
let revision=null;
async function api(url,body={},token=info.token){const r=await fetch('http://127.0.0.1:'+info.port+url,{method:'POST',headers:{'Content-Type':'application/json','X-GOPV-Token':token},body:JSON.stringify(url==='/api/state/save'?{expectedRevision:revision,...body}:body)});const data=await r.json().catch(()=>null);if(r.ok&&(url==='/api/state/load'||url==='/api/state/save'))revision=data?.revision??null;return {status:r.status,data};}
function ok(name){passed++;console.log('PASS '+name);}
(async()=>{try{
 await start();let r=await api('/api/status');assert.equal(r.data.appVersion,require('../app/version').version);ok('Avvio API locale');
 r=await api('/api/status',{},'bad');assert.equal(r.status,403);ok('Richiesta non autenticata respinta');
 const st={_schema_version:9,week_start:'2026-09-28',entries:{LUN:[{dipendente:'TEST UNO',e1:'09:00',u1:'13:00'}]},turni_db:{'TEST UNO':{employee_id:'001',matricola:'001',fte:20}},week_archive:{'2026-09-21':{entries:{LUN:[]}}},ferie_annuali:{2026:{'TEST UNO':{'2026-10-01':{tipo:'ferie',ore:4}}}}};
 r=await api('/api/state/save',{payload:JSON.stringify(st),reason:'manual'});assert.equal(r.status,200);ok('Salvataggio completo');
 r=await api('/api/state/load');assert.deepEqual(JSON.parse(r.data.payload),st);ok('Rilettura identica');
 r=await api('/api/status');assert.equal(r.data.weekCount,2);assert.equal(r.data.employeeCount,1);assert.equal(r.data.calendarCount,1);ok('Indici coerenti');
 const invalid=structuredClone(st);invalid.turni_db['TEST DUE']={employee_id:'001'};r=await api('/api/state/save',{payload:JSON.stringify(invalid)});assert.equal(r.status,200);assert(r.data.warning);r=await api('/api/state/load');assert.deepEqual(JSON.parse(r.data.payload),invalid);r=await api('/api/status');assert.equal(r.data.employeeCount,2);await api('/api/state/save',{payload:JSON.stringify(st)});ok('Matricole duplicate: entrambe le persone salvate, avviso visibile');
 r=await api('/api/state/save',{payload:'null'});assert.equal(r.status,500);ok('Stato nullo respinto');
 r=await api('/api/backup/create',{reason:'test',includeDrive:false});assert.equal(r.status,200);const backup=r.data.localTarget;assert(fs.existsSync(backup));const b=new DatabaseSync(backup,{readOnly:true});assert.equal(b.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.deepEqual(JSON.parse(b.prepare('SELECT payload FROM app_state').get().payload),st);b.close();ok('Backup leggibile e integro');
 const del=structuredClone(st);del.week_archive={};await api('/api/state/save',{payload:JSON.stringify(del)});r=await api('/api/status');assert.equal(r.data.weekCount,1);ok('Rimozione archivio riflessa negli indici');
 r=await api('/api/path/open',{key:'db'});assert.equal(r.data.ok,false);ok('Apertura cartelle protetta da chiavi non valide');
 r=await api('/api/export/save',{fileName:'test.json',text:'{"a":1}'});assert.equal(fs.readFileSync(r.data.path,'utf8'),'{"a":1}');ok('Export salvato');const r2=await api('/api/export/save',{fileName:'test.json',text:'{"a":2}'});assert.notEqual(r.data.path,r2.data.path);ok('Export successivo non sovrascrive il precedente');
 await stop();await start();r=await api('/api/state/load');assert.deepEqual(JSON.parse(r.data.payload),del);ok('Dati mantenuti dopo riavvio');
 const revisionA=r.data.revision,revisionB=(await api('/api/state/load')).data.revision;assert(revisionA);
 const a={...del,note:'A: nuove ore'}, bDraft={...del,note:'B: bozza da conservare'};
 const saveA=await api('/api/state/save',{payload:JSON.stringify(a),expectedRevision:revisionA});
 assert.equal(saveA.status,200);assert.notEqual(saveA.data.revision,revisionA);
 for(const reason of ['autosave','manual','pubblicata']){
  const saveB=await api('/api/state/save',{payload:JSON.stringify(bDraft),reason,expectedRevision:revisionB});
  assert.equal(saveB.status,409);assert.match(saveB.data.error,/Copia locale di recupero:/);
 }
 const recovery=path.join(root,'GestioneOrariPV','recovery');const drafts=fs.readdirSync(recovery);
 assert.equal(drafts.length,1);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(recovery,drafts[0]),'utf8')),bDraft);
 r=await api('/api/state/load');assert.deepEqual(JSON.parse(r.data.payload),a);
 assert.equal((await api('/api/state/save',{payload:JSON.stringify(bDraft),expectedRevision:undefined})).status,400);
 assert.equal((await api('/api/state/save',{payload:JSON.stringify(a),expectedRevision:revisionB})).data.revision,saveA.data.revision);
 r=await api('/api/state/save',{payload:JSON.stringify({...a,note:'B: modifica dopo il ricaricamento'})});
 assert.equal(r.status,200);ok('Due finestre: dati aggiornati intatti, bozza in conflitto salvata una volta, ripresa dopo ricaricamento');
 const model=await fetch('http://127.0.0.1:'+info.port+'/Modello_Dipendenti.xlsx');
 assert.equal(model.status,200);assert.match(model.headers.get('content-type'),/spreadsheetml/);
 assert.deepEqual(Buffer.from(await model.arrayBuffer()),fs.readFileSync('app/Modello_Dipendenti.xlsx'));
 const prev=JSON.parse((await api('/api/state/load')).data.payload),{inspect,stage}=require('../app/people82');
 const store={...prev,gruppi_presidio:[{nome:'CASSA',righe:1}]};
 const report=inspect(store,{people:[{row:2,values:['00042','Rossi','Niccolò','24,5','CASSA','Flessibile','Sì']}],shifts:[]});
 assert.deepEqual(report.errors,[]);
 const next=stage(store,report);
 const preImport=await api('/api/backup/create',{reason:'prima_import_dipendenti_excel',includeDrive:false});
 const copy=new DatabaseSync(preImport.data.localTarget,{readOnly:true});
 assert.deepEqual(JSON.parse(copy.prepare('SELECT payload FROM app_state').get().payload),prev);copy.close();
 assert.equal((await api('/api/state/save',{payload:JSON.stringify(next),reason:'import_dipendenti_excel'})).status,200);
 await stop();await start();r=await api('/api/state/load');
 assert.equal(JSON.parse(r.data.payload).turni_db['Rossi Niccolò'].matricola,'00042');
 const employees=new DatabaseSync(path.join(root,'GestioneOrariPV/data/gestione_orari.db'),{readOnly:true});
 assert.equal(employees.prepare("SELECT matricola FROM employees WHERE display_name = ?").get('Rossi Niccolò')?.matricola,'00042');
 employees.close();
 ok('Modello scaricabile, backup precedente e anagrafica Excel persistita in SQLite dopo riavvio');
 const db=new DatabaseSync(path.join(root,'GestioneOrariPV/data/gestione_orari.db'),{readOnly:true});assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();ok('Integrità database dopo riavvio');
 console.log('TOTAL '+passed+' test database/API');
 }finally{if(proc&&proc.exitCode===null)await stop();fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
