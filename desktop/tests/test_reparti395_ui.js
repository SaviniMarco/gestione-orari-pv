'use strict';
// D-395 (Marco 21/12): nei reparti, per ogni fascia Obbligatorie / Preferibili / Se avanzano ore, orari a tendina e
// fasce più rapide. Esempio di Marco: CASSE 3 obbligatorie 09–10 e 1 sola dalle 11 alle 12. Programma reale (server +
// SQLite + Chromium), dati sintetici: pagina, file per Colab (obl, v395), «Verifica e pubblica» (sotto le obbligatorie =
// errore, tra obbligatorie e preferibili = nessun blocco), «Minimi dei reparti» spenti, salvataggio, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t395-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const R='#p-rep393 .ui90 ';
 await p.click('#gopv-nav [data-nav="reparti"]');await p.locator(R+'[data-u="r95sel"]').first().waitFor();
 const F=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.gruppi_presidio[0].presidio_v95.fasce.FERIALI)));
 const sel=async(k,v)=>{await p.locator(R+`[data-r95f="${k}"]`).selectOption(v);await delay(200);};
 const fill=async(k,v)=>{const x=p.locator(R+`[data-r95f="${k}"]`);await x.fill(v);await x.press('Tab');await delay(200);};
 const add=async()=>{await p.locator(R+'[data-u="r95addf"][data-k="0"]').click();await delay(250);};
 await p.locator(R+'[data-u="r95sel"][data-k="0"]').click();await delay(200);
 // 1) pagina: colonne e migrazione (CASSE: minimo 1 obbligatorio della regola generale → 1 obbligatoria)
 const head=await p.locator(R+'table.r452 thead').innerText();a.match(head,/Giorni\s+Quando\s+Minimo\s+Vorrei/);
 a.deepEqual(await F(),[{dal:'',al:'',min:1,des:1,obl:1}],'migrazione: minimo obbligatorio → 1 obbligatoria');
 a.equal(await p.locator(R+'[data-u="r95set"][data-k^="0|modalita|"]').count(),0,'niente obbligatorio/preferibile per tutto il reparto');
 console.log('PASS pagina: colonne Dalle / Alle / Minimo / Vorrei, reparto convertito senza cambiare cosa chiede');
 // 2) esempio di Marco con tendine e «Aggiungi fascia»
 await sel('0|0|dal','09:00');await sel('0|0|al','10:00');await fill('0|0|min','3');
 await add();await fill('0|1|min','0');await fill('0|1|des','');
 await add();await fill('0|2|min','1');
 a.deepEqual(await F(),[{dal:'09:00',al:'10:00',min:3,des:3,obl:3},{dal:'10:00',al:'11:00',min:0,des:0,obl:0},{dal:'11:00',al:'12:00',min:1,des:1,obl:1}]);
 await fill('0|2|des','2');
 a.match(await p.locator(R+'.r95-say').textContent(),/09:00–10:00 minimo 3 \(fisso\); 10:00–11:00 minimo 0; 11:00–12:00 minimo 1 \(fisso\), vorrei 2 \(se possibile\)/);
 a.match(await p.locator(R+'[data-r395-help]').textContent(),/fisso = non si scende mai/);
 console.log('PASS esempio di Marco: 3 obbligatorie 09–10, nessuna 10–11, 1 dalle 11 alle 12 (+1 se avanzano ore) con tendine e aggiunta rapida');
 // 3) file per Colab
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.gruppi_presidio.find(g=>g.nome==='CASSE'));
 a.equal(pay.v395,true);a.equal(pay.modalita_v95,'soft');
 a.deepEqual(pay.fasce_v95.LUN,[{dal:'09:00',al:'10:00',min:3,des:3,obl:3},{dal:'11:00',al:'12:00',min:1,des:2,obl:1}]);
 console.log('PASS file per Colab: reparto preferibile con obbligatorie per fascia (obl), fascia a 0 esclusa');
 // 4) Verifica e pubblica: sotto le obbligatorie = errore; tra obbligatorie e preferibili nessun blocco
 const au=()=>p.evaluate(()=>GOPVWeekAudit.forState(D).auditSchedule().errors.filter(e=>e.code==='CASSA_MINIMA'||e.code==='REPARTO_MINIMO').filter(e=>/^LUN /.test(e.message)).map(e=>e.message));
 let m=await au();a.ok(m.some(x=>/^LUN 09:00: CASSE \d\/3 obbligatorie\./.test(x)),'09–10 sotto le 3 obbligatorie: '+JSON.stringify(m));
 a.ok(!m.some(x=>/^LUN 10:.*CASSE/.test(x)),'10–11 nessuna richiesta');
 await sel('0|0|rmin','0');m=await au();a.ok(!m.some(x=>/^LUN 09:.*CASSE/.test(x)),'09–10 solo preferibili: nessun blocco '+JSON.stringify(m));
 await sel('0|0|rmin','100');
 console.log('PASS Verifica: sotto le obbligatorie errore che blocca; solo preferibili nessun blocco');
 // 5) Minimi dei reparti spenti per tutti
 await p.locator(R+'[data-key="r452tutti"]>summary').click();await p.locator(R+'[data-u="mode"][data-k$="presidio_min_reparto|off"]').click();await delay(300);
 a.equal(await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.gruppi_presidio.find(g=>g.nome==='CALZATURE').modalita_v95),'off');
 await p.locator(R+'[data-u="mode"][data-k$="presidio_min_reparto|hard"]').click();await delay(300);
 a.equal(await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload.gruppi_presidio.find(g=>g.nome==='CALZATURE').modalita_v95),'soft');
 console.log('PASS «Minimi dei reparti»: Spenti = nessun reparto chiesto a Colab, Accesi = obbligatorie e preferibili per fascia');
 await until(()=>{const s=stored();const f=s.gruppi_presidio[0].presidio_v95;return f.versione===2&&f.fasce.FERIALI[0].obl===3&&f.fasce.FERIALI[2].des===2;},'salvataggio SQLite');
 console.log('PASS salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
