'use strict';
// Audit coerenza 14/12 (percorso Store Manager, passo 4): errore JavaScript «Failed to execute 'replaceWith' … no longer a
// child» modificando i campi di un'attività. Causa: il ridisegno (ui90-core morph) sostituisce il campo che ha il fuoco;
// il browser genera «change»/«blur» sul campo rimosso, il gestore salva e ridisegna DENTRO il ridisegno in corso, che poi
// lavora su nodi già staccati. Il ridisegno annidato ora è rimandato a fine ridisegno. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'crdraw-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-04'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI);await p.waitForTimeout(4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector('#p-att100.on .att-wrap');
 await p.selectOption('#p-att100 [data-u-tpl]','Scarico merce');await p.waitForSelector('#p-att100 .att-row.on');
 // come un utente veloce: scrive nei campi senza aspettare, il campo col fuoco viene ridisegnato mentre cambia
 for(const [k,v] of [['ora_da','10:00'],['ora_a','12:00'],['persone_max','1'],['persone_desiderate','1'],['persone_min','1']]){
  await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));const l=p.locator(`#p-att100 [data-f="${k}"]`);await l.fill(v);await l.dispatchEvent('change');await delay(120);}
 for(const g of ['LUN','MAR'])await p.locator(`#p-att100 [data-day="${g}"]`).click();await delay(150);
 for(const n of ['NERI PAOLO','GIALLI MARTA']){await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption(`#p-att100 [data-role="${n}"]`,'abilitate');await delay(150);}
 await p.locator('#p-att100 [data-f="ora_da"]').fill('10:15');await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.locator('#p-att100 [data-role="BLU ENRICO"]').click();await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.locator('#p-att100 [data-role="BLU ENRICO"]').selectOption('abilitate');await delay(400);
 const act=await p.evaluate(()=>D.attivita_v100.catalogo[0]);
 a.equal(act.ora_da,'10:15');a.deepEqual(act.persone.abilitate.sort(),['BLU ENRICO','GIALLI MARTA','NERI PAOLO']);
 a.deepEqual(errors,[],'nessun errore JavaScript durante la modifica dei campi');
 console.log('PASS campi dell’attività modificati in sequenza veloce (anche con il fuoco su un campo che cambia): dati salvati, nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
