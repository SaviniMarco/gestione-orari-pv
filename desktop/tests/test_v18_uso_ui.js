'use strict';
// Verifica esterna 18/12 su 98.7.0 (V18-01…V18-08): uso del programma da direttore, nel programma vero (server + Chromium).
// 1) primo avvio vuoto: nessuna «mancanza certa» senza dipendenti (V18-04);
// 2) negozio sintetico Ravenna (33 persone) + 1 turno a mano: Verifica e pubblica senza «0 bloccanti» accanto a «correggi le N criticità
//    bloccanti» (V18-03); produttività provvisoria con % leggibile (0,4%, non 0%) e stima a orario completo (V18-05);
//    indicatori di Pianificazione non tagliati a 1366×768 (V18-08); barra superiore visibile scorrendo (V18-06);
//    fase della settimana distinta dalla pagina aperta («sei qui», V18-07);
// 3) guida: F1 e «Guida» in ogni pagina = guida di QUELLA pagina; Informazioni = guida completa con la versione vera,
//    nessun nome superato (v60, Fogli giorno, Costruisci, Genera con Colab…) (V18-01/02);
// 4) giro di tutte le pagine e sottoschede: nessun errore JavaScript, nessun nome superato nel testo visibile.
// Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
const OLD=/\bv60\b|Fogli giorno|Export solver|Import turni|DB dipendenti|Costruisci|Genera con Colab|\bPDA\b/;
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'v18-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
const panelText=p=>p.evaluate(()=>{const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};return ([...document.querySelectorAll('#panels>.panel.on,[id^="p-"]')].find(vis)||document.body).innerText;});
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
 const go=async id=>{await require('./_voce')(p,id);await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav')&&window.GOPVGuida);await p.waitForFunction(()=>performance.now()>6000);

 // 1) primo avvio, nessun dipendente
 await go('home');
 const prep0=await p.evaluate(()=>{const x=GOPV94Prepare.compute().analisi;return {stato:x.stato,m:x.mancanze,primo:x.righe[0]?.testo};});
 a.equal(prep0.m,0,'V18-04 senza dipendenti nessuna mancanza certa');a.equal(prep0.stato,'Dati da completare');a.equal(prep0.primo,'Nessun dipendente da pianificare');
 const home0=await panelText(p);a.doesNotMatch(home0,/Mancanza certa/,'V18-04 Home al primo avvio');
 a.equal(await p.evaluate(()=>document.querySelector('[data-w95-home] .w95-todo, .gopv-home')?.innerText.includes('✓\nCrea l’orario')),false,'V18-04 «Prepara» non spuntata senza persone');
 console.log('PASS V18-04 primo avvio senza dipendenti: dati da completare, nessuna mancanza certa');

 // 2) negozio sintetico + 1 turno a mano (come la verifica di Marco)
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 a.equal(await p.evaluate(()=>Object.keys(D.turni_db).length),33);
 await go('planning');await p.locator('.u-grid td.c').first().click();await delay(250);await p.keyboard.type('9-13');await p.keyboard.press('Enter');await delay(2000);
 const kp=await p.evaluate(()=>({t:document.querySelector('.u-kpis.t').innerText.replace(/\s+/g,' '),cut:[...document.querySelectorAll('.u-kpis.t *')].filter(e=>e.getBoundingClientRect().width>0&&e.scrollWidth>e.clientWidth+1).map(e=>e.innerText.slice(0,40))}));
 a.match(kp.t,/Produttività a orario completo ≈ 2\d\d,\d €\/h provvisoria · 0,4%/,'V18-05 provvisoria con % leggibile, D-401 valore a orario completo: '+kp.t);
 a.match(await p.locator('.u-kpis.t .u-kpi',{hasText:'Produttività'}).getAttribute('title'),/a orario completo ≈ [\d.]+,\d €\/h/,'V18-05 stima a orario completo');
 a.deepEqual(kp.cut,[],'V18-08 indicatori non tagliati a 1366×768');
 // CircleCI (Linux) usa caratteri più larghi di Windows (DejaVu Sans): gli indicatori vanno a capo, non si tagliano.
 for(const f of ['DejaVu Sans','Liberation Sans']){const cut=await p.evaluate(f=>{const st=document.createElement('style');st.id='v18f';st.textContent=`.u-kpis.t,.u-kpis.t *{font-family:"${f}"!important}`;document.head.append(st);
   const r=[...document.querySelectorAll('.u-kpis.t *')].filter(e=>e.getBoundingClientRect().width>0&&e.scrollWidth>e.clientWidth+1).map(e=>e.innerText.slice(0,40));st.remove();return r;},f);
  a.deepEqual(cut,[],'V18-08 indicatori non tagliati anche con '+f);}
 console.log('PASS V18-05/V18-08 Pianificazione: '+kp.t);
 await go('home');const hp=await p.locator('.gopv-home .kpi',{hasText:'Produttività'}).innerText();a.match(hp,/provvisoria · 0,4% delle ore/,'V18-05 Home');
 await go('controls');const ct=await panelText(p);
 const chip=Number((/(\d+) bloccanti/.exec(ct)||[])[1]);const note=/prima correggi (?:la criticità bloccante|le (\d+) criticità bloccanti)/.exec(ct);
 a.ok(!(chip===0&&note),'V18-03 «0 bloccanti» accanto a «correggi le N criticità bloccanti»');
 if(note)a.equal(Number(note[1]||1),chip,'V18-03 stesso numero nel riquadro e nella nota');
 a.match(ct,/restano fermi finché l’orario non è completo: \d+ controlli dell’orario sono ancora in attesa/,'V18-03 nota coerente con i controlli in attesa');
 const fl=await p.evaluate(()=>[...document.querySelectorAll('#panels>.panel.on .f100 li')].map(l=>l.className+':'+l.innerText.replace(/\s+/g,' ')));
 a.ok(fl.some(x=>/\bcur\b/.test(x)&&/Giorni e orari/.test(x))&&fl.some(x=>/\bhere\b/.test(x)&&/Controlla e pubblica sei qui/.test(x)),'V18-07 fase e pagina (D-401: con 1 mancanza da decidere la settimana è ancora prima del calcolo; D-449: primo passo non ancora passato): '+fl.join(' | '));
 const st=await p.evaluate(async()=>{scrollTo(0,99999);await new Promise(r=>setTimeout(r,250));const r=document.getElementById('gopv-top').getBoundingClientRect();const y=scrollY;scrollTo(0,0);return {y,top:r.top,bottom:r.bottom};});
 a.ok(st.y>0,'pagina scorrevole');a.equal(st.top,0,'V18-06 barra superiore visibile dopo lo scorrimento');
 console.log('PASS V18-03/06/07 Verifica e pubblica coerente, barra superiore fissa, «sei qui»');

 // 3) guida
 const nav=await p.evaluate(()=>[...document.querySelectorAll('#gopv-nav [data-nav]')].filter(b=>!b.hidden).map(b=>({id:b.dataset.nav,l:b.innerText.trim()})));
 a.ok(nav.length>=12,'voci di menu');
 for(const n of nav){await go(n.id);await p.keyboard.press('F1');await p.locator('#g101').waitFor();
  const h=await p.locator('#g101 h2').innerText();a.equal(h,'Guida · '+GUIDE(n.id),'F1 su '+n.l);a.doesNotMatch(await p.locator('#g101').innerText(),OLD,'guida senza nomi superati: '+n.l);
  await p.keyboard.press('Escape');await p.locator('#g101').waitFor({state:'detached'});
  const btn=p.locator('#panels>.panel.on .u-head .u-help');if(await btn.count()){await btn.first().click();await p.locator('#g101').waitFor();a.equal(await p.locator('#g101 h2').innerText(),'Guida · '+GUIDE(n.id),'Guida in pagina: '+n.l);await p.locator('[data-g101-close]').click();}}
 function GUIDE(id){return {home:'Home',db:'Dipendenti',ferie:'Ferie e assenze',prod:'Budget e ingressi',att:'Lavori ricorrenti',prep:'Crea l’orario',lavori:'Assenze e lavori',giorni:'Giorni e orari',ore:'Ore e copertura',negozio:'Negozio e orari',cal330:'Calendario annuale',planning:'Pianificazione turni',colab:'Calcolo e risultato di Colab',controls:'Verifica e pubblica',report:'Report e resoconto',rules:'Regole',reparti:'Reparti',master:'Excel unico del negozio',backup:'Backup e ripristino'}[id];}
 await p.locator('#gopv-top-more summary').click();await p.locator('#gopv-top-more [data-fn="apriInfo"]').click();await p.locator('#g101').waitFor();
 const ver=await p.evaluate(()=>GOPVVersion.version);const full=await p.locator('#g101').innerText();
 a.equal(await p.locator('#g101 h2').innerText(),`Gestione Orari PV ${ver} · guida completa`,'V18-01 versione vera');a.doesNotMatch(full,OLD,'V18-01 nessun nome superato');
 for(const t of ['Primo avvio','Giorni e orari','Ore e copertura','Crea l’orario','Verifica e pubblica','Domande frequenti'])a.ok(full.includes(t),'guida completa: '+t);
 await p.locator('[data-g101-close]').click();
 console.log(`PASS V18-01/02 guida: F1 e «Guida» per ${nav.length} pagine, guida completa ${ver}`);

 // 4) giro di pagine e sottoschede
 let tabs=0;const old=[];
 for(const n of nav){await go(n.id);const tx=await panelText(p);if(OLD.test(tx))old.push(n.l+': '+OLD.exec(tx)[0]);
  const k=await p.locator('#panels>.panel.on [role="tab"]:visible').count();
  for(let i=0;i<k;i++){const t=p.locator('#panels>.panel.on [role="tab"]:visible').nth(i);if(!(await t.count()))break;await t.click().catch(()=>{});await delay(400);tabs++;const t2=await panelText(p);if(OLD.test(t2))old.push(n.l+' (scheda '+i+'): '+OLD.exec(t2)[0]);}}
 a.deepEqual(old,[],'nomi superati nel testo visibile');a.deepEqual(errs,[],'errori JavaScript');
 console.log(`PASS giro di ${nav.length} pagine e ${tabs} sottoschede: nessun errore, nessun nome superato`);
 await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
