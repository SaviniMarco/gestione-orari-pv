'use strict';
// EV-26 nel programma reale (server + SQLite + Chromium), dati sintetici: modifica in griglia → Backup e ripristino ›
// «Storico delle modifiche» con prima → dopo, filtro persona, «Ripristina com'era» crea una nuova operazione, lo storico
// arriva nel database, nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'stor-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVStorico);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();
 const cell=(n,g)=>p.locator(`#u-week td[data-cell="${n}|${g}"]`),ed=p.locator('#u-week input.u-cell-in');
 const was=await p.evaluate(()=>GOPVWeek.editText(D.entries.GIO.find(r=>r.dipendente==='ROSSI ANNA')));
 await cell('ROSSI ANNA','GIO').click();await ed.waitFor();await ed.fill('10-14');await ed.press('Enter');
 await cell('BIANCHI LUCA','GIO').click();await ed.waitFor();await ed.fill('R');await ed.press('Enter');
 await p.locator('#gopv-nav [data-nav="backup"]').click();await p.waitForSelector('[data-ev26="storico"]');
 const t=await p.locator('[data-ev26="tab"]').innerText();
 a.match(t,new RegExp('ROSSI ANNA · GIO: '+was.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' → 10-14'));a.match(t,/BIANCHI LUCA · GIO: .* → R/);
 await p.fill('[data-b97="stp"]','rossi');await p.press('[data-b97="stp"]','Enter');await p.waitForFunction(()=>!document.querySelector('[data-ev26="tab"]')?.innerText.includes('BIANCHI'));
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'storico.png'),fullPage:false});
 console.log('PASS storico: operazioni leggibili (prima → dopo) per le modifiche in griglia; filtro persona');
 const id=await p.locator('[data-ev26="tab"] tr[data-op]').first().getAttribute('data-op');
 await p.click(`[data-u="b97strest"][data-k="${id}"]`);
 await p.waitForFunction(w=>GOPVWeek.editText(D.entries.GIO.find(r=>r.dipendente==='ROSSI ANNA'))===w,was);
 await p.waitForFunction(()=>document.querySelector('[data-ev26="tab"] tr[data-op]')?.innerText.includes('ripristino della modifica'));
 a.equal(await p.evaluate(()=>D.storico_v100.ops.length),3,'ripristino = nuova operazione, nulla cancellato');
 console.log('PASS «Ripristina com\'era»: turno di ROSSI ANNA tornato '+was+', nuova operazione registrata');
 await p.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
 const st=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
 a.equal(st.storico_v100.ops.length,3);a.equal(st.storico_v100.ops[2].origine,+id);
 console.log('PASS SQLite: lo storico delle operazioni è nel database insieme ai dati');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
