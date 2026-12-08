const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'orari-restore-'));fs.mkdirSync(path.join(root,'Documents'));
const ctx={require:name=>require(name.startsWith('./')?'../app/'+name.slice(2):name),console,__dirname:path.resolve('Gestione_Orari_PV_v75/app'),process:{env:{LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root},platform:'linux',pid:process.pid},Date,Buffer};vm.createContext(ctx);
let src=fs.readFileSync('app/server.js','utf8');src=src.slice(0,src.indexOf('async function existingServer'));
vm.runInContext(src+'\ninitPaths();openDb();',ctx);
try{
 vm.runInContext("saveState(JSON.stringify({entries:{LUN:[]},turni_db:{TEST:{employee_id:'1'}},week_start:'2026-09-28'}),'manual');var saved=backup('test',false);",ctx);
 vm.runInContext("saveState(JSON.stringify({entries:{LUN:[]},turni_db:{TEST:{employee_id:'1'}},week_start:'2026-10-05'}),'manual');restore(saved.localTarget);",ctx);
 assert.equal(vm.runInContext('JSON.parse(loadState().payload).week_start',ctx),'2026-09-28');console.log('PASS Ripristino del backup completo');
 assert.throws(()=>vm.runInContext('restore(paths.db)',ctx));console.log('PASS Ripristino dal database attivo respinto');
 const bad=path.join(root,'bad.db');fs.writeFileSync(bad,'corrotto');ctx.bad=bad;assert.throws(()=>vm.runInContext('restore(bad)',ctx));assert.equal(vm.runInContext('JSON.parse(loadState().payload).week_start',ctx),'2026-09-28');console.log('PASS Backup corrotto respinto senza modificare i dati');
 // Fase 7: backup di un database 89 (copia orari della Produttività) ripristinato intatto; la migrazione all'apertura conserva la copia.
 const v89={week_start:'2026-12-07',entries:{LUN:[]},turni_db:{},scheduler_cfg:{apertura_gg:{DOM:'10:00'},chiusura_gg:{DOM:'20:00'}},produttivita:{orari_apertura_gg:{DOM:{dal:'10:00',al:'18:00'}}}};
 ctx.v89=JSON.stringify(v89);vm.runInContext("saveState(v89,'manual');var b89=backup('fase7',false);saveState(JSON.stringify({week_start:'2027-01-04',entries:{},turni_db:{}}),'manual');restore(b89.localTarget);",ctx);
 const back=JSON.parse(vm.runInContext('loadState().payload',ctx));assert.deepEqual(back,v89);
 const O=require('../app/opening90.js'),diffs=O.migrate(back);
 assert.deepEqual(diffs.map(d=>d.g),['DOM']);assert.deepEqual(back.produttivita.orari_apertura_gg,{});assert.equal(back.produttivita._orari_apertura_gg_v89.values.DOM.al,'18:00');assert.deepEqual(O.base(back,'DOM'),{a:'10:00',b:'20:00'});
 assert.deepEqual(O.migrate(back),[],'migrazione idempotente');
 console.log('PASS Backup di un database 89 ripristinato intatto e migrato senza perdite (Fase 7)');
}finally{vm.runInContext('db.close()',ctx);fs.rmSync(root,{recursive:true,force:true});}
