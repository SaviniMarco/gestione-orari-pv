'use strict';
// D-448 (Marco 29/12, «renderlo fluido»): a pagina ferma nessun ricalcolo; se un dato cambia l'analisi si aggiorna. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'flu-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 await p.evaluate(()=>{const C=GOPV92Coverage,o=C.dryRunPayload;window.__n=0;C.dryRunPayload=function(){window.__n++;return o.apply(this,arguments);};});
 const n=()=>p.evaluate(()=>window.__n);
 await go('prep');await delay(3000);const n0=await n();a.ok(n0>=1,'la prima volta calcola');await delay(6500);a.equal(await n(),n0,'pagina ferma: nessun ricalcolo');
 console.log('PASS Prepara ferma: nessun ricalcolo in 6 secondi e mezzo');
 // un dato cambia senza passare da setMod: entro due secondi e mezzo l'analisi e la pagina si aggiornano, come prima
 const att=await p.evaluate(()=>{GOPV95Presidi.ensureAll(D);for(const g of ['LUN','MAR','MER','GIO','VEN','SAB'])for(const x of D.gruppi_presidio)if(x.nome==='CASSA')for(const k of ['FERIALI','SAB'])for(const f of x.presidio_v95.fasce[k]){f.obl=30;f.min=30;f.des=30;}return document.getElementById('p-prepara94').innerText;});
 await delay(2500);const n1=await n();a.ok(n1>n0,'il dato cambiato fa ripartire l’analisi');const dopo=await p.locator('#p-prepara94').innerText();a.notEqual(dopo,att);a.match(dopo,/mancanz/i);
 const fresca=await p.evaluate(()=>{const c=GOPV94Prepare.compute().analisi;return [c.stato,c.mancanze_aperte];}),gt=await p.evaluate(()=>{const g=GOPV94Prepare.gate();return [g.stato,g.aperte];});a.deepEqual(gt,fresca,'esito in memoria uguale a quello ricalcolato');
 console.log('PASS Prepara: un dato cambiato aggiorna l’esito, uguale al ricalcolo completo');
 await go('ferie');await p.waitForFunction(()=>document.querySelector('.u-sus')&&!document.querySelector('.u-sus[data-attesa]'));
 const chip=()=>p.evaluate(()=>[...document.querySelectorAll('.u-sus .u-chip')].map(x=>x.className+'|'+x.title));const c1=await chip();
 const att8=await p.evaluate(()=>GOPVFerie.sustainability(D,D.week_start,8).map(w=>w.esito));a.equal(c1.length,8);a.equal(new Set(att8.map((e,i)=>e+'='+c1[i].split('|')[0])).size,new Set(att8).size,'stesso esito delle 8 settimane');
 const who=await p.evaluate(()=>{const N=Object.keys(D.turni_db);GOPVUI.commit(D=>{const y=(D.ferie_annuali[D.week_start.slice(0,4)]=D.ferie_annuali[D.week_start.slice(0,4)]||{});for(const n of N){y[n]=y[n]||{};y[n][D.week_start]={tipo:'ferie',stato:'approvato'};}});return N.length;});
 await delay(400);await p.waitForFunction(()=>document.querySelector('.u-sus')&&!document.querySelector('.u-sus[data-attesa]'));const c2=await chip();a.notEqual(c2[0],c1[0],`tutti in ferie il lunedì (${who} persone): la prima settimana cambia`);
 console.log('PASS Ferie: le 8 settimane arrivano dopo l’apertura, uguali al calcolo diretto, e si aggiornano con i dati');
 a.deepEqual(errs,[]);await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
