'use strict';
// Revisione straordinaria 17/12 · anomalie 01–03 nel programma reale (server + SQLite + Chromium), solo dati sintetici.
// 02: importato il calcolo della settimana 1 con straordinari, poi quello della settimana 2: gli straordinari della 1
//     restano (per settimana, id calcolo, soluzione) e il controllo ore della settimana 1 li usa ancora.
// 03: «Cancella settimana» (Backup e ripristino › Zona pericolosa) toglie anche gli straordinari del calcolo che aveva
//     prodotto i turni; dopo, il controllo chiede solo le ore di contratto.
// 01: settimana pubblicata che ADESSO ha violazioni bloccanti: stato «da ricontrollare» e CSV Zucchetti bloccato.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rs-ui-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const dataDir=path.join(root,'GestioneOrariPV');
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,what,n=200){for(let i=0;i<n;i++){try{if(await pred())return;}catch{}await delay(100);}throw Error('Condizione non raggiunta: '+what);}
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],W1='2026-12-07',W2='2026-12-14';
function solution(input,ot){
 const turni=Object.fromEntries(DAYS.map((d,i)=>[d,input.dipendenti.map((e,k)=>(k+i)%7<5?{nome:e.nome,e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',gruppo:e.gruppo_presidio||''}:{nome:e.nome,tipo:'riposo'})]));
 return {week_start:input.week_start,solver_input_id:input.solver_input_id,solver_engine_version:'v80_COPERTURA_REPARTI',solver_engine_build:'v99.8',solver_status:'FEASIBLE',solver_solution_mode:'A_COMPLETA',
  esito_v93:{codice:'COMPLETO',importabile:true,messaggio:'Orario completo.',persone_con_turno:input.dipendenti.length,ore_assegnate:400,scoperture:{fasce_sotto_minimo_negozio:0},primo_orario_completo_s:28.2,tempo_totale_s:300},
  straordinario_per_dipendente_h:ot,turni};
}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR',e.stack?.slice(0,600));});p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(30000);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__);await p.waitForTimeout(1500);
  await p.evaluate(()=>{const o=window.alert;window.__msgs=[];window.alert=m=>{window.__msgs.push(String(m));return o(m);};});};
 const msgs=async()=>p.evaluate(()=>window.__msgs.splice(0));
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');await p.waitForTimeout(1200);
 const importFile=async(name,obj)=>{await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name,buffer:Buffer.from(JSON.stringify(obj)),mimeType:'application/json'});
  const md=p.locator('#gopv82-import-mode');try{await md.waitFor({timeout:8000});await p.getByRole('button',{name:'Sostituisci tutto'}).click();}catch(_){}await p.waitForTimeout(900);};
 const openWeek=async w=>{await p.evaluate(w=>{document.getElementById('wkstart').value=w;window.onWkChange();},w);await p.waitForTimeout(800);};

 // ── 02: due settimane importate una dopo l'altra ──
 a.equal(await p.evaluate(()=>D.week_start),W1);
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path);const in1=JSON.parse(fs.readFileSync(e1.path,'utf8'));
 const who=in1.dipendenti[0].nome;
 await importFile('risultato_w1.json',solution(in1,{[who]:1}));
 const real=await p.evaluate(()=>Object.keys(D.straordinari_v375||{}));a.deepEqual(real,[W1],'mappa per settimana scritta all’importazione: '+JSON.stringify(await msgs()));
 const person=await p.evaluate(w=>Object.keys(D.straordinari_v375[w].per_dipendente)[0],W1);
 a.equal(await p.evaluate(w=>D.straordinari_v375[w].input_id,W1),in1.solver_input_id,'id del calcolo salvato');
 await until(()=>stored().straordinari_v375?.[W1]?.per_dipendente?.[person]===1,'straordinari della settimana 1 in SQLite');
 await openWeek(W2);a.equal(await p.evaluate(()=>D.week_start),W2);
 const e2=await p.evaluate(async()=>await _schExportJSON());const in2=JSON.parse(fs.readFileSync(e2.path,'utf8'));
 await importFile('risultato_w2.json',solution(in2,{}));
 await until(()=>stored().last_solver_import_v70?.week_start===W2,'import della settimana 2 salvato');
 let s=stored();a.equal(s.straordinari_v375?.[W1]?.per_dipendente?.[person],1,'02: gli straordinari della settimana 1 restano dopo l’import della 2');
 a.ok(s.straordinari_v375?.[W2],'02: la settimana 2 ha la sua voce');
 await openWeek(W1);
 const due=await p.evaluate(n=>GOPVWeekAudit.forState(D).auditSchedule().due?.[n],person);
 a.equal(due?.straordinario_autorizzato_h,1,'02: il controllo della settimana 1 usa ancora lo straordinario autorizzato');
 console.log('PASS 02 straordinari Colab per settimana: importare la settimana 2 non cambia quelli della settimana 1 (SQLite e controllo)');

 // ── RS-10: salvataggio preliminare fallito = operazione distruttiva annullata; salvataggio finale fallito = tutto com'era ──
 await p.evaluate(()=>gopvShowBackup());await p.locator('[data-ux04="zona"]').waitFor();
 const zona=async()=>{await p.evaluate(()=>{document.querySelector('[data-ux04="zona"]').open=true;});await p.locator('select[data-b97="cw"]').selectOption(W1);await p.locator('input[data-b97="cwtxt"]').fill('07/12/2026');};
 const before10=await p.evaluate(()=>JSON.stringify(D)),db10=JSON.stringify(stored());
 await p.evaluate(()=>{window.__realSave=window.gopvSaveNow;window.gopvSaveNow=async()=>null;});
 await zona();await p.locator('[data-u="b97clear"]').click();await p.locator('.b97-danger [role="alert"]').waitFor();
 a.match(await p.locator('.b97-danger [role="alert"]').innerText(),/salvataggio preliminare nel database non è riuscito/);
 a.equal(await p.evaluate(()=>JSON.stringify(D)),before10,'RS-10: dati in finestra invariati');a.equal(JSON.stringify(stored()),db10,'RS-10: database invariato');
 // primo salvataggio (preliminare) riuscito, quello finale no: la finestra torna com'era
 await p.evaluate(()=>{let n=0;window.gopvSaveNow=async r=>++n===1?window.__realSave(r):null;});
 await zona();await p.locator('[data-u="b97clear"]').click();
 await p.waitForFunction(()=>/annullata: i dati sono come prima/.test(document.querySelector('.b97-danger [role="alert"]')?.textContent||''));
 a.equal(await p.evaluate(()=>JSON.stringify(D.straordinari_v375)),JSON.stringify(JSON.parse(before10).straordinari_v375),'RS-10: modifica annullata in finestra');
 a.ok(await p.evaluate(w=>!!D.week_archive?.[w]||D.week_start===w,W1),'RS-10: la settimana c’è ancora');
 a.equal(await p.evaluate(()=>GOPVDesktop.hasUnsaved()),false,'RS-10: nessuna copia di recupero con la modifica non confermata');
 await p.evaluate(()=>{window.gopvSaveNow=window.__realSave;});
 a.ok(stored().straordinari_v375?.[W1],'RS-10: database con la settimana intatta');
 console.log('PASS RS-10 Cancella settimana: salvataggio preliminare fallito = niente cambiato; salvataggio finale fallito = tutto come prima');

 // ── 03: Cancella settimana dalla Zona pericolosa ──
 await p.evaluate(()=>gopvShowBackup());await p.locator('[data-ux04="zona"]').waitFor();
 await p.evaluate(()=>{document.querySelector('[data-ux04="zona"]').open=true;});
 await p.locator('select[data-b97="cw"]').selectOption(W1);
 await p.locator('input[data-b97="cwtxt"]').fill('07/12/2026');
 await p.locator('[data-u="b97clear"]').click();
 await until(()=>!stored().straordinari_v375?.[W1],'03: straordinari del calcolo tolti con la settimana',400);
 await p.waitForLoadState('load');await ready();
 s=stored();a.equal(s.straordinari_v375?.[W1],undefined);a.ok(s.straordinari_v375?.[W2],'03: le altre settimane restano');
 const due2=await p.evaluate(n=>GOPVWeekAudit.forState(D).auditSchedule().due?.[n],person);
 a.equal(due2?.straordinario_autorizzato_h,undefined,'03: dopo la cancellazione nessuno straordinario del vecchio calcolo');
 console.log('PASS 03 Cancella settimana toglie gli straordinari del calcolo precedente; le altre settimane restano');

 // ── 01: pubblicata ma con violazioni bloccanti adesso ──
 await openWeek(W2);
 const ok0=await p.evaluate(()=>GOPVWeekAudit.forState(D).auditSchedule().ok);
 if(ok0)await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0];for(const g of ['LUN','MAR','MER','GIO','VEN','SAB','DOM'])for(const r of D.entries[g]||[])if(r.dipendente===n){r.e1='06:00';r.u1='23:30';}});
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='pubblicata';D.week_status='pubblicata';});
 const ph=await p.evaluate(()=>{const r=GOPVWeeks.phase(D,null,{});return {review:r.review,short:r.short,txt:GOPVWeeks.stateText(D,D.week_start,r.code)};});
 a.equal(ph.review,true,'01: stato da ricontrollare');a.match(ph.short,/Pubblicata · da ricontrollare/);a.match(ph.txt,/da ricontrollare/);
 await p.evaluate(()=>esportaZucchetti(true));await p.waitForTimeout(800);
 a.match((await msgs()).join('|'),/bloccata: la settimana è pubblicata ma va ricontrollata/,'01: CSV Zucchetti bloccato');
 const csv=fs.readdirSync(root,{recursive:true}).filter(f=>/zucchetti_presenze_.*\.csv$/.test(path.basename(String(f))));a.equal(csv.length,0,'01: nessun CSV finale scritto');
 console.log('PASS 01 pubblicata con violazioni attuali: «Pubblicata · da ricontrollare» e CSV Zucchetti bloccato');

 // ── RS-11: ore di assenza al motore = ore del controllo finale (part time 24 h su 4 giorni, ferie 8 h → 6 h) ──
 await openWeek(W2);
 const pt=await p.evaluate(w=>{const n=Object.keys(D.turni_db)[1];Object.assign(D.turni_db[n],{fte:24,giorni_lav_contratto:4});
  const day='2026-12-16';D.ferie_annuali=D.ferie_annuali||{};D.ferie_annuali['2026']=D.ferie_annuali['2026']||{};
  D.ferie_annuali['2026'][n]={...(D.ferie_annuali['2026'][n]||{}),[day]:{tipo:'ferie',ore:8,stato:'approvato'}};return n;},W2);
 const audit11=await p.evaluate(n=>GOPVWeekAudit.forState(D).auditSchedule().due?.[n]?.assenze_giorni,pt);
 a.ok(audit11&&Math.abs(audit11.MER-6)<1e-6,'RS-11: il controllo vale 6 h il giorno di ferie: '+JSON.stringify(audit11));
 const e11=await p.evaluate(async()=>await _schExportJSON());const in11=JSON.parse(fs.readFileSync(e11.path,'utf8'));
 const map11=await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map||{});
 const pid=(Object.entries(map11.names||{}).find(([,v])=>v===pt)||[])[0];a.ok(pid,'RS-11: pseudonimo trovato');
 for(const k of ['calendar_v62','calendar_v63']){const ev=in11[k]?.ferie_annuali?.['2026']?.[pid]?.['2026-12-16'];
  a.ok(ev,'RS-11: evento nel file per il motore ('+k+')');a.equal(ev.ore,6,'RS-11: '+k+' manda 6 h, non 8');}
 const emp11=in11.dipendenti.find(e=>e.nome===pid);a.equal(emp11?.ore_assenza_per_giorno?.MER,6,'RS-11: ore_assenza_per_giorno 6 h');
 a.equal(await p.evaluate(n=>D.ferie_annuali['2026'][n]['2026-12-16'].ore,pt),8,'RS-11: il calendario del programma non cambia');
 console.log('PASS RS-11 al motore le ore di assenza del controllo finale (6 h), calendario del programma invariato (8 h)');

 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();fs.rmSync(root,{recursive:true,force:true});
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
