'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), A=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process'), {chromium}=require('playwright'),Zip=require('../app/jszip.min');
const {headers}=require('../app/people82');
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const W='2030-01-07';
const delta=(hours)=>Math.round(hours*60);
const fixtures=[
 {code:'X201',name:'Emporio della Darsena',depts:['Vendita','Magazzino'],open:[0,1,2,3,4],end:'13:00',min:2,people:[
  {id:'00031',first:'Noè',last:'Riva',h:20,n:5,g:0},
  {id:'R-052',first:'Iris',last:'Costa',h:20,n:5,g:1,keys:true}]},
 {code:'Y302',name:'Atelier Colline',depts:['Laboratorio'],open:[0,5],end:'12:45',min:1,people:[
  {id:'PT002',first:'Lía',last:'Martínez',h:7.5,n:2,g:0,fixed:true,off:[1,4],keys:true}]},// RC-01: unica persona, apre e chiude (prima passava solo perché senza chiavi il controllo saltava)
 {code:'Q410',name:'Laboratorio della Torre',depts:['Servizio'],open:[0,1,2,3,4],end:'18:00',min:1,people:[
  {id:'FT001',first:'Ada',last:'Verdi',h:40,n:5,g:0,fixed:true,off:[5,6],shift:['09:00','13:00','14:00','18:00'],keys:true},// RC-01: apre e chiude
  {id:'PT001',first:'Samir',last:'Neri',h:15,n:5,g:0,fixed:true,off:[5,6],shift:['12:00','15:00','','']}]},
 {code:'Z403',name:'Punto del Parco',depts:['Bottega'],open:[0,1,2,3,4,5],end:'13:00',min:2,people:[
  {id:'Z190',first:'Enea',last:'Greco',h:24,n:6,g:0}],partial:true}
];
const engine="from pathlib import Path\nimport importlib.util,json,sys\np=next(Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('engine',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)\nd=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'));d['config']['tempo_max_a_s']=12\nr=m.run_scheduler(d);Path(sys.argv[2]).write_text(json.dumps(r,ensure_ascii=False),encoding='utf-8')";
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function sheet(rows){
 function col(i){return i<26?String.fromCharCode(65+i):'A'+col(i-26);}
 return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+
 rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>v===''?'':'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t>'+esc(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>';
}
async function workbook(f){
 const zip=await Zip.loadAsync(fs.readFileSync('app/Modello_Dipendenti.xlsx')),turni=[];
 const people=f.people.map(p=>{
  if(p.fixed)for(const s of (f.code==='Y302'?['A']:f.code==='Q410'?['A','B']:['A','B','C']))for(const n of f.open)turni.push([p.id,s,days[n],...(p.shift||['09:00',f.end,'',''])]);
  const values={Matricola:p.id,Cognome:p.last,Nome:p.first,'Ore settimanali':String(p.h).replace('.',','),Reparto:f.depts[p.g],'Tipo orario':p.fixed?'Fisso':'Flessibile','Chiavi apertura':p.keys?'Sì':'No','Chiavi chiusura':p.keys?'Sì':'No','Disponibile weekend':'Sì','Giorni di lavoro':p.n,'Riposi minimi':7-p.n,'Riposi consecutivi':'No','Chiusura come riposo':'Sì'};
  for(const n of p.off||[])values['Riposo '+days[n]]='Sì';
  return headers.people.map(h=>values[h]??'');
 });
 // Il modello ha anche i fogli dei reparti (anagrafica98): i fogli si trovano per nome, non per posizione.
 const rels=await zip.file('xl/_rels/workbook.xml.rels').async('string'),wbx=await zip.file('xl/workbook.xml').async('string');
 const target=name=>{const id=new RegExp('name="'+name+'"[^>]*r:id="([^"]+)"').exec(wbx)[1],t=new RegExp('Id="'+id+'"[^>]*Target="([^"]+)"').exec(rels)?.[1]||new RegExp('Target="([^"]+)"[^>]*Id="'+id+'"').exec(rels)[1];return t.startsWith('/')?t.slice(1):'xl/'+t;};
 zip.file(target('Dipendenti'),sheet([headers.people,...people]));
 zip.file(target('Turni ABC'),sheet([headers.shifts,...turni]));
 return zip.generateAsync({type:'nodebuffer'});
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function check(browser,f){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gopv-negozio-'));
 fs.mkdirSync(path.join(temp,'Documents'));const env={...process.env,LOCALAPPDATA:temp,USERPROFILE:temp,OneDrive:temp,OneDriveCommercial:temp};
 const srv=spawn(process.execPath,['--no-warnings','app/server.js'],{env,stdio:'inherit'});
 const ctx=await browser.newContext({acceptDownloads:true});const page=await ctx.newPage();page.setDefaultTimeout(18000);
 const alerts=[],exceptions=[];page.on('pageerror',e=>exceptions.push(e.message));page.on('dialog',d=>{alerts.push(d.message());return d.type()==='confirm'||d.type()==='beforeunload'?d.accept():d.dismiss();});require('./_dialoghi').auto(page,'si',alerts);
 try{
  let svc;
  for(let i=0;i<120&&!svc;i++){try{svc=JSON.parse(fs.readFileSync(path.join(temp,'GestioneOrariPV/server.json')));}catch{await pause(30);}}
  A(svc);
  const url='http://127.0.0.1:'+svc.port;await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__GOPV_READY__&&window.v83ApprovalReady?.()&&performance.now()>8500);
  await page.evaluate(({f,days,W})=>{
   D.codice_negozio=f.code;D.nome_pv=f.name;D.week_start=W;
   D.week_status='bozza';D.week_status_by_week={[W]:'bozza'};
   D.gruppi_presidio=f.depts.map(nome=>({nome,righe:1,vincolo_min_attivo:f.depts.length>1,min_persone:1,segue_curva_ingressi:true}));
   D.entries=Object.fromEntries(days.map(d=>[d,[]]));D.turni_db={};D._dipOrdine=[];D.ferie_annuali={};D.richieste_ferie=[];
   const r=window._v61EnsureRules();r.limiti.presidio_min_default=f.min;r.vincoli.riposi_consecutivi='off';
   const c=D.scheduler_cfg;
   c.apertura='09:00';c.chiusura=f.end;
   c.apertura_gg=Object.fromEntries(days.map(d=>[d,'09:00']));
   c.chiusura_gg=Object.fromEntries(days.map(d=>[d,f.end]));
   c.chiuso_gg=Object.fromEntries(days.map((d,i)=>[d,!f.open.includes(i)]));
   c.chiusura_policy='riposo_tutti';
   c.export_mode='libero';
   c.solver_strategy.n_workers=2;
   D.produttivita.orari_apertura_gg={};D.produttivita.presidio_min=f.min;D.scheduler_cfg.presidio_min_default=f.min;
   document.getElementById('wkstart').value=W;updateWkLbl();v68ShowPeople('db');
  },{f,days,W});
  try{await page.locator('#p-db .ui90 .u-more-actions>summary').click({timeout:5000});await page.locator('#p-db .ui90 [data-u="xls"]').click({timeout:5000});}catch(e){console.error(f.code,exceptions,await page.evaluate(()=>({tab:document.querySelector('#panels>.panel.on')?.id,tools:document.getElementById('people82-tools')?.textContent,page:document.getElementById('p-db')?.innerText?.slice(0,600)})));throw e;}
  A(await page.locator('#people82-apply').isDisabled());
  await page.locator('#people82-file').setInputFiles({name:'dipendenti.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await workbook(f)});
  try{await page.locator('#people82-apply:enabled').waitFor({timeout:3500});}catch(e){throw Error(f.code+' '+await page.locator('#people82-preview').innerText()+': '+e.message);}
  await page.locator('#people82-apply').click();
  try{await page.locator('#people82-modal').waitFor({state:'detached',timeout:5000});}catch(e){throw Error('Excel: '+await page.locator('#people82-preview').innerText());}
  const imported=await page.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
  A.equal(Object.keys(imported.turni_db).length,f.people.length);
  for(const p of f.people){
   const db=Object.values(imported.turni_db).find(x=>x.matricola===p.id);
   A(db);A.equal(db.fte,p.h);A.equal(db.giorni_lav_contratto,p.n);
   if(p.fixed){A.deepEqual(db.off_days_fissi,p.off.map(i=>days[i]));A(Object.keys(db.turni.A).length);if(['Y302','Q410'].includes(f.code))A.equal(Object.keys(db.turni.C||{}).length,0);}
  }
  // A legacy roster order can be incomplete. The payload must still include everyone.
  await page.waitForFunction(()=>performance.now()>8500);
  const workDays=await page.evaluate(()=>Object.fromEntries(Object.keys(D.turni_db).map(n=>[n,_giorniLavorativiAttesi(n)])));
  for(const p of f.people){
   const allowed=workDays[p.last+' '+p.first];
   A.equal(allowed.length,p.n);
   for(const n of p.off||[])A(!allowed.includes(days[n]));
  }
  const exp=await page.evaluate(async()=>{D._dipOrdine=[];return await _schExportJSON();});
  A(exp?.path, f.code+': '+alerts.join(' / '));
  const inp=JSON.parse(fs.readFileSync(exp.path,'utf8'));
  A.equal(inp.dipendenti.length,f.people.length);
  const mapping=await page.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map);
  const localMap=await page.evaluate(async()=>{const x=JSON.parse((await GOPVDesktop.loadState()).payload);return x.ui_v66.solver_by_week[x.week_start].identity_map;});
  A.deepEqual(localMap,mapping);
  A(inp.dipendenti.every(p=>p.giorni_lav_contratto===f.people.find(x=>x.last+' '+x.first===mapping.names[p.nome]).n));
  A(inp.dipendenti.every(p=>!p.matricola&&/^I\d{5}$/.test(p.employee_id)));
  for(const p of f.people){A(!JSON.stringify(inp).includes(p.last+' '+p.first));A(!JSON.stringify(inp).includes('"'+p.id+'"'));}

  A.match(exp.path,/Calcoli[/\\]2030-01-07[/\\]solver-.*[/\\]input\.json$/);
  const outPath=path.join(temp,'turni_output.json');
  execFileSync(process.env.GOPV_TEST_PYTHON||'python3',['-c',engine,exp.path,outPath],{timeout:30000,env:process.env});
  const out=JSON.parse(fs.readFileSync(outPath,'utf8')),cov=out.stats?._copertura;
  console.log(f.code+' risultato '+out.solver_status+', copertura '+JSON.stringify(cov));
  if(f.partial){A.equal(out.solver_status,'PARTIAL');A(cov.gap_critici>0);}
  else {A(['OPTIMAL','FEASIBLE'].includes(out.solver_status),JSON.stringify(out.mancanze));A.equal(cov.gap_critici,0);}
  const sum={};for(const rows of Object.values(out.turni||{}))for(const r of rows){
   const m=t=>{const [h,mi]=t.split(':').map(Number);return 60*h+mi;};
   for(let k=1;k<=4;k++)if(r['e'+k]&&r['u'+k])sum[r.nome]=(sum[r.nome]||0)+m(r['u'+k])-m(r['e'+k]);
  }
  if(!f.partial)for(const p of f.people)A.equal(sum[Object.keys(mapping.names).find(k=>mapping.names[k]===p.last+' '+p.first)],delta(p.h));
  const old=await page.evaluate(output=>v72ValidateSolverIdentity({...output,solver_engine_version:'motore-diverso'}),out);A.equal(old,false);
  A.equal(await page.evaluate(output=>{delete output.solver_engine_version;return v72ValidateSolverIdentity(output);},out),false);
  const choose=page.waitForEvent('filechooser');
  await page.evaluate(()=>v71ImportSolverNative());
  const picker=await choose;
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/state/save')&&r.request().postDataJSON()?.reason==='import_solver'&&r.ok());
  if(f.code==='Y302'){
   const z=new Zip();z.file('pianificazione_unificata.json',JSON.stringify({week_start:inp.week_start,solver_input_id:inp.solver_input_id,soluzioni:{A:out}}));
   await picker.setFiles({name:'risultato.zip',mimeType:'application/zip',buffer:await z.generateAsync({type:'nodebuffer'})});
   await page.getByRole('button',{name:/Applica A/}).click();
  }else await picker.setFiles(outPath);
  await saved;
  await page.waitForFunction(()=>D.last_solver_import_v70?.status);
  for(let i=0;i<50&&!fs.readdirSync(path.dirname(exp.path)).some(x=>x.startsWith('output_'));i++)await pause(100);
  A(fs.readdirSync(path.dirname(exp.path)).some(x=>x.startsWith('output_')));
  await page.evaluate(()=>v68ShowFinal('controls'));
  const audit=await page.evaluate(()=>v70AuditScheduleHard(false));
  A.equal(audit.ok,!f.partial,JSON.stringify(audit.errors.slice(0,3)));
  await page.getByRole('button',{name:'Valida',exact:true}).click();
  await page.getByRole('button',{name:'Pubblica',exact:true}).click();
  if(!f.partial)await (async()=>{for(let i=0;i<150;i++){if(await page.evaluate(async()=>{return JSON.parse((await GOPVDesktop.loadState()).payload).week_status==='pubblicata'}))return;await new Promise(r=>setTimeout(r,100));}throw new Error('Condizione SQLite non raggiunta');})();
  else A.equal(await page.evaluate(()=>D.week_status),'bozza');
  A.deepEqual(exceptions,[]);
  console.log('PASS '+f.code+' '+f.name+': Excel, SQLite, solver Python, import, archivio, '+(f.partial?'pubblicazione bloccata':'pubblicazione riuscita'));
 }catch(error){console.error(f.code,'Messaggi:',alerts,'Eccezioni:',exceptions);throw error;}finally{
  await ctx.close();if(srv.exitCode===null){const done=new Promise(r=>srv.once('exit',r));srv.kill();await done;}
  fs.rmSync(temp,{recursive:true,force:true});
 }
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
 try{for(const f of fixtures)await check(browser,f);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
