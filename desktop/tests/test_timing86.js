'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{chromium}=require('playwright'),{DatabaseSync}=require('node:sqlite');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv86-timing-'));
fs.mkdirSync(path.join(root,'Documents'));
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const wait=n=>new Promise(r=>setTimeout(r,n));let browser;
(async()=>{
 let inf;for(let i=0;i<150;i++){try{inf=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));break;}catch{}await wait(40);}assert(inf);
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 for(const rate of [4,6]){
  const page=await browser.newPage(), c=await page.context().newCDPSession(page);
  await c.send('Emulation.setCPUThrottlingRate',{rate});
  const release=Date.now()+6500;
  await page.route('**/api/state/load',async r=>{await wait(Math.max(0,release-Date.now()));try{await r.continue();}catch{}});
  await page.addInitScript(()=>{
   const results=window.__timing86=[];
   for(const at of [300,2000,3000,4500])setTimeout(()=>{
    if(typeof D==='undefined'||typeof window.v68ShowFinal!=='function'){results.push({at,state:'non caricata',elapsed:performance.now()});return;}
    D.week_start='2026-12-07';D.week_status='bozza';D.week_status_by_week={'2026-12-07':'bozza'};
    D.entries.MAR=[];v68ShowFinal('controls');
    const buttons=[...document.querySelectorAll('#p-controls button')].filter(b=>['Valida','Pubblica'].includes(b.textContent.trim()));
    buttons.forEach(b=>b.click());
    results.push({at,elapsed:performance.now(),buttons:buttons.length,state:D.week_status,ready:!!window.v83ApprovalReady?.()});
   },at);
  });
  await page.goto('http://127.0.0.1:'+inf.port,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__timing86.length===4);
  const x=await page.evaluate(()=>window.__timing86);
  assert(x.some(q=>q.buttons===2));for(const q of x){assert.ok(!q.ready);assert.ok(['bozza','non caricata'].includes(q.state));}
  await page.waitForFunction(()=>window.__GOPV_READY__===true);
  console.log('PASS avvio CPU '+rate+'x, click tentati a 0,3/2/3/4,5 s: '+JSON.stringify(x.map(v=>({ms:Math.round(v.elapsed),buttons:v.buttons??0,state:v.state}))));
  await page.close();
 }
 const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});
 try{assert.equal(db.prepare("SELECT COUNT(*) n FROM snapshots WHERE kind IN ('validata','pubblicata')").get().n,0);assert.equal(db.prepare("SELECT COUNT(*) n FROM weeks WHERE status IN ('validata','pubblicata')").get().n,0);}finally{db.close();}
 console.log('PASS SQLite: nessuno stato definitivo o snapshot dopo i tentativi anticipati');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();if(srv.exitCode===null){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}fs.rmSync(root,{recursive:true,force:true});});
