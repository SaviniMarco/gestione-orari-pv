'use strict';
// Fase 5 — nuova shell per aree (concept A) e Home 89, nel programma reale (server + SQLite + Chromium).
// Dati sintetici. Verifica: navigazione A–E alle 4 risoluzioni, nessuna sovrapposizione del menu,
// numeri della Home = fonti uniche (GOPVHours, GOPV86.numeric), criticità → funzione che le risolve,
// conteggi coerenti (badge = Home), aggiornamento in tempo reale, focus conservato, impostazione tempo pieno,
// ricerca Ctrl+K, C3 (nessuna frase al posto dei valori KPI), B5 (ricavi "4.200" = 4200 €).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'shell89-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
async function until(p,fn,arg,ms=5000){const t=Date.now();for(;;){if(await p.evaluate(fn,arg))return;if(Date.now()-t>ms)throw new Error('Timeout '+JSON.stringify(arg)+' stato: '+await p.evaluate(()=>document.querySelector('#panels>.panel.on')?.id+' '+[...document.querySelectorAll('#gopv-nav .on')].map(x=>x.dataset.nav))+' :: '+String(fn).slice(0,80));await delay(80);}}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));
 // Regressione: la costruzione ritardata dei pannelli all'avvio riportava alla Home chi aveva già cambiato schermata.
 await p.locator('#gopv-nav [data-nav="ferie"]').click();await p.locator('#p-ferie.on').waitFor();await delay(2500);
 a.equal(await p.evaluate(()=>document.querySelector('#panels>.panel.on')?.id),'p-ferie','dopo l\'avvio il programma è tornato alla Home da solo');
 console.log('PASS avvio: una schermata aperta subito dopo il caricamento resta aperta (nessun ritorno automatico alla Home)');
 await p.evaluate(()=>{const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];const names=['ROSSI A','BIANCHI B','VERDI C','NERI D','GIALLI E','BLU F'];
  const sh=[['09:00','13:00','14:00','18:00'],['12:00','20:00'],['09:00','15:00'],['14:00','20:00']];
  const entries=Object.fromEntries(days.map((g,gi)=>[g,names.flatMap((n,i)=>(i+gi)%6===5?[]:[{dipendente:n,_grp:'VENDITA',dept:'VENDITA',_slot:0,...(s=>({e1:s[0],u1:s[1],...(s[2]?{e2:s[2],u2:s[3]}:{})}))(sh[(i+gi)%4])}])]));
  entries.MER=entries.MER.filter(r=>r.dipendente!=='VERDI C');entries.MER.push({dipendente:'VERDI C',causale:'FERIE',_grp:'VENDITA'});
  Object.assign(D,{nome_pv:'PV Demo',codice_negozio:'DEMO1',nome_manager:'Manager Demo',week_start:'2026-12-07',week_status:'bozza',week_status_by_week:{'2026-12-07':'bozza'},entries,gruppi_presidio:[{nome:'VENDITA',righe:2}],
   turni_db:Object.fromEntries(names.map((n,i)=>[n,{nome:n,matricola:'00'+i,fte:i<4?40:24,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,turni:{A:{},B:{},C:{}}}])),_dipOrdine:names});
  D.produttivita.prod_bdg=150;D.produttivita.giorni=days.map((g,i)=>({...(D.produttivita.giorni||[])[i],ricavi_bdg:'4.200'}));
  document.getElementById('wkstart').value='2026-12-07';updateWkLbl();buildTabs();v68ShowHome();});
 await p.locator('.gopv-home').waitFor();

 // Navigazione per aree a 4 risoluzioni: ogni voce apre il suo pannello, il menu non copre il contenuto.
 const items=await p.evaluate(()=>GOPVShell.ITEMS.filter(x=>x.panels.length&&x.menu).map(x=>({id:x.id,panels:x.panels})));
 a.equal(items.length,16);// D-393: + «Reparti e regole di reparto» (menu Persone);// D-387: + «Prepara la settimana» e «Lavori della settimana» (menu «La settimana»);// UX ciclo 2 (D-371): «Resoconto settimane» è una scheda di «Report e resoconto» (resta in ITEMS per Cerca);// EV-05: + «Attività operative»;// T-271: + «Resoconto settimane»;// T-269: + «Excel unico del negozio»;// UX-20: + «Backup e ripristino» (schermata normale);// P1-6: + «Calendario annuale»;// UI 90: «Riepilogo settimana» non è più una voce (dati nella griglia; stampa in Report e storico, D-15)
 for(const [w,h] of [[1024,768],[1280,720],[1366,768],[1920,1080]]){await p.setViewportSize({width:w,height:h});
  for(const it of items){await p.locator(`#gopv-nav [data-nav="${it.id}"]`).click();
   await until(p,({id,panels})=>{const on=document.querySelector('#panels>.panel.on')?.id?.slice(2);return panels.includes(on)&&document.querySelector(`#gopv-nav [data-nav="${id}"]`).classList.contains('on');},it);
   const geo=await p.evaluate(()=>({nav:document.getElementById('gopv-nav').getBoundingClientRect().right,panel:document.querySelector('#panels>.panel.on').getBoundingClientRect().left}));
   a.ok(geo.panel>=geo.nav-1,`${w}×${h} ${it.id}: il menu copre il pannello (${geo.nav} > ${geo.panel})`);}
  console.log(`PASS menu per aree ${w}×${h}: 10 voci aprono il pannello giusto, voce attiva evidenziata, nessuna sovrapposizione`);}
 await p.setViewportSize({width:1366,height:768});await p.locator('#gopv-nav [data-nav="home"]').click();await p.locator('.gopv-home').waitFor();

 // Numeri della Home = fonti uniche.
 const ref=await p.evaluate(()=>{let h=0;for(const g of Object.keys(D.entries))for(const r of D.entries[g])h+=GOPVHours.rowHours(r);return {h};});
 const kpi=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('.gopv-home .kpi')].map(k=>[k.querySelector('.l').textContent,k.querySelector('.v').textContent.trim()])));
 a.equal(kpi['Ore pianificate'],ref.h.toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' h');
 a.equal(kpi['Ricavi budget'],'29.400 €','B5: "4.200" deve valere 4200 €');
 a.equal(kpi['Produttività pianificata'],(29400/ref.h).toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' €/h');
 a.equal(kpi['Ferie e assenze'],'1 gg');a.equal(kpi['Persone in turno'],'6 / 6');
 console.log('PASS Home: ore = GOPVHours, ricavi "4.200" = 29.400 €, produttività = ricavi/ore, assenze');

 // Conteggi coerenti: badge = pulsante prossima azione = righe "Blocca" del modello raggruppato.
 const counts=await p.evaluate(()=>{const m=GOPVHome.model(D);return {blocking:m.blocking,badge:document.querySelector('#gopv-nav [data-nav="controls"] .badge')?.textContent,next:document.querySelector('.gopv-home .next').textContent,rows:m.issues.filter(x=>x.sev==='blocca').length,slots:m.issues.filter(x=>x.code==='PRESIDIO_MINIMO').every(x=>x.n>=1)};});
 a.ok(counts.blocking>0);a.equal(counts.rows,counts.blocking);
 // Badge allineato in modo sincrono al ridisegno della Home (nessuna finestra con numeri diversi).
 await p.evaluate(()=>{D.entries.LUN[1].u1='19:00';GOPVHome.render(true);});
 const sync=await p.evaluate(()=>[GOPVHome.current(D).blocking,document.querySelector('#gopv-nav [data-nav="controls"] .badge')?.textContent,document.querySelector('.gopv-home .next').textContent]);
 a.equal(sync[1],String(sync[0]),'badge non allineato alla Home');a.match(sync[2],new RegExp('Risolvi '+sync[0]+' criticità'));
 await p.evaluate(()=>{D.entries.LUN[1].u1='20:00';GOPVHome.render(true);});
 a.match(counts.next,new RegExp('Risolvi '+counts.blocking+' criticità'));
 console.log(`PASS criticità: badge, prossima azione ed elenco riportano lo stesso numero (${counts.blocking})`);
 // Criticità → funzione che la risolve (Fase 12: righe dentro i gruppi per tipo, .w95-it).
 const day=await p.evaluate(()=>{const i=[...document.querySelectorAll('.gopv-home .w95-it')].findIndex(r=>/presidio minimo/.test(r.textContent));const r=document.querySelectorAll('.gopv-home .w95-it')[i];const d=r.textContent.match(/(LUN|MAR|MER|GIO|VEN|SAB|DOM)/)[1];r.querySelector('button').click();return d;});
 await until(p,d=>document.getElementById('p-'+d)?.classList.contains('on'),day);
 a.equal(await p.evaluate(()=>document.querySelector('#gopv-nav [data-nav="planning"]').classList.contains('on')),true);
 console.log('PASS «Risolvi» su un presidio scoperto apre la pianificazione di '+day);

 // Tempo reale: una modifica ai turni aggiorna la Home senza ricaricare.
 await p.locator('#gopv-nav [data-nav="home"]').click();await p.locator('.gopv-home').waitFor();
 await p.evaluate(()=>{D.entries.LUN[0].u2='19:00';setMod();document.body.dispatchEvent(new Event('change',{bubbles:true}));});
 const expected=(ref.h+1).toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' h';
 await until(p,e=>[...document.querySelectorAll('.gopv-home .kpi')].find(k=>k.querySelector('.l').textContent==='Ore pianificate')?.querySelector('.v').textContent===e,expected,3000);
 console.log('PASS tempo reale: +1 h su un turno → Home aggiornata a '+expected+' senza ricaricare');

 // Impostazioni: tempo pieno; focus conservato durante aggiornamenti; valore non valido rifiutato.
 a.equal(await p.locator('#gopv-nav [data-nav="settings"]').count(),0,'nessuna voce doppia «Impostazioni del negozio»');
 a.ok(!/[A-E] · /.test(await p.locator('#gopv-nav').innerText()),'sezioni del menu senza lettere A–E');
 await p.evaluate(()=>gopvOpenStore());await p.locator('#p-rules #u-ft-rule').waitFor();
 a.match(await p.locator('#p-rules #u-ft-rule').innerText(),/FTE.*Produttività/s,'spiegazione di a cosa serve');
 await p.locator('#p-rules #u-ft-rule [data-u="ft"]').click();const ft=p.locator('#gopv-ft');await ft.fill('7');
 await p.evaluate(()=>{D.entries.LUN[0].u2='18:00';setMod();document.body.dispatchEvent(new Event('change',{bubbles:true}));});await delay(1800);
 a.equal(await ft.evaluate(x=>x===document.activeElement&&x.value),'7','focus o testo persi durante un aggiornamento');
 await p.locator('#gopv-settings [data-x="1"]').click();a.match(await p.locator('#gopv-ft-err').textContent(),/tra 10 e 60/);
 a.equal(await p.evaluate(()=>D.ore_full_time),undefined);
 await ft.fill('38');await ft.press('Enter');await p.locator('#gopv-settings').waitFor({state:'detached'});
 a.equal(await p.evaluate(()=>D.ore_full_time),38);a.equal(await p.evaluate(()=>GOPV86.fullTimeHours(D)),38);
 await until(p,()=>/tempo pieno: 38 h/.test(document.querySelector('#p-rules #u-ft-rule')?.textContent||''),null,3000);
 await p.locator('#gopv-nav [data-nav="home"]').click();
 await until(p,()=>/tempo pieno 38 h/.test(document.querySelector('.gopv-home .sub').textContent)&&/5,5 FTE/.test(document.querySelector('.gopv-home .kpi .d').textContent));
 console.log('PASS impostazioni: tempo pieno 38 h salvato, FTE ricalcolati (208/38 = 5,5), 7 h rifiutato, focus conservato');

 // Ricerca Ctrl+K.
 await p.keyboard.press('Control+k');await p.locator('#gopv-palette input').fill('verifica');await p.keyboard.press('Enter');
 await p.locator('#p-controls.on').waitFor();
 await p.keyboard.press('Control+k');await p.locator('#gopv-palette input').fill('pianificazione sab');await p.keyboard.press('Enter');await p.locator('#p-SAB.on').waitFor();
 console.log('PASS Ctrl+K: «verifica» → controllo, «pianificazione sab» → sabato');

 // C3: nella pianificazione nessun KPI mostra una frase al posto del valore.
 await until(p,()=>document.querySelectorAll('#panels>.panel.on .v68-kpi .v').length>=6); // indicatori disegnati in modo asincrono
 const vals=await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on .v68-kpi .v')].map(x=>x.textContent.trim()));
 a.ok(vals.length>=6);for(const v of vals)a.ok(v.length<=16&&!/imposta|servono|inserisci/i.test(v),'C3: valore KPI testuale «'+v+'»');
 a.ok(vals.includes('29.400 €'),'B5 nella pianificazione: '+vals.join(' | '));
 console.log('PASS C3/B5 pianificazione: valori KPI numerici o «—», ricavi 29.400 €');

 // Menu comprimibile.
 await p.locator('#gopv-nav [data-tool="compact"]').click();
 a.equal(await p.evaluate(()=>Math.round(document.getElementById('gopv-nav').getBoundingClientRect().width)),56);
 a.ok(await p.evaluate(()=>document.querySelector('#panels>.panel.on').getBoundingClientRect().left>=56));
 await p.locator('#gopv-nav [data-tool="compact"]').click();
 console.log('PASS menu comprimibile: 56 px, contenuto mai coperto');
 a.deepEqual(errors,[],errors.join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
