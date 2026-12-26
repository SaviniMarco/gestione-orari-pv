'use strict';
// D-391 (Marco 21/12): indisponibilità fisse nella scheda dipendente e maternità tra le assenze, nel programma reale
// (server + SQLite + Chromium), dati sintetici. Scheda › Disponibilità: aggiunta con controllo, eventi «Non disponibile»
// nel calendario e nel pacchetto per Colab (fascia e giornata), Ferie e assenze con nota e data tolta che resta tolta,
// regola tolta. Maternità: salvata come Congedo + sottotipo, «MATERNITÀ» in griglia, codice Zucchetti proprio se
// indicato nel profilo (altrimenti quello del Congedo). SQLite; nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t391-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const P='#p-db',EV=(n,d)=>p.evaluate(([n,d])=>{const e=D.ferie_annuali?.[d.slice(0,4)]?.[n]?.[d];return e?{tipo:e.tipo,fs:e.fasce_orarie,src:e.source,note:e.note,sotto:e.sottotipo}:null;},[n,d]);
 const add=async(g,da,al,m,dal='',fino='')=>{await p.selectOption(P+' [data-if="giorno"]',g);await p.fill(P+' [data-if="da"]',da);await p.fill(P+' [data-if="a"]',al);await p.fill(P+' [data-if="motivo"]',m);
  await p.fill(P+' [data-if="valida_dal"]',dal);await p.fill(P+' [data-if="valida_al"]',fino);await p.click(P+' [data-u="indf-add"]');await delay(400);};
 // 1) scheda › Disponibilità: aggiunta con controllo degli orari
 await p.click('#gopv-nav [data-nav="db"]');await p.evaluate(()=>gopvOpenPerson('ROSSI ANNA'));await p.waitForSelector(P+' [data-sec="disp"]');
 await p.evaluate(()=>{document.querySelector('#p-db [data-sec="disp"]').open=true;});await delay(200);
 await add('MAR','14:00','','');a.match(await p.locator(P+' [data-err="if"]').innerText(),/sia «dalle» sia «alle»/);
 a.equal(await p.evaluate(()=>(D.turni_db['ROSSI ANNA'].indisp_fisse||[]).length),0,'regola errata non salvata');
 await add('MAR','14:00','20:00','università');await add('GIO','','','visita','2026-12-01','2027-01-31');
 const rows=(await p.locator(P+' table.u-indf tr').allInnerTexts()).map(t=>t.replace(/Tassativa\s+Da evitare se possibile/,''));a.equal(rows.length,3);a.match(rows[1],/Mar\s+14:00–20:00\s+università\s+sempre/);a.match(rows[2],/Gio\s+tutto il giorno\s+visita\s+dal 01\/12\/2026 al 31\/01\/2027/);
 console.log('PASS scheda: aggiunta con controllo, tabella leggibile');
 // 2) calendario e pacchetto per Colab della settimana 07/12
 a.deepEqual(await EV('ROSSI ANNA','2026-12-08'),{tipo:'indisp_oraria',fs:[{dal:'14:00',al:'20:00'}],src:'fissa390',note:'università',sotto:undefined});
 a.equal((await EV('ROSSI ANNA','2026-12-10')).tipo,'indisp_giornata');a.equal((await EV('ROSSI ANNA','2027-01-28')).tipo,'indisp_giornata');a.equal(await EV('ROSSI ANNA','2027-02-04'),null,'fuori periodo');
 const pay=await p.evaluate(()=>{const pl=GOPV92Coverage.dryRunPayload().payload,e=(pl.dipendenti||[]).find(x=>x.nome==='ROSSI ANNA');return {mar:e?.fasce_orarie_indisp?.MAR,ind:[...(e?.indisponibile_settimana||[]),...(pl.indisponibilita_settimana?.['ROSSI ANNA']||[])]};});
 a.ok(JSON.stringify(pay.mar).includes('14:00')&&JSON.stringify(pay.mar).includes('20:00'),'Colab riceve la fascia: '+JSON.stringify(pay.mar));a.ok(pay.ind.includes('GIO'),'Colab riceve la giornata: '+JSON.stringify(pay.ind));
 console.log('PASS calendario (fascia, giornata, periodo) e pacchetto per Colab');
 // 3) Ferie e assenze: nota sulla data generata; eliminata resta eliminata; dopo ricarica non torna
 await p.click('#gopv-nav [data-nav="ferie"]');await p.click('[data-cal="ROSSI ANNA|2026-12-10"]');
 a.match(await p.locator('[data-key="det"]').innerText(),/Indisponibilità fissa della scheda dipendente/);
 await p.locator('[data-u="remove"]:visible').click();await delay(400);a.equal(await EV('ROSSI ANNA','2026-12-10'),null);
 a.equal((await EV('ROSSI ANNA','2026-12-17')).tipo,'indisp_giornata','le altre date restano');
 await until(()=>(stored().turni_db['ROSSI ANNA'].indisp_fisse_salta||[]).includes('2026-12-10'),'salvataggio della data tolta');
 await p.reload();await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 a.equal(await EV('ROSSI ANNA','2026-12-10'),null,'dopo la riapertura la data tolta resta tolta');a.equal((await EV('ROSSI ANNA','2026-12-08')).tipo,'indisp_oraria');
 console.log('PASS Ferie e assenze: nota, data tolta resta tolta anche dopo la riapertura');
 // 4) regola tolta: eventi tolti
 await p.click('#gopv-nav [data-nav="db"]');await p.evaluate(()=>gopvOpenPerson('ROSSI ANNA'));await p.waitForSelector(P+' [data-u="indf-rm"]');
 await p.locator(P+' [data-u="indf-rm"]').first().click();await delay(400);
 a.equal(await EV('ROSSI ANNA','2026-12-08'),null,'regola del martedì tolta');a.equal((await EV('ROSSI ANNA','2026-12-17')).tipo,'indisp_giornata','l’altra resta');
 console.log('PASS regola tolta: tolti solo i suoi giorni');
 // 5) maternità: tipo dedicato, salvata come congedo, «MATERNITÀ» in griglia, codice Zucchetti
 await p.click('#gopv-nav [data-nav="ferie"]');await p.locator('[data-u="new"]:visible').click();
 await p.selectOption('[data-ff="dipendente"]','BIANCHI LUCA');a.ok(await p.locator('[data-ff="tipo"] option[value="maternita"]').count(),'Maternità tra i tipi');
 await p.selectOption('[data-ff="tipo"]','maternita');await p.fill('[data-ff="data_dal"]','2026-12-07');await p.fill('[data-ff="data_al"]','2026-12-13');await p.locator('[data-u="save"]:visible').click();await delay(500);
 const m=await EV('BIANCHI LUCA','2026-12-09');a.equal(m.tipo,'congedo');a.equal(m.sotto,'maternita');
 a.match(await p.locator('.u-legend').innerText(),/Maternità 7/);
 await p.click('#gopv-nav [data-nav="planning"]');await delay(800);
 const g=await p.evaluate(()=>[...document.querySelectorAll('#p-planning tr, [data-screen=planning] tr')].find(t=>t.innerText.includes('BIANCHI LUCA'))?.innerText||'');
 const nr=await p.evaluate(()=>Object.values(D.entries).filter(l=>l.some(e=>e.dipendente==='BIANCHI LUCA')).length);a.ok(nr>=5);// i dati di prova non hanno la riga in due giorni
 a.equal((g.match(/MATERNITÀ/g)||[]).length,nr,'griglia: '+g.replace(/\s+/g,' '));
 const z=await p.evaluate(()=>{const row=(D.entries.MER||[]).find(e=>e.dipendente==='BIANCHI LUCA');const pr=D.scheduler_cfg.zucchetti_profile=D.scheduler_cfg.zucchetti_profile||{};
  const cz=()=>v63AnalyzeZucchetti().rows.find(r=>r.dipendente==='BIANCHI LUCA'&&r.giorno==='MER')?.causale;
  pr.causali_map={CONGEDO:'CNG'};const c1=cz();pr.causali_map={CONGEDO:'CNG',MATERNITA:'MAT'};return {c1,c2:cz(),sub:row.causale_sotto,c:row.causale};});
 a.deepEqual(z,{c1:'CNG',c2:'MAT',sub:'MATERNITA',c:'CONGEDO'},'Zucchetti: codice maternità se indicato, altrimenti congedo');
 console.log('PASS maternità: congedo con sottotipo, griglia «MATERNITÀ», codice Zucchetti proprio o del congedo');
 // 6) SQLite e nessun errore
 await p.evaluate(()=>setMod());await until(()=>{const s=stored();return s.turni_db['ROSSI ANNA'].indisp_fisse?.length===1&&s.ferie_annuali['2026']['BIANCHI LUCA']['2026-12-09']?.sottotipo==='maternita';},'salvataggio SQLite');
 console.log('PASS salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
