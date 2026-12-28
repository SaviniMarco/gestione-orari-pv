'use strict';
// D-441, D-442 (99.6.0): Prepara avvisa dei minimi spenti e li accende; Verifica mostra reparti vuoti e giorni; il file per Colab porta
// l'uscita della domenica prima. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'cop-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 await p.evaluate(()=>{GOPVUI.commit(D=>{const r=D.scheduler_cfg.rules_v61=D.scheduler_cfg.rules_v61||{};(r.vincoli=r.vincoli||{}).presidio_min_reparto='off';GOPV95Presidi.ensureAll(D);D.gruppi_presidio.filter(g=>g.nome!=='CASSA').slice(0,3).forEach(g=>{const f=[{dal:'',al:'',min:1,des:1,obl:1}];Object.assign(g.presidio_v95,{attivo:true,pianificato:true,conta_commerciale:true,versione:2});g.presidio_v95.fasce={FERIALI:f,SAB:f,DOM:f,FESTIVI:'DOM'};});});});
 await go('prep');const box=p.locator('[data-c441="spenti"]');a.equal(await box.count(),1);a.match(await box.innerText(),/minimi dei reparti sono spenti[\s\S]*(obbligatori|preferibil)/);
 await p.screenshot({path:'/tmp/s/c441a.png'}).catch(()=>{});
 await go('colab');a.equal(await p.locator('[data-c441="colab"]').count(),1,'avviso anche in Genera orario');await go('prep');
 await box.locator('[data-c441-on]').click();await delay(900);a.equal(await box.count(),0,'accesi: avviso sparito');a.equal(await p.evaluate(()=>D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto),'hard');
 a.match(await p.locator('[data-notice]').innerText(),/accesi/);
 console.log('PASS Prepara: avviso e pulsante per accendere i minimi');
 const pay=await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0],d=new Date(D.week_start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-7);const w=d.toISOString().slice(0,10);(D.week_archive=D.week_archive||{})[w]={...(D.week_archive[w]||{}),entries:{DOM:[{dipendente:n,e1:'14:00',u1:'20:30'}]}};
  return {n,x:GOPV94Prepare.compute().payload.domenica_precedente};});
 a.deepEqual(pay.x,{[pay.n]:1230},'domenica precedente nel file');console.log('PASS file per Colab: uscita della domenica prima');
 // Verifica: una giornata scritta, minimi spenti
 await p.evaluate(()=>{GOPVUI.commit(D=>{D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto='off';const n=Object.keys(D.turni_db)[0];let r=D.entries.LUN.find(x=>x.dipendente===n);if(!r)D.entries.LUN.push(r={dipendente:n});Object.assign(r,{e1:'09:00',u1:'15:00',e2:'',u2:'',causale:''});});});
 await go('controls');
 const v=p.locator('[data-c441="verifica"]');a.equal(await v.count(),1);a.match(await v.innerText(),/Reparti rimasti senza nessuno/);a.equal(await v.locator('tbody tr').count(),2,'il giorno con turni e il totale');
 a.equal(await v.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);await v.scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/s/c441b.png'}).catch(()=>{});
 console.log('PASS Verifica: reparti vuoti e giorni');
 a.deepEqual(errs,[]);await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
