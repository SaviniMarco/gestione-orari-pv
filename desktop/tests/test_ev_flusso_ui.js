'use strict';
// EV-28 nel programma reale, dati sintetici: barra unica del flusso (Configura → … → Consuntiva) in Pianificazione,
// Genera con Colab e Verifica e pubblica; passo corrente dalla fase della settimana; clic = schermata giusta; nessuno
// scorrimento orizzontale a 1366×768, 1536×864, 1920×1080, 1024×768 e 390×844; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'flu-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-08'},stdio:'ignore'});
const SHOTS=process.env.GOPV_SHOTS||'';
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVFlusso);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 const nav=async id=>{await require('./_voce')(p,id);await p.locator('#panels>.panel.on .f100').waitFor();};
 await nav('planning');
 // D-449: cinque passi della settimana; i 7 passi interni restano (current) e si raggruppano.
 const steps=await p.locator('#panels>.panel.on .f100 li .t').allInnerTexts();a.deepEqual(steps.map(s=>s.trim()),['Giorni e orari','Assenze e lavori','Ore e copertura','Crea l’orario','Controlla e pubblica']);
 a.equal(await p.locator('#panels>.panel.on .f100').getAttribute('data-f100-fase'),await p.evaluate(()=>GOPVFlusso.passo(D,GOPVFlusso.current(D,GOPVWeeks.phase(D)))),'fase dalla fase della settimana');
 a.doesNotMatch(await p.locator('#panels>.panel.on .f100').innerText(),/\b[A-G] · /,'nessuna lettera A–G');
 const cur=await p.locator('#panels>.panel.on .f100').getAttribute('data-f100');const ph=await p.evaluate(()=>GOPVWeeks.phase(D).code);
 a.equal(cur,await p.evaluate(c=>GOPVFlusso.current(D,c),ph),'passo dalla fase della settimana');
 console.log(`PASS barra delle fasi in Pianificazione: 5 passi, passo interno «${cur}» (fase ${ph})`);
 const h1=async(t)=>p.waitForFunction(t=>(document.querySelector('#panels>.panel.on h1')?.textContent||'').includes(t),t,{timeout:8000}).catch(async()=>{throw new Error(t+' ≠ '+await p.evaluate(()=>document.querySelector('#panels>.panel.on h1')?.textContent));});
 for(const t of steps.map(x=>x.trim())){await p.locator('#panels>.panel.on .f100 li button',{hasText:t}).click();await h1(t==='Controlla e pubblica'?'Pianificazione turni':t);}
 // le pagine dello stesso passo sono schede sotto la barra
 await p.locator('#panels>.panel.on .f100-pag button',{hasText:'Verifica e pubblica'}).click();await h1('Verifica e pubblica');
 await p.locator('#panels>.panel.on .f100-pag button',{hasText:'Pianificazione turni'}).click();await h1('Pianificazione turni');
 // «Avanti» porta al passo dopo e lo ricorda solo per questa settimana
 await p.evaluate(()=>gopvShowGiorni());await p.locator('#p-giorni449 [data-s449-avanti]').click();await h1('Assenze e lavori');
 a.equal(await p.evaluate(()=>D.passi_v449[D.week_start]),1);
 console.log('PASS clic sui cinque passi, schede del passo e «Avanti»');
 a.equal(await p.evaluate(()=>GOPVFlusso.current({entries:{}},'G')==='pubblica'||GOPVFlusso.current({entries:{}},'G')==='consuntiva'),true);
 a.equal(await p.evaluate(()=>GOPVFlusso.current({},'E')),'correggi');a.equal(await p.evaluate(()=>GOPVFlusso.current({},'D')),'verifica');a.equal(await p.evaluate(()=>GOPVFlusso.current({},'C')),'configura');
 for(const [w,h] of [[1366,768],[1536,864],[1920,1080],[1024,768],[390,844]]){await p.setViewportSize({width:w,height:h});
  for(const [id,fn] of [['planning',()=>v68ShowPlanning('LUN')],['colab',()=>v68ShowFinal('colab')],['controls',()=>v68ShowFinal('controls')],['giorni',()=>gopvShowGiorni()],['copertura',()=>gopvShowCopertura()],['lavori',()=>gopvShowLavori()]]){await p.evaluate(fn);await p.locator('#panels>.panel.on .f100').waitFor();await delay(120);const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   a.ok(over<=1,`${w}×${h} ${id}: ${over}px di scorrimento orizzontale`);}
  if(SHOTS&&(w===1366||w===390))await p.screenshot({path:path.join(SHOTS,`flusso_${w}.png`)});
  console.log(`PASS ${w}×${h}: barra visibile in tutte le pagine dei passi senza scorrimento orizzontale`);}
 a.deepEqual(errors,[],'nessun errore JavaScript');console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
