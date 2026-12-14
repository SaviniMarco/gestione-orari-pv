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
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek&&window.GOPVSostituzioni);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();
 const who=await p.evaluate(()=>D.entries.MAR.find(r=>r.dipendente&&GOPVHours.rowMinutes(r)>0).dipendente);
 await p.locator(`#u-week td[data-cell="${who}|MAR"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');const card=p.locator('.u-sub');const nprop=await card.locator('[data-u="sub-apply"]').count();a.ok(nprop>0,'almeno una proposta');
 // 1) cambio dei turni del giorno DOPO il calcolo delle proposte, senza ridisegno (come un salvataggio in ritardo): un campo
 //    tecnico su una riga di un'altra persona. La proposta A resta valida → «Applica A» la applica (98.4.0: clic scartato).
 const nm=await card.locator('tr[data-sub]').first().getAttribute('data-sub');
 await p.evaluate(([w,n])=>{const r=D.entries.MAR.find(x=>x.dipendente&&x.dipendente!==w&&x.dipendente!==n);r._ritardo='x';},[who,nm]);
 const m0=await p.evaluate(n=>{const r=D.entries.MAR.find(x=>x.dipendente===n);return r?GOPVHours.rowMinutes(r):0;},nm);
 await card.locator('[data-u="sub-apply"]').first().click();
 await p.waitForSelector('[data-sub-done]',{timeout:8000});a.match(await p.locator('[data-sub-done]').innerText(),/Applicata la proposta A/);
 const m1=await p.evaluate(n=>GOPVHours.rowMinutes(D.entries.MAR.find(x=>x.dipendente===n)),nm);a.ok(m1>m0,`${nm}: ${m0} → ${m1}`);
 console.log(`PASS dati del giorno cambiati dopo il calcolo, proposta ancora valida: «Applica A» applicata (${nm} ${m0} → ${m1} min); 98.4.0: clic scartato in silenzio`);
 // 2) annullo, riapro e tolgo di mezzo il candidato proposto (in ferie): la proposta non è più valida → motivo a schermo, nessuna scrittura
 await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});await p.keyboard.press('Control+z');await p.waitForFunction(([n,m])=>GOPVHours.rowMinutes(D.entries.MAR.find(x=>x.dipendente===n)||{})===m,[nm,m0]);
 await p.evaluate(()=>{});const still=await p.locator('.u-sub').count();
 if(!still){await p.locator(`#u-week td[data-cell="${who}|MAR"]`).click().catch(()=>{});}
 await p.evaluate(([w])=>{GOPVUI.state&&0;},[who]);
 const open=await p.evaluate(([w])=>{const c=document.querySelector('.u-sub [data-u="sub-close"]');return !!c;},[who]);
 if(open){await p.locator('[data-u="sub-close"]').click();}
 await p.evaluate(()=>{});
 // riapertura dalla vista giorno (stesso percorso di test_ev_sostituzioni_ui)
 await p.locator('button.u-dayh[data-k="MAR"]').click();await p.waitForSelector('.u-gantt');
 await p.evaluate(n=>{const b=document.createElement('button');b.dataset.u='info';b.dataset.k=n+'|MAR';b.id='x-info';document.querySelector('#panels>.panel.on .ui90').appendChild(b);},who);
 await p.click('#x-info');await p.waitForSelector('[data-u="sub-open"]');await p.click('[data-u="sub-open"]');await p.waitForSelector('.u-sub [data-u="sub-apply"]');
 const nm2=await p.locator('.u-sub tr[data-sub]').first().getAttribute('data-sub');
 await p.evaluate(n=>{const r=D.entries.MAR.find(x=>x.dipendente===n);for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}r.causale='FERIE';},nm2);
 const snap=await p.evaluate(()=>JSON.stringify(D.entries.MAR));
 await p.locator('.u-sub [data-u="sub-apply"]').first().click();await p.waitForSelector('[data-sub-note]',{timeout:8000});
 a.match(await p.locator('[data-sub-note]').innerText(),/proposte ricalcolate, scegli di nuovo/);a.equal(await p.evaluate(()=>JSON.stringify(D.entries.MAR)),snap,'nessuna scrittura');
 console.log(`PASS proposta non più valida (${nm2} in ferie nel frattempo): nessuna scrittura, motivo a schermo «proposte ricalcolate, scegli di nuovo»`);
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
