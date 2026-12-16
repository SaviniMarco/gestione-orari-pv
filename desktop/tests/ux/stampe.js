'use strict';
// Anteprime delle stampe sullo scenario Ravenna (strumento di revisione, non un test).
// Uso: node tests/ux/stampe.js <home_scenario> <cartella_uscita> [id:valore ...]   es. persona:* reparto:LUN
const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const [SRC,OUT]=process.argv.slice(2).map(x=>x&&path.resolve(x));if(!SRC||!OUT){console.error('uso: stampe.js <home> <out> [id:valore]');process.exit(2);}
const JOBS=process.argv.slice(4).length?process.argv.slice(4):['persona:*','reparto:LUN'];
const delay=t=>new Promise(r=>setTimeout(r,t));let srv;
(async()=>{fs.mkdirSync(OUT,{recursive:true});const home=fs.mkdtempSync(path.join(os.tmpdir(),'uxst-'));fs.cpSync(SRC,home,{recursive:true});
 for(const f of ['server.json','server.lock'])fs.rmSync(path.join(home,'GestioneOrariPV',f),{force:true});
 srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..','..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
 let inf;for(let i=0;i<300&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch(),ctx=await b.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>9000);
 for(const j of JOBS){const [id,v]=j.split(':');await p.evaluate(()=>apriMenuStampa());const row=p.locator(`#p98-dialog [data-p98="${id}"]`);
  if(v)await row.locator('select').selectOption(v);
  const [w]=await Promise.all([ctx.waitForEvent('page'),row.locator('[data-p98go]').click()]);await w.waitForLoadState();await w.setViewportSize({width:1123,height:794});
  const f=path.join(OUT,`stampa_${id}_${(v||'').replace(/\W/g,'_')}.png`);await w.screenshot({path:f,fullPage:true});
  await w.pdf?.({path:f.replace(/\.png$/,'.pdf'),format:'A4',landscape:true}).catch(()=>{});console.log(f);await w.close();}
 if(errs.length)console.error('errori:',errs);await b.close();srv.kill();})().catch(e=>{console.error(e);srv?.kill();process.exit(1);});
