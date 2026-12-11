'use strict';
// Excel dell'anno nel programma reale (server + SQLite + Chromium), dati sintetici: riquadro nel Calendario annuale e in
// Budget › Archivio, scarico dell'anno successivo, file compilato da un altro programma (openpyxl, come Excel o un'AI:
// stringhe condivise, orari e date veri), TRASCINATO nell'area, anteprima con l'anno, importazione con punto di ripristino.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn,execFileSync}=require('child_process');
const JSZip=require('../app/jszip.min.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'anno98-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const PY=process.env.GOPV_TEST_PYTHON||'python3';
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);// fine dell'avvio (le schede si ricostruiscono una volta)
 const Y=new Date().getFullYear()+1;
 await p.evaluate(async()=>{D.codice_negozio='T001';D.nome_pv='Negozio prova';await gopvSaveNow('manual');gopvOpenCalendar();});
 const panel=p.locator('#p-cal330 [data-a98="pannello"]');await panel.waitFor();
 a.ok((await p.locator('#p-cal330 [data-a98drop]').boundingBox()).height>=120,'area di trascinamento grande');
 await panel.locator('[data-a98y]').selectOption(String(Y));await p.locator('#p-cal330 [data-a98dl]',{hasText:String(Y)}).waitFor();
 const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#p-cal330 [data-a98dl]').click()]);
 a.equal(dl.suggestedFilename(),'Anno_'+Y+'_T001.xlsx');const file=path.join(root,'anno.xlsx');fs.copyFileSync(await dl.path(),file);
 console.log('PASS Calendario annuale: riquadro «Excel dell’anno», area di trascinamento alta '+Math.round((await p.locator('#p-cal330 [data-a98drop]').boundingBox()).height)+' px, scarico dell’anno '+Y);
 // compilato da un altro programma (come Excel o un'AI che lavora sul file)
 const out=path.join(root,'compilato.xlsx');
 execFileSync(PY,['-c',`
import sys,datetime,openpyxl
wb=openpyxl.load_workbook(sys.argv[1]);Y=int(sys.argv[3])
g=wb['Giorni'];h=[c.value for c in g[1]]
for r in g.iter_rows(min_row=2):
  if r[0].value=='06/03/%d'%Y:
    r[h.index('Apertura')].value=datetime.time(10,0);r[h.index('Chiusura')].value='22:00';r[h.index('Budget ricavi (€)')].value=15000.5;r[h.index('Evento')].value='Saldi';r[h.index('Variazione ingressi (%)')].value=20
  if r[0].value=='01/01/%d'%Y: r[h.index('Chiuso')].value='Sì'
s=wb['Settimane'];hs=[c.value for c in s[1]];s.cell(2,hs.index('BDG FTE')+1,8.5);s.cell(2,hs.index('BDG Ricavi (€)')+1,120000)
i=wb['Ingressi'];hi=[c.value for c in i[1]];i.cell(2,hi.index('SAB')+1,85)
f=wb['Festività']
for r in f.iter_rows(min_row=2):
  if r[0].value=='Natale': r[2].value='Chiuso'
pe=wb['Periodi'];pe.append(['Natale',datetime.date(Y,12,1),datetime.date(Y,12,31)]+['']*12+['10:00','19:00',4,'','Misto',70,'',''])
wb.save(sys.argv[2])`,file,out,String(Y)]);
 // trascinato nell'area (come dall'Esplora risorse)
 const b64=fs.readFileSync(out).toString('base64');
 await p.evaluate(b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  const dt=new DataTransfer();dt.items.add(new File([u],'compilato.xlsx'));const z=document.querySelector('#p-cal330 [data-a98drop]');
  z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},b64);
 const dlg=p.locator('#a98-dialog');await dlg.locator('[data-a98="ok"]').waitFor();
 const txt=await dlg.innerText();a.match(txt,new RegExp('Anno '+Y+' · anno successivo: l’anno in corso non cambia'));
 a.match(txt,/Periodi · 1 modifica/);a.match(txt,/Natale: chiuso/);a.match(txt,/WK 1 .*budget FTE: — → 8,5/);a.match(txt,/Ingressi · 1 modifica/);a.match(txt,/2 giorni con orario o chiusura/);a.match(txt,/1 budget ricavi giornalieri/);
 await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached'});
 const db=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));const yr=db.produttivita.annual86.years[Y];
 a.deepEqual([yr.events[Y+'-03-06'].from,yr.events[Y+'-03-06'].to,yr.events[Y+'-03-06'].type,yr.events[Y+'-03-06'].pct],['10:00','22:00','Saldi',20]);
 a.equal(yr.events[Y+'-01-01'].type,'Chiusura');a.equal(db.calendario_v330.budget[Y+'-03-06'].v,15000.5);a.equal(yr.traffic['1|09:00|SAB'].value,85);
 a.deepEqual(db.calendario_v330.festivita.Natale,{chiuso:true});a.equal(db.calendario_v330.periodi[0].dal,Y+'-12-01');
 a.equal(Object.values(yr.weeks)[0].budget.fte,8.5);a.equal(db.produttivita.annual86.years[Y-1],undefined,'anno in corso non toccato');
 a.ok(JSON.stringify(await p.evaluate(()=>GOPVDesktop.listRestorePoints())).includes('prima_excel_anno'),'punto di ripristino prima');
 console.log('PASS file compilato da un altro programma e trascinato: anteprima «Anno '+Y+' · anno successivo», importati orari, chiusura, budget, evento, settimana, ingressi, periodo e festività; anno in corso non toccato; punto di ripristino prima');
 // file sbagliato: messaggio chiaro, nessun salvataggio
 await p.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['a;b'],'dati.csv'));document.querySelector('#p-cal330 [data-a98drop]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await p.locator('#a98-dialog').getByText(/Scegli un file Excel .xlsx/).waitFor();await p.locator('#a98-dialog [data-a98="x"]').click();
 console.log('PASS file non Excel trascinato: messaggio chiaro, nessun dato toccato');
 // stesso riquadro in Budget e produttività › Archivio
 await p.locator('#gopv-nav [data-nav="prod"]').click();await p.locator('[data-u="tab"][data-k="archive"]').click();
 await p.locator('[data-a98="pannello"]:visible').waitFor();a.ok(await p.getByRole('button',{name:'Modello solo produttività'}).count()>=1,'vecchio modello ancora disponibile, rinominato');
 // anagrafica: area di trascinamento grande anche lì
 await p.evaluate(()=>GOPVPeopleExcel.openImport());a.ok((await p.locator('#people82-drop').boundingBox()).height>=100);
 a.deepEqual(errors,[]);
 console.log('PASS Budget › Archivio con lo stesso riquadro (vecchio modello rinominato «solo produttività»); area di trascinamento grande anche per l’anagrafica');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
