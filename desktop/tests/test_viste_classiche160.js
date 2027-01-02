'use strict';
// T-160 / D-160: viste classiche rimosse. Verifica che non siano più raggiungibili e che le funzioni che offrivano solo loro
// siano nella nuova interfaccia (inventario in docs/VISTE_CLASSICHE.md). Solo dati sintetici (fixtures/ui90_seed.js).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'vc160-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:768}});
 // Preferenze di una versione precedente: vista classica attiva su due schermate e barra precedente.
 await ctx.addInitScript(()=>{if(!sessionStorage.getItem('vc160')){sessionStorage.setItem('vc160','1');localStorage.setItem('gopv90-classic-planning','1');localStorage.setItem('gopv90-classic-productivity','1');localStorage.setItem('gopv91-topbar-classic','1');}});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss());require('./_dialoghi').auto(p,'no');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVWeek);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const nav=async id=>{await require('./_voce')(p,id);await p.locator('#panels>.panel.on>.ui90').waitFor();};

 // 1. Nessuna vista classica raggiungibile, preferenze vecchie cancellate, barra nuova sempre attiva.
 const prefs=await p.evaluate(()=>['gopv90-classic-planning','gopv90-classic-productivity','gopv91-topbar-classic'].map(k=>localStorage.getItem(k)));
 a.deepEqual(prefs,[null,null,null],'preferenze della vista classica rimosse');
 a.equal(await p.evaluate(()=>document.body.classList.contains('gopv-top91')&&!document.getElementById('gopv-top-back')),true,'barra nuova sempre attiva');
 for(const id of ['db','rules','prod','ferie','planning','colab','controls','report']){await nav(id);
  const r=await p.evaluate(()=>({classic:[...document.querySelectorAll('button,a')].filter(x=>x.offsetParent&&/vista classica|versione precedente/i.test(x.textContent)).length,
   bar:!!document.querySelector('.ui90-classic-bar'),legacy:[...document.querySelectorAll('#panels>.panel.on>:not(.ui90)')].some(e=>e.offsetParent&&!document.querySelector('#panels>.panel.on').classList.contains('ui90-wrap')),
   flag:GOPVUI.classic('planning')}));
  a.deepEqual(r,{classic:0,bar:false,legacy:false,flag:false},'schermata '+id);}
 console.log('PASS viste classiche: nessun pulsante, nessuna barra, preferenze vecchie cancellate, 8 sezioni solo nella nuova interfaccia');

 // 2. Vista giorno: + Vincolo, Stampa giorno, nota e reparto del giorno (prima colonne NOTE/reparto della griglia classica).
 await p.evaluate(()=>gopvShowDay('LUN'));await p.locator('#p-LUN .u-gantt').waitFor();
 const fns=await p.evaluate(()=>[...document.querySelectorAll('#p-LUN .u-gh [data-u="go"]')].map(x=>JSON.parse(x.dataset.args)[0]));
 a.deepEqual(fns,['apriNuovaRichiesta','stampaSingoloGiorno']);a.equal(await p.evaluate(()=>typeof stampaSingoloGiorno==='function'&&typeof apriNuovaRichiesta==='function'),true);
 const who=await p.evaluate(()=>D.entries.LUN.find(r=>r.dipendente&&GOPVHours.rowMinutes(r)>0).dipendente);
 await p.locator(`#p-LUN [data-u="info"][data-k="${who}|LUN"]`).click();
 await p.locator('#p-LUN [data-pinfo="note"]').fill('Inventario scarpe');await p.locator('#p-LUN [data-pinfo="note"]').press('Tab');
 const other=await p.evaluate(n=>D.gruppi_presidio.map(g=>g.nome).find(g=>g!==D.turni_db[n].gruppo_presidio),who);
 await p.locator('#p-LUN [data-pinfo="dept"]').selectOption(other);await delay(200);
 const row=await p.evaluate(n=>{const r=D.entries.LUN.find(x=>x.dipendente===n);return {note:r.note,dept:r.dept,grp:D.turni_db[n].gruppo_presidio};},who);
 a.equal(row.note,'Inventario scarpe');a.equal(row.dept,other);a.notEqual(row.grp,other,'il reparto principale non cambia');
 a.match(await p.locator(`#p-LUN .u-tl[data-key="tl|${who}"] .nm`).innerText(),new RegExp(other));
 console.log(`PASS vista giorno: + Vincolo e Stampa giorno, nota e reparto del giorno salvati sulla riga (${who} → ${other} solo lunedì)`);

 // 3. Ferie e assenze: strumenti del calendario e ore di assenza mese/anno (prima solo «Vista dipendente» classica).
 await p.evaluate(()=>{const y=(D.ferie_annuali=D.ferie_annuali||{})['2026']=D.ferie_annuali['2026']||{};y['VERDI SARA']={...(y['VERDI SARA']||{}),'2026-12-09':{tipo:'ferie',stato:'approvato'}};delete y['VERDI SARA']['2026-12-09'].ore;setMod();});
 await nav('ferie');
 const tools=await p.evaluate(()=>[...document.querySelectorAll('#p-ferie .u-tools-m [data-u="go"]')].map(x=>JSON.parse(x.dataset.args)[0]).filter(f=>f.startsWith('_v62')));
 a.deepEqual(tools,['_v62CheckCalendario','_v62SyncCalendario','_v62BackupCalendario','_v62ExportRotazioni']);
 a.equal(await p.evaluate(t=>t.every(f=>typeof window[f]==='function'),tools),true);
 const ore=await p.evaluate(()=>{const tr=[...document.querySelectorAll('#u-cal tbody tr')].find(r=>r.querySelector('th').textContent==='VERDI SARA');const c=[...tr.querySelectorAll('td.n')];return c.map(x=>x.textContent);});
 const days=await p.evaluate(()=>Object.values(D.ferie_annuali['2026']['VERDI SARA']).filter(e=>e&&e.stato!=='respinto').length);
 // Colonne: giorni, ferie, permessi, totale mese, totale anno. D-437: una giornata vale contratto ÷ giorni di lavoro (40 h su 5 giorni = 8 h), come nelle ore dovute; prima la pagina divideva per 7.
 const exp=require('../app/hours.js').ore(days*40/5);
 a.equal(ore[1],exp,`${days} giorni di ferie con contratto 40 h = ${exp} h`);a.equal(ore[2],'','nessun permesso');a.equal(ore[3],exp,'totale mese');a.equal(ore[4],exp,'totale anno');
 console.log('PASS ferie e calendario: 4 strumenti del calendario collegati, ore di assenza mese/anno (40 h ÷ 5 giorni di lavoro)');

 // 4. Regole › Negozio (punto 30): dati negozio e tempo pieno con spiegazione; Impostazioni apre questa scheda.
 await p.evaluate(()=>gopvOpenStore());/* P1-7: voce di menu tolta, stessa schermata */await p.locator('#p-rules #u-ft-rule').waitFor();
 a.match(await p.locator('#p-rules #u-ft-rule').innerText(),/FTE = ore di contratto ÷ ore di un tempo pieno/);
 a.match(await p.locator('#p-rules #u-ft-rule').innerText(),/settimane passate non vengono ricalcolate/);
 await p.locator('#p-rules [data-store="nome_pv"]').fill('');await p.locator('#p-rules [data-store="nome_pv"]').press('Tab');
 a.equal(await p.evaluate(()=>D.nome_pv),'PV Demo','nome obbligatorio: vuoto rifiutato');
 await p.locator('#p-rules [data-store="patrono_data"]').fill('06-24');await p.locator('#p-rules [data-store="patrono_data"]').press('Tab');await delay(150);
 a.equal(await p.evaluate(()=>D.patrono_data),'06-24');
 await nav('db');a.equal(await p.locator('#p-db [data-store]').count(),0,'dati del negozio in un solo punto');
 console.log('PASS impostazioni del negozio: tempo pieno spiegato e protetto, nome obbligatorio, patrono salvato, un solo punto di modifica');

 // 5. Regole › Causali (prima solo nella vista classica dell'anagrafica).
 await nav('rules');await p.locator('#p-rules [data-u="topic"][data-k="causali"]').click();
 const cau=await p.evaluate(()=>({rows:document.querySelectorAll('#p-rules .u-topic-ed tbody tr[data-key^="cg|"]').length,n:D.causali.length,week:document.querySelectorAll('#p-rules .u-topic-ed tbody tr[data-key^="cw|"]').length,nw:(D.causali_week||[]).length,
  fns:[...new Set([...document.querySelectorAll('#p-rules .u-topic-ed [data-u="go"]')].map(x=>JSON.parse(x.dataset.args)[0]))].filter(f=>typeof window[f]!=='function')}));
 a.equal(cau.rows,cau.n);a.equal(cau.week,cau.nw);a.deepEqual(cau.fns,[],'ogni pulsante chiama una funzione esistente');
 await p.locator('#p-rules .u-topic-ed').getByRole('button',{name:'Nuova causale',exact:true}).click();await p.locator('.mbg.open').waitFor();
 a.equal(await p.locator('.mbg.open').count(),1,'finestra della causale aperta');await p.evaluate(()=>document.querySelector('.mbg.open')?.remove());
 console.log(`PASS causali: ${cau.n} giornaliere e ${cau.nw} settimanali con modifica ed eliminazione`);

 // 6. Reparti: opzioni avanzate (continuità, prestiti, priorità) prima solo nella tabella classica.
 await p.evaluate(()=>gopvShowReparti());await p.locator('#p-rep393 [data-u="r95sel"][data-k="0"]').click();await p.locator('#p-rep393 .r393-colab summary').click();/* D-393 */
 await p.locator('#p-rep393 [data-r95advn^="0|priorita|"]').fill('7');await p.locator('#p-rep393 [data-r95advn^="0|priorita|"]').press('Tab');
 await p.locator('#p-rep393 [data-r95advn^="0|min_blocco_reparto_min|"]').fill('4,5');await p.locator('#p-rep393 [data-r95advn^="0|min_blocco_reparto_min|"]').press('Tab');
 await p.locator('#p-rep393 [data-r95advn^="0|max_persone_tollerate_giorno|"]').fill('99');await p.locator('#p-rep393 [data-r95advn^="0|max_persone_tollerate_giorno|"]').press('Tab');
 await p.locator('#p-rep393 [data-r95adv="0|consenti_fallback_reparti"]').uncheck();await delay(200);
 const g0=await p.evaluate(()=>{const g=D.gruppi_presidio[0];return [g.priorita,g.min_blocco_reparto_min,g.max_persone_tollerate_giorno??3,g.consenti_fallback_reparti];});
 a.deepEqual(g0,[7,270,3,false],'priorità 7, blocco 4,5 h = 270 min, 99 rifiutato, prestiti spenti');
 a.equal(await p.locator('#p-rep393 .r393-colab').evaluate(x=>x.open),true,'il pannello resta aperto dopo il salvataggio');
 console.log('PASS reparti: opzioni avanzate salvate (priorità, blocco minimo, prestiti), valore fuori scala rifiutato');

 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
