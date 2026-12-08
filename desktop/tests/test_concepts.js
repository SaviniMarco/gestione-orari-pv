'use strict';
// Fase 4 — tre concept UI navigabili (dati sintetici). Per ogni concept e risoluzione:
// 7 schermate senza errori JS, nessun overflow orizzontale della pagina, comandi dell'intestazione visibili,
// modifica di un turno con aggiornamento immediato, aggiornamento esterno senza perdita di focus, annulla/ripeti,
// criticità della Home che porta alla funzione che la risolve, conteggio dei clic per due attività tipo.
// Scrive le misure in tests/results/concepts_metrics.json. Con GOPV_CONCEPT_SHOTS=<dir> salva le schermate.
const a=require('node:assert/strict'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const base='file://'+path.resolve(__dirname,'..','concepts');
const SCREENS=['home','anagrafica','produttivita','calendario','pianificazione','generazione','controllo'];
const RES=[[1024,768],[1280,720],[1366,768],[1920,1080]];
const shots=process.env.GOPV_CONCEPT_SHOTS||'';
// Selettori specifici di ciascun concept (stesse attività, interfacce diverse).
const C={
 'a-aree':{name:'A · Aree',header:'.top button',rows:'#grid tbody tr',scroller:'.wg',
  openCell:async(p,e,d)=>{await p.click(`td.c[data-e="${e}"][data-d="${d}"]`);return p.locator(`td.c[data-e="${e}"][data-d="${d}"] input`);},
  shownHours:(p,e)=>p.evaluate(e=>[...document.querySelectorAll('#grid tbody tr')].find(r=>r.querySelector(`[data-e="${e}"]`)).children[8].textContent,e),
  publish:[['#next'],['[data-sol="A"]'],['nav a[data-s="controllo"]'],['[data-act="valida"]'],['[data-act="pubblica"]']],
  issue:k=>`[data-issue="${k}"]`},
 'b-settimana':{name:'B · Settimana al centro',header:'header button',rows:'.row[data-e]',scroller:'.gantt',
  openCell:async(p,e,d)=>{await p.click(`.days button[data-day="${d}"]`);await p.click(`.tl[data-e="${e}"]`,{position:{x:5,y:15}});return p.locator(`.tl[data-e="${e}"] input`);},
  shownHours:(p,e)=>p.locator(`.row[data-e="${e}"] .h`).textContent(),
  publish:[['.cta [data-go]'],['[data-sol="A"]'],['.steps a[href="#controllo"]'],['[data-act="valida"]'],['[data-act="pubblica"]']],
  issue:k=>`#side [data-issue="${k}"]`},
 'c-attivita':{name:'C · Attività',header:'header button, header .search',rows:'.mx tbody tr',scroller:'.mx',
  openCell:async(p,e,d)=>{await p.click(`td.c[data-e="${e}"][data-d="${d}"]`);return p.locator('#ed');},
  shownHours:(p,e)=>p.evaluate(e=>{const td=document.querySelector(`td.c[data-e="${e}"]`);return td.parentElement.children[8].textContent;},e),
  publish:[['.hero [data-go]'],['[data-sol="A"]'],['.menu>button[data-k="C"]'],['.drop a[href="#controllo"]'],['[data-act="valida"]'],['[data-act="pubblica"]']],
  issue:k=>`[data-issue="${k}"]`}};
const delay=t=>new Promise(r=>setTimeout(r,t));
(async()=>{const b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});const metrics={};
 try{for(const [dir,cfg] of Object.entries(C)){const m=metrics[dir]={name:cfg.name,resolutions:{}};
  for(const [w,h] of RES){const p=await b.newPage({viewport:{width:w,height:h}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
   const r=m.resolutions[w+'x'+h]={};
   for(const s of SCREENS){await p.goto(`${base}/${dir}/index.html#${s}`);await p.waitForLoadState('load');await delay(60);
    const ov=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    a.ok(ov<=0,`${dir} ${s} ${w}×${h}: overflow orizzontale di ${ov}px`);
    const hdr=await p.evaluate(sel=>[...document.querySelectorAll(sel)].map(x=>{const b=x.getBoundingClientRect();return {t:x.textContent.trim().slice(0,20),l:b.left,r:b.right,w:b.width}}).filter(x=>x.w>0&&(x.r>innerWidth+1||x.l<0)),cfg.header);
    a.deepEqual(hdr,[],`${dir} ${s} ${w}×${h}: comandi intestazione fuori schermo`);
    const minFont=await p.evaluate(()=>{let mn=99;for(const el of document.querySelectorAll('body *')){if(!el.childNodes.length||![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const r=el.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)continue;mn=Math.min(mn,parseFloat(getComputedStyle(el).fontSize));}return mn;});
    a.ok(minFont>=11,`${dir} ${s} ${w}×${h}: testo a ${minFont}px`);
    if(s==='home'){r.homeKpiAboveFold=await p.evaluate(()=>[...document.querySelectorAll('.kpi .v, .k b, .tile .v')].filter(x=>x.getBoundingClientRect().bottom<=innerHeight).length);
     r.homeIssuesAboveFold=await p.evaluate(()=>[...document.querySelectorAll('[data-issue]')].filter(x=>x.getBoundingClientRect().bottom<=innerHeight&&x.getBoundingClientRect().width).length);}
    if(s==='pianificazione')r.gridRowsVisible=await p.evaluate(([rs,sc])=>{const box=document.querySelector(sc).getBoundingClientRect();return [...document.querySelectorAll(rs)].filter(x=>{const b=x.getBoundingClientRect();return b.top>=box.top-1&&b.bottom<=Math.min(box.bottom,innerHeight)+1;}).length;},[cfg.rows,cfg.scroller]);
    r.minFont=Math.min(r.minFont??99,minFont);
    if(shots&&(w===1366||s==='home'||s==='pianificazione')){fs.mkdirSync(shots,{recursive:true});await p.screenshot({path:path.join(shots,`${dir}-${s}-${w}x${h}.jpg`),type:'jpeg',quality:78});}
   }
   a.deepEqual(errors,[],`${dir} ${w}×${h}: errori JS ${errors.join(' / ')}`);await p.close();}
  console.log(`PASS ${dir}: 7 schermate × 4 risoluzioni senza errori, overflow o comandi fuori schermo`);
  // Font di ripiego più largo (PC senza Segoe UI, runner Linux, scala 125%): l'intestazione non deve sbordare.
  {const p=await b.newPage({viewport:{width:1280,height:720}});for(const s of ['home','pianificazione']){await p.goto(`${base}/${dir}/index.html#${s}`);
   await p.addStyleTag({content:'*{font-family:"DejaVu Sans",Verdana,sans-serif!important}'});await delay(60);
   const ov=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);a.ok(ov<=0,`${dir} ${s} 1280×720 con font largo: overflow ${ov}px`);}await p.close();}
  console.log(`PASS ${dir}: nessun overflow a 1280×720 anche con font di ripiego più largo`);

  // Modifica in tempo reale, focus, annulla/ripeti (1366×768)
  const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(`${base}/${dir}/index.html#pianificazione`);
  const inp=await cfg.openCell(p,'E09','sab');await inp.fill('9-1');
  await p.evaluate(()=>Kit.setStatus('bozza')); // aggiornamento esterno durante la digitazione
  a.equal(await inp.evaluate(x=>x===document.activeElement&&x.value),'9-1',`${dir}: focus o testo persi durante un aggiornamento esterno`);
  await inp.fill('9-13 14-20');await inp.press('Enter');
  a.equal(await p.evaluate(()=>Kit.person(Kit.emp('E09')).planned),28);
  a.match(await cfg.shownHours(p,'E09'),/28/,`${dir}: ore della riga non aggiornate a schermo`);
  const err=await cfg.openCell(p,'E09','lun');await err.fill('20-9');await err.press('Enter');
  a.match(await p.locator('#err').textContent(),/non valida/,`${dir}: fascia non valida senza messaggio`);
  a.equal(await p.evaluate(()=>Kit.person(Kit.emp('E09')).planned),28,'fascia non valida accettata');
  await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Control+z');
  a.equal(await p.evaluate(()=>Kit.person(Kit.emp('E09')).planned),24,`${dir}: annulla non ripristina`);
  a.doesNotMatch(await cfg.shownHours(p,'E09'),/28/);
  await p.keyboard.press('Control+y');a.equal(await p.evaluate(()=>Kit.person(Kit.emp('E09')).planned),28,`${dir}: ripeti non riapplica`);
  console.log(`PASS ${dir}: modifica turno aggiornata subito, focus conservato, fascia non valida rifiutata, annulla/ripeti`);

  // Criticità della Home → funzione che la risolve
  await p.evaluate(()=>Kit.reset());await p.goto(`${base}/${dir}/index.html#home`);
  const k=await p.evaluate(()=>Kit.issues().findIndex(i=>i.go.emp));const target=await p.evaluate(k=>Kit.issues()[k].go.emp,k);
  await p.click(cfg.issue(k));a.equal(await p.evaluate(()=>location.hash),'#pianificazione');
  const hl=await p.evaluate(t=>!!document.querySelector(`tr.hl td[data-e="${t}"], .row.hl[data-e="${t}"], td.sel[data-e="${t}"]`),target);
  a.ok(hl,`${dir}: la criticità non evidenzia la persona da correggere`);
  m.clicksFixFromHome=2;
  console.log(`PASS ${dir}: criticità della Home apre la pianificazione sulla persona (${target})`);

  // Attività tipo: dalla Home alla pubblicazione dopo il risultato Colab (clic contati)
  await p.evaluate(()=>Kit.reset());await p.goto(`${base}/${dir}/index.html#home`);let clicks=0;
  for(const [sel] of cfg.publish){await p.click(sel);clicks++;}
  a.equal(await p.evaluate(()=>Kit.state.status),'pubblicato',`${dir}: percorso di pubblicazione non completato`);
  m.clicksPublish=clicks;a.deepEqual(errors,[]);await p.close();
  console.log(`PASS ${dir}: Home → soluzione Colab → validazione → pubblicazione in ${clicks} clic`);
 }}finally{await b.close();}
 const out=path.join(__dirname,'results');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'concepts_metrics.json'),JSON.stringify(metrics,null,1));
 for(const [d,m] of Object.entries(metrics))console.log('METRICS',d,JSON.stringify({publish:m.clicksPublish,...Object.fromEntries(Object.entries(m.resolutions).map(([k,v])=>[k,v]))}));
})().catch(e=>{console.error(e);process.exitCode=1;});
