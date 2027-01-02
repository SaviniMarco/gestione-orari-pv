'use strict';
// D-390 (Marco 21/12, scheda «Sì, integra e togli»): una sola scheda dipendente. Nel programma reale (server + SQLite +
// Chromium), dati sintetici: la vecchia finestra «Modifica dipendente» non si apre più (pulsanti, openDip, ricerca);
// nella scheda: rinomina (ordine, griglia, ferie, liste delle attività), riposi consecutivi, note (restano dopo il
// ridisegno), turni standard A/B/C con lo stesso controllo di prima, nuovo dipendente con scheda corta; SQLite; nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t390-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(()=>{const R=GOPVRisorse;R.upsert(D,R.blank({id:'sc',nome:'Scarico merce',modalita:'fissa',ora_da:'07:00',ora_a:'09:00',ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{abilitate:['ROSSI ANNA'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:['ROSSI ANNA']}}));
  D.ferie_annuali=D.ferie_annuali||{};(D.ferie_annuali['2026']=D.ferie_annuali['2026']||{})['ROSSI ANNA']={'2026-12-24':{tipo:'FERIE'}};D.turni_db['ROSSI ANNA'].pianificazione='manuale';
  D.turni_db['ROSSI LUCA']={...JSON.parse(JSON.stringify(D.turni_db['BIANCHI LUCA'])),nome:'ROSSI LUCA',cognome:'ROSSI',nome_dip:'LUCA',matricola:'S099'};D._dipOrdine.push('ROSSI LUCA');setMod();});await delay(400);
 const P='#p-db',cg=async(sel,v)=>{const l=p.locator(P+' '+sel);await l.fill(v);await l.dispatchEvent('change');await delay(250);};
 // 1) la vecchia finestra non si apre: pulsante tolto, openDip e «Nuovo dipendente» portano alla scheda della pagina
 await p.click('#gopv-nav [data-nav="db"]');await p.waitForSelector(P+' .u-people-det h2');
 a.equal(await p.locator(P+' [data-u="full"]').count(),0,'pulsante «Turni standard e altre opzioni» tolto');
 await p.evaluate(()=>openDip('BIANCHI LUCA'));await p.waitForFunction(()=>/BIANCHI LUCA/.test(document.querySelector('#p-db .u-people-det h2')?.innerText||''));
 a.equal(await p.locator('#mbgDip.open').count(),0);console.log('PASS la vecchia finestra non si apre più: openDip apre la scheda della pagina');
 // 2) rinomina dalla scheda: chiave, ordine, griglia, ferie, attività; gli altri campi restano (pianificazione a mano)
 await p.evaluate(()=>gopvOpenPerson('ROSSI ANNA'));await p.waitForSelector(P+' [data-nm="nome_dip"]');
 await cg('[data-nm="nome_dip"]','ANNALISA');await p.waitForFunction(()=>!!D.turni_db['ROSSI ANNALISA']);
 const r=await p.evaluate(()=>({old:!!D.turni_db['ROSSI ANNA'],ord:D._dipOrdine.includes('ROSSI ANNALISA')&&!D._dipOrdine.includes('ROSSI ANNA'),
  ent:Object.values(D.entries).flat().filter(e=>e.dipendente==='ROSSI ANNA').length,ent2:Object.values(D.entries).flat().filter(e=>e.dipendente==='ROSSI ANNALISA').length,
  fer:!!D.ferie_annuali['2026']['ROSSI ANNALISA'],att:D.attivita_v100.catalogo[0].persone,pian:D.turni_db['ROSSI ANNALISA'].pianificazione,nome:D.turni_db['ROSSI ANNALISA'].nome,h:document.querySelector('#p-db .u-people-det h2').innerText}));
 a.equal(r.old,false);a.ok(r.ord);a.equal(r.ent,0);a.ok(r.ent2>0);a.ok(r.fer,'ferie seguono il nome');a.deepEqual([r.att.abilitate,r.att.responsabili],[['ROSSI ANNALISA'],['ROSSI ANNALISA']]);
 a.equal(r.pian,'manuale','campi della scheda conservati');a.equal(r.nome,'ROSSI ANNALISA');a.match(r.h,/ROSSI ANNALISA/);
 await cg('[data-nm="nome_dip"]','LUCA');
 a.match(await p.locator(P+' [data-err="nm"]').innerText(),/Esiste già un dipendente con questo nome: ROSSI LUCA/);a.ok(await p.evaluate(()=>!!D.turni_db['ROSSI ANNALISA']));
 await p.evaluate(()=>gopvOpenPerson('ROSSI ANNALISA'));
 console.log('PASS rinomina: ordine, griglia, ferie e attività seguono il nome; nome già usato bloccato; altri campi intatti');
 // 3) riposi consecutivi e note (la nota resta dopo il ridisegno)
 await p.evaluate(()=>document.querySelectorAll('#p-db [data-sec]').forEach(d=>{d.open=true;}));await delay(200);
 await p.locator(P+' [data-f="riposi_consecutivi"]').uncheck();await p.waitForFunction(()=>D.turni_db['ROSSI ANNALISA'].riposi_consecutivi===false);
 await cg('[data-f="note_scheduler"]','Preferisce le mattine');await p.waitForFunction(()=>D.turni_db['ROSSI ANNALISA'].note_scheduler==='Preferisce le mattine');
 await p.locator(P+' [data-f="max_chiusure_sett"]').focus();await cg('[data-f="max_chiusure_sett"]','2');
 a.equal(await p.locator(P+' [data-f="note_scheduler"]').inputValue(),'Preferisce le mattine','nota visibile dopo il ridisegno');
 console.log('PASS riposi consecutivi e note nella scheda');
 // 4) turni standard A/B/C: scrittura libera normalizzata, totale, sovrapposizione bloccata con la causa
 await cg('[data-tt="A|LUN"]','9-13 14.00-18:00');await p.waitForFunction(()=>D.turni_db['ROSSI ANNALISA'].turni.A.LUN?.u2==='18:00');
 a.deepEqual(await p.evaluate(()=>D.turni_db['ROSSI ANNALISA'].turni.A.LUN),{e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'});
 await cg('[data-tt="B|MAR"]','14:00-20:00');a.match(await p.locator(P+' .u-turni').innerText(),/8 h[\s\S]*6 h/);
 await cg('[data-tt="A|MAR"]','09:00-17:00 16:00-20:00');a.match(await p.locator(P+' [data-err="tt"]').innerText(),/Turno A MAR: .*si sovrappongono/);
 a.equal(await p.evaluate(()=>D.turni_db['ROSSI ANNALISA'].turni.A.MAR),undefined,'non salvato');
 await cg('[data-tt="B|MAR"]','');a.equal(await p.evaluate(()=>D.turni_db['ROSSI ANNALISA'].turni.B.MAR),undefined,'vuoto = nessun turno');
 console.log('PASS turni standard A/B/C: normalizzati, totali, sovrapposizione non salvata, vuoto toglie il turno');
 // 5) nuovo dipendente con scheda corta
 await p.click(P+' [data-u="new"]');await p.waitForSelector(P+' [data-nf="cognome"]');a.equal(await p.locator('#mbgDip.open').count(),0);
 await p.click(P+' [data-u="new-save"]');a.match(await p.locator(P+' .u-err[role=alert]').innerText(),/cognome e nome/);
 await p.fill(P+' [data-nf="cognome"]','NUOVI');await p.fill(P+' [data-nf="nome_dip"]','ARRIVO');await p.fill(P+' [data-nf="matricola"]','S001');await p.fill(P+' [data-nf="fte"]','30');
 await p.click(P+' [data-u="new-save"]');a.match(await p.locator(P+' .u-err[role=alert]').innerText(),/matricola è già assegnata/);
 await p.fill(P+' [data-nf="matricola"]','S900');await p.selectOption(P+' [data-nf="gruppo_presidio"]','CASSE');await p.click(P+' [data-u="new-save"]');
 await p.waitForFunction(()=>!!D.turni_db['NUOVI ARRIVO']);
 const n=await p.evaluate(()=>({x:D.turni_db['NUOVI ARRIVO'],ord:D._dipOrdine.at(-1),h:document.querySelector('#p-db .u-people-det h2')?.innerText,rows:Object.values(D.entries).flat().filter(e=>e.dipendente==='NUOVI ARRIVO').length}));
 a.equal(n.x.fte,30);a.equal(n.x.gruppo_presidio,'CASSE');a.equal(n.x.matricola,'S900');a.ok(n.x.employee_id);a.equal(n.ord,'NUOVI ARRIVO');a.match(n.h,/NUOVI ARRIVO/);a.ok(n.rows>0,'righe nei giorni del reparto');
 console.log('PASS nuovo dipendente: scheda corta, controlli (nome, matricola), creato nel reparto e aperto nella scheda');
 // 6) SQLite
 await until(()=>{const s=stored();return s.turni_db['NUOVI ARRIVO']&&s.turni_db['ROSSI ANNALISA']?.turni?.A?.LUN?.u2==='18:00'&&s.turni_db['ROSSI ANNALISA'].note_scheduler==='Preferisce le mattine'&&!s.turni_db['ROSSI ANNA'];},'salvataggio SQLite');
 console.log('PASS salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
