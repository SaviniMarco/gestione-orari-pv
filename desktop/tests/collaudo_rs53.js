'use strict';
// Revisione straordinaria 17/12, blocco F: anno con 53 settimane (2026) nel programma reale, dati SINTETICI.
// Non fa parte della suite (durata lunga): node tests/collaudo_rs53.js [persone]  · risultati JSON in GOPV_RS_OUT.
// Simulazione LOGICA: il motore reale (Python, stesso codice del notebook Colab) gira UNA volta sulla settimana 1;
// le altre 52 settimane ricevono lo stesso orario (copia), poi controllo finale, validazione, pubblicazione e consuntivo
// del programma reale, con salvataggio nel database. Misura tempi, crescita del database e coerenza degli archivi.
const fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFile}=require('child_process'),a=require('node:assert/strict');
const {chromium}=require('playwright');const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/rs_negozio_seed.js');
const PY=process.env.GOPV_TEST_PYTHON||'python3',N=Number(process.argv[2]||10),ENGINE_S=Number(process.env.GOPV_RS_ENGINE_S||120);
const delay=t=>new Promise(r=>setTimeout(r,t)),W1='2025-12-29';
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'tempo':es.get('tempo_totale_s'),'importabile':es.get('importabile')}))`;
const runPy=(args,ms)=>new Promise((res,rej)=>execFile(PY,args,{timeout:ms,maxBuffer:64<<20,cwd:path.join(__dirname,'..')},(e,so,se)=>e?rej(Error((se||e.message).slice(-800))):res(so)));
(async()=>{const T0=Date.now();
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rs53-'));fs.mkdirSync(path.join(root,'Documents'));const dataDir=path.join(root,'GestioneOrariPV');
 const dbFile=path.join(dataDir,'data','gestione_orari.db');
 const stored=()=>{const db=new DatabaseSync(dbFile,{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}};
 const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2027-01-11'},stdio:'ignore'});
 const R={persone:N,settimane:[],tempi:{}};let b;
 try{let info;for(let i=0;i<200&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')));}catch{}}
  b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}});const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(90000);
  const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
   await p.evaluate(()=>{window.__GOPV_TODAY__=window.__GOPV_TODAY__||'2027-01-11';const o=window.alert;window.__msgs=[];window.alert=m=>{window.__msgs.push(String(m));return o(m);};});};
  await p.goto('http://127.0.0.1:'+info.port);await ready();
  R.negozio=await p.evaluate('('+seed.toString()+')('+JSON.stringify({n:N,week:W1})+')');
  await p.evaluate(async()=>{D.ferie_annuali={};window._v61EnsureRules();await gopvSaveNow('manual');});
  // settimana 1: motore reale
  let t=Date.now();const e1=await p.evaluate(async()=>await _schExportJSON());const outF=path.join(root,'risultato.json');
  R.motore=JSON.parse((await runPy(['-c',ENGINE,e1.path,outF,String(ENGINE_S)],(ENGINE_S+240)*1000)).trim().split('\n').pop());R.tempi.motore_s=(Date.now()-t)/1000;
  await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.json',buffer:fs.readFileSync(outF),mimeType:'application/json'});
  try{await p.locator('#gopv82-import-mode').waitFor({timeout:8000});await p.getByRole('button',{name:'Sostituisci tutto'}).click();}catch(_){}
  await p.waitForTimeout(1500);
  const ref=await p.evaluate(()=>JSON.stringify(D.entries));a.ok(JSON.parse(ref).LUN.some(r=>r.e1),'turni importati');
  const weeks=await p.evaluate(()=>{const n=GOPVWeeks.weeksInYear(2026),o=[];for(let i=1;i<=n;i++)o.push(GOPVWeeks.fromIso(2026,i));return o;});
  R.settimane_anno=weeks.length;
  const saved=async(pred,what)=>{for(let i=0;i<200;i++){await delay(100);try{if(pred(stored()))return;}catch{}}throw Error('non salvato: '+what);};
  for(const w of weeks){const r={w};const t0=Date.now();
   try{
    await p.evaluate(w=>{document.getElementById('wkstart').value=w;window.onWkChange();},w);await p.waitForFunction(w=>D.week_start===w,w);
    if(w!==W1){await p.evaluate(ref=>{D.entries=JSON.parse(ref);setMod();},ref);}
    const c=await p.evaluate(()=>{const x=GOPVWeekAudit.forState(D).auditSchedule();return {ok:x.ok,err:x.errors.length,primi:x.errors.slice(0,2).map(e=>e.message)};});
    r.controllo=c.ok?'OK':c.err+' bloccanti: '+c.primi.join(' | ');
    if(c.ok){
     await p.evaluate(()=>v63SetWeekStatus('validata'));await saved(s=>s.week_status_by_week?.[w]==='validata','validata '+w);
     await p.evaluate(()=>v63SetWeekStatus('pubblicata'));await saved(s=>s.week_status_by_week?.[w]==='pubblicata'&&s.versioni_settimana_v271?.[w]?.preventivo,'pubblicata '+w);
     const k=await p.evaluate(async()=>{const x=GOPVResoconto.confirmActual(D);if(x.ok)await gopvSaveNow('manual');return x.ok?'':x.msg;});
     if(k)r.consuntivo=k;else await saved(s=>s.versioni_settimana_v271?.[w]?.consuntivo,'consuntivo '+w);
     r.esito='pubblicata+consuntivo';
    }else r.esito='bloccata dal controllo';
   }catch(e){r.esito='ERRORE';r.errore=String(e.message||e).slice(0,300);}
   r.s=(Date.now()-t0)/1000;r.db_kb=Math.round(fs.statSync(dbFile).size/1024);R.settimane.push(r);
   console.log(w,r.esito,r.s.toFixed(1)+' s',r.db_kb+' kB',r.controllo&&r.controllo!=='OK'?r.controllo.slice(0,160):'',r.consuntivo||'',r.errore||'');
  }
  // ripubblicazione di una settimana già consuntivata: non deve duplicare storico/rotazioni
  const rot=s=>({rot:Object.keys(s.rotazioni_history||{}).length,sto:Object.keys(s.storico_turni||{}).length});
  const before=rot(stored());
  const w10=weeks[9];await p.evaluate(w=>{document.getElementById('wkstart').value=w;window.onWkChange();},w10);await p.waitForFunction(w=>D.week_start===w,w10);
  await p.evaluate(()=>v63SetWeekStatus('pubblicata'));await delay(3000);R.ripubblica={prima:before,dopo:rot(stored()),msg:await p.evaluate(()=>window.__msgs.splice(0).join(' | ').slice(0,300))};
  // riapertura e verifica integrale
  t=Date.now();await p.reload();await ready();R.tempi.riapertura_s=(Date.now()-t)/1000;
  R.verifica=await p.evaluate(()=>{const s=GOPVResoconto.summary(D,2026);return {check:GOPVWeekData.check(D).slice(0,10),n_check:GOPVWeekData.check(D).length,resoconto:s.n,da_consuntivare:s.da_consuntivare,
   archivio:Object.keys(D.week_archive||{}).length,chiavi_kb:Object.entries(D).map(([k,v])=>[k,Math.round(JSON.stringify(v??null).length/1024)]).sort((x,y)=>y[1]-x[1]).slice(0,8),stati:Object.values(D.week_status_by_week||{}).reduce((o,x)=>(o[x]=(o[x]||0)+1,o),{}),json_kb:Math.round(JSON.stringify(D).length/1024)};});
  R.db_kb=Math.round(fs.statSync(dbFile).size/1024);{const db=new DatabaseSync(dbFile,{readOnly:true});try{R.tabelle_kb=db.prepare("SELECT 'snapshots' t,count(*) n,sum(length(payload))/1024 kb FROM snapshots UNION ALL SELECT 'app_state',count(*),sum(length(payload))/1024 FROM app_state UNION ALL SELECT 'weeks',count(*),sum(length(entries_json))/1024 FROM weeks UNION ALL SELECT 'audit_log',count(*),sum(length(payload))/1024 FROM audit_log").all();}finally{db.close();}}R.errori_js=errs;
 }catch(e){R.errore=String(e.stack||e).slice(0,800);}
 finally{try{await b?.close();}catch{}srv.kill();try{fs.rmSync(root,{recursive:true,force:true});}catch{}}
 R.totale_s=(Date.now()-T0)/1000;
 const ok=R.settimane.filter(x=>x.esito==='pubblicata+consuntivo').length;
 console.log(`RIEPILOGO ${N} persone: ${R.settimane.length}/${R.settimane_anno} settimane, ${ok} pubblicate+consuntivate, motore ${JSON.stringify(R.motore)}, riapertura ${R.tempi.riapertura_s}s, verifica ${JSON.stringify(R.verifica)}, db ${R.db_kb} kB ${JSON.stringify(R.tabelle_kb)}, ripubblica ${JSON.stringify(R.ripubblica)}, errori JS ${JSON.stringify(R.errori_js||[]).slice(0,300)} ${R.errore||''}`);
 if(process.env.GOPV_RS_OUT)fs.writeFileSync(process.env.GOPV_RS_OUT,JSON.stringify(R,null,1));
})();
