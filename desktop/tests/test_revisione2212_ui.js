'use strict';
// Revisione completa 22/12 (Marco 21/12 23:15): chi è fuori dal calcolo (escluso dal presidio, es. il direttore) non ha
// ore «dovute»: Prepara, Pianificazione e scheda dipendente dicono lo stesso totale del bilancio ore; le voci lunghe del
// menu vanno a capo invece di essere tagliate; i motivi dei punti di ripristino sono leggibili. Programma reale, dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t2212-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const who=await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0];GOPVUI.commit(()=>{D.turni_db[n].escluso_presidio=true;});return n;});await delay(400);
 const r=await p.evaluate(n=>{const M=GOPVWeek.model(D),x=M.people.find(q=>q.name===n);
  const h=GOPVSettimana101.prepHtml(D).replace(/<[^>]+>/g,''),m=h.match(/Ore da pianificare: ([\d.,]+) h/);
  const all=M.people.filter(q=>!q.excl).reduce((t,q)=>t+q.due,0);return {excl:x.excl,due:x.due,planned:x.planned,tot:M.due,all,prep:m&&m[1]};},who);
 a.equal(r.excl,true);a.equal(r.due,r.planned,'escluso: dovute = pianificate (nessun debito)');
 a.equal(r.tot,r.all+r.planned,'totale dovute = solo chi è nel calcolo');
 a.equal(Number(String(r.prep).replace(/\./g,'').replace(',','.')),Math.round(r.all*10)/10===Math.round(r.all)?Math.round(r.all):Math.round(r.all*10)/10,'Prepara «Ore da pianificare» = stesso totale');
 console.log('PASS escluso dal presidio: nessuna ora dovuta, Prepara e Pianificazione con lo stesso totale ('+r.prep+' h)');
 await p.click('#gopv-nav [data-nav="planning"]');await delay(800);
 const row=p.locator('tr',{hasText:who}).first();await row.waitFor();a.equal((await row.locator('td').last().innerText()).trim(),'—');
 console.log('PASS Pianificazione: Δ «—» per chi è fuori dal calcolo');
 const lb=p.locator('#gopv-nav [data-nav="reparti"] .lbl');
 const m=await lb.evaluate(e=>({sw:e.scrollWidth,cw:e.clientWidth,sh:e.scrollHeight,ch:e.clientHeight,t:e.textContent}));
 a.ok(m.sw<=m.cw+1&&m.sh<=m.ch+1,'etichetta menu intera: '+JSON.stringify(m));
 console.log('PASS menu: «'+m.t+'» intera (su due righe)');
 const src=fs.readFileSync(path.join(__dirname,'..','app','salvataggi97.js'),'utf8');
 for(const k of ['prima_excel_unico','prima_excel_anno','prima_import_solver','prima_modifica_reparti'])a.match(src,new RegExp(k+":'Prima"),k);
 console.log('PASS motivi dei punti di ripristino con testo leggibile');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JS');
 await b.close();srv.kill();
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
