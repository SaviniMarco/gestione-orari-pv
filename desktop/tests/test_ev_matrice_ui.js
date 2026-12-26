'use strict';
// EV-34 (blocco B2) nel programma reale (server + SQLite + Chromium), dati sintetici: matrice delle attività stile Excel in
// Configurazione › Attività operative. Trascina un rettangolo e scrivi, Ctrl+clic, Canc, incolla da Excel, copia giorno,
// riempi in basso, Annulla (Ctrl+Z), fascia con orario relativo, totali, salvataggio in SQLite e riapertura, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mx-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1366,height:900}});let p=await ctx.newPage();const errors=[];const wire=pg=>{pg.on('pageerror',e=>errors.push(e.message));pg.on('dialog',d=>d.accept());require('./_dialoghi').auto(pg,'si');};wire(p);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>{D.scheduler_cfg.apertura='09:00';D.scheduler_cfg.chiusura='20:00';D.scheduler_cfg.apertura_gg={...(D.scheduler_cfg.apertura_gg||{}),DOM:'10:00'};
  D.scheduler_cfg.chiusura_gg={...(D.scheduler_cfg.chiusura_gg||{}),DOM:'19:00'};D.scheduler_cfg.chiuso_gg={};D.scheduler_cfg.gran_slot=15;setMod();});await delay(400);
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector('#p-att100.on .att-wrap');
 await p.selectOption('#p-att100 [data-u-tpl]','Riassortimento');await p.waitForSelector('#p-att100 .att-row.on');
 await p.selectOption('#p-att100 [data-f="modalita"]','matrice');await p.waitForSelector('#p-att100 table.mx');
 const txt0=await p.locator('#p-att100').innerText();a.match(txt0,/quante persone servono insieme/);a.match(txt0,/Matrice vuota/);
 const cell=(g,t)=>p.locator(`#p-att100 .mx-c[data-g="${g}"][data-s="${(+t.slice(0,2))*60+(+t.slice(3))}"]`);
 const drag=async(g1,t1,g2,t2)=>{await cell(g1,t1).scrollIntoViewIfNeeded();await cell(g2,t2).scrollIntoViewIfNeeded();await cell(g1,t1).scrollIntoViewIfNeeded();
  const s=await cell(g1,t1).boundingBox();await p.mouse.move(s.x+s.width/2,s.y+s.height/2);await p.mouse.down();const e=await cell(g2,t2).boundingBox();await p.mouse.move(e.x+e.width/2,e.y+e.height/2,{steps:6});await p.mouse.up();};
 const bands=g=>p.evaluate(g=>(D.attivita_v100.catalogo[0].matrice.giorni[g]||[]).map(f=>`${f.da}-${f.a}:${f.min}/${f.des}/${f.max}`),g);
 // 1) trascina un rettangolo MAR–MER 07:00–08:45 (prima dell'apertura), scrivi 2 e Invio
 await drag('MAR','07:00','MER','08:45');
 a.equal(await p.locator('#p-att100 .mx-c.on').count(),16,JSON.stringify(await p.$$eval('#p-att100 .mx-c.on',L=>L.map(x=>x.dataset.g+x.dataset.s+':'+x.getBoundingClientRect().height))));await p.keyboard.type('2');a.equal(await p.locator('#p-att100 [data-mx="val"]').inputValue(),'2');await p.keyboard.press('Enter');
 await p.waitForFunction(()=>(D.attivita_v100.catalogo[0].matrice.giorni.MER||[]).length===1);
 a.deepEqual(await bands('MAR'),['07:00-09:00:2/2/2']);a.deepEqual(await bands('MER'),['07:00-09:00:2/2/2']);
 a.equal(await p.locator('#p-att100 .mx-c.on').count(),16,'selezione conservata dopo la scrittura');
 console.log('PASS trascina un rettangolo (2 giorni × 8 quarti d’ora) prima dell’apertura e scrivi «2»: fasce 07–09 da 2 persone');
 // 2) Ctrl+clic su celle sparse del giovedì, valore 1-3 con il pulsante; poi Canc su una sola cella
 await cell('GIO','12:00').click();await cell('GIO','12:15').click({modifiers:['Control']});await cell('GIO','17:00').click({modifiers:['Control']});a.equal(await p.locator('#p-att100 .mx-c.on').count(),3);
 await p.fill('#p-att100 [data-mx="val"]','1-3');await p.click('#p-att100 [data-u="mx-set"]');await p.waitForFunction(()=>(D.attivita_v100.catalogo[0].matrice.giorni.GIO||[]).length===2);
 a.deepEqual(await bands('GIO'),['12:00-12:30:1/1/3','17:00-17:15:1/1/3']);
 await cell('GIO','12:15').click();await p.keyboard.press('Delete');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.GIO[0].a==='12:15');
 a.deepEqual(await bands('GIO'),['12:00-12:15:1/1/3','17:00-17:15:1/1/3']);console.log('PASS Ctrl+clic su celle sparse, «1-3» a tutte; Canc su una cella: la fascia si accorcia, il resto non si sposta');
 // 3) incolla da Excel (tab e a capo) dalla cella VEN 10:00
 await cell('VEN','10:00').click();await p.evaluate(()=>{const dt=new DataTransfer();dt.setData('text/plain','1\t2\r\n1/2/3\t\r\n');document.querySelector('#p-att100 table.mx').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 await p.waitForFunction(()=>(D.attivita_v100.catalogo[0].matrice.giorni.SAB||[]).length===1);a.deepEqual(await bands('VEN'),['10:00-10:15:1/1/1','10:15-10:30:1/2/3']);a.deepEqual(await bands('SAB'),['10:00-10:15:2/2/2']);
 console.log('PASS incolla da Excel: 2 righe × 2 colonne a partire da VEN 10:00, cella vuota lasciata libera');
 // 4) copia il giorno MAR su LUN e DOM; riempi in basso sul lunedì
 await p.selectOption('#p-att100 [data-mx="src"]','MAR');await p.check('#p-att100 [data-mxt="LUN"]');await p.check('#p-att100 [data-mxt="DOM"]');await p.click('#p-att100 [data-u="mx-copyday"]');
 await p.waitForFunction(()=>(D.attivita_v100.catalogo[0].matrice.giorni.DOM||[]).length===1);a.deepEqual(await bands('LUN'),['07:00-09:00:2/2/2']);a.deepEqual(await bands('DOM'),['07:00-09:00:2/2/2']);
 await drag('LUN','08:45','LUN','09:30');
 await p.keyboard.press('Control+d');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.LUN[0].a==='09:45');a.deepEqual(await bands('LUN'),['07:00-09:45:2/2/2']);
 console.log('PASS copia giorno MAR → LUN e DOM; riempi in basso (Ctrl+D) fino alle 09:45');
 // 5) Annulla con Ctrl+Z dalla griglia
 await p.locator('#p-att100 table.mx').focus();await p.keyboard.press('Control+z');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.LUN[0].a==='09:00');
 await p.locator('#p-att100 table.mx').focus();await p.keyboard.press('Control+y');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.LUN[0].a==='09:45');
 await p.waitForSelector('#p-att100 table.mx');console.log('PASS Annulla (Ctrl+Z) e Ripeti (Ctrl+Y) dalla griglia');
 // 6) fascia con orario relativo alla domenica: un'ora prima dell'apertura (10:00) → celle 09:00–09:45; resta «A-60» dopo altre modifiche
 await p.locator('#p-att100 details.mx-rel').evaluate(d=>d.open=true);await p.selectOption('#p-att100 [data-mx="rg"]','DOM');await p.fill('#p-att100 [data-mx="rda"]','A-60');await p.fill('#p-att100 [data-mx="ra"]','A');await p.fill('#p-att100 [data-mx="rv"]','1');
 await p.click('#p-att100 [data-u="mx-addrel"]');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.DOM.length===2);
 a.equal(await cell('DOM','09:00').innerText(),'1');a.equal(await cell('DOM','09:45').innerText(),'1');a.equal(await cell('DOM','10:00').innerText(),'');
 await cell('DOM','07:00').click();await p.keyboard.press('Delete');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].matrice.giorni.DOM[0].da==='07:15');
 a.deepEqual(await bands('DOM'),['07:15-09:00:2/2/2','A-60-A:1/1/1']);console.log('PASS orario relativo «A-60–A» alla domenica (apertura 10:00 → 09:00–10:00), conservato dopo una modifica');
 // 7) totali e impatto, nessun errore di validazione
 const txt=await p.locator('#p-att100').innerText();a.doesNotMatch(txt,/Matrice vuota/);a.match(txt,/Settimana: [\d:]+ ore-persona al minimo/);a.match(txt,/prima dell’apertura o dopo la chiusura/);a.match(txt,/tolte alla vendita|conta nel presidio vendita/);
 a.match(await p.locator('#p-att100 table.mx-tot').innerText(),/ore-persona[\s\S]*tolte alla vendita/);
 a.equal(await p.evaluate(()=>GOPVRisorse.occurrences(D,D.week_start,GOPVRisorse.openFromCfg(D)).length),7,'un’occorrenza per ogni giorno con celle (i giorni li dà la matrice)');
 a.match(await p.locator('#p-att100 .att-row.on').innerText(),/matrice: \d+ fasce/);
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'matrice_attivita.png'),fullPage:true});
 console.log('PASS totali in tempo reale (ore-persona per giorno e settimana, fuori orario, ore tolte alla vendita)');
 // 8) salvato in SQLite e identico dopo la riapertura
 const exp=await p.evaluate(()=>JSON.stringify(D.attivita_v100.catalogo[0].matrice));
 await until(()=>JSON.stringify(stored().attivita_v100?.catalogo?.[0]?.matrice)===exp,'matrice salvata in SQLite');
 await p.close();p=await ctx.newPage();wire(p);await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);
 a.equal(await p.evaluate(()=>JSON.stringify(D.attivita_v100.catalogo[0].matrice)),exp);
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector('#p-att100.on .att-wrap');await p.click('#p-att100 .att-row');await p.waitForSelector('#p-att100 table.mx');
 a.equal(await p.locator('#p-att100 .mx-c.v').count()>=40,true);console.log('PASS salvata in SQLite e identica dopo la riapertura');
 // 9) EV-35: scheda dipendente › Attività abilitate (stessa fonte della schermata Attività operative)
 const rep0=await p.evaluate(()=>JSON.stringify([D.turni_db['ROSSI ANNA'].gruppo_presidio,D.turni_db['ROSSI ANNA'].reparti_abilitati]));
 await p.evaluate(()=>gopvOpenPerson('ROSSI ANNA'));await p.waitForSelector('[data-sec="att"]');await p.locator('[data-sec="att"] summary').click();
 a.match(await p.locator('[data-sec="att"] summary').innerText(),/Attività abilitate \(0 su 1\)/,'D-386: nessuno indicato = nessuno abilitato (come nel calcolo)');
 await p.selectOption('[data-sec="att"] select[data-attrole]','obbligatorie');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].persone.obbligatorie?.includes('ROSSI ANNA'));
 await p.waitForFunction(()=>/Attività abilitate \(1 su 1\)/.test(document.querySelector('[data-sec="att"] summary')?.innerText||''));
 await p.check('[data-sec="att"] input[data-attresp]');await p.waitForFunction(()=>D.attivita_v100.catalogo[0].persone.responsabili?.includes('ROSSI ANNA'));
 await p.evaluate(()=>gopvOpenPerson('BIANCHI LUCA'));await p.waitForSelector('[data-sec="att"]');
 a.match(await p.locator('[data-sec="att"] summary').innerText(),/Attività abilitate \(0 su 1\)/,'con un obbligatorio indicato gli altri non possono più farla');
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector('#p-att100.on .att-wrap');await p.click('#p-att100 .att-row');
 a.equal(await p.locator('#p-att100 select[data-role="ROSSI ANNA"]').inputValue(),'obbligatorie');a.equal(await p.locator('#p-att100 input[data-resp="ROSSI ANNA"]').isChecked(),true);
 a.equal(await p.evaluate(()=>JSON.stringify([D.turni_db['ROSSI ANNA'].gruppo_presidio,D.turni_db['ROSSI ANNA'].reparti_abilitati])),rep0,'abilitazione ≠ appartenenza: reparto e reparti abilitati invariati');
 console.log('PASS scheda dipendente: attività abilitate, ruolo e responsabile scritti nella stessa fonte della schermata Attività operative');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
