'use strict';
// EV-19 (blocco D) nel programma reale (server + SQLite + Chromium), dati sintetici: Ferie e assenze › prossime 8 settimane,
// «Simula prima di salvare» senza toccare i dati, richiesta in attesa con la stima «Se la approvi» e i periodi alternativi,
// nessuna approvazione automatica, nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fer-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:900}})).newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');
 // solo due persone con le chiavi: ROSSI ANNA e VERDI SARA; VERDI SARA in ferie approvate la settimana del 21/12
 await p.evaluate(()=>{for(const n of Object.keys(D.turni_db))Object.assign(D.turni_db[n],{chiavi_apertura:false,chiavi_chiusura:false});
  for(const n of ['ROSSI ANNA','VERDI SARA'])Object.assign(D.turni_db[n],{chiavi_apertura:true,chiavi_chiusura:true});
  D.scheduler_cfg.rules_v61=D.scheduler_cfg.rules_v61||{};D.scheduler_cfg.rules_v61.limiti={...(D.scheduler_cfg.rules_v61.limiti||{}),apertura_min_chiavi:1,chiusura_min_chiavi:1};
  const y=D.ferie_annuali=D.ferie_annuali||{};y['2026']=y['2026']||{};y['2026']['VERDI SARA']=y['2026']['VERDI SARA']||{};
  for(const d of ['21','22','23','24','25','26','27'])y['2026']['VERDI SARA']['2026-12-'+d]={tipo:'ferie',ore:8,stato:'approvato'};setMod();});await delay(300);
 await p.click('#gopv-nav [data-nav="ferie"]');await p.waitForSelector('.u-sus');
 const sus=await p.locator('.u-sus').innerText();a.match(sus,/Prossime 8 settimane/);a.equal(await p.locator('.u-sus .u-chip').count(),8);
 console.log('PASS Ferie e assenze: prossime 8 settimane colorate (anche senza orario)');
 // Simula prima di salvare: ROSSI ANNA 21–24/12 → nessuna chiave → non sostenibile; dati invariati
 const before=await p.evaluate(()=>JSON.stringify(D.ferie_annuali));
 await p.click('[data-u="new"]');await p.waitForSelector('[data-ff="dipendente"]');
 await p.selectOption('[data-ff="dipendente"]','ROSSI ANNA');await p.fill('[data-ff="data_dal"]','2026-12-21');await p.fill('[data-ff="data_al"]','2026-12-24');
 await p.click('[data-u="simula"]');await p.waitForSelector('.u-sim');const sim=await p.locator('.u-sim').innerText();
 a.match(sim,/Se la approvi\s*non sostenibile/);a.match(sim,/chiavi per l'apertura 0 su 1/);a.match(sim,/Periodi alternativi/);
 a.equal(await p.evaluate(()=>JSON.stringify(D.ferie_annuali)),before,'simulazione: dati invariati');
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'ferie_simula.png'),fullPage:true});
 console.log('PASS «Simula prima di salvare»: non sostenibile, motivo (chiavi 0 su 1) e periodi alternativi; nessun dato cambiato');
 // salvata come richiesta in attesa: il dettaglio mostra la stessa stima, nessuna approvazione automatica
 await p.selectOption('[data-ff="stato"]','da_approvare');await p.click('[data-u="save"]');await p.waitForFunction(()=>D.ferie_annuali?.['2026']?.['ROSSI ANNA']?.['2026-12-22']);
 a.equal(await p.evaluate(()=>D.ferie_annuali['2026']['ROSSI ANNA']['2026-12-22'].stato),'da_approvare');
 await p.click('#u-cal td[data-cal="ROSSI ANNA|2026-12-22"]').catch(async()=>{await p.click('[data-u="next"]');await p.click('#u-cal td[data-cal="ROSSI ANNA|2026-12-22"]');});
 await p.waitForSelector('[data-key="det"] .u-sim');const det=await p.locator('[data-key="det"]').innerText();
 a.match(det,/Richiesta dal 2026-12-21 al 2026-12-24/);a.match(det,/non sostenibile/);a.match(det,/Approva/);
 a.equal(await p.evaluate(()=>D.ferie_annuali['2026']['ROSSI ANNA']['2026-12-21'].stato),'da_approvare','nessuna approvazione automatica');
 console.log('PASS richiesta in attesa: dettaglio con «Se la approvi», periodo 21–24/12 riconosciuto, resta in attesa');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
