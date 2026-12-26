'use strict';
// Audit coerenza 14/12, punto 9: percorso di uno Store Manager nel programma reale (server + SQLite + Chromium) con il
// MOTORE REALE (Python, OR-Tools). Dati SINTETICI (ui90_seed, 12 persone fittizie). 23 passi:
//  1 apertura · 2 negozio · 3 personale da Excel unico · 4 attività · 5 matrice · 6 permesso parziale · 7 simulazione ferie ·
//  8 conseguenze · 9 modifica attività · 10 prepara settimana · 11 generazione (motore) · 12 importazione · 13 coperture ·
//  14 malattia · 15 sostituzione · 16 ottimizzazione parziale · 17 annulla · 18 ripristino · 19 validazione ·
//  20 pubblicazione · 21 consuntivo · 22 chiusura e riapertura · 23 database.
// Per ogni passo: aggiornamento senza ricaricare la pagina, nessun indicatore vecchio, nessun errore JavaScript, valori in SQLite.
// Richiede GOPV_TEST_PYTHON con ortools e openpyxl; altrimenti SKIP.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync,spawnSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const Zip=require('../app/jszip.min');
const PY=process.env.GOPV_TEST_PYTHON||'python3';
if(spawnSync(PY,['-c','import ortools,openpyxl']).status!==0){console.log('SKIP percorso Store Manager: serve Python con ortools e openpyxl (GOPV_TEST_PYTHON)');process.exit(0);}
const SCALE=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cr-sm-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b,srv;
process.on('exit',()=>{try{srv?.kill();}catch{}});
const dataDir=path.join(root,'GestioneOrariPV'),W='2026-12-07';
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
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'manc':es.get('attivita_mancanti'),'tempo':es.get('tempo_totale_s')}))`;
let cur=0;const X='NERI PAOLO',Y='GIALLI MARTA',Z='BLU ENRICO',T0=Date.now(),log=(n,m)=>(cur=n,console.log(`PASS ${String(n).padStart(2)} ${m} (${((Date.now()-T0)/1000).toFixed(1)} s)`));
(async()=>{
 srv=start();let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();let p;const errors=[],dialogs=[];
 const wire=pg=>{pg.on('pageerror',e=>errors.push(`dopo il passo ${cur}: ${e.message}`));pg.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(pg,'si',dialogs);pg.setDefaultTimeout(30000);};
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&window.GOPVFerie&&window.GOPVDisp&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);};
 const nav=async k=>{await p.locator(`#gopv-nav [data-nav="${k}"]`).click();};
 const free=async()=>{await p.keyboard.press('Escape');await p.locator('body').click({position:{x:3,y:3}}).catch(()=>{});};
 // 1) apertura
 const t1=Date.now();p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});wire(p);await p.goto('http://127.0.0.1:'+info.port);
 await p.waitForFunction(()=>window.__GOPV_READY__===true);const open1=Date.now()-t1;await ready();
 log(1,`apertura: programma pronto in ${open1} ms, database nuovo in ${dataDir.replace(root,'…')}`);
 // 2) negozio (dati sintetici) e settimana vuota
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(async()=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,[]]));window._v61EnsureRules();
  for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;await gopvSaveNow('manual');});
 await until(()=>stored().nome_pv==='PV Demo'&&Object.keys(stored().turni_db).length===12,'negozio in SQLite');
 const otherWeeks0=JSON.stringify(stored().week_archive||{});
 log(2,'negozio «PV Demo», 12 persone sintetiche, 4 reparti, settimana 07/12/2026 vuota; salvato in SQLite');
 // 3) personale dall'Excel unico: chiavi a 6 persone
 await nav('master');const panel=p.locator('#p-master98 [data-m98="pannello"]');await panel.waitFor();
 await panel.locator('[data-m98y]').selectOption('2026');await p.locator('#p-master98 [data-m98dl]',{hasText:'2026'}).waitFor();
 const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#p-master98 [data-m98dl]').click()]);const f0=path.join(root,'x.xlsx'),f1=path.join(root,'x1.xlsx');fs.copyFileSync(await dl.path(),f0);
 execFileSync(PY,['-c',`
import sys,openpyxl
wb=openpyxl.load_workbook(sys.argv[1])
d=wb['Dipendenti'];h=[c.value for c in d[1]];ia,ic=h.index('Chiavi apertura')+1,h.index('Chiavi chiusura')+1
for r in range(2,8):
  d.cell(r,ia,'Sì');d.cell(r,ic,'Sì')
for row in wb['Regole'].iter_rows(min_row=2):
  if row[4].value=='presidio_min_default': row[2].value=1
wb.save(sys.argv[2])`,f0,f1]);
 await p.evaluate(b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],'negozio.xlsx'));
  const z=document.querySelector('#p-master98 [data-m98drop]');z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},fs.readFileSync(f1).toString('base64'));
 const dlg=p.locator('#m98-dialog');await dlg.locator('[data-a98="ok"]').waitFor();
 for(const sel of ['[data-m98="createMissing"]','[data-m98="confirmChanges"]'])if(await dlg.locator(sel).count()&&!(await dlg.locator(sel).isChecked().catch(()=>true)))await dlg.locator(sel).click();
 a.equal(await dlg.locator('[data-a98="ok"]').isDisabled(),false,'import Excel non bloccato');await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached'});
 await until(()=>Object.values(stored().turni_db).filter(x=>x.chiavi_apertura&&x.chiavi_chiusura).length===6&&stored().scheduler_cfg.presidio_min_default===1,'chiavi e presidio minimo in SQLite');
 a.equal(Object.keys(stored().turni_db).length,12,'nessuna persona aggiunta o persa');
 log(3,'Excel unico importato: 6 persone con le chiavi, presidio minimo 1, 12 persone (nessuna duplicata), in SQLite');
 // 4) attività: Scarico merce martedì 10–12, 1 persona, obbligatoria, abilitati solo X e Y
 await nav('att');await p.waitForSelector('#p-att100.on .att-wrap');
 await p.selectOption('#p-att100 [data-u-tpl]','Scarico merce');await p.waitForSelector('#p-att100 .att-row.on');
 const setF=async(k,v)=>{await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));const l=p.locator(`#p-att100 [data-f="${k}"]`);await l.fill(String(v));await l.dispatchEvent('change');await delay(120);};
 await setF('ora_da','10:00');await setF('ora_a','12:00');await setF('persone_max','1');await setF('persone_desiderate','1');await setF('persone_min','1');
 for(const g of ['LUN','MER','GIO','VEN','SAB','DOM'])if(await p.locator(`#p-att100 [data-day="${g}"]`).isChecked())await p.locator(`#p-att100 [data-day="${g}"]`).uncheck();
 if(!await p.locator('#p-att100 [data-day="MAR"]').isChecked())await p.locator('#p-att100 [data-day="MAR"]').check();await delay(150);
 for(const n of [X,Y]){await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption(`#p-att100 [data-role="${n}"]`,'abilitate');await delay(150);}
 a.match(await p.locator('#p-att100').innerText(),/10:00–12:00 · mar/);
 const sc=await p.evaluate(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce'));a.deepEqual(sc.persone.abilitate.sort(),[Y,X].sort());a.equal(sc.obbligatoria,true);
 await until(()=>stored().attivita_v100?.catalogo?.find(x=>x.nome==='Scarico merce')?.persone?.abilitate?.length===2,'attività in SQLite');
 log(4,`attività «Scarico merce» martedì 10:00–12:00, 1 persona, obbligatoria, abilitati ${X} e ${Y}; in SQLite`);
 // 5) matrice: Riassortimento, martedì 15:00–16:00 1 persona
 await p.selectOption('#p-att100 [data-u-tpl]','Riassortimento');await p.waitForFunction(()=>D.attivita_v100.catalogo.length===2);
 await p.selectOption('#p-att100 [data-f="modalita"]','matrice');await p.waitForSelector('#p-att100 table.mx');
 const cell=(g,t)=>p.locator(`#p-att100 .mx-c[data-g="${g}"][data-s="${(+t.slice(0,2))*60+(+t.slice(3))}"]`);
 await cell('MAR','15:00').scrollIntoViewIfNeeded();const s0=await cell('MAR','15:00').boundingBox();await p.mouse.move(s0.x+s0.width/2,s0.y+s0.height/2);await p.mouse.down();
 await cell('MAR','15:45').scrollIntoViewIfNeeded();const s1=await cell('MAR','15:45').boundingBox();await p.mouse.move(s1.x+s1.width/2,s1.y+s1.height/2,{steps:5});await p.mouse.up();
 await p.keyboard.type('1');await p.keyboard.press('Enter');
 await p.waitForFunction(()=>(D.attivita_v100.catalogo.find(x=>x.nome==='Riassortimento').matrice.giorni.MAR||[]).length===1);
 const rb=await p.evaluate(()=>D.attivita_v100.catalogo.find(x=>x.nome==='Riassortimento').matrice.giorni.MAR[0]);a.deepEqual([rb.da,rb.a,rb.min],['15:00','16:00',1]);
 await until(()=>stored().attivita_v100.catalogo.find(x=>x.nome==='Riassortimento')?.matrice?.giorni?.MAR?.length===1,'matrice in SQLite');
 // D-386 (decisione Marco 19/12): un'attività la fa solo chi è indicato; senza persone resterebbe «da completare» e non andrebbe a Colab
 await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));for(const n of [X,Y])await p.selectOption(`#p-att100 [data-role="${n}"]`,'abilitate');
 await until(()=>stored().attivita_v100.catalogo.find(x=>x.nome==='Riassortimento')?.persone?.abilitate?.length===2,'Riassortimento: persone indicate in SQLite');
 log(5,'matrice «Riassortimento»: trascinamento martedì 15:00–15:45 + «1» = fascia 15:00–16:00 da 1 persona; in SQLite');
 // 6) permesso parziale dalla schermata Ferie e assenze: X martedì 11:00–12:00, approvato
 const oreOf=()=>p.evaluate(w=>GOPVFerie.weekCheck(D,w).ore_disponibili,W);const ore0=await oreOf();
 await nav('ferie');await p.waitForSelector('.u-sus');await p.click('[data-u="new"]');await p.waitForSelector('[data-ff="tipo"]');
 await p.selectOption('[data-ff="tipo"]','permesso_ore');await p.waitForSelector('[data-ff="dalle"]');
 await p.selectOption('[data-ff="dipendente"]',X);await p.fill('[data-ff="data_dal"]','2026-12-08');await p.fill('[data-ff="data_al"]','2026-12-08');
 await p.fill('[data-ff="dalle"]','11:00');await p.fill('[data-ff="alle"]','12:00');await p.selectOption('[data-ff="stato"]','approvato');await p.click('[data-u="save"]');
 await p.waitForFunction(n=>!!GOPVDisp.eventOn(D,n,'2026-12-08'),X);
 const ev=await p.evaluate(n=>{const e=GOPVDisp.eventOn(D,n,'2026-12-08');return {c:GOPVDisp.classify(e),m:GOPVDisp.permitMinutes(e)};},X);
 a.equal(ev.c.parziale,true);a.equal(ev.m,60,'permesso di 60 minuti');
 const ore1=await oreOf();a.equal(Math.round((ore0-ore1)*100)/100,1,`ore disponibili ${ore0} → ${ore1}: il permesso di 1 h toglie 1 h, non la giornata`);
 await until(()=>JSON.stringify(stored().ferie_annuali||{}).includes('11:00')||JSON.stringify(stored().richieste_ferie||{}).includes('11:00'),'permesso in SQLite');
 log(6,`permesso a ore ${X} martedì 11:00–12:00 approvato: ore disponibili della settimana ${ore0} → ${ore1} (−1 h, non −8); in SQLite`);
 // 7) simulazione ferie di Y martedì: lo scarico resta scoperto dalle 11 (X in permesso) → non sostenibile
 const fer0=await p.evaluate(()=>JSON.stringify([D.ferie_annuali,D.richieste_ferie]));
 const simY=async()=>{await p.click('[data-u="new"]');await p.waitForSelector('[data-ff="tipo"]');await p.selectOption('[data-ff="tipo"]','ferie');
  await p.selectOption('[data-ff="dipendente"]',Y);await p.fill('[data-ff="data_dal"]','2026-12-08');await p.fill('[data-ff="data_al"]','2026-12-08');
  await p.click('[data-u="simula"]');await p.waitForSelector('.u-sim');return (await p.locator('.u-sim').innerText()).replace(/\s+/g,' ');};
 const sim1=await simY();a.equal(await p.evaluate(()=>JSON.stringify([D.ferie_annuali,D.richieste_ferie])),fer0,'simulazione: nessun dato scritto');
 log(7,'«Simula prima di salvare» ferie di '+Y+' martedì: nessun dato scritto');
 // 8) conseguenze: rosso, attività scoperta alle 11:00 (non solo all'inizio: alle 10 X c'è)
 a.match(sim1,/non sostenibile/,sim1);a.match(sim1,/Scarico merce/,sim1);a.match(sim1,/11:00/,sim1);
 log(8,'conseguenze: «non sostenibile», Scarico merce scoperto dalle 11:00 (permesso di '+X+' a metà attività): '+sim1.slice(0,160));
 // 9) modifica attività: abilito anche Z → la stessa simulazione torna sostenibile per lo scarico, senza ricaricare
 await nav('att');await p.waitForSelector('#p-att100.on .att-wrap');await p.locator('#p-att100 .att-row',{hasText:'Scarico merce'}).click();await p.waitForSelector(`#p-att100 [data-role="${Z}"]`,{state:'attached'});
 await p.evaluate(()=>document.querySelectorAll('#p-att100 details.att-more:not([open])').forEach(d=>{d.open=true;}));await p.selectOption(`#p-att100 [data-role="${Z}"]`,'abilitate');await p.waitForFunction(z=>D.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.abilitate.includes(z),Z);
 await nav('ferie');await p.waitForSelector('.u-sus');const sim2=await simY();
 a.doesNotMatch(sim2,/Scarico merce/,'nessun problema vecchio sullo scarico: '+sim2);
 await until(()=>stored().attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.abilitate.includes(Z),'modifica attività in SQLite');
 log(9,`modifica attività: abilitato anche ${Z}; la nuova simulazione non segnala più lo scarico (nessun risultato vecchio): ${sim2.slice(0,110)}`);
 // 10) prepara la settimana
 // dalla Home se c'è qualcosa da decidere (riquadro), altrimenti dal pulsante del passo «Prepara il file» (v66RunPrecheck)
 await nav('home');await delay(800);if(await p.locator('#p94-home [data-p94-open]').count())await p.locator('#p94-home [data-p94-open]').click();else await p.evaluate(()=>v66RunPrecheck());
 const pan=p.locator('#p-prepara94.on');await pan.waitFor();
 const stato=await pan.locator('.p94-state').getAttribute('data-stato');a.notEqual(stato,'Mancanza certa',await pan.innerText());
 log(10,'Prepara la settimana: «'+stato+'»');
 // 11) generazione: file per Colab + motore reale
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path,'file per Colab');const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));
 a.ok(input.dipendenti.every(x=>/^P\d{5}$/.test(x.nome)),'pseudonimi');a.equal(input.attivita_v100?.length,2,'due attività nel file');
 const pX=input.dipendenti.find(d=>JSON.stringify(d).includes('11:00'));
 const outF=path.join(root,'out.json');const r=JSON.parse(execFileSync(PY,['-c',ENGINE,e1.path,outF,String(Math.round(120*SCALE))],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26}).toString().trim().split('\n').pop());
 a.equal(r.build,input.versioni_v96.motore_atteso,'motore e programma allineati');a.ok(['COMPLETO','PARZIALE'].includes(r.codice),'esito importabile: '+r.codice);
 log(11,`file per Colab (pseudonimi, 2 attività${pX?', permesso 11–12 nel file':''}) → motore reale ${r.codice} in ${r.tempo} s`);
 // 12) importazione
 const out=JSON.parse(fs.readFileSync(outF,'utf8'));const zz=new Zip();zz.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-04T10:00:00',scelta:'A',soluzioni:{A:out}}));
 const buf=await zz.generateAsync({type:'nodebuffer'});
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:buf,mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato');
 const imp=await p.evaluate(n=>({righe:Object.values(D.entries).flat().filter(x=>x.e1).length,nomi:[...new Set(Object.values(D.entries).flat().map(x=>x.dipendente))],
  x:D.entries.MAR.find(r=>r.dipendente===n)}),X);
 a.ok(imp.righe>0);a.ok(imp.nomi.every(n=>!/^P\d{5}$/.test(n)),'nomi reali');
 const tm=s=>s?+s.slice(0,2)*60+ +s.slice(3,5):null,segs=r=>[1,2,3,4].map(i=>[tm(r?.['e'+i]),tm(r?.['u'+i])]).filter(([x,y])=>x!=null&&y!=null);
 a.ok(!segs(imp.x).some(([x,y])=>x<720&&y>660),`${X} non lavora durante il permesso 11–12: ${JSON.stringify(imp.x)}`);
 log(12,`importazione: ${imp.righe} turni con nomi reali; ${X} non in turno 11–12 (permesso rispettato dal motore)`);
 // 13) coperture: controllo finale, bilancio e mappa coperture concordano sulle attività
 await nav('planning');await p.locator('#panels>.panel.on>.ui90').waitFor();
 const BAL="const R=GOPVRisorse,bal=R.balance(D,{due:A.due,occ:R.occurrences(D,D.week_start,R.openFromCfg(D))});";
 const cov=await p.evaluate(BAL=>{const A=GOPVWeekAudit.forState(D).auditSchedule();const bal=(0,eval)('(A,D)=>{'+BAL+'return bal;}')(A,D);
  const err=A.errors.filter(e=>/^ATTIVITA_PERSONE_MANCANTI/.test(e.code)).map(e=>e.message);
  const manc=(bal.per_attivita||[]).filter(x=>x.obbligatoria).reduce((s,x)=>s+(x.mancanti||0),0);return {ok:A.ok,codes:[...new Set(A.errors.map(e=>e.code))],err,manc,mar:GOPVWeekAudit.forState(D).coverage('MAR').slots.length,
   sig:JSON.stringify([A.errors.map(e=>e.code+e.message),A.warnings.map(e=>e.code+e.message),bal])};},BAL);
 a.equal(cov.err.length>0,cov.manc>0,JSON.stringify(cov.err)+' · '+`bilancio (mancanti ${cov.manc}) e controllo finale (${cov.err.length} attività scoperte) concordano`);a.ok(cov.mar>0);
 log(13,`coperture: controllo finale ${cov.ok?'senza errori':'errori '+cov.codes.join(', ')}; bilancio attività mancanti ${cov.manc} = controllo finale (${cov.err.length})`);
 const snapImport=await p.evaluate(()=>JSON.stringify(D.entries));
 // 14) malattia dalla griglia
 // giorno e persona in turno (preferibilmente martedì e senza chiavi); con un orario PARZIALE del motore può mancare il martedì
 const [G,who]=await p.evaluate(()=>{const days=['MAR','LUN','MER','GIO','VEN','SAB','DOM'],on=r=>r.dipendente&&GOPVHours.rowMinutes(r)>0;
  for(const pass of [0,1])for(const g of days){const r=(D.entries[g]||[]).find(r=>on(r)&&(pass||!D.turni_db[r.dipendente]?.chiavi_apertura));if(r)return [g,r.dipendente];}return [null,null];});
 a.ok(G,'almeno un turno importato');await p.evaluate(g=>{window.__G=g;},G);
 await p.locator(`#u-week td[data-cell="${who}|${G}"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');a.equal(await p.evaluate(w=>D.entries[__G].find(x=>x.dipendente===w).causale,who),'MALATTIA');
 await until(()=>stored().entries[G].find(x=>x.dipendente===who)?.causale==='MALATTIA','malattia in SQLite');
 log(14,`malattia di ${who} (${G}) dalla griglia («mal» + Invio): scheda Sostituzione aperta, salvata in SQLite`);
 // 15) sostituzione
 const card2=p.locator('.u-sub');const nprop=await card2.locator('[data-u="sub-apply"]').count();let subName=null,m0=0,m1=0;
 if(nprop){subName=await card2.locator('tr[data-sub]').first().getAttribute('data-sub');m0=await p.evaluate(n=>{const r=D.entries[__G].find(x=>x.dipendente===n);return r?GOPVHours.rowMinutes(r):0;},subName);
  await card2.locator('[data-u="sub-apply"]').first().click();await p.waitForSelector('[data-sub-done],[data-sub-note]');
  if(await p.locator('[data-sub-done]').count()){m1=await p.evaluate(n=>GOPVHours.rowMinutes(D.entries[__G].find(x=>x.dipendente===n)),subName);a.ok(m1>m0);}
  else{a.match(await p.locator('[data-sub-note]').innerText(),/scegli di nuovo/);subName=null;}}
 log(15,nprop?(subName?`sostituzione applicata: ${subName} ${m0} → ${m1} minuti`:'proposta superata: motivo a schermo, nessuna scrittura'):'nessuna proposta possibile (scheda con il motivo)');
 // 16) ottimizzazione parziale (vista giorno › Migliora la copertura)
 if(await p.locator('[data-u="sub-close"]').count())await p.locator('[data-u="sub-close"]').click();
 await p.locator(`button.u-dayh[data-k="${G}"]`).click();await p.waitForSelector('.u-gantt');
 await p.click('[data-u="opt-open"]');await p.waitForSelector('[data-key="opt"]');const snapO=await p.evaluate(()=>JSON.stringify(D.entries[__G]));
 await p.fill('[data-opt="a"]','09:00');await p.fill('[data-opt="b"]','21:00');const t16=Date.now();await p.click('[data-u="opt-run"]');await p.waitForSelector('[data-opt-res]');const ms16=Date.now()-t16;
 const res16=(await p.locator('[data-opt-res]').innerText()).replace(/\s+/g,' ').slice(0,110);
 a.equal(await p.evaluate(()=>JSON.stringify(D.entries[__G])),snapO,'calcolo: nessuna scrittura');let optApplied=false;
 if(await p.locator('[data-u="opt-apply"]').count()){await p.click('[data-u="opt-apply"]');await p.waitForSelector('[data-opt-done],[data-opt-note]');optApplied=!!(await p.locator('[data-opt-done]').count());}
 log(16,`«Migliora la copertura» 9–21 (calcolo ${ms16} ms): ${res16}${optApplied?' · applicato':' · niente da applicare'}`);
 // 17) annulla: Ctrl+Z fino a togliere ottimizzazione e sostituzione (resta la malattia)
 const undo=async()=>{await free();await p.keyboard.press('Control+z');await delay(250);};
 if(optApplied){await undo();await p.waitForFunction(s=>JSON.stringify(D.entries[__G])===s,snapO);}
 if(subName){await undo();await p.waitForFunction(([n,m])=>GOPVHours.rowMinutes(D.entries[__G].find(x=>x.dipendente===n)||{})===m,[subName,m0]);}
 a.equal(await p.evaluate(w=>D.entries[__G].find(x=>x.dipendente===w).causale,who),'MALATTIA','resta la sola malattia');
 log(17,`annulla (Ctrl+Z): tolti ${[optApplied&&'ottimizzazione',subName&&'sostituzione'].filter(Boolean).join(' e ')||'nessun cambiamento'}, resta la malattia`);
 // 18) ripristino: Ctrl+Z sulla malattia → turni, controllo finale e bilancio identici a dopo l'importazione
 await undo();await p.waitForFunction(s=>JSON.stringify(D.entries)===s,snapImport);
 const sig2=await p.evaluate(BAL=>{const A=GOPVWeekAudit.forState(D).auditSchedule();const bal=(0,eval)('(A,D)=>{'+BAL+'return bal;}')(A,D);return JSON.stringify([A.errors.map(e=>e.code+e.message),A.warnings.map(e=>e.code+e.message),bal]);},BAL);
 a.equal(sig2,cov.sig,'indicatori ripristinati: controllo finale e bilancio identici');
 await until(()=>JSON.stringify(stored().entries)===snapImport,'ripristino in SQLite');
 log(18,'ripristino: turni, errori, avvisi e bilancio identici a dopo l’importazione; SQLite allineato');
 // 19) validazione e 20) pubblicazione (controllo del server)
 const save=reason=>p.waitForResponse(x=>x.url().endsWith('/api/state/save')&&x.request().postDataJSON()?.reason===reason,{timeout:20000}).catch(()=>null);
 await p.evaluate(()=>v68ShowFinal('controls'));const v=save('validata');await p.getByRole('button',{name:'Valida',exact:true}).click();const vr=await v;const st1=await p.evaluate(()=>D.week_status);
 if(!cov.ok){a.notEqual(st1,'validata','orario con errori: validazione respinta');log(19,'validazione respinta (errori '+cov.codes.join(', ')+'), coerente con il controllo finale');
  console.log('NOTE passi 20–23 ridotti: l’orario del motore ha errori bloccanti');}
 else{a.ok(vr&&vr.ok());a.equal(st1,'validata');await until(()=>stored().week_status==='validata','validata in SQLite');log(19,'validata: il server accetta (stesso controllo)');
  const pb=save('pubblicata');await p.getByRole('button',{name:'Pubblica',exact:true}).click();const pr=await pb;a.ok(pr&&pr.ok(),'pubblicazione: risposta '+(pr?pr.status()+' '+(await pr.text().catch(()=>'')).slice(0,300):'nessun salvataggio «pubblicata»')+' · stato '+(await p.evaluate(()=>D.week_status))+' · messaggi '+dialogs.slice(-3).join(' | ')+' · a schermo '+(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.u-alert,.toast,[role=alert]')].map(x=>x.innerText.slice(0,200)).join(' || '))));
  await until(()=>stored().week_status==='pubblicata'&&!!stored().versioni_settimana_v271?.[W]?.preventivo,'pubblicata in SQLite');
  log(20,'pubblicata: preventivo registrato in SQLite');
  // 21) consuntivo a settimana conclusa: il programma si chiude e si riapre il lunedì dopo (14/12)
  const restart=async today=>{await p.close();srv.kill();await new Promise(r=>srv.once('exit',r));try{fs.unlinkSync(path.join(dataDir,'server.json'));}catch{}const t=Date.now();
   srv=start(today);info=null;for(let i=0;i<150&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
   p=await b.newPage({viewport:{width:1366,height:900}});wire(p);await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);const ms=Date.now()-t;await ready();
   await p.evaluate(t=>{window.__GOPV_TODAY__=t;},today);return ms;};
  await restart('2026-12-14');a.equal(await p.evaluate(()=>D.week_status),'pubblicata');const c=await p.evaluate(()=>{const r=GOPVResoconto.confirmActual(D);return r.ok?{ok:true}:{ok:false,msg:r.msg};});a.ok(c.ok,c.msg);
  await p.evaluate(async()=>{await GOPVDesktop.saveState(JSON.stringify(D),'manual');});await until(()=>!!stored().versioni_settimana_v271?.[W]?.consuntivo,'consuntivo in SQLite');
  const wk=await p.evaluate(w=>GOPVResoconto.week(D,w),W);a.equal(wk.min_preventivo,wk.min_attuali,'consuntivo = preventivo (nessuna variazione)');
  log(21,`riaperto il 14/12 (settimana conclusa): consuntivo confermato, ${wk.min_attuali} min = preventivo; in SQLite`);}
 // 22) chiusura e riapertura
 const before=stored(),today22=before.week_status==='pubblicata'?'2026-12-14':'2026-12-04';await p.close();srv.kill();await new Promise(r=>srv.once('exit',r));try{fs.unlinkSync(path.join(dataDir,'server.json'));}catch{}const t22=Date.now();
 srv=start(today22);info=null;for(let i=0;i<150&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 p=await b.newPage({viewport:{width:1366,height:900}});wire(p);await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);const open2=Date.now()-t22;await ready();
 const after=await p.evaluate(()=>({st:D.week_status,e:JSON.stringify(D.entries),att:JSON.stringify(D.attivita_v100),fer:JSON.stringify([D.ferie_annuali,D.richieste_ferie]),v:JSON.stringify(D.versioni_settimana_v271||{})}));
 a.equal(after.v,JSON.stringify(before.versioni_settimana_v271||{}),'preventivo e consuntivo identici dopo la riapertura');
 a.equal(after.st,before.week_status);a.equal(after.e,JSON.stringify(before.entries));a.equal(after.att,JSON.stringify(before.attivita_v100));a.equal(after.fer,JSON.stringify([before.ferie_annuali,before.richieste_ferie]));
 log(22,`chiusura e riapertura (server nuovo, pagina nuova in ${open2} ms): stato «${after.st}», turni, attività, permessi, preventivo e consuntivo identici`);
 // 23) database
 const db=stored();const ev2=await p.evaluate(n=>GOPVDisp.permitMinutes(GOPVDisp.eventOn(D,n,'2026-12-08')),X);
 a.equal(ev2,60,'permesso 60 min dopo la riapertura');a.equal(db.attivita_v100.catalogo.length,2);
 a.equal(db.attivita_v100.catalogo.find(x=>x.nome==='Scarico merce').persone.abilitate.length,3);
 a.ok(!JSON.stringify([db.ferie_annuali,db.richieste_ferie]).includes(Y)||!JSON.stringify(db.ferie_annuali?.['2026']?.[Y]||{}).includes('2026-12-08'),'la simulazione non ha scritto ferie');
 const others=o=>JSON.stringify(Object.fromEntries(Object.entries(o||{}).filter(([k])=>k!==W)));a.equal(others(db.week_archive),others(JSON.parse(otherWeeks0)),'le altre settimane non cambiano');
 a.ok(!db.week_archive?.[W]||db.week_archive[W].status===db.week_status,'archivio della settimana coerente con il suo stato');
 a.ok(Object.keys(db.ui_v66?.solver_runs96||{}).includes(input.solver_input_id),'calcolo registrato');
 log(23,`database: permesso 60 min, 2 attività (scarico con 3 abilitati), nessuna ferie simulata scritta, altre settimane invariate, calcolo registrato, stato «${db.week_status}»${db.versioni_settimana_v271?.[W]?.consuntivo?', preventivo e consuntivo presenti':''}`);
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript'+(dialogs.length?' · messaggi a schermo: '+dialogs.slice(0,3).join(' | '):''));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await b?.close();}catch{}try{srv?.kill();}catch{}});
