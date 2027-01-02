'use strict';
// Revisione straordinaria 17/12, blocco F: collaudo nel programma reale (server + SQLite + Chromium) con il MOTORE REALE
// (Python OR-Tools, stesso codice del notebook Colab) su negozi SINTETICI di 7, 10, 13, 15, 20, 25, 30 e 40 persone.
// Non fa parte della suite (durata lunga): node tests/collaudo_rs.js [n1,n2,…]  · risultati JSON in GOPV_RS_OUT.
// Passi per negozio (numerazione del ciclo di Marco): 1–7 negozio, persone, reparti, budget, ingressi, calendario, ferie ·
// 8–9 Prepara e fattibilità · 10 file per Colab · 11 motore · 12 importazione · 13 modifica a mano · 14 validazione ·
// 15 pubblicazione · 16 Zucchetti · 23 punto di ripristino · 25 chiusura e riapertura · 26 verifica integrale.
// Tempi misurati per passo; «motore» = calcolo reale, il resto = operazioni del programma.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFile}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/rs_negozio_seed.js');
const PY=process.env.GOPV_TEST_PYTHON||'python3',SIZES=(process.argv[2]||'7,10,13,15,20,25,30,40').split(',').map(Number);
const BUDGET=n=>Number(process.env.GOPV_RS_ENGINE_S)||(n<=15?120:n<=25?180:240);
const delay=t=>new Promise(r=>setTimeout(r,t));
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=int(__import__('os').environ.get('GOPV_SOLVER_MAX_THREADS','2')))
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'stato':es.get('stato_ricerca_completa'),'tempo':es.get('tempo_totale_s'),'primo':es.get('primo_orario_completo_s'),'importabile':es.get('importabile')}))`;
const runPy=(args,ms)=>new Promise((res,rej)=>execFile(PY,args,{timeout:ms,maxBuffer:64<<20,cwd:path.join(__dirname,'..')},(e,so,se)=>e?rej(Error((se||e.message).slice(-800))):res(so)));
async function store(n){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rs-f'+n+'-'));fs.mkdirSync(path.join(root,'Documents'));const dataDir=path.join(root,'GestioneOrariPV');
 const stored=()=>{const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}};
 const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-11'},stdio:'ignore'});
 const R={n,passi:[],tempi:{},esiti:{}};let b;const T=async(k,f)=>{const t=Date.now();try{const v=await f();R.tempi[k]=(Date.now()-t)/1000;R.passi.push({k,esito:'PASS',nota:v||''});return v;}catch(e){R.tempi[k]=(Date.now()-t)/1000;R.passi.push({k,esito:'FAIL',nota:String(e.message||e).slice(0,400)});throw e;}};
 try{let info;for(let i=0;i<200&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')));}catch{}}
  b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}});const errs=[],msgs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{msgs.push(d.message());d.accept();});require('./_dialoghi').auto(p,'si',msgs);p.setDefaultTimeout(60000);
  const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
   await p.evaluate(()=>{const o=window.alert;window.__msgs=[];window.alert=m=>{window.__msgs.push(String(m));return o(m);};});};
  await p.goto('http://127.0.0.1:'+info.port);await ready();
  R.negozio=await T('1-7 negozio, persone, reparti, budget, ingressi, calendario, ferie',async()=>{const m=await p.evaluate('('+seed.toString()+')('+JSON.stringify({n})+')');await p.evaluate(async()=>{window._v61EnsureRules();await gopvSaveNow('manual');});
   a.equal(Object.keys(stored().turni_db).length,n);return JSON.stringify(m);});
  await T('8-9 prepara e fattibilità',async()=>{const r=await p.evaluate(()=>{const x=GOPV94Prepare.compute().analisi;return {stato:x.stato,mancanze:x.mancanze,dati:x.dati,righe:x.righe.filter(r=>r.categoria==='mancanza').map(r=>r.tipo+': '+(r.dettaglio||r.testo||'')).slice(0,4)};});R.esiti.prepara=r;return r.stato+' · mancanze '+r.mancanze;});
  const e1=await T('10 file per Colab',async()=>{const e=await p.evaluate(async()=>await _schExportJSON());a.ok(e?.path);return e.path;});
  const input=JSON.parse(fs.readFileSync(e1,'utf8')),outF=path.join(root,'risultato.json');
  const eng=await T('11 motore reale ('+BUDGET(n)+' s)',async()=>{const so=await runPy(['-c',ENGINE,e1,outF,String(BUDGET(n))],(BUDGET(n)+240)*1000);const r=JSON.parse(so.trim().split('\n').pop());R.esiti.motore=r;return JSON.stringify(r);});
  const imported=await T('12 importazione',async()=>{await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.json',buffer:fs.readFileSync(outF),mimeType:'application/json'});
   const md=p.locator('#gopv82-import-mode');try{await md.waitFor({timeout:8000});await p.getByRole('button',{name:'Sostituisci tutto'}).click();}catch(_){}
   await p.waitForTimeout(1500);const rows=await p.evaluate(()=>Object.values(D.entries).flat().filter(r=>r.dipendente&&r.e1).length);
   if(!rows)throw Error('nessun turno importato: '+(await p.evaluate(()=>window.__msgs.join(' | '))).slice(0,300));return rows+' turni';});
  const audit=async()=>p.evaluate(()=>{const r=GOPVWeekAudit.forState(D).auditSchedule();return {ok:r.ok,errori:r.errors.length,avvisi:r.warnings.length,primi:r.errors.slice(0,3).map(x=>x.message)};});
  R.esiti.controllo_dopo_import=await audit();
  await T('13 modifica a mano',async()=>{const r=await p.evaluate(()=>{const row=Object.values(D.entries).flat().find(r=>r.dipendente&&r.e1&&r.u1);const old=row.u1;const [h,m]=old.split(':').map(Number);const t=h*60+m-15;
    row.u1=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');setMod();const c=GOPVWeekAudit.forState(D).auditSchedule();window.__rsEdit={row,old};return {chi:row.dipendente,da:old,a:row.u1,errori:c.errors.length};});
   R.esiti.controllo_dopo_modifica=r;await p.evaluate(()=>{__rsEdit.row.u1=__rsEdit.old;setMod();});await p.waitForTimeout(800);return `${r.chi} ${r.da}→${r.a}: errori ${r.errori} (poi riportato com'era)`;});
  await T('14 validazione',async()=>{const c=await audit();if(!c.ok)throw Error('controllo finale: '+c.errori+' violazioni bloccanti · '+c.primi.join(' | '));
   await p.evaluate(()=>v63SetWeekStatus('validata'));for(let i=0;i<100;i++){await delay(150);if(stored().week_status_by_week?.[stored().week_start]==='validata')return 'validata dal server';}throw Error('stato non salvato');});
  await T('15 pubblicazione',async()=>{await p.evaluate(()=>v63SetWeekStatus('pubblicata'));for(let i=0;i<100;i++){await delay(150);const s=stored();if(s.week_status_by_week?.[s.week_start]==='pubblicata'&&s.versioni_settimana_v271?.[s.week_start]?.preventivo)return 'preventivo conservato';}throw Error('pubblicazione non salvata');});
  await T('16 Zucchetti',async()=>{await p.evaluate(()=>esportaZucchetti(true));let f;for(let i=0;i<60&&!f;i++){await delay(150);f=fs.readdirSync(root,{recursive:true}).find(x=>/zucchetti_presenze_.*\.csv$/.test(path.basename(String(x))));}
   if(!f)throw Error('CSV non scritto: '+(await p.evaluate(()=>window.__msgs.join(' | '))).slice(0,300));const rows=fs.readFileSync(path.join(root,String(f)),'utf8').trim().split(/\r?\n/).length-1;return rows+' righe';});
  await T('23 punto di ripristino',async()=>{const r=await p.evaluate(async()=>await GOPVDesktop.createBackup('manuale',false));return r?.path?path.basename(r.path):JSON.stringify(r).slice(0,80);});
  const before=JSON.stringify(stored());
  await T('25 chiusura e riapertura',async()=>{await p.reload();await ready();const same=await p.evaluate(s=>JSON.stringify(JSON.parse(s).entries)===JSON.stringify(D.entries),before);a.ok(same,'turni uguali dopo la riapertura');return 'turni e stato identici';});
  await T('26 verifica integrale',async()=>{const r=await p.evaluate(()=>({check:GOPVWeekData.check(D).filter(x=>x.w===D.week_start),stato:GOPVWeeks.phase(D,null,{}).short,res:GOPVResoconto.week(D,D.week_start).code,zuc:GOPV95Zuc.exportBlock(D)}));
   if(r.check.length)throw Error('coerenza: '+JSON.stringify(r.check));if(r.zuc)throw Error('Zucchetti bloccato dopo la riapertura: '+r.zuc);return 'stato «'+r.stato+'», archivi coerenti';});
  R.errori_js=errs;
 }catch(e){R.errore=String(e.message||e).slice(0,600);}
 finally{try{await b?.close();}catch{}srv.kill();if(process.env.GOPV_RS_KEEP)R.cartella=root;else try{fs.rmSync(root,{recursive:true,force:true});}catch{}}
 return R;}
(async()=>{const out=[];for(const n of SIZES){const t=Date.now();const r=await store(n);r.totale_s=(Date.now()-t)/1000;out.push(r);
  console.log(`${n} persone: ${r.passi.filter(x=>x.esito==='PASS').length}/${r.passi.length} passi PASS · motore ${JSON.stringify(r.esiti.motore||{})} · ${r.totale_s.toFixed(0)} s${r.errore?' · STOP: '+r.errore.slice(0,200):''}`);
  if(process.env.GOPV_RS_OUT)fs.writeFileSync(process.env.GOPV_RS_OUT,JSON.stringify(out,null,1));}
})();
