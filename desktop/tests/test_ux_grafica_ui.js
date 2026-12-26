'use strict';
// Revisione UX/UI 15/12 (blocco B): prova grafica di Home e Pianificazione (settimana) su 40 combinazioni
// = 8 risoluzioni × 5 zoom del browser (90/100/110/125/150 %). Lo zoom è emulato come in Chromium: area CSS = L/zoom × A/zoom.
// Dati SINTETICI: negozio «Ravenna» (33 persone, 8 reparti, attività, ferie) con una settimana compilata a rotazione.
// Per ogni combinazione: nessuno scorrimento orizzontale della pagina, azione principale visibile nella prima schermata,
// nessun testo sotto 11 px, nessun errore JavaScript. In Pianificazione inoltre: persone visibili per intero nella prima
// schermata ≥ 12 a 1366×768 e ≥ 20 a 1920×1080 (zoom 100 %), intestazione dei giorni e colonna dei nomi fisse.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const RES=[[1920,1080],[1600,900],[1536,864],[1366,768],[1280,720],[1024,768],[768,1024],[390,844]],ZOOM=[0.9,1,1.1,1.25,1.5];
const delay=t=>new Promise(r=>setTimeout(r,t));
const home=fs.mkdtempSync(path.join(os.tmpdir(),'uxg-'));fs.mkdirSync(path.join(home,'Documents'));
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
(async()=>{let inf;for(let i=0;i<200&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch();const fail=[],out=[];
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
  await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVCal&&window.GOPVRisorse&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
  const made=await p.evaluate('('+seed.toString()+')()');a.equal(made.persone,33);
  // settimana compilata a rotazione (solo per la prova grafica): 5 giorni su 7, turni pieni o spezzati
  await p.evaluate(()=>{const G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];const names=Object.keys(D.turni_db);
   for(const [gi,g] of G.entries())D.entries[g]=names.map((n,i)=>{const off=(i+gi)%7>=5,abs=(D.ferie_annuali?.[2026]?.[n]||{})[GOPVCal.weekDates(D.week_start)[gi]];
    if(abs)return {dipendente:n,_grp:D.turni_db[n].gruppo_presidio,causale:'FERIE'};if(off)return {dipendente:n,_grp:D.turni_db[n].gruppo_presidio};
    return i%2?{dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:'09:00',u1:'13:00',e2:'15:00',u2:'19:00'}:{dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:g==='DOM'?'10:00':'11:00',u1:'18:00'};});
   gopvSaveNow?.('manual');});
  for(const view of ['home','planning']){
   await p.setViewportSize({width:1366,height:768});await p.locator(`#gopv-nav [data-nav="${view}"]`).click();await delay(900);
   for(const [w,h] of RES)for(const z of ZOOM){const vw=Math.round(w/z),vh=Math.round(h/z);await p.setViewportSize({width:vw,height:vh});await delay(250);
    await p.evaluate(()=>{window.scrollTo(0,0);window.dispatchEvent(new Event('resize'));});await delay(120);
    const m=await p.evaluate(view=>{const de=document.documentElement,vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};
     const panel=[...document.querySelectorAll('#panels>.panel.on')][0];
     const prim=view==='home'?panel?.querySelector('.gopv-home .next'):[...(panel?.querySelectorAll('.u-head .ds-btn')||[])].find(b=>/Verifica e pubblica/.test(b.textContent));
     const pr=prim?.getBoundingClientRect();const primOk=!!pr&&pr.width>0&&pr.top>=0&&pr.bottom<=innerHeight&&pr.left>=0&&pr.right<=innerWidth;
     let minFont=99,small='';for(const e of panel.querySelectorAll('*')){if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;if(!vis(e))continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<minFont){minFont=f;small=e.tagName+'.'+e.className+' «'+e.textContent.trim().slice(0,24)+'»';}}
     let rows=0,sticky=null;if(view==='planning'){const wrap=panel.querySelector('.u-gridwrap'),wr=wrap?.getBoundingClientRect();
      rows=[...panel.querySelectorAll('#u-week tbody tr[data-person]')].filter(r=>{const b=r.getBoundingClientRect();return b.top>=Math.max(0,wr.top)&&b.bottom<=Math.min(innerHeight,wr.bottom)+0.5;}).length;
      const th=panel.querySelector('#u-week thead th'),nm=panel.querySelector('#u-week tbody th.nm');sticky=getComputedStyle(th).position==='sticky'&&getComputedStyle(nm).position==='sticky';}
     return {over:de.scrollWidth-de.clientWidth,primOk,minFont,small,rows,sticky};},view);
    const tag=`${view} ${w}×${h} @${Math.round(z*100)}%`;out.push({tag,...m});
    const n0=fail.length;
    if(m.over>1)fail.push(`${tag}: scorrimento orizzontale ${m.over}px`);
    if(!m.primOk)fail.push(`${tag}: azione principale non visibile nella prima schermata`);
    if(m.minFont<11)fail.push(`${tag}: testo a ${m.minFont}px (${m.small})`);
    if(view==='planning'&&m.sticky===false)fail.push(`${tag}: intestazione o nomi non fissi`);
    // Caratteri un po' più larghi di quelli di questa macchina (altro PC, altro sistema): la testata resta su una riga e la griglia piena
    if(view==='planning'&&z===1&&w===1366&&h===768){const wide=await p.evaluate(async()=>{const st=document.createElement('style');st.textContent='#panels *{letter-spacing:.3px!important}';document.head.append(st);window.dispatchEvent(new Event('resize'));await new Promise(r=>setTimeout(r,200));
      const q=document.querySelector('#panels>.panel.on'),out={head:q.querySelector('.u-head').offsetHeight,over:document.documentElement.scrollWidth-document.documentElement.clientWidth};st.remove();window.dispatchEvent(new Event('resize'));return out;});
     if(wide.head>45||wide.over>1)fail.push(`${tag}: con caratteri più larghi la testata va a capo (${wide.head}px) o esce dalla pagina (${wide.over}px)`);}
    if(view==='planning'&&z===1&&w===1366&&h===768&&m.rows<12)fail.push(`${tag}: ${m.rows} persone visibili (minimo 12)`);
    if(view==='planning'&&z===1&&w===1920&&h===1080&&m.rows<20)fail.push(`${tag}: ${m.rows} persone visibili (minimo 20)`);
    if(fail.length>n0&&process.env.UX_SHOTS)await p.screenshot({path:path.join(process.env.UX_SHOTS,tag.replace(/[^\w]+/g,'_')+'.png')});}}
  if(errs.length)fail.push('errori JavaScript: '+errs.join(' | '));
  const r=out.filter(x=>/^planning (1366×768|1920×1080) @100%/.test(x.tag)).map(x=>`${x.tag.split(' ')[1]}: ${x.rows} persone`).join(', ');
  fs.writeFileSync(path.join(os.tmpdir(),'ux_grafica_misure.json'),JSON.stringify(out,null,1));
  a.deepEqual(fail,[],fail.join('\n'));
  console.log(`PASS 80 prove grafiche (Home e Pianificazione × 8 risoluzioni × 5 zoom): nessuno scorrimento orizzontale, azione principale visibile, testo ≥ 11 px; ${r}`);
 }finally{await b.close();srv.kill();}
})().catch(e=>{console.error(e.message||e);process.exit(1);});
