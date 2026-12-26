'use strict';
// v96 nel programma reale (server + SQLite + Chromium), dati SINTETICI: scheda «Pianificazione e presidio», riepilogo
// «Persone da pianificare» in «Prepara la settimana», report «Equità e rotazioni» in «Report e storico», storico arricchito.
// Screenshot in tests/results/equita96_*.png. Uso: node tests/test_equita96_ui.js
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/prepara94_seed.js'),hist=require('./fixtures/storico_equita96.json');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'eq96-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root};
const srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});const out=path.join(__dirname,'results');fs.mkdirSync(out,{recursive:true});
const ok=m=>console.log('PASS',m);
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await (await b.newContext({viewport:{width:1440,height:950}})).newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(20000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV94Prepare&&window.GOPV96Equita);await p.waitForTimeout(4500);
 await p.evaluate('('+seed.toString()+')()');
 // persona fuori presidio pianificata da Colab, reparto magazzino, storico sintetico di 8 settimane
 await p.evaluate(h=>{D.turni_db['MAGAZZINO UNO']={nome:'MAGAZZINO UNO',matricola:'TM1',fte:30,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,escluso_presidio:true,turni:{A:{},B:{},C:{}}};
  D._dipOrdine.push('MAGAZZINO UNO');for(const [n,x] of Object.entries(h.turni_db))D.turni_db[n]={...x,nome:n,matricola:'H'+n[0],fless:true,turni:{A:{},B:{},C:{}}};
  D.rotazioni_history=h.rotazioni_history;setMod();},hist);
 await p.waitForTimeout(800);
 // 1. Prepara la settimana
 await p.evaluate(()=>GOPV94Prepare.show());const plan=p.locator('#p96-pianificazione [data-p96-plan]');await plan.waitFor();
 const txt=await plan.innerText();a.match(txt,/da Colab, 1 a mano/);a.match(txt,/MAGAZZINO UNO/);a.match(txt,/fuori presidio/);a.match(txt,/DIRETTORE DEMO[\s\S]*a mano/);
 await plan.screenshot({path:path.join(out,'equita96_prepara.png')});ok('Prepara la settimana: persone da Colab / a mano / fuori presidio con motivo e ore');
 // 2. scheda dipendente
 await p.evaluate(()=>gopvOpenPerson('MAGAZZINO UNO'));const sel=p.locator('select[data-f="pianificazione"]');await sel.waitFor();
 a.equal(await sel.inputValue(),'auto');a.ok(await p.locator('input[data-f="escluso_presidio"]').isChecked());
 await sel.selectOption('manuale');await p.waitForFunction(()=>D.turni_db['MAGAZZINO UNO'].pianificazione==='manuale');
 await p.locator('.u-card summary:has-text("Pianificazione e presidio")').screenshot({path:path.join(out,'equita96_scheda_h.png')}).catch(()=>{});
 await p.locator('select[data-f="pianificazione"]').evaluate(e=>e.closest('.u-card').scrollIntoView());await p.screenshot({path:path.join(out,'equita96_scheda.png')});
 ok('scheda: «Chi pianifica i turni» separato da «Non conta nel presidio», salvato');
 // 3. file per Colab: pianificazione esportata
 const pay=await p.evaluate(()=>{const pl={week_start:D.week_start,dipendenti:Object.keys(D.turni_db).map(nome=>({nome}))};GOPV96Equita.applyToPayload(pl);return pl;});
 a.equal(pay.dipendenti.find(x=>x.nome==='MAGAZZINO UNO').pianificazione,'manuale');ok('file per Colab: pianificazione della persona');
 // 4. report equità
 await p.evaluate(()=>{D.week_start='2027-03-01';v68ShowFinal('report');});const rep=p.locator('[data-eq96-report]');await rep.waitFor();
 a.match(await rep.innerText(),/Equità e rotazioni/);a.equal(await rep.locator('[data-eq96-row]').count(),5);
 await p.locator('[data-eq96-p]').selectOption('tutto');/* UX-19: filtro unico della schermata (equità e storico) */await p.waitForFunction(()=>/10 settimane/.test(document.querySelector('[data-eq96-report]')?.innerText||''));
 await rep.screenshot({path:path.join(out,'equita96_report.png')});ok('Report e storico: tabella comparativa con periodo selezionabile (anno → storico pluriennale)');
 // 5. storico arricchito alla validazione
 const rot=await p.evaluate(()=>{D.week_start='2026-12-07';return window._v62UpdateRotazioniHistory(true);});
 a.ok(rot.classificazione==='v96'&&'dom_disponibile'in rot.dipendenti['VENDITA UNO']&&'mattine'in rot.dipendenti['VENDITA UNO']);ok('storico: misure v96 registrate alla validazione');
 a.deepEqual(errors,[]);ok('nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await b?.close();srv.kill();});
