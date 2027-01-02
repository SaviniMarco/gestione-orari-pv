'use strict';
// P0-1 · «Failed to fetch» e integrità dei salvataggi (programma reale: server + SQLite + Chromium, solo dati sintetici).
// 1) Salvataggio confermato: i dati sono nel database (lettura diretta di SQLite).
// 2) Server spento: nessun «salvato», barra rossa con cosa fare, copia di recupero con le modifiche.
// 3) Validazione con server spento: la settimana NON resta «validata», torna allo stato precedente, nessun salvataggio nascosto dopo.
// 4) Riapertura: il programma propone il ripristino, salva le modifiche e cancella la copia di recupero.
// 5) Server: richiesta troppo grande → 413 con messaggio (non più connessione chiusa); nessuna chiusura per inattività dopo pochi minuti.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'salva300-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));
const dataDir=path.join(root,'GestioneOrariPV');let b,srv;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root};
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,what,n=150){for(let i=0;i<n;i++){try{if(await pred())return;}catch{}await delay(100);}throw Error('Condizione non raggiunta: '+what);}
async function start(){try{fs.unlinkSync(path.join(dataDir,'server.json'));}catch{}srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});let info=null;
 await until(()=>{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')));return info.pid===srv.pid;},'server avviato');return info;}
async function stop(){const s=srv;s.kill('SIGKILL');await new Promise(r=>s.exitCode!==null||s.signalCode?r():s.once('exit',r));try{fs.unlinkSync(path.join(dataDir,'server.lock'));}catch{}}

(async()=>{let info=await start();
 // 5) Server: corpo troppo grande → risposta 413 leggibile (prima: connessione chiusa = «Failed to fetch»).
 {const src=fs.readFileSync(path.join(__dirname,'..','app','server.js'),'utf8');
  a.match(src,/send\(413,/,'413 con messaggio');a.ok(!/raw\.length>30\*1024\*1024\)req\.destroy/.test(src),'niente chiusura brutale della connessione');
  a.match(src,/IDLE_MS=Number\(process\.env\.GOPV_IDLE_MS\)\|\|8\*60\*60\*1000/,'chiusura per inattività solo dopo 8 ore');
  a.match(src,/Ripresa dopo sospensione/,'standby: l’attesa riparte');a.match(src,/windowsHide:true/,'Windows: server in background senza finestra nera');
  console.log('PASS server: 413 leggibile, inattività 8 h con ripresa dopo standby, avvio senza finestra «node»');}

 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900}});let p=await ctx.newPage();const errors=[],dialogs=[];
 const wire=pg=>{pg.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR',e.stack?.slice(0,400));});pg.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(pg,'si',dialogs);pg.setDefaultTimeout(30000);};wire(p);
 const ready=async pg=>{await pg.waitForFunction(()=>window.__GOPV_READY__===true&&window.__V64_HOOKS__&&window.v83ApprovalReady?.());await pg.waitForTimeout(1500);};
 await p.goto('http://127.0.0.1:'+info.port);await ready(p);
 await p.evaluate('('+seed.toString()+')()');await p.evaluate(()=>v75Save());
 await until(()=>stored().nome_pv==='PV Demo','seed nel database');
 console.log('PASS 1: salvataggio confermato e presente in SQLite');

 // 2) Server spento: salvataggio non confermato → barra rossa, copia di recupero, niente «salvato».
 await stop();
 const r2=await p.evaluate(async()=>{D.nome_pv='PV Modificato dopo il guasto';let err=null;try{await GOPVDesktop.saveState(JSON.stringify(D),'manual');}catch(e){err=e.message;}
  const rec=await GOPVDesktop.recovery.get();return {err,bar:document.getElementById('gopv-save-bar')?.textContent||'',rec:rec?JSON.parse(rec.payload).nome_pv:null,unsaved:GOPVDesktop.hasUnsaved()};});
 a.ok(r2.err&&!/Failed to fetch/i.test(r2.err),'errore leggibile, non «Failed to fetch»: '+r2.err);a.match(r2.err,/non risponde/);
 a.match(r2.bar,/Modifiche NON salvate/);a.match(r2.bar,/copia di recupero/);a.match(r2.bar,/Riprova ora/);
 a.equal(r2.rec,'PV Modificato dopo il guasto','copia di recupero con le modifiche');a.ok(r2.unsaved);
 a.equal(stored().nome_pv,'PV Demo','il database non è stato toccato');
 console.log('PASS 2: server spento → errore chiaro, barra rossa con cosa fare, copia di recupero');

 // 3) Validazione con server spento: torna allo stato precedente, mai «validata» senza conferma del database.
 const r3=await p.evaluate(async()=>{window.__msgs=[];const oldAlert=window.alert;window.alert=m=>{window.__msgs.push(String(m));oldAlert(m);};window.v70AuditScheduleHard=()=>({ok:true,errors:[],warnings:[]});const before=D.week_status_by_week[D.week_start]||D.week_status;
  const ret=v63SetWeekStatus('validata');const during={st:D.week_status_by_week[D.week_start],veil:!!document.getElementById('gopv-status-saving')};
  const res=await ret;const rec=await GOPVDesktop.recovery.get();
  return {before,during,res,after:D.week_status_by_week[D.week_start]||D.week_status,veil:!!document.getElementById('gopv-status-saving'),recStatus:rec?JSON.parse(rec.payload).week_status_by_week?.[D.week_start]:null,recName:rec?JSON.parse(rec.payload).nome_pv:null,msgs:window.__msgs};});
 a.ok(r3.during.veil,'durante il salvataggio la finestra è bloccata («Salvataggio … in corso»)');
 a.equal(r3.res,false,'esito della validazione: non riuscita');a.equal(r3.after,r3.before,'la settimana torna allo stato precedente');a.ok(!r3.veil);
 a.notEqual(r3.recStatus,'validata','la copia di recupero non contiene la validazione annullata');a.equal(r3.recName,'PV Modificato dopo il guasto','le modifiche precedenti restano nella copia');
 a.ok(r3.msgs.some(m=>/NON risulta (validata|modificata)/.test(m)&&/Cosa fare/.test(m)),'messaggio: la settimana NON risulta validata: '+JSON.stringify(r3.msgs));
 console.log('PASS 3: validazione con database non raggiungibile → stato precedente, messaggio chiaro, nessuna validazione nascosta');

 // 4) Riapertura: proposta di ripristino, salvataggio, copia di recupero cancellata.
 await p.close();info=await start();p=await ctx.newPage();wire(p);dialogs.length=0;
 await p.goto('http://127.0.0.1:'+info.port);await ready(p);
 a.ok(dialogs.some(m=>/modifiche NON salvate/i.test(m)),'proposta di ripristino alla riapertura');
 await until(()=>stored().nome_pv==='PV Modificato dopo il guasto','modifiche ripristinate nel database');
 const st=stored();a.notEqual(st.week_status_by_week?.[st.week_start],'validata','nessuna validazione ripristinata');
 a.equal(await p.evaluate(async()=>!!(await GOPVDesktop.recovery.get())),false,'copia di recupero cancellata dopo il salvataggio');
 a.equal(await p.evaluate(()=>document.getElementById('gopv-save-bar')),null,'nessuna barra rossa');
 console.log('PASS 4: riapertura → ripristino proposto, salvato nel database, copia di recupero cancellata');

 // 2b) Ricollegamento: se il server torna raggiungibile, i dati rimasti indietro si salvano da soli (Riprova ora).
 const r5=await p.evaluate(async()=>{D.nome_manager='Manager dopo ricollegamento';await GOPVDesktop.saveState(JSON.stringify(D),'manual');return GOPVDesktop.hasUnsaved();});
 a.equal(r5,false);a.equal(stored().nome_manager,'Manager dopo ricollegamento');
 a.deepEqual(errors,[],'nessun errore JavaScript');
 console.log('PASS 5: salvataggi successivi confermati, nessun errore della pagina');
 await b.close();await stop();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}try{srv?.kill('SIGKILL');}catch{}process.exit(1);});
