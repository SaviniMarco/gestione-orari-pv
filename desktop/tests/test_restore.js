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
}finally{vm.runInContext('db.close()',ctx);fs.rmSync(root,{recursive:true,force:true});}
