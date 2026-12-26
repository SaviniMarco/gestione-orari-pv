'use strict';
// AU-06 nel programma reale (server + SQLite + Chromium), dati SINTETICI: il file per Colab usa la stessa regola del
// controllo finale. Persona assunta il giovedì della settimana → LUN–MER indisponibili «fuori_contratto», FTE della
// settimana = quota giornaliera × giorni in contratto (fte_contratto conserva l'originale); persona cessata senza data
// → indisponibile tutta la settimana; gli altri invariati.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'au06-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVRisorse);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const r=await p.evaluate(async()=>{const names=Object.keys(D.turni_db);const [nuovo,ex,altro]=names;
  const ws=new Date(D.week_start+'T00:00:00');const gio=new Date(ws);gio.setDate(ws.getDate()+3);
  const iso=gio.getFullYear()+'-'+String(gio.getMonth()+1).padStart(2,'0')+'-'+String(gio.getDate()).padStart(2,'0');
  D.turni_db[nuovo].data_assunzione=iso;D.turni_db[ex].cessato=true;delete D.turni_db[ex].data_cessazione;delete D.turni_db[ex].data_fine_contratto;
  const exp=GOPVRisorse.weekContractHours(D.turni_db[nuovo],D.week_start,g=>!(D.scheduler_cfg?.chiuso_gg?.[g]));
  let payload=null;const prep=window.v79PrepareSolverInput;window.v79PrepareSolverInput=x=>{const o=prep(x);payload=JSON.parse(JSON.stringify(o));return o;};
  try{await _schExportJSON();}finally{window.v79PrepareSolverInput=prep;}
  const dip=n=>payload.dipendenti.find(x=>x.nome===(D.turni_db[n].nome||n));
  return {nuovo:dip(nuovo),ex:dip(ex),altro:dip(altro),fteAltro:D.turni_db[altro].fte??40,fteNuovo:D.turni_db[nuovo].fte??40,exp};});
 a.ok(r.nuovo&&r.ex&&r.altro,'persone nel file per Colab');
 a.deepEqual(['LUN','MAR','MER'].filter(g=>r.nuovo.indisponibile_settimana.includes(g)),['LUN','MAR','MER'],'assunto giovedì: LUN–MER indisponibili');
 a.ok(!r.nuovo.indisponibile_settimana.includes('GIO'),'giovedì disponibile');
 a.equal(r.nuovo.fte_contratto,r.fteNuovo);a.equal(r.nuovo.fte,Math.round(r.exp.fte*100)/100);a.ok(r.nuovo.fte<r.fteNuovo,'FTE della settimana ridotto: '+r.nuovo.fte);
 a.equal(r.ex.indisponibile_settimana.length,7,'cessato senza data: tutta la settimana');a.equal(r.ex.fte,0);
 a.equal(r.altro.fte,r.fteAltro);a.equal(r.altro.fte_contratto,undefined,'chi è in contratto tutta la settimana resta invariato');
 console.log('PASS file per Colab: assunto giovedì LUN–MER fuori contratto, FTE '+r.fteNuovo+' → '+r.nuovo.fte+'; cessato indisponibile tutta la settimana; altri invariati');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
