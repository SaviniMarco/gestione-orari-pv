'use strict';
// Audit 14/12: run-ci di 98.4.0 (CircleCI test-1) FAIL test_ev_sostituzioni_ui riga 28: dopo «Applica» la conferma
// [data-sub-done] non compare. Causa: se i turni del giorno cambiano dopo il calcolo delle proposte (salvataggio o
// normalizzazione in ritardo su CPU lenta), «Applica» ricalcolava e SCARTAVA il clic in silenzio (AU-08). Qui il cambio è
// provocato apposta: la stessa proposta ancora valida si applica; se non è più valida compare il motivo. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'crsost-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek&&window.GOPVSostituzioni);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();
 const who=await p.evaluate(()=>D.entries.MAR.find(r=>r.dipendente&&GOPVHours.rowMinutes(r)>0).dipendente);
 await p.locator(`#u-week td[data-cell="${who}|MAR"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');const card=p.locator('.u-sub');const nprop=await card.locator('[data-u="sub-apply"]').count();a.ok(nprop>0,'almeno una proposta');
 // 1) la persona della proposta A va in ferie DOPO il calcolo (senza ridisegno): la proposta non è più valida →
 //    nessuna scrittura, motivo a schermo, proposte ricalcolate (98.4.0: clic scartato senza dire niente)
 const nm0=await card.locator('tr[data-sub]').first().getAttribute('data-sub');
 await p.evaluate(()=>{window.__crOrig=JSON.stringify(D.entries.MAR);});
 await p.evaluate(n=>{const r=D.entries.MAR.find(x=>x.dipendente===n);if(r){for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}r.causale='FERIE';}
  else D.entries.MAR.push({dipendente:n,causale:'FERIE'});},nm0);
 const snap=await p.evaluate(()=>JSON.stringify(D.entries.MAR));
 await card.locator('[data-u="sub-apply"]').first().click();await p.waitForSelector('[data-sub-note]',{timeout:8000});
 a.match(await p.locator('[data-sub-note]').innerText(),/proposte ricalcolate, scegli di nuovo/);
 // I campi di servizio della riga «malattia» (solver_mode, solo_calendario…) li completa il calendario poco dopo l'inserimento,
 // anche a proposta non applicata: si confronta tutto il resto (persone, orari, reparto, causale, turno, attività).
 const SERV=['solver_mode','generated_by_solver','solo_calendario','preserva_orario_causale'],vis=t=>JSON.parse(t).map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>!SERV.includes(k))));
 a.deepEqual(vis(await p.evaluate(()=>JSON.stringify(D.entries.MAR))),vis(snap),'nessuna scrittura');
 a.ok(!(await p.locator('.u-sub tr[data-sub]').evaluateAll(L=>L.map(x=>x.dataset.sub))).includes(nm0),'la persona in ferie non è più proposta');
 console.log(`PASS proposta non più valida (${nm0} in ferie nel frattempo): nessuna scrittura, «proposte ricalcolate, scegli di nuovo»`);
 // si torna ai turni di prima (la ferie era solo per la prova) e la scheda ricalcola le proposte
 await p.evaluate(()=>{D.entries.MAR=JSON.parse(window.__crOrig);GOPVUI.rerender();});await p.waitForSelector('.u-sub tr[data-sub]');
 // 2) cambio tecnico dei turni del giorno dopo il calcolo (come un salvataggio in ritardo su CPU lenta): la proposta resta
 //    valida → «Applica» la applica (98.4.0: clic scartato, [data-sub-done] mai comparso: CircleCI test-1)
 const nm=await p.locator('.u-sub tr[data-sub]').first().getAttribute('data-sub');
 await p.evaluate(([w,n,z])=>{const r=D.entries.MAR.find(x=>x.dipendente&&![w,n,z].includes(x.dipendente));r._ritardo='x';},[who,nm,nm0]);
 const m0=await p.evaluate(n=>{const r=D.entries.MAR.find(x=>x.dipendente===n);return r?GOPVHours.rowMinutes(r):0;},nm);
 await p.locator('.u-sub [data-u="sub-apply"]').first().click();
 await p.waitForSelector('[data-sub-done]',{timeout:8000});a.match(await p.locator('[data-sub-done]').innerText(),/Applicata la proposta A/);
 const m1=await p.evaluate(n=>GOPVHours.rowMinutes(D.entries.MAR.find(x=>x.dipendente===n)),nm);a.ok(m1>m0,`${nm}: ${m0} → ${m1}`);
 console.log(`PASS dati del giorno cambiati dopo il calcolo, proposta ancora valida: «Applica A» applicata (${nm} ${m0} → ${m1} min)`);
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
