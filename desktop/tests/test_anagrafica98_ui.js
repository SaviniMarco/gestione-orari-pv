'use strict';
// Anagrafica completa da Excel nel programma reale (server + SQLite + Chromium) partendo da un DATABASE VUOTO, dati sintetici:
// reparti + fasce + regole + dipendenti + turni A/B/C in un file; reparto citato solo in Dipendenti proposto e creato con conferma;
// salvataggio unico con punto di ripristino; esportazione che contiene reparti e dipendenti; differenze e conferma su reparti esistenti.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const JSZip=require('../app/jszip.min.js'),A=require('../app/anagrafica98.js'),X=require('../app/people82.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'anag98-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const person=(id,c,n,rep,extra={})=>{const v={Matricola:id,Cognome:c,Nome:n,'Ore settimanali':30,Reparto:rep,'Tipo orario':'Flessibile','Giorni di lavoro':5,...extra};return X.headers.people.map(h=>v[h]??'');};
const file={Istruzioni:[['prova']],Reparti:[A.HEAD.reparti,['CASSA','Sì','Sì','Sì','Chiuso'],['VENDITA','Sì','Sì','No','Come la domenica']],
 'Fasce reparto':[A.HEAD.fasce,['CASSA','FERIALI','09:00','20:00',1,2,'No'],['CASSA','SAB','','',2,2,'Sì'],['VENDITA','FERIALI','','',2,3,'']],
 'Regole reparto':[A.HEAD.regole,['CASSA','Sì','Obbligatorio','90%','','','','','','','','']],
 Dipendenti:[X.headers.people,person('001','Rossi','Anna','CASSA',{'Reparti abilitati':'VENDITA'}),person('002','Bianchi','Luca','MAGAZZINO'),person('003','Verdi','Ugo','VENDITA',{'Tipo orario':'Fisso'})],
 'Turni ABC':[X.headers.shifts,...['LUN','MAR','MER','GIO','VEN'].map(d=>['003','A',d,'09:00','13:00','14:00','17:00'])]};
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768},acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));await delay(300);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 const empty=await p.evaluate(()=>({g:(D.gruppi_presidio||[]).length,p:Object.keys(D.turni_db||{}).length}));
 // DB nuovo: il programma parte con i reparti predefiniti? Li togliamo per un'anagrafica davvero vuota.
 await p.evaluate(async()=>{D.gruppi_presidio=[];D.turni_db={};D._dipOrdine=[];D.entries={};await gopvSaveNow('manual');});
 const menu=async(item)=>{await p.locator('#gopv-nav [data-nav="db"]').click();await delay(300);
  const more=p.locator('#p-db .ui90 .u-more-actions').first();if(!await more.evaluate(d=>d.open))await more.locator('>summary').click();
  await p.locator('#p-db .ui90 [data-u="'+item+'"]').first().click();};
 await menu('xls');await p.locator('#people82-modal').waitFor();
 a.match(await p.locator('#people82-groups').innerText(),/Nessuno: compilali nel foglio «Reparti»/);
 await p.locator('#people82-file').setInputFiles({name:'anagrafica.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await A.write(file,JSZip,'nodebuffer')});
 await p.locator('[data-p82="createMissing"]').waitFor();
 const pre=await p.locator('#people82-preview').innerText();
 a.match(pre,/Reparti: 2 nuovi · 0 modificati · 1 da creare — Dipendenti: 3 da aggiungere · 0 da aggiornare/);a.match(pre,/Reparto da creare \(citato in Dipendenti, righe 3\): MAGAZZINO/);
 a.doesNotMatch(pre,/non configurato/);a.ok(await p.locator('#people82-apply').isDisabled(),'serve la conferma');
 await p.locator('[data-p82="createMissing"]').check();await p.locator('#people82-apply:enabled').waitFor();
 await p.locator('#people82-apply').click();await p.locator('#people82-modal').waitFor({state:'detached'});
 const db=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
 a.deepEqual(db.gruppi_presidio.map(g=>g.nome),['CASSA','VENDITA','MAGAZZINO']);
 // D-395: «Obbligatorio» con copertura 90% e fascia «inderogabile» di un file precedente = obbligatorie uguali alle preferibili in quella fascia
 a.equal(db.gruppi_presidio[0].presidio_v95.modalita,'');a.equal(db.gruppi_presidio[0].presidio_v95.copertura_pct,90);a.equal(db.gruppi_presidio[0].presidio_v95.fasce.SAB[0].obl,db.gruppi_presidio[0].presidio_v95.fasce.SAB[0].min);
 a.deepEqual(Object.keys(db.turni_db).sort(),['Bianchi Luca','Rossi Anna','Verdi Ugo']);a.equal(db.turni_db['Verdi Ugo'].turni.A.LUN.e2,'14:00');a.deepEqual(db.turni_db['Rossi Anna'].reparti_abilitati,['VENDITA']);
 const pts=await p.evaluate(async()=>(await GOPVDesktop.listRestorePoints())||[]);
 a.ok(JSON.stringify(pts).includes('prima_import_dipendenti_excel'),'punto di ripristino prima dell’importazione');
 console.log('PASS DB vuoto: un file con 2 reparti (fasce, regole) + 3 dipendenti + turni A/B/C; MAGAZZINO solo in Dipendenti proposto (1 avviso, 0 errori) e creato dopo conferma; salvataggio unico con punto di ripristino prima');

 // Esportazione: reparti e dipendenti nello stesso file
 await p.keyboard.press('Escape');
 const [dl]=await Promise.all([p.waitForEvent('download'),menu('xlsout')]);
 a.match(dl.suggestedFilename(),/^Anagrafica_.*\.xlsx$/);
 const zip=await JSZip.loadAsync(fs.readFileSync(await dl.path()));const wb=await zip.file('xl/workbook.xml').async('string');
 a.match(wb,/Reparti.*Fasce reparto.*Regole reparto.*Dipendenti.*Turni ABC/);
 const sheet=async n=>zip.file('xl/worksheets/sheet'+n+'.xml').async('string');
 a.equal(((await sheet(2)).match(/<row /g)||[]).length,4,'3 reparti + intestazione');a.equal(((await sheet(5)).match(/<row /g)||[]).length,4,'3 dipendenti + intestazione');
 a.match(await sheet(3),/CASSA.*SAB.*Sì/s);
 console.log('PASS esportazione anagrafica: Reparti, Fasce reparto, Regole reparto, Dipendenti, Turni ABC con 3 reparti e 3 dipendenti');

 // Reimportazione con un reparto modificato: differenze + conferma
 const f2={Reparti:[A.HEAD.reparti,['CASSA','','','','']],'Regole reparto':[A.HEAD.regole,['CASSA','','Preferibile','','','','','','','','','']]};
 await menu('xls');await p.locator('#people82-modal').waitFor();
 await p.locator('#people82-file').setInputFiles({name:'modifica.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await A.write(f2,JSZip,'nodebuffer')});
 await p.locator('[data-p82="confirmChanges"]').waitFor();
 a.match(await p.locator('#people82-preview').innerText(),/Reparto CASSA · .*fasce [^|]*minimo 2 \(fisso\)[^|]*→[^|]*minimo 2 \(se possibile\)/);a.ok(await p.locator('#people82-apply').isDisabled());
 await p.locator('[data-p82="confirmChanges"]').check();await p.locator('#people82-apply').click();await p.locator('#people82-modal').waitFor({state:'detached'});
 const db2=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
 a.equal(db2.gruppi_presidio[0].presidio_v95.modalita,'');a.ok(db2.gruppi_presidio[0].presidio_v95.fasce.SAB.every(f=>f.obl===0),'«Preferibile» di un file precedente = nessuna obbligatoria');a.equal(Object.keys(db2.turni_db).length,3);a.equal(db2.gruppi_presidio[0].presidio_v95.copertura_pct,90,'il resto resta');
 a.deepEqual(errors,[]);
 console.log('PASS reparto esistente: anteprima delle fasce (obbligatorie → 0 con «Preferibile» di un file precedente), salva solo dopo conferma, dipendenti e copertura invariati (stato iniziale: '+empty.g+' reparti, '+empty.p+' persone)');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
