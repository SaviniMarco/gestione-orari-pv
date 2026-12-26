'use strict';
// EV-40 (blocco B2): programma → file per Colab → MOTORE REALE → importazione → controllo finale, con una matrice delle
// attività che chiede persone PRIMA dell'apertura (dati sintetici, ui90_seed, programma reale server + SQLite + Chromium).
// Riassortimento martedì: «A-60»–«A» 2 persone (prima dell'apertura), «A»–«A+60» 1 persona (si prosegue a negozio aperto),
// obbligatoria, abilitate 5 persone. Controlla: blocco attività nel file con le fasce fuori orario e i nomi pseudonimizzati,
// esito del motore, importazione con i nomi reali, chi entra prima dell'apertura è in attività e prosegue senza spezzare il
// turno, controllo finale senza FUORI_APERTURA né errori sulle attività.
// Richiede GOPV_TEST_PYTHON con ortools e openpyxl; altrimenti SKIP.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync,spawnSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const Zip=require('../app/jszip.min');
const PY=process.env.GOPV_TEST_PYTHON||'python3';
if(spawnSync(PY,['-c','import ortools,openpyxl']).status!==0){console.log('SKIP ciclo attività: serve Python con ortools e openpyxl (GOPV_TEST_PYTHON)');process.exit(0);}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ev-ciclo-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b,srv;
const dataDir=path.join(root,'GestioneOrariPV');
const SCALE=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,msg){for(let i=0;i<150;i++){try{if(pred())return;}catch{}await delay(100);}throw Error('Timeout: '+msg);}
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'manc':es.get('attivita_mancanti'),'tempo':es.get('tempo_totale_s')}))`;
(async()=>{
 srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-04'},stdio:'ignore'});
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(30000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');
 const setup=await p.evaluate(async()=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,[]]));window._v61EnsureRules();
  const n=Object.keys(D.turni_db);for(const k of n.slice(0,6))Object.assign(D.turni_db[k],{chiavi_apertura:true,chiavi_chiusura:true});
  for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;
  const R=GOPVRisorse,ab=n.slice(4,9);
  const r=R.upsert(D,R.blank({nome:'Riassortimento',modalita:'matrice',obbligatoria:true,fuori_orario:true,ricorrenza:{tipo:'settimanale',giorni:[]},persone:{abilitate:ab},
   matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{MAR:[{da:'A-60',a:'A',min:2,des:2,max:2},{da:'A',a:'A+60',min:1,des:1,max:1}]}}}));
  await gopvSaveNow('manual');return {ok:r.ok,errors:r.errors,ab,op:R.openFromCfg(D)('MAR')};});
 a.ok(setup.ok,JSON.stringify(setup.errors));const OP=setup.op;a.ok(OP,'martedì aperto');
 console.log(`PASS 1 negozio sintetico, martedì ${OP.a/60}:00–${OP.b/60}:00; riassortimento A-60–A (2 persone) e A–A+60 (1), abilitate ${setup.ab.length} persone`);
 // 2) file per Colab: fasce fuori orario incluse, nomi pseudonimizzati
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path,'file per Colab creato');
 const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));const blk=input.attivita_v100?.[0];a.ok(blk,'blocco attività nel file');
 const mar=blk.slot_min.filter(x=>x[0]==='MAR');a.deepEqual(mar.map(x=>x[1]),[...Array(8)].map((_,i)=>OP.a-60+15*i),'4 intervalli prima dell’apertura + 4 dopo');
 a.deepEqual(mar.map(x=>x[2]),[2,2,2,2,1,1,1,1]);a.equal(blk.fuori_chiuso_min,0,'nessuna parte persa');
 a.ok(blk.abilitati.length===5&&blk.abilitati.every(n=>/^P\d{5}$/.test(n)),'abilitati pseudonimizzati');a.ok(!JSON.stringify(input).includes(setup.ab[0]),'nessun nome reale nel file');
 console.log('PASS 2 file per Colab: 8 intervalli del riassortimento (4 prima dell’apertura), 5 abilitati con pseudonimi');
 // 3) motore reale
 const outF=path.join(root,'out.json');const r=JSON.parse(execFileSync(PY,['-c',ENGINE,e1.path,outF,String(Math.round(180*SCALE))],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26}).toString().trim().split('\n').pop());
 a.equal(r.build,input.versioni_v96.motore_atteso,'motore e programma allineati');a.ok(['COMPLETO','PARZIALE'].includes(r.codice),'esito importabile: '+r.codice);
 // Con tempo sufficiente l'orario è completo e l'attività coperta; se il tempo non basta (CPU lente) l'esito deve essere
 // PARZIALE e la mancanza dichiarata con giorno e fascia (EV-38), mai un COMPLETO con l'attività scoperta.
 const hardM=(r.manc||[]).filter(z=>z.obbligatoria);
 if(r.codice==='COMPLETO')a.deepEqual(hardM,[],'COMPLETO = nessuna attività obbligatoria scoperta');
 console.log(`PASS 3 motore reale: ${r.codice}, ${hardM.length?'attività scoperta dichiarata: '+hardM.map(z=>z.giorno+' '+z.fascia+' mancano '+z.mancano).join(', '):'attività coperta'} (tempo ${r.tempo} s)`);
 // 4) importazione
 const out=JSON.parse(fs.readFileSync(outF,'utf8'));const z=new Zip();z.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-12T10:00:00',scelta:'A',soluzioni:{A:out}}));
 const buf=await z.generateAsync({type:'nodebuffer'});
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:buf,mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato');
 const rows=await p.evaluate(()=>D.entries.MAR.filter(x=>x.e1).map(x=>({n:x.dipendente,e1:x.e1,u1:x.u1,e2:x.e2,att:x.attivita||[]})));
 const tm=s=>s?+s.slice(0,2)*60+ +s.slice(3,5):null,inAct=(x,t)=>x.att.some(y=>tm(y.da)<=t&&t<tm(y.a));
 const early=rows.filter(x=>tm(x.e1)<OP.a);a.ok(early.length>=1&&early.length<=2,'entra prima dell’apertura solo chi fa il riassortimento: '+JSON.stringify(early));
 if(!hardM.length)a.equal(early.length,2,'attività coperta: due persone prima dell’apertura');
 for(const x of early){a.ok(setup.ab.includes(x.n),x.n+' abilitata');for(let t=tm(x.e1);t<OP.a;t+=15)a.ok(inAct(x,t),`${x.n} alle ${t} in attività`);
  a.ok(tm(x.u1)>OP.a,`${x.n}: il turno prosegue dopo l’apertura senza spezzarsi (${x.e1}–${x.u1})`);}
 if(!hardM.length)for(let t=OP.a;t<OP.a+60;t+=15)a.equal(rows.filter(x=>inAct(x,t)).length,1,'dopo l’apertura 1 persona al riassortimento');
 console.log('PASS 4 importazione: '+early.map(x=>`${x.n} ${x.e1}–${x.u1}`).join(', ')+'; nomi reali, attività nelle righe');
 // 5) controllo finale del programma (lo stesso del server)
 const audit=await p.evaluate(()=>{const r=GOPVWeekAudit.forState(D).auditSchedule();return r.errors.map(e=>e.code+': '+e.message);});
 a.deepEqual(audit.filter(x=>/^FUORI_APERTURA/.test(x)),[],'controllo finale: nessun fuori orario (chi entra prima è in attività)');
 const bad=audit.filter(x=>/^ATTIVITA_/.test(x));
 if(hardM.length)a.ok(bad.some(x=>/^ATTIVITA_PERSONE_MANCANTI/.test(x)),'la stessa mancanza è un errore del controllo finale (settimana non validabile): '+bad.join(' | '));
 else a.deepEqual(bad,[],'controllo finale: nessun errore sulle attività');
 console.log(`PASS 5 controllo finale coerente con il motore: nessun FUORI_APERTURA${hardM.length?', attività scoperta = errore bloccante':', nessun ATTIVITA_*'} (altri controlli: ${audit.length?[...new Set(audit.map(x=>x.split(':')[0]))].join(', '):'nessuno'})`);
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv?.kill();process.exit(1);});
