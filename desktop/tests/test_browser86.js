'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{chromium}=require('playwright'),{DatabaseSync}=require('node:sqlite');
const Zip=require('../app/jszip.min'),X=require('../app/workbook86'),P=require('../app/productivity86');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv86-test-'));
fs.mkdirSync(path.join(root,'Documents'));
const h=spawn(process.execPath,['app/server.js'],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root,HOME:root},stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const y=2026,week='2026-12-28',next='2027-01-04';
let browser,info;
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred){for(let i=0;i<80;i++){try{if(pred(stored()))return;}catch{}await wait(100);}throw Error('Dato non persistito in SQLite');}
(async()=>{
 for(let i=0;i<150;i++){try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));break;}catch{}await wait(50);}
 a.ok(info);
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox']});
 const ctx=await browser.newContext({acceptDownloads:true,viewport:{width:1024,height:740}}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());require('./_dialoghi').auto(page,'si');page.setDefaultTimeout(60000);  // CircleCI (2 vCPU condivise): l'import annuale ha superato 20 s una volta
 await page.goto('http://127.0.0.1:'+info.port);await page.waitForFunction(()=>window.__V64_HOOKS__);await page.waitForTimeout(4300);
 await page.evaluate(w=>{
  D.codice_negozio='075';D.nome_pv='Fixture v86';D.week_start=w;D.week_status='bozza';D.week_status_by_week={[w]:'bozza'};
  D.entries=Object.fromEntries(GG.map(g=>[g,[]]));
  D.turni_db=Object.fromEntries(Array.from({length:11},(_,i)=>['TEST '+i,{nome:'TEST '+i,matricola:String(i),fte:i===10?0:40,fless:true,wk_disponibile:true,gruppo_presidio:'VENDITA'}]));
  D.gruppi_presidio=[{nome:'VENDITA',righe:11,vincolo_min_attivo:false}];D.ferie_annuali={};D.richieste_ferie=[];D.produttivita.presidio_min=2;D.scheduler_cfg.presidio_min_default=2;D.produttivita.orari_apertura_gg={};D.scheduler_cfg.chiuso_gg={};
  document.getElementById('wkstart').value=w;setMod();v68ShowDemand('prod');
 },week);
 await page.locator('#p-prod.on .ui90').waitFor();
 // UI 90: le viste Settimana / Ingressi / Archivio sono schede della nuova pagina Produttività (stessi campi e percorsi di scrittura).
 const go=async key=>page.getByRole('tab',{name:{week:'Settimana',traffic:'Ingressi e obiettivi',archive:'Archivio annuale ed Excel'}[key],exact:true}).click();
 a.equal(await page.locator('#p-prod .ui90 [data-week-field="actual.fte"]').isVisible(),true);await go('archive');
 a.equal(await page.locator('#p-prod .ui90 [data-week-field="actual.fte"]').isVisible(),false);
 const calendar=page.getByRole('button',{name:'Configura calendario commerciale'});
 await calendar.click();await page.locator('dialog.p86-dialog select').selectOption('march');await page.locator('dialog.p86-dialog').getByRole('button',{name:'Applica'}).click();
 await page.waitForFunction(()=>D.produttivita.annual86?.calendarMode==='march');
 const fiscal=await page.evaluate(()=>GOPV86UI.dataTables(2026,false).Budget.find(r=>r[1]==='2026-11-23'));
 a.equal(fiscal[0],39);
 await calendar.click();await page.locator('dialog.p86-dialog select').selectOption('iso');await page.locator('dialog.p86-dialog').getByRole('button',{name:'Applica'}).click();
 await page.waitForFunction(()=>D.produttivita.annual86?.calendarMode==='iso');
 console.log('PASS browser: calendario configurabile, 23–29 novembre 2026 = WK39 con partenza marzo');

 await go("week");
 const f=(section,key)=>page.locator(`#p-prod .ui90 [data-week-field="${section}.${key}"]`);
 await f('actual','fte').fill('0');await f('actual','fte').press('Tab');
 a.equal(await page.evaluate(()=>calcOreDispoConsuntivo()),0);await saved(d=>P.week(d.produttivita.annual86,week).actual.fte===0);
 a.equal(await page.evaluate(()=>_maxTestePresidioDisponibili(0,9)),10);
 await page.evaluate(w=>{D.ferie_annuali[2026]={'TEST 0':{[w]:{tipo:'ferie',ore:8,stato:'approvato'}}};setMod();},week);
 a.equal(await page.evaluate(()=>_maxTestePresidioDisponibili(0,9)),9);
 console.log('PASS browser: FTE ufficiale 0 scritto in SQLite; 10 persone con un contratto zero, 9 dopo ferie');
 await go('archive');
 const dl=page.waitForEvent('download').catch(()=>null);await page.getByRole('button',{name:'Modello solo produttività'}).click();await page.waitForTimeout(300);const download=await dl;a.ok(download,await page.locator('#p86-msg').textContent());
 const xlsx=await download.path();a.ok(xlsx);const zip=await Zip.loadAsync(fs.readFileSync(xlsx));
 a.match(await zip.file('xl/worksheets/sheet3.xml').async('string'),/2026-12-28/);
 if(process.env.GOPV_TEST_PYTHON){
  const copy=path.join(root,'Openpyxl.xlsx');
  require('node:child_process').execFileSync(process.env.GOPV_TEST_PYTHON,['-c','import openpyxl,sys\nw=openpyxl.load_workbook(open(sys.argv[1],"rb")); assert w["Budget"].protection.sheet and not w["Budget"]["E54"].protection.locked; w.save(sys.argv[2])',xlsx,copy]);
  const result=await page.evaluate(async b=>{const wb=await GOPVXlsx86.read(Uint8Array.from(atob(b),c=>c.charCodeAt(0)));return wb.Budget.at(-1).slice(0,4);},fs.readFileSync(copy).toString('base64'));
  a.deepEqual(result,[53,week,'2027-01-03',12]);console.log('PASS round-trip tramite OpenPyXL, WK53 e protezione delle celle');
 }

 const plain=await page.evaluate(y=>GOPV86UI.dataTables(y,false),y);
 const budget=plain.Budget.find(r=>r[1]===week);budget.splice(4,4,'8,6','1,25','1.234,56',0.5);
 const actual=plain.Consuntivo.find(r=>r[1]===week);actual.splice(4,5,null,0,500,0,20);
 const profile=plain.Ingressi.find(r=>r[0]===12&&r[1]==='09:00');profile[2]=80;
 plain.Eventi[1]=[week,'Apertura straordinaria',0,'09:30','19:00','test durata'];
 const payload=await X.write(plain,Zip,'nodebuffer'),upload=page.getByLabel('Importa Excel annuale');
 await upload.setInputFiles({name:'Annuale.xlsx',buffer:payload,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 await page.getByRole('heading',{name:'Anteprima Excel · 2026'}).waitFor();
 // run-ci 98.6.0: su CPU lenta il backup cadeva mentre i livelli storici riscrivono la marca di versione (branding74, 7,2 s
 // dopo l'avvio) e l'import si fermava su «dati cambiati». Qui la riscrittura avviene sempre durante il backup.
 await page.route('**/api/backup/create',async r=>{await page.evaluate(()=>{D._app_version='marca riscritta durante il backup';});await r.continue();});
 await page.getByRole('button',{name:'Conferma importazione'}).click();
 await page.waitForFunction(()=>/Importate|cambiati/.test(document.getElementById('p86-msg')?.textContent||''));
 a.match(await page.evaluate(()=>document.getElementById('p86-msg').textContent),/Importate/,'una marca di versione riscritta durante il backup non blocca l\'import');
 await page.unroute('**/api/backup/create');
 const now=await page.evaluate(()=>({b:calcOreDispo(),c:calcOreDispoConsuntivo(),traffic:D.produttivita.curva_ingressi.LUN['09:00'],start:GOPVWeekAudit.effectiveConfig(D).apertura_gg.LUN}));
 a.equal(now.b,343.25);a.equal(now.c,0);a.equal(now.traffic,40);a.equal(now.start,'09:30');
 await saved(d=>P.week(d.produttivita.annual86,week).budget.sales===1234.56);
 console.log('PASS browser: download XLSX, anteprima, backup, import e SQLite; fascia 09:00→09:30 conserva la quota traffico');
 const dump=await page.evaluate(()=>GOPV86UI.dataTables(2026,true));a.equal(dump.Budget.find(r=>r[1]===week)[6],1234.56);
 const file2=await X.write(dump,Zip,'nodebuffer');await upload.setInputFiles({name:'Export.xlsx',buffer:file2,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 await page.waitForFunction(()=>document.getElementById('p86-msg')?.textContent.includes('Nessuna variazione'));
 await page.getByRole('button',{name:'Annulla ultima importazione'}).click();
 await saved(d=>!P.week(d.produttivita.annual86,week).budget&&P.week(d.produttivita.annual86,week).actual.fte===0).catch(async e=>{console.error(await page.locator('#p86-msg').textContent(),P.week(stored().produttivita.annual86,week),await page.evaluate(()=>GOPV86.book(D.produttivita).lastImport?.changes));throw e;});
 a.equal(await page.evaluate(()=>GOPV86UI.open('LUN')[0]),540);a.equal(await page.evaluate(()=>D.produttivita.curva_ingressi.LUN?.['09:00']??null),null);
 console.log('PASS browser: reimportazione invariata, annulla ultima importazione senza perdere lo zero preesistente');
 // UX-02: budget della settimana nel Calendario annuale (vista Settimana).
 await page.evaluate(()=>gopvOpenCalendar({view:'settimana',tab:'budget'}));{const c=page.locator('#p-cal330.on [data-week-field="budget.fte"]');await c.fill('8,6');await c.press('Tab');}
 await page.evaluate(()=>v68ShowDemand('prod'));await page.locator('#p-prod.on .ui90').waitFor();await go('traffic');await page.locator('#p-prod .ui90 input[data-g="LUN"][data-ora="09:00"]').fill('77');await page.locator('#p-prod .ui90 input[data-g="LUN"][data-ora="09:00"]').blur();
 await page.evaluate(to=>{
  D.week_archive[to]={status:'bozza',entries:Object.fromEntries(GG.map(g=>[g,[]]))};
  const b=GOPV86.book(D.produttivita);GOPV86.apply(b,2027,[{path:['weeks',to,'budget','fte'],value:7.25},{path:['weeks',to,'actual','fte'],value:4.25}], 'Fixture');
  const box=document.createElement('div');box.className='mbg';box.innerHTML='<input id="cp-data" type="date"><input id="cp-note" type="checkbox" checked><button>Test copia</button>';document.body.append(box);box.querySelector('input').value=to;
  eseguiCopiaSett(box.querySelector('button'));
 },next);
 await page.waitForFunction(w=>D.week_start===w,next);
 a.equal(await page.evaluate(()=>D.produttivita.fte_bdg),7.25);a.equal(await page.evaluate(()=>GOPV86.week(GOPV86.book(D.produttivita),D.week_start).actual.fte),4.25);
 a.notEqual(await page.evaluate(()=>D.produttivita.curva_ingressi.LUN?.['09:00']),77);
 await saved(d=>d.week_start===next&&d.produttivita.annual86.overrides[week].ingress.LUN['09:00']===77);
 console.log('PASS browser: copia note senza ingressi, budget e consuntivo destinazione intatti, origine in SQLite');
 await page.reload();await page.waitForFunction(()=>window.__V64_HOOKS__);
 a.equal(await page.evaluate(()=>D.produttivita.fte_bdg),7.25);
 a.deepEqual(errors,[]);
 console.log('PASS browser: riapertura e console senza errori JavaScript');
 await page.waitForTimeout(4300);
 const unchanged=await page.evaluate(()=>JSON.stringify(D.entries));
 const id='solver-2027-01-04-test86';
 await page.evaluate(id=>{const x=(D.ui_v66??={}).solver_by_week??={};x[D.week_start]={input_id:id,identity_map:{names:{P00001:'TEST 1'}}};},id);
 const makeResult=(rows,extra={})=>({week_start:next,solver_input_id:id,solver_engine_version:'v80_COPERTURA_REPARTI',turni:{LUN:rows},...extra});
 async function rejected(name,bytes,regex){
  await page.evaluate(()=>v66ImportColabResult());
  await page.locator('#v711-solver-native-input').setInputFiles({name,buffer:Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes),mimeType:name.endsWith('.zip')?'application/zip':'application/json'});
  await page.locator('#gopv82-toasts').getByText(regex).waitFor();
  a.equal(await page.evaluate(()=>JSON.stringify(D.entries)),unchanged);
 }
 const badZip=new Zip();badZip.file('pianificazione_unificata.json','{"soluzioni":');
 await rejected('Troncato.zip',await badZip.generateAsync({type:'nodebuffer'}),/troncato o corrotto/);
 const missingZip=new Zip();missingZip.file('altro.json','{}');
 await rejected('Senza.json.zip',await missingZip.generateAsync({type:'nodebuffer'}),/manca pianificazione_unificata/);
 const rows=[{nome:'P00001',e1:'10:00',u1:'12:00'},{nome:'P99999',e1:'10:00',u1:'12:00'}];
 await rejected('Alias.json',JSON.stringify(makeResult(rows)),/dipendente sconosciuto o un alias/);
 await rejected('Altro_calcolo.json',JSON.stringify(makeResult(rows.slice(0,1),{solver_input_id:'solver-altro'})),/appartiene a un calcolo che non risulta creato|appartiene a un altro calcolo/);// D-121: un calcolo non registrato è respinto dal registro
 await rejected('Altra_settimana.json',JSON.stringify(makeResult(rows.slice(0,1),{week_start:'2027-01-11'})),/risultato della settimana/);
 await rejected('Altro_motore.json',JSON.stringify(makeResult(rows.slice(0,1),{solver_engine_version:'VECCHIO'})),/motore non compatibile/);
 console.log('PASS browser: ZIP/JSON troncato, ZIP incompleto, alias, ID, settimana e motore errati; turni invariati');

 for(const [label,n] of [['profilo Forlì',13],['profilo Ravenna',27]]){
  const res=await page.evaluate(n=>{
   const groups=['CASSA','TESSILE','CALZATURE',...(n>20?['WEB','MAGAZZINO']:[])];
   const list=Array.from({length:n},(_,i)=>'SINT '+i);
   D.gruppi_presidio=groups.map(nome=>({nome,righe:10}));D.entries=Object.fromEntries(GG.map(g=>[g,[]]));
   D.turni_db=Object.fromEntries(list.map((name,i)=>[name,{fte:i%3===0?20:i%3===1?32:40,fless:i%8!==0,gruppo_presidio:groups[i%groups.length],off_days_fissi:i%5===0?['MAR','SAB']:[],chiavi_apertura:i<6,chiavi_chiusura:i<6,turni:{A:{LUN:{e1:'09:00',u1:'13:00'}},B:{LUN:{e1:'09:00',u1:'13:00'}},C:{LUN:{e1:'09:00',u1:'13:00'}}}}]));
   D.ferie_annuali={2027:{'SINT 1':{[D.week_start]:{tipo:'ferie',ore:5,stato:'approvato'}},'SINT 2':{[D.week_start]:{tipo:'permesso_ore',ore:2,stato:'approvato',fasce_orarie:[{dal:'10:00',al:'12:00'}]}}}};
   return _prod85With(()=>{const r=_prod85Allocation(1200,2,true),ss=_prod85Slots();return {num:ss.length, cap:ss.every(x=>r.values[x.key]<=x.cap+1e-8),left:1200-r.distributed,history:!!D.week_archive['2026-12-28']};});
  },n);
  a.ok(res.num>0&&res.cap&&res.left>0&&res.history);
  console.log('PASS fixture sintetica '+label+' · '+n+' persone, contratti misti, reparti, chiavi, riposi, ferie, permessi, storico');
 }

 const result=await page.evaluate(()=>{
  const store=GOPV86.book(D.produttivita),yr=GOPV86.year(D.week_start,store.calendarMode),ws=GOPV86.weeks(yr,store.calendarMode);
  store.years[yr]={weeks:{[ws[0].start]:{budget:{sales:10000},actual:{sales:11000}},[ws[1].start]:{budget:{sales:10000}}},events:{},traffic:{}};
  v68ShowDemand('prod');document.querySelector('#p86-year').value=yr;
  const sel=document.querySelector('#p86-period');sel.value='ytd';sel.dispatchEvent(new Event('change',{bubbles:true}));
  return {screen:document.querySelector('#p86-summary').textContent,row:GOPV86UI.dataTables(yr,true,true).Riepilogo[1]};
 });
 a.match(result.screen,/1.000 · 10%/);a.equal(result.row[17],1000);a.equal(result.row[18],10);a.equal(result.row[19],1);
 console.log('PASS browser: progressivo a video e dati del riepilogo Excel +1.000 € / +10%, 1 settimana comparabile');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();if(h.exitCode===null){h.kill('SIGTERM');await new Promise(r=>h.once('exit',r));}fs.rmSync(root,{recursive:true,force:true});});
