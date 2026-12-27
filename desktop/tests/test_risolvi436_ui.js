'use strict';
// D-434/D-436 (99.4.0): attività chiesta in modo impossibile. «Risolvi» non propone di assegnare una persona (non servirebbe):
// dice come correggere, apre l'attività, oppure registra la presa d'atto. Corretta la richiesta, l'avviso sparisce. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'ris-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 const riga=()=>p.evaluate(()=>{const r=GOPV94Prepare.compute().analisi.righe.find(x=>x.gradino);return r?{testo:r.testo,preso:!!r.presa_in_carico}:null;});
 const apri=async()=>{await p.evaluate(()=>GOPV94Prepare.show());await delay(500);await p.locator('#p-prepara94 .p94-row',{hasText:'Riassortimento'}).getByRole('button',{name:'Risolvi'}).first().click();await p.waitForSelector('dialog.p94-dlg[open]');};
 a.ok(await riga(),'il Riassortimento del martedì (3 persone fino alle 8:45, poi 2, apertura alle 9) è segnalato');
 await apri();const d=p.locator('dialog.p94-dlg');const txt=await d.innerText();
 a.match(txt,/Attività «Riassortimento» impossibile/);a.match(txt,/chiedi 3 persone fino all’apertura, oppure 2 per tutta la fascia/);
 a.ok(!/undefined|NaN|Assegna una persona|\bMAR\b/.test(txt),'nessun testo grezzo e nessuna proposta inutile: '+txt);
 // aspetto: stile presente alla prima apertura, senza la barra blu della testata generale
 const css=await d.evaluate(e=>({r:getComputedStyle(e).borderRadius,h:getComputedStyle(e.querySelector('header')).backgroundImage}));a.deepEqual(css,{r:'12px',h:'none'});
 console.log('PASS Risolvi spiega l’attività impossibile, senza proposte inutili');
 await d.getByRole('button',{name:'Apri l’attività'}).click();await delay(600);
 a.equal(await p.locator('#panels>.panel.on').getByLabel('Nome').first().inputValue(),'Riassortimento');
 console.log('PASS «Apri l’attività» porta al Catalogo, sull’attività giusta');
 await apri();await d.getByRole('button',{name:'Prendi atto'}).click();await delay(500);a.equal((await riga()).preso,true);
 console.log('PASS presa d’atto registrata, la segnalazione resta');
 a.deepEqual(errs,[],'nessun errore JavaScript');
 await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
