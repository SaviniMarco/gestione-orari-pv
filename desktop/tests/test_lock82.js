'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gopv-lock82-')),dir=path.join(tmp,'GestioneOrariPV');
const lock=path.join(dir,'server.lock'),service=path.join(dir,'server.json'),foreign=process.pid;
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(lock,JSON.stringify({pid:foreign}));
const child=spawn(process.execPath,[path.resolve(process.env.GOPV_SERVER_UNDER_TEST||'app/server.js')],{env:{...process.env,LOCALAPPDATA:tmp,USERPROFILE:tmp,OneDrive:tmp,OneDriveCommercial:tmp},stdio:['ignore','ignore','pipe']});
(async()=>{
 let stderr='',info;
 child.stderr.on('data',d=>stderr+=d);
 try{
  for(let i=0;i<110;i++){
   if(fs.existsSync(service)){info=JSON.parse(fs.readFileSync(service));break;}
   if(child.exitCode!==null)break;
   await new Promise(r=>setTimeout(r,50));
  }
  assert(info,'Avvio bloccato da PID estraneo: '+stderr);
  assert.equal(info.pid,child.pid);assert.notEqual(info.pid,foreign);
  const actual=await (await fetch('http://127.0.0.1:'+info.port+'/health')).json();
  assert.equal(actual.startedAt,info.startedAt);
  assert.equal(JSON.parse(fs.readFileSync(lock)).pid,child.pid);
  console.log('PASS lock: PID estraneo vivo ignorato e /health conferma il nuovo server');
 }finally{
  if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}
  fs.rmSync(tmp,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
