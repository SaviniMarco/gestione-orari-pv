'use strict';
// D-397 (Marco 21/12): regole del turno separate per tempo pieno e part time, tipologie di spezzato e regole di pausa.
// Programma reale (server + SQLite + Chromium), dati sintetici: Regole › Durata dei turni (part time con valore proprio),
// Regole › Turni spezzati (crea tipologie dalle regole di oggi, modifica, aggiungi, errore), regole di pausa, file per Colab,
// Verifica del turno 6,5 h con 2,5 h di pausa, salvataggio SQLite, nessun errore JS.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'t397-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const dataDir=path.join(root,'GestioneOrariPV');
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(f,what,ms=15000){const t=Date.now();while(Date.now()-t<ms){try{if(f())return;}catch{}await delay(150);}throw Error('timeout: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();const errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const R='#p-rules ',cfg=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.scheduler_cfg)));
 const topic=async k=>{await p.locator(R+`[data-u="topic"][data-k="${k}"]`).click();await delay(300);};
 const fill=async(sel,v)=>{const x=p.locator(R+sel);await x.fill(v);await x.press('Tab');await delay(250);};
 await p.click('#gopv-nav [data-nav="rules"]');await topic('durata');
 // 1) Part time con valore proprio sul massimo ore al giorno
 const row=p.locator(R+'[data-pt397-row="max_ore_giorno"]');a.match(await row.innerText(),/Part time.*come il tempo pieno/s);
 a.match(await p.locator(R+'.u-topic-ed').innerText(),/Tempo pieno/);
 await row.locator('[data-pt397]').uncheck();await delay(300);
 const inp='[data-num="scheduler_cfg.rules_v61.pt_v397.limiti.max_ore_giorno"]';await p.locator(R+inp).waitFor();
 await fill(inp,'5');
 await p.locator(R+'[data-pt397-row="max_ore_giorno"] [data-u="mode"][data-k$="|hard"]').click();await delay(300);
 let c=await cfg();a.equal(c.rules_v61.pt_v397.limiti.max_ore_giorno,5);a.equal(c.rules_v61.pt_v397.vincoli.max_ore_giorno,'hard');
 a.notEqual(c.rules_v61.limiti.max_ore_giorno,5,'il tempo pieno non cambia');
 console.log('PASS Durata dei turni: part time con massimo 5 ore obbligatorio, tempo pieno invariato');
 // 2) Tipologie di spezzato: create dalle regole di oggi, modificate, aggiunte
 await topic('spezzati');const ed=p.locator(R+'.u-topic-ed');
 const domande=()=>p.locator(R+'[data-ux409="domande"] .u-rule').count();a.equal(await domande(),4,'prima delle tipologie: quattro domande (D-409)');
 await p.locator(R+'[data-ux409="casi"] > summary').click();await delay(200);
 await p.locator(R+'[data-u="t397on"]').click();await p.locator(R+'.u-t409').waitFor();
 c=await cfg();a.equal(c.tipi_turno_v397.length,1);a.equal(c.tipi_turno_v397[0].dur_min,6.25,'parte dalle regole di oggi (spezzato oltre 6 ore)');
 a.equal(await domande(),1,'con le tipologie le tre righe sostituite non si vedono');
 await fill('[data-t397="0|nome"]','Spezzato corto');await fill('[data-t397="0|dur_min"]','6');await fill('[data-t397="0|dur_max"]','7');
 await fill('[data-t397="0|pausa_max"]','1,5');await fill('[data-t397="0|ampiezza_max"]','8');
 await p.locator(R+'[data-u="t397add"]').click();await p.locator(R+'[data-t397="1|nome"]').waitFor();
 await fill('[data-t397="1|nome"]','Spezzato lungo');await fill('[data-t397="1|dur_min"]','7');await fill('[data-t397="1|dur_max"]','8');
 await fill('[data-t397="1|pausa_min"]','1');await fill('[data-t397="1|pausa_max"]','3');await fill('[data-t397="1|ampiezza_max"]','10');
 await p.locator(R+'[data-t397="1|pt"]').uncheck();await delay(300);
 c=await cfg();const [t0,t1]=c.tipi_turno_v397;
 a.deepEqual([t0.nome,t0.dur_min,t0.dur_max,t0.pausa_max,t0.ampiezza_max],['Spezzato corto',6,7,1.5,8]);
 a.deepEqual([t1.nome,t1.dur_min,t1.pausa_min,t1.pausa_max,t1.ft,t1.pt],['Spezzato lungo',7,1,3,true,false]);
 await fill('[data-t397="1|dur_max"]','abc');a.match(await p.locator(R+'[data-err="t397"]').innerText(),/Scrivi un numero di ore/);
 a.equal((await cfg()).tipi_turno_v397[1].dur_max,8,'valore sbagliato non salvato');await fill('[data-t397="1|dur_max"]','8');
 await fill('[data-t397="1|dur_min"]','9');a.match(await ed.innerText(),/Durata: il minimo supera il massimo/);await fill('[data-t397="1|dur_min"]','7');
 console.log('PASS Turni spezzati: tipologie create dalle regole di oggi, «Spezzato corto» e «Spezzato lungo» (solo tempo pieno), errori spiegati');
 // 3) Regole di pausa
 await p.locator(R+'[data-u="p397on"]').click();await p.locator(R+'table.u-p397').waitFor();
 a.equal(await p.locator(R+'table.u-p397 tbody tr').count(),2);c=await cfg();a.deepEqual(c.regole_pausa_v397.map(r=>[r.oltre,r.pausa_min,r.pausa_max]),[[6,15,30],[8,30,60]]);
 console.log('PASS regole di pausa: oltre 6 ore 15–30 minuti, oltre 8 ore 30–60 minuti');
 // 4) File per Colab
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload);
 a.deepEqual(pay.config.tipi_turno_v397.map(t=>[t.nome,t.dur_min,t.pausa_max,t.pt]),[['Spezzato corto',360,90,true],['Spezzato lungo',420,180,false]]);
 a.deepEqual(pay.config.ftpt_v397,{pt:{max_turno_min:300,max_ore_giorno_mode:'hard'}});
 a.equal(pay.config.regole_pausa_v397.length,2);a.equal(pay.config.rules_v61.vincoli.no_spezzato_sotto_6h,'off');
 a.equal((await cfg()).rules_v61.vincoli.no_spezzato_sotto_6h||'hard','hard','la regola del negozio resta quella impostata');
 console.log('PASS file per Colab: tipologie in minuti, part time con i suoi valori, regole di pausa');
 // 5) Verifica: 6,5 ore con 2,5 ore di pausa (turno del motore) fuori tipologia; part time oltre 5 ore
 const iss=await p.evaluate(()=>{const ft=Object.keys(D.turni_db).find(n=>D.turni_db[n].fte>=40),pt=Object.keys(D.turni_db).find(n=>D.turni_db[n].fte<40);
  D.entries.LUN=D.entries.LUN.filter(r=>r.dipendente!==ft&&r.dipendente!==pt);
  D.entries.LUN.push({dipendente:ft,_grp:D.turni_db[ft].gruppo_presidio,e1:'09:00',u1:'12:00',e2:'14:30',u2:'18:00',generated_by_solver:true},
   {dipendente:pt,_grp:D.turni_db[pt].gruppo_presidio,e1:'09:00',u1:'15:00',generated_by_solver:true});
  const r=GOPVWeekAudit.forState(D).auditSchedule();return {ft,pt,list:r.errors.map(x=>[x.code,x.message])};});
 const sp=iss.list.find(x=>x[0]==='SPEZZATO_FUORI_TIPOLOGIA'&&x[1].includes(iss.ft));a.ok(sp,'spezzato 6,5 h / 2,5 h bloccante');a.match(sp[1],/durata 6:30 h, minimo 7 h per «Spezzato lungo»; pausa 2:30 h, massimo 1:30 h, .* per «Spezzato corto»/,"motivo per ogni tipologia, dalla più vicina");
 const lg=iss.list.find(x=>x[0]==='TURNO_TROPPO_LUNGO'&&x[1].includes(iss.pt));a.ok(lg,'part time 6 h oltre il suo massimo');a.match(lg[1],/massimo 5h \(regola del part time\)/);
 console.log('PASS Verifica: «'+sp[1]+'»; «'+lg[1]+'»');
 // 6) Salvataggio e ritorno a un solo spezzato
 await until(()=>{const s=stored().scheduler_cfg;return s.tipi_turno_v397?.length===2&&s.regole_pausa_v397?.length===2&&s.rules_v61.pt_v397.limiti.max_ore_giorno===5;},'salvataggio SQLite');
 await p.locator(R+'[data-u="t397off"]').click();await delay(300);a.equal((await cfg()).tipi_turno_v397,undefined);
 a.equal(await domande(),4);
 console.log('PASS salvate in SQLite; «Torna a un solo spezzato» ripristina le regole di oggi');
 a.deepEqual(errors,[],'nessun errore JS');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error('FAIL',e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
