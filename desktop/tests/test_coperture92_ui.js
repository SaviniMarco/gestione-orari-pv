'use strict';
// Fase 9 · finestra «Controllo fattibilità» e «Risolvi scopertura» nel programma reale (server + SQLite + Chromium),
// solo dati sintetici (ui90_seed: 12 persone fittizie, VERDI SARA in ferie mercoledì).
// 1. Il controllo separa i problemi generali (tutti presenti) da quelli di questa settimana (ferie).
// 2. «Risolvi scopertura» su MER ABBIGLIAMENTO -> «Assegna copertura per questa fascia» a una persona già in turno:
//    la scopertura sparisce subito, le ore della persona non cambiano, la decisione è salvata nella settimana e il
//    file per Colab contiene il turno bloccato con il segmento «forzata» proprio in quella fascia.
// 3. «Annulla» toglie la decisione e la scopertura torna.
// 4. «Modifica il minimo per questa fascia» vale solo per quelle ore: la scopertura sparisce, le altre fasce restano.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'cop92-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPV92Coverage);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const KEY={giorno:'MER',reparto:'ABBIGLIAMENTO'};
 const state=()=>p.evaluate(k=>{const r=GOPV92Coverage.run(),a=r.analisi;const hit=a.problemi.filter(x=>x.giorno===k.giorno&&x.reparto===k.reparto);
  return {idx:a.problemi.indexOf(hit[0]),hit:hit.map(x=>({dal:x.dal,al:x.al,min:x.minimo,u:x.utilizzabili,liv:x.livello})),gen:a.generale.length,wk:a.settimana.length,n:a.problemi.length};},KEY);

 // 1. controllo generale / settimana
 const s0=await state();
 a.ok(s0.hit.length&&s0.hit.every(x=>x.liv==='settimana'),'MER ABBIGLIAMENTO: problema della settimana (ferie), non generale');
 await p.evaluate(()=>GOPV92Coverage.openCheck({}));const dlg=p.locator('dialog.gopv92-dlg[open]');await dlg.waitFor();
 const txt=await dlg.innerText();
 a.match(txt,/1\. Controllo generale/);a.match(txt,/2\. Questa settimana/);a.match(txt,/VERDI SARA \(ferie\)/);
 console.log(`PASS controllo: ${s0.gen} problemi generali e ${s0.wk} di questa settimana; MER ${s0.hit[0].dal}-${s0.hit[0].al} ABBIGLIAMENTO per le ferie di VERDI SARA`);

 // 2. Risolvi -> assegna copertura a una persona già in turno
 const {dal,al}=s0.hit[0];
 await dlg.locator(`[data-fix="${s0.idx}"]`).click();
 const rs=p.locator('dialog.gopv92-dlg[open]');await rs.locator('text=1. Assegna copertura per questa fascia').waitFor();
 if(process.env.GOPV_SHOT)await p.screenshot({path:process.env.GOPV_SHOT});
 const labels=rs.locator('.gopv92-list label');const n=await labels.count();let pick=-1,who='';
 for(let i=0;i<n;i++){const t=await labels.nth(i).textContent();if(/le ore non cambiano/.test(t)&&!(await labels.nth(i).locator('input').isDisabled())){pick=i;who=t.split(' — ')[0].trim();break;}}
 a.ok(pick>=0,'almeno una persona già in turno nella fascia');
 const rowBefore=await p.evaluate(([w])=>JSON.stringify((D.entries.MER||[]).filter(r=>r.dipendente===w)),[who]);
 await labels.nth(pick).locator('input').check();
 a.equal(await rs.locator('[data-assign]').isDisabled(),false);
 await rs.locator('[data-assign]').click();
 const back=p.locator('dialog.gopv92-dlg[open]');await back.locator('text=Decisioni del direttore per questa settimana').waitFor();
 a.match(await back.innerText(),new RegExp(`Copertura assegnata: ${who} · MER ${dal}-${al} · ABBIGLIAMENTO`));
 a.match(await back.innerText(),/Ore invariate \(era già in turno\)/);
 const s1=await state();
 a.ok(!s1.hit.some(x=>x.dal<=dal&&al<=x.al),`la scopertura MER ${dal}-${al} deve sparire subito: ${JSON.stringify(s1.hit)}`);
 const out=await p.evaluate(([w,dal,al])=>{const pl=GOPV92Coverage.dryRunPayload().payload;const lk=(pl.turni_manual_locked?.MER||[]).filter(r=>r.nome===w);
  return {lk,stored:(D.coperture_forzate_v92||{})[D.week_start],row:JSON.stringify((D.entries.MER||[]).filter(r=>r.dipendente===w)),forced:pl.coperture_forzate_v92};},[who,dal,al]);
 a.equal(out.row,rowBefore,'il turno nel programma non cambia (ore invariate)');
 a.equal(out.stored.length,1);a.equal(out.stored[0].nome,who);
 a.equal(out.lk.length,1,'turno bloccato nel file per Colab');
 a.ok(out.lk[0].reparti_assegnati.some(s=>s.forzata&&s.gruppo==='ABBIGLIAMENTO'&&s.da===dal&&s.a===al),JSON.stringify(out.lk[0]));
 console.log(`PASS assegnazione: ${who} in ABBIGLIAMENTO MER ${dal}-${al}; scopertura sparita subito, turno invariato, nel file per Colab turno bloccato con segmento «forzata»`);

 // 3. Annulla
 await back.locator('[data-unforce="0"]').click();await p.locator('dialog.gopv92-dlg[open]').waitFor();
 const s2=await state();a.deepEqual(s2.hit,s0.hit,'dopo «Annulla» la scopertura torna identica');
 a.equal(((await p.evaluate(()=>(D.coperture_forzate_v92||{})[D.week_start]))||[]).length,0);
 console.log('PASS annulla: decisione tolta, scopertura di nuovo segnalata');

 // 4. Modifica il minimo per questa fascia
 const s3=await state();
 await p.locator('dialog.gopv92-dlg[open]').locator(`[data-fix="${s3.idx}"]`).click();
 const rm=p.locator('dialog.gopv92-dlg[open]');await rm.locator('[data-min]').fill('0');await rm.locator('[data-setmin]').click();
 await p.locator('dialog.gopv92-dlg[open]').locator('text=Minimo modificato').first().waitFor();
 const s4=await state();
 a.ok(!s4.hit.some(x=>x.dal<=dal&&al<=x.al),'minimo 0 in quella fascia: nessuna scopertura MER');
 const mins=await p.evaluate(()=>(D.minimi_fascia_v92||{})[D.week_start]);
 a.ok(mins.length>=1&&mins.every(x=>x.giorno==='MER'&&x.reparto==='ABBIGLIAMENTO'&&x.minimo===0),JSON.stringify(mins));
 a.equal(s4.gen,s0.gen,'i problemi generali (altre fasce) restano');
 console.log(`PASS minimo della fascia: ${mins.map(x=>x.ora).join(', ')} MER ABBIGLIAMENTO a 0 solo questa settimana; altri problemi invariati (${s4.gen} generali)`);
 a.deepEqual(errors,[],'nessun errore JavaScript');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
