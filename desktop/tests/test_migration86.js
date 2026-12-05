'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite'),{spawn}=require('node:child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv86-migration-')),state={week_start:'2026-01-05',entries:{LUN:[]},turni_db:{'Persona prova':{fte:27.5}},produttivita:{fte_bdg:9.75},week_archive:{'2025-12-29':{status:'bozza',entries:{LUN:[]}}}};
const data=path.join(root,'GestioneOrariPV','data');fs.mkdirSync(data,{recursive:true});fs.mkdirSync(path.join(root,'Documents'));
const db=new DatabaseSync(path.join(data,'gestione_orari.db'));db.exec('CREATE TABLE app_state(id INTEGER PRIMARY KEY,payload TEXT NOT NULL,app_version TEXT NOT NULL,schema_version INTEGER NOT NULL,updated_at TEXT NOT NULL);');
db.prepare('INSERT INTO app_state VALUES (1,?,?,9,?)').run(JSON.stringify(state),'85.0.0','2026-11-28T12:00:00Z');db.close();
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{
 let inf;for(let i=0;i<150;i++){try{inf=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));break;}catch{}await new Promise(r=>setTimeout(r,40));}
 assert.ok(inf);
 const api=async p=>(await fetch('http://127.0.0.1:'+inf.port+'/api/'+p,{method:'POST',headers:{'Content-Type':'application/json','X-GOPV-Token':inf.token},body:'{}'})).json();
 const stats=await api('status');assert.ok(fs.existsSync(stats.migrationBackup));assert.ok(stats.backupBytes>0);
 const old=new DatabaseSync(stats.migrationBackup,{readOnly:true});
 try{assert.deepEqual(JSON.parse(old.prepare('SELECT payload FROM app_state').get().payload),state);assert.equal(Object.values(old.prepare('PRAGMA quick_check').get())[0],'ok');}finally{old.close();}
 assert.deepEqual(JSON.parse((await api('state/load')).payload),state);
 console.log('PASS upgrade SQLite v85 sintetico: database intatto, decimali/storico conservati, copia pre-v86 protetta e integra');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(srv.exitCode===null){srv.kill('SIGTERM');await new Promise(r=>srv.once('exit',r));}fs.rmSync(root,{recursive:true,force:true});});
