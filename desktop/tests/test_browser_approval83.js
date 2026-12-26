'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawn}=require('node:child_process'),{DatabaseSync}=require('node:sqlite'),{chromium}=require('playwright');
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const week='2026-11-30';
const readDb=root=>{
 const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});
 try{
  const stored=JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);
  return {stored,derived:db.prepare('SELECT status FROM weeks WHERE week_start=?').get(week)?.status,
   audit:db.prepare("SELECT event_type,payload FROM audit_log WHERE event_type IN ('validata','pubblicata') ORDER BY id").all(),
   snapshots:db.prepare("SELECT kind FROM snapshots WHERE kind IN ('validata','pubblicata') ORDER BY id").all()};
 }finally{db.close();}
};
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv-pw83-'));
 fs.mkdirSync(path.join(root,'Documents'));
 const proc=spawn(process.execPath,['--no-warnings',path.resolve('app/server.js')],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root},stdio:'inherit'});
 let browser;
 try{
  let info;
  for(let i=0;i<150&&!info;i++){try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV/server.json')));}catch{await new Promise(r=>setTimeout(r,30));}}
  assert(info);
  const url='http://127.0.0.1:'+info.port;
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
  const page=await browser.newPage();page.setDefaultTimeout(20000);
  const exceptions=[];page.on('pageerror',e=>exceptions.push(e.message));
  const popups=[];page.on('dialog',d=>{popups.push(d.message());return d.type()==='confirm'||d.type()==='beforeunload'?d.accept():d.dismiss();});require('./_dialoghi').auto(page,'si',popups);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GOPV_READY__===true&&window.v70AuditScheduleHard&&window.__V64_HOOKS__);
  await page.evaluate(({days,week})=>{
   const name='TEST UNO',group='VENDITA';
   const entries=Object.fromEntries(days.map((g,i)=>[g,i<5?[{dipendente:name,_grp:group,dept:group,_slot:0,e1:'09:00',u1:'13:00'}]:[]]));
   entries.MAR=[];
   Object.assign(D,{week_start:week,week_status:'bozza',week_status_by_week:{[week]:'bozza'},entries,ferie_annuali:{},richieste_ferie:[],gruppi_presidio:[{nome:group,righe:1,vincolo_min_attivo:false}],turni_db:{[name]:{nome:name,matricola:'001',employee_id:'id-1',fte:20,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:group,fless:true,turni:{A:{},B:{},C:{}}}},_dipOrdine:[name]});
   const cfg=D.scheduler_cfg;cfg.apertura='09:00';cfg.chiusura='19:00';cfg.apertura_gg={};cfg.chiusura_gg={};cfg.chiuso_gg={};
   const modes=window._v61EnsureRules().vincoli;
   for(const k of Object.keys(modes))if(!['ore_contrattuali','indisponibilita','ferie_malattia_permessi','formazione_fuori_pv'].includes(k))modes[k]='off';
   document.getElementById('wkstart').value=week;updateWkLbl();v68ShowFinal('controls');
  },{days,week});
  const actions=async()=>{for(const name of ['Valida','Pubblica'])await page.getByRole('button',{name,exact:true}).click();};
  await actions();
  const early=await page.evaluate(()=>({at:Math.round(performance.now()),status:D.week_status}));
  assert(early.at<3400,'La prova deve esercitare la finestra che prima era scoperta: '+early.at+' ms');
  assert.equal(early.status,'bozza');
  console.log('PASS UI: Valida e Pubblica con martedì vuoto respinti a '+early.at+' ms dall’apertura');
  await page.waitForFunction(()=>performance.now()>4100);
  await page.evaluate(()=>v68ShowFinal('controls'));
  await actions();
  assert.equal(await page.evaluate(()=>D.week_status),'bozza');
  // Simulate a stale UI posting a final state and a forged positive report.
  const attack=await page.evaluate(async()=>{
   const rows=[];for(const status of ['validata','pubblicata','autosave']){
    const state=JSON.parse(JSON.stringify(D));const target=status==='autosave'?'pubblicata':status;
    state.week_status=state.week_status_by_week[state.week_start]=target;
    state.hard_validation_v70={ok:true,errors:[]};
    try{await GOPVDesktop.saveState(JSON.stringify(state),status);rows.push('accepted');}catch(e){rows.push(e.message);}
   }return rows;
  });
  assert.match(attack[0],/ORE|violazioni bloccanti/i);
  assert.match(attack[1],/ORE|violazioni bloccanti/i);
  assert.match(attack[2],/usa Valida o Pubblica/);
  await page.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
  let db=readDb(root);
  assert.equal(db.stored.week_status,'bozza');assert.equal(db.derived,'bozza');
  assert.deepEqual(db.audit,[]);assert.deepEqual(db.snapshots,[]);
  console.log('PASS SQLite: richieste non valide respinte, nessuna promozione, audit o snapshot finale');

  await page.evaluate(()=>{D.entries.MAR=JSON.parse(JSON.stringify(D.entries.LUN));v68ShowFinal('controls');});
  const save=reason=>page.waitForResponse(r=>r.url().endsWith('/api/state/save')&&r.request().postDataJSON()?.reason===reason&&r.ok());
  const checkValid=save('validata');
  await page.getByRole('button',{name:'Valida',exact:true}).click();
  await checkValid;
  // A previously valid week cannot reuse its approval after a change.
  await page.evaluate(()=>{D.entries.MAR=[];});
  await page.getByRole('button',{name:'Pubblica',exact:true}).click();
  assert.equal(readDb(root).derived,'validata');
  await page.evaluate(()=>{D.entries.MAR=JSON.parse(JSON.stringify(D.entries.LUN));});
  const checkPublished=save('pubblicata');
  await page.getByRole('button',{name:'Pubblica',exact:true}).click();
  await checkPublished;
  db=readDb(root);
  assert.equal(db.derived,'pubblicata');
  assert.equal(db.stored.entries.MAR.length,1);
  assert.deepEqual(db.audit.map(row=>row.event_type),['validata','pubblicata']);
  for(const row of db.audit){
   const evidence=JSON.parse(row.payload).validation;
   assert.equal(evidence.ok,true);assert.equal(evidence.source,'server');assert.match(evidence.fingerprint,/^[a-f0-9]{64}$/);
  }
  assert.deepEqual(db.snapshots.map(row=>row.kind),['validata','pubblicata']);
  // A later ordinary save and reopening must retain the final status.
  await page.evaluate(()=>{
   const field=document.getElementById('wkstart');field.value='2026-12-07';onWkChange();
  });
  await page.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
  await page.evaluate(()=>{
   const field=document.getElementById('wkstart');field.value='2026-11-30';onWkChange();
  });
  await page.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
  assert.equal(readDb(root).derived,'pubblicata');
  console.log('PASS cambio settimana: salvataggio e ritorno al planning pubblicato');
  await page.evaluate(()=>{v68ShowPlanning('LUN');_apriSlotInput('LUN','VENDITA',0);});
  await page.locator('#sip-u1').fill('14:00');
  await page.locator('#sip-time-apply').click();
  await page.waitForFunction(()=>document.getElementById('v63-week-state').textContent.includes('MODIFICATA'),null,{timeout:500});
  await page.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
  db=readDb(root);
  assert.equal(db.derived,'modificata');assert.equal(db.stored.entries.LUN[0].u1,'14:00');
  assert.equal(db.stored.hard_validation_v70,null);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GOPV_READY__===true);
  assert.equal(await page.evaluate(()=>D.entries.LUN[0].u1),'14:00');
  assert.equal(await page.evaluate(()=>D.week_status_by_week[D.week_start]),'modificata');
  console.log('PASS modifica dopo pubblicazione: stato e turno persistono anche dopo riapertura');
  const icon=await fetch(url+'/favicon.ico');assert.equal(icon.status,200);
  assert.deepEqual(exceptions,[]);
  assert.equal(popups.filter(m=>m.startsWith('Pubblicare la settimana')).length,1);
  console.log('PASS SQLite: una settimana valida si pubblica, il server registra esito e snapshot');
  await page.waitForFunction(()=>performance.now()>8500);
  await page.evaluate(()=>{
   const previous=D.week_start, field=document.getElementById('wkstart');
   field.value='2026-12-07';onWkChange();
   D.entries=structuredClone(D.week_archive[previous].entries);
   D.entries.LUN[0].u1='13:00';v68ShowFinal('controls');
  });
  await page.waitForTimeout(300);
  await page.evaluate(()=>v68ShowFinal('controls'));
  const publishedSecond=save('pubblicata');
  await page.getByRole('button',{name:'Pubblica',exact:true}).click();
  await publishedSecond;
  const nextState=readDb(root).stored;
  assert.equal(nextState.week_status_by_week['2026-11-30'],'modificata');
  assert.equal(nextState.week_status_by_week['2026-12-07'],'pubblicata');
  assert(nextState.rotazioni_history['2026-11-30']);
  assert(nextState.rotazioni_history['2026-12-07']);
  console.log('PASS settimane consecutive: bozza precedente, pubblicazione successiva e rotazioni distinte');

 }finally{
  await browser?.close();
  if(proc.exitCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill();await done;}
  fs.rmSync(root,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
