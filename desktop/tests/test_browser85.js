'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{DatabaseSync}=require('node:sqlite'),{chromium}=require('playwright');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv85-ui-'));
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],week='2026-12-07';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);
let child,browser;
function db(){const h=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(h.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{h.close();}}
async function saved(pred){for(let i=0;i<100;i++){try{if(pred(db()))return;}catch{}await delay(50);}throw Error('SQLite non aggiornato');}
async function start(){fs.mkdirSync(path.join(root,'Documents'),{recursive:true});child=spawn(process.execPath,[path.resolve('app/server.js')],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root},stdio:'ignore'});for(let i=0;i<200;i++){try{const f=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV/server.json')));if(f.pid===child.pid)return 'http://127.0.0.1:'+f.port;}catch{}await delay(50);}throw Error('server non avviato');}
async function stop(){if(child&&!child.killed)await new Promise(r=>{child.once('exit',r);child.kill('SIGTERM');});}
(async()=>{let url=await start();browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(30000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());require('./_dialoghi').auto(page,'si');
await page.goto(url);await page.waitForFunction(()=>window.__GOPV_READY__===true);await page.waitForTimeout(4200);
// T-160: viste classiche rimosse. FTE budget/stima, ferie e straordinari nella scheda «Settimana» della nuova Produttività;
// ingressi della settimana nella scheda «Ingressi e obiettivi» (Settimana). Stessi percorsi di scrittura (_prod85Input, libro annuale).
await page.evaluate(({days,week})=>{
 const names=Array.from({length:12},(_,i)=>'TEST '+String(i+1).padStart(2,'0'));
 Object.assign(D,{week_start:week,week_status:'bozza',week_status_by_week:{[week]:'bozza'},entries:Object.fromEntries(days.map(g=>[g,[]])),ferie_annuali:{},richieste_ferie:[],gruppi_presidio:[{nome:'VENDITA',righe:12,vincolo_min_attivo:false}],turni_db:Object.fromEntries(names.map((n,i)=>[n,{nome:n,matricola:String(i+1),employee_id:'test-'+i,fte:40,gruppo_presidio:'VENDITA',fless:true,turni:{A:{},B:{},C:{}}}])),_dipOrdine:names});
 Object.assign(D.produttivita,{fte_bdg:8.6,fte_cons:9.75,presidio_min:2,ferie_ore_sett:0,strao_bdg:0,curva_ingressi:{},orari_apertura_gg:{}});D.scheduler_cfg.presidio_min_default=2;// minimo unico (D-21)
 D.scheduler_cfg.chiuso_gg={};
 document.getElementById('wkstart').value=week;updateWkLbl();setMod();v68ShowDemand('prod');
},{days,week});
const SEL={fte_bdg:'[data-week-field="budget.fte"]',ferie_ore_sett:'[data-week-field="budget.vacation"]',strao_bdg:'[data-week-field="budget.overtime"]',fte_cons:'[data-prod-field="fte_cons"]'};
const tab=async(pg,k,day)=>{if(!await pg.locator('#p-prod.on').count())await pg.evaluate(()=>v68ShowDemand('prod'));await pg.locator('#p-prod .ui90').waitFor();await pg.locator(`#p-prod .ui90 [data-u="tab"][data-k="${k}"]`).click();if(day)await pg.locator(`#p-prod .ui90 [data-u="day"][data-k="${day}"]`).click();await pg.waitForTimeout(60);};
// UX-02: budget della settimana (FTE, ferie, straordinari) nel Calendario annuale, vista Settimana; FTE consuntivo resta in Budget e produttività.
const BUD=k=>k!=='fte_cons',openCal=()=>page.evaluate(()=>gopvOpenCalendar({view:'settimana',tab:'budget'}));
const f=k=>page.locator((BUD(k)?'#p-cal330.on ':'#p-prod.on .ui90 ')+SEL[k]),cell=(g,h)=>page.locator('#p-prod .ui90 input[data-g="'+g+'"][data-ora="'+h+'"]');
await tab(page,'week');
const state=()=>page.evaluate(()=>_prod85With(()=>({b:calcOreDispo(),c:calcOreDispoConsuntivo(),sumB:GG.reduce((s,g,i)=>s+calcOreBdgGiorno(i),0),sumC:GG.reduce((s,g,i)=>s+calcOreBdgGiornoStimaConsuntivo(i),0),slot:calcPresidioOraGiorno(0,9),slotC:calcPresidioOraGiornoStimaCons(0,9),raw:D.produttivita})));
const edit=async(k,v)=>{if(!await f(k).count()){if(BUD(k))await openCal();else{await page.evaluate(()=>v68ShowDemand('prod'));await tab(page,'week');}}const el=f(k);await el.fill(v);await el.press('Tab');await page.waitForTimeout(80);};
for(const k of ['fte_bdg','fte_cons'])for(const [a,b,n] of [['8,6','8.6',8.6],['9,75','9.75',9.75]]){await edit(k,a);assert.equal((await state()).raw[k],n);const x=await state();await edit(k,b);const y=await state();close(x.b,y.b);close(x.c,y.c);assert.equal(await f(k).inputValue(),n.toFixed(2).replace('.',','));}
console.log('PASS UI: entrambi gli FTE, 8,6/8.6 e 9,75/9.75, formato italiano');
await edit('fte_bdg','8,6');await edit('fte_cons','9,75');await edit('ferie_ore_sett','1,25');await edit('strao_bdg','0,5');
const paste=async(el,t)=>el.evaluate((e,t)=>{e.focus();const c=new DataTransfer();c.setData('text/plain',t);e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:c,bubbles:true,cancelable:true}));},t);
await paste(f('fte_bdg'),'8,6\r\n');assert.equal((await state()).raw.fte_bdg,8.6);
await tab(page,'traffic','*');
await paste(cell('LUN','10:00'),'954\t942\t752\t484\t674\t1.420\t1.518');
await saved(d=>d.produttivita.curva_ingressi.SAB['10:00']===1420&&d.produttivita.curva_ingressi.DOM['10:00']===1518);
assert.equal(days.reduce((n,g)=>n+db().produttivita.curva_ingressi[g]['10:00'],0),6744);
await cell('SAB','10:00').fill('1.420');await cell('SAB','10:00').press('Tab');assert.equal(await cell('SAB','10:00').inputValue(),'1420');
console.log('PASS Excel italiano: 1.420 e 1.518, totale riga 6744 verificato in SQLite');
const matrix=Array.from({length:12},(_,i)=>days.map((g,j)=>String(10+i+j)).join('\t')).join('\r\n');
await paste(cell('LUN','09:00'),matrix);await page.waitForTimeout(180);
const lastOpen=await page.evaluate(()=>{const o=GOPV86UI.open('DOM');return o?String(Math.floor((o[1]-1)/60)).padStart(2,'0')+':00':null;});if(lastOpen&&lastOpen<='20:00')assert.equal(await cell('DOM',lastOpen).inputValue(),String(10+(+lastOpen.slice(0,2)-9)+6));const first=await state();close(first.b,343.25);close(first.c,390);close(first.sumB,first.b);close(first.sumC,first.c);
assert.equal(first.raw.curva_ingressi.SAB['20:00'],26);if(lastOpen<'20:00')assert.equal(first.raw.curva_ingressi.DOM['20:00'],undefined,'D-404: a negozio chiuso il valore incollato non si salva di nascosto');
const graph=()=>page.evaluate(()=>JSON.stringify(GOPV86UI.slotTable('LUN')));const oldGraph=await graph();
await cell('LUN','09:00').fill('80,5');await page.waitForTimeout(200);
const next=await state();assert(next.slot>first.slot);assert(next.slotC>first.slotC);assert.equal(next.raw.curva_ingressi.LUN['09:00'],80.5);close(next.sumB,next.b);close(next.sumC,next.c);
assert.notEqual(await graph(),oldGraph,'confronto per fascia (grafico e tabella) aggiornato');
await tab(page,'traffic','LUN');await page.locator('#u-c100-chart, #u-prod-chart').first().waitFor();/* v96: grafico della curva (GOPV100UI.chartCard) */assert.match(await page.locator('#u-slots tbody tr').first().innerText(),/,/);
await page.evaluate(()=>GOPVUI.rerender());close((await state()).slot,next.slot);await tab(page,'traffic','*');
await paste(cell('LUN','09:00'),'invalid\t55');assert.equal((await state()).raw.curva_ingressi.LUN['09:00'],80.5);
await paste(cell('LUN','09:00'),'\t0');assert.equal((await state()).raw.curva_ingressi.LUN['09:00'],null);assert.equal((await state()).raw.curva_ingressi.MAR['09:00'],0);assert.match(await page.evaluate(()=>_prod85Feedback()),/senza ingressi/);
await paste(cell('LUN','09:00'),'80,5\t11');await saved(d=>d.produttivita.curva_ingressi?.LUN?.['09:00']===80.5&&d.produttivita.fte_bdg===8.6&&d.produttivita.fte_cons===9.75);
console.log('PASS UI/SQLite: Excel 84 celle, modifica singola automatica, grafico e due presidi, ridisegno, invalidi atomici, vuoto distinto da zero, ore 343,25/390 conservate');
await openCal();await f('fte_bdg').focus();await f('fte_bdg').fill('9,75');await f('fte_bdg').fill('8,6');await f('fte_bdg').fill('9,75');await page.waitForTimeout(150);assert(await f('fte_bdg').evaluate(e=>document.activeElement===e));await f('fte_bdg').press('Tab');await saved(d=>d.produttivita.fte_bdg===9.75);
console.log('PASS UI: modifiche rapide, focus preservato, ultimo valore salvato');
await edit('fte_bdg','9,5');await page.locator('#gopv-top-undo').click();await page.waitForTimeout(150);assert.equal((await state()).raw.fte_bdg,9.75);await page.locator('#gopv-top-redo').click();await page.waitForTimeout(150);assert.equal((await state()).raw.fte_bdg,9.5);await edit('fte_bdg','9,75');
// Il guasto simulato deve partire da un dato già salvato: senza questa attesa il salvataggio automatico (con ritardo)
// può unire 9,75 e la modifica successiva, e il test confrontava SQLite con un valore mai scritto.
await saved(d=>d.produttivita.fte_bdg===9.75);
console.log('PASS UI: annulla e ripeti aggiornano il dato e la vista');
let badSave=false;await page.route('**/api/state/save',async route=>{badSave=true;await route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Guasto disco simulato'})});});
await edit('fte_bdg','9,5');await page.waitForFunction(()=>document.getElementById('v75-save-status')?.classList.contains('error')&&document.getElementById('gopv-top-save')?.classList.contains('error'));assert(badSave);assert.equal(db().produttivita.fte_bdg,9.75);await page.unroute('**/api/state/save');await edit('fte_bdg','9,7');await saved(d=>d.produttivita.fte_bdg===9.7);await edit('fte_bdg','9,75');
console.log('PASS UI/SQLite: errore salvataggio visibile, dato precedente preservato e successivo salvataggio riuscito');
await page.locator('#gopv-top-date').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'));},'2026-12-14');/* UX-05: data nascosta, selettore unico */await page.waitForTimeout(200);
await page.evaluate(()=>v68ShowDemand('prod'));await edit('fte_bdg','7,25');await tab(page,'traffic','*');await paste(cell('LUN','09:00'),'999');
await page.locator('#gopv-top-date').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('change'));},week);/* UX-05: data nascosta, selettore unico */await page.waitForTimeout(250);
assert.equal((await state()).raw.fte_bdg,9.75);assert.equal((await state()).raw.curva_ingressi.LUN['09:00'],80.5);
await saved(d=>d.week_start===week&&d.week_archive['2026-12-14']?.productivity85?.fte_bdg===7.25);
await page.close();await stop();url=await start();const reopened=await browser.newPage();reopened.on('pageerror',e=>errors.push(e.message));await reopened.goto(url);await reopened.waitForFunction(()=>window.__GOPV_READY__===true);await reopened.waitForTimeout(4200);await reopened.evaluate(()=>v68ShowDemand('prod'));await tab(reopened,'week');
await reopened.evaluate(()=>gopvOpenCalendar({view:'settimana',tab:'budget'}));assert.equal(await reopened.locator('#p-cal330.on '+SEL.fte_bdg).inputValue(),'9,75');await tab(reopened,'traffic','*');assert.match(await reopened.locator('#p-prod .ui90 [data-g="LUN"][data-ora="09:00"]').inputValue(),/^80,50?$/);assert.equal(db().week_archive['2026-12-14'].productivity85.curva_ingressi.LUN['09:00'],999);
assert.deepEqual(errors,[]);
console.log('PASS UI/SQLite: cambio settimana, ritorno, arresto e riavvio server, storico differenziato, nessun pageerror');
await tab(reopened,'week');await reopened.locator('#p-prod .ui90 [data-u="fteauto"]').click();
assert.equal(await reopened.evaluate(()=>D.produttivita.fte_cons),12);
// D-407: il massimo di ore in cassa si vede solo per chi è abilitato a un reparto cassa
await reopened.evaluate(()=>{D.gruppi_presidio=D.gruppi_presidio||[];if(!D.gruppi_presidio.some(g=>g.nome==='CASSA'))D.gruppi_presidio.push({nome:'CASSA',min_persone:0,solo_cassa:true});D.turni_db['TEST 01'].reparti_abilitati=['CASSA'];});
await reopened.evaluate(()=>v68ShowPeople('db'));
await reopened.evaluate(()=>openDip('TEST 01'));// D-390: apre la scheda della pagina, non la vecchia finestra
assert.equal(await reopened.locator('#mbgDip.open').count(),0);
await reopened.evaluate(()=>document.querySelectorAll('#p-db [data-sec]').forEach(d=>{d.open=true;}));
const pf=async(sel,v)=>{const l=reopened.locator('#p-db '+sel);await l.fill(v);await l.dispatchEvent('change');await reopened.waitForTimeout(150);};
await pf('[data-f="ore_cassa_max_sett"]','7,5');await pf('[data-f="fte"]','37,5');
await reopened.locator('#p-db [data-f="wk_disponibile"]').uncheck();await reopened.locator('#p-db [data-off="MAR"]').check();
await reopened.evaluate(()=>v68ShowDemand('prod'));await tab(reopened,'week');assert.equal(await reopened.evaluate(()=>D.produttivita.fte_cons??_fteConsPresidioAttivo()),11.9375);assert.match(await reopened.locator('#p-prod .ui90 '+SEL.fte_cons).inputValue(),/^11,9/);
await saved(d=>d.turni_db['TEST 01'].ore_cassa_max_sett===7.5&&d.turni_db['TEST 01'].fte===37.5&&d.turni_db['TEST 01'].wk_disponibile===false&&d.turni_db['TEST 01'].off_days_fissi.includes('MAR'));
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(1,9)),11);
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(5,9)),11);
assert.deepEqual(errors,[]);
console.log('PASS UI/SQLite: contratto 37,5 h, riposo fisso, indisponibilità weekend e FTE da DB aggiornato a 11,9375');
const beforeAbs=await reopened.evaluate(()=>calcOreDispoConsuntivo());
await reopened.evaluate(()=>v73OpenManagerEvent('ferie'));
await reopened.locator('#v73-e-name').selectOption('TEST 02');
await reopened.locator('#v73-e-from').fill(week);await reopened.locator('#v73-e-to').fill(week);
await reopened.locator('#v73-e-hours').fill('7,5');
await reopened.locator('#v73-event-modal').getByRole('button',{name:'Salva'}).click();
await reopened.waitForFunction(()=>!document.getElementById('v73-event-modal'));
await saved(d=>d.ferie_annuali?.['2026']?.['TEST 02']?.[week]?.ore===7.5);
close(await reopened.evaluate(()=>calcOreDispoConsuntivo()),beforeAbs-8);// D-437: una giornata vale contratto ÷ giorni (40 ÷ 5), come nelle ore dovute, anche se nel modulo è scritto 7,5
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(0,9)),11);
await reopened.evaluate(()=>v73OpenManagerEvent('permesso_ore'));
await reopened.locator('#v73-e-name').selectOption('TEST 03');
await reopened.locator('#v73-e-from').fill(week);await reopened.locator('#v73-e-to').fill(week);
await reopened.locator('#v73-e-start').fill('10:00');await reopened.locator('#v73-e-end').fill('11:30');
await reopened.locator('#v73-event-modal').getByRole('button',{name:'Salva'}).click();
await reopened.waitForFunction(()=>!document.getElementById('v73-event-modal'));
close(await reopened.evaluate(()=>calcOreDispoConsuntivo()),beforeAbs-9.5);
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(0,9)),11);
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(0,10)),10);
assert.equal(await reopened.evaluate(()=>_maxTestePresidioDisponibili(0,12)),11);
await saved(d=>d.ferie_annuali?.['2026']?.['TEST 03']?.[week]?.ore===1.5);
assert.deepEqual(errors,[]);
console.log('PASS UI/SQLite: ferie 7,5 h e permesso 1,5 h in calendario su orario non compilato, ore stimate e cap ricalcolati senza doppia detrazione');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();await stop();fs.rmSync(root,{recursive:true,force:true});});
