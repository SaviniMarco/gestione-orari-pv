'use strict';
// RS-12 (revisione straordinaria 17/12): cronologia interna del database compressa. Prima 30 copie intere dello stato
// (138 MB dopo un anno con 10 persone, e ogni punto di ripristino copiava tutto). Dati SINTETICI, server isolato.
const fs=require('fs'),os=require('os'),path=require('path'),a=require('node:assert/strict'),zlib=require('zlib'),{spawn}=require('child_process'),{DatabaseSync}=require('node:sqlite');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rs12-')),env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root};fs.mkdirSync(path.join(root,'Documents'));
const dbFile=path.join(root,'GestioneOrariPV','data','gestione_orari.db'),delay=t=>new Promise(r=>setTimeout(r,t));let child,info,revision=null;
const unpack=s=>s.startsWith('gz1:')?zlib.gunzipSync(Buffer.from(s.slice(4),'base64')).toString('utf8'):s;
async function start(){try{fs.unlinkSync(path.join(root,'GestioneOrariPV','server.json'));}catch{}child=spawn(process.execPath,['--no-warnings',path.join(__dirname,'..','app','server.js')],{env,stdio:'ignore'});
 for(let i=0;i<200;i++){try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));if(info.pid===child.pid)return;}catch{}await delay(50);}throw Error('avvio');}
async function stop(){const p=child;await new Promise(r=>{p.once('exit',r);p.kill('SIGTERM');});}
async function save(payload,reason='manual'){const r=await fetch('http://127.0.0.1:'+info.port+'/api/state/save',{method:'POST',headers:{'Content-Type':'application/json','X-GOPV-Token':info.token},body:JSON.stringify({payload,reason,expectedRevision:revision})});const j=await r.json();a.equal(r.status,200,JSON.stringify(j).slice(0,200));revision=j.revision||revision;return j;}
// stato sintetico di ~1 MB, come un negozio con mesi di archivio
const big=n=>({week_start:'2026-11-16',entries:{LUN:[]},turni_db:{ANNA:{employee_id:'1',matricola:'1'}},week_archive:Object.fromEntries(Array.from({length:40},(_,w)=>['W'+w,{entries:Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,Array.from({length:30},(_,k)=>({dipendente:'PERSONA '+k,e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00',note:'r'+n+'-'+w+'-'+k}))]))}])),rev:n});
(async()=>{try{
 await start();
 for(let i=0;i<35;i++)await save(JSON.stringify(big(i)));
 let db=new DatabaseSync(dbFile,{readOnly:true});
 const rows=db.prepare('SELECT payload FROM snapshots ORDER BY id').all();db.close();
 a.equal(rows.length,30,'tetto di 30 copie invariato');a.ok(rows.every(r=>r.payload.startsWith('gz1:')),'tutte compresse');
 a.equal(JSON.parse(unpack(rows.at(-1).payload)).rev,34,'l’ultima copia si legge intera');
 const raw=JSON.stringify(big(0)).length,packed=rows.at(-1).payload.length;
 a.ok(packed*5<raw,`compressione almeno 5 volte (${raw} → ${packed} byte)`);
 console.log(`PASS 30 copie compresse e leggibili: ${Math.round(raw/1024)} kB → ${Math.round(packed/1024)} kB ciascuna`);
 await stop();
 // database di una versione precedente: copie non compresse → compresse all'avvio, spazio recuperato
 db=new DatabaseSync(dbFile);const legacy=JSON.stringify(big(99));const upd=db.prepare('UPDATE snapshots SET payload=? WHERE id=?');
 for(const r of db.prepare('SELECT id FROM snapshots').all())upd.run(legacy,r.id);db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();
 const before=fs.statSync(dbFile).size;
 await start();await delay(300);
 db=new DatabaseSync(dbFile,{readOnly:true});const after=db.prepare('SELECT payload FROM snapshots').all();db.close();
 a.ok(after.every(r=>r.payload.startsWith('gz1:')),'copie vecchie compresse');a.equal(JSON.parse(unpack(after[0].payload)).rev,99,'contenuto conservato');
 const size=fs.statSync(dbFile).size;a.ok(size*3<before,`database ridotto (${before} → ${size} byte)`);
 await save(JSON.stringify(big(100)));// il programma continua a salvare
 console.log(`PASS database di una versione precedente: ${Math.round(before/1048576)} MB → ${Math.round(size/1048576*10)/10} MB all'avvio, contenuto conservato`);
 await stop();fs.rmSync(root,{recursive:true,force:true});
}catch(e){console.error(e);try{child?.kill();}catch{}process.exit(1);}})();
