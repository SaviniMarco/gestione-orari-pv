'use strict';
// D-396 (Marco 21/12): peso % dei reparti sulla curva ingressi oltre i minimi («non posso avere 6 persone sul soppalco
// e il minimo alle scarpe»). Programma reale (server + SQLite + Chromium), dati sintetici: colonna «Peso» nel quadro,
// riquadro nella scheda (Automatico = quota delle preferibili), scelta 20%, file per Colab, salvataggio, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t396-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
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
 await p.click('#gopv-nav [data-nav="reparti"]');await p.locator(R+'tr[data-u="r95sel"]').first().waitFor();
 const F=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.gruppi_presidio[0].presidio_v95.fasce.FERIALI)));
 const sel=async(k,v)=>{await p.locator(R+`[data-r95f="${k}"]`).selectOption(v);await delay(200);};
 const fill=async(k,v)=>{const x=p.locator(R+`[data-r95f="${k}"]`);await x.fill(v);await x.press('Tab');await delay(200);};
 const add=async()=>{await p.locator(R+'[data-u="r95addf"]').click();await delay(250);};
 // 1) quadro e scheda
 a.match(await p.locator(R+'.r393-tab thead').innerText(),/Peso/);
 const box=p.locator(R+'[data-r396]');a.match(await box.innerText(),/Peso sulla curva ingressi, oltre i minimi/);
 a.match(await box.innerText(),/Automatico/);a.match(await box.innerText(),/con il 20% e 10 persone previste in quella fascia, il reparto ne chiede 2/);
 const auto=await p.evaluate(()=>GOPV95Presidi.autoPesi(D));const tot=Object.values(auto).reduce((x,y)=>x+y,0);
 a.ok(Object.keys(auto).length>=1&&tot>=98&&tot<=102,'pesi automatici che fanno 100: '+JSON.stringify(auto));
 console.log('PASS quadro con colonna «Peso» e riquadro nella scheda; automatico = quota delle preferibili '+JSON.stringify(auto));
 // 2) scelta 20% e file per Colab
 const nm=await p.evaluate(()=>D.gruppi_presidio.find(g=>GOPV95Presidi.isV2(g)&&g.presidio_v95.conta_commerciale&&!/CASS/i.test(g.nome)).nome);
 const i=await p.evaluate(n=>D.gruppi_presidio.findIndex(g=>g.nome===n),nm);
 await p.locator(R+`tr[data-u="r95sel"][data-k="${i}"]`).click();await delay(300);
 await p.locator(R+`[data-u="r95set"][data-k="${i}|peso|20"]`).click();await delay(300);
 a.equal(await p.evaluate(n=>D.gruppi_presidio.find(g=>g.nome===n).presidio_v95.peso,nm),20);
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload);
 a.equal(pay.peso_reparti_v396,true);a.equal(pay.gruppi_presidio.find(g=>g.nome===nm).peso_v396,20);
 a.ok(pay.gruppi_presidio.filter(g=>g.nome!==nm).every(g=>g.peso_v396===undefined),'gli altri restano automatici');
 a.match(await p.locator(R+`tr[data-u="r95sel"][data-k="${i}"]`).innerText(),/20%/);
 console.log(`PASS ${nm} al 20%: nel file per Colab peso_v396 20, gli altri automatici`);
 // 3) di nuovo automatico
 await p.locator(R+`[data-u="r95set"][data-k="${i}|peso|auto"]`).click();await delay(300);
 a.equal(await p.evaluate(n=>D.gruppi_presidio.find(g=>g.nome===n).presidio_v95.peso,nm),undefined);
 await p.locator(R+`[data-u="r95set"][data-k="${i}|peso|30"]`).click();await delay(300);
 await until(()=>stored().gruppi_presidio.find(g=>g.nome===nm).presidio_v95.peso===30,'salvataggio SQLite');
 console.log('PASS «Automatico» toglie il peso impostato; 30% salvato in SQLite');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
