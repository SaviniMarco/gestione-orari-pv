'use strict';
// T-200 · Colab senza cercare i file (programma reale: server + SQLite + Chromium, solo dati sintetici).
// 1) All'avvio il notebook è in Documenti\Gestione Orari PV\Colab.
// 2) «Crea il file per Colab» copia il file della settimana nella cartella Colab; la pagina mostra percorsi e «Copia percorso».
// 3) Le API accettano solo file della cartella Colab / Download e calcoli validi.
// 4) I risultato_….zip della cartella Download sono abbinati ai calcoli della settimana dall'identificativo nel nome (D-204).
// 5) Area di trascinamento visibile, collegata all'importazione.
// 6) Notebook: area di trascinamento (HTML della cella) — file sbagliato rifiutato, file giusto letto a pezzi e identico.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const Zip=require('../app/jszip.min');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'colab200-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));
const downloads=path.join(root,'Downloads');fs.mkdirSync(downloads);let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const dataDir=path.join(root,'GestioneOrariPV'),colabDir=path.join(root,'Documents','Gestione Orari PV','Colab');
const NB='1_APRI_QUESTO_SU_COLAB.ipynb';
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,what){for(let i=0;i<150;i++){try{if(await pred())return;}catch{}await delay(100);}throw Error('Condizione non raggiunta: '+what);}
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function solution(input){
 const turni=Object.fromEntries(DAYS.map((d,i)=>[d,input.dipendenti.map((e,k)=>(k+i)%7<5?{nome:e.nome,e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',gruppo:e.gruppo_presidio||''}:{nome:e.nome,tipo:'riposo'})]));
 return {week_start:input.week_start,solver_input_id:input.solver_input_id,solver_engine_version:'v80_COPERTURA_REPARTI',solver_engine_build:'v96.0',solver_status:'FEASIBLE',solver_solution_mode:'A_COMPLETA',
  esito_v93:{codice:'COMPLETO',importabile:true,messaggio:'Orario completo.',persone_con_turno:input.dipendenti.length,ore_assegnate:400,scoperture:{fasce_sotto_minimo_negozio:0},primo_orario_completo_s:28.2,tempo_totale_s:300},turni};
}
async function zip(files){const z=new Zip();for(const [k,v] of Object.entries(files))z.file(k,typeof v==='string'?v:JSON.stringify(v));return z.generateAsync({type:'nodebuffer'});}

// «Crea il file per Colab» reale (stessa catena di controlli del pulsante); se il controllo copertura apre il riquadro, «Crea il file comunque».
async function exportColab(p){await p.evaluate(()=>{window.__gopv94Export();});await p.waitForTimeout(1200);
 const go=p.locator('dialog[open] [data-go]');if(await go.count())await go.first().click();}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 a.ok(fs.existsSync(path.join(colabDir,NB)),'notebook nella cartella Colab già all\'avvio');
 a.ok(fs.readFileSync(path.join(colabDir,NB)).equals(fs.readFileSync(path.join(__dirname,'..','solver',NB))),'notebook identico a quello del programma');
 console.log('PASS avvio: il notebook è in Documenti › Gestione Orari PV › Colab');

 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900}});await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:'http://127.0.0.1:'+info.port});
 const p=await ctx.newPage(),errors=[],dialogs=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR',e.stack?.slice(0,600));});p.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(p,'si',dialogs);p.setDefaultTimeout(20000);
 await p.goto('http://127.0.0.1:'+info.port);
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.GOPVColabFiles&&window.__GOPV72_READY__);await p.waitForTimeout(1500);
 await p.evaluate(()=>{window.__msgs=[];const o=window.alert;window.alert=m=>{window.__msgs.push(String(m));};window.notify=m=>window.__msgs.push(String(m));});
 await p.evaluate('('+seed.toString()+')()');await p.waitForTimeout(1200);
 await p.evaluate(()=>{D.entries={};setModSilent?.();});await p.waitForTimeout(300);// settimana senza turni a mano: il controllo copertura consente «Crea il file comunque»
 await p.evaluate(()=>v66ShowColab?.()||switchTab('colab'));await p.waitForTimeout(800);
 a.match(await p.locator('[data-screen="colab"]').innerText(),/Documenti › Gestione Orari PV › Colab/,'prima del file: la pagina dice dove lo troverà');

 // --- export: copia nella cartella Colab + percorsi in pagina ---
 const week=await p.evaluate(()=>D.week_start);
 await exportColab(p);
 const staged=path.join(colabDir,`scheduler_input_${week}.json`);
 await until(()=>fs.existsSync(staged),'file nella cartella Colab');
 // Il server scrive il file e poi risponde: la pagina registra i percorsi solo alla risposta (su CPU lente il file si vede prima).
 await p.waitForFunction(w=>D.ui_v66?.colab_stage200?.[w]?.id,week);
 const st=await p.evaluate(w=>D.ui_v66.colab_stage200[w],week);
 const arch=path.join(root,'Documents','Gestione Orari PV','Solver','Calcoli',week,st.id,'input.json');
 a.equal(fs.readFileSync(staged,'utf8'),fs.readFileSync(arch,'utf8'),'copia identica all\'archivio del calcolo');
 a.equal(st.input,staged);a.equal(st.notebook,path.join(colabDir,NB));
 a.equal(JSON.parse(fs.readFileSync(staged,'utf8')).solver_input_id,st.id);
 await until(()=>stored().ui_v66?.colab_stage200?.[week]?.input===staged,'percorsi salvati nel database');
 await p.waitForTimeout(600);
 const page=await p.locator('[data-screen="colab"]').innerText();
 a.ok(page.includes(staged)&&page.includes(path.join(colabDir,NB)),'percorsi di file e notebook visibili');
 await p.locator(`[data-u="c200copy"][data-p="${staged}"]`).click();
 a.equal(await p.evaluate(()=>navigator.clipboard.readText()),staged,'«Copia percorso» copia il percorso del file');
 a.match((await p.evaluate(()=>window.__msgs.splice(0))).join('|'),/Nome file/);
 console.log('PASS export: file della settimana e notebook nella cartella Colab, percorsi in pagina, «Copia percorso»');

 // --- secondo export della stessa settimana: la copia si aggiorna (un file per settimana) ---
 await exportColab(p);
 await until(async()=>{const s2=await p.evaluate(w=>D.ui_v66.colab_stage200[w].id,week);return s2!==st.id&&JSON.parse(fs.readFileSync(staged,'utf8')).solver_input_id===s2;},'copia aggiornata al nuovo calcolo');
 a.equal(fs.readdirSync(colabDir).filter(f=>f.startsWith('scheduler_input_')).length,1,'un solo file per settimana');
 console.log('PASS secondo file della stessa settimana: la copia nella cartella Colab è sostituita');

 // --- API: solo file della cartella Colab / Download, calcoli validi ---
 const err=async(fn,arg)=>p.evaluate(async([fn,arg])=>{try{await GOPVDesktop[fn](...arg);return null;}catch(e){return e.message;}},[fn,arg]);
 a.match(await err('colabReveal',[path.join(dataDir,'data','gestione_orari.db')]),/non trovato/,'reveal fuori cartella rifiutato');
 a.match(await err('colabResultRead',[path.join(dataDir,'data','gestione_orari.db')]),/non trovato/,'lettura fuori cartella rifiutata');
 a.match(await err('colabStage',[week,'../../x']),/non valido/,'calcolo non valido rifiutato');
 a.match(await err('colabStage',['2026-01-05','solver-inesistente']),/non trovato/,'calcolo inesistente');
 console.log('PASS API: percorsi fuori dalle cartelle Colab/Download e calcoli non validi rifiutati');

 // --- import: risultato riconosciuto dall'identificativo del calcolo (D-204), non «l'ultimo ZIP scaricato» ---
 const input=JSON.parse(fs.readFileSync(staged,'utf8')),first=st.id,second=input.solver_input_id;a.notEqual(first,second);
 const res={schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:second,generated_at:'2026-12-08T10:00:00',scelta:'A',soluzioni:{A:solution(input)}};
 const put=async(name,files,ago)=>{const f=path.join(downloads,name);fs.writeFileSync(f,await zip(files));const t=new Date(Date.now()-ago*60000);fs.utimesSync(f,t,t);return name;};
 const zSecond=await put(`risultato_${week}_${second.slice(-12)} (1).zip`,{'pianificazione_unificata.json':res},30);// nome con « (1)» di Edge
 const zFirst=await put(`risultato_${week}_${first.slice(-12)}.zip`,{'pianificazione_unificata.json':res},20);
 await put(`risultato_2026-12-14_${second.slice(-12)}.zip`,{'x.json':'{}'},2);// altra settimana, scaricato per ultimo
 await put(`risultato_${week}_altrocalcolo.zip`,{'x.json':'{}'},1);// calcolo non di questo programma, scaricato per ultimo
 await put('PILOTA_NON_IMPORTARE_risultato_x.zip',{'x.json':'{}'},0);
 const list=await p.evaluate(()=>GOPVDesktop.colabResults());
 a.ok(!list.files.some(f=>/PILOTA/.test(f.name)),'prove pilota escluse');
 a.equal(list.files.find(f=>f.name===zSecond).id_tail,second.slice(-12),'identificativo letto dal nome (anche con « (1)»)');
 await p.locator('[data-u="c200refresh"]').first().click();
 await p.locator('[data-u="c200last"]').first().waitFor();
 const shown=await p.locator('[data-c200run]').evaluateAll(xs=>xs.map(x=>x.dataset.c200run));
 a.deepEqual(shown,[second,first],'solo i calcoli di questa settimana, dal più recente; ZIP più recenti di altre settimane/calcoli ignorati');
 a.match(await p.locator('[data-c200last]').innerText(),/il più recente/);
 const before=JSON.stringify(stored().entries);
 await p.locator(`[data-c200run="${second}"] [data-u="c200last"]`).click();
 await p.getByRole('button',{name:/Applica A/}).click();
 const mode=p.locator('#gopv82-import-mode');await mode.waitFor({timeout:4000}).then(()=>p.getByRole('button',{name:'Sostituisci tutto'}).click(),()=>{});
 await until(()=>JSON.stringify(stored().entries)!==before,'orario importato dallo ZIP dei Download');
 console.log('PASS risultato riconosciuto dall\'identificativo del calcolo (non l\'ultimo ZIP scaricato) e importato senza cercarlo');

 // --- area di trascinamento visibile e collegata ---
 await p.evaluate(()=>v66ShowColab?.()||switchTab('colab'));await p.waitForTimeout(800);
 const drop=p.locator('[data-c200drop]');a.ok(await drop.isVisible(),'area «Trascina qui lo ZIP» visibile');
 await p.evaluate(()=>{window.__msgs.length=0;const dt=new DataTransfer();dt.items.add(new File(['x'],'note.txt',{type:'text/plain'}));
  const z=document.querySelector('[data-c200drop]');z.dispatchEvent(new DragEvent('dragenter',{bubbles:true,dataTransfer:dt}));
  z.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));});
 a.match((await p.evaluate(()=>window.__msgs.splice(0))).join('|'),/Trascina lo ZIP/,'il trascinamento arriva all\'importazione (file sbagliato rifiutato)');
 console.log('PASS area di trascinamento visibile, collegata all\'importazione');
 a.deepEqual(errors,[]);

 // --- notebook: area di trascinamento della cella di caricamento ---
 const nb=JSON.parse(fs.readFileSync(path.join(__dirname,'..','solver',NB),'utf8'));
 const src=nb.cells.map(c=>[].concat(c.source).join('')).find(s=>s.includes('_GOPV_UPLOAD_HTML'));
 const html=src.match(/_GOPV_UPLOAD_HTML = r'''([\s\S]*?)'''/)[1];
 const q=await ctx.newPage();await q.setContent(html);
 const dropOn=(name,content)=>q.evaluate(([name,content])=>{const dt=new DataTransfer();dt.items.add(new File([content],name));
  document.getElementById('gopv-drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));},[name,content]);
 await dropOn('risultato_x.zip','PK');await q.waitForTimeout(100);
 a.match(await q.locator('#gopv-msg').innerText(),/non è il file giusto/,'ZIP rifiutato nel notebook');
 const big=JSON.stringify({week_start:week,pad:'é'.repeat(900000)});// > 1 MB in base64: più pezzi
 await dropOn(`scheduler_input_${week}.json`,big);
 const meta=await q.evaluate(()=>window._gopvFile);
 a.equal(meta.name,`scheduler_input_${week}.json`);a.ok(meta.parts>1,'file letto in più pezzi');
 let b64='';for(let i=0;i<meta.parts;i++)b64+=await q.evaluate(i=>window._gopvPart(i),i);
 a.equal(Buffer.from(b64,'base64').toString('utf8'),big,'contenuto identico');a.equal(Buffer.byteLength(big),meta.size);
 a.match(await q.locator('#gopv-msg').innerText(),/Caricato/);
 await q.locator('#gopv-in').setInputFiles({name:'altro.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 a.equal((await q.evaluate(()=>window._gopvFile)).name,`scheduler_input_${week}.json`,'dopo il primo file gli altri sono ignorati');
 console.log('PASS notebook: area di trascinamento, ZIP rifiutato, file JSON letto a pezzi e identico');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
