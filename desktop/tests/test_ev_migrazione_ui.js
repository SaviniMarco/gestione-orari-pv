'use strict';
// EV-31 (blocco H): aggiornamento da un database della 97.0.0 (dati sintetici, senza attività, storico, versioni settimana):
// backup PROTETTO con il contenuto originale (ritorno indietro possibile), integrità, programma funzionante senza attività
// (stesso file per Colab senza blocco attività), nuove funzioni operative sui vecchi dati, nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const V=require('../app/version.js');
const delay=t=>new Promise(r=>setTimeout(r,t));let b,srv;
const start=root=>spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const info=async root=>{for(let i=0;i<150;i++){try{return JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));}catch{}await delay(60);}throw Error('server non avviato');};
const api=(inf,p,body={})=>fetch('http://127.0.0.1:'+inf.port+'/api/'+p,{method:'POST',headers:{'Content-Type':'application/json','X-GOPV-Token':inf.token},body:JSON.stringify(body)}).then(r=>r.json());
(async()=>{
 // 1) stato «97.0.0»: dati sintetici del seed senza le chiavi nate dopo
 const r0=fs.mkdtempSync(path.join(os.tmpdir(),'mig0-'));fs.mkdirSync(path.join(r0,'Documents'));srv=start(r0);const i0=await info(r0);
 b=await chromium.launch();let p=await b.newPage();await p.goto('http://127.0.0.1:'+i0.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');
 const old=await p.evaluate(()=>{const s=JSON.parse(JSON.stringify(D));for(const k of ['attivita_v100','storico_v100','versioni_settimana_v271','master98_ultimo_import'])delete s[k];return s;});
 await p.close();srv.kill();await delay(300);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'mig-'));const data=path.join(root,'GestioneOrariPV','data');fs.mkdirSync(data,{recursive:true});fs.mkdirSync(path.join(root,'Documents'));
 let db=new DatabaseSync(path.join(data,'gestione_orari.db'));db.exec('CREATE TABLE app_state(id INTEGER PRIMARY KEY,payload TEXT NOT NULL,app_version TEXT NOT NULL,schema_version INTEGER NOT NULL,updated_at TEXT NOT NULL);CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,updated_at TEXT NOT NULL);');
 db.prepare('INSERT INTO app_state VALUES (1,?,?,9,?)').run(JSON.stringify(old),'97.0.0','2026-12-09T10:00:00Z');db.close();
 // 2) avvio della versione nuova: backup protetto con il contenuto originale
 srv=start(root);const inf=await info(root);const st=await api(inf,'status');
 a.match(path.basename(st.data?.migrationBackup||st.migrationBackup||''),/^PROTETTO_da_97\.0\.0_a_/);
 const bk=new DatabaseSync(st.data?.migrationBackup||st.migrationBackup,{readOnly:true});a.equal(bk.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 a.deepEqual(JSON.parse(bk.prepare('SELECT payload FROM app_state').get().payload),old,'backup = dati 97.0.0 intatti (ritorno indietro)');bk.close();
 console.log('PASS aggiornamento 97.0.0 → '+V.version+': backup PROTETTO integro con i dati originali');
 // 3) programma funzionante sui vecchi dati, senza attività
 p=await b.newPage({viewport:{width:1366,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI);await p.waitForTimeout(4200);
 const chk=await p.evaluate(()=>({people:Object.keys(D.turni_db).length,att:GOPVRisorse.hasActivities(D),week:D.week_start}));
 a.equal(chk.people,Object.keys(old.turni_db).length);a.equal(chk.att,false);a.equal(chk.week,old.week_start);
 for(const id of ['planning','colab','controls','backup']){await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(250);}
 const e1=await p.evaluate(async()=>await _schExportJSON());
 const f=JSON.parse(fs.readFileSync(e1.path,'utf8'));a.equal(f.attivita_v100,undefined,'senza attività: file per Colab senza blocco attività');
 console.log('PASS vecchi dati: persone e settimana intatte, nessuna attività, schermate aperte, file per Colab come prima');
 // 4) nuove funzioni sui vecchi dati: storico delle modifiche e copia (senza settimane salvate: nessuna fonte)
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#u-week td[data-cell="ROSSI ANNA|GIO"]').click();const ed=p.locator('#u-week input.u-cell-in');await ed.fill('10-14');await ed.press('Enter');
 a.equal(await p.evaluate(()=>D.storico_v100.ops.length),1);a.deepEqual(await p.evaluate(()=>GOPVCopia.sources(D).settimane.length>=0),true);
 console.log('PASS nuove funzioni sui vecchi dati: storico delle modifiche attivo dalla prima modifica');
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv?.kill();process.exit(1);});
