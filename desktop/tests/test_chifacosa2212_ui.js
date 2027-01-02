'use strict';
// «Chi fa cosa» (Marco 22/12): elenco unico del giorno, una riga per persona con reparti e attività e i loro orari,
// a schermo (Pianificazione › Giorno) e in stampa. Programma reale, dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'chi-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 // BIANCHI: 9–13 CASSE e 14–18 reparto principale; tre attività su un'altra persona (due di fila, poi una che conta nel reparto)
 const x=await p.evaluate(()=>{const R=GOPVRisorse,add=(nome,rep)=>{const r=R.upsert(D,R.blank({nome,modalita:'fissa',ora_da:'09:00',ora_a:'10:00',presidio_reparto:rep,ricorrenza:{tipo:'giorni',giorni:['LUN']}}));if(!r.ok)throw Error(r.errors.join());return r.id;};
  const s=add('Scarico merce',false),r=add('Riassortimento',false),v=add('Visual',true);
  const row=D.entries.LUN.find(q=>q.dipendente==='BIANCHI LUCA');Object.assign(row,{e1:'08:00',u1:'15:00',e2:'',u2:'',attivita:[{id:s,da:'08:00',a:'09:00'},{id:r,da:'09:00',a:'10:00'},{id:v,da:'12:00',a:'14:00'}]});
  const names=GOPVWeek.model(D).people.map(q=>q.name);setMod();const g=GOPVStampe.chiFaCosa(D,'LUN');
  return {names,r:g.righe.find(q=>q.name==='BIANCHI LUCA'),g,grp:GOPVWeek.model(D).people.find(q=>q.name==='BIANCHI LUCA').group};});
 a.deepEqual(x.r.attivita.map(t=>[t.a,t.b,t.act,t.rep]),[[480,540,'Scarico merce',false],[540,600,'Riassortimento',false],[720,840,'Visual',true]],'attività contigue diverse: restano separate, ognuna col suo orario');
 a.deepEqual(x.r.reparti.map(t=>[t.a,t.b,t.group]),[[600,900,x.grp]],'fuori dal reparto durante scarico e riassortimento; in reparto anche durante l’attività che conta nel reparto');
 // reparto diverso nella giornata (es. cassa 9–13, poi reparto): due fasce
 const two=await p.evaluate(()=>{const W=GOPVWeekAudit.forState,orig=GOPVWeekAudit.forState;const o=D.entries.LUN.find(q=>q.dipendente&&q.dipendente!=='BIANCHI LUCA'&&q.e1).dipendente;
  GOPVWeekAudit.forState=S=>{const A=W(S);return {...A,deptCoverage:g=>{const c=A.deptCoverage(g);if(g==='LUN')c.people[o].segs=[{a:540,b:780,group:'CASSE',counted:true,moved:false},{a:780,b:960,group:'CALZATURE',counted:true,moved:true}];return c;}};};
  try{return GOPVStampe.chiFaCosa(D,'LUN').righe.find(q=>q.name===o).reparti.map(t=>[t.a,t.b,t.group,t.moved]);}finally{GOPVWeekAudit.forState=orig;}});
 a.deepEqual(two,[[540,780,'CASSE',false],[780,960,'CALZATURE',true]]);
 const av=await p.evaluate(()=>{const seg=(n)=>Array.from({length:n},(_,i)=>({a:540+i*15,b:555+i*15,group:i%2?'CASSE':'CALZATURE'}));const d=n=>GOPVStampe.chiFaCosaHtml({righe:[{name:'X',group:'CASSE',ore:4,turno:[[540,780]],reparti:seg(n),attivita:[],senzaOra:[]}],assenti:[]},'t');return [d(9),d(2)];});
 a.match(av[0],/1 persona cambia reparto più di 4 volte/);a.doesNotMatch(av[1],/più di 4 volte/);
 console.log('PASS una riga per persona: reparti con orario, attività con orario, attività che conta anche nel reparto');
 await p.evaluate(()=>gopvShowDay('LUN'));await p.getByRole('tab',{name:'Chi fa cosa'}).click();
 const tab=p.locator('.u-chi table[data-chi]');await tab.waitFor();const t=await tab.locator('tr',{hasText:'BIANCHI LUCA'}).innerText();
 a.match(t,/08:00–15:00[\s\S]*10:00–15:00[\s\S]*08:00–09:00 ◆ Scarico merce[\s\S]*09:00–10:00 ◆ Riassortimento[\s\S]*12:00–14:00 ◆ Visual \(conta anche nel reparto\)/);
 a.equal(await tab.locator('tbody tr').count(),x.g.righe.length);
 if(process.env.GOPV_SHOTS)await p.screenshot({path:path.join(process.env.GOPV_SHOTS,'chi-fa-cosa.png')});
 const [w]=await Promise.all([ctx.waitForEvent('page'),p.getByRole('button',{name:'Stampa elenco'}).click()]);await w.waitForLoadState();
 const pt=await w.locator('body').innerText();a.match(pt,/Chi fa cosa · Lunedì/);a.match(pt,/BIANCHI LUCA[\s\S]*◆ Riassortimento/);await w.close();
 const [w2]=await Promise.all([ctx.waitForEvent('page'),p.evaluate(()=>{stampaChiFaCosa98('*');})]);await w2.waitForLoadState();a.match(await w2.locator('body').innerText(),/Lunedì[\s\S]*Martedì/);await w2.close();
 // il foglio per dipendente non fonde più due attività di fila
 const [w3]=await Promise.all([ctx.waitForEvent('page'),p.evaluate(()=>{stampaPersona98('BIANCHI LUCA');})]);await w3.waitForLoadState();a.match(await w3.locator('body').innerText(),/08:00–09:00 ◆ Scarico merce\s+09:00–10:00 ◆ Riassortimento/);await w3.close();
 await p.getByRole('tab',{name:'Grafico'}).click();await p.locator('.u-tl.head').waitFor();a.equal(await p.locator('.u-chi').count(),0);
 a.deepEqual(errors,[]);console.log('PASS Pianificazione › Giorno › Chi fa cosa, stampa di un giorno e della settimana, ritorno al grafico, nessun errore');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
