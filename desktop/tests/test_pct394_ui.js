'use strict';
// D-394 (Marco 21/12 16:56): Prepara › «Come dividere le ore tra i giorni» › Manuale (% per giorno): il totale si
// aggiorna mentre si scrive, verde a 100%, rosso con quanto manca o avanza, e una riga spiega cosa succede se non fa
// 100%. Programma reale (server + SQLite + Chromium), dati sintetici; nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t394-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.click('#gopv-nav [data-nav="prep"]');const card=p.locator('[data-s101="rip"]');await card.waitFor();
 await card.locator('input[data-s101-rip][value="manuale"]').check();await delay(500);
 const ins=card.locator('[data-s101-pct]');const n=await ins.count();a.ok(n>=5,'giorni aperti con percentuale: '+n);
 const tot=()=>card.locator('[data-s101-pct-tot]');
 const fillAll=async vals=>{for(let i=0;i<n;i++){await ins.nth(i).fill(vals[i]);await delay(60);}};
 if(!/Totale: 100%/.test(await tot().innerText())){a.match(await tot().innerText(),/Totale: 0%.*scrivi le percentuali/s);}
 const base=Array.from({length:n},(_,i)=>i<n-1?Math.floor(100/n):100-Math.floor(100/n)*(n-1));
 await fillAll(base.map(String));let t=await tot().innerText();
 a.match(t,/Totale: 100%.*a posto/s,t);a.match(await tot().getAttribute('class'),/\bok\b/);
 a.match(await card.locator('[data-s101-pct-help]').innerText(),/deve fare 100%.*in proporzione/s);
 console.log('PASS manuale: totale 100% verde «a posto» con la spiegazione');
 await ins.nth(0).fill(String(base[0]+5));await delay(150);
 t=await tot().innerText();a.match(t,/avanzano 5%/,t);a.match(t,/non ancora applicato/);a.match(await tot().getAttribute('class'),/\bbad\b/);
 await ins.nth(0).fill(String(base[0]-3)+',5');await delay(150);
 t=await tot().innerText();a.match(t,/Totale: 97,5%.*mancano 2,5%/s,t);
 console.log('PASS il totale si aggiorna mentre si scrive: avanzano / mancano (anche decimali), rosso, «non ancora applicato»');
 if(process.env.SHOT)await card.screenshot({path:process.env.SHOT});
 await card.locator('[data-s101-ripapply]').click();await delay(600);
 t=await p.locator('[data-s101="rip"] [data-s101-pct-tot]').innerText();a.match(t,/mancano 2,5%/,t);a.doesNotMatch(t,/non ancora applicato/);
 console.log('PASS dopo «Applica» il totale salvato resta visibile');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JS');
 await b.close();srv.kill();
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
