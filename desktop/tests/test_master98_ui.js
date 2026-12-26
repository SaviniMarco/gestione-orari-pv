'use strict';
// Excel unico del negozio nel programma reale (server + SQLite + Chromium), dati sintetici: voce di menu, scarico del
// file con tutti i fogli, file compilato da un altro programma (openpyxl, come Excel o un'AI) per l'anno successivo e
// file dell'anno in corso TRASCINATI INSIEME, anteprima per file con l'anno, reparto mancante con conferma, salvataggio
// unico con punto di ripristino; i due anni restano entrambi; rimandi da Calendario annuale e Budget › Archivio.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn,execFileSync}=require('child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'master98-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const PY=process.env.GOPV_TEST_PYTHON||'python3';
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
 const Y=new Date().getFullYear();
 await p.evaluate(async()=>{D.codice_negozio='T001';D.nome_pv='Negozio prova';D.gruppi_presidio=[{nome:'CASSA',righe:2,min_persone:1,vincolo_min_attivo:true}];
  D.turni_db={'ROSSI ANNA':{nome:'ROSSI ANNA',cognome:'ROSSI',nome_dip:'ANNA',matricola:'001',fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'CASSA',fless:true,wk_disponibile:true}};D._dipOrdine=['ROSSI ANNA'];
  await gopvSaveNow('manual');});
 await p.locator('#gopv-nav [data-nav="master"]').click();
 const panel=p.locator('#p-master98 [data-m98="pannello"]');await panel.waitFor();
 a.ok((await p.locator('#p-master98 [data-m98drop]').boundingBox()).height>=120,'area di trascinamento grande');
 const dl=async y=>{await panel.locator('[data-m98y]').selectOption(String(y));await p.locator('#p-master98 [data-m98dl]',{hasText:String(y)}).waitFor();
  const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#p-master98 [data-m98dl]').click()]);a.equal(d.suggestedFilename(),'Excel_unico_T001_'+y+'.xlsx');
  const f=path.join(root,'m'+y+'.xlsx');fs.copyFileSync(await d.path(),f);return f;};
 const f1=await dl(Y),f2=await dl(Y+1);
 console.log('PASS menu Configurazione › Excel unico del negozio: area di trascinamento grande, scarico dell’anno '+Y+' e '+(Y+1));
 // compilati da un altro programma: anno in corso (regole, persona nuova in un reparto nuovo, ferie) e anno successivo (settimana, ingressi)
 const o1=path.join(root,'c1.xlsx'),o2=path.join(root,'c2.xlsx');
 const sheets=execFileSync(PY,['-c',`
import sys,datetime,openpyxl
wb=openpyxl.load_workbook(sys.argv[1]);Y=int(sys.argv[5]);print(','.join(wb.sheetnames))
r=wb['Regole']
for row in r.iter_rows(min_row=2):
  if row[4].value=='presidio_min_default': row[2].value=4
  if row[4].value=='money_time_v100.mode': row[2].value='Mista'
n=wb['Negozio']
for row in n.iter_rows(min_row=2):
  if row[0].value=='Store manager': row[1].value='Direttore prova'
d=wb['Dipendenti'];h=[c.value for c in d[1]];v={'Matricola':'002','Cognome':'Verdi','Nome':'Sara','Ore settimanali':30,'Reparto':'VENDITA','Tipo orario':'Flessibile','Giorni di lavoro':5}
d.append([v.get(x) for x in h])
f=wb['Ferie e assenze'];f.append(['002','','Ferie',datetime.date(Y,8,10),datetime.date(Y,8,14),None,None,None,'Approvata','estate',None])
wb.save(sys.argv[2])
wb=openpyxl.load_workbook(sys.argv[3])
s=wb['Settimane'];hs=[c.value for c in s[1]];s.cell(2,hs.index('BDG Ricavi (€)')+1,120000)
i=wb['Ingressi'];hi=[c.value for c in i[1]];i.cell(2,hi.index('SAB')+1,85)
wb.save(sys.argv[4])`,f1,o1,f2,o2,String(Y)]).toString();
 for(const n of ['Negozio','Orari negozio','Regole','Presidio per fascia','Reparti','Dipendenti','Turni ABC','Dipendenti altro','Ferie e assenze','Anno','Giorni','Settimane','Ingressi','Periodi','Festività'])a.ok(sheets.includes(n),'foglio '+n);
 // trascinati insieme
 const files=[[o1,'anno_corrente.xlsx'],[o2,'anno_prossimo.xlsx']].map(([f,n])=>[fs.readFileSync(f).toString('base64'),n]);
 await p.evaluate(files=>{const dt=new DataTransfer();for(const [b64,n] of files){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);dt.items.add(new File([u],n));}
  const z=document.querySelector('#p-master98 [data-m98drop]');z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},files);
 const dlg=p.locator('#m98-dialog');await dlg.locator('[data-a98="ok"]').waitFor();
 let txt=await dlg.innerText();a.match(txt,new RegExp('anno_corrente.xlsx · anno '+Y+' · anno in corso'));a.match(txt,/Crea i reparti mancanti \(VENDITA\)/);
 a.equal(await dlg.locator('[data-a98="ok"]').isDisabled(),true,'senza conferma del reparto nuovo non si importa');
 await dlg.locator('[data-m98="createMissing"]').click();await dlg.getByText(new RegExp('anno_prossimo.xlsx · anno '+(Y+1)+' · anno successivo')).waitFor();
 txt=await dlg.innerText();a.match(txt,/Regole · 2 modifiche/);a.match(txt,/Ferie e assenze · 1 modifica/);a.match(txt,/Settimane · 1 modifica/);a.match(txt,/Ingressi · 1 modifica/);
 await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached'});
 const db=await p.evaluate(async()=>JSON.parse((await GOPVDesktop.loadState()).payload));
 a.equal(db.scheduler_cfg.presidio_min_default,4);a.equal(db.scheduler_cfg.money_time_v100.mode,'misto');a.equal(db.nome_manager,'Direttore prova');
 a.ok(db.gruppi_presidio.some(g=>g.nome==='VENDITA'));const sara=Object.values(db.turni_db).find(x=>x.matricola==='002');a.ok(sara&&db.turni_db['ROSSI ANNA']);
 a.equal(db.ferie_annuali[Y][sara.nome][Y+'-08-12'].tipo,'ferie');
 const y2=db.produttivita.annual86.years[Y+1];a.equal(y2.traffic['1|09:00|SAB'].value,85);a.equal(Object.values(y2.weeks)[0].budget.sales,120000);
 a.ok(JSON.stringify(await p.evaluate(()=>GOPVDesktop.listRestorePoints())).includes('prima_excel_unico'),'punto di ripristino prima');
 console.log('PASS due file (anno '+Y+' e '+(Y+1)+') compilati da un altro programma e trascinati insieme: anteprima per file con l’anno, reparto nuovo con conferma, regole, persona, ferie, settimane e ingressi salvati in un colpo con punto di ripristino');
 // file sbagliato
 await p.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['a;b'],'dati.csv'));document.querySelector('#p-master98 [data-m98drop]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await p.locator('#m98-dialog').getByText(/non è un file Excel .xlsx/).waitFor();await p.locator('#m98-dialog [data-a98="x"]').click();
 // rimandi da Calendario annuale e Budget › Archivio
 await p.evaluate(()=>gopvOpenCalendar());await p.locator('#p-cal330 [data-m98="link"]').waitFor();await p.locator('#p-cal330 [data-m98go]').click();await panel.waitFor({state:'visible'});
 await p.locator('#gopv-nav [data-nav="prod"]').click();await p.locator('[data-u="tab"][data-k="archive"]').click();await p.locator('[data-m98="link"]:visible').waitFor();
 a.deepEqual(errors,[]);
 console.log('PASS file non Excel con messaggio chiaro; rimandi all’Excel unico da Calendario annuale e Budget › Archivio; nessun errore JavaScript');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
