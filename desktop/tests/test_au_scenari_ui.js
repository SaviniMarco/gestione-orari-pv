'use strict';
// Audit 13/12, scenario S nel programma reale (server + SQLite + Chromium), dati SINTETICI: cambio settimana durante una
// simulazione. La scheda «Sostituzione» aperta su una settimana non deve sopravvivere al cambio settimana né applicare
// alla nuova settimana una proposta calcolata sull'altra (turno perso, assenze e contratti di un'altra settimana).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'au-scen-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek&&window.GOPVSostituzioni);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const nav=async()=>{await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();};await nav();
 const W0=await p.evaluate(()=>D.week_start);
 const who=await p.evaluate(()=>D.entries.MAR.find(r=>r.dipendente&&GOPVHours.rowMinutes(r)>0).dipendente);
 await p.locator(`#u-week td[data-cell="${who}|MAR"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');a.match(await p.locator('.u-sub').innerText(),/Turno perso: \d{2}:\d{2}–\d{2}:\d{2}/);
 console.log('PASS scheda «Sostituzione» aperta sulla settimana '+W0);
 // cambio settimana dal selettore
 await p.locator('#gopv-top [data-t="weeks"]').click();const pk=p.locator('#gopv-weeks95');await pk.waitFor();
 await pk.locator('[data-w95-k="prossima"]').click();await p.waitForFunction(w=>D.week_start!==w,W0);const W1=await p.evaluate(()=>D.week_start);
 await nav();await delay(400);const snap=await p.evaluate(()=>JSON.stringify(D.entries));
 a.equal(await p.locator('.u-sub').count(),0,'la simulazione della settimana '+W0+' non resta aperta sulla '+W1);
 a.equal(await p.evaluate(()=>JSON.stringify(D.entries)),snap,'nessuna scrittura nella nuova settimana');
 console.log('PASS cambio settimana '+W0+' → '+W1+': simulazione scartata, nessuna scrittura');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
