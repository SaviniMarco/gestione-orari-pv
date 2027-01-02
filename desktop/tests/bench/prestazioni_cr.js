'use strict';
// Audit coerenza 14/12, punto 11: prestazioni prima/dopo sul programma reale (server + SQLite + Chromium).
// Dati SINTETICI: 40 persone, settimana piena, 2 attività (fissa + matrice), permessi a ore, storico di 3 anni
// (156 settimane archiviate, in bozza: il server non accetta settimane archiviate già definitive senza controllo). Uso: node tests/bench/prestazioni_cr.js [cartella desktop] [ripetizioni]
// Stampa JSON con i tempi (ms, mediana delle ripetizioni), CPU a riposo e crescita del database.
const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const DIR=path.resolve(process.argv[2]||path.join(__dirname,'..','..')),REP=Number(process.argv[3]||5);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'prest-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));
const dataDir=path.join(root,'GestioneOrariPV'),dbFile=path.join(dataDir,'data','gestione_orari.db');
let srv;const start=()=>spawn(process.execPath,['app/server.js'],{cwd:DIR,env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-04'},stdio:'ignore'});
const med=a=>{const s=[...a].sort((x,y)=>x-y);return Math.round(s[Math.floor(s.length/2)]*10)/10;};
const cpuOf=pid=>{try{const f=fs.readFileSync(`/proc/${pid}/stat`,'utf8').split(') ')[1].split(' ');return (+f[11]+ +f[12])*10;}catch{return 0;}};// ms (clock tick 100 Hz)
const STATE=()=>{const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],G=['CASSE','CALZATURE','ABBIGLIAMENTO','ATTREZZI'];
 const names=[...Array(40)].map((_,i)=>'PERSONA '+String(i+1).padStart(2,'0'));
 const shift=(i,g)=>{const off=(i+DAYS.indexOf(g))%7<2;if(off)return {};const m=i%3;return m===0?{e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'}:m===1?{e1:'13:00',u1:'21:00'}:{e1:'10:00',u1:'14:00',e2:'16:00',u2:'20:00'};};
 const week=()=>Object.fromEntries(DAYS.map(g=>[g,names.map((n,i)=>({dipendente:n,_grp:G[i%4],...shift(i,g)}))]));
 const arch={};const d=new Date('2023-12-04T12:00:00Z');for(let k=0;k<156;k++){const w=d.toISOString().slice(0,10);arch[w]={week_start:w,status:'bozza',entries:week()};d.setUTCDate(d.getUTCDate()+7);}
 const fer={2026:{}};names.slice(0,8).forEach((n,i)=>{fer[2026][n]={['2026-12-0'+(8+(i%3))]:{tipo:'permesso_ore',fascia_dal:'11:00',fascia_al:'12:00',stato:'approvato'}};});
 return {nome_pv:'PV Bench',codice_negozio:'BENCH',week_start:'2026-12-07',week_status:'bozza',week_status_by_week:{'2026-12-07':'bozza'},entries:week(),week_archive:arch,ferie_annuali:fer,
  gruppi_presidio:G.map(g=>({nome:g,righe:10,min_persone:1})),_dipOrdine:names,
  turni_db:Object.fromEntries(names.map((n,i)=>[n,{nome:n,matricola:'B'+i,fte:i<30?40:24,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:G[i%4],chiavi_apertura:i<6,chiavi_chiusura:i<6,turni:{A:{},B:{},C:{}}}])),
  attivita_v100:{rev:1,catalogo:[
   {id:'att-001',nome:'Scarico merce',stato:'attiva',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:1,persone_desiderate:1,persone_max:2,obbligatoria:true,presidio_vendita:false,ricorrenza:{tipo:'giorni',giorni:['MAR','GIO']},persone:{abilitate:names.slice(0,10)}},
   {id:'att-002',nome:'Riassortimento',stato:'attiva',modalita:'matrice',obbligatoria:true,presidio_vendita:true,ricorrenza:{tipo:'settimanale',giorni:[]},persone:{abilitate:[]},
    matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{LUN:[{da:'15:00',a:'17:00',min:1,des:1,max:2}],VEN:[{da:'09:00',a:'11:00',min:2,des:2,max:3}]}}}]}};};
(async()=>{
 srv=start();let info;for(let i=0;i<150&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 const b=await chromium.launch();let p=await b.newPage({viewport:{width:1366,height:900}});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'),null,{timeout:60000});};
 const R={};
 // apertura (database vuoto)
 let t=Date.now();await p.goto('http://127.0.0.1:'+info.port);await ready();R.apertura_vuoto=Date.now()-t;await p.waitForTimeout(4500);
 // caricamento 40 persone + storico 3 anni, salvataggio
 const st=STATE.toString();
 R.carica_40_storico_3anni=await p.evaluate(async st=>{const S=(0,eval)('('+st+')')();const t=performance.now();Object.assign(D,S);window._v61EnsureRules?.();await gopvSaveNow('manual');return performance.now()-t;},st);
 const size0=fs.statSync(dbFile).size;
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();await p.waitForTimeout(500);
 const ev=async(fn,arg)=>{const L=[];for(let i=0;i<REP;i++)L.push(await p.evaluate(fn,arg));return med(L);};
 R.griglia_ridisegno=await ev(()=>{const t=performance.now();GOPVUI.rerender();return performance.now()-t;});
 R.cambio_settimana=await ev(async()=>{const has=typeof window.v68ChangeWeek==='function'||typeof window.gopvSetWeek==='function';const t=performance.now();
  const w=document.getElementById('wkstart');if(w){w.value='2026-12-14';w.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,0));w.value='2026-12-07';w.dispatchEvent(new Event('change',{bubbles:true}));}
  else GOPVUI.rerender();return (performance.now()-t)/2;});
 R.modifica_turno=await ev(()=>{const t=performance.now();GOPVUI.commit(D=>{const r=D.entries.MAR[3];r.u1=r.u1==='13:00'?'13:15':'13:00';});return performance.now()-t;});
 R.inserimento_permesso=await ev(()=>{const t=performance.now();GOPVUI.commit(D=>{const y=D.ferie_annuali['2026'];const n='PERSONA 20';y[n]=y[n]||{};const k='2026-12-09';if(y[n][k])delete y[n][k];else y[n][k]={tipo:'permesso_ore',fascia_dal:'15:00',fascia_al:'16:00',stato:'approvato'};});return performance.now()-t;});
 R.modifica_matrice=await ev(()=>{const t=performance.now();GOPVUI.commit(D=>{const f=D.attivita_v100.catalogo[1].matrice.giorni.LUN[0];f.min=f.min===1?2:1;});return performance.now()-t;});
 R.simulazione_ferie=await ev(()=>{const t=performance.now();GOPVFerie.simulate(D,{nome:'PERSONA 03',dal:'2026-12-08',al:'2026-12-10'});return performance.now()-t;});
 R.presidio_7_giorni=await ev(()=>{const t=performance.now();const A=GOPVWeekAudit.forState(D);for(const g of ['LUN','MAR','MER','GIO','VEN','SAB','DOM'])A.coverage(g);return performance.now()-t;});
 R.controllo_completo=await ev(()=>{const t=performance.now();GOPVWeekAudit.forState(D).auditSchedule();return performance.now()-t;});
 R.bilancio_attivita=await ev(()=>{const t=performance.now();const A=GOPVWeekAudit.forState(D).auditSchedule();const Rs=GOPVRisorse;Rs.balance(D,{due:A.due,occ:Rs.occurrences(D,D.week_start,Rs.openFromCfg(D))});return performance.now()-t;});
 R.salvataggio=await ev(async()=>{const t=performance.now();await gopvSaveNow('manual');return performance.now()-t;});
 // CPU a riposo: 10 s senza azioni
 const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');const td=async()=>(await cdp.send('Performance.getMetrics')).metrics.find(m=>m.name==='TaskDuration').value*1000;
 const c0=cpuOf(srv.pid),p0=await td();await delay(10000);R.cpu_riposo_10s_pagina_ms=Math.round(await td()-p0);R.cpu_riposo_10s_server_ms=cpuOf(srv.pid)-c0;
 // crescita del database: 20 salvataggi senza modifiche e 20 con una modifica
 for(let i=0;i<20;i++)await p.evaluate(async()=>{await gopvSaveNow('manual');});const size1=fs.statSync(dbFile).size;
 for(let i=0;i<20;i++)await p.evaluate(async i=>{GOPVUI.commit(D=>{D.entries.LUN[5].u1=i%2?'13:15':'13:00';});await gopvSaveNow('manual');},i);const size2=fs.statSync(dbFile).size;
 R.db_kb={dopo_carico:Math.round(size0/1024),dopo_20_salvataggi_uguali:Math.round(size1/1024),dopo_20_salvataggi_con_modifica:Math.round(size2/1024)};
 // riapertura del database
 await p.close();srv.kill();await new Promise(r=>srv.once('exit',r));try{fs.unlinkSync(path.join(dataDir,'server.json'));}catch{}
 t=Date.now();srv=start();info=null;for(let i=0;i<300&&!info;i++){await delay(50);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 p=await b.newPage({viewport:{width:1366,height:900}});p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+info.port);await ready();R.riapertura_con_storico=Date.now()-t;
 R.persone_dopo_riapertura=await p.evaluate(()=>Object.keys(D.turni_db).length);R.settimane_storico=await p.evaluate(()=>Object.keys(D.week_archive||{}).length);
 R.errori_js=errors.length;R.cartella=DIR;R.ripetizioni=REP;
 console.log(JSON.stringify(R,null,1));await b.close();srv.kill();
})().catch(e=>{console.error(e);try{srv?.kill();}catch{}process.exit(1);});
