'use strict';
// Fase 7 · coerenza dei dati nel programma reale (server desktop + SQLite + Chromium), solo dati sintetici.
// 1. Orari di apertura: un database della versione 89 con la vecchia copia della Produttività viene migrato all'avvio
//    (copia archiviata, nessuna perdita) e le differenze diventano, su richiesta, eccezioni per data.
// 2. Produttività nella nuova pagina: FTE stimato manuale / da contratti, incolla da Excel, consuntivo parziale.
// 3. Obiettivo per fascia identico in Produttività, vista giorno, controllo (minimo) e file per Colab, anche dopo
//    «Obiettivi giornalieri → Applica»; nessuna variazione dopo la validazione.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fase7-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const until=async(p,fn,arg,msg)=>{for(let i=0;i<150;i++){if(await p.evaluate(fn,arg))return;await delay(100);}throw new Error('Condizione non raggiunta: '+msg);};
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 const boot=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVOpening);await p.waitForTimeout(4200);};
 await p.goto('http://127.0.0.1:'+info.port);await boot();
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const nav=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await p.locator('#panels>.panel.on>.ui90, #panels>.panel.on>.gopv-home').first().waitFor();};

 // 1. Database della versione 89 salvato in SQLite con la copia orari della Produttività; riapertura del programma.
 const store=await p.evaluate(()=>({DOM:GOPVOpening.base(D,'DOM'),SAB:GOPVOpening.base(D,'SAB'),week:D.week_start}));
 await p.evaluate(async()=>{const S=JSON.parse(JSON.stringify(D));S.produttivita.orari_apertura_gg={DOM:{dal:'10:00',al:'18:00'},SAB:{dal:'09:00',al:'21:00'},LUN:{dal:GOPVOpening.base(D,'LUN').a,al:GOPVOpening.base(D,'LUN').b}};
  delete S.scheduler_cfg._opening_migration90;
  // anche in memoria: un salvataggio automatico in sospeso alla chiusura della pagina riscrive lo stesso database 89.
  Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,JSON.parse(JSON.stringify(S)));await GOPVDesktop.saveState(JSON.stringify(S),'manual');});
 await p.reload();await boot();
 const mig=await p.evaluate(()=>({copy:D.produttivita.orari_apertura_gg,arch:D.produttivita._orari_apertura_gg_v89?.values,diffs:D.scheduler_cfg._opening_migration90?.diffs?.map(x=>x.g),dom:GOPVOpening.base(D,'DOM'),status:D.week_status_by_week?.[D.week_start]||D.week_status}));
 a.deepEqual(mig.copy,{},'vecchia copia svuotata');a.equal(mig.arch.DOM.al,'18:00','copia archiviata, nessun dato perso');
 a.deepEqual(mig.diffs,['DOM'],'solo la domenica era diversa (SAB 09–21 = valore predefinito storico, LUN = orario del negozio)');
 a.deepEqual(mig.dom,store.DOM,'l’orario del negozio non cambia da solo');
 await nav('rules');const adopt=p.locator('#p-rules .ui90 [data-u="adopt"]');await adopt.waitFor();
 a.match(await p.locator('#p-rules .ui90 .u-topic-ed').innerText(),/DOM/);
 await adopt.click();
 const ev=await p.evaluate(()=>{const d=GOPV86.day(D.week_start,6),ev=GOPV86.get(GOPV86.book(D.produttivita),+d.slice(0,4)).events?.[d];const c=GOPVWeekAudit.effectiveConfig(D);
  return {ev:ev&&{type:ev.type,from:ev.from,to:ev.to},open:GOPV86UI.open('DOM'),eff:[c.apertura_gg.DOM,c.chiusura_gg.DOM],base:GOPVOpening.base(D,'DOM'),pending:!!D.scheduler_cfg._opening_migration90};});
 a.deepEqual(ev.ev,{type:'Apertura straordinaria',from:'10:00',to:'18:00'});a.deepEqual(ev.open,[600,1080],'Produttività: eccezione della data');
 a.deepEqual(ev.eff,['10:00','18:00'],'controllo e Colab: stessa eccezione');a.deepEqual(ev.base,store.DOM,'orario standard invariato');a.equal(ev.pending,false);
 await until(p,async()=>{const x=JSON.parse((await GOPVDesktop.loadState()).payload);return x.produttivita._orari_apertura_gg_v89&&!x.scheduler_cfg._opening_migration90&&JSON.stringify(x.produttivita.orari_apertura_gg)==='{}';},null,'migrazione salvata in SQLite');
 console.log('PASS orari: database 89 migrato all’avvio (copia archiviata in SQLite), differenza DOM trasformata in eccezione per data, orario standard invariato');

 // 2. Produttività: FTE stimato, ricavi consuntivi parziali, incolla da Excel.
 await nav('prod');const fte=p.locator('#p-prod .ui90 input[data-prod-field="fte_cons"]');await fte.fill('9');await fte.press('Tab');
 await until(p,()=>D.produttivita._fteConsMode85==='manual'&&D.produttivita.fte_cons===9,null,'FTE manuale');
 const est=await p.evaluate(()=>({h:calcOreDispoConsuntivo(),shown:document.getElementById('u-prod-esth')?.textContent,auto:document.querySelector('#u-prod-est [data-u="fteauto"]').disabled}));
 a.equal(est.shown,est.h.toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' h');a.equal(est.auto,false,'«Da contratti» disponibile con valore manuale');
 await p.locator('#u-prod-est [data-u="fteauto"]').click();
 await until(p,()=>D.produttivita._fteConsMode85==='db'&&Math.abs(D.produttivita.fte_cons-_fteConsPresidioAttivo())<1e-9,null,'FTE da contratti');
 const kpi=await p.evaluate(()=>{const g=D.produttivita.giorni,w=GOPVWeek.model(D),days=g.map((x,i)=>i).filter(i=>Number(g[i].ricavi_cons)>0);
  const cons=days.reduce((s,i)=>s+Number(g[i].ricavi_cons),0),bdg=days.reduce((s,i)=>s+Number(g[i].ricavi_bdg),0),hrs=days.reduce((s,i)=>s+w.dayTotals[i].hours,0);
  return {txt:document.querySelector('#p-prod .ui90 .u-kpis').innerText,pct:((cons/bdg-1)*100),prod:cons/hrs,n:days.length};});
 a.ok(kpi.n>0&&kpi.n<7,'seed con consuntivo parziale');
 a.ok(kpi.txt.includes('su '+kpi.n+' giorni'),'il consuntivo parziale è dichiarato');
 a.ok(kpi.txt.includes(kpi.prod.toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' €/h'),'produttività consuntiva sui soli giorni con consuntivo');
 await p.locator('#p-prod .ui90 [data-u="tab"][data-k="traffic"]').click();await p.locator('#p-prod .ui90 [data-u="day"][data-k="LUN"]').first().click();
 const first=p.locator('#u-slots input[data-g="LUN"]').first(),firstHour=await first.getAttribute('data-ora');
 await first.focus();await p.evaluate(()=>{const t=document.activeElement,dt=new DataTransfer();dt.setData('text/plain',['12','25','40','55','60','48','35','42','66','80','74','30','15'].join('\n'));t.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 await until(p,h=>Number(D.produttivita.curva_ingressi?.LUN?.[h])===12,firstHour,'incolla');
 const pasted=await p.evaluate(()=>Object.values(D.produttivita.curva_ingressi.LUN).filter(v=>v!=null).length);a.ok(pasted>=10,'blocco incollato su più fasce');
 await p.waitForFunction(()=>document.querySelectorAll('#u-slots .u-chip.warn').length>0);
 console.log('PASS produttività: FTE manuale e da contratti, ore stimate mostrate = calcolo, consuntivo parziale confrontato con gli stessi giorni, incolla da Excel e Money Time');

 // 3. Obiettivo per fascia: Produttività = vista giorno = controllo (minimo) = file per Colab.
 const coherence=async label=>{const r=await p.evaluate(async()=>{// file per Colab realmente generato (salvato nell’archivio calcoli della cartella temporanea), letto prima della scrittura.
   let payload=null;const prep=window.v79PrepareSolverInput;window.v79PrepareSolverInput=x=>{const o=prep(x);payload=JSON.parse(JSON.stringify(o));return o;};
   try{await _schExportJSON();}finally{window.v79PrepareSolverInput=prep;}
   const rows=GOPV86UI.slotTable('*'),dem=GOPVWeek.demand(D),bad=[];const audit=GOPVWeekAudit.forState(D);
   for(const r of rows){const [g,k]=r.key.split('|'),colab=payload.presidio[g]?.[k]??payload.presidio_min[g]?.[k];
    if(colab!==r.goal)bad.push(r.key+' colab '+colab+' ≠ '+r.goal);
    if(payload.presidio_min[g]?.[k]!==r.minimum)bad.push(r.key+' minimo colab '+payload.presidio_min[g]?.[k]+' ≠ '+r.minimum);
    if(dem.theoretical[r.key]!==r.goal)bad.push(r.key+' vista giorno '+dem.theoretical[r.key]);
    const cov=audit.coverage(g).slots.filter(s=>s.t>=GOPV86.time(k)&&s.t<GOPV86.time(k)+60);if(cov.some(s=>s.required!==r.minimum))bad.push(r.key+' controllo '+cov.map(s=>s.required));}
   const day=GOPVWeek.dayCoverage(D,'LUN',dem),need=day.slots.filter(s=>s.need!=null).every(s=>s.need===dem.theoretical['LUN|'+String(Math.floor(s.t/60)).padStart(2,'0')+':00']);
   return {bad,n:rows.length,need,src:[...new Set(rows.map(r=>r.goalSource))]};});
  a.deepEqual(r.bad,[],label);a.ok(r.n>50,'fasce confrontate');a.equal(r.need,true,'vista giorno: obiettivo per ogni fascia di 30 minuti');return r;};
 const r1=await coherence('budget distribuito');a.ok(r1.src.includes('automatico'),'obiettivi automatici (curva ingressi × ore disponibili, D-100) presenti');
 await p.locator('#p-prod .ui90 [data-u="tab"][data-k="targets"]').click();
 const promo=p.locator('#u-targets input[data-v69="SAB"][data-k="promo_pct"]');await promo.fill('20');await promo.press('Tab');
 await until(p,()=>D.wfm_v69.daily.SAB.promo_pct===20,null,'promo SAB');
 await p.locator('#u-targets [data-u="apply"][data-k="SAB"]').click();
 const applied=await p.evaluate(()=>{const x=v69Calc().SAB,rows=GOPV86UI.slotTable('SAB'),hours=rows.reduce((s,r)=>s+r.goal*((GOPV86.time(r.to)-GOPV86.time(r.from))/60),0);return {rec:x.recommended,hours,src:[...new Set(rows.map(r=>r.goalSource))],slots:rows.length};});
 a.deepEqual(applied.src,['obiettivo']);a.ok(Math.abs(applied.hours-applied.rec)<=applied.slots*0.5+1e-6,'ore applicate = ore raccomandate (promo compresa), a meno dell’arrotondamento a persone');
 const r2=await coherence('dopo Applica SAB');a.ok(r2.src.includes('obiettivo'));
 const before=await p.evaluate(()=>JSON.stringify(GOPV86UI.slotTable('*').map(r=>[r.key,r.goal,r.minimum])));
 // Validazione: con criticità bloccanti del controllo (stessi minimi) la settimana resta in bozza; obiettivi invariati.
 const val=await p.evaluate(async()=>{const errs=GOPVWeekAudit.forState(D).auditSchedule().errors.length,st0=D.week_status_by_week?.[D.week_start]||D.week_status;await v63SetWeekStatus('validata');await new Promise(r=>setTimeout(r,300));return {errs,st0,st:D.week_status_by_week?.[D.week_start]||D.week_status};});
 a.ok(val.errs>0,'settimana di prova con criticità bloccanti');a.equal(val.st,val.st0,'validazione respinta finché il controllo segnala errori');
 a.equal(await p.evaluate(()=>JSON.stringify(GOPV86UI.slotTable('*').map(r=>[r.key,r.goal,r.minimum]))),before,'il tentativo di validazione non cambia gli obiettivi');
 await coherence('dopo il tentativo di validazione');
 console.log('PASS coerenza: obiettivo e minimo per fascia identici in Produttività, vista giorno, controllo e file Colab (budget, Applica SAB con promo); validazione respinta con criticità, obiettivi invariati');
 // 4. Barra superiore unica: un comando per funzione, nessun doppione del menu di sinistra, comandi esistenti.
 await nav('home');
 const top=await p.evaluate(()=>{const t=document.getElementById('gopv-top'),vis=e=>!!e.getClientRects().length;
  const labels=[...t.querySelectorAll('button,summary')].map(b=>(b.getAttribute('aria-label')||b.textContent).trim());
  return {labels,legacy:[document.querySelector('header'),document.getElementById('v75-tools')].some(vis),missing:[...t.querySelectorAll('[data-fn]')].map(b=>b.dataset.fn).filter(f=>typeof window[f]!=='function'),
   dup:labels.filter(l=>/Regole|Backup|Importa|Impostazioni|Controllo completo|Richieste\b|Zucchetti|Apri dati/.test(l))};});
 a.equal(top.legacy,false,'una sola barra visibile');a.deepEqual(top.missing,[],'ogni voce del menu chiama una funzione esistente');a.deepEqual(top.dup,[],'nessun doppione del menu di sinistra');
 const w0=await p.evaluate(()=>D.week_start);await p.locator('#gopv-top [data-t="next"]').click();
 await until(p,w=>{const d=new Date(w+'T00:00:00');d.setDate(d.getDate()+7);return D.week_start===d.toISOString().slice(0,10)||D.week_start===d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');},w0,'settimana successiva');
 a.equal(await p.locator('#gopv-top-wk').innerText(),await p.evaluate(()=>GOPVUI.weekLabel(D)),'etichetta della settimana aggiornata');
 await p.locator('#gopv-top [data-t="prev"]').click();await until(p,w=>D.week_start===w,w0,'settimana precedente');
 await p.locator('#gopv-top-state').click();await p.locator('#p-controls.on').waitFor();
 await p.locator('#gopv-top-more summary').click();await p.locator('#gopv-top [data-t="classic"]').click();
 a.equal(await p.evaluate(()=>!!document.querySelector('header').getClientRects().length&&!document.getElementById('gopv-top').getClientRects().length),true,'barra precedente ripristinabile');
 await p.locator('#gopv-top-back').click();a.equal(await p.evaluate(()=>document.body.classList.contains('gopv-top91')),true,'ritorno alla barra nuova');
 console.log('PASS barra superiore: una sola barra, voci esistenti e senza doppioni, settimana ‹ ›, stato → Verifica e pubblica, barra precedente ripristinabile');

 // 5. Verifica di ogni schermata: pulsanti con un’azione esistente, campi con un nome leggibile, schede e argomenti apribili senza errori.
 const screens=['home','db','rules','prod','ferie','planning','colab','controls','report'],report=[];
 for(const id of screens){await nav(id);
  const tabs=await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on>.ui90 [data-u="tab"],#panels>.panel.on>.ui90 [data-u="topic"]')].map(b=>b.dataset.k));
  for(const k of [null,...tabs]){if(k)await p.locator(`#panels>.panel.on>.ui90 [data-u="tab"][data-k="${k}"],#panels>.panel.on>.ui90 [data-u="topic"][data-k="${k}"]`).first().click();await delay(120);
   const r=await p.evaluate(()=>{const box=document.querySelector('#panels>.panel.on>.ui90, #panels>.panel.on>.gopv-home');if(!box)return null;const vis=e=>!!e.getClientRects().length;
    const bad=[];for(const b of box.querySelectorAll('button')){if(!vis(b))continue;const u=b.dataset.u;
     if(u==='go'){const [fn]=JSON.parse(b.dataset.args);if(typeof window[fn]!=='function')bad.push('funzione assente '+fn);}
     else if(!u&&!b.getAttribute('onclick')&&!b.closest('form,summary,[data-u-det]')&&b.type!=='submit'&&!Object.keys(b.dataset).length)bad.push('pulsante senza azione «'+b.textContent.trim().slice(0,30)+'»');}
    for(const i of box.querySelectorAll('input,select,textarea')){if(!vis(i)||i.type==='hidden')continue;if(!(i.getAttribute('aria-label')||i.labels?.length||i.title||i.placeholder))bad.push('campo senza nome '+(i.name||i.dataset.num||i.className));}
    return {bad,buttons:[...box.querySelectorAll('button')].filter(vis).length,fields:[...box.querySelectorAll('input,select')].filter(vis).length};});
   if(r)report.push({id,k,...r});}}
 const problems=report.flatMap(r=>r.bad.map(x=>r.id+(r.k?'/'+r.k:'')+': '+x));
 a.deepEqual(problems,[],'pulsanti e campi verificati');a.ok(report.length>=20,'schermate e schede verificate: '+report.length);
 console.log('PASS verifica schermate: '+report.length+' viste, '+report.reduce((s,r)=>s+r.buttons,0)+' pulsanti e '+report.reduce((s,r)=>s+r.fields,0)+' campi con azione o nome verificati');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
