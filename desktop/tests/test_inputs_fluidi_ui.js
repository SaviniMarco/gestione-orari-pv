'use strict';
// Revisione 22/12 (Marco: «deve capire subito cosa voglio scrivere e poter copiare ed incollare… veloce e fluido»).
// Programma reale (server + SQLite + Chromium), dati sintetici: controllo mentre scrivi con suggerimento, testo sbagliato
// mai salvato come 0, incolla da Excel di un blocco di celle (Regole › Presidio per fascia), Invio = cella sotto.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const F=require('../app/inputs-fluidi.js');global.GOPV86=require('../app/productivity86.js');
// funzioni pure
a.equal(F.check('6,5','dec'),null);a.equal(F.check('6.5','dec'),null);a.match(F.check('abc','dec'),/Scrivi un numero, ad esempio 6,5/);
a.match(F.check('2,5','int'),/numero intero/);a.match(F.check('12','int',{min:0,max:10}),/da 0 a 10/);a.equal(F.check('','int'),null,'vuoto: decide la pagina');
a.deepEqual(F.grid('3\t4\n2\t2\n'),[['3','4'],['2','2']]);a.equal(F.grid('3'),null,'un valore solo = incolla normale');
console.log('PASS controlli: 6,5 e 6.5 uguali, testo, decimali dove serve un intero, fuori intervallo; blocco di celle da Excel');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tif-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:768}});const p=await ctx.newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.evaluate(()=>{D.scheduler_cfg.presidio_min_fasce={};});
 const R='#p-rules ';await p.click('#gopv-nav [data-nav="rules"]');await p.locator(R+'[data-u="topic"][data-k="presidio"]').click();
 const cell=(g,h)=>p.locator(R+`[data-pf="${g}|${h}"]`);await p.locator(R+'[data-u-det="ex"] summary').click();await cell('LUN','10:00').waitFor();
 const pf=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.scheduler_cfg.presidio_min_fasce||{})));
 // 1) controllo mentre scrivi
 await cell('LUN','10:00').click();await p.keyboard.type('x');
 a.equal(await cell('LUN','10:00').getAttribute('aria-invalid'),'true');
 const tip=p.locator('#gopv-tip');a.ok(await tip.isVisible(),'suggerimento visibile');a.match(await tip.innerText(),/numero intero/);
 await p.keyboard.press('Tab');await delay(300);a.equal((await pf()).LUN?.['10:00'],undefined,'testo sbagliato non salvato');a.ok(!(await tip.isVisible()),'suggerimento chiuso fuori dal campo');
 await cell('LUN','10:00').fill('');await cell('LUN','10:00').press('Tab');await delay(200);
 console.log('PASS mentre scrivi: campo segnalato subito con il suggerimento «numero intero»; il testo non viene salvato');
 // 2) incolla un blocco 2×2 da Excel
 await ctx.grantPermissions(['clipboard-read','clipboard-write']);
 await cell('LUN','10:00').focus();
 await p.evaluate(()=>{const el=document.activeElement,dt=new DataTransfer();dt.setData('text/plain','3\t4\r\n2\t2\r\n');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 await delay(600);const v=await pf();
 a.deepEqual([v.LUN?.['10:00'],v.MAR?.['10:00'],v.LUN?.['11:00'],v.MAR?.['11:00']],[3,4,2,2],JSON.stringify(v));
 console.log('PASS incolla da Excel: blocco 2×2 nelle celle LUN/MAR 10:00–11:00');
 // 3) Invio = cella sotto, e salva
 await cell('MER','10:00').click();await cell('MER','10:00').fill('5');await p.keyboard.press('Enter');await delay(300);
 a.equal(await p.evaluate(()=>document.activeElement?.dataset?.pf),'MER|11:00','il cursore scende di una riga');
 a.equal((await pf()).MER?.['10:00'],5,'il valore è salvato');
 await until(()=>stored().scheduler_cfg.presidio_min_fasce?.MER?.['10:00']===5,'salvataggio SQLite');
 console.log('PASS Invio: salva e scende alla cella sotto; salvato in SQLite');
 // 4) frecce: su = riga sopra; sinistra con il cursore dentro il testo resta nel campo, a inizio testo va alla cella prima
 await p.keyboard.press('ArrowUp');a.equal(await p.evaluate(()=>document.activeElement?.dataset?.pf),'MER|10:00');
 await p.keyboard.press('End');await p.keyboard.press('ArrowLeft');a.equal(await p.evaluate(()=>document.activeElement?.dataset?.pf),'MER|10:00','il cursore si sposta nel testo');
 await p.keyboard.press('ArrowLeft');a.equal(await p.evaluate(()=>document.activeElement?.dataset?.pf),'MAR|10:00','a inizio testo passa alla cella a sinistra');
 console.log('PASS frecce come in Excel: su/giù tra le righe, sinistra/destra cambiano cella solo a inizio/fine del testo');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
