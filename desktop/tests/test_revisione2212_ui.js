'use strict';
// Revisione completa 22/12 (Marco 21/12 23:15): chi non riceve un orario (escluso dalla pianificazione) non ha ore «dovute»;
// chi è solo escluso dal presidio (es. il direttore) le ha; Prepara e Pianificazione dicono lo stesso totale; le voci lunghe del
// menu vanno a capo invece di essere tagliate; i motivi dei punti di ripristino sono leggibili. Programma reale, dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t2212-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const [who,pres]=await p.evaluate(()=>{const k=Object.keys(D.turni_db);GOPVUI.commit(()=>{D.turni_db[k[0]].escluso_pianificazione=true;D.turni_db[k[1]].escluso_presidio=true;});return [k[0],k[1]];});await delay(400);
 const r=await p.evaluate(([n,q])=>{const M=GOPVWeek.model(D),x=M.people.find(z=>z.name===n),y=M.people.find(z=>z.name===q);
  const h=GOPVSettimana101.prepHtml(D).replace(/<[^>]+>/g,''),m=h.match(/Ore da pianificare: ([\d.,]+) h/);
  const all=M.people.filter(z=>!z.excl).reduce((t,z)=>t+z.due,0);return {excl:x.excl,due:x.due,planned:x.planned,yexcl:y.excl,ydue:y.due,ycontract:y.contract,all,prep:m&&m[1]};},[who,pres]);
 a.equal(r.excl,true);a.equal(r.due,r.planned,'escluso dalla pianificazione: nessuna ora dovuta');
 a.equal(r.yexcl,false,'escluso dal presidio: riceve comunque l’orario');a.equal(r.ydue,r.ycontract,'escluso dal presidio: ore dovute = contratto');
 const num=t=>Number(String(t).replace(/\./g,'').replace(',','.'));a.ok(Math.abs(num(r.prep)-r.all)<0.06,'Prepara «Ore da pianificare» = totale della Pianificazione: '+r.prep+' / '+r.all);
 console.log('PASS escluso dalla pianificazione senza ore dovute; escluso dal presidio con le sue ore; Prepara = Pianificazione ('+r.prep+' h)');
 await p.click('#gopv-nav [data-nav="planning"]');await delay(800);
 const row=p.locator('tr',{hasText:who}).first();await row.waitFor();a.equal((await row.locator('td').last().innerText()).trim(),'—');
 console.log('PASS Pianificazione: Δ «—» per chi non è pianificato');
 await p.click('#gopv-nav [data-nav="lavori"]');await delay(800);
 const note=p.locator('[data-r2212="fuori-presidio"]');await note.waitFor();a.match(await note.innerText(),new RegExp(pres));
 console.log('PASS Lavori › bilancio: chi ha un orario ma non conta nel presidio è indicato');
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
