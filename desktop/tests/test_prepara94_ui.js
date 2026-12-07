'use strict';
// Fase 11 · «Prepara la settimana» nel programma reale (server + SQLite + Chromium + motore Python), solo dati sintetici
// (tests/fixtures/prepara94_seed.js). Prova decisiva: il direttore vede la scopertura, ne capisce la causa, la risolve
// in pochi clic e ritrova la propria decisione rispettata nell'orario finale.
// 1. Home -> «Prepara la settimana»: una sola riga «Sabato 17–19 · Cassa · Minimo 3 · Al massimo 2 disponibili · Manca 1 persona».
// 2. «Risolvi»: spostare VENDITA UNO in cassa mostra prima della conferma che la vendita resta scoperta.
// 3. DIRETTORE DEMO (in turno 14–20) in cassa 17–19: «ore lavorate sempre 6»; conferma; stato «Nessuna impossibilità
//    evidente»; decisione salvata in SQLite nella settimana giusta; resta dopo riapertura e cambio settimana.
// 4. File per Colab -> motore Python -> importazione -> «Verifica e pubblica»: direttore 14–20 (6 h) in cassa 17–19,
//    cassa coperta, nessuna regola violata.
// 5. «Annulla» la decisione: il controllo finale contesta di nuovo il direttore in cassa.
// 6. Presa d'atto contro minimo ridotto: la presa d'atto lascia minimo e segnalazione; il minimo cambia solo la fascia.
// 7. Domenica: nessun riposo proposto o confermabile per l’unico disponibile con le chiavi; con un secondo titolare
//    la proposta esiste: «Lascia come preferenza» (solo indicazione) -> «Conferma e blocca» = «R»; cella vuota ≠ riposo.
// 8. Settimana pubblicata: sola lettura, nessuna modifica possibile dalla schermata.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/prepara94_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'prep94-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root};
const srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});
const engine="from pathlib import Path\nimport importlib.util,json,sys\np=next(Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('engine',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)\nd=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'));d['config']['tempo_max_a_s']=20;d['config']['n_workers']=2\nr=m.run_scheduler(d);Path(sys.argv[2]).write_text(json.dumps(r,ensure_ascii=False),encoding='utf-8')";
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred,what){for(let i=0;i<150;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Non salvato in SQLite: '+what);}
const ROW='Sabato 17–19 · Cassa · Minimo 3 · Al massimo 2 disponibili · Manca 1 persona',W='2026-12-07';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900},acceptDownloads:true});const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(20000);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV94Prepare&&window.GOPV94Equity);await p.waitForTimeout(4500);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');
 await saved(d=>d.turni_db?.['DIRETTORE DEMO']&&d.week_start===W,'scenario');

 // 1. dalla Home
 const card=p.locator('#p94-home');await card.waitFor();a.match(await card.innerText(),/Prepara la settimana · Mancanza certa · 1 mancanza da decidere/);
 await card.locator('[data-p94-open]').click();
 const pan=p.locator('#p-prepara94.on');await pan.waitFor();
 a.equal(await pan.locator('.p94-state').getAttribute('data-stato'),'Mancanza certa');
 const rows=pan.locator('.p94-row:not(.obiettivo)');a.equal(await rows.count(),1,'una sola riga: fasce consecutive unite');
 a.equal((await rows.first().locator('.txt').innerText()).trim(),ROW);
 await rows.first().locator('summary').click();a.match(await rows.first().innerText(),/Causa:[^\n]*CASSA TRE \(ferie\)/);
 a.equal(await pan.locator('[data-go]').isDisabled(),true,'con una mancanza aperta il file non si crea');
 console.log('PASS Home -> Prepara la settimana: «'+ROW+'», causa CASSA TRE (ferie); «Crea il file» bloccato');

 // 2. conseguenza visibile prima della conferma: VENDITA UNO in cassa lascia scoperta la vendita
 await rows.first().locator('[data-resolve]').click();
 let dlg=p.locator('dialog.p94-dlg[open]');await dlg.waitFor();
 const cand=await dlg.locator('.p94-cand').innerText();
 a.match(cand,/DIRETTORE DEMO — fuori presidio[^\n]*in turno 14–20/);a.match(cand,/VENDITA UNO — abilitato \(reparto principale Vendita\) · in turno 14–17/);a.match(cand,/CASSA TRE[^\n]*non disponibile/);
 const pickOf=async (who,opt)=>{const box=dlg.locator('.p94-cand>div',{hasText:who});await box.locator('label',{hasText:opt||/./}).locator('input[name=p94who]').first().check();await dlg.locator('[data-preview]:not([hidden])').waitFor();return dlg.locator('[data-preview]').innerText();};
 const pv1=await pickOf('VENDITA UNO',/sposta/);
 a.match(pv1,/VENDITA UNO: turno spostato da 14–17 a 16–19[\s\S]*Conseguenze:[\s\S]*Sabato 14–16 · Vendita · Minimo 1 · Al massimo 0 disponibili/,pv1);
 console.log('PASS conseguenza prima della conferma: VENDITA UNO in cassa -> «'+pv1.split('\n').find(l=>/Vendita · Minimo/.test(l)).replace(/^• /,'')+'»');

 // 3. direttore in cassa 17–19
 const pv2=await pickOf('DIRETTORE DEMO');
 a.match(pv2,/DIRETTORE DEMO già in turno 14–20\. Assegnazione in cassa 17–19\. Cassa da 2 a 3; ore lavorate sempre 6/,pv2);
 a.match(pv2,/Nessuna nuova mancanza certa altrove/);
 await dlg.locator('[data-assign]').click();await dlg.waitFor({state:'detached'});
 await p.waitForFunction(()=>document.querySelector('#p-prepara94 .p94-state')?.dataset.stato==='Nessuna impossibilità evidente');
 a.equal(await pan.locator('[data-go]').isDisabled(),false);
 a.match(await pan.locator('#p94-decisions').innerText(),/Copertura assegnata: DIRETTORE DEMO · Sabato 17–19 · Cassa · ore invariate · vincolante per Colab/);
 await saved(d=>(d.coperture_forzate_v92?.[W]||[]).some(x=>x.nome==='DIRETTORE DEMO'&&x.giorno==='SAB'&&x.dal==='17:00'&&x.al==='19:00'&&x.reparto==='CASSA'),'copertura');
 console.log('PASS direttore in cassa 17–19: «'+pv2.split('\n').find(l=>/ore lavorate/.test(l))+'»; stato «Nessuna impossibilità evidente»; decisione in SQLite');

 // riapertura e cambio settimana
 await p.reload();await ready();
 await p.evaluate(()=>{D.week_start='2026-12-14';document.getElementById('wkstart').value='2026-12-14';updateWkLbl();});
 a.equal(await p.evaluate(()=>(GOPV94Prepare.compute(),(D.coperture_forzate_v92||{})['2026-12-14']||[]).length),0,'nessuna decisione nell\'altra settimana');
 await p.evaluate(W=>{D.week_start=W;document.getElementById('wkstart').value=W;updateWkLbl();},W);
 const st=await p.evaluate(()=>{const r=GOPV94Prepare.compute();return {stato:r.analisi.stato,n:(D.coperture_forzate_v92||{})[D.week_start].length,dbg:r.analisi.righe.map(x=>x.testo)};});
 a.deepEqual({stato:st.stato,n:st.n},{stato:'Nessuna impossibilità evidente',n:1},JSON.stringify(st.dbg));
 console.log('PASS riapertura del programma e cambio settimana: decisione solo nella settimana '+W);

 // 4. file per Colab -> motore -> importazione -> controllo finale
 const msgs=[];await p.exposeFunction('__msg94',m=>msgs.push(m));await p.evaluate(()=>{const t=window.alert;window.alert=m=>{window.__msg94(String(m));return t(m);};});
 const exp=await p.evaluate(async()=>await _schExportJSON());a.ok(exp?.path,'file per Colab creato: '+msgs.join(' / '));
 const inp=JSON.parse(fs.readFileSync(exp.path,'utf8')),map=await p.evaluate(()=>D.ui_v66.solver_by_week[D.week_start].identity_map.names);
 const dirId=Object.keys(map).find(k=>map[k]==='DIRETTORE DEMO');
 a.ok((inp.coperture_forzate_v92||[]).some(x=>x.giorno==='SAB'&&x.reparto==='CASSA'),'decisione nel file per Colab');
 const lk=(inp.turni_manual_locked.SAB||[]).find(r=>r.nome===dirId);
 a.deepEqual([lk.e1,lk.u1],['14:00','20:00']);a.ok(lk.reparti_assegnati.some(s=>s.forzata&&s.gruppo==='CASSA'&&s.da==='17:00'&&s.a==='19:00'),JSON.stringify(lk));
 const outPath=path.join(root,'turni_output.json');
 execFileSync(process.env.GOPV_TEST_PYTHON||'python3',['-c',engine,exp.path,outPath],{timeout:120000,env:process.env});
 const out=JSON.parse(fs.readFileSync(outPath,'utf8'));
 console.log('motore:',out.solver_solution_mode,out.esito_v93?.codice);
 a.equal(out.esito_v93?.codice,'COMPLETO',JSON.stringify(out.esito_v93));
 const drow=out.turni.SAB.find(r=>r.nome===dirId);a.deepEqual([drow.e1,drow.u1],['14:00','20:00']);
 a.ok((drow.reparti_assegnati||[]).some(s=>s.gruppo==='CASSA'&&s.da==='17:00'&&s.a==='19:00'),JSON.stringify(drow));
 const choose=p.waitForEvent('filechooser');await p.evaluate(()=>v71ImportSolverNative());const picker=await choose;await picker.setFiles(outPath);
 const mode=p.locator('#gopv82-import-mode');try{await mode.waitFor({timeout:4000});await mode.getByRole('button',{name:'Sostituisci tutto'}).click();}catch{}
 await p.waitForFunction(()=>D.last_solver_import_v70?.status);
 const fin=await p.evaluate(()=>{const r=(D.entries.SAB||[]).find(x=>x.dipendente==='DIRETTORE DEMO');const au=v70AuditScheduleHard(false);
  return {row:r&&{e1:r.e1,u1:r.u1,e2:r.e2||''},rep:JSON.stringify(r),ok:au.ok,err:au.errors.slice(0,5),cassa:au.errors.filter(e=>/CASS/i.test(JSON.stringify(e)))};});
 a.deepEqual(fin.row,{e1:'14:00',u1:'20:00',e2:''},'turno del direttore invariato: 6 h');
 a.deepEqual(fin.cassa,[],'cassa coperta nel controllo finale');a.equal(fin.ok,true,JSON.stringify(fin.err));
 a.deepEqual(await p.evaluate(()=>(D.coperture_forzate_v92||{})[D.week_start].length),1,'decisione valida anche dopo l\'importazione');
 console.log('PASS export -> motore Python ('+out.esito_v93.codice+') -> import -> «Verifica e pubblica»: direttore SAB 14:00-20:00 (6 h) in cassa 17:00-19:00, nessun errore');

 // 5. annulla
 const reopen=async()=>{await p.evaluate(()=>GOPV94Prepare.show());await pan.waitFor();};
 await reopen();await pan.locator('[data-undo^="coperture_forzate_v92:"]').click();
 await saved(d=>!(d.coperture_forzate_v92?.[W]||[]).length,'annullamento');
 const au2=await p.evaluate(()=>v70AuditScheduleHard(false).errors.map(e=>e.code));
 a.ok(au2.includes('COPERTURA_NON_CONFERMATA'),'senza decisione registrata il direttore in cassa è contestato: '+au2.join(','));
 console.log('PASS annulla: decisione tolta (SQLite); il controllo finale contesta di nuovo il direttore in cassa (la copertura vale solo se decisa)');
 await p.evaluate('('+seed.toString()+')()');await reopen();// di nuovo la settimana di partenza (prima del calcolo)
 await p.waitForFunction(()=>document.querySelector('#p-prepara94 .p94-state')?.dataset.stato==='Mancanza certa');

 // 6. presa d'atto contro minimo ridotto
 const openRow=async()=>{await pan.locator('.p94-row:not(.obiettivo)',{hasText:'Sabato 17–19 · Cassa'}).locator('[data-resolve]').click();const d=p.locator('dialog.p94-dlg[open]');await d.waitFor();return d;};
 dlg=await openRow();await dlg.locator('[data-ack]').click();await dlg.waitFor({state:'detached'});
 await p.waitForFunction(()=>/presa in carico/.test(document.querySelector('#p-prepara94')?.innerText||''));
 const ack=await p.evaluate(()=>{const mAt=(r,cas,t)=>{const c=r.payload.config,o=[c.apertura_min_gg.SAB,c.chiusura_min_gg.SAB];const[hh,mm]=t.split(':');return GOPV95Presidi.reqAt(cas,'SAB',(+hh)*60+(+mm),o).min;};const r=GOPV94Prepare.compute();const cas=r.payload.gruppi_presidio.find(g=>g.nome==='CASSA');
  return {stato:r.analisi.stato,m:r.analisi.mancanze,aperte:r.analisi.mancanze_aperte,min:[mAt(r,cas,'17:00'),mAt(r,cas,'18:45')],intorno:[mAt(r,cas,'16:45'),mAt(r,cas,'19:00')],pa:r.payload.prese_atto_v94.length,pp:r.payload.proposta_parziale_richiesta_v94};});
 const intorno=ack.intorno;delete ack.intorno;a.deepEqual(ack,{stato:'Mancanza certa',m:1,aperte:0,min:[3,3],pa:1,pp:true});
 a.equal(await pan.locator('[data-go]').isDisabled(),false);a.match(await pan.locator('[data-go]').innerText(),/proposta parziale/);
 console.log('PASS presa d\'atto: minimo cassa SAB 17–19 resta 3, la mancanza resta segnalata, il file chiede una proposta parziale');
 await pan.locator('[data-undo^="prese_atto_v94:"]').click();await p.waitForFunction(()=>!/presa in carico/.test(document.querySelector('#p-prepara94')?.innerText||''));
 dlg=await openRow();await dlg.locator('[data-min]').fill('2');await dlg.locator('[data-setmin]').click();await dlg.waitFor({state:'detached'});
 const mn=await p.evaluate(()=>{const mAt=(r,cas,t)=>{const c=r.payload.config,o=[c.apertura_min_gg.SAB,c.chiusura_min_gg.SAB];const[hh,mm]=t.split(':');return GOPV95Presidi.reqAt(cas,'SAB',(+hh)*60+(+mm),o).min;};const r=GOPV94Prepare.compute();const cas=r.payload.gruppi_presidio.find(g=>g.nome==='CASSA');return {stato:r.analisi.stato,sab:['17:00','18:00','18:45'].map(t=>mAt(r,cas,t)),intorno:[mAt(r,cas,'16:45'),mAt(r,cas,'19:00')],pa:(r.payload.prese_atto_v94||[]).length};});
 a.notEqual(mn.stato,'Mancanza certa');a.deepEqual(mn.sab,[2,2,2]);a.deepEqual(mn.intorno,intorno,'le altre ore non cambiano');a.equal(mn.pa,0);
 await saved(d=>(d.minimi_fascia_v92?.[W]||[]).length===2,'minimo');
 console.log('PASS minimo ridotto: solo SAB 17:00 e 18:00 della cassa passano a 2 in questa settimana; stato «'+mn.stato+'»');
 while(await pan.locator('[data-undo^="minimi_fascia_v92:"]').count())await pan.locator('[data-undo^="minimi_fascia_v92:"]').first().click();

 // 7. domenica: proposta, preferenza, riposo confermato, cella vuota
 await p.evaluate(()=>{const c=D.scheduler_cfg;c.chiuso_gg.DOM=false;c.apertura_gg.DOM='10:00';c.chiusura_gg.DOM='19:00';
  D.entries.DOM=['CASSA DUE','VENDITA UNO','VENDITA DUE'].map(n=>({dipendente:n,causale:'FERIE',_grp:D.turni_db[n].gruppo_presidio}));
  D.rotazioni_history={};for(const w of ['2026-11-02','2026-11-09','2026-11-16','2026-11-23','2026-11-30'])D.rotazioni_history[w]={week_start:w,dipendenti:Object.fromEntries(Object.keys(D.turni_db).map(n=>[n,{ore:30,giorni:5,domeniche:n==='CASSA UNO'?1:0,sabati:1}]))};
  setMod();GOPV94Prepare.show();});
 const eq=pan.locator('#p94-equity');await eq.locator('summary.p94-h').waitFor();
 a.equal(await eq.locator('[data-eq="CASSA UNO|DOM"]').count(),0,'unico con chiavi: niente proposta');
 a.equal(await p.evaluate(()=>GOPV94Equity.confirm('CASSA UNO','DOM','prova')),false);
 a.equal(await p.evaluate(()=>GOPVWeek.editText(GOPVWeek.rowFor(D,'DOM','CASSA UNO'))),'');
 console.log('PASS domenica: niente riposo per l’unico disponibile con le chiavi');
 // 7b. con un secondo titolare di chiavi la proposta esiste: preferenza, poi «Conferma e blocca» = «R»; cella vuota ≠ riposo
 await p.evaluate(()=>{D.entries.DOM=D.entries.DOM.filter(r=>r.dipendente!=='VENDITA DUE');setMod();GOPV94Prepare.show();});
 await eq.locator('[data-eq="CASSA UNO|DOM"]').waitFor();
 a.match(await eq.innerText(),/CASSA UNO · domenica libera/i);
 const mot=await eq.locator('[data-eq="CASSA UNO|DOM"] details p').textContent();a.match(mot,/0\/2 domeniche di riposo nel mese/);
 await eq.locator('[data-eq="CASSA UNO|DOM"] [data-pref]').click();await eq.locator('[data-eq="CASSA UNO|DOM"] [data-cancel]').waitFor();
 const pr=await p.evaluate(()=>{const pl=GOPV92Coverage.dryRunPayload().payload;return {pref:pl.riposi_preferiti_v94,lk:(pl.turni_manual_locked.DOM||[]).filter(r=>r.nome==='CASSA UNO').length,cell:GOPVWeek.editText(GOPVWeek.rowFor(D,'DOM','CASSA UNO'))};});
 a.deepEqual(pr,{pref:[{nome:'CASSA UNO',giorno:'DOM'}],lk:0,cell:''},'preferenza: solo indicazione per Colab, niente «R»');
 await eq.locator('[data-eq="CASSA UNO|DOM"] [data-lock]').click();
 await p.waitForFunction(()=>GOPVWeek.editText(GOPVWeek.rowFor(D,'DOM','CASSA UNO'))==='R');
 const cf=await p.evaluate(()=>{const pl=GOPV92Coverage.dryRunPayload().payload;const lk=(pl.turni_manual_locked.DOM||[]).find(r=>r.nome==='CASSA UNO');
  return {pref:pl.riposi_preferiti_v94,lk:!!(lk&&lk.riposo_esplicito),empty:(pl.turni_manual_locked.DOM||[]).some(r=>r.nome==='CASSA TRE'),emptyPref:pl.riposi_preferiti_v94.some(x=>x.nome==='CASSA TRE')};});
 a.deepEqual(cf,{pref:[],lk:true,empty:false,emptyPref:false});
 await saved(d=>(d.riposi_v94?.[W]||[]).some(x=>x.nome==='CASSA UNO'&&x.stato==='confermato'),'riposo confermato');
 console.log('PASS domenica: proposta («'+mot.trim().slice(0,80)+'…»), preferenza = solo indicazione per Colab, «Conferma e blocca» = «R» vincolante; cella vuota di CASSA TRE: né riposo né preferenza');

 // 8. settimana pubblicata: sola lettura
 await p.evaluate(W=>{D.week_status_by_week[W]='pubblicata';D.week_status='pubblicata';GOPV94Prepare.show();},W);
 await p.waitForFunction(()=>/sola lettura/.test(document.querySelector('#p-prepara94 .sub')?.innerText||''));
 a.equal(await pan.locator('[data-resolve],[data-pref],[data-lock]').count(),0);a.equal(await pan.locator('[data-undo]:enabled').count(),0);
 a.equal(await p.evaluate(()=>GOPV94Prepare.acknowledge({giorno:'SAB',dal:'17:00',al:'19:00',reparto:'CASSA',testo:'x'})),false);
 console.log('PASS settimana pubblicata: schermata in sola lettura, nessuna decisione modificabile');

 a.deepEqual(errors,[],'nessun errore JavaScript');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
