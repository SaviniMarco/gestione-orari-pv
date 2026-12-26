'use strict';
// Audit coerenza simultanea 14/12 §12: percorso in 18 passi sul programma reale (server + SQLite + Chromium) con il MOTORE
// REALE (Python, OR-Tools). Dati SINTETICI (ui90_seed, 12 persone fittizie).
//  1 configurazione · 2 dipendenti (direttore fuori presidio) · 3 due attività simultanee · 4 ferie simulate ·
//  5 conseguenze (attività contemporanee) · 6 modifica attività (nessun risultato vecchio) · 7 copertura manuale del direttore
//  · 8 annulla / ripeti · 9 assenza successiva del direttore (conflitto) e prepara · 10 esportazione · 11 motore reale ·
//  12 importazione (Colab non sovrascrive la copertura) · 13 coperture · 14 modifica manuale · 15 validazione/pubblicazione ·
//  16 chiusura e riapertura · 17 cambio settimana e ritorno · 18 SQLite.
// Per ogni passo: nessun errore JavaScript, dati in SQLite, tempi. Richiede GOPV_TEST_PYTHON con ortools; altrimenti SKIP.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFile,execFileSync,spawnSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const Zip=require('../app/jszip.min');
const PY=process.env.GOPV_TEST_PYTHON||'python3';
if(spawnSync(PY,['-c','import ortools']).status!==0){console.log('SKIP percorso coerenza simultanea: serve Python con ortools (GOPV_TEST_PYTHON)');process.exit(0);}
const SCALE=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cs-pc-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b,srv;
process.on('exit',()=>{try{srv?.kill();}catch{}});
const dataDir=path.join(root,'GestioneOrariPV'),W='2026-12-07',MAR='2026-12-08';
const start=(today='2026-12-04')=>spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:today},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,msg,ms=20000){const t=Date.now();while(Date.now()-t<ms){try{if(pred())return;}catch{}await delay(120);}throw Error('Timeout: '+msg);}
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'tempo':es.get('tempo_totale_s')}))`;
let cur=0;const X='NERI PAOLO',Y='GIALLI MARTA',Z='BLU ENRICO',DIR='CELESTI UGO',T0=Date.now(),times={};
const log=(n,m)=>{times[n]=Date.now();cur=n;console.log(`PASS ${String(n).padStart(2)} ${m} (${((Date.now()-T0)/1000).toFixed(1)} s)`);};
(async()=>{
 srv=start();let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();let p;const errors=[],dialogs=[];
 const wire=pg=>{pg.on('pageerror',e=>errors.push(`dopo il passo ${cur}: ${e.message}`));pg.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(pg,'si',dialogs);pg.setDefaultTimeout(30000);};
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&window.GOPVFerie&&window.GOPVDisp&&window.GOPV94Prepare&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);};
 const nav=async k=>{await p.locator(`#gopv-nav [data-nav="${k}"]`).click();};
 const reopen=async today=>{await p.close();srv.kill();await new Promise(r=>srv.once('exit',r));try{fs.unlinkSync(path.join(dataDir,'server.json'));}catch{}const t=Date.now();
  srv=start(today);info=null;for(let i=0;i<150&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
  p=await b.newPage({viewport:{width:1366,height:900}});wire(p);await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);const ms=Date.now()-t;await ready();return ms;};
 // 1) configurazione: negozio sintetico, presidio minimo 2, cassa minima 1, altri reparti senza minimo
 p=await b.newPage({viewport:{width:1366,height:900}});wire(p);const t1=Date.now();await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(async()=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,[]]));window._v61EnsureRules();D.scheduler_cfg.presidio_min_default=2;D.scheduler_cfg.rules_v61.limiti.presidio_min_default=2;
  for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;await gopvSaveNow('manual');});
 await until(()=>stored().nome_pv==='PV Demo'&&stored().scheduler_cfg.presidio_min_default===2,'configurazione in SQLite');
 const other0=JSON.stringify(Object.fromEntries(Object.entries(stored().week_archive||{}).filter(([k])=>k!==W)));
 log(1,`configurazione: PV Demo, settimana 07/12 vuota, presidio minimo 2, cassa minima 1, avvio in ${Date.now()-t1} ms; in SQLite`);
 // 2) dipendenti: il direttore (fuori presidio, abilitato alla cassa) e le chiavi
 await p.evaluate(async([dir])=>{GOPVUI.commit(D=>{Object.assign(D.turni_db[dir],{escluso_presidio:true,indennita_cassa:true});for(const n of Object.keys(D.turni_db).slice(0,6))Object.assign(D.turni_db[n],{chiavi_apertura:true,chiavi_chiusura:true});});await gopvSaveNow('manual');},[DIR]);
 await until(()=>stored().turni_db[DIR].escluso_presidio===true,'direttore in SQLite');
 log(2,`${DIR} direttore fuori presidio, abilitato alla cassa; chiavi a 6 persone; in SQLite`);
 // 3) attività simultanee martedì 10–12: Scarico merce (dalla schermata Attività) e Ordini web, abilitati solo X e Y
 await nav('att');await p.waitForSelector('#p-att100.on .att-wrap');
 const setF=async(k,v)=>{await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));const l=p.locator(`#p-att100 [data-f="${k}"]`);await l.fill(String(v));await l.dispatchEvent('change');await delay(120);};
 const mkAct=async(tpl)=>{await p.selectOption('#p-att100 [data-u-tpl]',tpl);await p.waitForSelector('#p-att100 .att-row.on');
  if(!await p.locator('#p-att100 [data-f="ora_da"]').count()){await p.selectOption('#p-att100 [data-f="modalita"]','fissa');await p.waitForSelector('#p-att100 [data-f="ora_da"]');}
  await setF('ora_da','10:00');await setF('ora_a','12:00');await setF('persone_max','1');await setF('persone_desiderate','1');await setF('persone_min','1');
  for(const g of ['LUN','MER','GIO','VEN','SAB','DOM'])if(await p.locator(`#p-att100 [data-day="${g}"]`).isChecked())await p.locator(`#p-att100 [data-day="${g}"]`).uncheck();
  if(!await p.locator('#p-att100 [data-day="MAR"]').isChecked())await p.locator('#p-att100 [data-day="MAR"]').check();await delay(150);
  for(const n of [X,Y]){await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption(`#p-att100 [data-role="${n}"]`,'abilitate');await delay(150);}};
 await mkAct('Scarico merce');
 await mkAct('Preparazione ordini web');const webName=await p.evaluate(()=>D.attivita_v100.catalogo[1].nome);
 const acts=await p.evaluate(()=>D.attivita_v100.catalogo.map(x=>[x.nome,x.ora_da,x.ora_a,x.persone.abilitate.slice().sort(),x.obbligatoria,x.presidio_vendita]));
 a.equal(acts.length,2);for(const x of acts){a.deepEqual(x.slice(1,4),['10:00','12:00',[Y,X].sort()]);a.equal(x[4],true);}
 await until(()=>(stored().attivita_v100?.catalogo||[]).filter(x=>x.persone?.abilitate?.length===2).length===2,'attività in SQLite');
 log(3,`attività «Scarico merce» e «${webName}» martedì 10:00–12:00, 1 persona ciascuna, obbligatorie, abilitati ${X} e ${Y}; in SQLite`);
 // 4) ferie simulate di X martedì (nessun dato scritto)
 await nav('ferie');await p.waitForSelector('.u-sus');const fer0=await p.evaluate(()=>JSON.stringify([D.ferie_annuali,D.richieste_ferie]));
 const simX=async()=>{await p.click('[data-u="new"]');await p.waitForSelector('[data-ff="tipo"]');await p.selectOption('[data-ff="tipo"]','ferie');
  await p.selectOption('[data-ff="dipendente"]',X);await p.fill('[data-ff="data_dal"]',MAR);await p.fill('[data-ff="data_al"]',MAR);
  const t=Date.now();await p.click('[data-u="simula"]');await p.waitForSelector('.u-sim');return {txt:(await p.locator('.u-sim').innerText()).replace(/\s+/g,' '),ms:Date.now()-t};};
 const s1=await simX();a.equal(await p.evaluate(()=>JSON.stringify([D.ferie_annuali,D.richieste_ferie])),fer0,'simulazione: nessun dato scritto');
 log(4,`ferie simulate di ${X} martedì (${s1.ms} ms): nessun dato scritto`);
 // 5) conseguenze: le due attività contemporanee, 1 persona mancante per 2 ore, causa (X in ferie), nessun «presidio»
 const line=s1.txt.match(new RegExp(`MAR 08/12 10:00–12:00: Scarico merce \\(1\\) e ${webName.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')} \\(1\\)\\. Servono 2 persone contemporaneamente; utilizzabile soltanto ${Y}[^.]*\\. ${X} in ferie\\. Manca 1 persona per 2 ore[^.]*\\.`));
 a.ok(line,s1.txt);a.doesNotMatch(line[0],/presidio/i);a.match(s1.txt,/non sostenibile/);
 log(5,'conseguenze: «'+line[0]+'»');
 // 6) modifica attività: Z abilitato agli ordini web → nuova simulazione senza la mancanza (nessun risultato vecchio)
 await nav('att');await p.waitForSelector('#p-att100.on .att-wrap');await p.locator('#p-att100 .att-row',{hasText:webName}).click();await p.waitForSelector(`#p-att100 [data-role="${Z}"]`,{state:'attached'});
 await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption(`#p-att100 [data-role="${Z}"]`,'abilitate');await p.waitForFunction(([z,w])=>D.attivita_v100.catalogo.find(x=>x.nome===w).persone.abilitate.includes(z),[Z,webName]);
 await nav('ferie');await p.waitForSelector('.u-sus');const s2=await simX();a.doesNotMatch(s2.txt,/Servono 2 persone contemporaneamente/,s2.txt);
 await until(()=>stored().attivita_v100.catalogo.find(x=>x.nome===webName).persone.abilitate.includes(Z),'modifica in SQLite');
 log(6,`${Z} abilitato a «${webName}»: la nuova simulazione non segnala più il conflitto (${s2.ms} ms)`);
 // 7) copertura manuale: il direttore copre la cassa martedì 15–17 dentro il suo turno (nessuna ora in più)
 await p.evaluate(dir=>GOPVUI.commit(D=>{const r=D.entries.MAR.find(x=>x.dipendente===dir)||(D.entries.MAR.push({dipendente:dir,_grp:'ATTREZZI'}),D.entries.MAR.find(x=>x.dipendente===dir));
  Object.assign(r,{e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',causale:'',solver_mode:'locked',manuale_v97:true});}),DIR);
 const cov7=await p.evaluate(dir=>{const P=GOPV94Prepare,dr=GOPV92Coverage?.dryRunPayload?.()||null;const pay=(dr&&dr.payload)||GOPV92Coverage.dryRunPayload().payload;
  const pr={giorno:'MAR',dal:'15:00',al:'17:00',reparto:'CASSE',utilizzabili:0};const c=P.candidates(pay,pr).find(x=>x.nome===dir);if(!c||!c.ok)return {err:JSON.stringify(c)};
  const o=c.options.find(x=>x.tipo==='in_turno');const prev=P.preview(pay,pr,c,o);P.assign(pr,c,o);
  return {opt:o,righe:prev.righe,lista:JSON.parse(JSON.stringify(D.coperture_forzate_v92[D.week_start]))};},DIR);
 a.ok(!cov7.err,cov7.err);a.equal(cov7.opt.ore_aggiunte,0,'nessuna ora in più');a.equal(cov7.lista.length,1);a.deepEqual([cov7.lista[0].giorno,cov7.lista[0].dal,cov7.lista[0].al,cov7.lista[0].reparto],['MAR','15:00','17:00','CASSE']);
 const pay7=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload);
 const rowsDir=Object.entries(pay7.turni_manual_locked||{}).flatMap(([g,L])=>L.filter(r=>r.nome&&JSON.stringify(r.reparti_assegnati||[]).includes('forzata')).map(r=>[g,r.reparti_assegnati.filter(x=>x.forzata).map(x=>x.da+'-'+x.a+' '+x.gruppo)]));
 a.equal(rowsDir.length,1,'copertura solo martedì: '+JSON.stringify(rowsDir));a.deepEqual(rowsDir[0],['MAR',['15:00-17:00 CASSE']]);
 await until(()=>(stored().coperture_forzate_v92?.[W]||[]).length===1,'copertura in SQLite');
 log(7,`copertura manuale: ${DIR} in cassa martedì 15:00–17:00 dentro il turno (0 ore in più), solo quel giorno e quella fascia nel file per Colab; in SQLite`);
 // 8) annulla e ripeti: la decisione si toglie e si rimette, file per Colab coerente
 await p.evaluate(()=>GOPV94Prepare.undo('coperture_forzate_v92',0));a.equal(await p.evaluate(()=>(D.coperture_forzate_v92[D.week_start]||[]).length),0);
 a.equal(await p.evaluate(()=>(GOPV92Coverage.dryRunPayload().payload.coperture_forzate_v92||[]).length),0,'annullata: niente nel file per Colab');
 await p.evaluate(l=>{D.coperture_forzate_v92[D.week_start].push(l);},cov7.lista[0]);a.equal(await p.evaluate(()=>(GOPV92Coverage.dryRunPayload().payload.coperture_forzate_v92||[]).length),1,'ripetuta');
 await p.evaluate(async()=>{await gopvSaveNow('manual');});await until(()=>(stored().coperture_forzate_v92?.[W]||[]).length===1,'ripetuta in SQLite');
 log(8,'annulla: copertura tolta (anche dal file per Colab); ripeti: di nuovo una sola copertura; SQLite allineato');
 // 9) assenza successiva del direttore: conflitto segnalato, copertura non conteggiata né inviata, decisione NON cancellata
 await p.evaluate(dir=>GOPVUI.commit(D=>{const y=D.ferie_annuali['2026']=D.ferie_annuali['2026']||{};(y[dir]=y[dir]||{})['2026-12-08']={tipo:'permesso_ore',stato:'approvato',fascia_dal:'15:00',fascia_al:'18:00'};}),DIR);
 const c9=await p.evaluate(()=>{const pay=GOPV92Coverage.dryRunPayload().payload;const an=GOPV92Feasibility.analyze(pay);
  return {inv:pay.coperture_forzate_non_valide_v98,forz:pay.coperture_forzate_v92.length,prob:an.problemi.filter(x=>/Copertura assegnata non valida/.test(x.tipo)).map(x=>x.perche),dec:(D.coperture_forzate_v92[D.week_start]||[]).length};});
 a.equal(c9.forz,0,'non inviata a Colab');a.equal(c9.dec,1,'decisione del direttore non cancellata');a.equal(c9.prob.length,1,JSON.stringify(c9));a.match(c9.prob[0],/non è disponibile \(indisponibile 15:00-18:00|permesso/);
 await p.evaluate(dir=>GOPVUI.commit(D=>{delete D.ferie_annuali['2026'][dir]['2026-12-08'];}),DIR);
 a.equal(await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.coperture_forzate_v92.length),1,'assenza tolta: copertura di nuovo valida');
 await nav('home');await delay(600);if(await p.locator('#p94-home [data-p94-open]').count())await p.locator('#p94-home [data-p94-open]').click();else await p.evaluate(()=>v66RunPrecheck());
 const pan=p.locator('#p-prepara94.on');await pan.waitFor();const stato=await pan.locator('.p94-state').getAttribute('data-stato');
 const righe9=await p.evaluate(()=>GOPV94Prepare.compute().analisi.righe.filter(x=>x.categoria==='mancanza').map(x=>(x.giorno||'')+' '+x.tipo+': '+(x.causa||x.perche||'')));if(process.env.GOPV_CS_DEBUG)console.log(righe9);
 log(9,`permesso del direttore 15–18 dopo la copertura: «Copertura assegnata non valida» (${c9.prob[0].slice(0,90)}…), non inviata, decisione conservata; tolto il permesso torna valida. Prepara la settimana: «${stato}»`);
 // 10) esportazione
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path);const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));
 a.equal(input.attivita_v100?.length,2,'due attività');a.equal(input.coperture_forzate_v92.length,1);
 const lk=Object.values(input.turni_manual_locked||{}).flat().filter(r=>(r.reparti_assegnati||[]).some(x=>x.forzata));a.equal(lk.length,1);
 log(10,`file per Colab: 2 attività con fasce ${input.attivita_v100.map(x=>x.slot_min.length+' quarti').join(' e ')}, 1 copertura forzata (riga bloccata del direttore), pseudonimi`);
 // 11) motore reale
 if(process.env.GOPV_CS_DEBUG)process.exit(0);
 const outF=path.join(root,'out.json');// motore in un processo asincrono: con execFileSync il test resta fermo per minuti e Chromium (collegato al test) non riceve
 // risposte, il salvataggio in corso scade lato pagina e il successivo va in conflitto di revisione (artefatto del test).
 const r=JSON.parse((await new Promise((ok,ko)=>execFile(PY,['-c',ENGINE,e1.path,outF,String(Math.round(120*SCALE))],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26},(e,so)=>e?ko(e):ok(so)))).toString().trim().split('\n').pop());
 a.equal(r.build,input.versioni_v96.motore_atteso,'motore e programma allineati');a.ok(['COMPLETO','PARZIALE'].includes(r.codice),'esito importabile: '+r.codice);
  if(process.env.GOPV_CS_DEBUG)process.exit(0);
 log(11,`motore reale: ${r.codice} in ${r.tempo} s`);
 // 12) importazione: la copertura del direttore resta (Colab non la sovrascrive)
 const out=JSON.parse(fs.readFileSync(outF,'utf8'));const zz=new Zip();zz.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-04T10:00:00',scelta:'A',soluzioni:{A:out}}));
 const buf=await zz.generateAsync({type:'nodebuffer'});
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:buf,mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato',30000).catch(async e=>{
  const txt=await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.modal,.v711-modal,[role=dialog],#gopv82-import-mode,.gopv82-dialog')].filter(x=>x.offsetParent!==null||x.open).map(x=>x.innerText.replace(/\s+/g,' ')).join(' | ').slice(0,1500)||document.body.innerText.replace(/\s+/g,' ').slice(0,800));await p.screenshot({path:path.join(os.tmpdir(),'cs_percorso_12.png')}).catch(()=>{});
  throw Error(e.message+' · a schermo: '+txt+' · messaggi: '+dialogs.slice(-4).join(' | ')+' · stato calcolo: '+JSON.stringify(stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status||null));});
 const dirRow=await p.evaluate(dir=>D.entries.MAR.find(x=>x.dipendente===dir),DIR);
 const tm=s=>s?+s.slice(0,2)*60+ +s.slice(3,5):null;const segs=x=>[1,2,3,4].map(i=>[tm(x?.['e'+i]),tm(x?.['u'+i])]).filter(([u,v])=>u!=null&&v!=null);
 a.ok(segs(dirRow).some(([u,v])=>u<=900&&v>=1020),'turno del direttore copre 15–17: '+JSON.stringify(dirRow));
 a.ok((dirRow.reparti_assegnati||[]).some(x=>x.forzata&&x.gruppo==='CASSE'&&x.da==='15:00'&&x.a==='17:00'),'copertura forzata 15–17 conservata sulla riga bloccata (98.5.0: persa): '+JSON.stringify(dirRow));
 log(12,`importazione: turno del direttore martedì ${segs(dirRow).map(([u,v])=>String(u/60)+'–'+String(v/60)).join(' / ')} conservato, copertura in cassa 15–17 ancora sulla riga (Colab non la sovrascrive)`);
 // 13) coperture: il direttore conta in cassa solo 15–17 (nessun doppio conteggio nel presidio), attività coperte
 const c13=await p.evaluate(dir=>{const c=GOPVWeekAudit.forState(D).coverage('MAR');const at=t=>c.slots.find(s=>s.t===t);const A=GOPVWeekAudit.forState(D).auditSchedule();
  return {msgs:A.errors.map(e=>e.message).slice(0,6),c15:at(900)?.groups?.CASSE,c14:at(840)?.groups?.CASSE,errs:[...new Set(A.errors.map(e=>e.code))],att:A.errors.filter(e=>e.code==='ATTIVITA_PERSONE_MANCANTI').length,ok:A.ok,sig:JSON.stringify([A.errors.map(e=>e.key),A.warnings.map(e=>e.key)])};},DIR);
 a.ok(c13.c15&&c13.c15.have>=1,'cassa coperta alle 15: '+JSON.stringify(c13.c15));
 log(13,`coperture: cassa martedì 15:00 ${c13.c15.have}/${c13.c15.required}; controllo finale ${c13.ok?'senza errori':'errori '+c13.errs.join(', ')}; attività scoperte ${c13.att}${c13.ok?'':' · '+c13.msgs.join(' ')}`);
 // 14) modifica manuale: tolgo l'orario di Y martedì → controllo aggiornato subito (nessun dato vecchio), poi ripristino
 const snap14=await p.evaluate(()=>JSON.stringify(D.entries));
 await nav('planning');await p.locator('#panels>.panel.on>.ui90').waitFor();
 // La persona modificata deve AVERE un turno martedì: il motore (soprattutto con 2 CPU) non mette sempre Y di martedì; senza turno
 // la modifica non cambiava nulla e Ctrl+Z annullava l'importazione precedente (FAIL intermittente su CircleCI, 18/12).
 const Y14=await p.evaluate(([y,dir])=>{const has=n=>(D.entries.MAR||[]).some(r=>r.dipendente===n&&[1,2,3,4].some(i=>r['e'+i]&&r['u'+i]));return has(y)?y:(D.entries.MAR||[]).find(r=>r.dipendente&&r.dipendente!==dir&&[1,2,3,4].some(i=>r['e'+i]&&r['u'+i]))?.dipendente||null;},[Y,DIR]);
 a.ok(Y14,'martedì c\'è almeno una persona in turno da modificare');
 const sig14=await p.evaluate(y=>{GOPVUI.commit(D=>{const r=D.entries.MAR.find(x=>x.dipendente===y);if(r)for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}});const A=GOPVWeekAudit.forState(D).auditSchedule();return JSON.stringify([A.errors.map(e=>e.key),A.warnings.map(e=>e.key)]);},Y14);
 a.notEqual(await p.evaluate(()=>JSON.stringify(D.entries)),snap14,'la modifica a mano ha cambiato la griglia');
 await p.keyboard.press('Escape');await p.locator('body').click({position:{x:3,y:3}}).catch(()=>{});await p.keyboard.press('Control+z');await p.waitForFunction(s=>JSON.stringify(D.entries)===s,snap14);
 const sig14b=await p.evaluate(()=>{const A=GOPVWeekAudit.forState(D).auditSchedule();return JSON.stringify([A.errors.map(e=>e.key),A.warnings.map(e=>e.key)]);});a.equal(sig14b,c13.sig,'ripristino: stessi errori e avvisi');
 log(14,`modifica manuale (turno di ${Y14} tolto) ricalcolata ${sig14===c13.sig?'(stesso esito)':'(esito cambiato)'}; Ctrl+Z ripristina turni e controlli identici`);
 // 15) validazione e pubblicazione (stesso controllo del server)
 const save=reason=>p.waitForResponse(x=>x.url().endsWith('/api/state/save')&&x.request().postDataJSON()?.reason===reason,{timeout:20000}).catch(()=>null);
 await p.evaluate(()=>v68ShowFinal('controls'));const v=save('validata');await p.getByRole('button',{name:'Valida',exact:true}).click();const vr=await v;const st1=await p.evaluate(()=>D.week_status);
 if(!c13.ok){a.notEqual(st1,'validata');log(15,'validazione respinta (errori '+c13.errs.join(', ')+'), coerente con il controllo finale');}
 else{a.ok(vr&&vr.ok());a.equal(st1,'validata');const pb=save('pubblicata');await p.getByRole('button',{name:'Pubblica',exact:true}).click();const pr=await pb;a.ok(pr&&pr.ok());
  await until(()=>stored().week_status==='pubblicata','pubblicata in SQLite');log(15,'validata e pubblicata: il server accetta (stesso controllo)');}
 // 16) chiusura e riapertura
 const before=stored();const ms16=await reopen('2026-12-04');
 const after=await p.evaluate(()=>({st:D.week_status,e:JSON.stringify(D.entries),att:JSON.stringify(D.attivita_v100),cov:JSON.stringify(D.coperture_forzate_v92)}));
 a.equal(after.st,before.week_status);a.equal(after.e,JSON.stringify(before.entries));a.equal(after.att,JSON.stringify(before.attivita_v100));a.equal(after.cov,JSON.stringify(before.coperture_forzate_v92));
 log(16,`chiusura e riapertura (${ms16} ms): stato «${after.st}», turni, attività e copertura del direttore identici`);
 // 17) cambio settimana e ritorno: nessun dato della settimana trascinato nell'altra, ritorno identico
 const t17=Date.now();await p.evaluate(async()=>{const w=document.getElementById('wkstart');w.value='2026-12-14';w.dispatchEvent(new Event('change',{bubbles:true}));});
 await p.waitForFunction(()=>D.week_start==='2026-12-14');const w2=await p.evaluate(()=>({cov:(D.coperture_forzate_v92?.[D.week_start]||[]).length,sim:GOPVFerie.weekCheck(D,D.week_start).esito}));
 a.equal(w2.cov,0,'nessuna copertura nella settimana dopo');
 await p.evaluate(async()=>{const w=document.getElementById('wkstart');w.value='2026-12-07';w.dispatchEvent(new Event('change',{bubbles:true}));});await p.waitForFunction(()=>D.week_start==='2026-12-07');
 const back=await p.evaluate(()=>({e:JSON.stringify(D.entries),cov:(D.coperture_forzate_v92?.[D.week_start]||[]).length}));a.equal(back.e,after.e,'ritorno: turni identici');a.equal(back.cov,1);
 log(17,`cambio settimana (14/12: nessuna copertura, ferie ${w2.sim}) e ritorno al 07/12 in ${Date.now()-t17} ms: turni e copertura identici`);
 // 18) SQLite
 await delay(800);const db=stored();a.equal(db.attivita_v100.catalogo.length,2);a.equal((db.coperture_forzate_v92?.[W]||[]).length,1);
 a.ok(!JSON.stringify(db.ferie_annuali?.['2026']?.[X]||{}).includes(MAR),'ferie simulate non scritte');a.ok(!JSON.stringify(db.ferie_annuali?.['2026']?.[DIR]||{}).includes(MAR),'permesso del direttore tolto');
 a.equal(JSON.stringify(Object.fromEntries(Object.entries(db.week_archive||{}).filter(([k])=>k!==W&&k!=='2026-12-14'))),other0,'altre settimane invariate');
 a.ok(Object.keys(db.ui_v66?.solver_runs96||{}).includes(input.solver_input_id),'calcolo registrato');
 log(18,`SQLite: 2 attività, 1 copertura del direttore, nessuna ferie simulata scritta, permesso tolto, altre settimane invariate, calcolo registrato, stato «${db.week_status}»`);
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript'+(dialogs.length?' · messaggi a schermo: '+dialogs.slice(0,3).join(' | '):''));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await b?.close();}catch{}try{srv?.kill();}catch{}});
