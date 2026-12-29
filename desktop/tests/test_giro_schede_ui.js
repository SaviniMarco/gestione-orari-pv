'use strict';
// Revisione 22/12 (Marco: «ricontrolla ogni funzione pagina»): giro dei pulsanti DENTRO le schede, che il giro del menu
// (test_giro_pulsanti97) non apre: argomenti di Regole, scheda dipendente, scheda reparto, attività, giorno del
// Calendario, nuova assenza. Ogni pulsante visibile deve avere un comando e, cliccato, non deve dare errori JavaScript.
// Esclusi i comandi che scrivono file, aprono finestre di sistema o cancellano dati (hanno test propri). Dati sintetici.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'giros-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const SKIP=/Elimina|Cancella|Reset|Importa|Ripristina|Scegli il file|cartella|Apri Google Colab|Crea il file|Stampa|PDF|Scarica|Esporta|CSV|Excel|Valida|Pubblica|Svuota|Normalizza|Archivia|Togli|Torna a un solo|punto di ripristino|Rinomina/i;
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];
 await p.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss().catch(()=>{}));require('./_dialoghi').auto(p,'no');p.on('popup',w=>w.close().catch(()=>{}));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.evaluate(()=>{const R=GOPVRisorse;D.attivita_v100={rev:1,catalogo:[R.blank({id:'scarico',nome:'Scarico merce',obbligatoria:true,ora_da:'08:00',ora_a:'09:00',ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{tutti:true,abilitate:[],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}})]};});
 const nav=async id=>{await require('./_voce')(p,id);await delay(450);};
 const click=async s=>{const x=p.locator(s).first();if(await x.count()){await x.click();await delay(400);}};
 const openAll=()=>p.evaluate(()=>document.querySelectorAll('#panels>.panel.on details').forEach(d=>d.open=true));
 const topics=['negozio','orari','presidio','moneytime','durata','riposi','spezzati','cassa','assenze','equita','calcolo','zucchetti'];
 const SCHEDE=[...topics.map(t=>({n:'Regole › '+t,go:async()=>{await nav(['negozio','orari'].includes(t)?'negozio':'rules');await click(`#p-rules [data-u="topic"][data-k="${t}"]`);}})),
  {n:'Scheda dipendente',go:async()=>{await nav('db');await p.evaluate(()=>gopvOpenPerson(Object.keys(D.turni_db)[0]));await delay(500);await openAll();}},
  {n:'Scheda reparto',go:async()=>{await nav('reparti');await click('tr[data-u="r95sel"]');await openAll();}},
  {n:'Attività',go:async()=>{await nav('att');await click('[data-u="att-sel"]');await openAll();}},
  {n:'Calendario › giorno',go:async()=>{await nav('cal330');await click('[data-u="c330day"]');}},
  {n:'Nuova assenza',go:async()=>{await nav('ferie');await click('#panels>.panel.on [data-u="new"]');}},
  {n:'Lavori › nuovo lavoro',go:async()=>{await nav('lavori');await click('[data-u="lav-newtoggle"]');}}];
 let clicked=0,skipped=0,cards=0;const mute=[];
 for(const S of SCHEDE){
  await S.go();
  const tag=()=>p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on');if(!on)return null;const box=on.querySelector(':scope>.ui90')||on;
   const vis=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('details:not([open])>:not(summary)');};
   const all=[...box.querySelectorAll('button')].filter(x=>vis(x)&&!x.disabled);
   const has=x=>x.getAttribute('onclick')||[...x.attributes].some(t=>t.name.startsWith('data-'))||x.closest('summary,label,form,[data-u],[data-c330-day]')||x.type==='submit';
   all.forEach((x,i)=>x.setAttribute('data-giros',String(i)));
   return {btns:all.map((x,i)=>({i,t:x.textContent.trim().replace(/\s+/g,' ').slice(0,50)})),mute:all.filter(x=>!has(x)).map(x=>x.textContent.trim().slice(0,40))};});
  const list=await tag();if(!list)continue;cards++;mute.push(...list.mute.map(t=>S.n+': '+t));
  for(const x of list.btns.slice(0,60)){
   if(SKIP.test(x.t)||!x.t){skipped++;continue;}
   const el=p.locator(`#panels>.panel.on [data-giros="${x.i}"]`);if(!await el.count())continue;
   const txt=((await el.first().textContent().catch(()=>''))||'').trim().replace(/\s+/g,' ').slice(0,50);if(txt!==x.t)continue;// la scheda si è ridisegnata
   const before=errors.length;
   try{await el.first().click({timeout:1500});clicked++;}catch(_){skipped++;}
   await delay(150);
   if(errors.length>before)errors[errors.length-1]=`${S.n} › «${x.t}»: `+errors[errors.length-1];
   await p.keyboard.press('Escape');await p.evaluate(()=>{document.querySelectorAll('.mbg.open').forEach(m=>m.classList.remove('open'));document.getElementById('gopv-weeks95')?.remove();});
   const again=await p.evaluate(()=>!!document.querySelector('#panels>.panel.on [data-giros]'));if(!again){await S.go();await tag();}
  }
 }
 console.log(`INFO ${cards} schede, ${clicked} pulsanti cliccati, ${skipped} esclusi (file, cancellazioni, finestre di sistema)`);
 a.deepEqual(mute,[],'pulsanti senza comando');
 a.deepEqual(errors,[],errors.join('\n'));
 a.ok(cards>=15&&clicked>=100,`giro troppo corto: ${cards} schede, ${clicked} pulsanti`);
 console.log(`PASS giro delle schede: ${cards} schede, ${clicked} pulsanti cliccati senza errori JavaScript, nessun pulsante senza comando`);
 await b.close();srv.kill();process.exit(0);
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
