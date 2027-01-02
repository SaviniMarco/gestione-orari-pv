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
 await go('ore');const riga=p.locator('#p-cop449 .r452 tbody tr[data-key]').first(),key=(await riga.getAttribute('data-key')).split('|');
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
 // fasce orarie nella riga (Marco 31/12): cambia, aggiungi, togli; solo questa settimana, sabato e domenica compresi
 const F0=()=>p.evaluate(i=>{const g=D.gruppi_presidio[i],q=GOPV94Prepare.compute().payload.gruppi_presidio.find(z=>z.nome===g.nome);const o=x=>q.fasce_v95[x].map(y=>y.dal+'-'+y.al);return {base:JSON.stringify([g.presidio_v95.fasce,g.presidio_v95.giorni]),lun:o('LUN'),ven:o('VEN'),sab:o('SAB')};},+key[0]);
 const o0=await F0(),q=(k,c)=>p.locator(`#p-cop449 [data-r95f="${key[0]}|${k}|${c}"]`),err=()=>p.locator('#p-cop449 [data-err="r95"]').innerText(),piu=()=>p.locator(`#p-cop449 [data-u="r95addf"][data-k="${key[0]}"]`).click();
 await q(0,'dal').selectOption('10:00');await delay(500);await q(0,'al').selectOption('13:00');await delay(500);await piu();await delay(500);await q(1,'al').selectOption('18:00');await delay(700);
 let o=await F0();a.deepEqual(o.lun,['10:00-13:00','13:00-18:00']);a.deepEqual(o.ven,o.lun);a.deepEqual(o.sab,o.lun,'riga «Tutti i giorni»: anche il sabato');a.equal(o.base,o0.base,'fasce di sempre invariate');a.match(await p.locator(`#p-cop449 [data-reparto452="${key[0]}"]`).innerText(),/Di solito/);
 await q(1,'dal').selectOption('12:00');await delay(500);a.ok((await err()).length>5,'fasce sovrapposte: spiegato');a.deepEqual((await F0()).lun,o.lun,'non salvate');await q(1,'dal').selectOption('13:00');await delay(500);
 await p.locator(`#p-cop449 [data-u="r95delf"][data-k="${key[0]}|0"]`).click();await delay(600);a.deepEqual((await F0()).lun,['13:00-18:00']);
 await p.locator(`#p-cop449 [data-u="r95delf"][data-k="${key[0]}|0"]`).click();await delay(600);a.deepEqual((await F0()).lun,[]);await piu();await delay(600);a.equal((await F0()).lun.length,1,'da nessuna fascia si riparte');
 // ultima fascia fino alla chiusura scritta in chiaro: si divide, non ne nasce una dopo la chiusura
 await p.locator('#p-cop449 [data-u="base449"]').click();await delay(700);await p.locator(`#p-cop449 [data-r95piu="${key[0]}"]`).selectOption('SAB');await delay(500);
 const qs=(k,c)=>p.locator(`#p-cop449 [data-r95f="${key[0]}@SAB|${k}|${c}"]`);
 const fine=await qs(0,'al').locator('option').last().getAttribute('value');await qs(0,'al').selectOption(fine);await delay(500);await p.locator(`#p-cop449 [data-u="r95addf"][data-k="${key[0]}@SAB"]`).click();await delay(700);o=await F0();a.equal(o.sab.length,2);a.ok(o.sab[1].endsWith('-'+fine),JSON.stringify([o.sab,fine]));a.deepEqual(o.lun,o0.lun);
 await p.locator('#p-cop449 [data-u="base449"]').click();await delay(700);a.deepEqual(await F0(),o0,'ritorno ai valori di sempre');
 // tabella unica (Marco 31/12): «Sempre» cambia la base; se la settimana ha numeri suoi si chiede subito
 const wk=()=>p.evaluate(i=>{const g=D.gruppi_presidio[i].presidio_v95;return {base:g.fasce.FERIALI[0].min,sab:g.fasce.SAB[0].min,sett:GOPV95Presidi.perSettimana(g,D.week_start).fasce.FERIALI[0].min};},+key[0]);
 await f('min').fill('4');await f('min').press('Tab');await delay(500);await go('reparti');const Rp='#p-rep393 ',ask=p.locator(Rp+'[data-r452="ask"]'),m=p.locator(Rp+`[data-r95f="${key[0]}|0|min"]`);
 a.equal(await p.locator(Rp+'[data-u="r95wk"][data-k=""]').getAttribute('aria-pressed'),'true','Reparti si apre su «Sempre»');a.equal(await ask.count(),0);a.match(await p.locator(Rp+`[data-reparto452="${key[0]}"]`).innerText(),/Questa settimana: /);
 await m.fill('6');await m.press('Tab');await delay(500);a.deepEqual(await wk(),{base:6,sab:6,sett:4});a.match(await ask.innerText(),/questa settimana ha numeri suoi/);
 await p.locator(Rp+'[data-u="r95askno"]').click();await delay(400);a.equal((await wk()).sett,4,'la settimana resta com’è');await m.fill('3');await m.press('Tab');await delay(500);a.equal(await ask.count(),0,'dopo il no non si richiede');
 await p.evaluate(()=>{GOPVUI.ctxFor({id:'reparti393'}).r95ask=null;});await m.fill('5');await m.press('Tab');await delay(500);await p.locator(Rp+'[data-u="r95askok"]').click();await delay(500);a.deepEqual(await wk(),{base:5,sab:5,sett:5});a.equal(await ask.count(),0);
 // solo questa settimana, dalla stessa pagina
 await p.locator(Rp+'[data-u="r95wk"][data-k="1"]').click();await delay(400);await m.fill('1');await m.press('Tab');await delay(500);a.deepEqual(await wk(),{base:5,sab:5,sett:1});
 const alta=await p.locator(Rp+'.r452-bar').boundingBox();a.ok(alta.y>=50&&alta.y<768,'scelta sempre in vista');
 await p.locator(Rp+`[data-u="r95base"][data-k="${key[0]}"]`).click();await delay(500);a.equal((await wk()).sett,5);
 console.log('PASS tabella unica: Sempre / Solo questa settimana, domanda automatica con sì e no, ritorno a sempre');await go('ore');

 console.log('PASS fasce orarie nella riga: cambia, aggiungi, togli, solo per la settimana; errori spiegati; ritorno ai valori di sempre');
 // minimi spenti: si accendono da qui
 await p.evaluate(()=>GOPVUI.commit(D=>{D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto='off';}));await delay(700);await p.locator('#p-cop449 [data-c441-on]').click();await delay(700);
 a.equal(await p.evaluate(()=>D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto),'hard');a.equal(await p.locator('#p-cop449 [data-c441-on]').count(),0);console.log('PASS minimi dei reparti spenti: si accendono da Ore e copertura');
 // 4) misure: niente scorrimento orizzontale
 for(const [w,h] of [[1366,768],[1024,768]]){await p.setViewportSize({width:w,height:h});for(const id of ['giorni','lavori','ore','prep','negozio','reparti']){await go(id);const o=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);a.ok(o<=1,`${w} ${id}: ${o}px`);}}
 a.deepEqual(errs,[]);console.log('PASS 1366 e 1024: nessuno scorrimento orizzontale, nessun errore');await b.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
