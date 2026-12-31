'use strict';
// D-445 (99.6.0): «Zone seguite insieme» in Regole e nomi per reparto in Pianificazione e in stampa. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js');
const delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
async function start(){const home=fs.mkdtempSync(path.join(os.tmpdir(),'zon-'));fs.mkdirSync(path.join(home,'Documents'));
 kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 for(let i=0;i<300;i++){await delay(100);try{return JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}throw Error('server non avviato');}
(async()=>{const inf=await start();const b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:768}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.dismiss());
 const go=async id=>{await require('./_voce')(p,id);await delay(900);};
 await p.goto('http://127.0.0.1:'+inf.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));
 const made=await p.evaluate('('+seed.toString()+')()');a.ok(!made.actErr?.length,'seed');await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();
 await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);
 const Rg='#panels>.panel.on [data-z445-box] ',zone=()=>p.evaluate(()=>D.scheduler_cfg.zone_insieme_v445||[]);
 const apri=async()=>{const d=p.locator('#panels>.panel.on [data-key="r452tutti"]');if(!await d.evaluate(e=>e.open)){await d.locator(':scope>summary').click();await delay(200);}};await go('reparti');await apri();await p.locator(Rg).waitFor();a.match(await p.locator(Rg).innerText(),/Nessun abbinamento/);
 const nomi=await p.evaluate(()=>{GOPV95Presidi.ensureAll(D);return D.gruppi_presidio.filter(g=>g.nome!=='CASSA'&&!g.escludi).slice(0,2).map(g=>g.nome);});
 await p.locator(Rg+'[data-u="r95zadd"]').click();await delay(400);a.match(await p.locator(Rg).innerText(),/Scegli i due reparti/);
 a.ok(!(await p.locator(Rg+'select').first().innerText()).includes('CASSA'),'la cassa non si può scegliere');
 await p.locator(Rg+'[data-z445="0|a"]').selectOption(nomi[0]);await delay(300);await p.locator(Rg+'[data-z445="0|b"]').selectOption(nomi[1]);await delay(300);
 const txt=async(k,v)=>{const x=p.locator(Rg+`[data-z445="0|${k}"]`);await x.fill(v);await x.press('Tab');await delay(300);};
 await txt('al','12');await txt('dal','xx');a.match(await p.locator(Rg+'[data-err="z445"]').innerText(),/Orario non valido/);await txt('dal','');
 await p.locator(Rg+'[data-z445="0|g|DOM"]').uncheck();await delay(300);
 let z=(await zone())[0];a.deepEqual([z.a,z.b,z.dal,z.al,z.giorni.length,z.persone],[nomi[0],nomi[1],'','12:00',6,1]);
 a.match(await p.locator(Rg).innerText(),/Possono farlo le \d+ persone|Nessuno è abilitato/);
 a.equal(await p.locator(Rg).evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);await p.locator(Rg).scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/s/z445a.png'}).catch(()=>{});
 // Marco 29/12: «è sparita la selezione dei reparti» — si sceglie dalla fila sopra la scheda e dalla tabella, e la scheda si vede
 const pan='#panels>.panel.on ',altro=await p.evaluate(()=>D.gruppi_presidio.length-1),nomeR=k=>p.evaluate(k=>D.gruppi_presidio[k].nome,k),aperto=()=>p.locator(pan+'[data-g$="|nome"]').inputValue();
 await p.locator(pan+`[data-u="r95sel"][data-k="${altro}"]`).click();await delay(400);a.equal(await aperto(),await nomeR(altro));
 a.ok(await p.evaluate(()=>{const q=s=>[...document.querySelectorAll('#panels>.panel.on '+s)][0].getBoundingClientRect().top;return q('.r95-pane')<q('[data-z445-box]');}),'la scheda sta prima di «Zone seguite insieme»');
 await p.locator(pan+'[data-u="r95sel"][data-k="0"]').click();await delay(400);a.equal(await aperto(),await nomeR(0));
 a.equal(await p.locator(pan+'.r95-pane').count(),1,'una scheda aperta per volta');await p.locator(pan+'[data-u="r95sel"][data-k="0"]').click();await delay(300);a.equal(await p.locator(pan+'.r95-pane').count(),0,'si richiude');await p.screenshot({path:'/tmp/s/rep.png'}).catch(()=>{});
 console.log('PASS scelta del reparto: «Altro» nella riga apre e chiude la scheda');
 console.log('PASS Regole: abbinamento scritto, controllato e salvato');
 // una persona del primo reparto abilitata al secondo, da sola il lunedì mattina
 const who=await p.evaluate(([A,B])=>{let n;GOPVUI.commit(D=>{D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto='hard';const up=x=>String(x||'').toUpperCase();n=Object.keys(D.turni_db).find(k=>up(D.turni_db[k].gruppo_presidio)===up(A)&&!D.turni_db[k].escluso_presidio);
   D.turni_db[n].reparti_abilitati=[A,B];for(const g of ['LUN'])D.entries[g]=[{dipendente:n,e1:'09:00',u1:'15:00',e2:'',u2:'',causale:''}];});return n;},nomi);
 a.deepEqual(await p.evaluate(()=>GOPV94Prepare.compute().payload.zone_insieme_v445.map(x=>[x.a,x.b,x.al])),[[nomi[0].toUpperCase(),nomi[1].toUpperCase(),'12:00']],'nel file per Colab');
 await p.evaluate(()=>gopvShowDay('LUN'));await delay(700);await p.getByRole('tab',{name:'Chi fa cosa'}).click();await delay(500);
 const t=p.locator('#panels>.panel.on [data-chice]');a.equal(await t.count(),1);const tx=(await t.innerText()).replace(/\u00a0/g,' ');a.ok(tx.includes(who+' *'),tx.slice(0,300));a.match(tx,/nessuno/);
 await t.scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/s/z445b.png'}).catch(()=>{});
 console.log('PASS Pianificazione: nomi per reparto, chi segue due zone con l’asterisco');
 await go('reparti');await apri();await p.locator(Rg+'[data-u="r95zdel"]').click();await delay(300);a.deepEqual(await zone(),[]);
 a.deepEqual(errs,[]);await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
