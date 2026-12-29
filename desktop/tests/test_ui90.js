'use strict';
// UI 90 · nuove schermate nel programma reale (server desktop + Chromium), solo dati sintetici.
// Griglia settimanale (tastiera, errori, focus durante aggiornamenti, annulla/ripeti), vista giorno (copertura = audit,
// conteggio presenti verificato a mano), anagrafica, assenze (v73), regole (due archivi orari), Colab (fonte unica dei
// blocchi), pubblicazione, 4 risoluzioni senza scorrimento orizzontale, nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ui90-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const nav=async id=>{await require('./_voce')(p,id);await p.locator('#panels>.panel.on>.ui90').waitFor();};
 const mins=(n,g)=>p.evaluate(([n,g])=>{const r=(D.entries[g]||[]).find(x=>x.dipendente===n);return r?GOPVHours.rowMinutes(r):0;},[n,g]);
 const cell=(n,g)=>p.locator(`#u-week td[data-cell="${n}|${g}"]`);
 const editor=p.locator('#u-week input.u-cell-in');

 // 1. Griglia settimanale: una schermata per tutta la settimana, una cella per persona e giorno.
 await nav('planning');
 const shape=await p.evaluate(()=>({cells:document.querySelectorAll('#u-week td[data-cell]').length,people:Object.keys(D.turni_db).length,legacyVisible:[...document.querySelectorAll('#panels>.panel.on>:not(.ui90)')].some(e=>e.offsetParent)}));
 a.equal(shape.cells,shape.people*7);a.equal(shape.legacyVisible,false,'nessun contenuto della vecchia schermata visibile');
 console.log(`PASS griglia: ${shape.people} persone × 7 giorni in una sola schermata, vecchia vista nascosta`);

 // 2. Modifica da tastiera: clic, scrittura, Invio salva e scende; Tab va a destra; Canc svuota.
 await cell('ROSSI ANNA','MAR').click();await editor.waitFor();await editor.fill('9-13 15-19');await editor.press('Enter');
 a.equal(await mins('ROSSI ANNA','MAR'),480);
 await p.waitForFunction(()=>document.activeElement?.dataset?.cell==='BIANCHI LUCA|MAR');
 await p.keyboard.type('1');await editor.waitFor();a.equal(await editor.inputValue(),'1','la digitazione apre l’editor con il primo carattere');
 await editor.fill('10-14');await editor.press('Tab');a.equal(await mins('BIANCHI LUCA','MAR'),240);
 await p.waitForFunction(()=>document.activeElement?.dataset?.cell==='BIANCHI LUCA|MER');
 await p.keyboard.press('ArrowLeft');await p.waitForFunction(()=>document.activeElement?.dataset?.cell==='BIANCHI LUCA|MAR');
 await p.keyboard.press('Delete');a.equal(await mins('BIANCHI LUCA','MAR'),0);
 a.equal(await p.evaluate(()=>D.entries.MAR.some(r=>r.dipendente==='BIANCHI LUCA')),true,'Canc svuota la cella senza eliminare la riga');
 console.log('PASS griglia: Invio salva e scende, digitazione apre l’editor, Tab a destra, frecce, Canc svuota senza cancellare righe');

 // 3. Valore non valido: messaggio, nessun salvataggio, Esc annulla.
 const before=await mins('ROSSI ANNA','GIO');
 await cell('ROSSI ANNA','GIO').click();await editor.fill('13-9');await editor.press('Enter');
 await p.locator('#u-err').filter({hasText:/fine deve essere dopo/}).waitFor();
 a.equal(await editor.getAttribute('aria-invalid'),'true');a.equal(await mins('ROSSI ANNA','GIO'),before,'valore non valido non salvato');
 await editor.press('Escape');await editor.waitFor({state:'detached'});a.equal(await mins('ROSSI ANNA','GIO'),before);
 console.log('PASS griglia: orario non valido segnalato e non salvato; Esc annulla');

 // 4. Aggiornamento esterno durante la digitazione: editor, valore e focus restano.
 await cell('VERDI SARA','VEN').click();await editor.fill('10-1');
 await p.evaluate(()=>{const r=D.entries.DOM.find(x=>x.dipendente==='NERI PAOLO');if(r){r.e1='11:00';}setMod();GOPVUI.refresh();});await delay(250);
 a.equal(await editor.inputValue(),'10-1');a.equal(await editor.evaluate(e=>document.activeElement===e),true);
 await editor.press('End');await p.keyboard.type('6');await editor.press('Enter');a.equal(await mins('VERDI SARA','VEN'),360);
 console.log('PASS griglia: un aggiornamento in tempo reale non chiude l’editor né sposta il focus');

 // 5. Annulla e ripeti (UX-08: solo nella barra in alto, stessa cronologia del programma).
 await cell('ROSSI ANNA','DOM').click();await editor.fill('ferie');await editor.press('Enter');
 a.equal(await p.evaluate(()=>D.entries.DOM.find(r=>r.dipendente==='ROSSI ANNA')?.causale),'FERIE');
 await p.locator('#gopv-top-undo').click();await delay(200);
 a.notEqual(await p.evaluate(()=>D.entries.DOM.find(r=>r.dipendente==='ROSSI ANNA')?.causale||''),'FERIE');
 await p.locator('#gopv-top-redo').click();await delay(200);
 a.equal(await p.evaluate(()=>D.entries.DOM.find(r=>r.dipendente==='ROSSI ANNA')?.causale),'FERIE');
 a.match(await cell('ROSSI ANNA','DOM').innerText(),/FERIE/i);
 console.log('PASS griglia: annulla e ripeti aggiornano dato e vista');

 // 6. Vista giorno: copertura = audit; presenti ricontati a mano; minimo e fabbisogno coerenti.
 await p.evaluate(()=>gopvShowDay('LUN'));await p.locator('#p-LUN.on .ui90').filter({hasText:'Fasce orarie'}).waitFor();
 const cov=await p.evaluate(()=>{const c=GOPVWeek.dayCoverage(D,'LUN',GOPVWeek.demand(D)),au=GOPVWeekAudit.forState(D).coverage('LUN');
  const seg=r=>GOPVHours.segments(r),abs=r=>/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i.test(String(r.causale||''));
  const manual=c.slots.map(s=>D.entries.LUN.filter(r=>r.dipendente&&!abs(r)&&seg(r).some(x=>x.from<=s.t&&x.to>=s.t+c.gran)).length);
  const issues=GOPVHome.current(D).issues.filter(x=>x.code==='PRESIDIO_MINIMO'&&x.day==='LUN').reduce((t,x)=>t+(GOPVHours.endMin(x.until)-GOPVHours.startMin(x.time))/60,0);
  return {n:c.slots.length,same:JSON.stringify(c.slots.map(s=>[s.t,s.have,s.present,s.required]))===JSON.stringify(au.slots.map(s=>[s.t,s.have,s.present,s.required])),
   presentOk:c.slots.every((s,i)=>s.present===manual[i]),haveLe:c.slots.every(s=>s.have<=s.present),
   shortOk:c.slots.every(s=>s.shortage===(s.need==null?0:Math.max(0,s.need-s.have))),uncovered:c.uncovered,issues,needAbove:c.slots.some(s=>s.need>s.have)};});
 a(cov.n>0);a.equal(cov.same,true,'copertura della vista giorno identica a quella del controllo');a.equal(cov.presentOk,true,'presenti = conteggio manuale delle righe');
 a.equal(cov.haveLe,true,'chi conta nel presidio ≤ presenti');a.equal(cov.shortOk,true,'mancanti = max(0, fabbisogno − presenti)');
 a.equal(Math.round(cov.uncovered*100),Math.round(cov.issues*100),'ore sotto il minimo = ore delle criticità PRESIDIO_MINIMO');
 console.log(`PASS vista giorno: ${cov.n} fasce, copertura = audit, presenti ricontati, ${cov.uncovered} h sotto il minimo = criticità del controllo`);
 await p.evaluate(()=>{D.scheduler_cfg.presidio_min_default=9;setMod();GOPVUI.refresh();});await delay(250);
 const raised=await p.evaluate(()=>GOPVWeek.dayCoverage(D,'LUN',GOPVWeek.demand(D)).uncovered);a(raised>cov.uncovered,'alzando il minimo aumentano le ore scoperte in tempo reale');
 await p.evaluate(()=>{D.scheduler_cfg.presidio_min_default=1;setMod();GOPVUI.refresh();});
 console.log('PASS vista giorno: la modifica del minimo aggiorna subito la copertura');

 // 7. Anagrafica: modifica validata di un campo.
 await nav('db');await p.locator('#u-people tr[data-sel="GIALLI MARTA"]').click();
 const fte=p.locator('#p-db .ui90 [data-f="fte"]');await fte.fill('abc');await fte.press('Tab');
 a.equal(await fte.getAttribute('aria-invalid'),'true');a.equal(await p.evaluate(()=>D.turni_db['GIALLI MARTA'].fte),40);
 await fte.fill('38');await fte.press('Tab');await p.waitForFunction(()=>D.turni_db['GIALLI MARTA'].fte===38);
 console.log('PASS anagrafica: valore non valido rifiutato, ore contratto 38 salvate');
 { // Collaudo 95.0.0: nella scheda un giorno senza turno né «R» è «—» (non pianificato), non «riposo».
  const cells=()=>p.locator('#p-db .ui90 h3:has-text("Turni della settimana") + table td').allInnerTexts();
  const exp=await p.evaluate(()=>GOPVWeek.DAYS.map(g=>{const r=GOPVWeek.rowFor(D,g,'GIALLI MARTA');return r&&r.riposo_esplicito?'riposo':GOPVWeek.text(r)||'—';}));
  a.deepEqual((await cells()).map(x=>x.trim()),exp);
  const free=await p.evaluate(()=>GOPVWeek.DAYS.find(g=>!GOPVWeek.rowFor(D,g,'GIALLI MARTA')));
  if(free){
   await p.evaluate(g=>{GOPVWeek.writeCell(D,'GIALLI MARTA',g,GOPVWeek.parse('R'));setMod();},free);
   await p.locator('#u-people tr[data-sel="GIALLI MARTA"]').click();
   await p.waitForFunction(g=>{const i=GOPVWeek.DAYS.indexOf(g);const t=[...document.querySelectorAll('#p-db .ui90 h3')].find(h=>/Turni della settimana/.test(h.textContent))?.nextElementSibling?.querySelectorAll('td')[i];return t&&t.textContent.trim()==='riposo';},free);
   await p.evaluate(g=>{GOPVWeek.writeCell(D,'GIALLI MARTA',g,GOPVWeek.parse(''));setMod();},free);}
  console.log('PASS anagrafica: giorno vuoto = «—» (non pianificato), «riposo» solo con «R»'+(free?' ('+free+')':''));}

 // 8. Assenze: inserimento con il percorso esistente (v73SaveCalendarEvent) e riflesso in griglia.
 await nav('ferie');await p.locator('#p-ferie .ui90 [data-u="new"]').click();
 await p.locator('[data-ff="dipendente"]').selectOption('NERI PAOLO');await p.locator('[data-ff="tipo"]').selectOption('ferie');
 await p.locator('[data-ff="data_dal"]').fill('2026-12-10');await p.locator('[data-ff="data_al"]').fill('2026-12-11');
 await p.locator('#p-ferie .ui90 [data-u="save"]').click();
 await p.waitForFunction(()=>D.ferie_annuali?.['2026']?.['NERI PAOLO']?.['2026-12-10']&&D.ferie_annuali['2026']['NERI PAOLO']['2026-12-11']);
 a.match(await p.locator('#u-cal td[data-cal="NERI PAOLO|2026-12-10"]').innerText(),/\S/);
 console.log('PASS assenze: ferie 10–11 dicembre salvate nel calendario e visibili nella matrice');

 // 9. Regole: un argomento alla volta; orario in un solo punto (letto anche dalla Produttività); minimo unico.
 await nav('rules');a.equal(await p.locator('#p-rules .ui90 .u-topic').count()>=10,true,'elenco degli argomenti');
 await nav('negozio');a.equal(await p.locator('#p-rules .ui90 .u-topic[aria-current="true"]').getAttribute('data-k'),'orari','orari nella pagina Negozio e orari');
 const sab=p.locator('#p-rules .ui90 input[data-ob="SAB"]');await sab.fill('25:00');await sab.press('Tab');
 a.equal(await sab.getAttribute('aria-invalid'),'true');
 await sab.fill('21:30');await sab.press('Tab');
 a.deepEqual(await p.evaluate(()=>[D.scheduler_cfg.chiusura_gg.SAB,GOPVOpening.base(D,'SAB').b,GOPV86UI.open('SAB')[1],D.produttivita.orari_apertura_gg?.SAB??null]),['21:30','21:30',21*60+30,null],'orario unico: Regole, Produttività, nessuna copia');
 await nav('rules');await p.locator('#p-rules .ui90 .u-topic[data-k="presidio"]').click();
 a.equal(await p.locator('#p-rules .ui90 [data-ob="SAB"]').count(),0,'si vede solo l’argomento scelto');
 const pm=p.locator('#p-rules .ui90 [data-num="scheduler_cfg.presidio_min_default"]');await pm.fill('2');await pm.press('Tab');
 a.deepEqual(await p.evaluate(()=>[D.scheduler_cfg.presidio_min_default,D.scheduler_cfg.rules_v61.limiti.presidio_min_default,_prod85Min(),GOPV86UI.slotTable('LUN')[0].minimum]),[2,2,2,2],'minimo unico: Regole, Produttività, confronto per fascia');
 await p.locator('#p-rules .ui90 [data-u="mode"][data-k$="presidio_min_generale|soft"]').click();
 a.equal(await p.evaluate(()=>D.scheduler_cfg.rules_v61.vincoli.presidio_min_generale),'soft');
 console.log('PASS regole: un argomento alla volta, orario non valido rifiutato, chiusura SAB unica per Regole e Produttività, minimo unico, modalità salvata');

 // 10. Colab: blocchi da una fonte unica, anche nella vista classica.
 await p.evaluate(()=>{D.turni_db['BRUNI LIA'].fless=false;setMod();});await nav('colab');
 const blk=await p.evaluate(()=>GOPVColab.blockers(D).map(x=>x.text));a(blk.some(t=>t.startsWith('BRUNI LIA')));
 a.match(await p.locator('#p-colab .ui90').innerText(),/BRUNI LIA: manca un turno fisso/);
 a.equal(await p.locator('#p-colab .ui90').getByRole('button',{name:'Crea il file per Colab'}).isDisabled(),true);
 await p.evaluate(()=>{D.turni_db['BRUNI LIA'].fless=true;setMod();GOPVUI.refresh();});await delay(250);
 // D-401: tolti i dati mancanti decide lo stesso esito di «Prepara»: o si crea il file, o il pulsante porta alla decisione
 const gt=await p.evaluate(()=>GOPV94Prepare.gate());console.log('   esito unico:',JSON.stringify(gt));
 if(gt.go)a.equal(await p.locator('#p-colab .ui90').getByRole('button',{name:'Crea il file per Colab'}).isDisabled(),false);
 else{a.equal(await p.locator('#p-colab .ui90').getByRole('button',{name:gt.t}).isEnabled(),true);a.equal(await p.locator('#p-colab .ui90').getByRole('button',{name:'Crea il file per Colab'}).count(),0);}
 console.log('PASS Colab: blocchi calcolati da GOPVColab.blockers, pulsante attivo solo quando i dati sono pronti');

 // 11. Pubblicazione: Valida con criticità bloccanti viene respinta dal controllo esistente.
 await nav('controls');const blocking=await p.evaluate(()=>GOPVHome.current(D).blocking);
 await p.locator('#p-controls .ui90').getByRole('button',{name:'Valida',exact:true}).click();await delay(400);
 if(blocking)a.equal(await p.evaluate(()=>D.week_status),'bozza','con criticità bloccanti la settimana resta in bozza');
 a.match(await p.locator('#p-controls .ui90').innerText(),/Esito del controllo/);
 console.log(`PASS verifica e pubblica: ${blocking} criticità bloccanti, validazione gestita da v63SetWeekStatus`);

 // 12. Quattro risoluzioni: nessuno scorrimento orizzontale della pagina, intestazione uniforme in ogni sezione.
 const ids=['home','db','rules','prod','ferie','planning','colab','controls','report'];
 for(const [w,h] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){await p.setViewportSize({width:w,height:h});
  for(const id of ids){await require('./_voce')(p,id);await delay(150);
   const r=await p.evaluate(()=>({over:document.documentElement.scrollWidth-innerWidth,head:id=>0,hasHead:!!document.querySelector('#panels>.panel.on .u-head, #panels>.panel.on .gopv-home')}));
   a(r.over<=1,`${w}×${h} ${id}: ${r.over}px di scorrimento orizzontale`);a.equal(r.hasHead,true,`${id}: intestazione del design system`);}
  console.log(`PASS ${w}×${h}: ${ids.length} sezioni senza scorrimento orizzontale, stessa intestazione`);}

 // 13. Persistenza: i dati modificati dalle nuove schermate arrivano nel database.
 await p.evaluate(()=>GOPVDesktop.saveState(JSON.stringify(D),'manual'));
 const st=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
 a.equal(st.turni_db['GIALLI MARTA'].fte,38);a.equal(st.scheduler_cfg.chiusura_gg.SAB,'21:30');a(st.ferie_annuali['2026']['NERI PAOLO']['2026-12-10']);
 a.equal(st.entries.VEN.find(r=>r.dipendente==='VERDI SARA').e1,'10:00');
 console.log('PASS SQLite: anagrafica, regole, assenze e turni modificati nelle nuove schermate riletti dal database');
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
