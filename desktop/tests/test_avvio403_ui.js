'use strict';
// BUG-403: la ricostruzione dei pannelli (avvio, cambio settimana, importazioni) deve lasciare aperta la pagina in cui si è,
// anche per le pagine aggiunte dai moduli. Prima Backup, Prepara, Excel unico… finivano su «Genera orario». Dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/curva100_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'avv-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>5000);
 await p.evaluate('('+seed.toString()+')({scenario:"R"})');
 const ids=await p.locator('#gopv-nav [data-nav]').evaluateAll(L=>L.map(x=>x.dataset.nav));const ko=[];
 for(const id of ids){await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(250);
  const r=await p.evaluate(()=>{const on=()=>document.querySelector('#panels>.panel.on')?.id||'';const x=on();buildTabs();return [x,on(),(document.querySelector('#panels>.panel.on')?.innerText||'').trim().length>20];});
  if(r[0]!==r[1])ko.push(id+': '+r[0]+' → '+r[1]);await delay(400);
  a.ok(await p.evaluate(()=>(document.querySelector('#panels>.panel.on')?.innerText||'').trim().length>20),id+': pagina vuota dopo la ricostruzione');}
 a.deepEqual(ko,[],'pagine perse');a.deepEqual(errors,[]);console.log('PASS dopo la ricostruzione resta aperta la stessa pagina:',ids.length,'voci di menu');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
