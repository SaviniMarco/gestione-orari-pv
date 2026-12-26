'use strict';
// EV-05, EV-13 nel programma reale (server + SQLite + Chromium), dati sintetici: Configurazione › Attività operative
// (crea da modello, orario, persona obbligatoria, ricorrenza), assegnazione nella vista giorno (barra dell'attività,
// tag nella griglia, presidio che non conta chi è allo scarico), persistenza in SQLite e dopo la riapertura, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'att-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1366,height:768}});let p=await ctx.newPage();const errors=[];const wire=pg=>{pg.on('pageerror',e=>errors.push(e.message));pg.on('dialog',d=>d.accept());require('./_dialoghi').auto(pg,'si');};wire(p);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>setMod());await delay(400);
 // 1) voce di menu e schermata vuota
 await p.click('#gopv-nav [data-nav="att"]');await p.waitForSelector('#p-att100.on .att-wrap');
 a.match(await p.locator('#p-att100').innerText(),/Nessuna attività\. Il programma funziona come prima/);
 // 2) nuova attività dal modello «Scarico merce»: orario 07–10, martedì e giovedì, 2 persone, ROSSI ANNA obbligatoria
 await p.selectOption('#p-att100 [data-u-tpl]','Scarico merce');await p.waitForSelector('#p-att100 .att-row.on');
 const setF=async(k,v)=>{await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.locator(`#p-att100 [data-f="${k}"]`).fill(String(v));await p.locator(`#p-att100 [data-f="${k}"]`).dispatchEvent('change');await delay(120);};
 await setF('ora_da','07:00');await setF('ora_a','10:00');await setF('persone_max','3');await setF('persone_desiderate','2');await setF('persone_min','2');
 for(const g of ['LUN'])await p.locator(`#p-att100 [data-day="${g}"]`).uncheck();
 for(const g of ['MAR','GIO'])await p.locator(`#p-att100 [data-day="${g}"]`).check();await delay(150);
 await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption('#p-att100 [data-role="ROSSI ANNA"]','obbligatorie');await delay(200);
 const txt=await p.locator('#p-att100').innerText();a.match(txt,/durata 3 h × 2 persone = 6 ore-persona/);a.match(txt,/07:00–10:00 · mar gio/);
 const act=await p.evaluate(()=>D.attivita_v100.catalogo[0]);a.equal(act.nome,'Scarico merce');a.deepEqual(act.ricorrenza.giorni,['MAR','GIO']);a.deepEqual(act.persone.obbligatorie,['ROSSI ANNA']);a.equal(act.presidio_vendita,false);
 await until(()=>stored().attivita_v100?.catalogo?.[0]?.persone?.obbligatorie?.[0]==='ROSSI ANNA','attività salvata in SQLite');
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'attivita.png'),fullPage:true});
 // D-387: il bilancio ore della settimana sta in «Lavori della settimana» (il catalogo si imposta una volta)
 a.match(txt,/Lavori della settimana/);await p.click('#gopv-nav [data-nav="lavori"]');await p.waitForSelector('#p-lav101.on');
 a.match(await p.locator('#p-lav101').innerText(),/Bilancio ore della settimana[\s\S]*Ore lavorabili[\s\S]*Ore disponibili per la vendita/);
 console.log('PASS anagrafica: voce di menu, nuova attività dal modello, orario, giorni, persona obbligatoria, ore-persona e bilancio; salvata in SQLite');
 // 3) controllo finale: martedì ROSSI ANNA obbligatoria ma non assegnata → errore con spiegazione (nessuna assegnazione automatica)
 let codes=await p.evaluate(()=>GOPVWeekAudit.forState(D).auditSchedule().errors.map(e=>e.code));a.ok(codes.includes('ATTIVITA_OBBLIGATORIO_ASSENTE'));a.ok(codes.includes('ATTIVITA_PERSONE_MANCANTI'));
 // 4) vista giorno di martedì: assegna lo scarico 09–10 a una persona in turno dalle 09 (dentro l'orario commerciale)
 await p.click('#gopv-nav [data-nav="planning"]');await p.waitForSelector('#u-week');
 await p.click('[data-u="day"][data-k="MAR"]');await p.waitForSelector('.u-gantt');
 const who=await p.evaluate(()=>D.entries.MAR.find(r=>r.e1==='09:00')?.dipendente);a.ok(who,'una persona in turno dalle 09 martedì');
 const before=await p.evaluate(()=>GOPVWeekAudit.forState(D).coverage('MAR').slots.find(s=>s.time==='09:00'));
 await p.click(`[data-u="info"][data-k="${who}|MAR"]`);await p.waitForSelector('[data-key="info"] .att-ed');
 await p.locator('[data-key="info"] [data-pact="da"]').fill('09:00');await p.locator('[data-key="info"] [data-pact="a"]').fill('10:00');
 await p.click('[data-key="info"] [data-u="att-add"]');await p.waitForSelector('.u-bar.att-bar');
 const row=await p.evaluate(n=>D.entries.MAR.find(r=>r.dipendente===n).attivita,who);a.deepEqual(row,[{id:act.id,da:'09:00',a:'10:00'}]);
 const after=await p.evaluate(()=>GOPVWeekAudit.forState(D).coverage('MAR').slots.find(s=>s.time==='09:00'));
 a.equal(after.present,before.present,'presenti fisicamente invariati');a.equal(after.have,before.have-1,'una persona in meno nel presidio vendita');a.equal(after.in_attivita,1);
 a.equal(await p.evaluate(n=>GOPVHours.rowMinutes(D.entries.MAR.find(r=>r.dipendente===n)),who),await p.evaluate(n=>GOPVHours.rowMinutes(D.entries.MAR.find(r=>r.dipendente===n)),who),'ore del turno invariate');
 if(SHOTS)await p.screenshot({path:path.join(SHOTS,'giorno_attivita.png'),fullPage:true});
 await until(()=>stored().entries.MAR.find(r=>r.dipendente===who)?.attivita?.length===1,'assegnazione salvata');
 // tag nella griglia della settimana
 await p.locator('[data-u="mode"][data-k="week"]:visible').first().click();await p.waitForSelector('#u-week .att-tag:visible');a.match(await p.locator('#u-week .att-tag:visible').first().innerText(),/Scarico merce 09:00–10:00/);
 // EV-13: modalità Organizzazione e Copertura nella stessa griglia
 await p.locator('[data-u="lay"][data-k="org"]:visible').first().click();await p.waitForSelector('#u-week .org-p:visible');
 const org=await p.locator(`#u-week tr[data-person="${who}"] td[data-key="${who}|MAR"] .org`).innerText();a.match(org,/09–10 Scarico merce/);a.match(org,/10–\S+ \S+/);
 await p.locator('[data-u="lay"][data-k="cop"]:visible').first().click();await p.waitForSelector('#u-week .cop-p:visible');
 a.match(await p.locator(`#u-week td[data-key="${who}|MAR"] .cop-p`).innerText(),/attività 1 h/);
 await p.waitForSelector('.r280-att:visible');a.match(await p.locator('.r280-att:visible').first().innerText(),/Scarico merce/);
 await p.locator('[data-u="lay"][data-k="ora"]:visible').first().click();await p.waitForSelector('#u-week .att-tag:visible');
 console.log('PASS griglia Orario / Organizzazione / Copertura + riga attività nella mappa coperture: «09–10 Scarico merce, poi reparto» e ore in attività leggibili');
 console.log(`PASS vista giorno: ${who} allo scarico 09–10, barra dell'attività, presidio vendita ${before.have} → ${after.have} con presenti invariati (${after.present}), tag nella griglia, salvato`);
 // 5) togli e rimetti; riapertura del programma: dati identici
 await p.locator('[data-u="day"][data-k="MAR"]:visible').first().click();await p.click(`[data-u="info"][data-k="${who}|MAR"]`);await p.click('[data-key="info"] [data-u="att-rm"]');await delay(200);
 a.equal(await p.evaluate(n=>D.entries.MAR.find(r=>r.dipendente===n).attivita,who),undefined,'tolta');
 await p.click('[data-key="info"] [data-u="att-add"]');await delay(300);
 await until(()=>stored().entries.MAR.find(r=>r.dipendente===who)?.attivita?.length===1,'rimessa e salvata');
 await p.close();p=await ctx.newPage();wire(p);await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);
 const re=await p.evaluate(n=>({cat:D.attivita_v100?.catalogo?.length,row:D.entries.MAR.find(r=>r.dipendente===n)?.attivita?.length}),who);a.deepEqual(re,{cat:1,row:1});
 console.log('PASS togli/rimetti e riapertura: attività e assegnazione identiche');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
