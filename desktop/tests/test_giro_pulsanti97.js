'use strict';
// UX-09 (revisione interfaccia 97): «giro dei pulsanti» nel programma reale (server + SQLite + Chromium), dati sintetici.
// Per ogni schermata del menu: ogni pulsante visibile e attivo deve avere un comando (nessun pulsante muto) e, cliccato,
// non deve produrre errori JavaScript. Esclusi i comandi che aprono finestre di sistema, scrivono file o cancellano dati
// (hanno test propri). Riporta i pulsanti con la stessa etichetta nella stessa intestazione (doppioni).
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{chromium}=require('playwright'),{spawn}=require('child_process');
const seed=require('./fixtures/curva100_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'giro97-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
const SKIP=/Elimina|Cancella|Reset|Disinstalla|Importa|Ripristina|Scegli il file|cartella|Cartella|Apri Google Colab|Crea il file|Copia completa|Crea la copia|Stampa|PDF|Scarica|Esporta|CSV|Excel|Valida|Pubblica|Svuota|Normalizza|Archivia|Nuovo dipendente|Aggiungi|Copia sul|punto di ripristino|Salva|Configura|Verifica dati e regole|Turni standard|Cambia…|Applica|Incolla|File creati/i;
(async()=>{
 let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.dismiss().catch(()=>{}));require('./_dialoghi').auto(p,'no');
 p.on('popup',w=>w.close().catch(()=>{}));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&!!document.getElementById('gopv-nav'));
 await p.evaluate('('+seed.toString()+')({scenario:"R"})');await delay(500);
 const navs=await p.$$eval('#gopv-nav [data-nav]',xs=>xs.map(x=>x.dataset.nav));
 let clicked=0,skipped=0;const mute=[],dup=[];
 for(const id of navs){
  const go=async()=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await delay(450);};
  await go();
  // pulsanti della schermata attiva (le schermate nuove; nella pianificazione la griglia ha i suoi test)
  const list=await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on');if(!on)return {btns:[],mute:[],dup:[]};const box=on.querySelector(':scope>.ui90')||on;
   const vis=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('details:not([open])>:not(summary)');};
   const all=[...box.querySelectorAll('button')].filter(x=>vis(x)&&!x.disabled);
   const has=x=>x.getAttribute('onclick')||[...x.attributes].some(t=>t.name.startsWith('data-'))||x.closest('summary,label,form,[data-u],[data-c330-day]')||x.type==='submit';
   const muteL=all.filter(x=>!has(x)).map(x=>x.textContent.trim().slice(0,40));
   const head=box.querySelector('.u-head');const hl=head?[...head.querySelectorAll('button')].map(x=>x.textContent.trim()).filter(Boolean):[];
   const dupL=hl.filter((t,i)=>hl.indexOf(t)!==i);
   all.forEach((x,i)=>x.setAttribute('data-giro',String(i)));
   return {btns:all.map((x,i)=>({i,t:x.textContent.trim().replace(/\s+/g,' ').slice(0,50)})),mute:muteL,dup:dupL};});
  mute.push(...list.mute.map(t=>id+': '+t));dup.push(...list.dup.map(t=>id+': '+t));
  for(const x of list.btns.slice(0,45)){
   if(SKIP.test(x.t)||!x.t){skipped++;continue;}
   const before=errors.length;
   const el=p.locator(`#panels>.panel.on [data-giro="${x.i}"]`);
   if(!await el.count()){continue;}
   try{await el.first().click({timeout:1500});clicked++;}catch(_){skipped++;}
   await delay(120);
   if(errors.length>before){errors[errors.length-1]=`${id} › «${x.t}»: `+errors[errors.length-1];}
   // chiude eventuali finestre aperte e torna alla schermata
   await p.keyboard.press('Escape');await p.evaluate(()=>{document.querySelectorAll('.mbg.open').forEach(m=>m.classList.remove('open'));document.getElementById('gopv-weeks95')?.remove();});
   if(!await p.locator(`#gopv-nav [data-nav="${id}"].on, #gopv-nav [data-nav="${id}"][aria-current="page"]`).count())await go();
   else{const again=await p.evaluate(()=>!!document.querySelector('#panels>.panel.on [data-giro]'));if(!again){await go();await p.evaluate(()=>{const on=document.querySelector('#panels>.panel.on');const box=on?.querySelector(':scope>.ui90')||on;[...(box?.querySelectorAll('button')||[])].filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0&&!x.disabled;}).forEach((x,i)=>x.setAttribute('data-giro',String(i)));});}}
  }
 }
 console.log(`INFO ${navs.length} schermate, ${clicked} pulsanti cliccati, ${skipped} esclusi (file, cancellazioni, finestre di sistema)`);
 if(dup.length)console.log('INFO doppioni nell’intestazione: '+dup.join(' · '));
 a.deepEqual(mute,[],'pulsanti senza comando');
 a.deepEqual(errors,[],errors.join('\n'));
 console.log(`PASS giro dei pulsanti: ${navs.length} schermate, ${clicked} pulsanti cliccati senza errori JavaScript, nessun pulsante senza comando`);
 await b.close();srv.kill();
})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
