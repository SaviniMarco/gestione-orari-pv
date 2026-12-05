'use strict';
// Run with absolute paths: node tests/compare_capacity86.js <v85> <v86>
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
const wait=n=>new Promise(r=>setTimeout(r,n));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,headless:true});
 const comparison=[];
 try{for(const dir of process.argv.slice(2)){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'gopv86-compare-'));fs.mkdirSync(path.join(root,'Documents'));
  const child=spawn(process.execPath,[path.join(dir,'app/server.js')],{env:{...process.env,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});let page;
  try{
   let i;for(let n=0;n<150;n++){try{i=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')));break;}catch{}await wait(40);}assert(i);
   page=await browser.newPage();await page.goto('http://127.0.0.1:'+i.port);await page.waitForFunction(()=>window.__V64_HOOKS__);await page.waitForTimeout(4300);
   const out=await page.evaluate(()=>{
    D.week_start='2026-12-07';D.entries=Object.fromEntries(GG.map(g=>[g,[]]));
    D.turni_db=Object.fromEntries(Array.from({length:11},(_,i)=>['TEST '+i,{fte:i===10?0:40,fless:true}]));
    Object.assign(D.produttivita,{fte_cons:0,_fteConsMode85:'manual',fte_bdg:12});
    const result={cap:_maxTestePresidioDisponibili(0,9),hours:calcOreDispoConsuntivo()};
    D.turni_db=Object.fromEntries(Array.from({length:45},(_,i)=>['TEST '+i,{fte:i%3===0?20:40,fless:true}]));
    D.produttivita.fte_cons=18;D.produttivita.fte_bdg=21;v68ShowDemand('prod');
    const timings=Array.from({length:9},()=>{const t=performance.now();renderProd();return performance.now()-t;}).sort((a,b)=>a-b);
    result.renderMedianMs=Math.round(timings[4]);return result;
   });
   comparison.push(out);console.log(path.basename(dir), JSON.stringify(out));
  }finally{await page?.close();if(child.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}fs.rmSync(root,{recursive:true,force:true});}
 }
 assert.equal(comparison.length,2);assert.equal(comparison[0].cap,11);assert.equal(comparison[0].hours,400);assert.equal(comparison[1].cap,10);assert.equal(comparison[1].hours,0);
 console.log('PASS confronto: v85 riproduce 11/10 e zero manuale sostituito; v86 restituisce 10/10 e zero.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
