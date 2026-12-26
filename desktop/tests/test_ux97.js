'use strict';
// Revisione interfaccia 97 (docs/AUDIT_UI_97.md, UX-01…UX-21) nel programma reale (server + SQLite + Chromium), dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const seed=require('./fixtures/curva100_seed.js');
const {norm}=(()=>{const g={};new (require('vm').Script)(fs.readFileSync(path.join(__dirname,'..','app','it-inputs.js'),'utf8')).runInNewContext({window:g,globalThis:g});return g.GOPVItInputs;})();
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ux97-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{
 // UX-06: normalizzazione degli orari a 24 ore
 for(const [i,o] of [['9','09:00'],['930','09:30'],['1930','19:30'],['9.30','09:30'],['9,3','09:30'],['19:00','19:00'],['24:00','24:00'],['','']])a.equal(norm(i),o,i);
 for(const i of ['25','12:75','abc','24:30'])a.equal(norm(i),null,i);
 console.log('PASS orari a 24 ore: 9 → 09:00, 930 → 09:30, 9,3 → 09:30; valori impossibili segnalati');
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));
 await p.evaluate('('+seed.toString()+')({scenario:"R"})');await delay(500);
 const nav=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(400);};

 // UX-01 / UX-10: Home con uno stato solo (A–G), niente «Avanzamento», indicatori su una riga, nessun allarme a settimana vuota
 await nav('home');await p.locator('.gopv-home').waitFor();
 const hm=await p.evaluate(()=>{const h=document.querySelector('.gopv-home');const k=[...h.querySelectorAll('.kpis > *')];
  return {aw:/Avanzamento/.test(h.innerText),tops:[...new Set(k.map(x=>Math.round(x.getBoundingClientRect().top)))].length,n:k.length,
   str:k.find(x=>/Straordinari/.test(x.textContent))?.textContent.replace(/\s+/g,' '),ric:h.innerText.match(/Inserisci i ricavi budget/g)?.length||0,banner:!!document.getElementById('p94-home')};});
 a.equal(hm.aw,false);a.equal(hm.tops,1,`${hm.n} indicatori su ${hm.tops} righe`);a.doesNotMatch(hm.str,/754/);a.ok(hm.ric<=2,'«Inserisci i ricavi budget» ripetuto '+hm.ric+' volte');a.equal(hm.banner,false,'nessun riquadro «Prepara» senza nulla da decidere');
 console.log(`PASS Home: ${hm.n} indicatori su una riga, niente «Avanzamento» doppione, nessun −754 h a settimana vuota`);
 // UX-16: settimana non generata → celle «—», nessun «riposo» non deciso, criticità in attesa (come badge e Home)
 await nav('planning');
 const pl=await p.evaluate(()=>{const cells=[...document.querySelectorAll('#panels>.panel.on td.c')];const kpi=[...document.querySelectorAll('#panels>.panel.on .u-kpis > *')].find(x=>/Criticità bloccanti/.test(x.textContent));
  return {n:cells.length,riposo:cells.filter(c=>/riposo/.test(c.textContent)).length,dash:cells.filter(c=>c.textContent.trim()==='—').length,dots:document.querySelectorAll('#panels>.panel.on td.c .dot').length,kpi:kpi?.textContent.replace(/\s+/g,' ')};});
 a.ok(pl.n>=33*7,pl);a.equal(pl.riposo,0,'nessun «riposo» senza R');a.equal(pl.dash,pl.n);a.equal(pl.dots,0,'nessun «!» sulle celle in fase A');
 a.match(pl.kpi,/Criticità bloccanti\s*0/,pl.kpi);
 a.equal(await p.evaluate(()=>{const h=document.querySelector('#panels>.panel.on .u-head, #panels>.panel.on header')||document.querySelector('#panels>.panel.on');return [h.querySelector('[data-phase]')?.dataset.phase, /\bbozza\b/.test(h.querySelector('p,.sub')?.textContent||'')].join();}),'A,false','stato A–G nel titolo, non «bozza»');
 await p.evaluate(()=>{const r=(D.entries.LUN||(D.entries.LUN=[]));r.push({dipendente:Object.keys(D.turni_db)[0],riposo_esplicito:true,solver_mode:'locked'});window.GOPVUI?.rerender?.();});await delay(400);
 a.equal(await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on td.c')].filter(c=>/riposo/.test(c.textContent)).length),1,'«riposo» solo con R');
 console.log(`PASS settimana non generata: ${pl.n} celle «—», «riposo» solo con R, criticità bloccanti 0 come nel menu (prima: «riposo» ovunque e 74)`);

 // UX-18: Valida / Pubblica / Anteprima / Scarica CSV disattivati con il motivo
 await nav('controls');
 const ct=await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on');const q=s=>on.querySelector(s);const by=t=>[...on.querySelectorAll('button')].find(x=>x.textContent.trim()===t);
  return {val:q('[data-k="validata"]').disabled,pub:q('[data-k="pubblicata"]').disabled,ant:by('Anteprima').disabled,csv:by('Scarica CSV').disabled,why:q('[data-ux18="motivo"]')?.textContent||''};});
 a.deepEqual([ct.val,ct.pub,ct.ant,ct.csv],[true,true,true,true],JSON.stringify(ct));a.match(ct.why,/Valida e Pubblica si attivano/);
 console.log('PASS Verifica e pubblica: Valida, Pubblica, Anteprima e Scarica CSV disattivati su settimana vuota, con il motivo scritto');

 // UX-06: campi orario del Report = testo 24 h (prima 07:00 PM)
 await nav('report');await p.locator('#panels>.panel.on [data-ux19="filtro"] details summary').click();
 const tm=await p.evaluate(()=>{const ins=[...document.querySelectorAll('#panels>.panel.on input[data-it24]')];return {n:ins.length,types:[...new Set(ins.map(x=>x.type))],vals:ins.map(x=>x.value),left:document.querySelectorAll('input[type="time"]').length};});
 a.ok(tm.n>=2,JSON.stringify(tm));a.deepEqual(tm.types,['text']);a.ok(tm.vals.every(v=>/^\d\d:\d\d$/.test(v)),tm.vals);a.equal(tm.left,0,'nessun campo orario del browser rimasto');
 const f=p.locator('#panels>.panel.on input[data-it24]').first();await f.fill('1930');await f.blur();a.equal(await f.inputValue(),'19:30');
 // UX-19: filtro unico, formato italiano, esportazioni in un menu, nessuna vecchia barra
 const rp=await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on');return {filtri:on.querySelectorAll('[data-eq96-p]').length,old:!!on.querySelector('.toolbar #rep-dip, button[onclick="_repRun()"]'),
  menu:[...on.querySelectorAll('[data-ux19="esporta"] button')].map(b=>b.textContent.trim()),txt:on.querySelector('[data-ux19="storico"]')?.innerText||'',dates:[...on.querySelectorAll('[data-ux19="storico"] td:first-child')].map(x=>x.textContent).slice(0,3)};});
 a.equal(rp.filtri,1,'un solo filtro di periodo');a.equal(rp.old,false,'vecchia barra dello storico tolta');a.ok(rp.menu.length>=4&&rp.menu.some(x=>/CSV/.test(x)),rp.menu.join('|'));
 a.doesNotMatch(rp.txt,/\d\.\d\dh|AM|PM/);a.ok(rp.dates.every(d=>/^\d\d\/\d\d\/\d{4}$|^Nessun/.test(d)),rp.dates.join(','));
 console.log(`PASS orari a 24 ore nei campi del programma (${tm.n} nel Report: ${tm.vals.join(', ')}; «1930» → 19:30); Report con filtro unico, date gg/mm/aaaa ed esportazioni in un menu`);

 // UX-03: impostazioni del calcolo in un posto solo (Genera con Colab › Impostazioni avanzate), un solo predefinito per B
 await nav('rules');
 a.equal(await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on .u-topic b')].some(x=>/Calcolo/.test(x.textContent))),false,'Regole senza «Calcolo con Colab»');
 await p.evaluate(()=>v68ShowFinal('colab'));await delay(400);
 const cb=await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on'),d=on.querySelector('details[data-ux03="calcolo"]');
  return {has:!!d,open:d?.open,hdr:[...on.querySelectorAll('.u-head button, header button')].some(x=>/Regole del calcolo/.test(x.textContent)),sum:d?.querySelector('summary')?.textContent.replace(/\s+/g,' ')||'',
   labels:d?[...d.querySelectorAll('.u-rule')].map(r=>(r.textContent.match(/Tempo massimo soluzione A/g)||[]).length).filter(Boolean):[],b:D.scheduler_cfg.solver_strategy.tempo_max_b_min,bt:D.scheduler_cfg.tempo_max_b_min};});
 a.equal(cb.has,true);a.equal(cb.open,false,'riquadro chiuso');a.equal(cb.hdr,false,'niente pulsante «Regole del calcolo»');a.deepEqual(cb.labels,[1],'etichetta una volta');
 a.match(cb.sum,/B 12 min/);a.equal(cb.b,12);a.equal(cb.bt,12);
 await p.locator('#panels>.panel.on details[data-ux03="calcolo"] summary').click();
 const ia=p.locator('#panels>.panel.on details[data-ux03="calcolo"] input[data-num="scheduler_cfg.solver_strategy.tempo_max_a_min"]');await ia.fill('40');await ia.blur();await delay(300);
 a.equal(await p.evaluate(()=>[D.scheduler_cfg.solver_strategy.tempo_max_a_min,D.scheduler_cfg.tempo_max_a_min].join()),'40,40');
 a.equal(await p.evaluate(()=>document.querySelector('#panels>.panel.on details[data-ux03="calcolo"]').open),true,'resta aperto dopo la modifica');
 console.log('PASS impostazioni del calcolo solo in Genera con Colab (riquadro chiuso, etichette una volta, B predefinito 12 min ovunque, A 40 salvato)');

 // UX-02: un posto per ogni dato. Budget della settimana nel Calendario annuale; Budget e produttività in sola lettura; orari per data nel calendario
 await nav('prod');
 const pr=await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on .ui90');return {wf:on.querySelectorAll('[data-week-field^="budget."]').length,rb:on.querySelectorAll('[data-prod-field="ricavi_bdg"]').length,
  link:!!on.querySelector('[data-ux02="budget"] button'),minimi:[...on.querySelectorAll('button')].some(b=>/Minimi di presidio/.test(b.textContent))};});
 a.deepEqual(pr,{wf:0,rb:0,link:true,minimi:false},JSON.stringify(pr));
 await p.locator('#panels>.panel.on [data-ux02="budget"] button.sec').click();await delay(400);
 const cw=await p.evaluate(()=>({on:document.querySelector('#panels>.panel.on')?.id,n:document.querySelectorAll('#p-cal330.on [data-ux02="budget-settimana"] input').length}));
 a.deepEqual(cw,{on:'p-cal330',n:4});
 const fs2=p.locator('#p-cal330.on [data-week-field="budget.sales"]');await fs2.fill('25.000');await fs2.press('Tab');await delay(300);
 a.equal(await p.evaluate(()=>GOPV86.week(GOPV86.book(D.produttivita),D.week_start).budget.sales),25000);
 // un'altra settimana: stesso campo, salvataggio diretto nel libro annuale
 await p.locator('#p-cal330.on [data-u="c330wnav"][data-k="7"]').click();await delay(300);
 const nx=p.locator('#p-cal330.on [data-c330wb="fte"]');await nx.fill('12,5');await nx.press('Tab');await delay(300);
 a.equal(await p.evaluate(()=>GOPV86.week(GOPV86.book(D.produttivita),GOPVCal.add(D.week_start,7)).budget.fte),12.5);
 await nav('rules');
 a.equal(await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on button')].some(b=>/Eventi della settimana/.test(b.textContent))),false);
 console.log('PASS budget della settimana solo nel Calendario annuale (settimana aperta e successiva), Budget e produttività in sola lettura, niente «Minimi di presidio» né «Eventi della settimana»');

 a.deepEqual(errors,[]);
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
