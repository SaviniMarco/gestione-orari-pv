'use strict';
// Resoconto settimane (collaudo 11/12, T-271) nel programma reale, dati sintetici: la pubblicazione conserva il
// preventivo; una modifica dopo la pubblicazione (malattia) appare come differenza; «Conferma consuntivo» registra
// l'orario reale senza cambiare lo stato; filtri e anno; voce di menu in Controllo di gestione; nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r99-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 // Pubblicazione dal programma (v63SetWeekStatus) con il controllo orario sostituito: qui interessa cosa resta
 // registrato, non le regole. Nello stesso passo (prima del salvataggio, che il server accetta solo con un orario
 // conforme) arriva la malattia di giovedì per ROSSI ANNA: la settimana diventa «modificata».
 // Il server accetta «pubblicata» solo con un orario conforme (i dati sintetici non lo sono): il salvataggio della
 // pubblicazione è simulato senza cambiare revisione; quello successivo, vero, registra «modificata» con il preventivo.
 const rev=await p.evaluate(()=>GOPVDesktop.currentRevision());let fake=0;
 await p.route('**/api/state/save',async route=>{const b=route.request().postDataJSON();let st={};try{st=JSON.parse(b.payload).week_status_by_week||{};}catch{}
  if(Object.values(st).includes('pubblicata')){fake++;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({savedAt:new Date().toISOString(),revision:b.expectedRevision||rev,warning:null})});}
  return route.continue();});
 const pub=await p.evaluate(async()=>{window.__GOPV_TODAY__='2026-12-14';const keep=[window.v83ApprovalReady,window.v70AuditScheduleHard];
  window.v83ApprovalReady=()=>true;window.v70AuditScheduleHard=()=>({ok:true,errors:[],warnings:[]});
  v63SetWeekStatus('pubblicata');await new Promise(r=>setTimeout(r,30));/* risposta alla finestra di conferma */[window.v83ApprovalReady,window.v70AuditScheduleHard]=keep;
  const v=D.versioni_settimana_v271?.['2026-12-07'],out={hook:v63SetWeekStatus.__r99===true,st:D.week_status_by_week['2026-12-07'],ore:v?.preventivo?.ore,ref:GOPVResoconto.hours(D.entries)};
  D.entries.GIO=D.entries.GIO.filter(r=>r.dipendente!=='ROSSI ANNA');D.entries.GIO.push({dipendente:'ROSSI ANNA',causale:'MALATTIA',_grp:'CASSE'});setMod();
  out.mod=D.week_status_by_week['2026-12-07'];return out;});
for(let i=0;i<100&&fake<1;i++)await delay(100);a.equal(pub.st,'pubblicata');a.ok(pub.ore>0);a.equal(pub.ore,pub.ref);a.equal(pub.mod,'modificata');a.ok(fake>=1,'salvataggio della pubblicazione simulato');
 console.log(`PASS pubblicazione: preventivo conservato (${pub.ore} ore); modifica successiva → settimana «modificata»`);
 await delay(1500);a.ok(await p.evaluate(()=>!!D.versioni_settimana_v271?.['2026-12-07']?.preventivo),'preventivo ancora presente dopo il salvataggio');
 await p.locator('#gopv-nav [data-nav="report"]').click();await p.locator('#p-report [role="tab"]',{hasText:'Resoconto settimane'}).click();// D-371: scheda di Report e resoconto
const pg=p.locator('#p-res99 .r99');await pg.waitFor();
 const row=pg.locator('tr[data-r99w="2026-12-07"]');
 a.match(await row.innerText(),/Modificata dopo la pubblicazione/);a.match(await row.innerText(),/1 persona, 1 giorno/);
 await row.locator('[data-r99d]').click();const det=pg.locator('tr.r99-det');await det.waitFor();
 const dt=await det.innerText();a.match(dt,/ROSSI ANNA/);a.match(dt,/Giovedì/);a.match(dt,/MALATTIA/);
 console.log('PASS modifica dopo la pubblicazione: stato e differenze (ROSSI ANNA, giovedì, malattia)');
 // RC-04: durante la settimana niente «Conferma consuntivo», solo la data da cui si potrà confermare
 await p.evaluate(()=>{window.__GOPV_TODAY__='2026-12-10';GOPVUI.rerender();});
 await p.waitForFunction(()=>!document.querySelector('#p-res99 tr[data-r99w="2026-12-07"] [data-r99cons]'));a.match(await row.innerText(),/consuntivo dal 14\/12\/2026/);
 await p.evaluate(()=>{window.__GOPV_TODAY__='2026-12-14';GOPVUI.rerender();});await row.locator('[data-r99cons]').waitFor();
 console.log('PASS RC-04: a settimana in corso il consuntivo non si conferma (mostra «consuntivo dal 14/12/2026»)');
 // conferma consuntivo
 await row.locator('[data-r99cons]').click();await p.waitForFunction(()=>document.querySelector('#p-res99 tr[data-r99w="2026-12-07"]')?.innerText.includes('Consuntivata'));
 const after=await p.evaluate(()=>{const v=D.versioni_settimana_v271['2026-12-07'];return {st:D.week_status_by_week['2026-12-07'],prev:v.preventivo.ore,cons:v.consuntivo.ore,now:GOPVResoconto.hours(D.entries),mal:v.consuntivo.entries.GIO.some(r=>r.dipendente==='ROSSI ANNA'&&r.causale==='MALATTIA'),prevMal:v.preventivo.entries.GIO.some(r=>r.causale==='MALATTIA')};});
 a.equal(after.st,'modificata','il consuntivo non cambia lo stato della settimana');a.equal(after.prev,pub.ore);a.equal(after.cons,after.now);a.ok(after.cons<after.prev);a.ok(after.mal);a.equal(after.prevMal,false);
 console.log(`PASS consuntivo confermato: ${after.prev} → ${after.cons} ore, versione pubblicata conservata`);
 // filtri e anno
 await pg.locator('[data-r99f="dafare"]').click();await p.waitForFunction(()=>!document.querySelector('#p-res99 tr[data-r99w="2026-12-07"]'));
 a.equal(await pg.locator('tbody tr[data-r99w]').count(),52);
 await pg.locator('[data-r99f="cons"]').click();await p.waitForFunction(()=>document.querySelectorAll('#p-res99 tbody tr[data-r99w]').length===1);
 await pg.locator('[data-r99f="tutte"]').click();await pg.locator('[data-r99y]').selectOption('2027');await p.waitForFunction(()=>document.querySelector('#p-res99 tbody tr[data-r99w]')?.dataset.r99w==='2027-01-04');
 a.equal(await pg.locator('tbody tr[data-r99w]').count(),52);
 console.log('PASS filtri (da fare 52, consuntivate 1) e cambio anno (2027: 52 settimane)');
 // apri un'altra settimana dal resoconto
 await pg.locator('[data-r99y]').selectOption('2026');await pg.locator('tr[data-r99w="2026-12-14"] [data-r99go]').click();
 await p.waitForFunction(()=>D.week_start==='2026-12-14');a.ok(await p.locator('#p-res99').evaluate(e=>e.classList.contains('on')));
 a.match(await p.locator('#p-res99 tr[data-r99w="2026-12-07"]').innerText(),/Consuntivata/,'dopo il cambio settimana resta consuntivata (archivio)');
 a.deepEqual(errors,[]);
 console.log('PASS apertura di un’altra settimana dal resoconto; la settimana consuntivata resta tale; nessun errore JavaScript');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
