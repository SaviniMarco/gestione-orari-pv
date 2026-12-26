'use strict';
// D-389 nel programma reale (server + SQLite + Chromium), dati sintetici: Catalogo attività con la scheda corta
// (Chi la può fare: Tutti / Un reparto / Scelgo io, esclusi, obbligatori; Opzioni avanzate e Dettaglio per persona chiusi
// e che restano aperti se li apri), Lavori della settimana («Chi lo può fare» e «+ Nuova attività ricorrente»),
// scheda dipendente «sì (tutti)», salvataggio in SQLite, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t389-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];let nome='Visual vetrine';
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.type()==='prompt'?d.accept(nome):d.accept());require('./_dialoghi').auto(p,(m,k)=>k==='prompt'?nome:true);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>setMod());await delay(400);
 const B='#p-att100',act=()=>p.evaluate(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce'));
 // 1) scheda corta: essenziale in vista, opzioni avanzate e dettaglio per persona chiusi, nessuno indicato = da completare
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector(B+'.on .att-wrap');
 await p.selectOption(B+' [data-u-tpl]','Scarico merce');await p.waitForSelector(B+' .att-row.on');
 a.equal(await p.locator(B+' [data-f="persone_min"]').isVisible(),true);a.equal(await p.locator(B+' [data-f="priorita"]').isVisible(),false,'priorità nelle opzioni avanzate');
 a.equal(await p.locator(B+' [data-att-det="adv"]').evaluate(d=>d.open),false);a.equal(await p.locator(B+' [data-att-det="pp"]').evaluate(d=>d.open),false);
 a.equal(await p.locator(B+' [data-att-todo]').count(),1,'nessuno indicato: da completare');
 console.log('PASS scheda corta: in vista nome, quante persone, quando, chi; il resto chiuso; nessuno indicato = da completare');
 // 2) Tutti + un escluso + un obbligatorio
 await p.click(B+' [data-u="att-who"][data-w="tutti"]');await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.tutti===true);
 a.equal(await p.locator(B+' [data-att-todo]').count(),0);
 await p.selectOption(B+' [data-att-add="escluse"]','VERDI SARA');await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.escluse.includes('VERDI SARA'));
 await p.selectOption(B+' [data-att-add="obbligatorie"]','ROSSI ANNA');await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.obbligatorie.includes('ROSSI ANNA'));
 const en=await p.evaluate(()=>{const R=GOPVRisorse,x=D.attivita_v100.catalogo.find(y=>y.nome==='Scarico merce');return Object.keys(D.turni_db).filter(n=>R.enabledFor(x,n,{dbFor:k=>D.turni_db[k]}));});
 a.equal(en.length,11,'tutti tranne VERDI SARA');a.ok(!en.includes('VERDI SARA'));
 await p.click(B+' [data-u="att-rm"][data-k="escluse"][data-n="VERDI SARA"]');await p.waitForFunction(()=>!D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.escluse.includes('VERDI SARA'));
 console.log('PASS «Tutti»: abilitate 11 persone su 12 con un escluso; escluso tolto con ×; obbligatoria indicata');
 // 3) opzioni avanzate aperte restano aperte dopo una modifica; persone desiderate seguono il minimo
 await p.locator(B+' [data-att-det="adv"] summary').click();await p.fill(B+' [data-f="persone_min"]','2');await p.locator(B+' [data-f="persone_min"]').dispatchEvent('change');
 await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone_min===2);await delay(300);
 a.equal(await p.locator(B+' [data-att-det="adv"]').evaluate(d=>d.open),true,'resta aperto dopo il ridisegno');
 a.equal((await act()).persone_desiderate,2,'desiderate alzate al minimo');
 console.log('PASS opzioni avanzate restano aperte dopo una modifica; persone desiderate alzate al nuovo minimo');
 // 4) Un reparto: indica le persone di CASSE e passa a «Scelgo io»
 await p.click(B+' [data-u="att-who"][data-w="reparto"]');await p.selectOption(B+' [data-att-rep]','CASSE');
 await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.tutti===false);
 a.deepEqual((await act()).persone.abilitate.sort(),['GIALLI MARTA','ROSA ELENA'],'CASSE senza ROSSI ANNA (già obbligatoria)');
 a.equal(await p.locator(B+' .att-seg.on').innerText(),'Scelgo io');
 console.log('PASS «Un reparto»: indica le persone di CASSE, poi modificabili una per una');
 // 5) scheda dipendente: «sì (tutti)»
 await p.click(B+' [data-u="att-who"][data-w="tutti"]');await p.waitForFunction(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.tutti===true);
 await p.evaluate(()=>gopvOpenPerson('CELESTI UGO'));await p.waitForSelector('[data-sec="att"]');await p.locator('[data-sec="att"] summary').click();
 a.match(await p.locator('[data-sec="att"]').innerText(),/sì \(tutti\)/);console.log('PASS scheda dipendente: «sì (tutti)»');
 // 6) Lavori della settimana: lavoro di una data con «Tutti» e nuova attività ricorrente
 await p.click('#gopv-nav [data-nav="lavori"]');await p.waitForSelector('.lav101');await p.evaluate(()=>{document.querySelector('.s101-new').open=true;});
 await p.fill('[data-lav="nome"]','Inventario calzature');await p.click('[data-u="lav-add"]');
 await p.waitForFunction(()=>D.attivita_v100.catalogo.some(x=>x.nome==='Inventario calzature'&&x.persone.tutti===true));
 a.match(await p.locator('.s101-lav').innerText(),/Inventario calzature[\s\S]*tutti/);
 await p.click('[data-u="lav-newrec"]');await p.waitForSelector(B+'.on .att-row.on');
 a.equal(await p.locator(B+' .att-row.on b').innerText(),nome);a.equal(await p.locator(B+' [data-att-todo]').count(),1,'nuova ricorrente: scegli chi');
 console.log('PASS Lavori della settimana: lavoro di una data con «Tutti»; «+ Nuova attività ricorrente» apre il catalogo sulla nuova attività');
 // 7) SQLite
 await p.evaluate(()=>window.gopvSaveNow?.());
 await until(()=>{const s=stored().attivita_v100.catalogo;return s.find(x=>x.nome==='Scarico merce')?.persone?.tutti===true&&s.some(x=>x.nome===nome);},'salvataggio SQLite');
 console.log('PASS salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
