'use strict';
// D-411…D-414 (Marco 23/12 «Sistema la roba di oggi») nel programma reale (server + SQLite + Chromium), dati sintetici.
// Scenario: settimana 14/12, il mercoledì apre alle 10 invece che alle 9.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');const delay=t=>new Promise(r=>setTimeout(r,t)),SHOT=process.env.GOPV_SHOT;
const home=fs.mkdtempSync(path.join(os.tmpdir(),'g2312b-'));fs.mkdirSync(home+'/Documents');let b;
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
process.on('exit',()=>srv.kill());
(async()=>{let info;for(let i=0;i<300&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(home+'/GestioneOrariPV/server.json'))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}});const errors=[],dialogs=[];let answer=true;p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs.push(d.message());answer?d.accept():d.dismiss();});require('./_dialoghi').auto(p,m=>{dialogs.push(m);return answer;});
 const ready=()=>p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));const shot=async n=>{if(SHOT)await p.screenshot({path:SHOT+'/'+n+'.png'});};
 await p.goto('http://127.0.0.1:'+info.port);await ready();await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await ready();await delay(5000);
 const W=await p.evaluate(()=>({w:D.week_start,mer:GOPVCal.add(D.week_start,2),dopo:GOPVCal.add(D.week_start,16),base:GOPVOpening.base(D,'MER')}));
 await p.evaluate(W=>{GOPVUI.commit(D=>{GOPVCal.setDayOpening(D,W.mer,{a:'10:00',b:W.base.b});GOPVCal.setDayOpening(D,W.dopo,{a:'11:00',b:W.base.b});});},W);
 a.equal(await p.evaluate(()=>GOPVOpening.effective(D,'MER').a),'10:00');

 // ---- D-411 vista delle date nella pagina Pre-apertura
 await p.evaluate(()=>GOPVUI.commit(D=>{for(const g of ['LUN','MAR','MER','GIO','VEN','SAB'])GOPVFuori.setGeneral(D,'pre',g,{minuti:30,min:2});}));
 await p.evaluate(()=>gopvOpenRules('orari'));const R='#p-rules ';await p.waitForSelector(R+'[data-ux405="pre"]');
 const dates=await p.locator(R+'[data-ux411="pre"]').innerText();
 a.match(dates,/mercoledì 16\/12 settimana aperta apre alle 10:00: dalle 09:30 alle 10:00/i,dates);a.match(dates,/30\/12\s+apre alle 11:00: dalle 10:30 alle 11:00/,dates);
 await p.locator(R+'[data-ux411="pre"]').scrollIntoViewIfNeeded();await shot('date-pre');
 console.log('PASS D-411 pre-apertura: le date con orario diverso sono elencate con gli orari spostati');

 // ---- D-411 attività che segue l'apertura
 const ID=await p.evaluate(()=>{let id;GOPVUI.commit(D=>{const x=GOPVRisorse.blank({nome:'Riordino prima di aprire',modalita:'fissa',ora_da:'A-30',ora_a:'A',persone_min:1,persone_desiderate:1,persone:{tutti:true,obbligatorie:[],preferenziali:[],abilitate:[],escluse:[],responsabili:[]},ricorrenza:{tipo:'settimanale',ogni:1,giorni:['LUN','MAR','MER','GIO','VEN','SAB']}});const S=GOPVRisorse.ensure(D);x.id=x.id||'att_prova';S.catalogo.push(x);S.rev++;id=x.id;});return id;});
 const occ=()=>p.evaluate(id=>GOPVRisorse.occurrences(D,D.week_start,GOPVRisorse.openFromCfg(D)).filter(o=>o.id===id).map(o=>[o.data,o.da,o.a]),ID);
 let O=await occ();a.equal(O.length,6);a.deepEqual(O.map(x=>x[1]).slice(0,4),[510,510,570,510],'8:30, mercoledì 9:30');
 console.log('PASS D-411 attività: 30 minuti prima dell’apertura, il mercoledì alle 9:30');

 // ---- D-413 attività a orario fisso staccata dall'apertura: segnalata prima del calcolo; con orario relativo no
 const imposs=()=>p.evaluate(()=>{const x=GOPV92Coverage.dryRunPayload().payload;return GOPV92Feasibility.analyzeLevels(x,GOPV92Feasibility.levels?.(x)||undefined);}).then(r=>JSON.stringify(r).match(/Attività «Riordino[^»]+» impossibile/g)||[]);
 a.deepEqual(await imposs(),[]);
 await p.evaluate(id=>GOPVUI.commit(D=>{const x=GOPVRisorse.byId(D,id);x.ora_da='08:30';x.ora_a='09:00';}),ID);
 const im=await imposs();a.ok(im.length&&im[0].includes('Riordino'),JSON.stringify(im));
 await p.evaluate(id=>GOPVUI.commit(D=>{const x=GOPVRisorse.byId(D,id);x.ora_da='A-30';x.ora_a='A';}),ID);
 console.log('PASS D-413 un’attività staccata dall’apertura è segnalata prima del calcolo');

 // ---- D-412 Elimina: solo un giorno, poi Annulla
 await p.evaluate(id=>GOPV100Att.askRemove(id),ID);await p.waitForSelector('#att-rem[open]');a.ok(await p.locator('#att-rem [data-c="si"]').isDisabled());
 await p.selectOption('#att-rem [data-att-rem-day]',W.mer);await shot('elimina');await p.click('#att-rem [data-c="si"]');await delay(500);
 O=await occ();a.equal(O.length,5);a.ok(!O.some(x=>x[0]===W.mer));
 a.ok(await p.evaluate(id=>!!GOPVRisorse.byId(D,id),ID));
 const undo=p.getByRole('button',{name:'Annulla',exact:true}).last();await undo.click();await delay(500);a.equal((await occ()).length,6,'Annulla rimette il giorno');
 await p.evaluate(id=>GOPV100Att.askRemove(id),ID);await p.check('#att-rem input[value="settimana"]');await p.click('#att-rem [data-c="si"]');await delay(400);
 a.equal((await occ()).length,0);a.equal(await p.evaluate(id=>GOPVRisorse.occurrences(D,GOPVCal.add(D.week_start,7),()=>({a:540,b:1200})).filter(o=>o.id===id).length,ID),6,'la settimana dopo resta');
 await p.evaluate(id=>GOPV100Att.askRemove(id),ID);await p.check('#att-rem input[value="sempre"]');await p.click('#att-rem [data-c="si"]');await delay(400);
 a.ok(await p.evaluate(id=>!GOPVRisorse.byId(D,id),ID));
 console.log('PASS D-412 Elimina: giorno, settimana, sempre, con Annulla');

 // ---- D-414 confronto col calcolo già in griglia
 await p.evaluate(()=>GOPVUI.commit(D=>{const K=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],N=Object.keys(D.turni_db);K.forEach((g,k)=>{D.entries[g]=(D.entries[g]||[]).filter(r=>r.causale);N.forEach((n,i)=>{if((i+k)%7<2||D.entries[g].some(r=>r.dipendente===n))return;const m=(i>>1)%2;D.entries[g].push({dipendente:n,turno:'',causale:'',note:'',solver_mode:'auto',e1:m?'10:00':'14:00',u1:m?'16:00':'20:00',e2:'',u2:'',generated_by_solver:true});});});}));
 const C=await p.evaluate(()=>{const K=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],mk=f=>({turni:Object.fromEntries(K.map(g=>[g,(D.entries[g]||[]).filter(r=>r.dipendente&&r.e1&&!r.causale).filter(f).map(r=>({nome:r.dipendente,e1:r.e1,u1:r.u1,e2:r.e2,u2:r.u2,reparti_assegnati:r.reparti_assegnati||[],causale:''}))]))});
  let i=0;const uguale=mk(()=>true),meno=mk(()=>(i++%6)!==0),n=GOPVCancella.count(D);
  const before=JSON.stringify(D.entries),x=GOPVConfronto414.compare(D,uguale),y=GOPVConfronto414.compare(D,meno),h=GOPVConfronto414.html({soluzioni:{A:meno,B:uguale}},D);
  const vuota=GOPVConfronto414.compare(Object.assign({},D,{entries:Object.fromEntries(K.map(g=>[g,[]]))}),uguale);
  window.__meno=meno;return {n,x,y,h,vuota,intatto:before===JSON.stringify(D.entries)};});
 a.ok(C.n.colab+C.n.mano+C.n.bloccato>0,JSON.stringify(C.n));
 a.ok(C.x&&!C.x.peggio,JSON.stringify(C.x));a.ok(C.y.peggio,JSON.stringify(C.y));a.equal(C.vuota,null);a.ok(C.intatto);
 a.match(C.h,/La soluzione A copre meno/);a.ok(!/soluzione B/.test(C.h));
 answer=false;dialogs.length=0;a.equal(await p.evaluate(()=>GOPVConfronto414.confirmSingle(window.__meno,D)),false);a.match(dialogs[0],/copre meno dell’orario che hai in griglia/);
 console.log('PASS D-414 avviso se il nuovo calcolo copre meno: '+JSON.stringify(C.y.motivi));
 // ---- D-413 turno fissato fuori dall'orario del giorno: segnalato in Prepara, un clic lo sposta dentro
 const N=await p.evaluate(()=>{let n;GOPVUI.commit(D=>{const r=D.entries.MER.find(r=>!r.causale&&r.e1==='10:00');Object.assign(r,{e1:'09:00',u1:'15:00',solver_mode:'locked',generated_by_solver:false});n=r.dipendente;});return n;});
 const fu=await p.evaluate(()=>GOPV92Feasibility.outsideShifts(GOPV92Coverage.dryRunPayload().payload));a.deepEqual(fu.map(x=>[x.persona,x.giorno,x.proposta]),[[N,'MER','10:00–16:00']]);
 // ---- D-421 lo stesso turno si vede in Genera orario; D-420 la finestra dei risultati non taglia la colonna dei valori
 await p.locator('#gopv-nav >> text=Genera orario').first().click();await p.waitForSelector('[data-fuori421]',{timeout:20000});
 const box=await p.locator('[data-fuori421]').innerText();a.match(box,/Un turno fisso è fuori dall’orario di apertura: l’orario calcolato non si potrà approvare/);a.ok(box.includes(N),box);a.ok(!/dat[oi] rest/.test(await p.locator('.u-step').first().innerText()));await shot('genera');
 for(const w of [1920,1366]){await p.setViewportSize({width:w,height:900});const over=await p.evaluate(()=>{const d=document.createElement('div');d.id='prova420';d.style.cssText='position:fixed;left:10px;top:10px;width:644px;background:#fff;z-index:99999';d.innerHTML=GOPV340Ind.panel({indicatori_v100:{indicatori:[{k:'reparti',etichetta:'Minimi di reparto coperti',valore:100,nota:'Calcolato solo su: CASSA. Senza minimo da controllare: DIREZIONE, SOPPALCO, MAGAZZINO, UOMO, ECOMM, SCARPE, DONNA+JUNIOR.'}]}});document.body.appendChild(d);const t=d.querySelector('table').getBoundingClientRect().width;d.remove();return t;});a.ok(over<=645,w+': '+over);}
 console.log('PASS D-420/D-421 avviso esplicito in Genera orario; tabella dei risultati dentro la finestra');
 await p.locator('#gopv-nav [data-nav="prepare"], #gopv-nav >> text=Prepara la settimana').first().click();await p.waitForSelector('[data-shiftin]',{timeout:20000});await shot('prepara');
 await p.locator('[data-shiftin]').first().click();await delay(600);
 a.deepEqual(await p.evaluate(n=>{const r=D.entries.MER.find(r=>r.dipendente===n);return [r.e1,r.u1];},N),['10:00','16:00']);
 console.log('PASS D-413 turno fissato fuori orario: segnalato e spostato dentro con un clic');
 a.deepEqual(errors,[]);await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
