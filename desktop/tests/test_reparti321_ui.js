'use strict';
// P1-5 / D-321: «Archivia reparto» nel programma reale (server desktop + Chromium), solo dati sintetici.
// Archivia CALZATURE (3 persone principali, 1 abilitata): esce da regole e file per Colab, persone spostate, abilitazione sospesa,
// configurazione conservata; dopo il salvataggio e la riapertura l'archivio c'è ancora; «Ripristina» riporta fasce e abilitazioni.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r321-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPV95Presidi);await p.waitForTimeout(4200);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const R='#p-rep393 .ui90 ',click=async sel=>{await p.locator(R+sel).first().click();await delay(250);};
 const open=async()=>{await p.locator('#gopv-nav [data-nav="reparti"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();};
 await open();
 await p.evaluate(()=>{D.turni_db['VERDI SARA'].reparti_abilitati=['CALZATURE'];const g=D.gruppi_presidio.find(x=>x.nome==='CALZATURE');GOPV95Presidi.ensure(g);g.presidio_v95.fasce.FERIALI=[{dal:'10:00',al:'13:00',min:2,des:3}];GOPVUI.rerender();});await delay(200);
 await click('[data-u="r95sel"][data-k="1"]');await click('[data-u="r95pop"][data-k="arch"]');
 const txt=await p.locator(R+'.r95-pop[role="dialog"]').innerText();
 a.match(txt,/Archiviare il reparto CALZATURE/);a.match(txt,/resta salvato/);a.match(txt,/3 persone hanno CALZATURE/);a.match(txt,/abilitazione viene sospesa/);
 await p.locator(R+'#r95delto').selectOption('ATTREZZI');await click('[data-u="r95arch"]');
 const st=await p.evaluate(()=>({g:D.gruppi_presidio.map(g=>g.nome),arch:D.reparti_archiviati,bianchi:D.turni_db['BIANCHI LUCA'].gruppo_presidio,verdi:D.turni_db['VERDI SARA'].reparti_abilitati,
  pay:(GOPV92Coverage.dryRunPayload().payload?.gruppi_presidio||[]).map(g=>g.nome)}));
 a.deepEqual(st.g,['CASSE','ABBIGLIAMENTO','ATTREZZI']);a.equal(st.arch.length,1);a.equal(st.arch[0].reparto.nome,'CALZATURE');
 a.equal(st.arch[0].principali.length,3);a.deepEqual(st.arch[0].abilitati,['VERDI SARA']);a.equal(st.arch[0].spostati_in,'ATTREZZI');
 a.deepEqual(st.arch[0].reparto.presidio_v95.fasce.FERIALI.map(f=>f.min),[2]);a.equal(st.bianchi,'ATTREZZI');a.deepEqual(st.verdi,[]);
 a.ok(!st.pay.includes('CALZATURE'),'fuori dal file per Colab');
 a.match(await p.locator(R+'details[data-key="arch"]').textContent(),/Reparti archiviati \(1\)/);
 console.log('PASS archivia: fuori da regole e Colab, persone in ATTREZZI, abilitazione sospesa, fasce e opzioni conservate');

 await delay(2500);a.equal(await p.evaluate(()=>GOPVDesktop.hasUnsaved()),false);
 await p.reload();await ready();await open();
 a.equal(await p.evaluate(()=>(D.reparti_archiviati||[]).length),1,'archivio salvato nel database');
 await click('details[data-key="arch"]>summary');await click('[data-u="r95restore"][data-k="0"]');
 const rs=await p.evaluate(()=>({g:D.gruppi_presidio.map(g=>g.nome),arch:(D.reparti_archiviati||[]).length,verdi:D.turni_db['VERDI SARA'].reparti_abilitati,
  f:D.gruppi_presidio.find(x=>x.nome==='CALZATURE').presidio_v95.fasce.FERIALI}));
 a.deepEqual(rs.g,['CASSE','ABBIGLIAMENTO','ATTREZZI','CALZATURE']);a.equal(rs.arch,0);a.deepEqual(rs.verdi,['CALZATURE']);a.equal(rs.f[0].min,2);
 a.equal(await p.locator(R+'.r95-pane [data-g$="|nome"]').inputValue(),'CALZATURE');
 console.log('PASS dopo riapertura: archivio presente; ripristina riporta fasce e abilitazioni');
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
