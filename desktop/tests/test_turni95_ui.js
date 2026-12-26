'use strict';
// Collaudo 91.0.0 punti 3 e 4 nel programma reale (server + SQLite + Chromium), solo dati sintetici.
// Settimana 14–20/12/2026 con turni A/B/C scritti male: fascia ripetuta, turno solo in seconda fascia, spazio invisibile,
// fasce sovrapposte. 1) il blocco dell'esportazione indica la causa reale (non «formato non valido»); 2) «Prepara la
// settimana» raggruppa gli errori con spiegazione, dati interessati, dove e cosa correggere, nessun «Vedi il messaggio»;
// 3) «Normalizza automaticamente» sistema i casi certi, salva in SQLite con registro; 4) «Correggi» apre la scheda sul
// campo; dopo il salvataggio il controllo si ripete da solo e il file per Colab si crea; 5) il salvataggio della scheda
// non accetta più fasce sovrapposte.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/prepara94_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'turni95-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const env={...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root};
const srv=spawn(process.execPath,['app/server.js'],{env,stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred,what){for(let i=0;i<150;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Non salvato in SQLite: '+what);}
const W='2026-12-14';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await (await b.newContext({viewport:{width:1366,height:900}})).newPage(),errors=[],dialogs=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(p,'si',dialogs);p.setDefaultTimeout(20000);
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV94Prepare&&window.GOPV95Turni);await p.waitForTimeout(4500);
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(W=>{D.week_start=W;D.week_status_by_week[W]='bozza';document.getElementById('wkstart').value=W;updateWkLbl();
  const NB=String.fromCharCode(160),set=(n,A)=>{D.turni_db[n].fless=false;D.turni_db[n].turni={A,B:{},C:{}};};
  set('CASSA UNO',{LUN:{e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'},MAR:{e1:'14:00',u1:'20:00',e2:'15:00',u2:'20:00'}});
  set('CASSA DUE',{LUN:{e1:'',u1:'',e2:'14:00',u2:'20:00'},MAR:{e1:'09:00',u1:NB+'13:00',e2:'16:00',u2:'20:00'}});
  set('VENDITA UNO',{LUN:{e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'}});Object.keys(D.turni_db).forEach((n,k)=>D.turni_db[n].matricola='SINT'+(k+1));setMod();
  window.__alerts=[];const al=window.alert;window.alert=m=>{window.__alerts.push(String(m));};},W);
 await saved(d=>d.week_start===W&&d.turni_db['VENDITA UNO'].turni.A.LUN?.u1==='17:00','scenario');

 // 1. blocco dell'esportazione: causa reale
 const dry=await p.evaluate(()=>GOPV92Coverage.dryRunPayload());
 a.equal(dry.payload,null);const blk=dry.blocchi.join('\n');
 a.doesNotMatch(blk,/formato non valido/);a.match(blk,/VENDITA UNO — turno A LUN: le fasce 09:00–17:00 e 16:00–20:00 si sovrappongono/);
 a.match(blk,/CASSA UNO — turno A LUN: seconda fascia 16:00–20:00 uguale alla prima/);a.match(blk,/caratteri invisibili/);
 console.log('PASS esportazione bloccata con la causa reale: fasce sovrapposte, fascia ripetuta, carattere invisibile (nessun «formato non valido»)');

 // 2. Prepara la settimana: errori raggruppati e spiegati
 await p.evaluate(()=>GOPV94Prepare.show());const pan=p.locator('#p-prepara94.on');await pan.waitFor();
 a.equal(await pan.locator('.p94-state').getAttribute('data-stato'),'Dati da completare');
 const txt=await pan.innerText();a.doesNotMatch(txt,/Vedi il messaggio/);a.doesNotMatch(txt,/Export solver bloccato/);
 const auto=pan.locator('[data-check="turni_auto"]');a.match(await auto.locator('.txt').innerText(),/Sono stati rilevati 5 valori orari da sistemare nei turni A\/B\/C \(2 dipendenti\)/);
 for(const k of ['Problema','Perché si verifica','Dove intervenire','Cosa modificare','Come verificare'])a.match(await auto.innerText(),new RegExp(k+':'));
 const ov=pan.locator('[data-check="turni_FASCE_SOVRAPPOSTE"]');a.match(await ov.locator('.txt').innerText(),/1 caso: turni A\/B\/C con le due fasce sovrapposte \(1 dipendente\)/);
 await auto.locator('[data-showlist]').click();a.equal(await auto.locator('details.p94-list').evaluate(d=>d.open),true);
 a.match(await auto.locator('details.p94-list').innerText(),/CASSA DUE · turno A lunedì: turno 14:00–20:00 scritto solo nella seconda fascia → spostato nella prima fascia/);
 a.equal(await pan.locator('[data-go]').isDisabled(),true);
 console.log('PASS Prepara la settimana: 2 gruppi («5 valori orari… correggibili da solo», «1 caso: fasce sovrapposte») con problema, perché, dati, dove, cosa, verifica');

 // 3. normalizza automaticamente
 await auto.locator('[data-normalize]').click();
 await p.waitForFunction(()=>!document.querySelector('#p-prepara94 [data-check="turni_auto"]'));
 a.match(await pan.locator('[data-notice]').innerText(),/Sistemati 4 turni A\/B\/C di 2 dipendenti/);
 await saved(d=>(d.normalizzazioni_turni_v95||[]).length===4&&d.turni_db['CASSA UNO'].turni.A.LUN.e2===''&&d.turni_db['CASSA DUE'].turni.A.LUN.e1==='14:00'&&d.turni_db['CASSA DUE'].turni.A.MAR.u1==='13:00','normalizzazione');
 const st=stored();a.deepEqual(st.turni_db['VENDITA UNO'].turni.A.LUN,{e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'},'sovrapposizione non toccata');
 a.deepEqual(st.normalizzazioni_turni_v95.find(x=>x.nome==='CASSA UNO'&&x.giorno==='LUN').prima,{e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'});
 console.log('PASS «Normalizza automaticamente»: 4 turni sistemati, salvati in SQLite con valori precedenti; la sovrapposizione resta alla persona');

 // 4. Correggi -> scheda sul campo -> salvataggio -> ricontrollo automatico
 await ov.locator('[data-showlist]').click();await ov.locator('details.p94-list [data-fix]').first().click();
 const TT='#p-db [data-tt="A|LUN"]';await p.waitForSelector(TT+'.t95-fix');a.equal(await p.evaluate(()=>document.activeElement?.dataset?.tt),'A|LUN');a.equal(await p.locator('#mbgDip.open').count(),0,'D-390: niente vecchia finestra');
 await p.fill(TT,'09:00-13:00 16:00-20:00');await p.locator(TT).dispatchEvent('change');await p.waitForFunction(()=>D.turni_db['VENDITA UNO'].turni.A.LUN.u1==='13:00');
 await p.click('#gopv-nav [data-nav="prep"]');
 await p.waitForFunction(()=>!document.querySelector('#p-prepara94 [data-check^="turni_"]'),null,{timeout:10000});
 a.ok(await p.evaluate(()=>!!GOPV92Coverage.dryRunPayload().payload),'file per Colab creabile');
 await saved(d=>d.turni_db['VENDITA UNO'].turni.A.LUN.u1==='13:00','correzione');
 console.log('PASS «Correggi» apre la scheda di VENDITA UNO sul turno A lunedì; dopo il salvataggio il controllo si ripete da solo e il file per Colab si crea');

 // 5. la scheda non salva più fasce sovrapposte
 await p.evaluate(()=>openDip('VENDITA UNO'));await p.fill(TT,'09:00-17:00 16:00-20:00');await p.locator(TT).dispatchEvent('change');
 a.match(await p.locator('#p-db [data-err="tt"]').innerText(),/Turno A LUN: le fasce 09:00–17:00 e 16:00–20:00 si sovrappongono/);
 a.equal(await p.evaluate(()=>D.turni_db['VENDITA UNO'].turni.A.LUN.u1),'13:00');
 console.log('PASS scheda dipendente: fasce sovrapposte non salvabili, messaggio con la causa');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
