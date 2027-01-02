'use strict';
// Revisione UX/UI: screenshot reali e inventario delle schermate su una cartella dati (copia, l'originale non cambia).
// Uso: node tests/ux/cattura.js <home_scenario> <cartella_uscita> [--viste=tutte|home,planning,...] [--misure=1366x768@1,1920x1080@1] [--inventario]
// misura LxA@zoom: lo zoom del browser è emulato come in Chromium (area CSS = L/zoom × A/zoom, densità = zoom).
// Uscita: PNG <vista>_<L>x<A>_<zoom>.png, misure.json (overflow orizzontale, righe persone visibili, font minimo) e,
// con --inventario, inventario.json (titoli, schede, pulsanti, campi di ogni schermata).
const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const [SRC,OUT]=process.argv.slice(2).map(x=>x&&path.resolve(x));if(!SRC||!OUT){console.error('uso: cattura.js <home> <out>');process.exit(2);}
const arg=(k,d)=>{const a=process.argv.find(x=>x.startsWith('--'+k+'='));return a?a.split('=')[1]:d;};
const INV=process.argv.includes('--inventario');
const SIZES=arg('misure','1366x768@1,1920x1080@1').split(',').map(s=>{const m=/^(\d+)x(\d+)@([\d.]+)$/.exec(s);return {w:+m[1],h:+m[2],z:+m[3]};});
const delay=t=>new Promise(r=>setTimeout(r,t));
const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
(async()=>{fs.mkdirSync(OUT,{recursive:true});const home=fs.mkdtempSync(path.join(os.tmpdir(),'uxcap-'));fs.cpSync(SRC,home,{recursive:true});
 for(const f of ['server.json','server.lock'])fs.rmSync(path.join(home,'GestioneOrariPV',f),{force:true});
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..','..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:process.env.UX_TODAY||'2026-12-14'},stdio:'ignore'}));
 let inf;for(let i=0;i<300&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch();const misure=[],inventario={};
 for(const S of SIZES){const vw=Math.round(S.w/S.z),vh=Math.round(S.h/S.z);
  const ctx=await b.newContext({viewport:{width:vw,height:vh},deviceScaleFactor:S.z});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
  await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>9000);
  const nav=await p.evaluate(()=>[...document.querySelectorAll('#gopv-nav [data-nav]')].filter(b=>!b.hidden).map(b=>({id:b.dataset.nav,label:b.innerText.trim()})));
  const want=arg('viste','tutte');const views=[];
  for(const n of nav)if(want==='tutte'||want.split(',').includes(n.id))views.push({key:n.id,label:n.label,go:async()=>{await p.locator(`#gopv-nav [data-nav="${n.id}"]`).click();}});
  if(want==='tutte'||want.split(',').includes('planning-giorno'))views.push({key:'planning-giorno',label:'Pianificazione (giorno)',go:async()=>{await p.locator('#gopv-nav [data-nav="planning"]').click();await delay(500);await p.locator('[data-u="mode"][data-k="day"]:visible').first().click().catch(()=>{});}});
  for(const v of views){await v.go();await delay(1500);await p.evaluate(()=>window.scrollTo(0,0));
   const tag=`${v.key}_${S.w}x${S.h}_${Math.round(S.z*100)}`;await p.screenshot({path:path.join(OUT,tag+'.png')});
   const m=await p.evaluate(()=>{const de=document.documentElement,vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
    // righe persona visibili per intero nella prima schermata (griglia settimana)
    const rows=[...document.querySelectorAll('[data-person],[data-dip],tr[data-name],.u-grid tr[data-n],.ui90 tbody tr')].filter(vis);const vh=innerHeight;
    const fullRows=rows.filter(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=vh;}).length;
    let minFont=99,small=0;const piccoli=[];for(const e of document.querySelectorAll('body *')){if(!e.childNodes.length||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(!vis(e))continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<minFont)minFont=f;if(f<11){small++;if(piccoli.length<6)piccoli.push(e.tagName+'.'+(e.className||'')+' «'+e.textContent.trim().slice(0,20)+'» '+f+'px');}}
    const panel=[...document.querySelectorAll('[id^="p-"]')].find(vis);
    return {overflowX:de.scrollWidth>de.clientWidth+1,scrollW:de.scrollWidth,clientW:de.clientWidth,docH:de.scrollHeight,fullRows,minFont,testiSotto11:small,piccoli,pannello:panel?.id||null};});
   misure.push({vista:v.key,w:S.w,h:S.h,zoom:S.z,...m,errori:errs.splice(0)});
   if(INV&&!inventario[v.key])inventario[v.key]=await p.evaluate(label=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};const T=e=>e.innerText.replace(/\s+/g,' ').trim().slice(0,90);
    const panel=[...document.querySelectorAll('[id^="p-"]')].find(vis)||document.body;
    return {menu:label,pannello:panel.id,titoli:[...panel.querySelectorAll('h1,h2,h3')].filter(vis).map(T).filter(Boolean),
     schede:[...panel.querySelectorAll('[role="tab"],.u-seg button,.tabs button,[data-tab]')].filter(vis).map(T).filter(Boolean),
     pulsanti:[...new Set([...panel.querySelectorAll('button,a.ds-btn,summary')].filter(vis).map(T).filter(Boolean))],
     campi:[...panel.querySelectorAll('input,select,textarea')].filter(vis).length};},v.label);}
  await ctx.close();}
 fs.writeFileSync(path.join(OUT,'misure.json'),JSON.stringify(misure,null,1));if(INV)fs.writeFileSync(path.join(OUT,'inventario.json'),JSON.stringify(inventario,null,1));
 await b.close();console.log(JSON.stringify({schermate:misure.length,out:OUT}));process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
