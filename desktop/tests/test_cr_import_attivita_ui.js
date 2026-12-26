'use strict';
// Audit coerenza 14/12 (percorso Store Manager, passo 13): motore COMPLETO con lo scarico coperto, ma dopo l'importazione
// il controllo finale diceva «Scarico merce 0/1 persone». Causa: l'importazione del risultato copiava le attività
// assegnate dal motore solo nelle righe NUOVE o negli slot vuoti; se la persona aveva già una riga nella settimana
// (caso normale: settimana con righe, Sostituisci tutto) le attività andavano perse. Programma reale + MOTORE REALE,
// dati SINTETICI (ui90_seed; settimana vuota con una riga senza orario per ogni persona). Richiede GOPV_TEST_PYTHON; altrimenti SKIP.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync,spawnSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const Zip=require('../app/jszip.min');
const PY=process.env.GOPV_TEST_PYTHON||'python3';
// 17/12 (run-ci e5cc429): sulla CPU lenta di CircleCI il motore vero, in 180 s, a volte non trova nessun orario e il test
// falliva prima di arrivare all'importazione. Due modalità: «registrato» (predefinita, bloccante) usa il risultato del motore
// vero salvato in tests/fixtures/cr_import_attivita_out.json (motore v98.5, COMPLETO, 1 attività; stesso file per Colab di
// questo test, rigenerabile con GOPV_CR_SALVA_RISULTATO=1) e controlla l'importazione in modo deterministico; «reale»
// (test_cr_import_attivita_motore_ui.js, tra le prestazioni) ricalcola col motore.
const MODE=process.env.GOPV_CR_MOTORE==='reale'?'reale':'registrato';const FIX=path.join(__dirname,'fixtures','cr_import_attivita_out.json');
if(MODE==='reale'&&spawnSync(PY,['-c','import ortools']).status!==0){console.log('SKIP importazione attività: serve Python con ortools (GOPV_TEST_PYTHON)');process.exit(0);}
const SCALE=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cr-imp-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-04'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,m,ms=20000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(120);}throw Error('Timeout: '+m);}
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
print(json.dumps({'codice':(out.get('esito_v93') or {}).get('codice')}))`;
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(30000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&window.GOPVRisorse);await p.waitForTimeout(4500);
 await p.evaluate('('+seed.toString()+')()');
 const pre=await p.evaluate(async()=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,Object.keys(D.turni_db).map(n=>({dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:'',u1:'',e2:'',u2:'',causale:''}))]));window._v61EnsureRules();for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;D.scheduler_cfg.presidio_min_default=1;
  for(const k of Object.keys(D.turni_db).slice(0,6))Object.assign(D.turni_db[k],{chiavi_apertura:true,chiavi_chiusura:true});
  const R=GOPVRisorse;R.upsert(D,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:1,persone_desiderate:1,persone_max:1,obbligatoria:true,presidio_vendita:false,
   ricorrenza:{tipo:'giorni',giorni:['MAR']},persone:{abilitate:['NERI PAOLO','GIALLI MARTA','BLU ENRICO']}}));await gopvSaveNow('manual');
  return D.entries.MAR.filter(r=>r.dipendente).length;});
 a.equal(pre,12,'settimana vuota con una riga (senza orario) per ogni persona, come dopo le schermate Ferie e Griglia');
 const e1=await p.evaluate(async()=>await _schExportJSON());const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));
 const outF=path.join(root,'out.json');let r;
 if(MODE==='reale'){r=JSON.parse(execFileSync(PY,['-c',ENGINE,e1.path,outF,String(Math.round(90*SCALE))],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26}).toString().trim().split('\n').pop());
  if(process.env.GOPV_CR_SALVA_RISULTATO==='1')fs.copyFileSync(outF,FIX);}
 else{const rec=JSON.parse(fs.readFileSync(FIX,'utf8'));const oldId=rec.solver_input_id||(JSON.stringify(rec).match(/solver-\d{4}-\d\d-\d\d-[a-z0-9]+-[a-z0-9]+/)||[''])[0];
  a.deepEqual(input.dipendenti.map(d=>d.nome),Object.keys(Object.fromEntries(input.dipendenti.map(d=>[d.nome,1]))),'pseudonimi');
  fs.writeFileSync(outF,oldId?JSON.stringify(rec).split(oldId).join(input.solver_input_id):JSON.stringify(rec));r={codice:(rec.esito_v93||{}).codice};}
 const out=JSON.parse(fs.readFileSync(outF,'utf8'));const pseudo=Object.fromEntries(input.dipendenti.map(d=>[d.nome,d]));
 const fromEngine=Object.entries(out.turni).flatMap(([g,L])=>L.filter(x=>x.attivita?.length).map(x=>({g,nome:x.nome,att:x.attivita.map(y=>y.id+' '+y.da+'-'+y.a).join(',')})));
 a.ok(fromEngine.length>0,'il motore assegna lo scarico ('+r.codice+')');
 const zz=new Zip();zz.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-04T10:00:00',scelta:'A',soluzioni:{A:out}}));
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:await zz.generateAsync({type:'nodebuffer'}),mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato');
 const inApp=await p.evaluate(()=>Object.entries(D.entries).flatMap(([g,L])=>L.filter(x=>x.attivita?.length).map(x=>({g,nome:x.dipendente,att:x.attivita.map(y=>y.id+' '+y.da+'-'+y.a).join(',')}))));
 a.equal(inApp.length,fromEngine.length,`attività del motore ${JSON.stringify(fromEngine)} · nel programma ${JSON.stringify(inApp)}`);
 for(const x of fromEngine)a.ok(inApp.some(y=>y.g===x.g&&y.att===x.att),'attività importata: '+JSON.stringify(x));
 const err=await p.evaluate(()=>GOPVWeekAudit.forState(D).auditSchedule().errors.filter(e=>/^ATTIVITA_/.test(e.code)).map(e=>e.message));
 if(r.codice==='COMPLETO')a.deepEqual(err,[],'motore COMPLETO = nessuna attività scoperta nel controllo finale');
 await until(()=>Object.values(stored().entries).flat().filter(x=>x.attivita?.length).length===fromEngine.length,'attività in SQLite');
 a.deepEqual(errors,[]);
 console.log(`PASS motore ${r.codice} (${MODE}): ${fromEngine.length} assegnazioni di attività su righe già esistenti, importate tutte (anche in SQLite); controllo finale ${err.length?'con '+err.join(' | '):'senza attività scoperte'}`);
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
