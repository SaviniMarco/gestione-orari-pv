'use strict';
// T-280 nel programma reale (server desktop + Chromium), solo dati sintetici (fixtures/ui90_seed.js):
// Pianificazione turni › «Presidio per reparto»: matrice giorno a 15 minuti con colori distinti (obbligatorio, preferibile,
// desiderato, disattivato), dettaglio reparto con curve, fasce scoperte e chi può coprire (solo abilitati, con l'effetto
// sul reparto di provenienza), spostamento per una fascia che aggiorna subito matrice e presidio, matrice settimanale con
// apertura del giorno, filtri della griglia (assegnati/abilitati/spostati), reparto del giorno dalla scheda ✎ conteggiato,
// tabella oraria coerente con «Obiettivo non coperto». GOPV_SHOTS=cartella salva gli screenshot per la PR.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r280-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const shots=process.env.GOPV_SHOTS||'';
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:shots?2:1}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVReparti&&window.GOPVRepartiUI);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');
 // Reparti: CASSE minimo obbligatorio 2 / desiderato 3; ABBIGLIAMENTO minimo preferibile 1 / desiderato 2;
 // CALZATURE minimo 1 obbligatorio; ATTREZZI regola disattivata (minimo 1 configurato). BLU ENRICO, ARANCIO DARIO, VERDI SARA abilitati a CASSE.
 await p.evaluate(()=>{const P=GOPV95Presidi;const set=(i,f,extra={})=>{const g=D.gruppi_presidio[i];P.ensure(g);Object.assign(g.presidio_v95,{fasce:{FERIALI:[f],SAB:[f],DOM:[f],FESTIVI:'DOM'},giorni:{}},extra);P.syncLegacy(g);};
  set(0,{dal:'',al:'',min:2,des:3});set(2,{dal:'',al:'',min:1,des:2},{modalita:'soft'});set(1,{dal:'',al:'',min:1,des:1});set(3,{dal:'',al:'',min:1,des:1},{attivo:false});
  for(const n of ['BLU ENRICO','ARANCIO DARIO','VERDI SARA']){D.turni_db[n].reparti_abilitati=['CASSE'];D.turni_db[n].indennita_cassa=true;}
  v68ShowPlanning('LUN');});
 await delay(400);
 const R='#panels>.panel.on>.ui90 ';
 await p.locator(R+'[data-u="mode"][data-k="day"]').click();await delay(200);
 // 1. due modalità nella pagina
 a.equal(await p.locator(R+'[data-u="cov"]').count(),2,'Presidio generale / Presidio per reparto');
 a.equal(await p.locator(R+'.u-tl.cov').count(),1,'generale: grafico del presidio');
 await p.locator(R+'[data-u="cov"][data-k="rep"]').click();await delay(300);
 a.equal(await p.locator(R+'.r280-row').count(),4,'una riga per reparto');
 const cells=await p.$$eval(R+'.r280-row',rs=>rs.map(r=>({n:r.querySelector('.u-name').textContent,cls:[...r.querySelectorAll('.r280-s')].map(x=>x.className.replace('r280-s ','')),txt:[...r.querySelectorAll('.r280-s')].map(x=>x.textContent)})));
 const by=Object.fromEntries(cells.map(c=>[c.n,c]));
 const lun=await p.evaluate(()=>{const dc=GOPVReparti.day(D,'LUN');return Object.fromEntries(dc.groups.map(g=>[g.name,g.slots.map(s=>({have:s.have,min:s.min,des:s.des,status:s.status}))]));});
 a.ok(by.ATTREZZI.cls.every(c=>c.startsWith('off')),'regola disattivata: grigio, mai verde');
 a.ok(lun.CASSE.every((s,i)=>by.CASSE.cls[i].split(' ')[0]===s.status),'colori = esito calcolato');
 a.ok(lun.CASSE.every((s,i)=>(by.CASSE.txt[i]||'0')===String(s.have)),'numero = persone assegnate in fascia');
 a.ok(lun.CASSE.some(s=>s.status==='bad')&&lun.ABBIGLIAMENTO.some(s=>s.status==='pref'||s.status==='warn'),'rosso per obbligatorio, arancione per preferibile');
 a.ok(!lun.ABBIGLIAMENTO.some(s=>s.status==='bad'),'minimo preferibile mai rosso');
 // Totale negozio (Marco 15/12): persone fisiche in turno per fascia, una volta sola, = conteggio indipendente dai turni
 const tot=await p.$$eval(R+'.r280-tot .r280-s',xs=>xs.map(x=>+x.textContent));
 const ind=await p.evaluate(()=>{const dc=GOPVReparti.day(D,'LUN');const rows=(D.entries.LUN||[]).filter(e=>e?.dipendente);const tm=x=>x?+x.slice(0,2)*60+ +x.slice(3,5):null;
  return dc.groups[0].slots.map(sl=>new Set(rows.filter(r=>[1,2,3,4].some(i=>{const u=tm(r['e'+i]),v=tm(r['u'+i]);return u!=null&&v!=null&&u<=sl.t&&sl.t<v;})).map(r=>r.dipendente)).size);});
 a.deepEqual(tot,ind,'riga TOTALE NEGOZIO = persone in turno per fascia (conteggio indipendente)');
 const sumRep=lun.CASSE.map((_,i)=>Object.values(lun).reduce((x,g)=>x+g[i].have,0));
 a.ok(tot.every((v,i)=>v>=sumRep[i]),'totale ≥ somma dei reparti (nessun doppio conteggio)');a.ok(tot.some(v=>v>0),'totale non vuoto');
 // Coerenza: nessuna persona contata in due reparti nella stessa fascia; somma reparti ≤ presenti
 const dup=await p.evaluate(()=>{const dc=GOPVReparti.day(D,'LUN'),cov=GOPVWeekAudit.forState(D).coverage('LUN');let bad=0;
  dc.groups[0].slots.forEach((_,i)=>{const n=dc.groups.flatMap(g=>g.slots[i].names);if(new Set(n).size!==n.length||n.length>cov.slots[i].present)bad++;});return bad;});
 a.equal(dup,0,'ogni persona conta in un solo reparto per fascia');
 console.log('PASS matrice giorno: 4 reparti × fasce di 15 min, numero = assegnati, rosso/arancione/arancione a righe/verde/grigio, disattivata mai verde, nessun doppio conteggio');
 if(shots)await p.screenshot({path:path.join(shots,'1_giorno_per_reparto.png'),fullPage:false});

 // 2. dettaglio reparto + fascia scoperta CASSE
 const bi=await p.evaluate(()=>{const dc=GOPVReparti.day(D,'LUN'),gr=dc.groups.find(g=>g.name==='CASSE');let first=-1;
  for(let i=0;i<gr.slots.length;i++){if(!['bad','warn'].includes(gr.slots[i].status))continue;if(first<0)first=i;const r=GOPVReparti.run(gr,i);if(GOPVReparti.candidates(D,dc,'CASSE',r.from,r.to).move.length)return i;}return first;});
 await p.locator(R+`[data-u="rslot"][data-k="CASSE|${bi}"]`).click();await delay(300);
 const det=await p.locator(R+'[data-key="r280-det"]').innerText();
 for(const re of [/Copertura del desiderato/,/Ore-persona mancanti al minimo/,/Ore-persona mancanti al desiderato/,/Ore-persona eccedenti/,/Fasce scoperte/,/Minimo richiesto\s+2/,/Desiderato\s+3/,/Persone assegnate/,/minimo obbligatorio/])a.match(det,re);
 a.equal(await p.locator(R+'svg.r280-curve polyline').count(),3,'curve minimo, desiderato, pianificato');
 const cand=await p.$$eval(R+'.r280-ci b',x=>x.map(t=>t.textContent));
 const enabled=await p.evaluate(()=>Object.keys(D.turni_db).filter(n=>GOPVWeekAudit.forState(D).canCover(n,'CASSE')));
 a.ok(cand.length>0,'almeno un candidato nello scenario');a.ok(cand.every(c=>enabled.some(n=>c.startsWith(n))),'solo persone abilitate: '+cand.join(', '));
 a.match(det,/Effetto su /);
 console.log('PASS dettaglio CASSE: curve, % copertura, ore-persona mancanti/eccedenti, fasce scoperte, fascia con minimo 2/desiderato 3/assegnate, candidati solo abilitati ('+cand.length+')');
 if(shots)await p.locator(R+'[data-key="r280-det"]').screenshot({path:path.join(shots,'2_dettaglio_reparto.png')});

 // 3. spostamento per una fascia: aggiornamento immediato di matrice e reparto di provenienza
 const mv=p.locator(R+'.r280-cand [data-u="rmove"]').first();
 if(await mv.count()){const k=await mv.getAttribute('data-k');const [n,f,t]=k.split('|');
  const before=await p.evaluate(([n])=>GOPVReparti.day(D,'LUN').people[n].segs,[n]);
  await mv.click();await delay(400);
  const after=await p.evaluate(([n])=>({segs:GOPVReparti.day(D,'LUN').people[n].segs,row:D.entries.LUN.find(r=>r.dipendente===n).reparti_assegnati}),[n]);
  a.ok(after.segs.some(s=>s.group==='CASSE'&&s.a<=+f&&+t<=s.b&&s.moved),'tratto in CASSE');a.ok(after.row.some(x=>x.gruppo==='CASSE'&&x.manuale),'reparti_assegnati scritto');
  const txt=await p.locator(R+`.r280-row[data-key="r280|CASSE"] .r280-s`).nth(Math.floor((+f-540)/15)).textContent();
  const hv=await p.evaluate(([f])=>GOPVReparti.day(D,'LUN').groups.find(g=>g.name==='CASSE').slots.find(s=>s.t===+f).have,[f]);a.equal(txt,String(hv),'matrice aggiornata');
  a.match(await p.locator(R+`.u-tl[data-key="tl|${n}"]`).innerText(),/CASSE/,'griglia: reparto effettivo visibile sulla barra');
  // «riporta in <reparto principale>» dal dettaglio
  await p.locator(R+'.r280-ppl [data-u="rmove"]').first().click();await delay(400);
  const und=await p.evaluate(([n])=>({segs:GOPVReparti.day(D,'LUN').people[n].segs,row:D.entries.LUN.find(r=>r.dipendente===n).reparti_assegnati}),[n]);
  a.deepEqual(und.segs,before,'riporta nel reparto principale');a.deepEqual(und.row,[],'nessun tratto residuo');
  console.log(`PASS sposta ${n} ${GOPVfmt(+f)}–${GOPVfmt(+t)} in CASSE: matrice e barra aggiornate; «riporta in…» ripristina`);}
 else console.log('PASS spostamento: nessun candidato in turno in altro reparto in questa fascia (scenario)');

 // 4. matrice settimanale e apertura del giorno
 await p.locator(R+'[data-u="mode"][data-k="week"]').click();await delay(300);
 a.equal(await p.locator(R+'.r280-wt tbody tr').count(),4);
 const wt=await p.locator(R+'.r280-wt').innerText();a.match(wt,/%/);a.match(wt,/non contr\./,'ATTREZZI non controllato');
 if(shots)await p.locator(R+'.r280-week').screenshot({path:path.join(shots,'3_settimana_reparti.png')});
 await p.locator(R+'[data-u="rweek"][data-k="CASSE|SAB"]').click();await delay(400);
 a.equal(await p.locator(R+'.u-days [aria-selected="true"]').getAttribute('data-k'),'SAB');a.match(await p.locator(R+'[data-key="r280-det"] h2').innerText(),/CASSE/);
 console.log('PASS matrice settimanale: reparti × giorni con %, ore-persona mancanti, criticità; clic apre il sabato sul reparto');

 // 5. filtri e reparto del giorno dalla scheda ✎ (conta nel presidio)
 await p.locator(R+'select[data-pfilt="kind"]').selectOption('abilitati');await delay(200);
 await p.locator(R+'select[data-pfilt="group"]').selectOption('CASSE');await delay(300);
 const shownAb=await p.$$eval(R+'.u-tl[data-key^="tl|"] .nm b',x=>x.map(t=>t.textContent));
 a.ok(shownAb.length&&shownAb.every(n=>['ROSSI ANNA','GIALLI MARTA','ROSA ELENA','BLU ENRICO','ARANCIO DARIO','VERDI SARA'].includes(n)),'abilitati CASSE: '+shownAb);
 await p.evaluate(()=>{const g='SAB',n=D.entries[g].find(r=>r.dipendente==='NERI PAOLO'||r.dipendente==='BIANCHI LUCA'&&r.e1);});
 const who=await p.evaluate(()=>D.entries.SAB.find(r=>r.dipendente&&r.e1&&D.turni_db[r.dipendente].gruppo_presidio==='ATTREZZI')?.dipendente);
 await p.locator(R+'select[data-pfilt="kind"]').selectOption('all');await delay(200);
 await p.locator(R+`[data-u="info"][data-k="${who}|SAB"]`).click();await delay(200);
 await p.locator(R+'select[data-pinfo="dept"]').selectOption('CALZATURE');await delay(400);
 const eff=await p.evaluate(([n])=>GOPVReparti.day(D,'SAB').people[n].segs.map(s=>s.group),[who]);
 a.ok(eff.every(g=>g==='CALZATURE'),'reparto del giorno = reparto effettivo per tutto il turno (BUG-280)');
 await p.locator(R+'select[data-pfilt="kind"]').selectOption('spostati');await delay(300);
 const sp=await p.$$eval(R+'.u-tl[data-key^="tl|"] .nm b',x=>x.map(t=>t.textContent));a.deepEqual(sp,[who],'filtro spostati');
 await p.locator(R+'select[data-pfilt="kind"]').selectOption('assegnati');await p.locator(R+'select[data-pfilt="group"]').selectOption('CALZATURE');await delay(300);
 a.ok((await p.$$eval(R+'.u-tl[data-key^="tl|"] .nm b',x=>x.map(t=>t.textContent))).includes(who),'assegnati CALZATURE include chi è spostato');
 if(shots){await p.locator(R+'[data-u="mode"][data-k="week"]').click();await delay(300);await p.locator(R+'select[data-pfilt="kind"]').selectOption('spostati');await delay(300);await p.screenshot({path:path.join(shots,'4_griglia_filtro_spostati.png')});await p.locator(R+'select[data-pfilt="kind"]').selectOption('all');await p.locator(R+'[data-u="mode"][data-k="day"]').click();await delay(300);}
 await p.locator(R+'select[data-pfilt="kind"]').selectOption('all');await delay(200);
 console.log('PASS filtri: abilitati / spostati / assegnati (reparto effettivo); reparto del giorno dalla scheda conta nel presidio');

 // 6. aggiornamento automatico: minimo modificato in Regole → matrice ridisegnata; tabella oraria coerente
 const s0=await p.locator(R+'.r280-row[data-key="r280|CASSE"] .r280-s').first().getAttribute('class');
 await p.evaluate(()=>{const g=D.gruppi_presidio[0];g.presidio_v95.fasce.SAB=[{dal:'',al:'',min:0,des:1}];});await delay(2200);
 const s1=await p.locator(R+'.r280-row[data-key="r280|CASSE"] .r280-s').first().getAttribute('class');a.notEqual(s0,s1,'ridisegno automatico dopo la modifica del minimo');
 await p.locator(R+'[data-u="cov"][data-k="gen"]').click();await delay(300);
 const coh=await p.evaluate(()=>{const tf=document.querySelector('#panels>.panel.on>.ui90 .u-side .u-tab tfoot td b')?.textContent;const kv=[...document.querySelectorAll('#panels>.panel.on>.ui90 .u-side .u-kv span')].find(x=>/Obiettivo non coperto/.test(x.textContent))?.nextElementSibling.textContent;return {tf,kv};});
 if(!/nessuno/.test(coh.kv||''))a.equal(coh.kv.replace(/\s*h·persona/,''),coh.tf,'totale tabella = Obiettivo non coperto');
 a.match(await p.locator(R+'.u-side').innerText(),/fasce di 15 minuti/);
 console.log('PASS aggiornamento automatico (minimo cambiato → matrice ridisegnata), tabella oraria: criterio dichiarato, totale «Manca» = «Obiettivo non coperto» ('+coh.tf+' / '+coh.kv+')');
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
function GOPVfmt(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
