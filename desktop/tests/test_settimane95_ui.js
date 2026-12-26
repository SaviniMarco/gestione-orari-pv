'use strict';
// Fase 12 — selettore delle settimane e fasi A–G nel programma reale (server + SQLite + Chromium), solo dati sintetici
// (tests/fixtures/prepara94_seed.js). «Oggi» è fissato al 23 dicembre 2026 (settimana corrente 21–27 dic).
// 1. «Settimane ▾» nella barra: scorciatoie corrente / prossima / prima da pianificare, elenco con la fase di ogni settimana.
// 2. Settimana 53/2026 (28 dic – 3 gen): budget, ingressi, turno, decisione e ferie del 1 gennaio; poi Sett. 1/2027 per numero:
//    nessun dato passa da una settimana all'altra (budget, ingressi, turni, decisioni, ferie, rotazioni); al ritorno tutto è ripristinato.
// 3. Settimana vuota: fase A in barra, Home, Verifica e pubblica; 0 criticità bloccanti mostrate, controlli in attesa raggruppati;
//    Validare resta bloccato (v63SetWeekStatus invariato).
// 4. Prepara la settimana e Home mostrano la settimana scelta; settimana 53 del 2027 inesistente = messaggio chiaro;
//    calendario: sabato 2 gennaio 2027 apre la settimana del 28 dicembre; proposta automatica dalla Home.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/prepara94_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'sett95-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root,TZ:'Europe/Rome'};
const srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred,what){for(let i=0;i<150;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Non salvato in SQLite: '+what);}
const W53='2026-12-28',W1='2027-01-04';
// GOPV_SHOTS=cartella: salva le schermate principali (documentazione), non cambia i controlli.
const shot=async(pg,n)=>{if(process.env.GOPV_SHOTS){fs.mkdirSync(process.env.GOPV_SHOTS,{recursive:true});await pg.screenshot({path:path.join(process.env.GOPV_SHOTS,n+'.png')});}};
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900},timezoneId:'Europe/Rome'});const p=await ctx.newPage(),errors=[];
 await ctx.addInitScript(()=>{window.__GOPV_TODAY__='2026-12-23';});
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(20000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVWeeks&&window.GOPV94Prepare);await p.waitForTimeout(4500);
 await p.evaluate('('+seed.toString()+')()');await saved(d=>d.turni_db?.['DIRETTORE DEMO']&&d.week_start==='2026-12-07','scenario');
 const week=()=>p.evaluate(()=>D.week_start);
 const openPicker=async()=>{await p.locator('#gopv-top [data-t="weeks"]').click();const w=p.locator('#gopv-weeks95');await w.waitFor();return w;};

 // 1. scorciatoie ed elenco
 let pk=await openPicker();
 a.match(await pk.locator('[data-w95-k="corrente"]').innerText(),/Settimana di oggi\s*21–27 dic 2026/);
 a.match(await pk.locator('[data-w95-k="prossima"]').innerText(),/Prossima settimana\s*28 dic 2026 – 3 gen 2027/);
 a.match(await pk.locator('[data-w95-k="proposta"]').innerText(),/Prima da pianificare\s*28 dic 2026 – 3 gen 2027/);
 await shot(p,'1-selettore-settimane');const sel=pk.locator('.w95-item.on');a.match(await sel.innerText(),/Sett\. 50\/2026[\s\S]*7–13 dic 2026[\s\S]*In compilazione[\s\S]*aperta/);
 a.ok(await pk.locator('.w95-item',{hasText:'Sett. 53/2026'}).count()===1&&await pk.locator('.w95-item',{hasText:'Sett. 1/2027'}).count()===1,'passaggio d’anno in elenco');
 console.log('PASS selettore: corrente 21–27 dic, prossima e proposta 28 dic – 3 gen; elenco con fase (Sett. 50 «In compilazione»), Sett. 53/2026 e 1/2027');
 await pk.locator('[data-w95-k="prossima"]').click();await p.waitForFunction(w=>D.week_start===w,W53);
 a.match(await p.locator('#gopv-top-wk').innerText(),/28 dic/);a.match(await p.locator('#gopv-top-state').innerText(),/^Da preparare$/);

 // 2. dati della settimana 53
 await p.evaluate(()=>{const g=D.produttivita.giorni;g.forEach((x,i)=>{x.ricavi_bdg=1000+i;});const bk=D.produttivita.annual86??={version:1,years:{},overrides:{},audit:[]};(bk.overrides[D.week_start]??={}).ingress={SAB:{'17:00':77}};GOPV86UI.applyWeek();
  D.entries.LUN=[{dipendente:'CASSA UNO',_grp:'CASSA',dept:'CASSA',e1:'09:00',u1:'15:00'},...(D.entries.LUN||[]).filter(r=>r.dipendente!=='CASSA UNO')];
  (D.prese_atto_v94=D.prese_atto_v94||{})[D.week_start]=[{key:'X',testo:'prova settimana 53'}];
  D.ferie_annuali={2027:{'CASSA DUE':{'2027-01-01':{tipo:'ferie',ore:6,stato:'approvato'}}}};D.rotazioni_history=D.rotazioni_history||{};window.__rot=JSON.stringify(D.rotazioni_history);setMod();});
 await p.evaluate(w=>autoFillFromCalendario(w),W53);
 const snap=()=>p.evaluate(()=>({w:D.week_start,ric:D.produttivita.giorni.map(g=>+g.ricavi_bdg||0),ing:String(D.produttivita.curva_ingressi?.SAB?.['17:00']),
  lun:(D.entries.LUN||[]).filter(r=>r.dipendente==='CASSA UNO'&&r.e1).map(r=>r.e1+'-'+r.u1),dec:(D.prese_atto_v94?.[D.week_start]||[]).length,
  ferieVen:(D.entries.VEN||[]).some(r=>r.dipendente==='CASSA DUE'&&/FERIE/i.test(r.causale||r.turno||'')),rot:JSON.stringify(D.rotazioni_history)===window.__rot}));
 const s53=await snap();a.equal(s53.ing,'77','ingressi della settimana 53');a.deepEqual(s53.ric,[1000,1001,1002,1003,1004,1005,1006]);a.deepEqual(s53.lun,['09:00-15:00']);a.equal(s53.dec,1);a.equal(s53.ferieVen,true,'ferie di venerdì 1 gennaio 2027 (anno 2027) nella settimana 53 del 2026');
 // per numero: Sett. 1/2027
 pk=await openPicker();await pk.locator('[data-w95-n]').fill('1');await pk.locator('[data-w95-y]').fill('2027');await pk.locator('[data-w95-num]').click();
 await p.waitForFunction(w=>D.week_start===w,W1);await p.waitForTimeout(400);
 const s1=await snap();
 a.deepEqual(s1.ric,[0,0,0,0,0,0,0],'budget non ereditato');a.notEqual(s1.ing,'77','ingressi non ereditati');a.deepEqual(s1.lun,[],'turni non ereditati');a.equal(s1.dec,0,'decisioni non ereditate');
 a.equal(s1.ferieVen,false,'le ferie del 1 gennaio non finiscono nel venerdì 8 gennaio');a.equal(s1.rot,true,'storico rotazioni invariato (settimana non validata)');
 console.log('PASS Sett. 1/2027 per numero: budget, ingressi, turni, decisioni e ferie della settimana 53 non passano; storico rotazioni invariato');

 // 3. settimana vuota = fase A ovunque
 a.match(await p.locator('#gopv-top-state').innerText(),/^Da preparare$/);
 await p.evaluate(()=>v68ShowHome());await p.waitForFunction(()=>document.querySelector('#p-dashboard [data-w95-home]'));
 await shot(p,'2-home-settimana-vuota-A');const home=await p.locator('#p-dashboard').innerText();a.match(home,/4–10 gen 2027/);a.match(home,/Sett\. 1\/2027/);a.match(home,/Cosa manca/);a.ok(!/Bloccante\b/.test(await p.locator('#p-dashboard [data-w95-home]').innerText()),'Home: nessuna riga «Blocca» a settimana vuota');
 await p.evaluate(()=>v68ShowFinal('controls'));const pub=p.locator('[data-w95-publish]');await pub.waitFor();
 await p.waitForTimeout(300);await shot(p,'3-verifica-settimana-vuota-A');a.equal(await pub.getAttribute('data-w95-publish'),'A');const pt=await pub.innerText();a.match(pt,/0 bloccanti/);a.match(pt,/controlli dell’orario in attesa/);
 const nWait=await p.evaluate(()=>GOPVWeeks.phase(D).waiting.length),nAll=await p.evaluate(()=>GOPVHome.current(D).blocking);
 a.ok(nWait>0&&nAll>=nWait,'i controlli restano calcolati');
 a.match(await p.locator('.w95-phase').innerText(),/Da preparare: settimana ancora vuota/);
 a.equal(await p.locator('#gopv-nav [data-nav="controls"] .badge').count(),0,'nessun numero rosso nel menu a settimana vuota');
 const ok=await p.evaluate(()=>v63SetWeekStatus('validata'));a.equal(ok,false);a.equal(await p.evaluate(()=>D.week_status),'bozza','validazione ancora bloccata');
 console.log(`PASS settimana vuota: fase A in barra, Home e Verifica e pubblica; 0 bloccanti mostrate (${nAll} controlli calcolati, ${nWait} in attesa); Valida respinta`);

 // Prepara la settimana segue la settimana scelta
 await p.evaluate(()=>GOPV94Prepare.show());await p.waitForFunction(()=>/Sett\. 1\/2027/.test(document.querySelector('#p-prepara94 .sub')?.textContent||''));
 // senza modifiche ai dati la pagina non si ridisegna (firma rispettata): il nodo marcato resta lo stesso
 a.equal(await p.evaluate(()=>{const h=document.querySelector('#p-prepara94 h1');h.dataset.mark='1';GOPV94Prepare.render(false);return document.querySelector('#p-prepara94 h1')?.dataset.mark||'';}),'1','Prepara la settimana ridisegnata senza modifiche');
 // ritorno alla 53 dall'elenco: dati ripristinati
 await p.locator('#p-prepara94 [data-p94-weeks]').click();pk=p.locator('#gopv-weeks95');await pk.waitFor();
 await pk.locator('.w95-item',{hasText:'Sett. 53/2026'}).click();await p.waitForFunction(w=>D.week_start===w,W53);await p.waitForTimeout(400);
 await p.waitForFunction(()=>/Sett\. 53\/2026/.test(document.querySelector('#p-prepara94 .sub')?.textContent||''));
 const back=await snap();a.deepEqual(back.ric,s53.ric);a.deepEqual(back.lun,s53.lun);a.equal(back.dec,1);a.equal(back.ing,'77');a.equal(back.ferieVen,true);
 a.match(await p.locator('#gopv-top-state').innerText(),/^In compilazione$/);
 await p.evaluate(()=>v68ShowFinal('controls'));await p.waitForTimeout(500);await shot(p,'4-verifica-in-compilazione-B');
 console.log('PASS ritorno alla Sett. 53/2026 dall’elenco (da Prepara la settimana): budget, ingressi, turno, decisione e ferie ripristinati; fase B');

 // 4. settimana inesistente, calendario, proposta
 pk=await openPicker();await pk.locator('[data-w95-n]').fill('53');await pk.locator('[data-w95-y]').fill('2027');await pk.locator('[data-w95-num]').click();
 a.match(await pk.locator('[data-w95-err]').innerText(),/La settimana 53 non esiste nell’anno 2027 \(l’anno 2027 ha 52 settimane\)/);a.equal(await week(),W53);
 await pk.locator('[data-w95-close]').click();
 await p.evaluate(()=>{D.week_status_by_week['2027-01-11']='pubblicata';});
 pk=await openPicker();await pk.locator('[data-w95-date]').fill('2027-01-09');await p.waitForFunction(w=>D.week_start===w,W1);
 pk=await openPicker();a.match(await pk.locator('.w95-item',{hasText:'Sett. 2/2027'}).innerText(),/Pubblicata/);
 await pk.locator('[data-w95-date]').fill('2027-01-02');await p.waitForFunction(w=>D.week_start===w,W53);
 console.log('PASS settimana 53/2027 inesistente: messaggio chiaro, settimana invariata; calendario: 9 gen → Sett. 1, 2 gen → Sett. 53; elenco mostra «Pubblicata»');
 // settimana passata: la Home propone la prima da pianificare
 pk=await openPicker();await pk.locator('.w95-item',{hasText:'Sett. 50/2026'}).click();await p.waitForFunction(()=>D.week_start==='2026-12-07');
 await p.evaluate(()=>v68ShowHome());const prop=p.locator('#p-dashboard [data-w95-propose]');await prop.waitFor();
 a.equal(await prop.getAttribute('data-w95-propose'),W53);a.match(await prop.innerText(),/settimana passata[\s\S]*28 dic 2026 – 3 gen 2027/);
 await prop.locator('button',{hasText:'Apri'}).first().click();await p.waitForFunction(w=>D.week_start===w,W53);
 await saved(d=>d.week_start===W53&&d.week_archive?.[W1],'settimane archiviate');
 console.log('PASS Home su settimana passata: proposta «Prima settimana da pianificare 28 dic 2026 – 3 gen 2027», un clic la apre');
 a.deepEqual(errors,[],'errori JavaScript nella pagina: '+errors.join(' | '));
 console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await b?.close();}catch{}srv.kill();try{fs.rmSync(root,{recursive:true,force:true});}catch{}});
