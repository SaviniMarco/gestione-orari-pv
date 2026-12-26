'use strict';
// Revisione straordinaria 17/12, blocco E: tutte le pagine del menu su 1366×768, 1536×864 e 1920×1080 a zoom
// 100/125/150 % (zoom EMULATO come in Chromium: area CSS = L/zoom × A/zoom). Dati SINTETICI (negozio «Ravenna», 33 persone).
// Per ogni pagina e combinazione: la pagina si apre, ha contenuto, nessuno scorrimento orizzontale della pagina, nessun
// testo sotto 11 px, ogni pulsante visibile ha un nome, nessun id HTML duplicato nel documento, nessun errore JavaScript. Risultati in GOPV_RS_OUT (facoltativo).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const RES=[[1366,768],[1536,864],[1920,1080]],ZOOM=[1,1.25,1.5];
const PAGES=['home','db','ferie','prod','att','cal330','planning','colab','controls','report','rules','master','backup'];
const delay=t=>new Promise(r=>setTimeout(r,t));
const home=fs.mkdtempSync(path.join(os.tmpdir(),'rsp-'));fs.mkdirSync(path.join(home,'Documents'));
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
(async()=>{let inf;for(let i=0;i<200&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch();const fail=[],out=[];
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
  await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVCal&&window.GOPVRisorse&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
  const made=await p.evaluate('('+seed.toString()+')()');a.equal(made.persone,33);
  await p.evaluate(()=>{const G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];const names=Object.keys(D.turni_db);
   for(const [gi,g] of G.entries())D.entries[g]=names.map((n,i)=>(i+gi)%7>=5?{dipendente:n,_grp:D.turni_db[n].gruppo_presidio}:{dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:'09:00',u1:'13:00',e2:'15:00',u2:'19:00'});gopvSaveNow?.('manual');});
  for(const view of PAGES){
   await p.setViewportSize({width:1366,height:768});await p.locator(`#gopv-nav [data-nav="${view}"]`).click();await delay(1200);
   for(const [w,h] of RES)for(const z of ZOOM){await p.setViewportSize({width:Math.round(w/z),height:Math.round(h/z)});await delay(250);
    await p.evaluate(()=>{window.scrollTo(0,0);window.dispatchEvent(new Event('resize'));});await delay(150);
    const m=await p.evaluate(()=>{const de=document.documentElement,vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
     const panel=document.querySelector('#panels>.panel.on');const text=(panel?.innerText||'').trim().length;
     let minFont=99,small='';for(const e of panel?.querySelectorAll('*')||[]){if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(!vis(e))continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<minFont){minFont=f;small=e.tagName+'.'+e.className+' «'+e.textContent.trim().slice(0,30)+'»';}}
     const noName=[...(panel?.querySelectorAll('button,[role=button]')||[])].filter(x=>vis(x)&&!(x.textContent.trim()||x.getAttribute('aria-label')||x.title)).map(x=>x.outerHTML.slice(0,80));
     const ids={};for(const e of document.querySelectorAll('[id]'))ids[e.id]=(ids[e.id]||0)+1;const dupIds=Object.keys(ids).filter(k=>ids[k]>1);
     return {over:de.scrollWidth-de.clientWidth,text,minFont,small,noName,dupIds};});
    const tag=`${view} ${w}×${h} @${Math.round(z*100)}%`;out.push({tag,...m});
    if(m.text<40)fail.push(tag+': pagina vuota');if(m.over>1)fail.push(tag+': scorrimento orizzontale '+m.over+' px');
    if(m.minFont<11)fail.push(tag+': testo '+m.minFont+' px '+m.small);if(m.noName.length)fail.push(tag+': pulsanti senza nome '+m.noName.length+' '+m.noName[0]);if(m.dupIds.length)fail.push(tag+': id HTML duplicati '+m.dupIds.slice(0,5).join(','));}
   if(errs.length)fail.push(view+': errori JavaScript '+errs.splice(0).join(' | ').slice(0,300));
  }
  if(process.env.GOPV_RS_OUT)fs.writeFileSync(process.env.GOPV_RS_OUT,JSON.stringify(out,null,1));
  console.log(`${out.length} combinazioni (${PAGES.length} pagine × ${RES.length} risoluzioni × ${ZOOM.length} zoom emulati), ${fail.length} problemi`);
  a.deepEqual(fail,[],fail.join('\n'));
  console.log('PASS tutte le pagine del menu: contenuto, nessuno scorrimento orizzontale, testo ≥ 11 px, pulsanti con nome, nessun id HTML duplicato, nessun errore JavaScript');
 }finally{await b.close();srv.kill();try{fs.rmSync(home,{recursive:true,force:true});}catch{}}
})().catch(e=>{console.error(e.message||e);process.exit(1);});
