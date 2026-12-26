'use strict';
// C4: la conferma "fuori scala" compare una sola volta, alla conferma del campo, e un rifiuto non salva il valore.
// B6: le ore disponibili seguono il riferimento full-time del negozio (40 → 38).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'c4b6-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],dialogs=[];p.on('pageerror',e=>errors.push(e.message));
 let answer=false;p.on('dialog',d=>{dialogs.push(d.message());answer?d.accept():d.dismiss();});require('./_dialoghi').auto(p,m=>{dialogs.push(m);return answer;});
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__);await p.waitForTimeout(4200);
 // T-160: viste classiche rimosse. Campo FTE budget (libro annuale, UX-02: nel Calendario annuale): stessa conferma fuori scala.
 await p.evaluate(()=>{const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];Object.assign(D,{week_start:'2026-12-07',entries:Object.fromEntries(days.map(g=>[g,[]])),turni_db:{'TEST 01':{fte:40,gruppo_presidio:'VENDITA'},'TEST 02':{fte:40,gruppo_presidio:'VENDITA'}},gruppi_presidio:[{nome:'VENDITA',righe:2}]});Object.assign(D.produttivita,{fte_bdg:2,ferie_ore_sett:0,strao_bdg:0});document.getElementById('wkstart').value='2026-12-07';updateWkLbl();setMod();v68ShowDemand('prod');});
 await p.locator('#p-prod .ui90').waitFor();
 // UX-02: il budget della settimana si inserisce nel Calendario annuale (vista Settimana); Budget e produttività lo mostra in sola lettura.
 a.equal(await p.locator('#p-prod .ui90 [data-week-field^="budget."]').count(),0,'nessun campo budget modificabile in Budget e produttività');
 await p.evaluate(()=>gopvOpenCalendar({view:'settimana',tab:'budget'}));
 const fte=p.locator('#p-cal330 [data-week-field="budget.fte"]');
 await fte.click();await fte.fill('');await fte.pressSequentially('950',{delay:30});
 a.equal(dialogs.length,0,'nessuna conferma durante la digitazione');
 await fte.press('Tab');await p.waitForTimeout(150);
 a.equal(dialogs.length,1,'una sola conferma alla conferma del campo');
 a.equal(await p.evaluate(()=>D.produttivita.fte_bdg),2,'valore rifiutato non salvato');
 console.log('PASS C4: nessuna finestra durante la digitazione, una conferma all’uscita, valore rifiutato non salvato');
 answer=true;await fte.click();await fte.fill('');await fte.pressSequentially('70',{delay:30});await fte.press('Tab');await p.waitForTimeout(150);
 a.equal(dialogs.length,2);a.equal(await p.evaluate(()=>D.produttivita.fte_bdg),70,'valore confermato salvato');
 console.log('PASS C4: valore fuori scala confermato viene salvato');
 await fte.click();await fte.fill('2');await fte.press('Tab');await p.waitForTimeout(150);
 const h40=await p.evaluate(()=>calcOreDispo());await p.evaluate(()=>{D.ore_full_time=38;});const h38=await p.evaluate(()=>calcOreDispo());
 a.equal(h40,80);a.equal(h38,76);
 console.log('PASS B6: ore disponibili a budget 2 FTE = 80 h (40) e 76 h (38)');
 a.deepEqual(errors,[],errors.join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
