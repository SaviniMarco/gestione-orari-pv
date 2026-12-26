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
 const ctx=await b.newContext({viewport:{width:1366,height:768}}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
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
 // D-422 (99.2.0): fogli costruiti dai dati. Riposi veri nel riepilogo, assenti fuori dalla tabella, una pagina per giorno.
 const foglio=async(id,pick)=>{await p.evaluate(()=>apriMenuStampa());const row=p.locator(`#p98-dialog [data-p98="${id}"]`);if(pick)await row.locator('select').selectOption(pick);
  const [w]=await Promise.all([ctx.waitForEvent('page'),row.locator('[data-p98go]').click()]);await w.waitForLoadState();const t=await w.locator('.foglio').innerText(),html=await w.locator('.foglio').innerHTML(),pdf=await w.pdf({preferCSSPageSize:true});await w.close();
  return {t,html,pag:(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length};};
 const chi=await p.evaluate(()=>{const m=GOPVWeek.model(D),p=m.people.find(x=>x.planned>0),g=GOPVWeek.DAYS.find(g=>p.days[g].kind==='work');const riga=p.days[g].row;const salva=JSON.stringify(riga);window.__ripr=[g,p.name,salva];
  GOPVWeek.writeCell(D,p.name,g,{kind:'abs',causale:'FERIE'});const q=GOPVWeek.model(D).people.find(x=>x.name===p.name);return {name:p.name,g,rip:GOPVWeek.DAYS.filter(d=>q.days[d].kind==='off').length};});
 const gg=await foglio('giorno',chi.g);a.match(gg.t,new RegExp(`Assenti \\(\\d+\\):[^\\n]*${chi.name} \\(ferie\\)`),'chi è in ferie sta tra gli assenti');a.doesNotMatch(gg.t,/[-−]\d/,'nessuna differenza negativa');a.equal(gg.pag,1,'un giorno = una pagina');
 const rg=await foglio('riepilogo');a.match(rg.t,new RegExp(`${chi.name}[^\\n]*(\\n[^\\n]*)*?ferie`));a.equal(await p.evaluate(h=>{const d=new DOMParser().parseFromString(h,'text/html');const r=[...d.querySelectorAll('tbody tr')].find(x=>x.cells[0].textContent===window.__ripr[1]);return parseInt(r.cells[r.cells.length-1].textContent);},rg.html),chi.rip,'riposi contati davvero');
 const tg=await foglio('settimana');a.equal(tg.pag,7,'sette giorni = sette pagine');
 for(const id of ['riepilogo','note','prod','settimana']){const f=id==='settimana'?tg:id==='riepilogo'?rg:await foglio(id);a.doesNotMatch(f.html,/<(button|input|select)/,id+': nessun comando sul foglio');a.doesNotMatch(f.t,/\p{Extended_Pictographic}/u,id+': nessuna icona colorata');}
 await p.evaluate(()=>{const [g,n,s]=window.__ripr,r=GOPVWeek.rowFor(D,g,n);for(const k of Object.keys(r))delete r[k];Object.assign(r,JSON.parse(s));setMod();});
 console.log('PASS D-422: un giorno in una pagina con gli assenti in fondo, riposi veri nel riepilogo, sette giorni in sette pagine, fogli senza comandi né icone');
 const pos=await p.evaluate(()=>{const d=apriMenuStampa(),r=d.getBoundingClientRect();const c=Math.abs((r.left+r.right)/2-innerWidth/2);d.close();return c;});a.ok(pos<20,'finestra al centro ('+pos+')');
 await preview('db',/Anagrafica dipendenti[\s\S]*ROSSI/);
 await preview('caldip',/BIANCHI LUCA/,'BIANCHI LUCA');
 await preview('copertura',/Copertura per fascia[\s\S]*Lunedì[\s\S]*presenti in vendita \/ minimo del negozio/i);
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
 const cal=p.locator('#p98-cal');await cal.waitFor();
 // D-422: il mese intero sta nel foglio (prima si fermava al 17) e le date sono quelle italiane, non UTC.
 await p.evaluate(()=>{const n=Object.keys(D.turni_db)[0],y=D.week_start.slice(0,4);D.ferie_annuali=D.ferie_annuali||{};((D.ferie_annuali[y]??={})[n]??={})[D.week_start]={tipo:'ferie',ore:8};window.__p99=n;});
 const w0=await p.evaluate(()=>D.week_start),ult=new Date(+w0.slice(0,4),+w0.slice(5,7),0).getDate(),mese=w0.slice(0,8);
 await cal.locator('[name=dal]').fill(mese+'01');await cal.locator('[name=al]').fill(mese+ult);
 const apri=async(loc)=>{const [w]=await Promise.all([ctx.waitForEvent('page'),loc.locator('[type=submit]').click()]);await w.waitForLoadState();await w.setViewportSize({width:1123,height:794});return w;};
 let w=await apri(cal);a.equal(await w.locator('.p99c thead th.k').count(),ult);const box=await w.locator('.p99c').first().evaluate(e=>[e.getBoundingClientRect().right,document.querySelector('.foglio').getBoundingClientRect().right]);a.ok(box[0]<=box[1],'il mese non esce dal foglio '+box);
 const chiF=await p.evaluate(()=>window.__p99),col=await w.locator('.p99c tbody tr',{hasText:chiF}).evaluate(r=>[...r.cells].findIndex(c=>c.classList.contains('ferie')));a.equal(col,+w0.slice(8,10),'ferie nel giorno giusto');await w.close();
 await p.evaluate(()=>apriReportPresenze());const pr=p.locator('#p98-pres');await pr.locator('[name=dal]').fill(w0);await pr.locator('[name=al]').fill(w0);
 w=await apri(pr);const pt=await w.locator('body').innerText();a.match(pt,/Domeniche lavorate/);const lav=await p.evaluate(()=>GOPVWeek.model(D).people.filter(x=>x.days.LUN.hours>0).length);a.equal(+(await w.locator('tfoot td').first().innerText()),lav,'presenze del lunedì = turni del lunedì');await w.close();
 // dal menu Altro
 await p.evaluate(()=>apriMenuStampa());await p.locator('#p98-dialog [data-p98x]').click();a.equal(await p.locator('#p98-dialog').count(),0);
 a.deepEqual(errors,[]);
 console.log('PASS calendario ferie con i colori del programma; chiusura; nessun errore JavaScript');
})().then(()=>{b?.close();srv.kill();},e=>{console.error(e);b?.close();srv.kill();process.exit(1);});
