'use strict';
// A2: nessun avviso o pannello Alert deve coprire i comandi della schermata attiva.
// Verifica a 1024×768, 1280×720, 1366×768 e 1920×1080 con pannello Alert aperto e 3 avvisi.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'dock-a2-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__);
 await p.waitForTimeout(4200);await p.getByRole('button',{name:'Configura il negozio',exact:true}).click();await p.locator('#p-db.on').waitFor();await p.locator('#gopv-nav [data-nav="controls"]').click();await p.locator('#p-controls.on').waitFor();await p.getByRole('button',{name:'Pubblica',exact:true}).waitFor();
 await p.evaluate(()=>{
  const many=Array.from({length:30},(_,i)=>({tipo:'presidio',colore:'#c00',msg:'Fascia '+i+': presidio 1/2'}));
  mostraAlertPanel(many,null);alert('Avviso di prova 1');alert('Validazione bloccata: prova');alert('Avviso di prova 3');});
 for(const [width,height] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){
  await p.setViewportSize({width,height});await p.waitForTimeout(150);
  const covered=await p.evaluate(()=>{const out=[];const panel=document.querySelector('#panels>.panel.on');
   for(const el of [...panel.querySelectorAll('button'),...document.querySelectorAll('#v75-tools button')]){
    const r=el.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden')continue;
    const x=r.left+r.width/2,y=r.top+r.height/2;if(y<0||y>innerHeight||x<0||x>innerWidth)continue;
    const top=document.elementFromPoint(x,y);if(top&&!el.contains(top)&&top.closest('#gopv-dock'))out.push(el.textContent.trim());}
   return out;});
  a.deepEqual(covered,[],width+'×'+height+': comandi coperti dal dock: '+covered.join(', '));
  a.equal(await p.evaluate(()=>document.body.classList.contains('gopv-dock-open')),true);
  const pub=p.getByRole('button',{name:'Pubblica',exact:true});await pub.scrollIntoViewIfNeeded();
  await pub.hover({trial:true});// UX-18: su settimana vuota Pubblica è disattivato; hover verifica che riceva il puntatore (non coperto dal dock)
  console.log('PASS dock '+width+'×'+height+': pannello Alert e avvisi non coprono i comandi');
 }
 await p.evaluate(()=>{document.querySelectorAll('#gopv-dock button').forEach(x=>{if(/Chiudi|×|✕/.test(x.textContent))x.click();});});
 await p.waitForFunction(()=>!document.body.classList.contains('gopv-dock-open'));
 console.log('PASS dock chiuso: lo spazio riservato viene liberato');
 a.deepEqual(errors,[],errors.join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
