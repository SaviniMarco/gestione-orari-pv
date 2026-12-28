'use strict';
// D-437/D-438/D-439 (99.5.0, Marco 28/12): orari del negozio modificabili in «Prepara la settimana», turno fisso adattato da solo,
// ore perse a ferie per il part time, stesse ore nella pagina Ferie e assenze e nella stampa. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'fis-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 const n=await p.evaluate(()=>{window.GOPV_TEST_TODAY='2026-12-14';const n=Object.keys(D.turni_db).find(k=>D.turni_db[k].gruppo_presidio==='CASSA'),t=D.turni_db[n];
  Object.assign(t,{fte:36,giorni_lav_contratto:6,riposi_min:1,fless:false,off_days_fissi:[]});const A={};for(const g of ['LUN','MAR','MER','GIO','VEN','SAB'])A[g]={e1:'09:00',u1:'15:00',e2:'',u2:''};t.turni={A,B:{},C:{}};
  D.scheduler_cfg.fuori_orario_v392={pre:{gg:Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,{minuti:30,min:1}]))}};
  for(const g of Object.keys(D.entries))D.entries[g]=D.entries[g].filter(r=>r.dipendente!==n);return n;});
 const st=()=>p.evaluate(n=>{const c=GOPV94Prepare.compute(),e=c.payload.dipendenti.find(x=>x.nome===n),r=D.entries.MER.find(r=>r.dipendente===n)||{};
  return {apre:GOPVWeekAudit.effectiveConfig(D).apertura_gg?.MER||'09:00',turno:[r.e1,r.u1].filter(Boolean).join('-'),ferie:D.ferie_annuali?.['2026']?.[n]?.['2026-12-16']?.ore||0,parziale:e.ore_assenza_parziale?.MER||0,
   fisso:(c.payload.turni_esistenti?.MER||[]).filter(r=>r.nome===n).map(r=>r.e1+'-'+r.u1).join(),avvisi:c.analisi.righe.filter(x=>x.testo.startsWith(n)&&/contratto/.test(x.testo)).map(x=>x.testo)};},n);
 const ora=(i,k)=>p.locator('[data-s101-open]').nth(i).locator(`[data-s101-ora="${k}"]`);
 await go('prep');a.equal(await p.locator('[data-s101-open]').count(),7,'7 giorni con apertura e chiusura');
 a.equal(await p.locator('[data-s101="fissi"]').count(),0);
 // valore non valido: spiegato, niente cambia
 await ora(2,'a').fill('22');await ora(2,'a').press('Tab');await delay(300);a.match(await p.locator('[data-s101-operr]').innerText(),/apertura e chiusura/);a.equal((await st()).apre,'09:00');
 await ora(2,'a').fill('10');await ora(2,'a').press('Tab');await delay(1000);
 let s=await st();a.deepEqual(s,{apre:'10:00',turno:'09:30-15:00',ferie:.5,parziale:.5,fisso:'09:30-15:00',avvisi:[]});
 a.equal(await p.evaluate(()=>D.produttivita.annual86.years[2026].events['2026-12-16'].from),'10:00','stesso dato del Calendario annuale');
 const f=p.locator('[data-s101="fissi"] tbody tr');a.match(await f.innerText(),/09:00–15:00[\s\S]*09:30–15:00[\s\S]*0:30 a ferie/);
 console.log('PASS Prepara: apertura alle 10 scritta lì, turno fisso 9:30–15:00 e 30 minuti a ferie, nessuna mancanza');
 await f.getByRole('button',{name:'Gestisco a mano'}).click();await delay(700);s=await st();a.equal(s.turno,'');a.equal(s.ferie,0);
 a.match(s.avvisi[0],/MER il turno fisso \(A 09:00–15:00\) non sta nell’orario del negozio 10:00–/);
 await p.evaluate(()=>v68ShowPlanning('MER'));await p.evaluate(()=>gopvShowWeek());await delay(600);
 const c=p.locator(`[data-cell="${n}|MER"]`).first();await c.scrollIntoViewIfNeeded();await c.dblclick();await delay(300);await p.keyboard.type('10-16');await p.keyboard.press('Enter');await delay(700);
 await go('prep');s=await st();a.deepEqual([s.turno,s.ferie,s.avvisi.length],['10:00-16:00',0,0]);a.match(await f.innerText(),/10:00–16:00\s+deciso a mano/);
 console.log('PASS gestione a mano: avviso con turno e giorno, 10–16 resta e non toglie ferie');
 await f.getByRole('button',{name:/Adatta a 09:30/}).click();await delay(700);s=await st();a.deepEqual([s.turno,s.ferie],['09:30-15:00',.5]);
 // pagina Ferie e assenze e stampa: stesse ore; settimana intera = contratto
 await p.evaluate(n=>{v73SaveCalendarEvent({dipendente:n,tipo:'ferie',data_dal:'2026-12-21',data_al:'2026-12-27',stato:'approvato'});v68ShowPeople('ferie');},n);await delay(900);
 const r=p.locator('#u-cal tbody tr',{hasText:n}),v=k=>r.locator(`[data-abs-${k}]`).innerText();
 a.deepEqual([await v('gg'),await v('ferie'),await v('perm'),await v('mese'),await v('anno')],['6','36:30','','36:30','36:30']);
 const box=await r.locator('[data-abs-anno]').boundingBox();a.ok(box.x+box.width<=1366,'totali visibili a 1366');
 const st98=await p.evaluate(n=>GOPVAssenze.totali(D,n,'2026-12-01','2026-12-31'),n);a.deepEqual([st98.giorni,st98.ferie],[6,36.5],'la stampa usa la stessa somma');
 console.log('PASS Ferie e assenze: settimana intera 36 h + 0:30 a ore, 6 giornate');
 await p.evaluate(()=>gopvPrepare94());await delay(700);await p.locator('[data-s101-solito="2026-12-16"]').click();await delay(1000);s=await st();a.deepEqual([s.apre,s.turno,s.ferie],['09:00','',0]);a.equal(await p.locator('[data-s101="fissi"]').count(),0);
 console.log('PASS «Torna al solito»: orario, turno e ferie automatiche tornano come prima');
 // anche senza passare da Prepara: dalla Home il turno si adatta da solo
 await go('home');await p.evaluate(()=>GOPVUI.commit(D=>GOPVCal.setDayOpening(D,'2026-12-16',{a:'10:00',b:'20:00'})));await go('colab');await delay(900);s=await st();a.deepEqual([s.turno,s.ferie],['09:30-15:00',.5]);
 console.log('PASS adattato anche senza aprire Prepara');
 a.deepEqual(errs,[],'nessun errore JavaScript');
 await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
