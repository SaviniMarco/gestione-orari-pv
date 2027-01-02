'use strict';
// UX-20/21/04 nel programma reale (server + SQLite + Chromium), dati sintetici: Backup e ripristino come schermata,
// punti di ripristino con motivo e contenuto, ripristino selettivo con differenze, cancella settimana e reset con conferma scritta.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const seed=require('./fixtures/curva100_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'salv97-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));await delay(300);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 await p.evaluate('('+seed.toString()+')({scenario:"R"})');await p.evaluate(()=>gopvSaveNow('manual'));
 const open=async()=>{await p.locator('#gopv-nav [data-nav="backup"]').click();await p.locator('#p-backup97.on [data-ux21="salvataggi"]').waitFor();await p.waitForFunction(()=>!document.querySelector('#p-backup97.on')?.textContent.includes('Caricamento…'));};
 // UX-04: niente azioni distruttive nel menu «Altro»
 const altro=await p.evaluate(()=>[...document.querySelectorAll('#gopv-top-more button')].map(x=>x.textContent).join('|'));
 a.doesNotMatch(altro,/Svuota|Reset|Disinstalla/);
 await open();await p.waitForFunction(()=>document.querySelectorAll('#p-backup97.on [data-ux04="zona"]').length===1);// sotto carico la schermata si ridisegna dopo il primo blocco
 const blocks=await p.evaluate(()=>[...document.querySelectorAll('#p-backup97.on [data-ux20],#p-backup97.on [data-ux21],#p-backup97.on [data-ux04]')].map(x=>x.dataset.ux20||x.dataset.ux21||x.dataset.ux04));
 a.deepEqual(blocks.filter(x=>x!=='backup'),['salvataggi','drive','esportazioni','zona']);a.equal(await p.locator('#p-backup97 [data-ux04="zona"]').evaluate(d=>d.open),false,'zona pericolosa chiusa');
 a.equal(await p.locator('#v64-modal').count(),0,'non più finestra sovrapposta');a.doesNotMatch(await p.locator('#p-backup97').innerText(),/Colab|JSON/);
 console.log('PASS UX-04/UX-20: Backup e ripristino è una schermata con 3 blocchi + zona pericolosa chiusa; «Altro» senza svuota/reset/disinstalla; niente Colab né JSON');

 await p.getByRole('button',{name:'Crea un punto di ripristino ora'}).click();await p.locator('#p-backup97.on [data-ux21="punti"] tbody tr').first().waitFor();
 const first=await p.locator('#p-backup97.on [data-ux21="punti"] tbody tr').first().innerText();
 a.match(first,/Creato a mano/);a.match(first,/33 persone · \d+ settiman[ae] · \d+ giorn[oi] di assenza/);
 const sideOk=fs.readdirSync(path.join(root,'GestioneOrariPV','backups')).filter(f=>f.endsWith('.json')).length>=1;a.ok(sideOk,'descrizione del punto accanto al file');
 console.log('PASS UX-21: punto di ripristino con data, motivo («Creato a mano») e contenuto (33 persone)');

 // cambio dopo il punto: tolgo una persona e cambio l'apertura del lunedì
 const gone=await p.evaluate(async()=>{const n=Object.keys(D.turni_db)[0];delete D.turni_db[n];D.scheduler_cfg.apertura_gg.LUN='10:30';await gopvSaveNow('manual');return n;});
 await open();await p.locator('#p-backup97.on [data-ux21="punti"] [data-u="b97sel"]').first().click();await p.locator('#p-backup97.on [data-ux21="differenze"]').waitFor();
 await p.locator('#p-backup97.on input[data-b97="scope"][value="persone"]').check();await delay(200);
 const df=await p.locator('#p-backup97.on [data-ux21="differenze"]').innerText();a.match(df,/1 persona in più nel punto/);a.doesNotMatch(df,/Regole/);
 await p.locator('#p-backup97.on [data-u="b97do"]').click();await p.waitForEvent('load');await ready();
 const after=await p.evaluate(n=>({back:!!D.turni_db[n],lun:D.scheduler_cfg.apertura_gg.LUN,count:Object.keys(D.turni_db).length}),gone);
 a.deepEqual(after,{back:true,lun:'10:30',count:33},JSON.stringify(after));
 await open();a.match(await p.locator('#p-backup97.on [data-ux21="punti"] tbody tr').first().innerText(),/Prima di un ripristino/);
 console.log('PASS UX-21: ripristino selettivo «Persone e contratti» con differenze: la persona torna, l’orario cambiato dopo resta; punto «Prima di un ripristino» creato');

 // Zona pericolosa: cancella settimana (conferma scritta), settimana validata bloccata
 await p.evaluate(()=>{for(const r of D.entries.LUN.slice(0,3))if(r.dipendente){r.e1='09:00';r.u1='13:00';}});
 await p.locator('#p-backup97 [data-ux04="zona"] summary').click();
 const w=await p.evaluate(()=>D.week_start),lab=`${w.slice(8)}/${w.slice(5,7)}/${w.slice(0,4)}`;
 await p.locator('#p-backup97.on [data-b97="cwtxt"]').fill('sbagliato');await p.locator('#p-backup97.on [data-u="b97clear"]').click();await delay(200);
 a.match(await p.locator('#p-backup97.on [data-ux04="zona"]').innerText(),new RegExp('scrivi la data della settimana: '+lab.replace(/\//g,'\\/')));
 await p.locator('#p-backup97.on [data-b97="cwtxt"]').fill(lab);await p.locator('#p-backup97.on [data-u="b97clear"]').click();await p.waitForEvent('load');await ready();
 a.equal(await p.evaluate(()=>Object.values(D.entries).flat().filter(r=>r?.dipendente&&r.e1).length),0);
 await open();a.match(await p.locator('#p-backup97.on [data-ux21="punti"] tbody tr').first().innerText(),/Prima di cancellare una settimana/);
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='validata';GOPVUI.rerender();});await p.locator('#p-backup97 [data-ux04="zona"] summary').click();
 a.equal(await p.locator('#p-backup97.on [data-u="b97clear"]').isDisabled(),true);a.match(await p.locator('#p-backup97.on [data-ux04="zona"]').innerText(),/riaprila/);
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='bozza';GOPVUI.rerender();});
 console.log(`PASS UX-04: «Cancella settimana» solo scrivendo ${lab}, punto di ripristino prima; settimana validata da riaprire`);

 // Reset tranne persone, regole, calendario e budget
 await p.evaluate(()=>{D.week_archive=D.week_archive||{};D.week_archive['2026-01-05']={status:'bozza',entries:{LUN:[]}};});
 await p.locator('#p-backup97.on [data-b97="rtxt"]').fill('reset');await p.locator('#p-backup97.on [data-u="b97reset"]').click();await p.waitForEvent('load');await ready();
 const rs=await p.evaluate(()=>({n:Object.keys(D.turni_db).length,arch:Object.keys(D.week_archive||{}).length,lun:D.scheduler_cfg.apertura_gg.LUN,ferie:Object.keys(D.ferie_annuali||{}).length}));
 a.deepEqual(rs,{n:33,arch:0,lun:'10:30',ferie:0},JSON.stringify(rs));
 await open();a.match(await p.locator('#p-backup97.on [data-ux21="punti"] tbody tr').first().innerText(),/Prima del reset/);
 console.log('PASS UX-04: reset «tutto tranne persone, regole, calendario e budget» con RESET scritto: 33 persone e orari restano, settimane e assenze azzerate, punto prima del reset');

 // Ripristino completo dal punto «Prima del reset»: tornano le settimane
 await p.locator('#p-backup97.on [data-ux21="punti"] [data-u="b97sel"]').first().click();await p.locator('#p-backup97.on [data-ux21="differenze"]').waitFor();
 await p.locator('#p-backup97.on input[data-b97="scope"][value="tutto"]').check();await delay(200);
 a.match(await p.locator('#p-backup97.on [data-ux21="differenze"]').innerText(),/Settimane: \d ora, 2 nel punto/);
 await p.locator('#p-backup97.on [data-u="b97do"]').click();await p.waitForEvent('load');await ready();
 a.ok(await p.evaluate(()=>!!D.week_archive?.["2026-01-05"]),"la settimana archiviata torna");
 console.log('PASS UX-21: ripristino completo dal punto «Prima del reset»');
 a.deepEqual(errors,[]);
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
