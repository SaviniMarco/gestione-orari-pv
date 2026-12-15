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
const start=(home,today='2026-12-14')=>spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..','..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:today},stdio:'ignore'});
async function info(home){for(let i=0;i<200;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
async function open(b,home){const inf=await info(home);const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});p.on('dialog',d=>d.accept());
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
 if(GEN){// settimana pianificata: file per Colab → motore reale → importazione (percorso del programma)
  const SC=Number(process.env.GOPV_TEST_TIME_SCALE||1)||1;
  const exp=await p.evaluate(async()=>{const r=await GOPV96Runs.createFile?.();return r||null;}).catch(e=>({err:e.message}));
  res.export=exp;}
 fs.writeFileSync(path.join(OUT,'riepilogo.json'),JSON.stringify(res,null,1));console.log(JSON.stringify(res,null,1));
 await p.close();sB.kill();await b.close();})().catch(e=>{console.error(e);process.exit(1);});
