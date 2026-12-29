'use strict';
// D-449 (Marco 29/12: «una base e poi la settimana»): menu in tre parti, ingresso anticipato di una sola data, minimo e
// «vorrei» di una sola settimana con regola fissa o percentuale, file per Colab, ritorno alla base, Annulla. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'flu-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await require('./_voce')(p,id);await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 // 1) menu
 a.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#gopv-nav .area')].map(x=>x.textContent.trim())),['La settimana','La base','Archivio']);
 console.log('PASS menu: La settimana, La base, Archivio');
 // 2) ingresso anticipato di mercoledì solo per questa data
 await go('giorni');const mer=p.locator('[data-fod="pre|2026-12-16|minuti"]'),pers=p.locator('[data-fod="pre|2026-12-16|min"]');
 const pre=()=>p.evaluate(()=>({base:JSON.stringify(GOPVFuori.general(D.scheduler_cfg,'MER','pre')||null),data:GOPVFuori.forDate(D,'2026-12-16').pre,win:GOPVFuori.windows(D).filter(w=>w.g==='MER'&&w.tipo==='pre').map(w=>w.da+'-'+w.a+' '+w.min)}));
 const b0=(await pre()).base;await mer.fill('30');await mer.press('Tab');await delay(300);await pers.fill('3');await pers.press('Tab');await delay(700);
 let x=await pre();a.equal(x.base,b0,'la base non cambia');a.deepEqual([x.data.minuti,x.data.min],[30,3]);a.deepEqual(x.win,['08:30-09:00 3']);
 const ora=p.locator('[data-s101-open]').nth(2).locator('[data-s101-ora="a"]');await ora.fill('10');await ora.press('Tab');await delay(900);a.deepEqual((await pre()).win,['09:30-10:00 3'],'apre alle 10, si entra alle 9:30');
 await p.locator('[data-fod-solito="pre|2026-12-16"]').click();await delay(600);a.notEqual((await pre()).data.src,'D');
 console.log('PASS Giorni e orari: 3 persone alle 9:30 mercoledì che apre alle 10, base invariata, «come al solito»');
 // 3) minimo e vorrei solo per questa settimana
 await go('ore');const riga=p.locator('#p-cop449 .s449-rep tbody tr[data-key]').first(),key=(await riga.getAttribute('data-key')).split('|');
 const f=q=>p.locator(`#p-cop449 [data-r95f="${key[0]}|${key[1]}|${q}"]`);
 const st=()=>p.evaluate(i=>{const g=D.gruppi_presidio[i],q=GOPV94Prepare.compute().payload.gruppi_presidio.find(z=>z.nome===g.nome),y=q.fasce_v95.LUN[0];return {base:JSON.stringify(g.presidio_v95.fasce),wk:!!g.presidio_v95.settimane?.[D.week_start],y:[y.min,y.des,y.pct_min||0,y.pct_des||0,y.obl]};},+key[0]);
 const s0=await st();a.equal(s0.wk,false);
 await f('min').fill('2');await f('min').press('Tab');await delay(500);await f('des').fill('4');await f('des').press('Tab');await delay(500);
 await f('rmin').selectOption('100');await delay(500);await f('rdes').selectOption('80');await delay(900);
 let s=await st();a.equal(s.base,s0.base,'reparto di base invariato');a.equal(s.wk,true);a.deepEqual(s.y,[2,4,0,80,2],'file per Colab: minimo 2 fisso, vorrei 4 all’80%');
 await f('rmin').selectOption('90');await delay(700);a.deepEqual((await st()).y,[2,4,90,80,0]);
 a.ok(['si','curva','parte','no'].includes(await p.locator('[data-s449-esito]').getAttribute('data-s449-esito')),'esito delle ore');
 // troppo: si legge subito
 await f('min').fill('25');await f('min').press('Tab');await delay(1200);a.equal(await p.locator('[data-s449-esito]').getAttribute('data-s449-esito'),'no');a.match(await p.locator('[data-s449-esito]').innerText(),/non bastano/);
 await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.press('Control+z');await delay(900);a.equal((await st()).y[0],2,'Annulla');
 await p.locator('#p-cop449 [data-u="base449"]').click();await delay(900);s=await st();a.equal(s.wk,false);a.deepEqual(s.y,s0.y);
 console.log('PASS Ore e copertura: minimo fisso o al 90%, vorrei all’80% solo per questa settimana; ore che non bastano dette subito; ritorno alla base');
 // minimi spenti: si accendono da qui
 await p.evaluate(()=>GOPVUI.commit(D=>{D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto='off';}));await delay(700);await p.locator('#p-cop449 [data-c441-on]').click();await delay(700);
 a.equal(await p.evaluate(()=>D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto),'hard');a.equal(await p.locator('#p-cop449 [data-c441-on]').count(),0);console.log('PASS minimi dei reparti spenti: si accendono da Ore e copertura');
 // 4) misure: niente scorrimento orizzontale
 for(const [w,h] of [[1366,768],[1024,768]]){await p.setViewportSize({width:w,height:h});for(const id of ['giorni','lavori','ore','prep','negozio','reparti']){await go(id);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);a.ok(o<=1,`${w} ${id}: ${o}px`);}}
 a.deepEqual(errs,[]);console.log('PASS 1366 e 1024: nessuno scorrimento orizzontale, nessun errore');await b.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
