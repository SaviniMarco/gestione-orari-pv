'use strict';
// Revisione UX/UI 15/12: costruisce lo scenario sintetico «Ravenna» come farebbe il direttore (percorso del mandato 3.1–3.3):
// 1) programma A: negozio sintetico (fixtures/ravenna_ux_seed.js) → «Scarica l'Excel unico» del 2026;
// 2) programma B NUOVO (prima apertura): Configurazione › Excel unico, trascinamento del file, conferma (crea reparti);
// 3) facoltativo (--genera): file per Colab, motore reale, importazione → settimana completamente pianificata.
// Uscita: cartella dati del programma B (riapribile per gli screenshot) + riepilogo JSON. Dati SINTETICI.
// Uso: node tests/ux/scenario_ravenna.js <cartella_uscita> [--genera]
const fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFile}=require('child_process'),{chromium}=require('playwright');
const seed=require('../fixtures/ravenna_ux_seed.js');
const OUT=path.resolve(process.argv[2]||path.join(os.tmpdir(),'ux-ravenna')),GEN=process.argv.includes('--genera');
const delay=t=>new Promise(r=>setTimeout(r,t)),PY=process.env.GOPV_TEST_PYTHON||'python3';
const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
const start=(home,today='2026-12-14')=>kids[kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..','..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:today},stdio:'ignore'}))-1];
async function info(home){for(let i=0;i<200;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
async function open(b,home){const inf=await info(home);const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});await p.clock.setFixedTime(new Date('2026-12-14T10:00:00'));/* data fissa: lo scenario è la settimana 14–20/12/2026, qualunque sia il giorno della prova */p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav')&&window.GOPVMaster&&window.GOPVCal&&window.GOPVRisorse);await p.waitForFunction(()=>performance.now()>4500);return p;}
(async()=>{fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(OUT,{recursive:true});
 const b=await chromium.launch();const homeA=fs.mkdtempSync(path.join(os.tmpdir(),'uxA-'));fs.mkdirSync(path.join(homeA,'Documents'));const sA=start(homeA);
 const pA=await open(b,homeA);const made=await pA.evaluate('('+seed.toString()+')()');
 if(made.actErr.length)throw Error('attività: '+made.actErr.join(' | '));
 await pA.evaluate(()=>gopvSaveNow('manual'));
 const b64=await pA.evaluate(async()=>{const t=GOPVMaster.tables(D,2026),blob=await GOPVMaster.write(t);const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);});
 const xlsx=path.join(OUT,'Excel_unico_Ravenna_sintetico_2026.xlsx');fs.writeFileSync(xlsx,Buffer.from(b64,'base64'));await pA.close();sA.kill();
 // programma B: prima apertura + importazione dell'Excel unico come il direttore
 const homeB=path.join(OUT,'home');fs.mkdirSync(path.join(homeB,'Documents'),{recursive:true});const sB=start(homeB);const p=await open(b,homeB);
 const before=await p.evaluate(()=>({reparti:(D.gruppi_presidio||[]).map(g=>g.nome)}));
 await p.locator('#gopv-nav [data-nav="master"]').click();await p.locator('#p-master98 [data-m98drop]').waitFor();
 await p.evaluate(b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],'Excel_unico_Ravenna.xlsx'));
  const z=document.querySelector('#p-master98 [data-m98drop]');z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},b64);
 const dlg=p.locator('#m98-dialog');await dlg.locator('[data-a98="ok"]').waitFor({timeout:30000});
 if(await dlg.locator('[data-m98="createMissing"]').count())await dlg.locator('[data-m98="createMissing"]').click();
 await p.waitForFunction(()=>!document.querySelector('#m98-dialog [data-a98="ok"]')?.disabled,null,{timeout:30000}).catch(async e=>{throw Error('import bloccato: '+(await dlg.innerText()).slice(0,3000));});
 await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached',timeout:60000});await delay(1500);
 const after=await p.evaluate(()=>{const pr=D.produttivita,dates=GOPVCal.weekDates(D.week_start);return {week:D.week_start,reparti:(D.gruppi_presidio||[]).map(g=>g.nome),persone:Object.keys(D.turni_db||{}).length,
  ore:Object.values(D.turni_db||{}).reduce((a,x)=>a+(+x.fte||0),0),attivita:(D.attivita_v100?.catalogo||[]).map(x=>x.nome),
  calendario:dates.map(d=>GOPVCal.budgetOf(D,d)),giorni:(pr.giorni||[]).map(g=>Math.round(g.ricavi_bdg||0)),fte_bdg:pr.fte_bdg};});
 const res={made,before,after,xlsx};
 if(GEN){// settimana pianificata come in produzione: file per Colab → motore reale (stesso Python del notebook) → importazione del risultato
  const SC=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1,SEC=Number(process.env.UX_ENGINE_S||Math.round(180*SC));
  await p.evaluate(async()=>{const G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];for(const g of G)if(!(D.entries[g]||[]).some(r=>r.dipendente))D.entries[g]=Object.keys(D.turni_db).map(n=>({dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:'',u1:'',e2:'',u2:'',causale:''}));
   window._v61EnsureRules?.();await gopvSaveNow('manual');});
  await p.waitForFunction(()=>window.GOPV96Runs&&window.__GOPV72_READY__,null,{timeout:30000});
  const e1=await p.evaluate(async()=>await _schExportJSON());const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));
  const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
print(json.dumps({'codice':(out.get('esito_v93') or {}).get('codice')}))`;
  const outF=path.join(OUT,'motore_out.json');fs.writeFileSync(path.join(OUT,'motore_in.json'),JSON.stringify(input));
  const reuse=process.env.UX_MOTORE_OUT&&fs.existsSync(process.env.UX_MOTORE_OUT);if(reuse)fs.copyFileSync(process.env.UX_MOTORE_OUT,outF);
  const r=reuse?{codice:'riuso '+process.env.UX_MOTORE_OUT}:await new Promise((ok,ko)=>execFile(PY,['-c',ENGINE,e1.path,outF,String(SEC)],{cwd:path.join(__dirname,'..','..'),maxBuffer:1<<26},(e,so,se)=>e?ko(Error(se||e.message)):ok(JSON.parse(so.trim().split('\n').pop()))));
  const out=JSON.parse(fs.readFileSync(outF,'utf8'));const JSZip=require('../../app/jszip.min.js');const zz=new JSZip();
  zz.file(`risultato_${input.week_start}/pianificazione_unificata.json`,JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:new Date().toISOString().slice(0,19),scelta:'A',soluzioni:{A:out}}));
  await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:await zz.generateAsync({type:'nodebuffer'}),mimeType:'application/zip'});
  const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
  const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
  await p.waitForFunction(id=>D.ui_v66?.solver_runs96?.[id]?.status==='importato',input.solver_input_id,{timeout:120000}).catch(async e=>{await p.screenshot({path:path.join(OUT,'errore_import.png')});throw Error('import Colab non riuscito: '+(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.modal,[role=dialog],.toast,#v711-solver-native-status')].map(x=>x.innerText).join(' | ').slice(0,2500))));});
  await delay(1500);await p.evaluate(()=>gopvSaveNow('manual'));
  res.motore={codice:r.codice,secondi:SEC,turni:await p.evaluate(()=>Object.values(D.entries).flat().filter(x=>x.dipendente&&x.e1).length)};}
 fs.writeFileSync(path.join(OUT,'riepilogo.json'),JSON.stringify(res,null,1));console.log(JSON.stringify(res,null,1));
 await p.close();sB.kill();await b.close();})().catch(e=>{console.error(e);process.exit(1);});
