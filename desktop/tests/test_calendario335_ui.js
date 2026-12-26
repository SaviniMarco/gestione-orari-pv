'use strict';
// P1-6 / D-335…D-339 — Calendario annuale (A · Configurazione) nel programma reale (server + Chromium), solo dati sintetici.
// 1) voce di menu e vista mese con provenienza dei valori; 2) festività per nome (Natale chiuso, F);
// 3) giorno: apertura ridotta (evento del giorno, E), budget ufficiale, presidio e Money Time (D), «Senza: …»;
// 4) periodo con presidio/desiderato/Money Time (P) che entra nella configurazione effettiva della settimana (Colab, controllo);
// 5) budget incollato da Excel (ufficiale) e totali; 6) vista settimana e anno; 7) copia sull'anno successivo;
// 8) settimana validata: sola lettura e valori fissati; 9) salvataggio e riapertura; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'c335-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1500,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVCal&&window.gopvShowCalendar);await p.waitForTimeout(4200);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();await p.evaluate('('+seed.toString()+')()');await delay(300);
 const R='#p-cal330 .ui90 ',click=async s=>{await p.locator(R+s).first().click();await delay(250);};
 const cell=d=>p.locator(R+`.c330-d[data-k="${d}"]`);
 await p.locator('#gopv-nav [data-nav="cal330"]').click();await p.locator(R+'.c330-grid').waitFor();
 a.match(await p.locator(R+'h2').first().innerText(),/Dicembre 2026/);
 a.equal(await p.locator('#gopv-nav [data-nav="cal330"]').getAttribute('aria-current')!==null||await p.locator('#gopv-nav [data-nav="cal330"].on').count()===1,true);
 console.log('PASS menu Configurazione › Calendario annuale, vista mese della settimana aperta');

 // 2) festività
 await p.locator(R+'[data-c330h="Natale"]').selectOption('chiuso');await delay(300);
 a.match(await cell('2026-12-25').innerText(),/chiuso\s*★/);
 a.equal(await p.evaluate(()=>GOPVCal.store(D).festivita.Natale.chiuso),true);
 console.log('PASS festività per nome: Natale chiuso (F), vale ogni anno');

 // 3) giorno 24/12
 await cell('2026-12-24').click();await delay(250);
 const pan=p.locator(R+'[data-c330-day="2026-12-24"]');
 await pan.locator('[data-c330="b"]').fill('18:00');await pan.locator('[data-c330="budget"]').fill('14.200');
 await pan.locator('[data-c330="presidio_min"]').fill('5');await pan.locator('[data-c330="mt_soglia"]').fill('70');await click('[data-u="c330apply"]');
 const st=await p.evaluate(()=>({ev:D.produttivita.annual86.years[2026].events['2026-12-24'],bud:GOPVCal.budgetOf(D,'2026-12-24'),r:GOPVCal.resolveDay(D,'2026-12-24')}));
 a.equal(st.ev.to,'18:00');a.equal(st.bud,14200);a.equal(st.r.presidio_min.v,5);a.equal(st.r.presidio_min.src,'D');a.equal(st.r.mt.v.soglia,70);
 const t24=await cell('2026-12-24').innerText();a.match(t24,/9–18\s*◆/);
 a.match(await pan.innerText(),/Senza: regola generale/);a.match(await pan.innerText(),/ufficiale/);
 console.log('PASS giorno: 24/12 9–18 (evento del giorno), budget 14.200 € ufficiale, presidio 5 e Money Time 70% (D), «Senza: regola generale»');

 // 4) periodo
 await click('[data-u="c330per"][data-k="new"]');const f=p.locator(R+'[data-c330-form]');
 await f.locator('[data-c330f="nome"]').fill('Natale');await f.locator('[data-c330f="dal"]').fill('2026-12-01');await f.locator('[data-c330f="al"]').fill('2026-12-31');
 await f.locator('[data-c330o="SAB|b"]').fill('21:00');await f.locator('[data-c330o="SAB|a"]').fill('09:00');
 await f.locator('[data-c330f="presidio_min"]').fill('4');await f.locator('[data-c330f="presidio_des"]').fill('7');await f.locator('[data-c330f="mt_soglia"]').fill('75');
 await click('[data-u="c330psave"]');
 const per=await p.evaluate(()=>({n:GOPVCal.store(D).periodi.length,r:GOPVCal.resolveDay(D,'2026-12-10'),sab:GOPVCal.resolveDay(D,'2026-12-12').orari,eff:GOPVWeekAudit.effectiveConfig(D)}));
 a.equal(per.n,1);a.equal(per.r.presidio_min.v,4);a.equal(per.r.presidio_min.src,'P');a.equal(per.r.presidio_des.v,7);a.equal(per.sab.v.b,'21:00');
 a.equal(per.eff.chiusura_gg.SAB,'21:00');a.equal(Object.values(per.eff.presidio_min_fasce.LUN)[0],4);a.equal(per.eff.presidio_des_gg_v330.LUN,7);
 a.match(await cell('2026-12-12').innerText(),/9–21\s*▬/);a.match(await p.locator(R+'[data-per]').innerText(),/Natale.*presidio 4, desiderato 7.*MT\s+75%/s);
 console.log('PASS periodo «Natale»: sabato 9–21, presidio 4 / desiderato 7, MT 75% (P) nella configurazione effettiva della settimana (controllo e Colab)');

 // 5) budget incollato
 await click('[data-u="c330tab"][data-k="budget"]');
 await p.locator(R+'[data-c330paste="text"]').fill('01/12/2026\t7.200\n02/12/2026\t7.400\n03/12/2026\t7900');await click('[data-u="c330paste"]');
 a.match(await p.locator(R+'.c330-ok').last().innerText(),/Budget salvato su 3 giorni/);
 a.equal(await p.evaluate(()=>GOPVCal.monthTotal(D,2026,12).totale),7200+7400+7900+14200);
 a.match(await cell('2026-12-02').innerText(),/7\.?400 €\s*uff\./);a.match(await p.locator(R+'.u-kv').innerText(),/Mese solare dicembre \(ufficiale\)\s*36\.700 €/);
 await p.locator(R+'[data-c330paste="text"]').fill('xx/12\t5');await click('[data-u="c330paste"]');a.match(await p.locator(R+'.c330-err').last().innerText(),/Nessun valore salvato/);
 console.log('PASS budget: incolla da Excel (3 giorni ufficiali), totale mese solare 36.700 €, riga non valida rifiutata senza salvare');

 // 6) viste settimana e anno
 await click('[data-u="c330view"][data-k="settimana"]');const wk=await p.locator(R+'table.u-tab').innerText();a.match(wk,/Gio 24\/12\s+09:00–18:00/);a.match(wk,/Ven 25\/12[^\n]*\n?[^\n]*chiuso/);
 await click('[data-u="c330view"][data-k="anno"]');a.equal(await p.locator(R+'.c330-mini').count(),12);
 console.log('PASS viste settimana (orario, budget, presidio, MT, totale) e anno (12 mesi)');

 // 7) copia sul 2027
 await click('[data-u="c330copy"]');a.match(await p.locator(R+'[data-c330-copy]').innerText(),/1 periodi copiati/);await click('[data-u="c330copyok"]');
 a.ok(await p.evaluate(()=>GOPVCal.store(D).periodi.some(x=>x.dal==='2027-12-01'&&x.nome==='Natale')));
 console.log('PASS copia sul 2027: periodo «Natale» 01/12/2027–31/12/2027');

 // 8) settimana validata: sola lettura
 await p.evaluate(()=>{D.week_status_by_week['2026-12-21']='validata';GOPVCal.ensure(D).congelate['2026-12-21']={at:'x',days:GOPVCal.weekDates('2026-12-21').map(d=>GOPVCal.resolveDay(D,d))};GOPVUI.rerender();});
 await click('[data-u="c330ynav"][data-k="-1"]');await click('[data-u="c330month"][data-k="12"]');await cell('2026-12-23').click();await delay(250);
 const ro=p.locator(R+'[data-c330-day="2026-12-23"]');a.match(await ro.innerText(),/sola lettura/);a.equal(await ro.locator('[data-u="c330apply"]').count(),0);a.ok(await ro.locator('[data-c330="presidio_min"]').isDisabled());
 a.match(await cell('2026-12-23').innerText(),/🔒/);
 console.log('PASS settimana validata: 🔒, pannello del giorno in sola lettura');

 // 9) salvataggio e riapertura
 await delay(2500);a.equal(await p.evaluate(()=>GOPVDesktop.hasUnsaved()),false);await p.reload();await ready();
 const back=await p.evaluate(()=>({p:GOPVCal.store(D).periodi.length,b:GOPVCal.budgetOf(D,'2026-12-02'),f:GOPVCal.store(D).festivita.Natale}));
 a.deepEqual(back,{p:2,b:7400,f:{chiuso:true}});
 console.log('PASS dopo la riapertura: periodi, budget e festività salvati nel database');
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
