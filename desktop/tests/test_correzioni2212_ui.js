'use strict';
// D-401/D-402 nel programma vero (verifica 22/12 su 43022c3): un solo esito tra Home, fasi e Genera orario; stesse ore mancanti;
// produttività a orario completo; confronto prima/dopo con Annulla e senza rallentare la tastiera. Dati SINTETICI (33 persone).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'corr-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(20000);
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);},panel=()=>p.locator('#panels>.panel.on').innerText();
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>6000);
 await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>6000);

 // 1) un turno di 4 h a chi ha 40 h: una mancanza certa
 await go('planning');await p.locator('.u-grid td.c').first().click();await p.keyboard.type('9-13');await p.keyboard.press('Enter');
 const strip=p.locator('.u-cmp');await strip.waitFor();const st=(await strip.innerText()).replace(/\s+/g,' ');
 a.match(st,/· lunedì: — → 09:00–13:00/i);a.match(st,/Settimana: 0 h → 4 h di 40/);a.match(st,/Presidio/);
 await delay(200);a.ok(await p.evaluate(()=>{const s=document.querySelector('.u-cmp').getBoundingClientRect();return s.bottom<=innerHeight+1&&s.top>0?1:[s.top,s.bottom,innerHeight,document.querySelector('.u-gridwrap').getBoundingClientRect().bottom];})===1,'confronto visibile senza scorrere');
 const planMiss=await p.evaluate(()=>{const m=GOPVWeek.model(D);return m.people.reduce((t,x)=>t+Math.max(0,x.due-x.planned),0);});
 const kp=(await p.locator('.u-kpis.t').innerText()).replace(/\s+/g,' ');a.match(kp,/Produttività a orario completo ≈ 2\d\d,\d €\/h.*provvisoria · 0,4%/);a.doesNotMatch(kp,/57\.\d{3}/);
 await go('home');let h=await panel();
 a.equal(await p.locator('#p94-home').count(),0,'nessun riquadro doppio');
 a.equal(await p.locator('.gopv-home button:visible',{hasText:/Risolvi 2 mancanze/}).count(),1,"una sola azione (D-434: anche il Riassortimento impossibile del martedì)");a.equal(await p.locator('.gopv-home [data-todo="prepara"] button').count(),0);
 const homeMiss=await p.evaluate(()=>GOPVHome.current(D).under);a.equal(homeMiss,planMiss,'ore mancanti uguali in Home e Pianificazione');a.match(h,new RegExp('−'+(await p.evaluate(v=>GOPVHours.ore(v),planMiss))+' h'));
 a.equal(await p.locator('.f100').first().getAttribute('data-f100'),'prepara','«Prepara» non è fatta');
 await go('colab');const c=await panel();a.doesNotMatch(c,/Dati pronti|Controlli superati/);a.match(c,/2 mancanze certe/);a.match(c,/c’è già 1 turno/);
 a.equal(await p.locator('#panels>.panel.on button:visible',{hasText:'Crea il file per Colab'}).count(),0);
 await p.locator('#panels>.panel.on button:visible',{hasText:'Risolvi 2 mancanze'}).click();await p.locator('#p-prepara94.on').waitFor();
 a.equal(await p.locator('#p-prepara94 [data-stato]').getAttribute('data-stato'),'Mancanza certa');
 console.log('PASS un solo esito: Home, fasi, Genera orario e Prepara dicono «2 mancanze»; ore mancanti',homeMiss,'ovunque; produttività a orario completo');

 // 2) dopo la presa d'atto il file si può creare, ovunque
 await p.evaluate(()=>{const c=GOPV94Prepare.compute();c.analisi.righe.filter(x=>x.categoria==='mancanza').forEach(r=>GOPV94Prepare.acknowledge(r));});await delay(400);
 a.equal(await p.evaluate(()=>GOPV94Prepare.gate().go),true);await go('colab');a.equal(await p.locator('#panels>.panel.on button:visible',{hasText:'Crea il file per Colab'}).isEnabled(),true);a.match(await panel(),/✓/);
 await go('home');a.equal(await p.locator('.gopv-home button:visible',{hasText:/Risolvi 2 mancanze/}).count(),0);
 console.log('PASS mancanza presa in carico: «Crea il file per Colab» attivo, nessun avviso residuo');

 // 3) confronto: annulla, tastiera, valore uguale, altra modifica
 await go('planning');await p.locator('.u-grid td.c').first().click();await p.keyboard.press('Control+A');await p.keyboard.type('9-15');await p.keyboard.press('Enter');await strip.waitFor();
 a.match((await strip.innerText()).replace(/\s+/g,' '),/09:00–13:00 → 09:00–15:00.*4 h → 6 h/);
 const y0=await p.locator('.u-grid td.c').first().evaluate(e=>e.getBoundingClientRect().top);
 await strip.getByRole('button',{name:'Annulla'}).click();await strip.waitFor({state:'detached'});a.match(await p.locator('.u-grid td.c').first().innerText(),/9–13/);
 a.ok(Math.abs(await p.locator('.u-grid td.c').first().evaluate(e=>e.getBoundingClientRect().top)-y0)<2,'le celle non si spostano quando il confronto compare o sparisce');
 await p.locator('.u-grid td.c').first().click();await p.keyboard.press('Enter');await delay(500);a.equal(await strip.count(),0,'valore uguale: nessun confronto');
 const t=await p.evaluate(async()=>{const o=[];const td=document.querySelectorAll('.u-grid tbody tr:not(.grp)')[3].querySelector('td.c');td.click();for(let i=0;i<4;i++){const f=document.activeElement;f.value='9-13';const t0=performance.now();f.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));o.push(performance.now()-t0);await new Promise(r=>setTimeout(r,250));const c=document.activeElement?.closest?.('td.c')||document.activeElement;c.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,150));}return o.map(Math.round);});
 console.log('   tempo di conferma di una cella con confronto (ms):',t.join(', '));a.equal(t.length,4);
 a.match((await strip.innerText()).replace(/\s+/g,' '),/giovedì|venerdì/i,'il confronto segue l’ultima cella scritta');
 if(process.env.GOPV_SHOTS)await p.screenshot({path:path.join(process.env.GOPV_SHOTS,'confronto.png')});
 a.deepEqual(errors,[]);console.log('PASS confronto prima/dopo: valori, Annulla, griglia ferma, nessun confronto se non cambia nulla');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
