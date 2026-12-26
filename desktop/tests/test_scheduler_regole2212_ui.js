'use strict';
// Revisione 22/12, scelta di Marco «Sposta in Regole e togli»: le impostazioni che si cambiavano solo nella vecchia pagina
// Scheduler ora sono in Regole (stessi campi dei dati, quindi stessi valori di prima per controllo e Colab); la pagina e le
// tre finestre vecchie (turno, dipendente, gruppi) non esistono più. Programma reale, dati sintetici, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tsch-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 a.equal(await p.evaluate(()=>['p-scheduler','mbgEntry','mbgDip','mbgGruppi'].filter(id=>document.getElementById(id)).length),0,'pagina e finestre vecchie tolte');
 a.equal(await p.evaluate(()=>typeof window.renderScheduler),'undefined');
 console.log('PASS vecchia pagina Scheduler e tre finestre vecchie non esistono più');
 const C=()=>p.evaluate(()=>{const c=D.scheduler_cfg;return {ccnl:c.rules_v61.limiti.pausa_ccnl_min,soglia:c.soglia_conteggio_spezzato_h,rot:c.fixed_template_rotation,max:c.presidio_max_fasce?.LUN?.['10:00'],dg:c.chiusura_policy_gg?.DOM,dp:c.chiusura_dip_policy_gg?.DOM};});
 await p.click('#gopv-nav [data-nav="rules"]');const P='#p-rules';await p.locator(P+' .u-topic[data-k="spezzati"]').click();await p.locator(P+' [data-ux409="casi"] > summary').click();// D-409: le regole che si usano di rado stanno in «Casi particolari»
 const ccnl=p.locator(P+' [data-r2212="pausa-ccnl"] input'),soglia=p.locator(P+' [data-r2212="soglia-spezzato"] input');await ccnl.waitFor();
 await ccnl.fill('45');await ccnl.press('Tab');await soglia.fill('2,5');await soglia.press('Tab');await delay(300);
 let c=await C();a.equal(c.ccnl,45);a.equal(c.soglia,2.5);
 await ccnl.fill('abc');await ccnl.press('Tab');await delay(200);a.equal((await C()).ccnl,45,'testo non valido non salvato');
 console.log('PASS Turni spezzati: pausa minima da contratto e spezzato lungo salvati nei campi di sempre');
 await p.locator(P+' .u-topic[data-k="equita"]').click();const rot=p.locator(P+' [data-r2212="rotazione"] input');await rot.waitFor();
 a.equal(await rot.isChecked(),true,'predefinito: rotazione accesa');await rot.uncheck();await delay(300);a.equal((await C()).rot,false);
 console.log('PASS Equità: rotazione turni A/B/C');
 await p.locator(P+' .u-topic[data-k="presidio"]').click();const det=p.locator(P+' [data-r2212="max-fasce"]');await det.locator('summary').click();
 const mx=det.locator('[data-pmx="LUN|10:00"]');await mx.fill('9');await mx.press('Tab');await delay(300);a.equal((await C()).max,9);
 await mx.fill('');await mx.press('Tab');await delay(300);a.equal((await C()).max,undefined,'vuoto = nessun massimo');
 console.log('PASS Presidio: massimo persone per fascia');
 await p.evaluate(()=>GOPVUI.commit(D=>GOPVOpening.set(D,'DOM',{closed:true})));await delay(300);
 await p.locator(P+' .u-topic[data-k="orari"]').click();const cw=p.locator(P+' [data-r2212="chiusi-settimanali"]');await cw.waitFor();await delay(600);await cw.locator('summary').click();await delay(300);a.equal(await cw.evaluate(e=>e.open),true,'riquadro aperto');
 await cw.locator('[data-cpg="DOM"]').selectOption('riposo_tutti');await delay(300);
 const who=await p.evaluate(()=>Object.keys(D.turni_db)[0]);await cw.locator(`[data-cdp="DOM|${who}"]`).selectOption('scala');await delay(300);
 c=await C();a.equal(c.dg,'riposo_tutti');a.equal(c.dp[who],'scala');
 await cw.locator(`[data-cdp="DOM|${who}"]`).selectOption('default');await delay(300);a.equal((await C()).dp[who],undefined);
 console.log('PASS Orari: giorni chiusi ogni settimana, regola del giorno e scelta per persona');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JS');
 await b.close();srv.kill();
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
