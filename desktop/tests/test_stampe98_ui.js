'use strict';
// Stampe (collaudo 11/12, T-270) nel programma reale, dati sintetici: una sola finestra «Stampa e PDF» con una riga per
// documento e un solo pulsante «Apri anteprima» (prima: Stampa + PDF con 9 colori, il PDF apriva la stessa anteprima);
// aperta da Verifica e pubblica e dal menu Altro; ogni anteprima si apre con il documento giusto; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'p98-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true);await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 // da Verifica e pubblica
 await p.locator('#gopv-nav [data-nav="controls"]').click();await p.getByRole('button',{name:'Stampa / PDF'}).first().click();
 const dlg=p.locator('#p98-dialog');await dlg.waitFor();
 a.equal(await dlg.locator('.p98-row').count(),14,'14 documenti (EV-29: + attività e copertura; ciclo 2: + foglio per dipendente e presenze per reparto; 22/12: + chi fa cosa)');
 a.equal(await dlg.locator('[data-p98go]').count(),14,'un solo pulsante per documento');
 a.equal(await dlg.getByText(/^PDF$/).count(),0,'niente più pulsanti PDF doppi');
 const colors=await dlg.locator('[data-p98go]').evaluateAll(bs=>[...new Set(bs.map(b=>getComputedStyle(b).backgroundColor))]);a.equal(colors.length,1,'un solo colore');
 console.log('PASS finestra «Stampa e PDF»: 14 documenti, un pulsante «Apri anteprima» per riga, un solo colore');
 const preview=async(id,re,pick)=>{if(!await dlg.isVisible())await p.evaluate(()=>apriMenuStampa());const row=p.locator(`#p98-dialog [data-p98="${id}"]`);
  if(pick)await row.locator('select').selectOption(pick);
  const [w]=await Promise.all([ctx.waitForEvent('page'),row.locator('[data-p98go]').click()]);await w.waitForLoadState();
  const t=await w.locator('body').innerText();a.match(t,re,id);if(id==='db')a.doesNotMatch(t,/Modifica|Nuovo dipendente/,'anagrafica senza pulsanti');await w.close();a.equal(await p.locator('#p98-dialog').count(),0,'la finestra si chiude');};
 await preview('settimana',/LUNEDÌ|Lunedì/i);
 await preview('giorno',/MERCOLEDÌ|Mercoledì/i,'MER');
 await preview('riepilogo',/ROSSI ANNA/);
 await preview('db',/Anagrafica dipendenti[\s\S]*ROSSI/);
 await preview('caldip',/BIANCHI LUCA/,'BIANCHI LUCA');
 await preview('copertura',/Copertura per fascia[\s\S]*Lunedì[\s\S]*Minimo[\s\S]*Presenti in vendita/);
 await p.evaluate(()=>{const r=D.entries.LUN.find(x=>x.dipendente&&x.e1);const R=GOPVRisorse;const x=R.upsert(D,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'09:00',ora_a:'10:00',ricorrenza:{tipo:'giorni',giorni:['LUN']}}));
  if(!x.ok)throw Error(x.errors.join('; '));r.attivita=[{id:x.id,da:r.e1,a:String(+r.e1.slice(0,2)+1).padStart(2,'0')+r.e1.slice(2)}];window.__p98who=r.dipendente;setMod();});
 await preview('attivita',/Organizzazione delle attività[\s\S]*Lunedì[\s\S]*Scarico merce/);
 // Ciclo 2 (16/12): foglio per dipendente (orario, reparto per fascia, attività, ore) e presenze per reparto ora per ora
 const who=await p.evaluate(()=>window.__p98who),grp=await p.evaluate(n=>GOPVWeek.model(D).people.find(x=>x.name===n).group,who);
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 await preview('persona',new RegExp(`Orario di ${esc(who)}[\\s\\S]*reparto principale ${esc(grp)}[\\s\\S]*Lunedì[\\s\\S]*◆ Scarico merce\\n\\S+ ${esc(grp)}[\\s\\S]*Totale settimana`),who);
 await preview('persona',/Foglio per dipendente[\s\S]*ROSSI ANNA[\s\S]*BIANCHI LUCA/,'*');
 await preview('reparto',new RegExp(`Presenze per reparto · Lunedì[\\s\\S]*Totale negozio[\\s\\S]*Chi c’è e quando[\\s\\S]*In attività[\\s\\S]*${esc(who)}: Scarico merce`),'LUN');
 await preview('reparto',/Presenze per reparto[\s\S]*Lunedì[\s\S]*Domenica/,'*');
 console.log('PASS anteprime: settimana, giorno scelto, riepilogo, anagrafica, assenze di una persona, copertura per fascia, organizzazione attività, foglio per dipendente (una persona e tutte), presenze per reparto (un giorno e settimana)');
 // calendario ferie: apre la finestra dedicata (periodo e filtri) con i colori del programma
 await p.evaluate(()=>apriMenuStampa());await p.locator('#p98-dialog [data-p98="cal"] [data-p98go]').click();
 await p.locator('#cal-print-overlay').waitFor();
 const head=await p.locator('#cal-print-overlay>div>div').first().evaluate(e=>getComputedStyle(e).backgroundColor);a.equal(head,'rgb(32, 54, 77)');
 await p.evaluate(()=>document.getElementById('cal-print-overlay').remove());
 // dal menu Altro
 await p.evaluate(()=>apriMenuStampa());await p.locator('#p98-dialog [data-p98x]').click();a.equal(await p.locator('#p98-dialog').count(),0);
 a.deepEqual(errors,[]);
 console.log('PASS calendario ferie con i colori del programma; chiusura; nessun errore JavaScript');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
