'use strict';
// T-260 (secondo collaudo, punti 12, 13, 22): catena COMPLETA su più settimane nel programma reale
// (server + SQLite + Chromium + motore Python), solo dati sintetici (tests/fixtures/memoria260_seed.js).
// Per ogni settimana: file per Colab -> motore -> importazione -> validazione -> storico -> settimana successiva.
// Verifica: 1) la validazione scrive lo storico con i conteggi dell'orario importato (controllo indipendente);
// 2) la pubblicazione non duplica nulla (stato JS e tabella SQLite); 3) una modifica dopo la validazione e una nuova
// validazione aggiornano il dato della settimana (non lo sommano); 4) la settimana successiva riceve lo storico
// consolidato nel file per Colab e il motore lo legge (settimane, domeniche lavorate per persona = storico);
// 5) una settimana futura validata prima non entra nello storico usato per una settimana precedente e non altera le
// settimane già consolidate; 6) cambio anno: lo storico 2026 resta intero, il motore lo usa come anno precedente e
// per le domeniche consecutive; 7) riapertura del programma: storico identico da SQLite.
// Uso: node tests/test_memoria260_ui.js   (circa 3-4 minuti: 4 calcoli del motore da ~15 s)
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/memoria260_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mem260-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b,srv;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root};
const PY=process.env.GOPV_TEST_PYTHON||'python3',SCALE=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
const engine=`from pathlib import Path
import importlib.util,json,sys
p=next(Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('engine',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
d=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'));d['config']['tempo_max_a_s']=int(14*${SCALE});d['config']['n_workers']=2
d['config'].setdefault('solver_strategy',{})['random_seed']=7
r=m.run_scheduler(d);Path(sys.argv[2]).write_text(json.dumps(r,ensure_ascii=False),encoding='utf-8')`;
// lettura dello storico come la fa il motore (stessa funzione), sul file per Colab creato dal programma
const stats=`from pathlib import Path
import importlib.util,json,sys
p=next(Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('engine',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
d=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
st=m._v96_history_stats(d,d.get('week_start'),d['dipendenti'])
tg=m._v96_equity_targets(st,d['dipendenti'])
print(json.dumps({n:{'settimane_anno':s['settimane_anno'],'dom_anno':s['anno']['domeniche'],'dom_prev':s['prev']['domeniche'],'sab_anno':s['anno']['sabati'],
 'finestra':[w['settimana'] for w in s['finestra']],'dom_consecutive':tg[n]['consecutive']['domeniche']} for n,s in st.items()}))`;
const dbFile=()=>path.join(root,'GestioneOrariPV','data','gestione_orari.db');
function sql(q){const db=new DatabaseSync(dbFile(),{readOnly:true});try{return db.prepare(q).all();}finally{db.close();}}
function stored(){return JSON.parse(sql('SELECT payload FROM app_state WHERE id=1')[0].payload);}
async function saved(pred,what){for(let i=0;i<200;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Non salvato in SQLite: '+what);}
const ok=m=>console.log('PASS',m);
const WEEKS=['2026-12-14','2026-12-21','2026-12-28','2027-01-04'];
async function start(){srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});let info;
 for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));process.kill(info.pid,0);}catch{info=null;}}return info;}

(async()=>{let info=await start();
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900}});let p=await ctx.newPage();const errors=[];
 const wire=pg=>{pg.on('pageerror',e=>errors.push(e.message));pg.on('dialog',d=>d.accept());require('./_dialoghi').auto(pg,'si');pg.setDefaultTimeout(30000);};wire(p);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Equita&&window.v83ApprovalReady?.());await p.waitForTimeout(3000);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')("'+WEEKS[0]+'")');
 await saved(d=>d.turni_db?.['ALFA SINT']&&d.week_start===WEEKS[0],'scenario');
 const goWeek=async w=>{await p.evaluate(w=>{document.getElementById('wkstart').value=w;window.onWkChange();},w);await p.waitForFunction(w=>D.week_start===w,w);await p.waitForTimeout(400);};
 const plan=async(tag)=>{// file per Colab -> motore -> importazione
  const exp=await p.evaluate(async()=>await _schExportJSON());a.ok(exp?.path,'file per Colab creato');
  const inp=JSON.parse(fs.readFileSync(exp.path,'utf8'));const out=path.join(root,'out_'+tag+'.json');
  execFileSync(PY,['-c',engine,exp.path,out],{timeout:300000,env:process.env});
  const res=JSON.parse(fs.readFileSync(out,'utf8'));a.ok(String(res.solver_solution_mode||'').startsWith('A'),'motore '+tag+': '+res.solver_solution_mode+' '+JSON.stringify(res.esito_v93||{}));
  const choose=p.waitForEvent('filechooser');await p.evaluate(()=>v71ImportSolverNative());await (await choose).setFiles(out);
  const mode=p.locator('#gopv82-import-mode');try{await mode.waitFor({timeout:4000});await mode.getByRole('button',{name:'Sostituisci tutto'}).click();}catch{}
  await p.waitForFunction(()=>D.last_solver_import_v70?.status);
  const st=await p.evaluate(()=>({w:D.last_solver_import_v70.week_start,n:Object.values(D.entries).flat().filter(r=>r?.e1&&!r.causale).length}));
  a.ok(st.n>0,'importazione '+tag+': turni nella griglia');
  return {inp,res,exp};};
 // conteggio INDIPENDENTE dalla griglia (non usa le funzioni dello storico)
 const gridCounts=()=>p.evaluate(()=>{const out={};const t=s=>{const m=String(s||'').match(/^(\d{1,2}):(\d{2})/);return m?+m[1]*60+ +m[2]:null;};
  for(const [g,rows] of Object.entries(D.entries))for(const r of rows||[]){if(!r?.dipendente||String(r.causale||'').trim())continue;
   let min=0;for(const [x,y] of [['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']]){const s=t(r[x]),e=t(r[y]);if(s!=null&&e!=null&&e>s)min+=e-s;}
   if(!min)continue;const o=out[r.dipendente]||(out[r.dipendente]={giorni:0,ore:0,sabati:0,domeniche:0});o.giorni++;o.ore+=min/60;o.sabati+=g==='SAB'?1:0;o.domeniche+=g==='DOM'?1:0;}
  return out;});
 const hist=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.rotazioni_history||{})));
 // contenuto della settimana senza l'istante di calcolo (la validazione ricalcola due volte la stessa settimana: dati identici)
 const body=w=>{const {created_at,...x}=w||{};return x;};
 const validate=async(status='validata')=>{const r=await p.evaluate(async s=>{const before=D.week_status_by_week[D.week_start];let x=v63SetWeekStatus(s);if(x===false){await new Promise(r=>setTimeout(r,30));if(D.week_status_by_week[D.week_start]===s)x=true;}/* risposta alla finestra di conferma */return {r:x,st:D.week_status_by_week[D.week_start],before,err:x===false?v70AuditScheduleHard(false).errors.slice(0,4):null};},status);
  a.equal(r.st,status,'stato '+status+' non raggiunto: '+JSON.stringify(r));};
 const same=(h,g,what)=>{for(const [n,c] of Object.entries(g)){const x=h.dipendenti?.[n];a.ok(x,what+': '+n+' mancante');
   for(const k of ['giorni','sabati','domeniche'])a.equal(+x[k],c[k],`${what}: ${n} ${k} storico ${x[k]} ≠ griglia ${c[k]}`);a.ok(Math.abs(+x.ore-c.ore)<0.01,`${what}: ${n} ore ${x.ore} ≠ ${c.ore}`);}};

 // ---------------------------------------------------------------- settimana 1
 const w1=await plan('w1');
 a.equal(Object.keys(w1.inp.rotazioni_v62?.rotazioni_history||{}).length,0,'prima settimana: storico vuoto nel file');
 await validate();
 let H=await hist(),G1=await gridCounts();
 a.ok(H[WEEKS[0]],'storico della settimana 1 scritto alla validazione');same(H[WEEKS[0]],G1,'settimana 1');
 a.equal(Object.keys(H[WEEKS[0]].dipendenti).length,8,'una riga per ognuna delle 8 persone');
 ok(`settimana 1 (${WEEKS[0]}): file -> motore -> import -> validata; storico = conteggio indipendente della griglia (giorni, ore, sabati, domeniche, 8 persone)`);

 // pubblicazione: nessuna duplicazione
 await validate('pubblicata');const H1p=await hist();
 a.deepEqual(Object.keys(H1p),[WEEKS[0]]);same(H1p[WEEKS[0]],G1,'settimana 1 pubblicata');
 await saved(d=>d.week_status_by_week?.[WEEKS[0]]==='pubblicata','pubblicazione');
 await delay(600);
 const rows1=sql(`SELECT week_start,employee_id,rotation_type,COUNT(*) n FROM rotation_history WHERE week_start='${WEEKS[0]}' GROUP BY week_start,employee_id,rotation_type`);
 a.equal(rows1.filter(r=>r.rotation_type==='consolidato').length,8,'SQLite: 8 righe consolidate per la settimana 1');a.ok(rows1.every(r=>r.n===1),'SQLite: nessuna riga doppia');
 ok('pubblicazione: stessa settimana una sola volta nello storico (JS e SQLite: 8 righe, nessun doppione)');

 // modifica dopo la pubblicazione: una persona che lavora la domenica riposa e recupera le ore in un giorno libero
 // si sceglie la prima persona per cui lo spostamento non scopre la domenica (controllo finale del programma)
 const mv=await p.evaluate(()=>{const F=['LUN','MAR','MER','GIO','VEN'],snap=JSON.stringify(D.entries),st=D.week_status_by_week[D.week_start];
  for(const r of D.entries.DOM||[]){if(!r.e1||r.causale)continue;const n=r.dipendente;const free=F.find(g=>!(D.entries[g]||[]).some(x=>x.dipendente===n&&x.e1));
   if(!free)continue;const txt=[r.e1+'-'+r.u1,r.e2?r.e2+'-'+r.u2:''].filter(Boolean).join(' ');
   GOPVWeek.writeCell(D,n,free,GOPVWeek.parse(txt));GOPVWeek.writeCell(D,n,'DOM',GOPVWeek.parse('R'));const good=v70AuditScheduleHard(false).ok;
   D.entries=JSON.parse(snap);D.week_status_by_week[D.week_start]=st;D.week_status=st;if(good)return {n,free,txt};}return null;});
 a.ok(mv,'qualcuno lavora la domenica e ha un giorno libero');const who=mv.n;
 const domBefore=H1p[WEEKS[0]].dipendenti[who].domeniche;
 await p.evaluate(m=>{GOPVWeek.writeCell(D,m.n,m.free,GOPVWeek.parse(m.txt));GOPVWeek.writeCell(D,m.n,'DOM',GOPVWeek.parse('R'));setMod();},mv);
 a.equal(await p.evaluate(()=>D.week_status_by_week[D.week_start]),'modificata','dopo la modifica la settimana è «modificata»');
 a.equal((await hist())[WEEKS[0]].dipendenti[who].domeniche,domBefore,'finché non si rivalida lo storico resta quello consolidato');
 await validate();
 const H1m=await hist(),G1m=await gridCounts();same(H1m[WEEKS[0]],G1m,'settimana 1 rivalidata');
 a.equal(H1m[WEEKS[0]].dipendenti[who].domeniche,domBefore-1,'domenica tolta: lo storico si aggiorna (non si somma)');
 a.deepEqual(Object.keys(H1m),[WEEKS[0]]);
 ok(`modifica dopo la pubblicazione: ${who} riposa la domenica e lavora ${mv.free} ${mv.txt} -> «modificata»; storico invariato finché non si rivalida; rivalidata: domeniche ${domBefore} -> ${domBefore-1}, nessun doppione`);

 // ---------------------------------------------------------------- settimana 2: riceve lo storico consolidato
 await goWeek(WEEKS[1]);
 const w2=await plan('w2');const h2=w2.inp.rotazioni_v62?.rotazioni_history||{};
 a.deepEqual(Object.keys(h2),[WEEKS[0]],'settimana 2: il file per Colab contiene la settimana 1');
 const map2=await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map.names);const nm=id=>map2[id]||id;
 const pid=Object.keys(map2).find(k=>map2[k]===who);a.ok(!JSON.stringify(h2).includes(who),'storico nel file pseudonimizzato (nessun nome reale)');
 a.equal(h2[WEEKS[0]].dipendenti[pid].domeniche,domBefore-1,'settimana 2: il file contiene il dato aggiornato dopo la modifica');
 const s2=JSON.parse(execFileSync(PY,['-c',stats,w2.exp.path],{env:process.env}).toString());
 for(const [id,s] of Object.entries(s2)){a.equal(s.settimane_anno,1,nm(id)+': 1 settimana nello storico dell\'anno');a.equal(s.dom_anno,H1m[WEEKS[0]].dipendenti[nm(id)].domeniche,nm(id)+': domeniche lette dal motore = storico');}
 const sa=w2.inp.dipendenti.map(e=>e.storico_anno?.settimane_analizzate);
 a.ok(sa.every(x=>x===1),'storico_anno nel file: 1 settimana analizzata per ognuno ('+JSON.stringify(sa)+')');
 const eqOut=(w2.res.regole_applicate_v91||w2.res.v91_rules_used||{}).equita_v96||(w2.res.diagnostics||{}).equita_v96||null;
 const rep=JSON.stringify(w2.res).match(/"settimane_storico_anno":\s*(\d+)/);a.ok(rep&&+rep[1]===1,'il motore riporta 1 settimana di storico usata');void eqOut;
 ok('settimana 2: il file per Colab contiene la settimana 1 consolidata (con la modifica); il motore legge 1 settimana e le stesse domeniche per ogni persona (pseudonimi compresi)');
 await validate();const G2=await gridCounts();
 const H2=await hist();same(H2[WEEKS[1]],G2,'settimana 2');a.deepEqual(body(H2[WEEKS[0]]),body(H1m[WEEKS[0]]),'la settimana 2 non altera la settimana 1');
 ok('settimana 2 validata: storico corretto, settimana 1 invariata');

 // ---------------------------------------------------------------- settimana futura validata prima (2027-01-04)
 await goWeek(WEEKS[3]);const w4=await plan('w4');await validate();const G4=await gridCounts();
 const H4=await hist();same(H4[WEEKS[3]],G4,'settimana futura');a.deepEqual(body(H4[WEEKS[0]]),body(H1m[WEEKS[0]]));a.deepEqual(body(H4[WEEKS[1]]),body(H2[WEEKS[1]]));
 ok('settimana futura (2027-01-04) validata prima della 2026-12-28: settimane precedenti invariate');

 // ---------------------------------------------------------------- settimana 3 (2026-12-28): la settimana futura non entra
 await goWeek(WEEKS[2]);const w3=await plan('w3');
 const s3=JSON.parse(execFileSync(PY,['-c',stats,w3.exp.path],{env:process.env}).toString());
 const map3=await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map.names);
 a.ok(w3.inp.dipendenti.every(e=>e.storico_anno?.settimane_analizzate===2),'storico_anno: 2 settimane analizzate (futura esclusa) '+JSON.stringify(w3.inp.dipendenti.map(e=>e.storico_anno?.settimane_analizzate)));
 for(const [id,s] of Object.entries(s3)){a.equal(s.settimane_anno,2,map3[id]+': 2 settimane (la futura 2027-01-04 esclusa)');a.ok(!s.finestra.includes(WEEKS[3]),'finestra senza settimane future');
  const n=map3[id];a.equal(s.dom_anno,H2[WEEKS[0]].dipendenti[n].domeniche+H2[WEEKS[1]].dipendenti[n].domeniche,n+': domeniche = somma delle 2 settimane');}
 ok('settimana 2026-12-28: il motore usa 2 settimane, la settimana futura già validata non entra (né nell\'anno né nella finestra)');
 await validate();const G3=await gridCounts();const H3=await hist();same(H3[WEEKS[2]],G3,'settimana 3');

 // ---------------------------------------------------------------- cambio anno
 // 2026-12-28 è nell'anno di riferimento 2026 (giovedì 31/12); 2027-01-04 nel 2027. Ricalcolo della 2027-01-04
 await goWeek(WEEKS[3]);const w4b=await plan('w4b');
 const s4=JSON.parse(execFileSync(PY,['-c',stats,w4b.exp.path],{env:process.env}).toString());
 const map4=await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map.names);
 for(const [id,s] of Object.entries(s4)){const n=map4[id];
  a.equal(s.settimane_anno,0,n+': anno 2027 senza settimane precedenti');
  a.equal(s.dom_prev,[0,1,2].reduce((t,i)=>t+H3[WEEKS[i]].dipendenti[n].domeniche,0),n+': anno precedente = 3 settimane del 2026');
  a.deepEqual(s.finestra,WEEKS.slice(0,3),n+': finestra mobile a cavallo d\'anno');}
 a.ok(Object.keys(w4b.inp.rotazioni_v62.rotazioni_history).length===4,'il file contiene tutto lo storico (anche 2026)');
 ok('cambio anno: per la 2027-01-04 il motore vede 0 settimane 2027, le 3 settimane 2026 come anno precedente e nella finestra delle consecutive');
 const rep26=await p.evaluate(()=>{const r=GOPV96Equita.report(D,GOPV96Equita.periodOf('anno','2026-12-14'));return {n:r.settimane,p:r.persone.length};});
 a.equal(rep26.n,3,'report anno 2026: 3 settimane');a.equal(rep26.p,8);
 ok('Report «anno 2026» dopo il passaggio al 2027: 3 settimane, 8 persone (storico precedente conservato e separato)');

 // riepilogo nel programma (stesso criterio del motore) e settimane passate con turni ma non validate
 const mm=await p.evaluate(W=>{const a=GOPV96Equita.memory(D);const fake=JSON.parse(JSON.stringify(D));fake.week_start='2026-12-28';
  delete fake.rotazioni_history['2026-12-21'];fake.week_status_by_week['2026-12-21']='modificata';fake.week_archive['2026-12-21'].status='modificata';
  const b=GOPV96Equita.memory(fake);return {a,b,html:GOPV96Equita.memoryHtml(fake)};},WEEKS[3]);
 a.deepEqual([mm.a.settimane_anno,mm.a.settimane_anno_precedente,mm.a.ultima],[0,3,'2026-12-28']);
 a.deepEqual([mm.b.settimane_anno,mm.b.non_validate],[1,['2026-12-21']]);a.match(mm.html,/1 settimane passate hanno turni ma non sono validate/);
 ok('«Prepara la settimana»: storico usato da Colab (0 nel 2027, 3 del 2026) e settimane passate con turni ma non validate segnalate');

 // ---------------------------------------------------------------- riapertura: storico identico da SQLite
 const before=await hist();await saved(d=>Object.keys(d.rotazioni_history||{}).length===4,'storico');
 await p.close();srv.kill();await delay(500);info=await start();p=await ctx.newPage();wire(p);await p.goto('http://127.0.0.1:'+info.port);await ready();
 a.deepEqual(await hist(),before,'storico identico dopo la riapertura');
 a.equal(sql(`SELECT COUNT(*) n FROM rotation_history WHERE rotation_type='consolidato'`)[0].n,32,'SQLite: 4 settimane × 8 persone');
 ok('riapertura del programma: storico identico (4 settimane × 8 persone in SQLite)');
 a.deepEqual(errors,[]);ok('nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await b?.close();srv?.kill();});
