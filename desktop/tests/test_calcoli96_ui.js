'use strict';
// Collaudo reale 95.0.0 · punti 7, 8, 9 e 39 nel programma reale (server + SQLite + Chromium), solo dati sintetici.
// Scenario del collaudo: due file per Colab della stessa settimana con dati identici; il risultato del PRIMO si importa
// direttamente dallo ZIP dopo la seconda esportazione. Poi: ZIP corrotto, altra settimana, calcolo non registrato,
// dati cambiati (assenza: bloccato; turni a mano: autorizzazione), salvataggio fallito (tutto com'era), backup prima
// dell'import, soluzioni A/B, risultato parziale, recupero di un calcolo 95.0.0, riavvio del programma.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const Zip=require('../app/jszip.min');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'calcoli96-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const dataDir=path.join(root,'GestioneOrariPV');
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,what){for(let i=0;i<150;i++){try{if(await pred())return;}catch{}await delay(100);}throw Error('Condizione non raggiunta: '+what);}
function backups(){return fs.readdirSync(root,{recursive:true}).filter(f=>/GestioneOrariPV_.*\.db$/.test(path.basename(String(f)))).length;}
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function solution(input,extra={}){
 const turni=Object.fromEntries(DAYS.map((d,i)=>[d,input.dipendenti.map((e,k)=>(k+i)%7<5?{nome:e.nome,e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',gruppo:e.gruppo_presidio||''}:{nome:e.nome,tipo:'riposo'})]));
 return {week_start:input.week_start,solver_input_id:input.solver_input_id,solver_engine_version:'v80_COPERTURA_REPARTI',solver_engine_build:'v99.7',solver_status:'FEASIBLE',solver_solution_mode:'A_COMPLETA',
  esito_v93:{codice:'COMPLETO',importabile:true,messaggio:'Orario completo.',persone_con_turno:input.dipendenti.length,ore_assegnate:400,scoperture:{fasce_sotto_minimo_negozio:0},primo_orario_completo_s:28.2,tempo_totale_s:300},
  monitoraggio_v96:{modalita:'bilanciata',arresto:{motivo:'nessun miglioramento significativo da 180 s',t:300},prima_soluzione_completa:{t:28.2,indicatori:{fabbisogno_pct:71}},finale:{t:300,indicatori:{fabbisogno_pct:78}},miglioramenti:12},
  turni,...extra};
}
async function zip(files){const z=new Zip();for(const [k,v] of Object.entries(files))z.file(k,typeof v==='string'?v:JSON.stringify(v));return z.generateAsync({type:'nodebuffer'});}
const unified=(input,sols)=>({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-07T17:00:00',scelta:'A',soluzioni:sols});

(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[],dialogs=[];let reply=true;
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR',e.stack?.slice(0,600));});p.on('dialog',d=>{dialogs.push(d.message());reply?d.accept():d.dismiss();});require('./_dialoghi').auto(p,m=>{dialogs.push(m);return reply;});p.setDefaultTimeout(20000);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__);await p.waitForTimeout(1500);
  await p.evaluate(()=>{const o=window.alert;window.__msgs=[];window.alert=m=>{window.__msgs.push(String(m));return o(m);};});};
 const msgs=async()=>p.evaluate(()=>window.__msgs.splice(0));
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');await p.waitForTimeout(1200);
 const importFile=async(name,buffer)=>{await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name,buffer,mimeType:name.endsWith('.zip')?'application/zip':'application/json'});await p.waitForTimeout(700);};
 const grid=()=>p.evaluate(()=>JSON.stringify(D.entries));

 // --- due esportazioni con gli stessi dati (come nel collaudo) ---
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path,'primo file');await p.waitForTimeout(1200);
 dialogs.length=0;const e2=await p.evaluate(async()=>await _schExportJSON());a.ok(e2?.path&&e2.path!==e1.path,'secondo file creato');
 a.match(dialogs.join('|'),/stessi dati/,'doppione segnalato prima di creare il secondo file');
 const in1=JSON.parse(fs.readFileSync(e1.path,'utf8')),in2=JSON.parse(fs.readFileSync(e2.path,'utf8'));
 a.notEqual(in1.solver_input_id,in2.solver_input_id);a.equal(in1.app_version,await p.evaluate(()=>GOPVVersion.version),'versione reale del programma nel file (non più v74)');
 a.equal(in1.config.arresto_v96.modalita,'bilanciata');a.equal(in1.versioni_v96.motore_atteso,'v99.7');
 const runs=await p.evaluate(()=>Object.keys(D.ui_v66.solver_runs96));a.deepEqual(runs.sort(),[in1.solver_input_id,in2.solver_input_id].sort());
 await until(()=>Object.keys(stored().ui_v66?.solver_runs96||{}).length===2,'registro salvato in SQLite');
 console.log('PASS due file della stessa settimana: entrambi registrati con mappa e impronta, doppione segnalato, versioni reali nel file');

 // --- ZIP corrotto / altra settimana / calcolo non registrato / motore incompatibile: nessun turno modificato ---
 const g0=await grid(),db0=JSON.stringify(stored().entries),bk0=backups();
 await importFile('risultato_rotto.zip',Buffer.from('PK\u0003\u0004 non è uno zip'));
 a.match((await msgs()).join('|'),/Importazione non riuscita|non leggibile/);
 const other=unified({...in1,week_start:'2026-12-14'},{A:{...solution(in1),week_start:'2026-12-14'}});
 await importFile('altra.zip',await zip({'pianificazione_unificata.json':other}));a.match((await msgs()).join('|'),/settimana 2026-12-14/);
 const foreign={...in1,solver_input_id:'solver-2026-12-07-altropc'};
 await importFile('estraneo.zip',await zip({'pianificazione_unificata.json':unified(foreign,{A:solution(foreign)})}));a.match((await msgs()).join('|'),/non risulta creato da questo programma/);
 await importFile('vecchio.zip',await zip({'pianificazione_unificata.json':unified(in1,{A:{...solution(in1),solver_engine_version:'v79_VECCHIO'}})}));a.match((await msgs()).join("|"),/incompatibile|non compatibile/);
 a.equal(await grid(),g0);a.equal(JSON.stringify(stored().entries),db0);a.equal(backups(),bk0,'nessun backup per un import respinto');
 console.log('PASS ZIP corrotto, altra settimana, calcolo non registrato, motore incompatibile: respinti, griglia e database invariati');

 // --- salvataggio fallito: tutto com'era ---
 const zip1=await zip({'risultato_2026-12-07/pianificazione_unificata.json':unified(in1,{A:solution(in1),B:{...solution(in1),solver_solution_mode:'B_STRAORDINARIO_EQUO'}}),'risultato_2026-12-07/solver_report.pdf':'%PDF-'});
 await p.evaluate(()=>{window.__realSave=GOPVDesktop.saveState;});
 await importFile('risultato_1.zip',zip1);
 await p.getByRole('button',{name:/Applica A/}).waitFor();
 await p.evaluate(()=>{const real=window.__realSave;window.__saveFail=true;window.GOPVDesktop=Object.freeze({...GOPVDesktop,saveState:(t,reason)=>reason==='import_solver'&&window.__saveFail?Promise.reject(Error('disco pieno (simulato)')):real(t,reason)});});
 await p.getByRole('button',{name:/Applica A/}).click();
 await p.locator('#gopv82-import-mode').waitFor();await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(async()=>(await p.evaluate(()=>window.__msgs.join('|'))).includes('Nessun turno modificato'),'messaggio di salvataggio fallito');
 a.equal(await grid(),g0,'griglia in memoria identica a prima');a.equal(JSON.stringify(stored().entries),db0,'database invariato');
 a.equal(await p.evaluate(id=>D.ui_v66.solver_runs96[id].status,in1.solver_input_id),'disponibile','risultato letto ma non importato');
 a.ok(backups()>bk0,'backup automatico creato prima di applicare');
 await msgs();await p.evaluate(()=>{window.__saveFail=false;});
 console.log('PASS salvataggio fallito: griglia in memoria e database identici a prima; backup creato prima di applicare');

 // --- P0 del collaudo: risultato del PRIMO calcolo, dopo la seconda esportazione, direttamente dallo ZIP (soluzione B) ---
 await importFile('risultato_1.zip',zip1);
 await p.getByRole('button',{name:/Applica B/}).click();
 await p.locator('#gopv82-import-mode').waitFor();await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[in1.solver_input_id]?.status==='importato','import salvato');
 const st=stored();a.notEqual(JSON.stringify(st.entries),db0,'orario importato');a.equal(st.ui_v66.solver_runs96[in1.solver_input_id].choice,'B');
 a.ok(Object.values(st.entries).flat().some(r=>r.generated_by_solver&&r.e1==='09:00'),'turni del risultato nella griglia');
 a.ok(Object.keys(st.turni_db).every(n=>!/^P\d{5}$/.test(n))&&Object.values(st.entries).flat().every(r=>!/^P\d{5}$/.test(r.dipendente||'')),'nomi ripristinati con la mappa del calcolo');
 console.log('PASS risultato del primo calcolo importato dallo ZIP dopo una seconda esportazione (soluzione B scelta), nomi corretti');

 // --- storico: stati e dettagli ---
 await p.evaluate(()=>v66ShowColab?.()||switchTab('colab'));await p.waitForTimeout(800);
 const hist=await p.locator('[data-v96="storico"]').innerText();
 a.match(hist,/Importato \(soluzione B\)/);a.match(hist,/Dati cambiati dopo il calcolo/);// la griglia ora contiene il risultato importatoa.doesNotMatch(hist,/In attesa|in esecuzione/i);
 a.match(await p.locator('[data-v96="versioni"]').innerText(),/motore v99\.6/);
 await p.locator(`tr[data-run="${in1.solver_input_id}"] button`).click();const det=await p.locator('dialog.gopv96-dlg').innerText();
 a.match(det,/Mappa dei nomi\s+conservata/);a.match(det,/fabbisogno 71% → 78%/);a.match(det,/Bilanciata/);await p.locator('dialog.gopv96-dlg [data-close]').click();
 console.log('PASS storico: importato / dati cambiati dopo il calcolo, nessun «in attesa»; dettaglio con versioni, mappa e miglioramento');

 // --- dati cambiati dopo il calcolo: turni a mano → autorizzazione; assenza → bloccato ---
 const zip2=await zip({'pianificazione_unificata.json':unified(in2,{A:{...solution(in2),esito_v93:{...solution(in2).esito_v93,codice:'PARZIALE'}}})});
 await p.evaluate(()=>{const r=D.entries.LUN.find(x=>x.dipendente&&!x.generated_by_solver)||D.entries.LUN[0];r.generated_by_solver=false;r.e1='10:00';r.u1='12:00';setMod();});
 reply=false;dialogs.length=0;const g1=await grid();
 await importFile('risultato_2.zip',zip2);
 a.match(dialogs.join('|'),/Turni inseriti o modificati a mano/);a.equal(await grid(),g1);a.equal(await p.locator('text=Applica A').count(),0);
 reply=true;dialogs.length=0;await importFile('risultato_2.zip',zip2);await p.getByRole('button',{name:/Applica A/}).click();
 const mode=p.locator('#gopv82-import-mode');await mode.waitFor();await p.getByRole('button',{name:'Conserva modifiche manuali'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[in2.solver_input_id]?.status==='importato','import autorizzato');
 a.equal(dialogs.filter(x=>/Turni inseriti/.test(x)).length,1,'autorizzazione chiesta una volta, controllo ripetuto prima del salvataggio');
 a.equal(stored().ui_v66.solver_runs96[in1.solver_input_id].status,'sostituito');
 await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0];const y='2026';D.ferie_annuali[y]??={};D.ferie_annuali[y][n]={...(D.ferie_annuali[y][n]||{}),'2026-12-09':{tipo:'ferie',stato:'approvata'}};setMod();});
 const g2=await grid();await importFile('risultato_1.zip',zip1);
 a.match((await msgs()).join('|'),/Ferie, assenze e indisponibilità/);a.equal(await grid(),g2);
 console.log('PASS dati cambiati: turni a mano → autorizzazione esplicita (risultato parziale importato), nuova assenza → bloccato con spiegazione');

 // --- recupero di un calcolo creato con la 95.0.0 (nessuna mappa propria) ---
 await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0];delete D.ferie_annuali['2026'][n]['2026-12-09'];setMod();});
 // Come nella 95.0.0: due file (3 e 4) senza registro; la mappa resta solo per l'ultimo (4), il 3 non ne ha una propria.
 const legacy=await p.evaluate(async()=>await _schExportJSON());await p.waitForTimeout(300);const legacy4=await p.evaluate(async()=>await _schExportJSON());
 const in3=JSON.parse(fs.readFileSync(legacy.path,'utf8')),in4=JSON.parse(fs.readFileSync(legacy4.path,'utf8'));
 await p.evaluate(ids=>{for(const id of ids){const r=D.ui_v66.solver_runs96[id];delete D.ui_v66.solver_runs96[id];D.ui_v66.solver_history84[id]={week:r.week,exported_at:r.created_at,input_path:r.input_path,status:'In attesa'};}setMod();},[in3.solver_input_id,in4.solver_input_id]);
 a.equal(await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].input_id),in4.solver_input_id);
 const zip3=await zip({'pianificazione_unificata.json':unified(in3,{A:solution(in3)})});
 await importFile('risultato_3.zip',zip3);await p.waitForTimeout(1500);a.match((await msgs()).join('|'),/Crea il file per Colab/);a.equal(await p.locator('text=Applica A').count(),0);
 dialogs.length=0;await p.evaluate(async()=>await _schExportJSON());// stessi dati: nuovo file come «riferimento»
 await importFile('risultato_3.zip',zip3);await p.getByRole('button',{name:/Applica A/}).waitFor();
 a.equal(await p.evaluate(id=>D.ui_v66.solver_runs96[id]?.recuperato?.da?.length>0,in3.solver_input_id),true,'calcolo 95.0.0 recuperato dal confronto dei file');
 await p.locator('#_sol-overlay').getByRole('button',{name:'Annulla'}).click();
 console.log('PASS calcolo 95.0.0 senza mappa: spiegazione, poi recuperato confrontando l’input con un file nuovo identico');

 // --- riavvio del programma: registro e stati conservati ---
 await until(()=>stored().ui_v66?.solver_runs96?.[in3.solver_input_id]?.recuperato,'recupero salvato');
 await p.reload();await ready();
 const after=await p.evaluate(ids=>ids.map(id=>D.ui_v66.solver_runs96[id]?.status),[in1.solver_input_id,in2.solver_input_id]);
 a.deepEqual(after,['sostituito','importato']);
 console.log('ERRORS',JSON.stringify(errors));a.deepEqual(errors,[]);
 console.log('PASS riavvio: registro dei calcoli e stati conservati nel database');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
