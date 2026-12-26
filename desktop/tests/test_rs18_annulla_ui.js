'use strict';
// RS-18 (17/12, P0, segnalata da una verifica esterna della 98.7.0): Annulla dopo l'importazione dell'Excel unico portava a
// 0 dipendenti (e lo salvava). Percorso: programma nuovo → Excel unico Ravenna (33 persone, SINTETICO) → Home → Budget e
// produttività → Pianificazione → turno 9–13 → Annulla. Atteso: torna 33 dipendenti e 0 ore, nel programma e nel database;
// Ripeti = 4 ore; altri Annulla non scendono sotto l'importazione; riapertura con i dati. Varianti: pulsante e Ctrl+Z.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright'),{DatabaseSync}=require('node:sqlite');
const seed=require('./fixtures/ravenna_ux_seed.js');const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];let b;
const start=home=>{const k=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});kids.push(k);return k;};
const mk=()=>{const h=fs.mkdtempSync(path.join(os.tmpdir(),'rs18-'));fs.mkdirSync(path.join(h,'Documents'));return h;};
async function open(home){let inf;for(let i=0;i<200&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const p=await b.newPage({viewport:{width:1366,height:900}});p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav')&&window.GOPVMaster&&window.GOPVCal&&window.GOPVRisorse);await p.waitForFunction(()=>performance.now()>4500);return p;}
const dbOf=home=>{const db=new DatabaseSync(path.join(home,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{const s=JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);let m=0;
 for(const g of Object.values(s.entries||{}))for(const r of g||[])if(r.e1&&r.u1)m+=(+r.u1.slice(0,2)*60+ +r.u1.slice(3))-(+r.e1.slice(0,2)*60+ +r.e1.slice(3));return {dip:Object.keys(s.turni_db||{}).length,ore:m/60};}finally{db.close();}};
const pg=p=>p.evaluate(()=>{let m=0;for(const g of Object.values(D.entries||{}))for(const r of g||[])m+=GOPVHours.rowMinutes(r);return {dip:Object.keys(D.turni_db||{}).length,ore:m/60};});
const settle=async p=>{await p.evaluate(()=>gopvSaveNow('manual'));await delay(300);};
(async()=>{b=await chromium.launch();
 const hA=mk();start(hA);const pA=await open(hA);await pA.evaluate('('+seed.toString()+')()');
 const b64=await pA.evaluate(async()=>{const blob=await GOPVMaster.write(GOPVMaster.tables(D,2026));const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);});await pA.close();
 for(const via of ['pulsante','ctrl+z']){
  const home=mk();const srv=start(home);const p=await open(home);
  await p.locator('#gopv-nav [data-nav="master"]').click();await p.locator('#p-master98 [data-m98drop]').waitFor();
  await p.evaluate(b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],'Excel_unico_Ravenna.xlsx'));
   const z=document.querySelector('#p-master98 [data-m98drop]');z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},b64);
  const dlg=p.locator('#m98-dialog');await dlg.locator('[data-a98="ok"]').waitFor({timeout:30000});if(await dlg.locator('[data-m98="createMissing"]').count())await dlg.locator('[data-m98="createMissing"]').click();
  await p.waitForFunction(()=>!document.querySelector('#m98-dialog [data-a98="ok"]')?.disabled,null,{timeout:30000});await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached',timeout:60000});await delay(1500);
  const imp=await pg(p);a.equal(imp.dip,33);a.equal(imp.ore,0);
  for(const nav of ['home','prod','planning']){await p.locator(`#gopv-nav [data-nav="${nav}"]`).click();await delay(700);}
  await p.locator('#panels>.panel.on>.ui90').waitFor();const who=await p.evaluate(()=>Object.keys(D.turni_db)[0]);
  await p.locator(`#u-week td[data-cell="${who}|LUN"]`).click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('9-13');await ed.press('Enter');await delay(500);
  await settle(p);a.deepEqual(await pg(p),{dip:33,ore:4});a.deepEqual(dbOf(home),{dip:33,ore:4});
  const undo=async()=>{if(via==='ctrl+z'){await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});await p.keyboard.press('Control+z');}else await p.evaluate(()=>undo());await delay(600);};
  const redo=async()=>{if(via==='ctrl+z'){await p.keyboard.press('Control+y');}else await p.evaluate(()=>redo());await delay(600);};
  await undo();await settle(p);a.deepEqual(await pg(p),{dip:33,ore:0},'Annulla: torna allo stato dopo l\'importazione (prima: 0 dipendenti)');a.deepEqual(dbOf(home),{dip:33,ore:0},'database dopo Annulla');
  await redo();await settle(p);a.deepEqual(await pg(p),{dip:33,ore:4},'Ripeti');a.deepEqual(dbOf(home),{dip:33,ore:4});
  for(let i=0;i<4;i++)await undo();await settle(p);const deep=await pg(p);a.equal(deep.dip,33,'più Annulla di fila: mai sotto l\'importazione');a.equal(dbOf(home).dip,33);
  a.deepEqual(p.errs,[]);await p.close();srv.kill();await delay(500);
  const srv2=start(home);const p2=await open(home);a.equal((await pg(p2)).dip,33,'riapertura: anagrafica presente');await p2.close();srv2.kill();
  console.log(`PASS (${via}) importazione 33 → turno 9–13 (4 h) → Annulla 33 dipendenti / 0 h (programma e database) → Ripeti 4 h → 5 Annulla: ancora 33 → riapertura 33`);}
 await b.close();kids.forEach(k=>k.kill());process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}kids.forEach(k=>k.kill());process.exit(1);});
