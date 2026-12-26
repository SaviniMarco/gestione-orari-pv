'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
(async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gopv-pw82-')),root=path.join(temp,'GestioneOrariPV');
 fs.mkdirSync(root,{recursive:true});
 fs.writeFileSync(path.join(root,'server.lock'),JSON.stringify({pid:process.pid}));
 const child=spawn(process.execPath,['--no-warnings',path.resolve('app/server.js')],{env:{...process.env,LOCALAPPDATA:temp,USERPROFILE:temp,OneDrive:temp,OneDriveCommercial:temp},stdio:'ignore'});
 let browser;
 try{
  let svc;
  for(let i=0;i<100;i++){try{svc=JSON.parse(fs.readFileSync(path.join(root,'server.json')));break;}catch{}await new Promise(r=>setTimeout(r,60));}
  assert.equal(svc?.pid,child.pid,'Lock con PID estraneo non recuperato');
  const url='http://127.0.0.1:'+svc.port;
  const health=await (await fetch(url+'/health')).json();
  assert.equal(health.startedAt,svc.startedAt);console.log('PASS browser82/4: lock stantio, PID estraneo vivo');
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.setDefaultTimeout(15000);
  const apiTrace=[];page.on('request',r=>{if(r.url().includes('/api/'))apiTrace.push('> '+r.url().split('/api/')[1]);});page.on('response',r=>{if(r.url().includes('/api/'))apiTrace.push(r.status()+' '+r.url().split('/api/')[1]);});page.on('requestfailed',r=>apiTrace.push(r.failure()?.errorText+' '+r.url().split('/api/')[1]));
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('dialog',async d=>{if(d.type()==='confirm'&&d.message().startsWith('Pubblicare la settimana'))await d.accept();else{errors.push('Dialog nativo inatteso: '+d.message());await d.dismiss();}});require('./_dialoghi').auto(page,m=>{const si=m.startsWith('Pubblicare la settimana');if(!si)errors.push('Finestra inattesa: '+m);return si;});
  await page.goto(url);await page.waitForFunction(()=>window.__GOPV_READY__===true&&window.v70AuditScheduleHard&&window.GOPV82);
  await page.evaluate(days=>{
   const week='2026-11-30',name='TEST UNO',group='VENDITA';
   const entries=Object.fromEntries(days.map((g,i)=>[g,[{dipendente:name,_grp:group,dept:group,_slot:0,e1:i<5?'09:00':'',u1:i<5?'13:00':'',solver_mode:'auto'}]]));
   Object.assign(D,{week_start:week,week_status:'bozza',week_status_by_week:{[week]:'bozza'},entries,ferie_annuali:{},richieste_ferie:[],gruppi_presidio:[{nome:group,righe:1,vincolo_min_attivo:false}],turni_db:{[name]:{nome:name,matricola:'001',employee_id:'id-1',fte:20,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:group,fless:true,turni:{A:{},B:{},C:{}}}},_dipOrdine:[name]});
   const cfg=D.scheduler_cfg;cfg.apertura='09:00';cfg.chiusura='19:00';cfg.apertura_gg={};cfg.chiusura_gg={};cfg.chiuso_gg={};
   const modes=window._v61EnsureRules().vincoli;
   for(const k of Object.keys(modes))if(!['ore_contrattuali','indisponibilita','ferie_malattia_permessi','formazione_fuori_pv'].includes(k))modes[k]='off';
   document.getElementById('wkstart').value=week;updateWkLbl();v68ShowFinal('controls');
   const audit=v70AuditScheduleHard(false);
   if(!audit.ok)throw Error('Fixture non valida: '+JSON.stringify(audit.errors));
  },days);
  const date=await page.evaluate(()=>performance.timeOrigin);
  await page.getByRole('button',{name:'Valida',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('v63-week-state').textContent.includes('VALIDATA'));
  await page.getByRole('button',{name:'Pubblica',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('v63-week-state').textContent.includes('PUBBLICATA'));
  await page.evaluate(()=>{v68ShowPlanning('LUN');_apriSlotInput('LUN','VENDITA',0);});
  await page.locator('#sip-u1').fill('14:00');
  await page.locator('#sip-time-apply').click();
  await page.waitForFunction(()=>document.getElementById('v63-week-state').textContent.includes('MODIFICATA'),null,{timeout:500});
  assert.equal(await page.evaluate(()=>performance.timeOrigin),date);
  console.log('PASS browser82/1: Valida, Pubblica, modifica in griglia, MODIFICATA entro 500 ms senza reload');

  const pick=async(mode)=>{
   await page.evaluate(()=>{
    D.last_solver_input_id='solver-test-82';D.last_solver_input_week=D.week_start;GOPV96Runs.register(D,{solver_input_id:'solver-test-82',week_start:D.week_start},{names:{},ids:{}});// D-121: si importa solo un calcolo creato dal programma
    const a={week_start:D.week_start,solver_input_id:'solver-test-82',solver_engine_version:'v80_COPERTURA_REPARTI',solver_status:'FEASIBLE',solver_solution_mode:'A',straordinario_per_dipendente_h:{'TEST UNO':0.5},turni:{LUN:[{nome:'TEST UNO',gruppo:'VENDITA',tipo:'riposo'}]}};
    _schImportUnificato({week_start:D.week_start,solver_input_id:'solver-test-82',soluzioni:{A:a}});
   });
   await page.getByRole('button',{name:/Applica A/}).click();
   const panel=page.getByRole('dialog',{name:'Come vuoi importare l’orario?'});
   await panel.waitFor({state:'visible'});
   assert.match(await panel.textContent(),/celle orarie/);
   const saved=page.waitForResponse(r=>r.url().endsWith('/api/state/save')&&r.request().postDataJSON()?.reason==='import_solver'&&r.ok());
   await panel.getByRole('button',{name:mode,exact:true}).click();
   const res=await saved;
   const persisted=JSON.parse(res.request().postDataJSON().payload);
   assert.equal(persisted.last_solver_import_v70.week_start,persisted.week_start);
   assert.equal(persisted.last_solver_import_v70.status,'FEASIBLE');
   assert.equal(persisted.last_solver_import_v70.mode,'A');
   assert.deepEqual(persisted.last_solver_import_v70.overtime_per_employee,{'TEST UNO':0.5});
   await panel.waitFor({state:'detached'});
   await page.waitForFunction(()=>D.last_solver_import_v70?.status==='FEASIBLE');
  };
  try{await pick('Conserva modifiche manuali');}catch(e){console.error(await page.locator('#gopv82-toasts').allTextContents(),errors,apiTrace,await page.evaluate(()=>({st:D.last_solver_import_v70, file:D.last_solver_import_file_v711,backupui:document.getElementById('v75-save-status')?.textContent})));throw e;}
  assert.equal(await page.evaluate(()=>D.entries.LUN.find(x=>x.dipendente==='TEST UNO').u1),'14:00');
  await page.evaluate(()=>{delete D.last_solver_import_v70;});
  await pick('Sostituisci tutto');
  assert.equal(await page.evaluate(()=>D.entries.LUN.find(x=>x.dipendente==='TEST UNO').u1),'');
  console.log('PASS browser82/3: Applica A, riepilogo celle, conserva/sostituisci, esito e straordinari salvati');

  for(const width of [1440,1024,390]){
   await page.setViewportSize({width,height:900});
   for(const screen of ['v68ShowHome()',"v68ShowPlanning('LUN')","v68ShowFinal('colab')","v68ShowFinal('controls')","v68ShowPeople('db')","v68ShowPeople('ferie')","v68ShowDemand('prod')","v68ShowDemand('rules')"]){
    await page.evaluate(screen);await page.waitForTimeout(250);
    const a=await page.evaluate(()=>{
     const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);
     const dup=[...new Set(ids.filter((id,i)=>ids.indexOf(id)!==i))];
     const unresolved=[];
     for(const e of document.querySelectorAll('[onclick]')){
      if(!e.getClientRects().length)continue;
      const fn=e.getAttribute('onclick').trim().match(/^(?:return\s+)?(?:window\.)?([\w$]+)\s*\(/)?.[1];
      if(fn&&typeof window[fn]!=='function')unresolved.push(fn);
     }
     const panel=document.querySelector('#panels>.panel.on');
     return {overflow:document.documentElement.scrollWidth>innerWidth+1,dup,unresolved,primary:[...(panel?.querySelectorAll('.v68-btn.primary,.v65-btn.primary')||[])].filter(e=>e.getClientRects().length).length};
    });
    assert.deepEqual(a.dup,[],`${width}px ${screen}: ID duplicati`);
    assert.deepEqual(a.unresolved,[],`${width}px ${screen}: handler mancanti`);
    assert.equal(a.overflow,false,`${width}px ${screen}: overflow pagina`);
    assert(a.primary<=1,`${width}px ${screen}: più primari visibili`);
   }
   console.log('PASS browser82/8–9: '+width+' px, layout, handler e ID');
  }
  assert.deepEqual(errors,[]);console.log('PASS browser82: console senza errori');
 }finally{
  await browser?.close();
  if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}
  fs.rmSync(temp,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
