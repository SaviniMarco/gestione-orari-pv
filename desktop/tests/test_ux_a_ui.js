'use strict';
// Revisione UX/UI 15/12, blocco A, percorso reale del direttore su dati SINTETICI (scenario «Ravenna», 33 persone, 8 reparti):
// programma A → Excel unico → programma B NUOVO (trascina il file, conferma). Poi verifica nel programma B:
// 3.1 budget giornaliero del calendario conservato (non sostituito dalla distribuzione del budget settimanale); budget
//     settimanale diverso dalla somma dei giorni = segnalato, nessun valore cambiato; giorni senza budget = solo il residuo;
// 3.2 nessun reparto «GRUPPO 1» residuo dell'installazione; 3.3 FTE budget non inserito ≠ 0 (messaggio dedicato);
// 3.4 produttività con pianificazione incompleta indicata come provvisoria (ore pianificate, mancanti, % completamento)
//     in Pianificazione, Budget e produttività e Home; formula invariata.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync}=require('child_process'),{chromium}=require('playwright');
const ROOT=path.join(__dirname,'..'),OUT=fs.mkdtempSync(path.join(os.tmpdir(),'uxa-'));
const delay=t=>new Promise(r=>setTimeout(r,t));
(async()=>{
 execFileSync(process.execPath,['tests/ux/scenario_ravenna.js',OUT],{cwd:ROOT,stdio:['ignore','ignore','inherit'],timeout:400000});
 const res=JSON.parse(fs.readFileSync(path.join(OUT,'riepilogo.json'),'utf8')),A=res.after;
 // 3.1 / 3.2 / 3.3 subito dopo l'importazione
 a.deepEqual(A.giorni,A.calendario.map(Math.round),'3.1 budget dei giorni = calendario');
 a.deepEqual(A.reparti.slice().sort(),['ACTIVE','CASSA','DIREZIONE','ECOMM','MAGAZZINO','SOPPALCO','UOMO-DONNA','VISUAL'],'3.2 reparti = quelli veri, senza GRUPPO 1');a.equal(res.made.reparti,8);
 a.equal(A.persone,33);
 const home=path.join(OUT,'home');const srv=spawn(process.execPath,['app/server.js'],{cwd:ROOT,env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
 const b=await chromium.launch();
 try{
  let inf;for(let i=0;i<200&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
  const p=await b.newPage({viewport:{width:1366,height:768}});await p.clock.setFixedTime(new Date('2026-12-14T10:00:00'));/* data fissa come lo scenario (prima dipendeva dal giorno della prova) */p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV86UI&&window.GOPVCal&&window.GOPVUI);await p.waitForFunction(()=>performance.now()>8000);
  // 3.1 budget settimanale più basso della somma dei giorni: segnalato, giorni invariati
  const r1=await p.evaluate(()=>{const W=D.week_start,dates=GOPVCal.weekDates(W),cal=dates.map(d=>GOPVCal.budgetOf(D,d));
   GOPV86UI.setWeekBudget(W,'sales',100000);const g=D.produttivita.giorni.map(x=>Math.round(x.ricavi_bdg||0));
   return {cal,g,flag:D.produttivita._budget_incoerenza_v101,fb:_prod85Feedback()};});
  a.deepEqual(r1.g,r1.cal.map(Math.round),'3.1 giorni espliciti invariati');
  a.ok(r1.flag&&r1.flag.diff>0,'3.1 incoerenza registrata');a.match(r1.fb,/nessun valore modificato/i,'3.1 incoerenza segnalata');
  // 3.1 due giorni senza budget proprio: ricevono solo il residuo (settimana − giorni espliciti)
  const r2=await p.evaluate(()=>{const W=D.week_start,dates=GOPVCal.weekDates(W);GOPVCal.setBudget(D,dates[0],null);GOPVCal.setBudget(D,dates[1],null);
   const fixed=dates.slice(2).reduce((s,d)=>s+GOPVCal.budgetOf(D,d),0);GOPV86UI.setWeekBudget(W,'sales',fixed+50000);
   return {fixed,g:D.produttivita.giorni.map(x=>x.ricavi_bdg||0),cal:dates.map(d=>GOPVCal.budgetOf(D,d)),flag:D.produttivita._budget_incoerenza_v101};});
  a.ok(Math.abs(r2.g[0]+r2.g[1]-50000)<1,'3.1 residuo distribuito sui soli giorni senza budget: '+r2.g);
  for(let i=2;i<7;i++)a.ok(Math.abs(r2.g[i]-r2.cal[i])<0.01,'3.1 giorno esplicito '+i);
  a.equal(r2.flag,null,'3.1 nessuna incoerenza');
  // 3.3 FTE budget non inserito: niente «0 h», messaggio dedicato
  await p.locator('#gopv-nav [data-nav="prod"]').click();await delay(800);
  const prodTxt=await p.locator('#p-prod').innerText();
  a.match(prodTxt,/Inserisci gli FTE a budget per calcolare la copertura prevista\./,'3.3 messaggio FTE');
  a.doesNotMatch(prodTxt,/Ore disponibili\s*\n\s*0[,.]0 h/,'3.3 non mostra 0 h');
  // 3.4 settimana pianificata in parte: 6 persone lunedì 9–18
  await p.evaluate(()=>{const n=Object.keys(D.turni_db).slice(0,6);D.entries.LUN=n.map(x=>({dipendente:x,e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',_grp:D.turni_db[x].gruppo_presidio}));gopvSaveNow?.('manual');});
  await p.locator('#gopv-nav [data-nav="planning"]').click();await delay(1500);
  const kp=await p.locator('.u-kpi:visible',{hasText:'Produttività a orario completo'}).first().innerText();
  a.match(kp,/provvisoria · [\d,]+%/i,'3.4 pianificazione: provvisoria con % sempre visibile (V18-05/08)');
  {const tip=await p.locator('.u-kpi:visible',{hasText:'Produttività a orario completo'}).first().getAttribute('title');// dettaglio completo nel suggerimento della riga indicatori
   a.match(tip,/48 h su \d/,'3.4 ore pianificate su dovute');a.match(tip,/\([\d,]+%\)/,'3.4 % completamento');a.match(tip,/mancano [\d.,]+ h/,'3.4 ore mancanti');}
  await p.locator('#gopv-nav [data-nav="prod"]').click();await delay(800);
  a.match(await p.locator('.u-kpi:visible',{hasText:'Produttività pianificata'}).first().innerText(),/provvisoria/i,'3.4 produttività: provvisoria');
  await p.locator('#gopv-nav [data-nav="home"]').click();await delay(1200);
  a.match(await p.locator('.gopv-home .kpi:visible',{hasText:'Produttività pianificata'}).first().innerText(),/provvisoria/i,'3.4 home: provvisoria');
  // D-401: il numero principale è a orario completo (ricavi budget ÷ ore dovute); la formula sulle ore scritte (ricavi ÷ ore
  // pianificate) è invariata e resta leggibile nel suggerimento
  const f=await p.evaluate(()=>{const s=D.produttivita.giorni.reduce((a,x)=>a+(x.ricavi_bdg||0),0);return {due:s/GOPVHome.current(D).due,ora:s/48};});
  {const k=p.locator('.gopv-home .kpi:visible',{hasText:'Produttività pianificata'}).first(),n=t=>Number(t.replace(/\./g,'').replace(',','.'));
   const v=n(/≈ ([\d.]+,\d) €\/h/.exec(await k.innerText())[1]);a.ok(Math.abs(v-f.due)<0.06,'a orario completo '+v+' vs '+f.due);
   const w=n(/ore già scritte ([\d.]+,\d) €\/h/.exec(await k.getAttribute('title'))[1]);a.ok(Math.abs(w-f.ora)<0.06,'formula invariata '+w+' vs '+f.ora);}
  a.deepEqual(errs,[],'errori pagina');
  console.log('PASS test_ux_a_ui');
 }finally{await b.close();srv.kill();}
})().catch(e=>{console.error(e);process.exit(1);});
