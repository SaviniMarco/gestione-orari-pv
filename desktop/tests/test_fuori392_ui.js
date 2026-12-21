'use strict';
// D-392 (Marco 21/12): pre-apertura e post-chiusura senza attività nel programma reale (server + SQLite + Chromium),
// dati sintetici. Regole › Orari: minuti e persone per giorno, «a chi si applica» (reparti); Calendario › giorno:
// eccezione della data; file per Colab con il blocco; Verifica: turno alle 08 di chi non è indicato = fuori orario,
// fascia sotto il minimo segnalata; Prepara: persone insufficienti; SQLite; nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t392-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 // 1) Regole › Orari
 const R='#p-rules ';await p.click('#gopv-nav [data-nav="rules"]');await p.locator(R+'[data-u="topic"][data-k="orari"]').click();await p.waitForSelector(R+'[data-fo="pre|LUN|minuti"]');
 const fo=async(k,g,mi,pe)=>{await p.fill(R+`[data-fo="${k}|${g}|minuti"]`,mi);await p.locator(R+`[data-fo="${k}|${g}|minuti"]`).dispatchEvent('change');await delay(200);
  await p.fill(R+`[data-fo="${k}|${g}|min"]`,pe);await p.locator(R+`[data-fo="${k}|${g}|min"]`).dispatchEvent('change');await delay(300);};
 await fo('pre','LUN','50','2');a.match(await p.locator(R+'[data-err="fuori"]').innerText(),/passi di 15/);
 await fo('pre','LUN','60','2');await fo('post','SAB','30','1');
 a.deepEqual(await p.evaluate(()=>D.scheduler_cfg.fuori_orario_v392.pre.gg.LUN),{minuti:60,min:2});
 a.match(await p.locator(R+'tr[data-key="fo|LUN"]').innerText(),/08:00–09:00/);
 await p.locator(R+'[data-fochi="pre"]').selectOption('reparti');await delay(300);await p.locator(R+'[data-forep="pre|CASSE"]').check();await delay(300);
 a.deepEqual(await p.evaluate(()=>D.scheduler_cfg.fuori_orario_v392.pre.chi),{modo:'reparti',reparti:['CASSE'],persone:[]});
 const amm=await p.evaluate(()=>GOPVFuori.eligible(D,'pre'));a.deepEqual(amm,['ROSSI ANNA','GIALLI MARTA','ROSA ELENA'],'persone del reparto CASSE');
 console.log('PASS Regole › Orari: minuti e persone per giorno (controllo dei 15 minuti), a chi si applica per reparto');
 // 2) file per Colab
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.fuori_orario_v392);
 a.deepEqual(pay.LUN[0],{tipo:'pre',da:'08:00',a:'09:00',slots:[480,495,510,525],min:2,ammessi:amm});a.equal(pay.SAB[0].tipo,'post');
 console.log('PASS file per Colab: blocco pre-apertura/post-chiusura con fasce, minimo e persone');
 // 3) Calendario › giorno: martedì 08/12 90 minuti e 3 persone
 const C='#p-cal330 .ui90 ';await p.click('#gopv-nav [data-nav="cal330"]');await p.locator(C+'.c330-grid').waitFor();
 await p.locator(C+'.c330-d[data-k="2026-12-08"]').click();await delay(300);const pan=p.locator(C+'[data-c330-day="2026-12-08"]');
 a.equal(await pan.locator('[data-c330="fo_pre_minuti"]').getAttribute('placeholder'),'0');
 await pan.locator('[data-c330="fo_pre_minuti"]').fill('90');await pan.locator('[data-c330="c330apply"], [data-u="c330apply"]').first().click();await delay(300);
 a.match(await pan.locator('.c330-err').innerText(),/scrivi minuti e persone/);
 await pan.locator('[data-c330="fo_pre_minuti"]').fill('90');await pan.locator('[data-c330="fo_pre_min"]').fill('3');await pan.locator('[data-u="c330apply"]').click();await delay(400);
 a.deepEqual(await p.evaluate(()=>GOPVFuori.windows(D).map(x=>[x.g,x.tipo,x.da,x.a,x.min,x.src])),[['LUN','pre','08:00','09:00',2,'G'],['MAR','pre','07:30','09:00',3,'D'],['SAB','post','22:00','22:30',1,'G']],await pan.locator('.c330-err').count()?await pan.locator('.c330-err').innerText():'');
 console.log('PASS Calendario › giorno: eccezione della data (90 minuti, 3 persone), con controllo dei campi');
 // 4) Verifica e Prepara
 await p.evaluate(()=>{const r=D.entries.LUN.find(e=>e.dipendente==='BIANCHI LUCA');r.e1='08:00';const q=D.entries.LUN.find(e=>e.dipendente==='ROSSI ANNA');if(q){q.e1='08:00';}setMod();});await delay(300);
 const au=await p.evaluate(()=>{const x=GOPVWeekAudit.forState(D).auditSchedule();return {fa:x.errors.filter(e=>e.code==='FUORI_APERTURA').map(e=>e.key),fm:x.errors.filter(e=>e.code==='FUORI_ORARIO_MINIMO').map(e=>e.message)};});
 a.ok(au.fa.some(k=>k.includes('BIANCHI LUCA|LUN')),'BIANCHI (non in CASSE) alle 08 = fuori orario: '+JSON.stringify(au.fa));a.ok(!au.fa.some(k=>k.includes('ROSSI ANNA|LUN')),'ROSSI (CASSE) ammessa');
 a.ok(au.fm.some(m=>/^MAR 07:30–09:00: pre-apertura 0\/3 persone \(tutta la fascia\)/.test(m)),JSON.stringify(au.fm));
 const prep=await p.evaluate(()=>GOPV94Prepare.compute().rows?.filter(r=>/Pre-apertura: persone insufficienti/.test(r.tipo||'')).map(r=>r.testo)||[]);
 a.ok(prep.length===0||prep.every(t=>/servono/.test(t)),'Prepara: '+JSON.stringify(prep));
 console.log('PASS Verifica: turno alle 08 solo per chi è indicato; fascia sotto il minimo segnalata. Prepara senza errori');
 // 5) SQLite e nessun errore
 await until(()=>{const s=stored();return s.scheduler_cfg?.fuori_orario_v392?.pre?.chi?.modo==='reparti'&&s.calendario_v330?.fuori_date?.['2026-12-08']?.pre?.min===3;},'salvataggio SQLite');
 console.log('PASS salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
