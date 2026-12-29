'use strict';
// Fase 12 · Regole e presidi › Reparti nel programma reale (server desktop + Chromium), solo dati sintetici.
// Migrazione automatica dai campi storici, fasce con obbligatorie/preferibili/se avanzano ore (D-395), orari a tendina,
// controlli sugli orari (sovrapposizioni), «Aggiungi fascia» che continua o divide l'ultima, presidio commerciale, giorno feriale diverso, festivi (8 dicembre 2026),
// copia tra giorni e tra reparti, persone abilitate, file per Colab (fasce_v95) e nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'r95-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPV95Presidi);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');
 // reparto storico con fascia oraria e target: deve migrare senza perdite
 await p.evaluate(()=>{const g=D.gruppi_presidio.find(x=>x.nome==='ATTREZZI');Object.assign(g,{min_persone:1,ore_dal:'10:00',ore_al:'13:00',target_persone:2});});
 await delay(300);
 const R='#p-rep393 .ui90 ';// D-393: pagina propria (menu Persone)
 const nav=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await p.locator('#panels>.panel.on>.ui90').waitFor();};
 const st=()=>p.evaluate(()=>JSON.parse(JSON.stringify(D.gruppi_presidio)));
 const fill=async(sel,v)=>{const x=p.locator(R+sel);await x.fill(v);await x.press('Tab');await delay(120);};
 // D-393: le scelte di Colab sono nel riquadro «3. Come la tratta Colab» (chiuso): si apre come farebbe la persona.
 const sel=async(s0,v)=>{await p.locator(R+s0).selectOption(v);await delay(150);};
 const click=async sel=>{const l=p.locator(R+sel).first();await l.evaluate(e=>{let d=(e.tagName==='SUMMARY'?e.parentElement.parentElement:e).closest('details');while(d){if(!d.open)d.querySelector(':scope>summary').click();d=d.parentElement?.closest('details');}});await l.click();await delay(150);};
 const errText=()=>p.locator(R+'[data-err="r95"]').innerText();

 // 1. Schermata: elenco reparti + pannello; migrazione automatica.
 await nav('reparti');
 a.equal(await p.locator(R+'tr[data-u="r95sel"]').count(),4,'una riga per reparto nel quadro');
 a.equal(await p.locator(R+'#u-groups').count(),0,'la tabella a 10 colonne non c’è più');
 let G=await st();
 a.deepEqual(G[0].presidio_v95.fasce.FERIALI,[{dal:'',al:'',min:1,des:1,obl:1}],'minimo storico 1 obbligatorio su tutto l’orario (D-395)');
 const att=G.find(g=>g.nome==='ATTREZZI').presidio_v95.fasce.FERIALI;
 a.deepEqual(att,[{dal:'',al:'10:00',min:0,des:2,obl:0},{dal:'10:00',al:'13:00',min:1,des:2,obl:1},{dal:'13:00',al:'',min:0,des:2,obl:0}],'Dalle/Alle e target storici conservati');
 a.equal(G[0].min_persone,1,'i campi storici restano salvati');
 console.log('PASS schermata: elenco di 4 reparti + pannello; migrazione: minimo, Dalle/Alle e target storici conservati');

 // 2. Fasce: orari a tendina, tre numeri che restano in ordine, aggiunta rapida, controllo sovrapposizioni.
 a.equal(await p.locator(R+'select[data-r95f="0|0|al"]').count(),1,'«Alle» a tendina');
 await sel('[data-r95f="0|0|al"]','14:00');await fill('[data-r95f="0|0|min"]','2');
 await click('[data-u="r95addf"]');await fill('[data-r95f="0|1|des"]','3');
 G=await st();a.deepEqual(G[0].presidio_v95.fasce.FERIALI,[{dal:'',al:'14:00',min:2,des:2,obl:1},{dal:'14:00',al:'15:00',min:2,des:3,obl:1}],'la nuova fascia parte dalle 14, dura un’ora e copia i numeri');
 await fill('[data-r95f="0|1|obl"]','3');G=await st();a.deepEqual(G[0].presidio_v95.fasce.FERIALI[1],{dal:'14:00',al:'15:00',min:3,des:3,obl:3},'obbligatorie 3: preferibili e «se avanzano» salgono');
 await fill('[data-r95f="0|1|des"]','1');G=await st();a.deepEqual(G[0].presidio_v95.fasce.FERIALI[1],{dal:'14:00',al:'15:00',min:1,des:1,obl:1},'«se avanzano» 1: le altre scendono');
 await fill('[data-r95f="0|1|des"]','3');
 await sel('[data-r95f="0|1|dal"]','13:00');
 a.match(await errText(),/si sovrappongono/);G=await st();a.equal(G[0].presidio_v95.fasce.FERIALI[1].dal,'14:00','fascia sovrapposta non salvata');
 await sel('[data-r95f="0|1|dal"]','14:00');await fill('[data-r95f="0|1|min"]','x');a.match(await errText(),/numero intero/);
 await fill('[data-r95f="0|1|min"]','1');
 await sel('[data-r95f="0|1|al"]','');await click('[data-u="r95addf"]');
 G=await st();a.deepEqual(G[0].presidio_v95.fasce.FERIALI.slice(1),[{dal:'14:00',al:'15:00',min:1,des:3,obl:1},{dal:'15:00',al:'',min:1,des:3,obl:1}],'ultima fascia fino alla chiusura: «Aggiungi fascia» la divide');
 await click('[data-u="r95delf"][data-k="0|2"]');await sel('[data-r95f="0|1|al"]','15:00');
 G=await st();a.deepEqual(G[0].presidio_v95.fasce.FERIALI,[{dal:'',al:'14:00',min:2,des:2,obl:1},{dal:'14:00',al:'15:00',min:1,des:3,obl:1}]);
 console.log('PASS fasce: tendine, obbligatorie ≤ preferibili ≤ se avanzano ore, aggiunta che continua o divide; sovrapposizione e valore non numerico rifiutati');

 // 3. Opzioni del reparto.
 a.equal(await p.locator(R+'[data-u="r95set"][data-k^="0|modalita|"]').count(),0,'D-395: niente più obbligatorio/preferibile per tutto il reparto');
 await click('[data-u="r95set"][data-k="0|conta_commerciale|false"]');
 G=await st();a.equal(G[0].segue_curva_ingressi,false,'campo storico allineato');
 await click('[data-u="r95set"][data-k="0|conta_commerciale|true"]');
 console.log('PASS opzioni: obbligatorio/preferibile solo per fascia, presidio commerciale sì/no allineato al motore');

 // 4. Venerdì diverso, copia su sabato e domenica, festivi chiusi.
 await click('[data-u="r95day"][data-k="VEN"]');a.match(await p.locator(R+'.r95-pane').innerText(),/uguale agli altri feriali/);
 await fill('[data-r95f="0|1|des"]','4');G=await st();
 a.equal(G[0].presidio_v95.giorni.VEN[1].des,4);a.equal(G[0].presidio_v95.fasce.FERIALI[1].des,3,'gli altri feriali non cambiano');
 await click('[data-u="r95day"][data-k=""]');await click('[data-u="r95pop"][data-k="days"]');
 await p.locator(R+'[data-r95cp="SAB"]').check();await p.locator(R+'[data-r95cp="DOM"]').check();await click('[data-u="r95cpdays"]');
 G=await st();a.deepEqual(G[0].presidio_v95.fasce.SAB,G[0].presidio_v95.fasce.FERIALI);a.deepEqual(G[0].presidio_v95.fasce.DOM,G[0].presidio_v95.fasce.FERIALI);
 await click('[data-u="r95tab"][data-k="FESTIVI"]');await click('[data-u="r95set"][data-k="0|festivi|chiuso"]');
 G=await st();a.equal(G[0].presidio_v95.fasce.FESTIVI,'chiuso');
 a.match(await p.locator(R+'.r95-wk').innerText(),/Mar ★/,'8 dicembre segnato come festivo nella settimana');
 console.log('PASS giorni: venerdì con fasce proprie, copia su sabato e domenica, festivi «nessuna fascia», 8/12 segnato ★');

 // 5. Copia da un altro reparto e persone abilitate.
 await click('tr[data-u="r95sel"][data-k="1"]');await click('[data-u="r95pop"][data-k="rep"]');
 await p.locator(R+'#r95cprep').selectOption('0');await click('[data-u="r95cprep"]');
 G=await st();a.deepEqual(G[1].presidio_v95.fasce,G[0].presidio_v95.fasce);a.deepEqual(G[1].presidio_v95.giorni,G[0].presidio_v95.giorni);
 a.equal(G[1].presidio_v95.modalita,'','le opzioni del reparto non vengono copiate');
 await p.locator(R+'[data-r393add="1"]').selectOption('ROSSI ANNA');await delay(250);/* D-393: tendina «Aggiungi una persona» */
 a.deepEqual(await p.evaluate(()=>D.turni_db['ROSSI ANNA'].reparti_abilitati),['CALZATURE']);
 console.log('PASS copia: fasce di CASSE copiate su CALZATURE; ROSSI ANNA abilitata a CALZATURE dal pannello');

 // 6. File per Colab: fasce risolte sulle date reali, modalità del reparto, reparto non pianificato escluso.
 await click('tr[data-u="r95sel"][data-k="3"]');await click('.r393-colab summary');/* D-393: in «Come la tratta Colab» */await click('[data-u="r95set"][data-k="3|pianificato|false"]');
 const pay=await p.evaluate(()=>GOPV92Coverage.dryRunPayload().payload);
 a(pay,'file per Colab creato in prova');
 const cas=pay.gruppi_presidio.find(g=>g.nome==='CASSE');
 a.deepEqual(cas.fasce_v95.LUN,[{dal:'',al:'14:00',min:2,des:2,obl:1},{dal:'14:00',al:'15:00',min:1,des:3,obl:1}]);a.equal(cas.v395,true);
 a.deepEqual(cas.fasce_v95.MAR,[],'8 dicembre festivo: nessuna fascia');a.equal(cas.fasce_v95.VEN[1].des,4);
 a.deepEqual(cas.festivi_v95,['MAR']);a.equal(cas.modalita_v95,'soft');a.equal(cas.min,0);a.equal(cas.target,0,'«Righe» non diventa più target');
 a.equal(pay.gruppi_presidio.some(g=>g.nome==='ATTREZZI'),false,'reparto non pianificato fuori dal file');
 console.log('PASS file per Colab: fasce di ogni data (festivo compreso), venerdì proprio, modalità del reparto, nessun target nascosto da «Righe»');

 // 7. Vista classica che cambia la griglia storica: il reparto viene ricostruito da quella (vale l’ultima modifica).
 const re=await p.evaluate(()=>{const g=D.gruppi_presidio[2];g.presidio_ore_attivo=true;g.presidio_ore={LUN:{'10:00':2}};GOPV95Presidi.ensure(g);return [g.presidio_v95.fasce.FERIALI,g.presidio_v95.giorni.LUN];});
 a.deepEqual(re,[[],[{dal:'10:00',al:'11:00',min:2,des:2}]]);
 console.log('PASS vista classica: modifica della griglia storica ripresa nel nuovo modello');

 // 8. Larghezze del design system e nessun errore.
 for(const [w,h] of [[1024,768],[1920,1080]]){await p.setViewportSize({width:w,height:h});await delay(200);
  const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);a(over<=1,`${w}×${h}: ${over}px di scorrimento orizzontale`);}
 a.deepEqual(errors,[],errors.join(' / '));console.log('PASS 1024×768 e 1920×1080 senza scorrimento orizzontale, nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
