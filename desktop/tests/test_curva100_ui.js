'use strict';
// v96 (T-100/T-101) · curva degli ingressi nel programma reale (server desktop + SQLite + Chromium), solo dati sintetici.
// Scenario equivalente al collaudo di Ravenna: 33 persone (25 di presidio), FTE budget = 0, ingressi della settimana.
// 1. Senza budget il file per Colab contiene obiettivi per fascia che seguono gli ingressi (prima: solo il minimo 3).
// 2. Gli obiettivi automatici si aggiornano quando cambiano ferie/ingressi; quelli manuali restano, con origine e ripristino.
// 3. Money Time: stessa regola in pagina, file per Colab e vista settimana; criterio configurabile.
// 4. Controllo prima del file: valori scritti a mano senza origine → finestra con «Usa il calcolo automatico».
// 5. Fotografia del calcolo all'esportazione, presidio generato all'importazione, confronto e grafici (4 modalità).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/curva100_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'curva100-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1440,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV100Curve&&window.GOPV100UI);await p.waitForTimeout(4200);
 const load=async opt=>{await p.evaluate('('+seed.toString()+')('+JSON.stringify(opt||{})+')');await delay(200);};
 const exportPayload=()=>p.evaluate(async()=>{let payload=null;const prep=window.v79PrepareSolverInput;window.v79PrepareSolverInput=x=>{const o=prep(x);payload=JSON.parse(JSON.stringify(o));return o;};
  try{await _schExportJSON();}finally{window.v79PrepareSolverInput=prep;}return payload;});
 const hoursBy=(pl,f)=>Object.entries(pl.presidio).reduce((s,[g,o])=>s+Object.entries(o).filter(([k])=>/^\d/.test(k)&&f(g,k)).reduce((x,[,v])=>x+v,0),0);

 // 1. Nessun budget: obiettivi dalla curva
 await load({});
 const pl=await exportPayload();
 a.equal(await p.evaluate(()=>calcOreDispo()),0,'nessun budget (FTE budget 0), come nel collaudo');
 const vals=Object.values(pl.presidio).flatMap(o=>Object.entries(o).filter(([k])=>/^\d/.test(k)).map(([,v])=>v));
 a.ok(vals.length>70,'obiettivo in ogni fascia aperta');a.ok(Math.max(...vals)>=15&&vals.some(v=>v>3),'obiettivi sopra il minimo di 3 persone');
 const we=hoursBy(pl,g=>g==='SAB'||g==='DOM'),all=hoursBy(pl,()=>true);
 a.ok(we/all>0.35,`il weekend (44% degli ingressi) riceve ${(we/all*100).toFixed(1)}% delle ore obiettivo (prima 26%)`);
 a.ok(Math.abs(all-pl.config.obiettivi_v100.riepilogo.ore_disponibili)<=12,'ore obiettivo ≈ ore disponibili (arrotondamento a persone)');
 a.equal(pl.config.obiettivi_v100.obiettivo_significativo,true);
 const coh=await p.evaluate(pl=>{const bad=[];for(const r of GOPV86UI.slotTable('*')){const [g,k]=r.key.split('|');if(pl.presidio[g][k]!==r.goal)bad.push(r.key);
  if(!!pl.config.money_time[g]?.[k]!==r.moneyTime)bad.push('MT '+r.key);}
  const dem=GOPVWeek.demand(D);return {bad,dem:dem&&Object.keys(dem.theoretical).length};},pl);
 a.deepEqual(coh.bad,[],'obiettivo e Money Time identici tra pagina, vista settimana e file per Colab');a.ok(coh.dem>70,'vista giorno con obiettivi anche senza budget');
 console.log(`PASS senza budget: obiettivi per fascia dalla curva (max ${Math.max(...vals)} persone, weekend ${(we/all*100).toFixed(1)}% delle ore obiettivo), identici in pagina, vista giorno e file per Colab`);

 // scenario A (mattino) contro B (pomeriggio): stessi dipendenti, cambia solo la curva → cambiano gli obiettivi
 const share=async sc=>{await load({scenario:sc});const x=await exportPayload();return hoursBy(x,(g,k)=>+k.slice(0,2)<14)/hoursBy(x,()=>true);};
 const sa=await share('A'),sb=await share('B');
 a.ok(sa>sb+0.1,`mattino: ${(sa*100).toFixed(1)}% delle ore prima delle 14 con traffico al mattino, ${(sb*100).toFixed(1)}% con traffico al pomeriggio`);
 console.log('PASS scenari A/B: cambiando solo la curva cambiano gli obiettivi esportati');

 // 2. Aggiornamento automatico e obiettivi manuali
 await load({});
 const satBefore=await p.evaluate(()=>GOPV100Curve.compute(D).summary.per_giorno.SAB.obiettivo);
 await p.evaluate(()=>{for(const n of ['VEND 01','VEND 02','VEND 03','VEND 04','VEND 05','VEND 06','UODO 1','UODO 2'])D.entries.SAB.push({dipendente:n,causale:'FERIE',_grp:D.turni_db[n].gruppo_presidio});setMod();});
 const satAfter=await p.evaluate(()=>GOPV100Curve.compute(D).summary.per_giorno.SAB.obiettivo);
 const ott=await p.evaluate(()=>{const s=GOPV100Curve.compute(D).summary.per_giorno.SAB;return {o:s.ottenibili,ob:s.obiettivo};});
 a.ok(ott.o>0&&ott.ob<=ott.o+0.5,`SAB: obiettivo ${ott.ob} h entro il massimo ottenibile ${ott.o} h`);
 a.ok(await p.evaluate(()=>{const sc=GOPV100Curve.compute(D).summary.scostamento;return !!sc&&Object.values(sc).every(x=>Math.abs(x.minimi+x.persone+x.manuali-x.obiettivo)<1e-6);}),'scostamento per causa calcolato per ogni giorno');
 a.ok(satAfter<satBefore,`8 persone in ferie il sabato: obiettivo SAB ${satBefore} → ${satAfter} h senza nessun comando`);
 await p.evaluate(()=>gopvOpenProd('traffic','SAB'));await p.locator('#u-slots input[data-c100t="SAB|16:00"]').waitFor();
 const inp=p.locator('#u-slots input[data-c100t="SAB|16:00"]');await inp.fill('24');await inp.press('Tab');
 await p.waitForFunction(()=>D.scheduler_cfg.presidio_bdg.SAB?.['16:00']===24);
 const man=await p.evaluate(()=>({m:GOPV100Curve.manual(D)['SAB|16:00'],row:GOPV86UI.slotTable('SAB').find(r=>r.hour==='16:00')}));
 a.equal(man.m.kind,'direttore');a.equal(man.row.goal,24);a.ok(Number.isFinite(man.m.auto),'registrato il valore automatico di quel momento');
 a.match(await p.locator('#u-slots tr[data-key="SAB|16:00"]').innerText(),/direttore/,'origine visibile');
 await p.evaluate(()=>{D.produttivita.curva_ingressi.SAB['16:00']=200;setMod();});
 const stale=await p.evaluate(()=>{const m=GOPV100Curve.compute(D);return {row:m.rows.find(r=>r.key==='SAB|16:00'),codes:m.issues.map(i=>i.code)};});
 a.equal(stale.row.sent,24,'il valore manuale resta');a.equal(stale.row.stale,true,'ma è segnalato come superato');a.ok(stale.codes.includes('MANUALI_SUPERATI'));
 await p.locator('#p-prod button[data-args*="gopv100RestoreAuto"]').click();
 await p.waitForFunction(()=>!GOPV100Curve.manual(D)['SAB|16:00']);
 console.log('PASS aggiornamento: ferie → obiettivo ricalcolato da solo; obiettivo manuale con origine, segnalato se superato, «Ripristina il calcolo automatico»');

 // 3. Money Time configurabile, stessa regola ovunque
 await load({});
 const mt=await p.evaluate(async()=>{const day=GOPV100Curve.compute(D).summary.fasce_mt;D.scheduler_cfg.money_time_v100={criterio:'settimana',soglia:80};GOPV100Curve._reset();
  const wk=GOPV100Curve.compute(D);const pl=GOPV100Curve.moneyTimeExport();return {day,week:wk.summary.fasce_mt,days:Object.keys(pl),tab:GOPV86UI.slotTable('*').filter(r=>r.moneyTime).length};});
 a.ok(mt.week<mt.day,'picco della settimana: meno fasce');a.ok(mt.days.every(g=>g==='SAB'||g==='DOM'),'solo il weekend supera l’80% del picco settimanale');a.equal(mt.tab,mt.week);
 await p.evaluate(()=>{D.scheduler_cfg.money_time_v100={};GOPV100Curve._reset();gopvOpenRules('moneytime');});
 await p.locator('#p-rules .u-mt-grid button[data-k="MAR|11:00"]').click();
 const mix=await p.evaluate(()=>({mode:D.scheduler_cfg.money_time_v100.mode,on:GOPV100Curve.compute(D).rows.find(r=>r.key==='MAR|11:00').moneyTime,src:GOPV100Curve.compute(D).rows.find(r=>r.key==='MAR|11:00').mt.src}));
 a.deepEqual(mix,{mode:'misto',on:true,src:'manuale'},'clic su una fascia: modalità mista, fascia aggiunta dal direttore');
 await p.locator('#p-rules [data-u="mtreset"]').click();await p.waitForFunction(()=>!D.scheduler_cfg.money_time_v100.mode);
 console.log('PASS Money Time: criterio giorno/settimana, griglia in Regole e presidi (aggiungi fascia → modalità mista), ripristino; stessa regola in pagina e file');

 // 4. Controllo prima del file: obiettivi scritti a mano in passato senza origine
 await p.evaluate(()=>{D.scheduler_cfg.presidio_bdg={LUN:{'10:00':3,'11:00':3},MAR:{},MER:{},GIO:{},VEN:{},SAB:{},DOM:{}};GOPV100Curve._reset();GOPV100Curve.forceDialog=true;});
 const exp=p.evaluate(()=>_schExportJSON());
 const dlg=p.locator('dialog.gopv100-dlg');await dlg.waitFor();
 a.match(await dlg.innerText(),/senza origine registrata/);a.match(await dlg.innerText(),/Ore effettivamente disponibili/,'riepilogo ore nella finestra');
 await dlg.locator('button[value="auto"]').click();await exp;
 a.deepEqual(await p.evaluate(()=>GOPV100Curve.manual(D)),{},'«Usa il calcolo automatico» toglie i valori storici');
 await p.evaluate(()=>{GOPV100Curve.forceDialog=false;});
 console.log('PASS controllo prima del file: valori scritti a mano senza origine spiegati, riepilogo ore, «Usa il calcolo automatico»');

 // 5. Fotografia, importazione simulata, confronto e grafici
 await load({});
 const pl2=await exportPayload();
 const snap=await p.evaluate(id=>{const s=D.curve_snapshots_v100[id];return s&&{n:s.rows.length,gen:s.generated};},pl2.solver_input_id);
 a.ok(snap&&snap.n>70&&snap.gen===null,'fotografia salvata con l’identificativo del calcolo');
 const cmp=await p.evaluate(async id=>{// orario «generato»: 10 persone 09-14 / 14-20 ogni giorno (sintetico)
  const names=Object.keys(D.turni_db).filter(n=>!D.turni_db[n].escluso_presidio).slice(0,10);
  for(const g of GOPV100Curve.DAYS){const o=g==='DOM'?'10:00':'09:00';D.entries[g]=names.map((n,i)=>({dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:i%2?'14:00':o,u1:i%2?'20:00':'14:00'}));}
  await window.v832ArchiveSolverResult({solver_input_id:id});
  const gen=JSON.stringify(D.curve_snapshots_v100[id].generated);
  D.entries.SAB.push({dipendente:'CAS 4',_grp:'CASSA',e1:'15:00',u1:'19:00'});// modifica manuale dopo l'importazione
  const c=GOPV100Curve.compute(D)&&GOPV100Curve.compare(D,D.curve_snapshots_v100[id]);
  return {gen:c.generated?.ore,cur:c.current.ore,hasGen:!!D.curve_snapshots_v100[id].generated,wrapped:!!window.v832ArchiveSolverResult.__v100,same:gen===JSON.stringify(D.curve_snapshots_v100[id].generated),cov:c.current.copertura_obiettivo,miss:c.current.mancanti};},pl2.solver_input_id);
 a.ok(cmp.gen>0&&cmp.cur>cmp.gen,'presidio generato e attuale distinti (modifica dopo l’importazione)');a.equal(cmp.same,true,'il riferimento non cambia');
 a.ok(cmp.cov>0&&cmp.cov<100&&cmp.miss>0,'copertura obiettivo e ore-persona mancanti calcolate');
 await p.evaluate(()=>gopvOpenProd('traffic','*'));await p.locator('#u-c100-chart svg').waitFor();
 for(const m of ['media','giorno','confronto','settimana']){await p.locator(`#u-c100-chart [data-u="c100mode"][data-k="${m}"]`).click();await delay(150);a.ok(await p.locator('#u-c100-chart svg path, #u-c100-chart svg rect').count()>5,'grafico '+m);}
 await p.locator('#u-c100-chart input[data-c100s="estimate"]').check();await delay(150);
 a.ok(await p.locator('#u-c100-chart svg path title',{hasText:'Presidio stimato'}).count()===1,'serie attivabile');
 a.match(await p.locator('#u-c100-compare').innerText(),/Generato da Colab[\s\S]*Attuale/);
 await p.locator('#gopv-nav [data-nav="colab"]').click();await p.locator('.gopv100-card').waitFor();
 a.match(await p.locator('.gopv100-card').textContent(),/Ore effettivamente disponibili/);a.match(await p.locator('.gopv100-card summary').innerText(),/h disponibili/);
 console.log('PASS confronto: fotografia all’esportazione, presidio generato all’importazione (riferimento invariato), attuale dopo le modifiche; grafici in 4 modalità; riepilogo nella pagina Colab');
 a.deepEqual(errors,[],'nessun errore JavaScript');
 console.log('PASS nessun errore JavaScript nel percorso provato');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await b?.close();srv.kill();fs.rmSync(root,{recursive:true,force:true});});
