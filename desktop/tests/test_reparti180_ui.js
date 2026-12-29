'use strict';
// BUG-180 / T-180 / T-182 nel programma reale (server desktop + Chromium), solo dati sintetici:
// 1) «Elimina reparto» sempre disponibile, anche con persone assegnate: chiede dove spostarle, toglie l'abilitazione,
//    sposta i turni già scritti, cancella le fasce; 2) «Le ore bastano per i minimi?»: tabella per reparto (richieste,
//    coperte al massimo, mancano, %), fasce scoperte e le due strade; «Accetta il N%» salva la soglia e il file per Colab
//    porta modalita_v95 'soft' + copertura_min_pct_v96; 3) menu: icone monocromatiche, «Apri archivio dati…» con conferma
//    (Annulla = nessun file aperto), finestra Backup senza «Scheduler»; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r180-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[],dialogs=[];p.on('pageerror',e=>errors.push(e.message));
 let answer=true;p.on('dialog',d=>{dialogs.push(d.message());answer?d.accept():d.dismiss();});require('./_dialoghi').auto(p,m=>{dialogs.push(m);return answer;});
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPV95Presidi);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const R='#p-rep393 .ui90 ';// D-393
 // D-393: le scelte di Colab sono nel riquadro «3. Come la tratta Colab» (chiuso): si apre come farebbe la persona.
 const click=async sel=>{const l=p.locator(R+sel).first();await l.evaluate(e=>{let d=(e.tagName==='SUMMARY'?e.parentElement.parentElement:e).closest('details');while(d){if(!d.open)d.querySelector(':scope>summary').click();d=d.parentElement?.closest('details');}});await l.click();await delay(250);};
 await p.locator('#gopv-nav [data-nav="reparti"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();

 // 1. Elimina reparto con persone assegnate
 await p.evaluate(()=>{D.turni_db['VERDI SARA'].reparti_abilitati=['CALZATURE'];});await delay(200);
 await click('tr[data-u="r95sel"]:nth-of-type(2)');
 const del=p.locator(R+'[data-u="r95pop"][data-k="del"]');a.equal(await del.isDisabled(),false,'pulsante attivo anche con persone assegnate');
 await del.click();await delay(250);
 const txt=await p.locator(R+'.r95-pop[role="dialog"]').innerText();
 a.match(txt,/3 persone hanno CALZATURE come reparto principale/);a.match(txt,/abilitata a coprirlo/);a.match(txt,/fasce di presidio di CALZATURE vengono cancellate/);
 await p.locator(R+'#r95delto').selectOption('ATTREZZI');await click('[data-u="r95del"]');
 const st=await p.evaluate(()=>({g:D.gruppi_presidio.map(g=>g.nome),bianchi:D.turni_db['BIANCHI LUCA'].gruppo_presidio,verdi:D.turni_db['VERDI SARA'].reparti_abilitati,
  rows:['LUN','MAR','MER','GIO','VEN','SAB','DOM'].flatMap(d=>D.entries[d]).filter(r=>String(r._grp||r.dept||'').toUpperCase()==='CALZATURE').length,
  bianchiRow:D.entries.LUN.find(r=>r.dipendente==='BIANCHI LUCA')}));
 a.deepEqual(st.g,['CASSE','ABBIGLIAMENTO','ATTREZZI']);a.equal(st.bianchi,'ATTREZZI');a.deepEqual(st.verdi,[]);a.equal(st.rows,0,'nessuna riga resta su CALZATURE');
 a.ok(st.bianchiRow&&st.bianchiRow.e1,'il turno già scritto resta alla persona');
 console.log('PASS elimina reparto: attivo con 3 persone, spiega fasce/abilitazioni/turni, persone in ATTREZZI, abilitazione tolta, turni conservati');

 // 2. Le ore bastano? (CASSE con minimo 3 su tutto l'orario: non bastano)
 await p.evaluate(()=>{const g=D.gruppi_presidio[0];GOPV95Presidi.ensure(g);g.presidio_v95.fasce.FERIALI=[{dal:'',al:'',min:3,des:3}];g.presidio_v95.fasce.SAB=[{dal:'',al:'',min:3,des:3}];GOPVUI.rerender();});
 await click('tr[data-u="r95sel"]:nth-of-type(1)');a.match(await p.locator(R+'.r95-pane').innerText(),/quante ne vorresti quando le ore bastano/,'spiegazione obbligatorie/preferibili/se avanzano ore');
 await click('[data-u="r95check"]');await p.locator(R+'.r95-pane table.u-tab >> text=Coperte max').waitFor();
 const pane=await p.locator(R+'.r95-pane').innerText();
 a.match(pane,/CASSE\s+\d+ h\s+\d+ h\s+\d+ h\s+\d+%\s+100%\s+✗ mancano/);a.match(pane,/Due strade/);a.match(pane,/Fasce in cui il minimo non si può coprire/);
 const sug=await p.locator(R+'[data-u="r95accept"]').innerText();const pct=+sug.match(/(\d+)%/)[1];a.ok(pct>=50&&pct<100);
 console.log('PASS le ore bastano?: tabella per reparto con richieste/coperte/mancano/%, fasce scoperte, due strade, suggerito «'+sug+'»');
 await click('[data-u="r95accept"]');
 const after=await p.evaluate(()=>({pct:D.gruppi_presidio[0].presidio_v95.copertura_pct,pay:GOPV92Coverage.dryRunPayload().payload.gruppi_presidio.find(g=>g.nome==='CASSE')}));
 a.equal(after.pct,undefined);a.equal(after.pay.modalita_v95,'soft');a.deepEqual([after.pay.fasce_v95.LUN[0].pct_min,after.pay.fasce_v95.LUN[0].obl],[pct,0]);
 a.match(await p.locator(R+'tr[data-u="r95sel"]:nth-of-type(1)').innerText(),new RegExp(pct+'%'));
 await p.locator(R+'[data-r95f="0|0|rmin"]').selectOption('100');await delay(300);
 a.deepEqual(await p.evaluate(()=>{const f=D.gruppi_presidio[0].presidio_v95.fasce.FERIALI[0];return [f.obl,f.mp];}),[3,undefined],'«fisso» toglie la percentuale');
 console.log(`PASS copertura accettata: ${pct}% salvato, file per Colab con minimo flessibile + quota ${pct}% per fascia; «fisso» la toglie`);

 // 3. Menu
 const icons=await p.$$eval('#gopv-nav .item .ico',xs=>xs.map(x=>x.textContent));
 a.ok(icons.every(t=>!/\p{Extended_Pictographic}/u.test(t)||t==='⚙'||t==='↗'||t==='⌂'||t==='✓'),icons.join(' '));
 a.ok(!icons.some(t=>/[👥📊📅📈💾⚡]/u.test(t)),'nessuna emoji a colori');
 // UX-20: l'importazione dei vecchi archivi è dentro Backup e ripristino («Importa da una versione precedente»), non più nel menu.
 a.equal(await p.locator('#gopv-nav [data-nav="import"]').count(),0);
 answer=false;const n0=dialogs.length;
 const chose=await p.evaluate(()=>{let clicked=false;const f=document.getElementById('fin'),o=f.click;f.click=()=>{clicked=true;};const r=GOPVShell.importArchive();f.click=o;return {r,clicked};});
 a.deepEqual(chose,{r:false,clicked:false},'Annulla: nessun file aperto');a.match(dialogs[n0],/SOSTITUISCE tutti i dati/);a.match(dialogs[n0],/backup automatico/);
 answer=true;
 console.log('PASS menu: icone monocromatiche, importazione dei vecchi archivi (Backup e ripristino) spiega che sostituisce i dati e chiede conferma');
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
