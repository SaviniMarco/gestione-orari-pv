'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
// RS-12 (revisione 17/12): la cronologia interna «snapshots» (30 copie intere dello stato) faceva crescere il database di
// ~2,6 MB a settimana (138 MB dopo un anno con 10 persone) e con lui ogni punto di ripristino. Ora ogni copia è compressa
// (gzip, testo «gz1:» + base64, circa 10 volte più piccola). Stessa tabella e stesse colonne: compatibile all'indietro.
const SNAP_GZ='gz1:';
function packSnapshot(text){return SNAP_GZ+zlib.gzipSync(Buffer.from(String(text),'utf8'),{level:6}).toString('base64');}
function unpackSnapshot(text){const s=String(text||'');return s.startsWith(SNAP_GZ)?zlib.gunzipSync(Buffer.from(s.slice(SNAP_GZ.length),'base64')).toString('utf8'):s;}
const { spawn, execFileSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');

const VERSION = require('./version').version; // B7: fonte unica in version.js
const {validateApproval}=require('./approval83');
const APP_DIR = __dirname;
const HTML_FILE = path.join(APP_DIR, 'index.html');
let TOKEN = crypto.randomBytes(24).toString('hex');
const HOST = '127.0.0.1';
const SERVER_ONLY = new Set(['server.js','approval83.js']);
// C7: impostazioni modificabili dall'interfaccia (le altre si cambiano solo con i comandi dedicati, es. cartella Drive).
const SETTINGS_WRITE = {
  pv_code: v => typeof v === 'string' && v.trim() && v.length <= 80 ? v.trim() : undefined,
  backup_retention: v => Number.isInteger(v) && v >= 5 && v <= 365 ? v : undefined,
};
const SETTINGS_READ = new Set([...Object.keys(SETTINGS_WRITE), 'drive_backup_enabled', 'drive_backup_path', 'last_backup']);
const DEFAULT_PORT = 43178;
const STARTED_AT = nowIso();
let db;
let lastHeartbeat = Date.now();
// Limiti del server locale (P0-1): corpo massimo di una richiesta e chiusura per inattività (finestra chiusa).
const MAX_BODY=256*1024*1024, IDLE_MS=Number(process.env.GOPV_IDLE_MS)||8*60*60*1000;
let paths;
let ownsLock=false,activeDialogs=0;

function nowIso(){ return new Date().toISOString(); }
function stamp(){ return nowIso().replace(/[:.]/g,'-'); }
function ensureDir(p){ fs.mkdirSync(p,{recursive:true}); return p; }
function jsonParse(s,f=null){ try{return JSON.parse(s);}catch{return f;} }
function hash(v){ return crypto.createHash('sha1').update(String(v)).digest('hex').slice(0,20); }
function log(msg,extra=''){ try{if(fs.existsSync(paths.log)&&fs.statSync(paths.log).size>2*1024*1024){for(let i=3;i>=1;i--){const a=paths.log+'.'+i,b=paths.log+'.'+(i+1);if(fs.existsSync(a)){if(i===3)fs.unlinkSync(a);else fs.renameSync(a,b);}}fs.renameSync(paths.log,paths.log+'.1');}fs.appendFileSync(paths.log,`[${nowIso()}] ${msg}${extra?' '+extra:''}\n`,'utf8');}catch{} }
function docsPath(){
  if(process.platform==='win32'){try{const p=execFileSync('powershell.exe',['-NoProfile','-Command',"[Environment]::GetFolderPath('MyDocuments')"],{encoding:'utf8',windowsHide:true,timeout:10000}).trim();if(p)return p;}catch(e){log('Cartella Documenti',e.message);}}
  const home=os.homedir();
  const candidates=[process.env.OneDriveCommercial,process.env.OneDrive,process.env.USERPROFILE,home].filter(Boolean).map(x=>path.join(x,'Documents'));
  return candidates.find(fs.existsSync)||path.join(home,'Documents');
}
function initPaths(){
  const root=ensureDir(path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'GestioneOrariPV'));
  const docs=ensureDir(path.join(docsPath(),'Gestione Orari PV'));
  paths={root,data:ensureDir(path.join(root,'data')),logs:ensureDir(path.join(root,'logs')),db:path.join(root,'data','gestione_orari.db'),log:path.join(root,'logs','server.log'),documents:docs,localBackups:ensureDir(path.join(root,'backups')),conflicts:path.join(root,'recovery'),legacyBackups:path.join(docs,'Backup','Locale'),exports:ensureDir(path.join(docs,'Export')),zucchetti:ensureDir(path.join(docs,'Export','Zucchetti')),solver:path.join(docs,'Solver','v80'),solverInput:ensureDir(path.join(docs,'Solver','Calcoli')),solverOutput:ensureDir(path.join(docs,'Solver','Calcoli')),colab:ensureDir(path.join(docs,'Colab')),portFile:path.join(root,'server.json')};
  const migrated=path.join(root,'backup_migration_v77.done');if(!fs.existsSync(migrated)){if(fs.existsSync(paths.legacyBackups))for(const name of fs.readdirSync(paths.legacyBackups)){if(name.endsWith('.db')){const src=path.join(paths.legacyBackups,name),dst=path.join(paths.localBackups,name);if(fs.statSync(src).isFile()&&!fs.existsSync(dst))fs.copyFileSync(src,dst);}}fs.writeFileSync(migrated,nowIso());}
  const bundledSolver=path.join(APP_DIR,'..','solver');
  if(fs.existsSync(bundledSolver)){
    const files=fs.readdirSync(bundledSolver,{withFileTypes:true}).filter(x=>x.isFile()).map(x=>x.name).sort();
    const kitHash=crypto.createHash('sha256');
    const kit=files.map(name=>{const bytes=fs.readFileSync(path.join(bundledSolver,name));kitHash.update(name+'\0').update(crypto.createHash('sha256').update(bytes).digest());return [name,bytes];});
    paths.solver=ensureDir(path.join(docs,'Solver','Kit_'+kitHash.digest('hex').slice(0,12)));
    for(const [name,bytes] of kit){
      const dst=path.join(paths.solver,name);
      if(!fs.existsSync(dst)||!fs.readFileSync(dst).equals(bytes))fs.writeFileSync(dst,bytes);
    }
    // T-200: il notebook anche nella cartella Colab, accanto ai file da caricare (sempre la versione del programma installato).
    for(const [name,bytes] of kit)if(name==='1_APRI_QUESTO_SU_COLAB.ipynb'){const dst=path.join(paths.colab,name);try{if(!fs.existsSync(dst)||!fs.readFileSync(dst).equals(bytes))fs.writeFileSync(dst,bytes);}catch(e){log('Notebook Colab',e.message);}}
  }
}
function openDb(){
  if(db)try{db.close();}catch{}
  db=new DatabaseSync(paths.db);
  db.exec(`PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS app_state(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL,app_version TEXT NOT NULL,schema_version INTEGER NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS employees(employee_id TEXT PRIMARY KEY,matricola TEXT,display_name TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS weeks(week_start TEXT PRIMARY KEY,status TEXT NOT NULL,entries_json TEXT NOT NULL,saved_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS calendar_events(event_id TEXT PRIMARY KEY,employee_id TEXT,employee_name TEXT,event_date TEXT NOT NULL,event_type TEXT,payload TEXT NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS productivity_snapshots(week_start TEXT NOT NULL,snapshot_type TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(week_start,snapshot_type));
  CREATE TABLE IF NOT EXISTS rotation_history(week_start TEXT NOT NULL,employee_id TEXT NOT NULL,rotation_type TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(week_start,employee_id,rotation_type));
  CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,week_start TEXT,status TEXT,payload TEXT NOT NULL,created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT,event_type TEXT NOT NULL,week_start TEXT,payload TEXT,created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_cal_date ON calendar_events(event_date);CREATE INDEX IF NOT EXISTS idx_snap_date ON snapshots(created_at);`);
  db.prepare(`INSERT INTO meta(key,value,updated_at) VALUES('app_version',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).run(VERSION,nowIso());
  compactSnapshots();
}
// RS-12: database di versioni precedenti: comprime una volta le copie non compresse e recupera lo spazio (VACUUM).
// Se qualcosa va storto il database resta com'era (transazione) e il programma parte comunque.
function compactSnapshots(){
  try{
    const rows=db.prepare(`SELECT id,payload FROM snapshots WHERE substr(payload,1,4)<>'${SNAP_GZ}'`).all();
    if(!rows.length)return 0;
    const up=db.prepare('UPDATE snapshots SET payload=? WHERE id=?');
    db.exec('BEGIN');try{for(const r of rows)up.run(packSnapshot(r.payload),r.id);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
    try{db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.exec('VACUUM');}catch(e){log('VACUUM non eseguito',e.message);}
    log('Cronologia compressa',rows.length+' copie');return rows.length;
  }catch(e){log('Compressione cronologia non eseguita',e.message);return 0;}
}
function setting(k,f=null){const r=db.prepare('SELECT value FROM settings WHERE key=?').get(k);return r?jsonParse(r.value,r.value):f;}
function setSetting(k,v){if(JSON.stringify(setting(k))===JSON.stringify(v))return;db.prepare(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`).run(k,JSON.stringify(v),nowIso());}
function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}}
function syncState(st){
 const at=nowIso();{
  db.exec('DELETE FROM employees');const es=db.prepare('INSERT INTO employees VALUES(?,?,?,?,?)'),used=new Set();
  for(const [name,x0] of Object.entries(st.turni_db||{})){const x=x0||{},base=String(x.employee_id||x.matricola||`emp-${hash(name)}`);let id=base;if(used.has(id))id=base+'-'+hash(name);while(used.has(id))id+='-';used.add(id);es.run(id,String(x.matricola||''),name,JSON.stringify(x),at);}
  db.exec('DELETE FROM weeks;DELETE FROM productivity_snapshots;DELETE FROM rotation_history');const ws=db.prepare(`INSERT INTO weeks VALUES(?,?,?,?) ON CONFLICT(week_start) DO UPDATE SET status=excluded.status,entries_json=excluded.entries_json,saved_at=excluded.saved_at`);
  if(st.week_start)ws.run(st.week_start,st.week_status_by_week?.[st.week_start]||st.week_status||'bozza',JSON.stringify(st.entries||{}),at);
  for(const [w,a] of Object.entries(st.week_archive||{}))if(w!==st.week_start)ws.run(w,a?.status||st.week_status_by_week?.[w]||'bozza',JSON.stringify(a?.entries||{}),a?.saved_at||at);
  db.exec('DELETE FROM calendar_events');const cs=db.prepare('INSERT INTO calendar_events VALUES(?,?,?,?,?,?,?)');
  for(const people of Object.values(st.ferie_annuali||{}))for(const [name,days] of Object.entries(people||{}))for(const [date,e0] of Object.entries(days||{})){const e=e0||{},id=String(e.event_id||`evt-${hash(`${name}|${date}|${e.tipo||''}`)}`);cs.run(id,String(e.employee_id||''),name,date,String(e.tipo||''),JSON.stringify(e),String(e.updated_at||at));}
  const ps=db.prepare(`INSERT INTO productivity_snapshots VALUES(?,?,?,?) ON CONFLICT(week_start,snapshot_type) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`);
  for(const [w,s] of Object.entries(st.produttivita?.weekly_history||{}))ps.run(w,'consolidato',JSON.stringify(s),at);for(const [w,s] of Object.entries(st.produttivita?.draft_history||{}))ps.run(w,'bozza',JSON.stringify(s),at);
  const rs=db.prepare(`INSERT INTO rotation_history VALUES(?,?,?,?,?) ON CONFLICT(week_start,employee_id,rotation_type) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`);
  for(const [typ,col] of [['consolidato',st.rotazioni_history||{}],['bozza',st.rotazioni_draft||{}]])for(const [w,r] of Object.entries(col))for(const [name,p] of Object.entries(r?.dipendenti||{})){const id=String(p?.employee_id||st.turni_db?.[name]?.employee_id||st.turni_db?.[name]?.matricola||`emp-${hash(name)}`);rs.run(w,id,typ,JSON.stringify({name,...p}),at);}
 }
}
function saveState(payload,reason='autosave',expectedRevision){
 const st=JSON.parse(payload);if(!st||typeof st!=='object'||Array.isArray(st)||!st.entries||!st.turni_db)throw new Error('Stato applicazione non valido');
 const at=nowIso(),schema=Math.max(1,Number(st._schema_version||9)||9),previous=loadState();
 const currentRevision=previous?.revision??null;
 if(previous?.payload===payload&&previous.app_version===VERSION&&reason==='autosave')return{savedAt:previous.updated_at,revision:currentRevision,unchanged:true,bytes:Buffer.byteLength(payload),warning:setting('index_warning',null)};
 if(expectedRevision!==undefined&&expectedRevision!==currentRevision){
  const error='Un’altra finestra ha già salvato modifiche. Questa bozza non ha sovrascritto il database.';
  try{
   const id=crypto.createHash('sha256').update(payload).digest('hex');
   const draft=path.join(ensureDir(paths.conflicts),'Bozza_'+id.slice(0,24)+'.json');
   if(!fs.existsSync(draft)){
    const tmp=draft+'.'+crypto.randomUUID()+'.tmp';
    try{fs.writeFileSync(tmp,payload,{encoding:'utf8',mode:0o600});fs.renameSync(tmp,draft);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
   }
   return{conflict:true,error:error+' Copia locale di recupero: '+draft+'. Riapri la finestra per vedere i dati più recenti.'};
  }catch(e){log('Bozza in conflitto non salvata',e.message);return{conflict:true,error:error+' Impossibile salvare la copia di recupero. Mantieni aperta questa finestra per copiare le modifiche.'};}
 }
 const hv0=JSON.stringify(st.hard_validation_v70??null);
 const denied=validateApproval(st,previous?JSON.parse(previous.payload):null,reason);
 if(denied)return denied;
 // anomalia 01: anche il ricontrollo del server (certificazione aggiornata) va salvato
 if(['validata','pubblicata'].includes(reason)||JSON.stringify(st.hard_validation_v70??null)!==hv0)payload=JSON.stringify(st);
 const revision=crypto.randomUUID();
 let warning=null;const ids=new Set(),matricole=new Set();for(const x of Object.values(st.turni_db)){const id=x?.employee_id||x?.matricola;if(id&&ids.has(String(id)))warning='Dati salvati. Sono presenti identificativi dipendente duplicati: correggi le matricole in anagrafica.';if(id)ids.add(String(id));if(x?.matricola){if(matricole.has(String(x.matricola)))warning='Dati salvati. Sono presenti matricole duplicate: correggile in anagrafica.';matricole.add(String(x.matricola));}}
 tx(()=>{
 db.prepare(`INSERT INTO app_state VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,app_version=excluded.app_version,schema_version=excluded.schema_version,updated_at=excluded.updated_at`).run(payload,VERSION,schema,at);
 if(reason!=='autosave')db.prepare('INSERT INTO audit_log(event_type,week_start,payload,created_at) VALUES(?,?,?,?)').run(reason,st.week_start||'',JSON.stringify({status:st.week_status_by_week?.[st.week_start]||st.week_status||'',...(['validata','pubblicata'].includes(reason)?{validation:st.hard_validation_v70}:{})}),at);
 if(['manual','validata','pubblicata','import_solver','import_dipendenti_excel','before_restore','import_archivio'].includes(reason)&&previous?.payload!==payload)db.prepare('INSERT INTO snapshots(kind,week_start,status,payload,created_at) VALUES(?,?,?,?,?)').run(reason,st.week_start||'',st.week_status_by_week?.[st.week_start]||st.week_status||'bozza',packSnapshot(payload),at);
 db.exec('SAVEPOINT derived');try{syncState(st);db.exec('RELEASE derived');}catch(e){db.exec('ROLLBACK TO derived;RELEASE derived');warning='Dati salvati; riepiloghi non aggiornati: '+e.message;log('Indici non aggiornati',e.message);}
 setSetting('index_warning',warning);
 db.prepare("INSERT INTO meta(key,value,updated_at) VALUES('state_revision',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").run(revision,at);
 db.exec("DELETE FROM snapshots WHERE id NOT IN (SELECT id FROM snapshots ORDER BY id DESC LIMIT 30);DELETE FROM audit_log WHERE julianday(created_at) < julianday('now','-90 days') OR id NOT IN (SELECT id FROM audit_log ORDER BY id DESC LIMIT 10000)");
 });
 if(reason!=='autosave')log('Salvataggio',reason);return{savedAt:at,revision,bytes:Buffer.byteLength(payload),schemaVersion:schema,warning};
}
function loadState(){const row=db.prepare('SELECT payload,updated_at,app_version,schema_version FROM app_state WHERE id=1').get();return row?{...row,revision:db.prepare("SELECT value FROM meta WHERE key='state_revision'").get()?.value||'legacy-'+hash(row.updated_at+'|'+row.payload),warning:setting('index_warning',null)}:null;}
function quote(s){return String(s).replace(/'/g,"''");}
function prune(dir,prefix,max){
 const files=fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.startsWith(prefix)&&x.name.endsWith('.db')).map(x=>{const p=path.join(dir,x.name),stat=fs.statSync(p);return {p,t:stat.mtimeMs,bytes:stat.size};}).sort((a,b)=>b.t-a.t):[];
 if(!files.length)return;
 const recent=Math.max(1,Math.min(180,Number(max)||30)), now=Date.now(), budget=512*1024*1024;
 const dates=new Set(), months=new Set(), keep=new Set();let bytes=0;
 for(const [i,x] of files.entries()){
  const d=new Date(x.t).toISOString().slice(0,10),m=d.slice(0,7), age=(now-x.t)/86400000;
  // UX-21 (decisione Marco 10/12): ultimi N punti di ripristino + il più recente di ogni mese per 12 mesi.
  if((i<recent||age<=366&&!months.has(m))&&(i===0||bytes+x.bytes<=budget)){
   keep.add(x.p);bytes+=x.bytes;dates.add(d);months.add(m);
  }
 }
 for(const x of files)if(!keep.has(x.p))try{fs.unlinkSync(x.p);try{fs.unlinkSync(x.p.replace(/\.db$/,'.json'));}catch{}}catch{}
}
function backupBytes(){let total=0;try{for(const x of fs.readdirSync(paths.localBackups,{withFileTypes:true}))if(x.isFile()&&x.name.endsWith('.db'))total+=fs.statSync(path.join(paths.localBackups,x.name)).size;}catch{}return total;}

// UX-21: ogni punto di ripristino ha accanto un file .json con data, motivo e contenuto (persone, settimane, assenze).
function pointSummary(payload){try{const st=JSON.parse(payload||'null');if(!st)return null;const weeks=new Set(Object.keys(st.week_archive||{}));if(st.week_start)weeks.add(st.week_start);
 let assenze=0;for(const people of Object.values(st.ferie_annuali||{}))for(const days of Object.values(people||{}))assenze+=Object.keys(days||{}).length;
 const fin=[...weeks].filter(w=>['validata','pubblicata'].includes(st.week_status_by_week?.[w]||st.week_archive?.[w]?.status)).length;
 return {persone:Object.keys(st.turni_db||{}).length,settimane:weeks.size,settimane_validate:fin,assenze,settimana_aperta:st.week_start||'',negozio:st.nome_pv||''};}catch{return null;}}
function writeSidecar(file,reason,payload,at){try{fs.writeFileSync(file.replace(/\.db$/,'.json'),JSON.stringify({at:at||nowIso(),reason,summary:pointSummary(payload)}));}catch(e){log('Descrizione punto di ripristino non scritta',e.message);}}
function backup(reason='manuale',drive=true){db.exec('PRAGMA wal_checkpoint(TRUNCATE)');const code=String(setting('pv_code','PV')).replace(/[^\w-]/g,'_'),name=`GestioneOrariPV_${code}_${stamp()}.db`,local=path.join(paths.localBackups,name);if(fs.existsSync(local))fs.unlinkSync(local);db.exec(`VACUUM INTO '${quote(local)}'`);writeSidecar(local,reason,db.prepare('SELECT payload FROM app_state WHERE id=1').get()?.payload);const keep=Number(setting('backup_retention',30))||30;prune(paths.localBackups,`GestioneOrariPV_${code}_`,keep);let driveTarget=null,driveError=null;const dp=setting('drive_backup_path','');if(drive&&setting('drive_backup_enabled',false)&&dp){try{ensureDir(dp);driveTarget=path.join(dp,name);fs.copyFileSync(local,driveTarget);try{fs.copyFileSync(local.replace(/\.db$/,'.json'),driveTarget.replace(/\.db$/,'.json'));}catch{}prune(dp,`GestioneOrariPV_${code}_`,keep);}catch(e){driveError=e.message;}}const r={at:nowIso(),reason,localTarget:local,driveTarget,driveError};setSetting('last_backup',r);return r;}
function status(){const s=db.prepare('SELECT updated_at,length(payload) bytes FROM app_state WHERE id=1').get();return{appVersion:VERSION,dbPath:paths.db,dbBytes:fs.existsSync(paths.db)?fs.statSync(paths.db).size:0,lastStateSave:s?.updated_at||null,stateBytes:s?.bytes||0,employeeCount:db.prepare('SELECT count(*) n FROM employees').get().n,weekCount:db.prepare('SELECT count(*) n FROM weeks').get().n,calendarCount:db.prepare('SELECT count(*) n FROM calendar_events').get().n,driveEnabled:!!setting('drive_backup_enabled',false),drivePath:setting('drive_backup_path',''),retention:Number(setting('backup_retention',30))||30,backupBytes:backupBytes(),migrationBackup:setting('last_upgrade_backup',null)||setting('backup_pre_v86',null),lastBackup:setting('last_backup',null),indexWarning:setting('index_warning',null),paths};}
async function psDialog(kind){if(process.platform!=='win32')return null;activeDialogs++;try{let script='';if(kind==='folder')script="Add-Type -AssemblyName System.Windows.Forms;$d=New-Object System.Windows.Forms.FolderBrowserDialog;$d.Description='Seleziona cartella Google Drive per backup';if($d.ShowDialog() -eq 'OK'){$d.SelectedPath}";else if(kind==='backup')script=`Add-Type -AssemblyName System.Windows.Forms;$d=New-Object System.Windows.Forms.OpenFileDialog;$d.Title='Seleziona backup';$d.Filter='Backup SQLite (*.db)|*.db';$d.InitialDirectory='${paths.localBackups.replace(/'/g,"''")}';if($d.ShowDialog() -eq 'OK'){$d.FileName}`;else script=`Add-Type -AssemblyName System.Windows.Forms;$d=New-Object System.Windows.Forms.OpenFileDialog;$d.Title='Seleziona risultato solver';$d.Filter='File JSON (*.json)|*.json';$d.InitialDirectory='${paths.solverOutput.replace(/'/g,"''")}';if($d.ShowDialog() -eq 'OK'){$d.FileName}`;return await new Promise((resolve,reject)=>{const child=spawn('powershell.exe',['-NoProfile','-Sta','-Command',script],{windowsHide:true});let out='',err='';child.stdout.setEncoding('utf8');child.stdout.on('data',c=>out+=c);child.stderr.on('data',c=>err+=c);child.on('error',reject);child.on('close',code=>code===0?resolve(out.trim()||null):reject(new Error(err||'Scelta file non riuscita')));});}finally{activeDialogs--;lastHeartbeat=Date.now();}}

function restore(file){
 if(path.resolve(file)===path.resolve(paths.db))throw new Error('Seleziona una copia di backup, non il database attivo');
 const t=new DatabaseSync(file,{readOnly:true});
 try{if(t.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Backup danneggiato');const row=t.prepare('SELECT payload FROM app_state WHERE id=1').get();const st=JSON.parse(row?.payload||'null');if(!st||!st.entries||!st.turni_db)throw new Error('Backup senza dati validi');}finally{t.close();}
 const stage=paths.db+'.restore';fs.copyFileSync(file,stage);backup('prima_del_ripristino',false);db.close();
 try{for(const x of ['-wal','-shm'])if(fs.existsSync(paths.db+x))fs.unlinkSync(paths.db+x);fs.renameSync(stage,paths.db);}finally{openDb();}
 TOKEN=crypto.randomBytes(24).toString('hex');return true;
}
function openPath(key){if(!['root','data','logs','documents','localBackups','exports','zucchetti','solver','solverInput','solverOutput','colab'].includes(key))return false;const p=paths[key];if(!p)return false;ensureDir(p);if(process.platform==='win32')spawn('explorer.exe',[p],{detached:true,stdio:'ignore'}).unref();return true;}
// D-121: rilegge l'input di un calcolo registrato (solo cartella Calcoli/<settimana>/<id>/input.json, nomi validati).
function readSolverInput(week,id){
 week=String(week||'');id=String(id||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!/^solver-[a-z0-9-]+$/i.test(id)||id.length>120)throw new Error('Calcolo non valido.');
 const f=path.join(paths.documents,'Solver','Calcoli',week,id,'input.json');
 if(!fs.existsSync(f))return {missing:true};
 if(fs.statSync(f).size>64*1024*1024)throw new Error('File di input troppo grande.');
 return {path:f,text:fs.readFileSync(f,'utf8')};
}
// T-200 / D-200: cartella unica «Documenti\Gestione Orari PV\Colab» con il notebook e il file della settimana da caricare.
// Il file resta anche nell'archivio Calcoli/<settimana>/<id>/input.json (fonte del registro calcoli); qui c'è solo una copia.
const COLAB_NB='1_APRI_QUESTO_SU_COLAB.ipynb';
function colabStage(week,id){
 week=String(week||'');id=String(id||'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!/^solver-[a-z0-9-]+$/i.test(id)||id.length>120)throw new Error('Calcolo non valido.');
 const src=path.join(paths.documents,'Solver','Calcoli',week,id,'input.json');
 if(!fs.existsSync(src))throw new Error('File del calcolo non trovato: crealo di nuovo.');
 const dir=ensureDir(paths.colab),input=path.join(dir,`scheduler_input_${week}.json`);
 fs.copyFileSync(src,input);
 const nbSrc=path.join(paths.solver||'',COLAB_NB),notebook=path.join(dir,COLAB_NB);
 if(paths.solver&&fs.existsSync(nbSrc)&&(!fs.existsSync(notebook)||!fs.readFileSync(notebook).equals(fs.readFileSync(nbSrc))))fs.copyFileSync(nbSrc,notebook);
 return {folder:dir,input,notebook:fs.existsSync(notebook)?notebook:null,week,id};
}
// Mostra un file in Esplora risorse già selezionato (così si trascina subito su Colab). Solo file della cartella Colab o dei Download.
function colabReveal(file){
 const f=path.resolve(String(file||'')),ok=[paths.colab,downloadsDir()].some(d=>d&&path.dirname(f)===path.resolve(d));
 if(!ok||!fs.existsSync(f))throw new Error('File non trovato.');
 if(process.platform==='win32')spawn('explorer.exe',['/select,',f],{detached:true,stdio:'ignore'}).unref();
 return true;
}
let _downloads=null;
function downloadsDir(){
 if(_downloads!==null)return _downloads;
 let p='';
 if(process.platform==='win32'){try{p=execFileSync('powershell.exe',['-NoProfile','-Command',"(New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"],{encoding:'utf8',windowsHide:true,timeout:10000}).trim();}catch(e){log('Cartella Download',e.message);}}
 if(!p||!fs.existsSync(p))p=path.join(os.homedir(),'Downloads');
 _downloads=fs.existsSync(p)?p:'';return _downloads;
}
// Ultimi ZIP «risultato_….zip» scaricati da Colab (le prove pilota non sono importabili e non compaiono).
const RESULT_ZIP=/^risultato_[\w\-. ()]{1,150}\.zip$/i;
function colabResults(){
 const out=[];
 for(const dir of [downloadsDir(),paths.colab]){if(!dir||!fs.existsSync(dir))continue;
  for(const name of fs.readdirSync(dir)){if(!RESULT_ZIP.test(name))continue;const f=path.join(dir,name);let st;try{st=fs.statSync(f);}catch{continue;}
   // Nome scritto dal notebook: risultato_<settimana>_<ultimi 12 caratteri dell'identificativo del calcolo>.zip (Edge può aggiungere « (1)»).
   const m=name.match(/^risultato_(\d{4}-\d{2}-\d{2})_([A-Za-z0-9-]{4,12})(?: ?\(\d+\))?\.zip$/i);
   if(st.isFile()&&st.size>0&&st.size<=64*1024*1024)out.push({name,path:f,size:st.size,mtime:st.mtime.toISOString(),week:m?m[1]:null,id_tail:m?m[2]:null});}}
 return {downloads:downloadsDir()||null,files:out.sort((a,b)=>b.mtime.localeCompare(a.mtime)).slice(0,60)};
}
function colabResultRead(file){
 const f=path.resolve(String(file||''));
 if(!colabResults().files.some(x=>path.resolve(x.path)===f))throw new Error('File non trovato tra i risultati scaricati.');
 return {name:path.basename(f),base64:fs.readFileSync(f).toString('base64')};
}
function saveText(name,text,category){
 let dir=category==='zucchetti'?paths.zucchetti:paths.exports;
 if(['solverInput','solverOutput'].includes(category)){
  const run=JSON.parse(text), week=String(run.week_start||''), id=String(run.solver_input_id||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||!/^solver-[a-z0-9-]+$/i.test(id)||id.length>120)
   throw new Error('Settimana o identificativo del calcolo mancante.');
  dir=ensureDir(path.join(paths.documents,'Solver','Calcoli',week,id));
  const mode=String(run.scelta||run.solver_solution_mode||'').toUpperCase();
  const label=mode.startsWith('B')?'B':mode.startsWith('A')?'A':'risultato';
  name=category==='solverInput'?'input.json':'output_'+label+'.json';
  const target=path.join(dir,name);
  if(fs.existsSync(target)&&fs.readFileSync(target,'utf8')===text)return target;
 }
 let p=path.join(dir,path.basename(name)),i=1,q=path.parse(p);
 while(fs.existsSync(p))p=path.join(dir,`${q.name}_${i++}${q.ext}`);
 fs.writeFileSync(p,String(text),'utf8');return p;
}
// UX-21: elenco, lettura (per il ripristino selettivo) e ripristino completo di un punto; copia completa su file.
function pointFile(name){const n=String(name||'');if(!/^[\w.-]+\.db$/.test(n)||n!==path.basename(n))throw new Error('Punto di ripristino non valido');const f=path.join(paths.localBackups,n);if(!fs.existsSync(f))throw new Error('Punto di ripristino non trovato: '+n);return f;}
function readPoint(file){const t=new DatabaseSync(file,{readOnly:true});try{return t.prepare('SELECT payload,updated_at FROM app_state WHERE id=1').get()||null;}finally{t.close();}}
function listPoints(){const out=[];for(const x of fs.readdirSync(paths.localBackups,{withFileTypes:true})){if(!x.isFile()||!x.name.endsWith('.db'))continue;const f=path.join(paths.localBackups,x.name),st=fs.statSync(f);
 let meta=jsonParse((()=>{try{return fs.readFileSync(f.replace(/\.db$/,'.json'),'utf8');}catch{return 'null';}})());
 if(!meta){let row=null;try{row=readPoint(f);}catch{}meta={at:new Date(st.mtimeMs).toISOString(),reason:/^PROTETTO_|pre_/i.test(x.name)?'aggiornamento':'precedente',summary:pointSummary(row?.payload)};try{fs.writeFileSync(f.replace(/\.db$/,'.json'),JSON.stringify(meta));}catch{}}
 out.push({name:x.name,bytes:st.size,at:meta.at||new Date(st.mtimeMs).toISOString(),reason:meta.reason||'',summary:meta.summary||null,protected:/^PROTETTO_/.test(x.name)});}
 return out.sort((a,b)=>String(b.at).localeCompare(String(a.at)));}
function exportCopy(){db.exec('PRAGMA wal_checkpoint(TRUNCATE)');const code=String(setting('pv_code','PV')).replace(/[^\w-]/g,'_'),f=path.join(paths.exports,`GestioneOrariPV_${code}_copia_completa_${stamp()}.db`);db.exec(`VACUUM INTO '${quote(f)}'`);return f;}
function api(req,res,url){
 const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
 if(req.headers['x-gopv-token']!==TOKEN)return send(403,{error:'Token non valido'});
 lastHeartbeat=Date.now();req.setEncoding('utf8');let raw='';let tooBig=false;req.on('data',c=>{if(tooBig)return;raw+=c;if(raw.length>MAX_BODY){tooBig=true;raw='';}});req.on('end',async()=>{if(tooBig){log('Richiesta troppo grande',url.pathname);return send(413,{error:'Dati troppo grandi per un solo salvataggio (oltre '+Math.round(MAX_BODY/1048576)+' MB). Niente è stato scritto: fai un backup e contatta l’assistenza.'});}try{const body=raw?JSON.parse(raw):{};const p=url.pathname;
  if(p==='/api/uninstall'){if(process.platform!=='win32')throw new Error('Disinstallazione disponibile su Windows');const native=path.resolve(APP_DIR,'..','unins000.exe');if(!fs.existsSync(native))throw new Error('Disinstallazione non trovata: usa Impostazioni di Windows › App › Gestione Orari PV.');spawn(native,[],{cwd:os.tmpdir(),detached:true,stdio:'ignore'}).unref();return send(200,{ok:true});}if(p==='/api/heartbeat')return send(200,{ok:true});if(p==='/api/state/load')return send(200,loadState());if(p==='/api/state/save'){if(body.expectedRevision!==null&&typeof body.expectedRevision!=='string')return send(400,{error:'Ricarica il programma prima di salvare: revisione mancante.'});const result=saveState(body.payload,body.reason,body.expectedRevision);return send(result.conflict?409:result.approvalRejected?422:200,result);}if(p==='/api/status')return send(200,status());if(p==='/api/settings/get'){if(!SETTINGS_READ.has(body.key))return send(400,{error:'Impostazione non disponibile'});return send(200,{value:setting(body.key,body.fallback)});}if(p==='/api/settings/set'){const check=SETTINGS_WRITE[body.key];if(!check)return send(400,{error:'Impostazione non modificabile'});const v=check(body.value);if(v===undefined)return send(400,{error:'Valore non valido'});setSetting(body.key,v);return send(200,{ok:true});}if(p==='/api/shutdown'){send(200,{ok:true});setTimeout(()=>server.close(()=>{cleanup();process.exit(0);}),50);return;}if(p==='/api/path/open')return send(200,{ok:openPath(body.key)});if(p==='/api/backup/create')return send(200,backup(body.reason,body.includeDrive!==false));if(p==='/api/backup/configure-drive'){const f=await psDialog('folder');if(req.headers['x-gopv-token']!==TOKEN)return send(409,{error:'Database ripristinato in un’altra finestra. Ricarica il programma.'});if(f){const test=path.join(f,'.gopv_test');fs.writeFileSync(test,'ok');fs.unlinkSync(test);setSetting('drive_backup_path',f);setSetting('drive_backup_enabled',true);}return send(200,{path:f});}if(p==='/api/restore-points/list')return send(200,{points:listPoints()});if(p==='/api/restore-points/read'){const row=readPoint(pointFile(body.name));return send(200,{payload:row?.payload||null,updatedAt:row?.updated_at||null});}if(p==='/api/restore-points/restore'){restore(pointFile(body.name));return send(200,{ok:true});}if(p==='/api/backup/export-copy')return send(200,{path:exportCopy()});if(p==='/api/backup/disable-drive'){setSetting('drive_backup_enabled',false);return send(200,{ok:true});}if(p==='/api/backup/restore'){const f=await psDialog('backup');if(req.headers['x-gopv-token']!==TOKEN)return send(409,{error:'Database ripristinato in un’altra finestra. Ricarica il programma.'});if(!f||res.destroyed)return res.destroyed?undefined:send(200,{path:null});restore(f);return send(200,{path:f});}if(p==='/api/solver/output'){const f=await psDialog('solver');if(req.headers['x-gopv-token']!==TOKEN)return send(409,{error:'Database ripristinato in un’altra finestra. Ricarica il programma.'});return send(200,f?{path:f,text:fs.readFileSync(f,'utf8')}:null);}if(p==='/api/export/save')return send(200,{path:saveText(body.fileName,body.text,body.category)});if(p==='/api/solver/input/read')return send(200,readSolverInput(body.week,body.id));if(p==='/api/colab/stage')return send(200,colabStage(body.week,body.id));if(p==='/api/colab/reveal')return send(200,{ok:colabReveal(body.path)});if(p==='/api/colab/results')return send(200,colabResults());if(p==='/api/colab/result/read')return send(200,colabResultRead(body.path));return send(404,{error:'API non trovata'});
 }catch(e){log('API error',e.stack||e.message);send(500,{error:e.message});}});
}
function serve(req,res){
  const expected=`${HOST}:${server.address()?.port}`;if(req.headers.host!==expected||(req.headers.origin&&req.headers.origin!==`http://${expected}`)){res.writeHead(403);return res.end('Host/Origin non consentito');}
  const u=new URL(req.url,`http://${HOST}`);
  try{
    if(u.pathname==='/health'){
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      return res.end(JSON.stringify({ok:true,version:VERSION,pid:process.pid,startedAt:STARTED_AT}));
    }
    if(u.pathname==='/favicon.ico'||u.pathname==='/icon.ico'){
      res.writeHead(200,{'Content-Type':'image/x-icon','Cache-Control':'no-cache'});
      return res.end(fs.readFileSync(path.join(APP_DIR,'..','icon.ico')));
    }
    if(u.pathname.startsWith('/api/'))return api(req,res,u);
    if(u.pathname==='/'||u.pathname==='/index.html'){
      let html=fs.readFileSync(HTML_FILE,'utf8');
      html=html.replace('</head>',`<script>window.__GOPV_LOCAL_TOKEN__=${JSON.stringify(TOKEN)};</script><script src="/desktop-api.js"></script></head>`);
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      return res.end(html);
    }
    // Risorse statiche dell'interfaccia: solo file .js/.css della cartella app, senza sottocartelle.
    // I moduli lato server non vengono mai serviti al browser.
    const asset=/^\/([a-z0-9][a-z0-9_.-]*)\.(js|css)$/i.exec(u.pathname);
    if(asset&&!SERVER_ONLY.has(asset[1]+'.'+asset[2])&&fs.existsSync(path.join(APP_DIR,asset[1]+'.'+asset[2]))){res.writeHead(200,{'Content-Type':asset[2]==='css'?'text/css; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(path.join(APP_DIR,asset[1]+'.'+asset[2]),'utf8'));}
    if(u.pathname==='/Modello_Dipendenti.xlsx'){
      res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="Modello_Dipendenti.xlsx"','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
      return res.end(fs.readFileSync(path.join(APP_DIR,'Modello_Dipendenti.xlsx')));
    }
    if(u.pathname==='/desktop-api.js'){
      res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store'});
      return res.end(fs.readFileSync(path.join(APP_DIR,'desktop-api.js'),'utf8'));
    }
    res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found');
  }catch(e){
    log('HTTP error',e.stack||e.message);
    if(!res.headersSent)res.writeHead(500,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(`<!doctype html><meta charset="utf-8"><title>Errore avvio Gestione Orari PV</title><style>body{font-family:Arial;padding:30px;background:#f5f7fb;color:#24364b}.box{max-width:760px;margin:auto;background:white;border:1px solid #dbe3ee;border-radius:14px;padding:24px;box-shadow:0 8px 30px #0001}h1{color:#b42318}code{display:block;background:#f3f4f6;padding:12px;border-radius:8px;white-space:pre-wrap}</style><div class="box"><h1>Il programma non è riuscito a caricare la pagina</h1><p>Chiudi questa finestra ed esegui <b>2_AVVIO_CON_DIAGNOSI.cmd</b> dalla cartella del pacchetto.</p><code>${String(e.message||e).replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]))}</code></div>`);
  }
}
function edgePath(){const a=[process.env['PROGRAMFILES(X86)'],process.env.PROGRAMFILES,process.env.LOCALAPPDATA].filter(Boolean).map(x=>path.join(x,'Microsoft','Edge','Application','msedge.exe'));return a.find(fs.existsSync)||'msedge.exe';}
function openApp(port){
  const profile=ensureDir(path.join(paths.root,'edge-profile'));
  const url=`http://${HOST}:${port}/`;
  try{
    const child=spawn(edgePath(),[`--app=${url}`,`--user-data-dir=${profile}`,'--no-first-run','--lang=it-IT','--accept-lang=it-IT,it'],{detached:true,stdio:'ignore'});
    child.on('error',e=>{
      log('Edge open error',e.message);
      try{spawn('cmd.exe',['/d','/s','/c','start','',url],{detached:true,stdio:'ignore',windowsHide:true}).unref();}catch(e2){log('Browser fallback error',e2.message);}
    });
    child.unref();
  }catch(e){
    log('Edge open error',e.message);
    try{spawn('cmd.exe',['/d','/s','/c','start','',url],{detached:true,stdio:'ignore',windowsHide:true}).unref();}catch(e2){log('Browser fallback error',e2.message);}
  }
}
function localDay(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function daily(){const day=localDay(); // C2: giorno locale, non UTC
if(db.prepare('SELECT 1 FROM app_state WHERE id=1').get()&&setting('last_daily_backup_day','')!==day){try{backup('giornaliero',true);setSetting('last_daily_backup_day',day);}catch(e){log('Daily backup error',e.message);}}}
async function existingServer(info){
 if(!Number.isInteger(info?.port)||info.port<1||info.port>65535||!Number.isInteger(info.pid))return false;
 return new Promise(resolve=>{
  const req=http.get({hostname:HOST,port:info.port,path:'/health',timeout:900},res=>{
   let body='';res.on('data',c=>{body+=c;if(body.length>4096){req.destroy();resolve(false);}});
   res.on('error',()=>resolve(false));
   res.on('end',()=>{const h=jsonParse(body);resolve(res.statusCode===200&&!!h?.ok&&h.pid===info.pid&&h.version===info.version&&(!info.startedAt||h.startedAt===info.startedAt));});
  });
  req.on('error',()=>resolve(false));req.on('timeout',()=>{req.destroy();resolve(false);});
 });
}
function lockRecord(file){try{return {raw:fs.readFileSync(file,'utf8'),mtime:fs.statSync(file).mtimeMs};}catch(e){if(e.code!=='ENOENT')throw e;return null;}}
function pidLive(pid){try{if(!pid)return false;process.kill(pid,0);return true;}catch(e){return e.code==='EPERM';}}
async function start(){
 initPaths();
 const lockFile=path.join(paths.root,'server.lock');
 const portInfo=()=>jsonParse(lockRecord(paths.portFile)?.raw||'');
 async function reuse(){
  const existing=portInfo();
  if(!await existingServer(existing))return false;
  if(existing.version!==VERSION)throw new Error('È aperta un’altra versione di Gestione Orari PV. Chiudi la sua finestra e riavvia il programma (il setup la chiude automaticamente).');
  if(process.argv.includes('--open'))openApp(existing.port);
  return true;
 }
 for(let attempts=0;attempts<7;attempts++){
  if(await reuse())return process.exit(0);
  try{
   fs.writeFileSync(lockFile,JSON.stringify({pid:process.pid,startedAt:STARTED_AT,phase:'starting'}),{flag:'wx'});
   ownsLock=true;break;
  }catch(e){if(e.code!=='EEXIST')throw new Error('Impossibile creare '+lockFile+': '+e.message);}
  const snap=lockRecord(lockFile);if(!snap)continue;
  const owner=jsonParse(snap.raw)||{};
  if(owner.phase==='starting'&&Date.now()-snap.mtime<30000&&pidLive(owner.pid)||!owner.pid&&Date.now()-snap.mtime<1200){
   await new Promise(r=>setTimeout(r,220));continue;
  }
  // Una vecchia versione poteva scrivere il PID prima di pubblicare /health.
  if(attempts===0&&pidLive(owner.pid)&&Date.now()-snap.mtime<1800){await new Promise(r=>setTimeout(r,650));continue;}
  if(await reuse())return process.exit(0);
  const current=lockRecord(lockFile);
  if(current?.raw===snap.raw&&current.mtime===snap.mtime){
   try{fs.unlinkSync(lockFile);}catch(e){if(e.code!=='ENOENT')throw new Error('Impossibile rimuovere il blocco '+lockFile+': '+e.message);}
  }
 }
 if(!ownsLock)throw new Error('Gestione Orari è in avvio o il blocco è occupato: '+lockFile+'. Riprova tra qualche secondo.');
 openDb();
 const previous=loadState();
 // B2: a ogni cambio di versione (aggiornamento o ritorno a una versione precedente) una copia protetta,
 // esclusa dalla rotazione dei backup (prefisso PROTETTO_). Una sola copia per coppia versione-origine → versione-destinazione.
 const upgradeKey=previous&&previous.app_version!==VERSION?'backup_pre_'+previous.app_version+'_to_'+VERSION:null;
 if(upgradeKey&&!setting(upgradeKey)){
  const result=db.prepare('PRAGMA quick_check').get();
  if(Object.values(result||{})[0]!=='ok')throw Error('Database non integro: l’aggiornamento è stato sospeso. Usa un backup valido.');
  const safe=v=>String(v).replace(/[^\w.-]/g,'_');
  const file=path.join(paths.localBackups,'PROTETTO_da_'+safe(previous.app_version)+'_a_'+safe(VERSION)+'_'+stamp()+'.db');
  db.exec(`VACUUM INTO '${quote(file)}'`);setSetting(upgradeKey,file);setSetting('last_upgrade_backup',file);
  log('Backup protetto aggiornamento',file);
 }
 server.once('listening',()=>{const port=server.address().port; // C1: la porta preferita non viene più sostituita da una porta casuale
fs.writeFileSync(paths.portFile,JSON.stringify({port,token:TOKEN,pid:process.pid,version:VERSION,startedAt:STARTED_AT}));fs.writeFileSync(lockFile,JSON.stringify({pid:process.pid,startedAt:STARTED_AT,phase:'ready'}));daily();if(process.argv.includes('--open'))openApp(port);log('Server avviato',String(port));});server.listen(DEFAULT_PORT,HOST);
}
const server=http.createServer(serve);server.on('error',e=>{if(e.code==='EADDRINUSE'&&!server.listening){server.listen(0,HOST);return;}log('Server error',e.stack||e.message);cleanup();process.exit(1);});
// P0-1: su Windows l'icona avvia node in una finestra nera «node»: chiuderla spegneva il programma in background
// mentre la finestra del programma restava aperta («Failed to fetch»). Ora l'avvio dall'icona lancia il server
// in background senza finestra e la console si chiude da sola appena il server è pronto.
function launchInBackground(){
 const child=spawn(process.execPath,[...process.execArgv,__filename,...process.argv.slice(2),'--background'],{detached:true,stdio:'ignore',windowsHide:true,cwd:process.cwd(),env:process.env});
 child.unref();let done=false;const finish=(code,msg)=>{if(done)return;done=true;if(msg)console.error(msg);setTimeout(()=>process.exit(code),msg?30000:0);};
 child.on('exit',code=>finish(code?1:0,code?'Gestione Orari PV non si è avviato (codice '+code+'). Dettagli in %LOCALAPPDATA%\\GestioneOrariPV\\logs\\server.log':null));
 child.on('error',e=>finish(1,'Avvio in background non riuscito: '+e.message));
 setTimeout(()=>finish(0),20000).unref?.();
 const portFile=path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'GestioneOrariPV','server.json');
 const t=setInterval(()=>{try{const info=JSON.parse(fs.readFileSync(portFile,'utf8'));if(info.pid===child.pid){clearInterval(t);finish(0);}}catch{}},250);
}
if(process.platform==='win32'&&process.argv.includes('--open')&&!process.argv.includes('--background')&&process.env.GOPV_NO_BACKGROUND!=='1')launchInBackground();
else start().catch(e=>{console.error(e.message);log('Avvio non riuscito',e.message);process.exit(1);});
function cleanup(){if(ownsLock){try{const f=path.join(paths.root,'server.lock');if(jsonParse(fs.readFileSync(f,'utf8'))?.pid===process.pid)fs.unlinkSync(f);}catch{}}try{const info=JSON.parse(fs.readFileSync(paths.portFile,'utf8'));if(Number(info.pid)===process.pid)fs.unlinkSync(paths.portFile);}catch{}try{db?.exec('PRAGMA wal_checkpoint(TRUNCATE)');db?.close();}catch{}}
// P0-1 (Failed to fetch): prima il server si chiudeva dopo 5 minuti senza segnali dalla finestra, cosa che succede
// con il PC in standby o con la scheda sospesa da Edge, e da lì nessun salvataggio arrivava più al database.
// Ora: un salto dell'orologio (standby/ibernazione) azzera l'attesa e la chiusura per inattività scatta solo dopo IDLE_MS.
let lastTick=Date.now();
setInterval(()=>{const now=Date.now();if(now-lastTick>3*60*1000){log('Ripresa dopo sospensione',String(Math.round((now-lastTick)/1000))+' s');lastHeartbeat=now;}lastTick=now;daily();if(!activeDialogs&&now-lastHeartbeat>IDLE_MS){log('Chiusura per inattività');server.close(()=>{cleanup();process.exit(0);});}},60000);
process.on('SIGINT',()=>server.close(()=>{cleanup();process.exit(0);}));process.on('SIGTERM',()=>server.close(()=>{cleanup();process.exit(0);}));process.on('exit',cleanup);process.on('uncaughtException',e=>{log('Uncaught',e.stack||e.message);cleanup();process.exit(1);});process.on('unhandledRejection',e=>log('Promessa non gestita',e?.stack||String(e)));
