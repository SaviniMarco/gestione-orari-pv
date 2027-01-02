'use strict';
// Giro 98.9.0 (Marco 23/12) nel programma reale (server + SQLite + Chromium), dati sintetici del negozio Ravenna.
// D-404 correzioni rapide · D-405 pre-apertura/post-chiusura e bozze dei campi.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');const delay=t=>new Promise(r=>setTimeout(r,t)),SHOT=process.env.GOPV_SHOT;
const home=fs.mkdtempSync(path.join(os.tmpdir(),'g2312-'));fs.mkdirSync(home+'/Documents');let b;
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
process.on('exit',()=>srv.kill());
(async()=>{let info;for(let i=0;i<300&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(home+'/GestioneOrariPV/server.json'))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});const errors=[],dialogs=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(p,'si',dialogs);
 const ready=()=>p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));const shot=async n=>{if(SHOT)await p.screenshot({path:SHOT+'/'+n+'.png'});};
 await p.goto('http://127.0.0.1:'+info.port);await ready();await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await ready();await delay(5000);
 // ---- D-404 nomi interi a 1366
 await p.setViewportSize({width:1366,height:768});await p.evaluate(()=>v68ShowPlanning());await delay(600);await p.waitForSelector('.u-week,.u-day');
 const cut=await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on .u-week tbody th, #panels>.panel.on .u-week tbody td:first-child')].flatMap(c=>[...c.querySelectorAll('*')]).filter(e=>e.children.length===0&&/[A-Z]{3}/.test(e.textContent)&&getComputedStyle(e).overflow!=='visible'&&e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim()));
 a.deepEqual(cut,[],'nessun nome tagliato in Pianificazione a 1366');console.log('PASS D-404 nomi interi in Pianificazione a 1366');
 await p.setViewportSize({width:1920,height:1080});
 // ---- D-405 Regole › Orari
 await p.evaluate(()=>gopvOpenRules('orari'));const R='#p-rules ';await p.waitForSelector(R+'[data-ux405="pre"]');
 const f=(k,g,x)=>p.locator(R+`[data-fo="${k}|${g}|${x}"]`);
 await f('pre','LUN','minuti').click();await p.keyboard.type('60');await p.keyboard.press('Tab');await delay(300);
 await p.evaluate(()=>GOPVUI.rerender());a.equal(await f('pre','LUN','minuti').inputValue(),'60','minuti restano senza persone');
 a.match(await p.locator(R+'td:has([data-fo="pre|LUN|minuti"])').innerText(),/mancano le persone/);
 a.equal(await p.evaluate(()=>document.activeElement.dataset.fo),'pre|LUN|min','Tab passa alle persone');
 await p.keyboard.type('4');await p.keyboard.press('Tab');await delay(300);await p.keyboard.type('1');await p.keyboard.press('Tab');await delay(300);await p.keyboard.type('1');await p.keyboard.press('Tab');await delay(400);
 a.match(await p.locator(R+'td:has([data-fo="pre|LUN|minuti"])').innerText(),/Dalle 08:00 alle 09:00: 4 persone, di cui almeno 1 responsabile e 1 con le chiavi/);
 a.match(await p.locator(R+'[data-ux405="pre"]').innerText(),/Nessuna figura di responsabilità/);
 // valore non valido: resta scritto e non si salva
 await f('pre','MAR','minuti').fill('50');await f('pre','MAR','minuti').blur();await delay(200);a.match(await p.locator(R+'[data-err="fuori-pre"]').innerText(),/passi di 15/);
 await p.evaluate(()=>{D.nome_manager='Altro salvataggio';GOPVUI.rerender();});a.equal(await f('pre','MAR','minuti').inputValue(),'50','la bozza sopravvive al ridisegno');
 // valore unico
 const all=(k,x)=>p.locator(R+`[data-foall="${k}|${x}"]`);await all('pre','minuti').fill('60');await p.evaluate(()=>GOPVUI.rerender());await all('pre','min').fill('3');await all('pre','resp').fill('1');
 a.equal(await all('pre','minuti').inputValue(),'60');await p.locator(R+'[data-ux405="pre"] [data-u="foall"]').click();await delay(400);
 a.deepEqual(await p.evaluate(()=>[...new Set(GOPVFuori.DAYS.filter(g=>!D.scheduler_cfg.chiuso_gg?.[g]).map(g=>JSON.stringify(GOPVFuori.general(D.scheduler_cfg,g,'pre'))))]),['{"minuti":60,"min":3,"resp":1}']);
 a.equal(await f('pre','MAR','minuti').inputValue(),'60');await p.locator(R+'[data-fomodo="post"]').selectOption('soft');await delay(200);
 await shot('fuori-regole');
 console.log('PASS D-405 Regole: quello che si scrive resta, valore unico per tutti i giorni, frase con orari, responsabili e chiavi');
 // scheda dipendente
 await p.evaluate(()=>v68ShowPeople('db'));await delay(400);
 await p.locator('#p-db tr[data-sel]').first().click();await delay(300);await p.locator('#p-db [data-sec="comp"] summary').first().click();await p.locator('#p-db [data-f="responsabilita"]').fill('Direttore');await p.locator('#p-db [data-f="responsabilita"]').blur();await delay(300);
 a.equal(await p.evaluate(()=>Object.values(D.turni_db).filter(x=>x.responsabilita==='Direttore').length),1,'campo salvato in scheda');
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.fuori_orario_v392);a.equal(pay.LUN[0].resp,1);a.equal(pay.LUN[0].responsabili.length,1);
 console.log('PASS D-405 scheda: «Figura di responsabilità» e file per Colab');
 // controllo finale: mancano persone e responsabili = errori; preferibile = avviso
 const ck=await p.evaluate(()=>{const c=JSON.stringify(D.scheduler_cfg.fuori_orario_v392);const q=()=>{const x=GOPVWeekAudit.forState(D).auditSchedule();return [x.errors,x.warnings].map(L=>L.filter(e=>e.code==='FUORI_ORARIO_MINIMO'&&e.message.startsWith('LUN')).map(e=>e.message));};
  const h=q();GOPVFuori.setModo(D,'pre','soft');const s=q();D.scheduler_cfg.fuori_orario_v392=JSON.parse(c);return {h,s};});
 a.equal(ck.h[0].length,2);a.ok(ck.h[0].some(m=>/0\/1 responsabili/.test(m)),JSON.stringify(ck.h));a.equal(ck.s[0].length,0);a.equal(ck.s[1].length,2);console.log('PASS D-405 controllo finale: persone e responsabili, obbligatoria blocca, preferibile avvisa');
 // Calendario: bozza, cambio giorno e ritorno, eredità
 await p.locator('#gopv-nav [data-nav="cal330"]').click();const C='#p-cal330 .ui90 ';await p.locator(C+'.c330-d[data-k="2026-12-16"]').click();await delay(300);
 const c=x=>p.locator(C+`[data-c330="${x}"]`);await c('fo_pre_minuti').fill('90');await p.evaluate(()=>GOPVUI.rerender());a.equal(await c('fo_pre_minuti').inputValue(),'90');
 await p.locator(C+'.c330-d[data-k="2026-12-17"]').click();await delay(200);a.equal(await c('fo_pre_minuti').inputValue(),'');await p.locator(C+'.c330-d[data-k="2026-12-16"]').click();await delay(200);a.equal(await c('fo_pre_minuti').inputValue(),'90');
 a.equal(await p.locator(C+'[data-c330-day]').getAttribute('data-dirty'),'1');await shot('fuori-cal');await p.locator(C+'[data-u="c330apply"]').click();await delay(500);
 a.deepEqual(await p.evaluate(()=>GOPVFuori.dateOverride(D,'2026-12-16','pre')),{minuti:90,min:3,resp:1});a.equal(await p.locator(C+'[data-c330-day]').getAttribute('data-dirty'),null);
 console.log('PASS D-405 Calendario: bozza del giorno conservata, campi vuoti ereditati');
 // Lavori
 await p.evaluate(()=>gopvShowLavori());await delay(300);const L='#p-lav101 ';if(!await p.locator(L+'[data-lav="nome"]').isVisible())await p.locator(L+'[data-u="lav-newtoggle"]').click();
 await p.locator(L+'[data-lav="nome"]').fill('Inventario prova');await p.locator(L+'[data-lav="da"]').fill('10:00');await p.evaluate(()=>GOPVUI.rerender());a.equal(await p.locator(L+'[data-lav="nome"]').inputValue(),'Inventario prova');
 console.log('PASS D-405 Lavori della settimana: il modulo non si svuota');
 // ---- D-406 Cancella orario
 const cnt=()=>p.evaluate(()=>GOPVCancella.count(D));
 await p.evaluate(()=>{const N=Object.keys(D.turni_db);for(const g of GG)for(const n of N)if(!(D.entries[g]||[]).some(x=>x.dipendente===n))D.entries[g].push({dipendente:n,_grp:D.turni_db[n].gruppo_presidio,solver_mode:'auto',turno:'',causale:'',e1:'',u1:'',e2:'',u2:''});GG.forEach(g=>renderDay(g));setMod();
  GOPVUI.commit(D=>{const L=D.entries.LUN.filter(r=>r.dipendente&&!r.causale);Object.assign(L[0],{e1:'09:00',u1:'13:00',generated_by_solver:false});Object.assign(L[1],{e1:'10:00',u1:'14:00',solver_mode:'locked'});});
  GOPVUI.commit(D=>{GOPVCancella.remember(D);for(const g of GG)for(const r of D.entries[g])if(r.dipendente&&!r.causale&&!(g==='LUN'&&r.solver_mode==='locked'))Object.assign(r,{e1:'10:00',u1:'14:00',e2:'15:00',u2:'19:00',generated_by_solver:true});});});
 await p.evaluate(()=>v68ShowPlanning());await delay(800);const full=await cnt();a.ok(full.colab>50&&full.bloccato===1,JSON.stringify(full));
 const dlg=async k=>{await p.locator('#panels>.panel.on [data-ux406]').click();await p.waitForSelector('#c406[open]');if(k==='prima')await shot('cancella');a.equal(await p.locator('#c406 [data-c="si"]').isDisabled(),true);await p.locator(`#c406 input[value="${k}"]`).check();await p.locator('#c406 [data-c="si"]').click();await delay(500);};
 await dlg('prima');a.deepEqual(await cnt(),{...full,colab:0,mano:1});
 await p.locator('[data-c406="annulla"] .c406-undo').last().click();await delay(500);a.deepEqual(await cnt(),full,'Annulla in un clic');
 await dlg('turni');a.deepEqual(await cnt(),{...full,colab:0,mano:0});await p.evaluate(()=>undo());a.deepEqual(await cnt(),full,'un solo passo di Annulla');
 await dlg('tutto');{const z=await cnt();a.equal(z.colab+z.mano+z.bloccato,0);await p.evaluate(()=>v68ShowPlanning());await delay(500);console.log('  dopo «Svuota tutta la settimana»:',JSON.stringify(z),'→',JSON.stringify(await cnt()));}await p.evaluate(()=>undo());a.deepEqual(await cnt(),full);
 await p.evaluate(()=>{_svuotaSettimanaAzione('scheduler');});a.equal((await cnt()).colab,0);await p.evaluate(()=>undo());a.deepEqual(await cnt(),full,'Svuota settimana: un solo passo di Annulla');
 console.log('PASS D-406 Cancella orario: riepilogo, tre scelte, Annulla in un clic',JSON.stringify(full));
 // Excel: andata e ritorno
 const x=await p.evaluate(()=>{const M=window.GOPVMaster98||window.GOPVMaster;const t=M.tables(D,2026);const r=M.inspect(D,t);return {n:r.changes?.length,e:r.errors?.slice(0,3),h:t['Orari negozio']?.[0]||Object.keys(t)};});
 a.deepEqual(x.e,[]);console.log('PASS D-405 Excel unico: esportato e riletto senza errori · differenze',x.n);
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');await b.close();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}process.exit(1);});
