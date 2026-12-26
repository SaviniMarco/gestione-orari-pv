'use strict';
// D-408 / D-409 / D-410 (Marco 23/12) nel programma reale (server + SQLite + Chromium), dati sintetici: valore e livello di ogni
// regola modificabili con conferma sotto la legge; Turni spezzati con quattro domande e niente fuori dalla pagina;
// indisponibilità da evitare in scheda e in Ferie e assenze; avviso «regola cambiata dopo il calcolo» in Verifica e Pianificazione.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js'),delay=t=>new Promise(r=>setTimeout(r,t)),SHOT=process.env.GOPV_SHOT||'';
const home=fs.mkdtempSync(path.join(os.tmpdir(),'r2312-'));fs.mkdirSync(home+'/Documents');let b;
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
process.on('exit',()=>srv.kill());
(async()=>{let info;for(let i=0;i<300&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(home+'/GestioneOrariPV/server.json'))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errors=[],dialogs=[];let accept=true;
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs.push(d.message());accept?d.accept():d.dismiss();});require('./_dialoghi').auto(p,m=>{dialogs.push(m);return accept;});
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);await p.evaluate('('+seed.toString()+')()');await delay(300);
 const shot=async n=>{if(SHOT)await p.screenshot({path:SHOT+'/'+n+'.png',fullPage:false});};
 const R='#p-rules ',lim=k=>p.evaluate(k=>D.scheduler_cfg.rules_v61.limiti[k],k),vin=k=>p.evaluate(k=>D.scheduler_cfg.rules_v61.vincoli[k],k);
 const topic=async k=>{await p.locator(R+`[data-u="topic"][data-k="${k}"]`).click();await delay(300);};
 const num=async(k,v)=>{const x=p.locator(R+`[data-num="scheduler_cfg.rules_v61.limiti.${k}"]`).first();await x.fill(v);await x.press('Tab');await delay(300);};
 await p.click('#gopv-nav [data-nav="rules"]');await topic('riposi');
 // ---- valore sotto la legge: conferma; rifiutata = resta com'era
 accept=false;await num('riposo_tra_turni_h','10');a.equal(dialogs.length,1);a.match(dialogs[0],/11 ore di riposo/);a.equal(await lim('riposo_tra_turni_h')??11,11,'rifiutata: non cambia');
 a.equal(await p.locator(R+'[data-num="scheduler_cfg.rules_v61.limiti.riposo_tra_turni_h"]').first().inputValue(),'11','il campo torna al valore in uso');
 accept=true;await num('riposo_tra_turni_h','10');a.equal(await lim('riposo_tra_turni_h'),10);await num('riposo_tra_turni_h','12');a.equal(dialogs.length,2,'più stretta: nessuna domanda');a.equal(await lim('riposo_tra_turni_h'),12);
 await p.locator(R+'[data-rule="riposo_11h"] [data-u="mode"][data-k$="|soft"]').click();await delay(200);a.equal(dialogs.length,3);a.equal(await vin('riposo_11h'),'soft');
 await p.locator(R+'[data-rule="riposo_11h"] [data-u="mode"][data-k$="|hard"]').click();await delay(200);a.equal(dialogs.length,3);
 await num('domeniche_riposo_mese','3');a.equal(await lim('domeniche_riposo_mese'),3);await shot('r-riposi');
 await topic('durata');await num('max_ore_continue_h','7');a.equal(dialogs.length,4);a.equal(await lim('max_ore_continue_h'),7);await num('max_ore_continue_h','6');await shot('r-durata');
 console.log('PASS D-408 riposo, ore di fila e domeniche si cambiano dalla pagina, con conferma solo sotto la legge');
 // ---- spezzati
 await topic('spezzati');a.equal(await p.locator(R+'[data-ux409="domande"] .u-rule').count(),4);a.equal(await p.locator(R+'[data-ux409="casi"]').evaluate(e=>e.open),false);
 a.match(await p.locator(R+'[data-ux409="domande"]').innerText(),/Esempio: un turno di 7 ore si può dividere/);await shot('r-spezzati');
 await p.locator(R+'[data-ux409="casi"] > summary').click();await p.locator(R+'[data-u="t397on"]').click();await delay(200);await p.locator(R+'[data-u="t397add"]').click();await delay(200);await p.locator(R+'[data-ux409="casi"] [data-u="p397on"]').click();await delay(200);
 a.notEqual(await vin('regole_pausa'),'hard','le regole di pausa non nascono bloccanti');
 for(const [w,h] of [[1366,768],[1920,1080]]){await p.setViewportSize({width:w,height:h});await delay(200);
  const out=await p.evaluate(()=>{const ed=document.querySelector('#p-rules .u-topic-ed'),r=ed.getBoundingClientRect().right;return [...ed.querySelectorAll('input,button,select,table,section')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>r+1).length+(ed.scrollWidth>ed.clientWidth+1?1000:0);});
  a.equal(out,0,'niente fuori dalla pagina a '+w);await shot('r-tipi-'+w);}
 await p.setViewportSize({width:1366,height:768});
 await p.evaluate(()=>{delete D.scheduler_cfg.tipi_turno_v397;delete D.scheduler_cfg.regole_pausa_v397;Object.assign(D.scheduler_cfg.rules_v61.limiti,{riposo_tra_turni_h:11,domeniche_riposo_mese:2,max_ore_continue_h:6});GOPVUI.rerender();});
 console.log('PASS D-409 Turni spezzati: quattro domande con esempi, casi particolari chiusi, nulla tagliato a 1366 e 1920');
 // ---- indisponibilità da evitare
 const P='#p-db ';await p.click('#gopv-nav [data-nav="db"]');await p.evaluate(()=>gopvOpenPerson('ROSSI ANNA'));await p.waitForSelector(P+'[data-sec="disp"]');await p.evaluate(()=>{document.querySelector('#p-db [data-sec="disp"]').open=true;});await delay(200);
 await p.selectOption(P+'[data-if="giorno"]','LUN');await p.fill(P+'[data-if="da"]','9');await p.fill(P+'[data-if="a"]','12');await p.fill(P+'[data-if="motivo"]','corso');await p.selectOption(P+'[data-if="forza"]','evitare');await p.click(P+'[data-u="indf-add"]');await delay(400);
 a.equal(await p.evaluate(()=>D.turni_db['ROSSI ANNA'].indisp_fisse[0].forza),'evitare');a.equal(await p.evaluate(()=>Object.keys(D.ferie_annuali?.['2026']?.['ROSSI ANNA']||{}).length),0,'nessuna assenza creata');
 const pay=()=>p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.dipendenti.find(x=>x.nome==='ROSSI ANNA'));
 a.deepEqual((await pay()).evita_v408,{LUN:[{dal:'09:00',al:'12:00'}]});await p.locator(P+'[data-sec="disp"]').scrollIntoViewIfNeeded();await shot('r-scheda');
 await p.locator(P+'[data-indfz]').selectOption('');await delay(300);a.equal((await pay()).evita_v408,undefined);a.deepEqual((await pay()).fasce_orarie_indisp.LUN.map(x=>[x.dal,x.al]),[['09:00','12:00']],'tassativa: come prima');
 await p.locator(P+'[data-indfz]').selectOption('evitare');await delay(300);a.ok((await pay()).evita_v408,'di nuovo da evitare');
 await p.click('#gopv-nav [data-nav="ferie"]');await delay(500);a.ok(await p.locator('.ev.evita:visible').count()>0,'segno «Ev» in Ferie e assenze');await shot('r-ferie');
 console.log('PASS D-408 indisponibilità: tassativa o da evitare, una per una, dal file per Colab al calendario');
 // ---- D-410
 await p.evaluate(()=>{for(const g of GG)for(const r of D.entries[g])if(r.e1)r.generated_by_solver=true;D.ui_v66=D.ui_v66||{};D.ui_v66.solver_runs96={prova:{id:'prova',week:D.week_start,status:'importato',created_at:'2026-12-07T09:00:00Z',imported_at:'2026-12-07T10:00:00Z',regole_v410:GOPVRegoleCalcolo.take(D),fp:null}};v68ShowPlanning();});await delay(700);
 a.equal(await p.locator('[data-ux410]:visible').count(),0,'nulla è cambiato: nessun avviso');
 await p.evaluate(()=>{GOPVUI.commit(D=>{D.scheduler_cfg.rules_v61.limiti.max_ore_giorno=6;});});await delay(600);
 a.match(await p.locator('[data-ux410="breve"]:visible').innerText(),/Una regola è cambiata dopo questo calcolo/);await shot('r-avviso-plan');
 await p.locator('[data-ux410="breve"]:visible button').click();await delay(600);const av=p.locator('[data-ux410="avviso"]:visible');a.match(await av.innerText(),/prima 8, ora 6/);a.match(await av.innerText(),/ora blocca/);await shot('r-avviso-ver');
 await av.getByText('Rimetti le regole del calcolo').click();await delay(600);a.equal(await lim('max_ore_giorno'),8);a.equal(await p.locator('[data-ux410]:visible').count(),0);
 await p.evaluate(()=>undo());await delay(400);a.equal(await lim('max_ore_giorno'),6,'si annulla in un passo');
 console.log('PASS D-410 avviso in Pianificazione e Verifica, cosa è cambiato, ripristino in un passo');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');await b.close();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.pages;await b?.close();}catch{}process.exit(1);});
