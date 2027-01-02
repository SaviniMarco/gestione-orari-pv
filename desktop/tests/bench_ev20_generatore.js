'use strict';
// EV-20 BENCHMARK (non fa parte della suite): generatore locale JS contro motore Colab sullo stesso negozio sintetico.
// Misure: errori del controllo finale per livello, presidio minimo scoperto (minuti-persona), tempo. Stesso giudice per entrambi.
// EV-40 (blocco B2) — intestazione riusata:: programma → file per Colab → MOTORE REALE → importazione → controllo finale, con una matrice delle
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
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(30000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&window.GOPVGeneratore);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');
 const N=+(process.env.GOPV_BENCH_PERSONE||12);
 await p.evaluate(async N=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,[]]));window._v61EnsureRules();
  const base=Object.keys(D.turni_db);for(let i=base.length;i<N;i++){const src=D.turni_db[base[i%base.length]];const n='EXTRA '+i;D.turni_db[n]={...JSON.parse(JSON.stringify(src)),nome:n,matricola:'X'+i};D._dipOrdine.push(n);}
  const n=Object.keys(D.turni_db);for(const k of n.slice(0,6))Object.assign(D.turni_db[k],{chiavi_apertura:true,chiavi_chiusura:true});
  for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;await gopvSaveNow('manual');},N);
 // A) generatore locale
 const loc=await p.evaluate(()=>{const r=GOPVGeneratore.generate(D);const ev=GOPVGeneratore.evaluate(r.stato);return {ms:r.ms,passi:r.passi,...ev};});
 // B) motore Colab (stesso tempo massimo del ciclo)
 const e1=await p.evaluate(async()=>await _schExportJSON());const outF=path.join(root,'out.json');const T=Math.round(180*SCALE);const t0=Date.now();
 const r=JSON.parse(execFileSync(PY,['-c',ENGINE,e1.path,outF,String(T)],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26}).toString().trim().split('\n').pop());const msE=Date.now()-t0;
 const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));const out=JSON.parse(fs.readFileSync(outF,'utf8'));const z=new Zip();
 z.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-12T10:00:00',scelta:'A',soluzioni:{A:out}}));
 const buf=await z.generateAsync({type:'nodebuffer'});
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:buf,mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato');
 const col=await p.evaluate(()=>GOPVGeneratore.evaluate(D));
 const row=(k,x,t)=>`${k.padEnd(18)} | errori ${String(x.errori).padStart(3)} (livello 1: ${x.livelli?.[1]}) | presidio scoperto ${String(Math.round(x.presidio_scoperto_min/60*10)/10).padStart(5)} h | tempo ${t}`;
 console.log(`BENCH EV-20 negozio sintetico ${N} persone`);
 console.log(row('Locale (JS)',loc,(loc.ms/1000).toFixed(2)+' s'));console.log('   codici locale: '+loc.codici.join(', '));
 console.log(row('Colab (motore '+r.codice+')',col,(msE/1000).toFixed(1)+' s (limite '+T+' s)'));console.log('   codici Colab: '+col.codici.join(', '));
 const vince=loc.livelli[1]<=col.livelli[1]&&loc.presidio_scoperto_min<=col.presidio_scoperto_min;
 console.log('ESITO: il generatore locale '+(vince?'NON è peggiore di Colab su questo caso':'NON batte Colab (più regole obbligatorie violate o più presidio scoperto)'));
 if(errors.length)console.log('Errori JS: '+errors.join(' | '));
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv?.kill();process.exit(1);});
