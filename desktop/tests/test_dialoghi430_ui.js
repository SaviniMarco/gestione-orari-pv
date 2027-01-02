'use strict';
// D-430: finestre di conferma del programma al posto di quelle di Windows. Dati SINTETICI.
// Esc, Invio, Annulla, Conferma, fuoco, doppio clic, più domande in fila, testo scritto, e nessuna finestra nativa
// lanciata dal codice dell'interfaccia.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const delay=t=>new Promise(r=>setTimeout(r,t)),app=path.join(__dirname,'..','app');
// 1. sorgenti: confirm()/prompt() nativi solo nel ripiego di dialoghi430.js
const bad=[];for(const f of fs.readdirSync(app).filter(f=>/\.(js|html)$/.test(f)&&f!=='dialoghi430.js'&&f!=='server.js'))
 fs.readFileSync(path.join(app,f),'utf8').split('\n').forEach((l,i)=>{const s=l.replace(/\/\/.*$/,'').replace(/^\s*\*.*$/,'');
  if(/(?<![\w.$]|function )(?:window\.|root\.)?(?:confirm|prompt)(?:\?\.)?\(/.test(s)&&!/GOPVDialog/.test(s))bad.push(`${f}:${i+1} ${l.trim().slice(0,110)}`);});
a.deepEqual(bad,[],'finestre native rimaste');console.log('PASS sorgenti: nessuna conferma o domanda nativa');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'dlg-'));fs.mkdirSync(path.join(home,'Documents'));
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
(async()=>{let inf;for(let i=0;i<200&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch();
 try{
  const p=await b.newPage({viewport:{width:1366,height:768}}),errs=[],native=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{native.push(d.message());d.dismiss();});
  await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVDialog);
  const dlg=p.locator('dialog.gopv-dlg'),gone=()=>dlg.waitFor({state:'detached'});
  const start=(kind,msg,opz)=>p.evaluate(([k,m,o])=>{window.__r='attesa';GOPVDialog[k](m,o).then(v=>window.__r=v);},[kind,msg,opz]);
  const res=()=>p.evaluate(()=>window.__r);
  // 2. domanda semplice: titolo, elenco, pulsanti, fuoco
  await start('ask','Tolgo i turni?\n• LUN ROSSI\n• MAR BIANCHI\nSi torna indietro con Annulla.',{ok:'Togli',danger:true});await dlg.waitFor();
  a.equal(await dlg.locator('h2').innerText(),'Tolgo i turni?');a.equal(await dlg.locator('li').count(),2);
  a.equal(await dlg.locator('[data-dlg=si]').innerText(),'Togli');
  a.equal(await p.evaluate(()=>document.activeElement.dataset.dlg),'no','azione che cancella: Invio non deve confermare per sbaglio');
  await p.keyboard.press('Escape');await gone();a.equal(await res(),false);
  await start('ask','Continuo?');await dlg.waitFor();await p.keyboard.press('Enter');await gone();a.equal(await res(),true);
  console.log('PASS domanda: titolo, elenco, Esc = annulla, Invio = conferma solo se non si cancella nulla');
  // 3. domanda con testo
  await start('prompt','Nome della copia',{value:'Copia'});await dlg.waitFor();a.equal(await dlg.locator('input').inputValue(),'Copia');
  await dlg.locator('input').fill('Natale');await p.keyboard.press('Enter');await gone();a.equal(await res(),'Natale');
  await start('prompt','Nome della copia');await dlg.waitFor();await p.keyboard.press('Escape');await gone();a.equal(await res(),null);
  console.log('PASS testo: Invio conferma, Esc non restituisce nulla');
  // 4. più domande in fila: una alla volta, nell'ordine
  await p.evaluate(()=>{window.__o=[];for(const m of ['Prima?','Seconda?'])GOPVDialog.ask(m).then(v=>__o.push(m+v));});
  a.equal(await dlg.count(),1);await dlg.locator('[data-dlg=si]').click();await p.waitForFunction(()=>document.querySelector('.gopv-dlg h2')?.textContent==='Seconda?');
  await dlg.locator('[data-dlg=no]').click();await gone();a.deepEqual(await p.evaluate(()=>window.__o),['Prima?true','Seconda?false']);
  // 5. gate: prima volta no, conferma → una sola esecuzione anche con doppio clic; la domanda si ripete la volta dopo
  await p.evaluate(()=>{window.__n=0;window.__f=()=>{if(!GOPVDialog.gate('Applico?',{},()=>__f()))return false;__n++;return true;};__f();__f();});
  a.equal(await dlg.count(),1);a.equal(await p.evaluate(()=>window.__n),0);await dlg.locator('[data-dlg=si]').click();await gone();a.equal(await p.evaluate(()=>window.__n),1);
  a.equal(await p.evaluate(()=>window.__f()),false);await dlg.locator('[data-dlg=no]').click();await gone();a.equal(await p.evaluate(()=>window.__n),1);
  console.log('PASS conferma in due tempi: una sola esecuzione, richiesta di nuovo la volta dopo');
  // 6. le scorciatoie della pagina non agiscono sotto la finestra; il fuoco torna al pulsante di partenza
  await p.evaluate(()=>{window.__k=0;document.addEventListener('keydown',()=>__k++);document.querySelector('#gopv-nav [data-nav="home"]').focus();});
  await start('ask','Continuo?');await dlg.waitFor();await p.keyboard.press('Control+z');await p.keyboard.press('Escape');await gone();
  a.equal(await p.evaluate(()=>window.__k),0);a.equal(await p.evaluate(()=>document.activeElement.dataset.nav),'home');
  // 7. il testo non diventa codice
  await start('ask','<img src=x onerror=alert(1)>');await dlg.waitFor();a.equal(await dlg.locator('img').count(),0);await p.keyboard.press('Escape');await gone();
  a.deepEqual(native,[]);a.deepEqual(errs,[]);console.log('PASS scorciatoie ferme, fuoco restituito, testo sicuro, nessuna finestra nativa');
 }finally{await b.close();srv.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;srv.kill();});
