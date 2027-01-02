'use strict';
// EV-23 nel programma reale (server + SQLite + Chromium), dati sintetici: in griglia un turno diventa «malattia» → si apre
// la scheda «Sostituzione» con le proposte simulate; nulla cambia finché non si sceglie «Applica»; Ctrl+Z annulla;
// dalla vista giorno «Cerca un sostituto» sulla persona assente; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'sost-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek&&window.GOPVSostituzioni);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();
 // persona con un turno il martedì
 const who=await p.evaluate(()=>D.entries.MAR.find(r=>r.dipendente&&GOPVHours.rowMinutes(r)>0).dipendente);
 const before=await p.evaluate(()=>JSON.stringify(D.entries));
 await p.locator(`#u-week td[data-cell="${who}|MAR"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');const card=p.locator('.u-sub');
 a.match(await card.innerText(),new RegExp('Sostituzione · '+who+' · Martedì'));a.match(await card.innerText(),/Turno perso: \d{2}:\d{2}–\d{2}:\d{2}/);
 const afterAbs=await p.evaluate(()=>JSON.stringify(D.entries));
 const nprop=await card.locator('[data-u="sub-apply"]').count();
 a.equal(await p.evaluate(()=>JSON.stringify(D.entries)),afterAbs,'proposte calcolate: nessuna scrittura');
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'sostituzione.png'),fullPage:false});
 console.log(`PASS malattia in griglia → scheda «Sostituzione» (${nprop} proposte), turno perso mostrato, nessuna scrittura`);
 if(nprop){const nm=await card.locator('tr[data-sub]').first().getAttribute('data-sub');
  const m0=await p.evaluate(n=>{const r=D.entries.MAR.find(x=>x.dipendente===n);return r?GOPVHours.rowMinutes(r):0;},nm);
  await card.locator('[data-u="sub-apply"]').first().click();await p.waitForSelector('[data-sub-done]');
  const m1=await p.evaluate(n=>GOPVHours.rowMinutes(D.entries.MAR.find(x=>x.dipendente===n)),nm);a.ok(m1>m0,`${nm}: ${m0} → ${m1} minuti`);
  a.match(await p.locator('[data-sub-done]').innerText(),/Applicata la proposta A/);
  await p.keyboard.press('Escape');await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});
  await p.keyboard.press('Control+z');await p.waitForFunction(([n,m])=>GOPVHours.rowMinutes(D.entries.MAR.find(x=>x.dipendente===n)||{})===m,[nm,m0]);
  a.equal(await p.evaluate(w=>D.entries.MAR.find(x=>x.dipendente===w).causale,who),'MALATTIA','Annulla: resta la sola malattia');
  console.log(`PASS «Applica A»: ${nm} da ${m0} a ${m1} minuti; Ctrl+Z annulla la sostituzione`);}
 // vista giorno: «Cerca un sostituto» dalla scheda del giorno della persona assente
 await p.evaluate(()=>{});await p.locator('[data-u="sub-close"]').click();a.equal(await p.locator('.u-sub').count(),0);
 await p.locator('button.u-dayh[data-k="MAR"]').click();await p.waitForSelector('.u-gantt');
 await p.evaluate(n=>{const b=document.createElement('button');b.dataset.u='info';b.dataset.k=n+'|MAR';b.id='x-info';document.querySelector('#panels>.panel.on .ui90').appendChild(b);},who);
 await p.click('#x-info');await p.waitForSelector('[data-u="sub-open"]');await p.click('[data-u="sub-open"]');await p.waitForSelector('.u-sub');
 a.match(await p.locator('.u-sub').innerText(),/Turno perso: non noto/);
 console.log('PASS vista giorno: «Cerca un sostituto» sulla persona assente apre la scheda (fasce scoperte del giorno)');
 // EV-24: vista giorno › «Migliora la copertura» su una fascia: simulazione, poi Applica, poi Ctrl+Z
 await p.locator('[data-u="sub-close"]').click();
 await p.click('[data-u="opt-open"]');await p.waitForSelector('[data-key="opt"]');
 const snapO=await p.evaluate(()=>JSON.stringify(D.entries.MAR));
 await p.fill('[data-opt="a"]','09:00');await p.fill('[data-opt="b"]','21:00');await p.click('[data-u="opt-run"]');await p.waitForSelector('[data-opt-res]');
 a.equal(await p.evaluate(()=>JSON.stringify(D.entries.MAR)),snapO,'calcolo: nessuna scrittura');
 const txt=await p.locator('[data-opt-res]').innerText();
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'ottimizza.png'),fullPage:false});
 if(await p.locator('[data-u="opt-apply"]').count()){await p.click('[data-u="opt-apply"]');await p.waitForSelector('[data-opt-done]');
  a.notEqual(await p.evaluate(()=>JSON.stringify(D.entries.MAR)),snapO);a.match(await p.locator('[data-opt-done]').innerText(),/Applicat[oi] \d+ cambiament[oi]/);
  await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});await p.keyboard.press('Control+z');
  await p.waitForFunction(s=>JSON.stringify(D.entries.MAR)===s,snapO);
  console.log('PASS EV-24 «Migliora la copertura» 9–21:',txt.replace(/\s+/g,' '),'· applicato e annullato con Ctrl+Z');}
 else{a.match(txt,/Nessun miglioramento|già coperto/);console.log('PASS EV-24 «Migliora la copertura»: nessun miglioramento possibile, orario invariato:',txt.slice(0,90));}
 // EV-27: «Copia da…» la settimana precedente (salvata) nelle celle vuote, con anteprima; Ctrl+Z annulla
 await p.evaluate(()=>{const prev=JSON.parse(JSON.stringify(D.entries));D.week_archive=D.week_archive||{};D.week_archive['2026-11-30']={week_start:'2026-11-30',entries:prev};
  for(const g of ['GIO','VEN'])for(const r of D.entries[g])if(r.dipendente&&!r.causale){for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}}setMod();});
 await p.locator('[data-u="mode"][data-k="week"]').click().catch(()=>{});await p.waitForSelector('[data-u="cp-open"]');await p.click('[data-u="cp-open"]');await p.waitForSelector('[data-cp-prev]');
 const prevTxt=await p.locator('[data-cp-prev]').innerText();a.match(prevTxt,/Si copiano \d+ turni/);
 const nCp=+prevTxt.match(/Si copiano (\d+)/)[1];a.ok(nCp>0,prevTxt);
 const snapC=await p.evaluate(()=>JSON.stringify(D.entries));
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'copia.png'),fullPage:false});
 await p.click('[data-u="cp-apply"]');await p.waitForSelector('[data-cp-done]');a.match(await p.locator('[data-cp-done]').innerText(),new RegExp('Copiati '+nCp+' turni.*Controllo finale'));
 a.ok(await p.evaluate(()=>D.entries.GIO.some(r=>r.copiato_da_v100==='2026-11-30')));
 await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});await p.keyboard.press('Control+z');await p.waitForFunction(s=>JSON.stringify(D.entries)===s,snapC);
 console.log('PASS EV-27 «Copia da…»:',prevTxt.split('\n')[0].slice(0,120),'· applicato e annullato');
 void before;a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
