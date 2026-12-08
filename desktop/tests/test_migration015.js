'use strict';
// A1: migrazione archivio v0.15 (.pvdb) → Desktop. Unitario + import reale nel browser con rilettura da SQLite.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const M=require('../app/migration015');
const fixture=path.join(__dirname,'fixtures','archivio_v015_sintetico.pvdb'),pvdb=JSON.parse(fs.readFileSync(fixture,'utf8'));
a.equal(M.isPvdb(pvdb),true);a.equal(M.convert({entries:{},turni_db:{}}),null);
const d=M.convert(pvdb);
a.deepEqual(Object.keys(d.turni_db).sort(),['ANNA TEST','LUCA TEST']);
a.equal(d.week_start,'2026-05-18');a.equal(d.entries.LUN[0].dipendente,'LUCA TEST');
a.deepEqual(Object.keys(d.week_archive),['2026-05-11']);a.equal(d.week_archive['2026-05-11'].entries.LUN[0].u2,'18:00');
a.equal(d.week_archive['2026-05-11'].status,'bozza');a.equal(d.stato_originale_v015['2026-05-11'],'pubblicata');
a.equal(d.ferie_annuali['2026']['ANNA TEST']['2026-05-19'].tipo,'ferie');a.equal(d._native_master,undefined);
a.throws(()=>M.convert({schema_version:15,master:null,weeks:{}}),/vuoto/);
console.log('PASS conversione .pvdb: anagrafica dal master, settimana aperta, archivio, ferie, stati ripristinati a bozza');
const {chromium}=require('playwright');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mig015-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__);
 await p.setInputFiles('#fin',fixture);
 // waitForFunction non attende le Promise: polling esplicito sullo stato salvato in SQLite.
 let s={};for(let i=0;i<100&&!(s.migrazione_v015&&s.week_start==='2026-05-18');i++){await delay(200);s=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState())?.payload||'{}'));}
 a.equal(Object.keys(s.turni_db).length,2);a.ok(s.week_archive['2026-05-11']);
 await p.reload();await p.waitForFunction(()=>window.__GOPV_READY__);
 a.equal(await p.evaluate(()=>Object.keys(D.turni_db).length),2);a.equal(await p.evaluate(()=>D.week_start),'2026-05-18');
 a.deepEqual(errors,[],errors.join(' / '));
 console.log('PASS import .pvdb nel programma: salvato in SQLite, riletto dopo riavvio pagina, nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
