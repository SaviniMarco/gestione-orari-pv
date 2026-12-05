'use strict';
// Fase 2: B2 backup protetto a ogni versione, B4 setup unico, B5 parser unico, B6 ore full-time,
// B7 versione unica, C1 porta stabile, C2 giorno locale, C7 impostazioni in whitelist.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{DatabaseSync}=require('node:sqlite');
const V=require('../app/version'),P=require('../app/productivity86'),R=require('../app/realtime85');
const appDir=path.join(__dirname,'..','app');
// B7
a.match(V.version,/^\d+\.\d+\.\d+$/);
const scan=f=>fs.readFileSync(f,'utf8');
for(const f of fs.readdirSync(appDir).filter(x=>/\.(js|css|html)$/.test(x)))a.doesNotMatch(scan(path.join(appDir,f)),/Gestione Orari PV \d+\.\d+\.\d+/,'versione scritta a mano in '+f);
a.match(scan(path.join(__dirname,'..','setup','desktop.iss')),/AppVersion=\{#AppVersion\}/);
a.match(scan(path.join(__dirname,'..','..','.github','workflows','desktop-windows.yml')),/\/DAppVersion=/);
a.equal(V.runtime.sha256,'63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088');
console.log('PASS B7: versione '+V.version+' solo in version.js (server, interfaccia, setup)');
// B4
const iss=scan(path.join(__dirname,'..','setup','desktop.iss'));
for(const needle of ['GestioneOrariPV-versioni','deletekey','UninstallSilent','MB_DEFBUTTON2','PrepareToInstall','StopEngine'])a.ok(iss.includes(needle),'desktop.iss: manca '+needle);
a.doesNotMatch(iss,/DelTree\(ExpandConstant\('\{localappdata\}\\GestioneOrariPV'\)/,'cancellazione dati senza conferma');
for(const f of ['installer.js','install-core.js','uninstaller.js','0_INSTALLA_SU_PC.cmd','1_APRI_PROGRAMMA.cmd'])a.equal(fs.existsSync(path.join(__dirname,'..',f)),false,f+' ancora presente');
a.doesNotMatch(scan(path.join(appDir,'server.js')),/0_INSTALLA_SU_PC|4_DISINSTALLA/);
console.log('PASS B4: un solo setup (Inno), rimozione del vecchio canale ZIP, dati cancellabili solo con due conferme');
// B5
for(const [raw,exp] of [['1.420',1420],['1.234,56',1234.56],['1420',1420],['12,5',12.5]])a.equal(R.parse(raw,'itMoney'),exp,raw);
for(const raw of ['8,6','8.6','1 234,5','abc','',null])a.deepEqual(Object.is(R.parse(raw),P.numeric(raw))||(Number.isNaN(R.parse(raw))&&Number.isNaN(P.numeric(raw))),true,'parser diversi su '+raw);
console.log('PASS B5: un solo riconoscimento numerico; "1.420" nei ricavi vale 1420 €');
// B6
a.equal(P.fullTimeHours({}),40);a.equal(P.fullTimeHours({ore_full_time:38}),38);a.equal(P.fullTimeHours({ore_full_time:'abc'}),40);a.equal(P.fullTimeHours({ore_full_time:500}),40);
a.equal(P.budgetHours({fte:10,vacation:16,overtime:4},40),388);a.equal(P.budgetHours({fte:10,vacation:16,overtime:4},38),368);
a.equal(P.contractHours({fte:24}),24);a.equal(P.contractHours({ore_sett:30}),30);a.equal(P.contractHours({}),0);
const html=scan(path.join(appDir,'index.html'));a.equal((html.match(/\*40\b|\/40\b/g)||[]).length,0,'40 ore scritto a mano in index.html');
console.log('PASS B6: ore full-time da un solo riferimento (default 40, configurabile, valori assurdi ignorati)');
// Presidio realizzabile ≤ persone presenti; fabbisogno teorico può superarle (carenza evidenziabile); monte ore conservato.
{const people=Array.from({length:10},(_,i)=>'P'+i),slots=[{key:'LUN|10:00',duration:1,cap:10,people,minimum:2},{key:'LUN|11:00',duration:1,cap:10,people,minimum:2}];
 const budgets=Object.fromEntries(people.map(p=>[p,8]));
 const base=R.allocate(slots.map(s=>({...s,weight:1})),40,2);a.ok(Object.values(base.values).every(v=>v<=10+1e-9),'stimato oltre le persone');
 const st=P.staffed(slots,budgets,{...base,requested:40});a.ok(Object.values(st.values).every(v=>v<=10+1e-9));a.ok(st.distributed<=20+1e-9,'una persona non sta in due fasce insieme');
 const teor=R.allocate(slots.map(s=>({...s,weight:1,cap:Math.max(2,40/s.duration)})),40,2);a.equal(teor.values['LUN|10:00'],20);a.ok(teor.values['LUN|10:00']>10,'il fabbisogno teorico può superare le persone (carenza)');
 a.ok(Math.abs(teor.distributed-40)<1e-9,'monte ore teorico conservato');a.equal(Math.round(st.distributed),20);
 console.log('PASS presidio: 10 persone → stimato ≤ 10; fabbisogno teorico 20 (carenza 10); 20 h non distribuibili su 40 segnalabili');}
// Server: B2, C1, C2, C7
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fase2-'));const data=path.join(root,'GestioneOrariPV','data');fs.mkdirSync(data,{recursive:true});fs.mkdirSync(path.join(root,'Documents'));
const state={week_start:'2026-01-05',entries:{LUN:[]},turni_db:{'PERSONA TEST':{fte:30}}};
let db=new DatabaseSync(path.join(data,'gestione_orari.db'));db.exec('CREATE TABLE app_state(id INTEGER PRIMARY KEY,payload TEXT NOT NULL,app_version TEXT NOT NULL,schema_version INTEGER NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);');
db.prepare('INSERT INTO app_state VALUES (1,?,?,9,?)').run(JSON.stringify(state),'88.1.0','2026-12-01T10:00:00Z');
db.prepare("INSERT INTO settings VALUES('backup_pre_v86','\"vecchio.db\"','2026-11-01')").run();db.close(); // un vecchio aggiornamento non deve impedire il nuovo backup
const start=()=>{const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root,HOME:root},stdio:'ignore'});return srv;};
const info=async()=>{for(let i=0;i<150;i++){try{return JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));}catch{}await new Promise(r=>setTimeout(r,40));}throw Error('server non avviato');};
const api=(inf,p,body={})=>fetch('http://127.0.0.1:'+inf.port+'/api/'+p,{method:'POST',headers:{'Content-Type':'application/json','X-GOPV-Token':inf.token},body:JSON.stringify(body)}).then(async r=>({status:r.status,data:await r.json()}));
(async()=>{
 let srv=start(),inf=await info();
 const st=(await api(inf,'status')).data;a.match(path.basename(st.migrationBackup),/^PROTETTO_da_88\.1\.0_a_/);
 const copy=new DatabaseSync(st.migrationBackup,{readOnly:true});a.deepEqual(JSON.parse(copy.prepare('SELECT payload FROM app_state').get().payload),state);copy.close();
 console.log('PASS B2: backup protetto 88.1.0 → '+V.version+' anche dopo un precedente backup pre-v86');
 // C7
 a.equal((await api(inf,'settings/set',{key:'drive_backup_path',value:'C:/qualsiasi'})).status,400);
 a.equal((await api(inf,'settings/set',{key:'backup_retention',value:2})).status,400);
 a.equal((await api(inf,'settings/set',{key:'backup_retention',value:45})).status,200);
 a.equal((await api(inf,'settings/get',{key:'backup_retention'})).data.value,45);
 a.equal((await api(inf,'settings/get',{key:'state_revision'})).status,400);
 console.log('PASS C7: impostazioni modificabili solo da elenco chiuso e con valori validi');
 // C2: il backup giornaliero registra il giorno locale
 const today=new Date(),local=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 db=new DatabaseSync(path.join(data,'gestione_orari.db'),{readOnly:true});a.equal(JSON.parse(db.prepare("SELECT value FROM settings WHERE key='last_daily_backup_day'").get().value),local);db.close();
 console.log('PASS C2: backup giornaliero datato con il giorno locale ('+local+')');
 // /api/shutdown (usato dal setup) chiude in modo ordinato e rilascia il lock
 a.equal((await api(inf,'shutdown')).status,200);await new Promise(r=>srv.once('exit',r));
 a.equal(fs.existsSync(path.join(root,'GestioneOrariPV','server.json')),false);a.equal(fs.existsSync(path.join(root,'GestioneOrariPV','server.lock')),false);
 console.log('PASS chiusura ordinata del motore richiesta dal setup');
 // C1: porta occupata → porta temporanea, ma la preferita non cambia
 const net=require('net'),blocker=net.createServer().listen(43178,'127.0.0.1');await new Promise(r=>blocker.once('listening',r)).catch(()=>{});
 srv=start();inf=await info();a.notEqual(inf.port,43178);await api(inf,'shutdown');await new Promise(r=>srv.once('exit',r));blocker.close();
 srv=start();inf=await info();a.equal(inf.port,43178,'la porta predefinita deve tornare disponibile');await api(inf,'shutdown');await new Promise(r=>srv.once('exit',r));
 console.log('PASS C1: porta occupata gestita senza cambiare in modo permanente l’indirizzo del programma');
 // B2: secondo avvio con la stessa versione non crea copie protette aggiuntive
 const prot=fs.readdirSync(path.join(root,'GestioneOrariPV','backups')).filter(x=>x.startsWith('PROTETTO_'));a.equal(prot.length,1);
 console.log('PASS B2: una sola copia protetta per aggiornamento');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
