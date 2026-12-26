'use strict';
// Fase 10 · programma reale (server + SQLite + Chromium), solo dati sintetici (ui90_seed).
// 1. Importare un risultato SENZA orario utilizzabile (motore v93: NESSUNA_PROPOSTA / IMPOSSIBILE con turno manuale;
//    motore precedente: «A_CON_MANCANZE_EMERGENZA» con griglia vuota) non modifica l'orario presente: nessuna scelta
//    «sostituisci/mantieni», nessun backup d'import, finestra con il motivo e cosa fare. Dopo la riapertura del
//    programma l'orario salvato è identico.
// 2. Un risultato PARZIALE con turni effettivi resta importabile.
// 3. «R» nella griglia = riposo deciso: nel file per Colab è una riga bloccata con riposo_esplicito.
// 4. Un turno inserito a mano non conforme compare nel «Controllo prima di Colab» con persona, giorno, fascia e regola,
//    e il file non si crea «comunque».
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'esiti93-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred){for(let i=0;i<100;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Dato non persistito in SQLite');}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],dialogs=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(p,'si',dialogs);p.setDefaultTimeout(20000);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV93Outcome&&window.GOPV92Coverage&&window.GOPVWeek);await p.waitForTimeout(4200);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');
 const id='solver-2026-12-07-test93';
 await p.evaluate(id=>{(D.ui_v66??={}).solver_by_week??={};D.ui_v66.solver_by_week[D.week_start]={input_id:id,identity_map:{names:{P00001:'ROSSI ANNA',P00002:'BIANCHI LUCA'}}};setMod();},id);
 const before=await p.evaluate(()=>JSON.stringify(D.entries));
 await saved(d=>JSON.stringify(d.entries)===before&&d.week_start==='2026-12-07');
 const backupsBefore=fs.existsSync(path.join(root,'GestioneOrariPV'))?JSON.stringify(fs.readdirSync(path.join(root,'GestioneOrariPV'),{recursive:true}).filter(f=>/backup/i.test(f)).sort()):'';
 const base={week_start:'2026-12-07',solver_input_id:id,solver_engine_version:'v80_COPERTURA_REPARTI'};
 const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],empty=()=>Object.fromEntries(days.map(d=>[d,[{nome:'P00001',tipo:'riposo',e1:'',u1:''},{nome:'P00002',tipo:'riposo',e1:'',u1:''}]]));
 const cases=[
  ['nessuna_proposta.json',{...base,solver_status:'UNKNOWN',solver_solution_mode:'NESSUNA_PROPOSTA',turni:empty(),esito_v93:{codice:'NESSUNA_PROPOSTA',importabile:false,
    messaggio:'Nessun orario trovato entro il tempo disponibile. Non e\' dimostrato che manchino persone.',conflitti_turni_manuali:[],persone_con_turno:0,ore_assegnate:0}},/Nessun orario trovato nel tempo disponibile/,/Non significa che manchino persone/],
  ['emergenza_vecchio_motore.json',{...base,solver_status:'PARTIAL',solver_solution_mode:'A_CON_MANCANZE_EMERGENZA',turni:empty()},/Nessun orario trovato/,/griglia vuota/],
  ['impossibile_manuale.json',{...base,solver_status:'INPUT_ERROR',solver_solution_mode:'IMPOSSIBILE',turni:empty(),esito_v93:{codice:'IMPOSSIBILE',importabile:false,
    messaggio:'Uno o piu\' turni inseriti a mano non rispettano una regola.',conflitti_turni_manuali:[{persona:'BIANCHI LUCA',giorno:'MAR',fascia:'MAR 09:00-12:00 / 14:00-17:00',regola:'spezzato con totale fino a 6 h'}]}},/Turni inseriti a mano da correggere/,/BIANCHI LUCA[\s\S]*MAR 09:00-12:00 \/ 14:00-17:00[\s\S]*spezzato con totale fino a 6 h/],
 ];
 for(const [name,raw,title,body] of cases){
  await p.evaluate(()=>v66ImportColabResult());
  await p.locator('#v711-solver-native-input').setInputFiles({name,buffer:Buffer.from(JSON.stringify(raw)),mimeType:'application/json'});
  const dlg=p.locator('dialog.gopv93-dlg[open]');await dlg.waitFor();const txt=await dlg.innerText();
  a.match(txt,title);a.match(txt,body);a.match(txt,/L'orario presente non è stato modificato/);
  a.equal(await p.locator('#gopv82-import-mode').count(),0,'nessuna scelta sostituisci/mantieni');
  await dlg.locator('[data-close]').click();
  a.equal(await p.evaluate(()=>JSON.stringify(D.entries)),before,name+': orario invariato');
  console.log(`PASS ${name}: finestra «${txt.split('\n')[0]}», orario invariato, nessuna scelta di importazione`);
 }
 const backupsAfter=fs.existsSync(path.join(root,'GestioneOrariPV'))?JSON.stringify(fs.readdirSync(path.join(root,'GestioneOrariPV'),{recursive:true}).filter(f=>/backup/i.test(f)).sort()):'';
 a.equal(backupsAfter,backupsBefore,'nessun backup «prima dell\'importazione» creato');
 await p.reload();await ready();
 a.equal(await p.evaluate(()=>JSON.stringify(D.entries)),before,'dopo la riapertura l\'orario è identico');
 a.equal(JSON.stringify(stored().entries),before,'orario salvato in SQLite identico');
 console.log('PASS riapertura del programma: orario identico in memoria e nel database');

 // 2. un PARZIALE con turni effettivi resta importabile
 const part=await p.evaluate(id=>{const t=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(d=>[d,[]]));t.LUN=[{nome:'P00001',e1:'09:00',u1:'15:00',tipo:'turno'}];
  const raw={week_start:D.week_start,solver_input_id:id,solver_engine_version:'v80_COPERTURA_REPARTI',solver_status:'PARTIAL',solver_solution_mode:'A_CON_MANCANZE',turni:t,
   esito_v93:{codice:'PARZIALE',importabile:true,messaggio:'Orario parziale con turni effettivi e mancanze dichiarate.',conflitti_turni_manuali:[]}};
  return {guard:GOPV93Outcome.guard(raw),sum:GOPV93Outcome.summary(raw),applied:_schApplyTurni(raw,'replace'),row:(D.entries.LUN||[]).find(r=>r.dipendente==='ROSSI ANNA')};},id);
 a.equal(part.guard,true);a.equal(part.applied,true);a.equal(part.row.e1,'09:00');a.equal(part.row.u1,'15:00');a.match(part.sum,/PARZIALE: 1 persone/);
 console.log('PASS risultato PARZIALE con turni effettivi: importato (ROSSI ANNA LUN 09:00-15:00)');

 // 3. «R» = riposo deciso nel file per Colab
 const rest=await p.evaluate(()=>{GOPVWeek.writeCell(D,'GRIGI MARCO','MER',GOPVWeek.parse('R'));const pl=GOPV92Coverage.dryRunPayload().payload;
  return {lk:(pl.turni_manual_locked?.MER||[]).filter(r=>r.nome==='GRIGI MARCO'),edit:GOPVWeek.editText(GOPVWeek.rowFor(D,'MER','GRIGI MARCO'))};});
 a.equal(rest.lk.length,1,'riga bloccata per Colab');a.equal(rest.lk[0].riposo_esplicito,true);a.equal(rest.lk[0].tipo,'riposo');a.equal(rest.edit,'R');
 console.log('PASS «R» nella griglia: nel file per Colab GRIGI MARCO MER è un riposo bloccato (riposo_esplicito)');

 // 4. turno manuale non conforme nel controllo prima di Colab
 // v97 (D-311): uno spezzato corto scritto a mano è una decisione del direttore: avviso, non blocca il file per Colab.
 const warn=await p.evaluate(()=>{GOPVWeek.writeCell(D,'BIANCHI LUCA','MAR',GOPVWeek.parse('9-12 14-17'));const pl=GOPV92Coverage.dryRunPayload().payload;const lev=GOPV92Feasibility.analyzeLevels(pl);
  return {manuali:lev.problemi.filter(x=>x.manuale).length,avvisi:lev.avvisi_manuali.filter(x=>x.persona==='BIANCHI LUCA').map(x=>x.tipo)};});
 a.equal(warn.manuali,0,'nessun blocco per una regola organizzativa');a.ok(warn.avvisi.includes('SPEZZATO_SOTTO_6H'),'avviso registrato: '+JSON.stringify(warn));
 console.log('PASS turno a mano 9-12 14-17 (spezzato fino a 6 h): avviso, nessun blocco, Colab distribuisce le altre ore');
 // Limite di legge: più di 6 h di fila senza pausa resta bloccante, con la regola spiegata.
 await p.evaluate(()=>{GOPVWeek.writeCell(D,'BIANCHI LUCA','MAR',GOPVWeek.parse('9-16'));GOPV92Coverage.openCheck({onContinue:()=>{window.__went93=true;}});});
 const chk=p.locator('dialog.gopv92-dlg[open]');await chk.waitFor();const ct=await chk.innerText();
 a.match(ct,/Turno inserito a mano non conforme · BIANCHI LUCA · MAR 09:00-16:00/);a.match(ct,/oltre 6 h/);
 a.equal(await chk.locator('[data-manual-block]').count(),1);a.equal(await chk.locator('[data-go]').count(),0,'niente «Crea il file comunque»');
 console.log('PASS controllo prima di Colab: BIANCHI LUCA MAR 09:00-16:00 (oltre 6 h senza pausa, limite di legge) bloccato con la regola');
 a.deepEqual(errors,[],'nessun errore JavaScript');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
