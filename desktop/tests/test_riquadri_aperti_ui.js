'use strict';
// Errore 20/12 (Marco): i riquadri apribili della Home («N controlli dell'orario in attesa») si richiudevano da soli.
// Causa: ogni 1,5 s la Home calcola la fase con la prova del file per Colab, che scriveva orari di aggiornamento nei dati
// (rotazioni_draft, _v62, produttivita.draft_history): dati «cambiati» → Home ridisegnata → riquadro chiuso.
// Verifica: (1) la prova del file non cambia i dati; (2) un riquadro aperto in Home e in Prepara resta aperto per 6 s. SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'riq-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 // 1) la prova del file per Colab lascia i dati identici
 const same=await p.evaluate(()=>{const before=JSON.stringify(D);GOPV92Coverage.dryRunPayload();return before===JSON.stringify(D);});
 a.ok(same,'la prova del file per Colab non deve cambiare i dati');
 console.log('PASS prova del file per Colab: dati identici prima e dopo');
 // 2) riquadri aperti restano aperti
 for(const id of ['home','prep']){await go(id);
  const r=await p.evaluate(async()=>{const d=document.querySelector('#panels>.panel.on details:not([open])');if(!d)return null;d.open=true;await new Promise(r=>setTimeout(r,6000));return {still:document.contains(d)&&d.open,txt:d.querySelector('summary')?.innerText.slice(0,60)};});
  a.ok(r,`${id}: c'è almeno un riquadro apribile`);a.ok(r.still,`${id}: il riquadro «${r.txt}» si è richiuso da solo`);
  console.log(`PASS ${id}: riquadro «${r.txt}» ancora aperto dopo 6 s`);}
 a.deepEqual(errs,[],'nessun errore JavaScript');
 await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
