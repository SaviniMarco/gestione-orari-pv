'use strict';
// Percorso intero dei minimi (Ravenna 31/12): quello che si legge in «Ore e copertura» deve essere quello che arriva nel file per
// Colab, dalla settimana, da «Sempre» con sì / no / nessuna risposta, dopo salvataggio e riapertura. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const seed=require('./fixtures/ravenna_ux_seed.js'),delay=t=>new Promise(r=>setTimeout(r,t));const kids=[];process.on('exit',()=>kids.forEach(k=>{try{k.kill();}catch{}}));
const home=fs.mkdtempSync(path.join(os.tmpdir(),'per-'));fs.mkdirSync(path.join(home,'Documents'));
const files=d=>fs.existsSync(d)?fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(path.join(d,x.name)):[path.join(d,x.name)]):[];
(async()=>{kids.push(spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:home,LOCALAPPDATA:home,USERPROFILE:home,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'}));
 let inf;for(let i=0;i<300&&!inf;i++){await delay(100);try{inf=JSON.parse(fs.readFileSync(path.join(home,'GestioneOrariPV','server.json')));}catch{}}
 const b=await chromium.launch(),p=await b.newPage({viewport:{width:1366,height:768}}),errs=[];p.on('pageerror',e=>errs.push(e.message));require('./_dialoghi').auto(p,'si');
 const pronto=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>6000);};
 const go=async id=>{await require('./_voce')(p,id);await delay(700);};
 await p.goto('http://127.0.0.1:'+inf.port);await pronto();await p.evaluate('('+seed.toString()+')()');
 // come a Ravenna: orari scritti in chiaro, regole «se possibile», settimana con numeri suoi diversi dalla base
 await p.evaluate(()=>GOPVUI.commit(D=>{GOPV95Presidi.ensureAll(D);const f=(m,d,x='09:00',y='20:00',o=0)=>({dal:x,al:y,min:m,des:d,obl:o}),cl=GOPV95Presidi.clone;D.gruppi_presidio.forEach((g,i)=>{const p=g.presidio_v95,L=i===0?[f(2,4,'09:00','20:00',2)]:i===1?[f(2,3)]:[f(1,2)];p.giorni={};delete p.settimane;p.fasce={FERIALI:cl(L),SAB:cl(L),DOM:i%2?cl(L):[{...cl(L)[0],dal:'10:00'}],FESTIVI:'DOM'};GOPV95Presidi.rivedi(p,D.week_start);if(i===3)p.fasce.FERIALI=[];});}));
 await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await pronto();
 const C='#p-cop449 ',Rp='#p-rep393 ',G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
 const set=async(P,k,c,v)=>{const x=p.locator(`${P}[data-r95f="${k}|0|${c}"]`);if(c[0]==='r')await x.selectOption(v);else{await x.fill(v);await x.press('Tab');}await delay(250);};
 const min=(P,i)=>p.locator(`${P}[data-r95f="${i}|0|min"]`).inputValue();
 // quello che si legge nella tabella della settimana
 const tabella=async()=>{await go('ore');return p.evaluate(G=>{const out={},N={'Lunedì':'LUN','Martedì':'MAR','Mercoledì':'MER','Giovedì':'GIO','Venerdì':'VEN','Sabato':'SAB','Domenica':'DOM','Domenica e festivi':'DOM'};
  for(const t of document.querySelectorAll('#p-cop449 [data-reparto452]')){const n=D.gruppi_presidio[+t.dataset.reparto452].nome,by={};for(const r of t.querySelectorAll('tr[data-key]')){const [id,k]=r.dataset.key.split('|'),key=id.split('@')[1]||'GEN';by[key]=by[key]||[];if(k==='-')continue;const v=q=>r.querySelector(`[data-r95f$="|${q}"]`).value;by[key].push([v('dal'),v('al'),+v('min'),+(v('des')||v('min')),v('rmin')==='100'?'fisso':v('rmin')]);}
   out[n]=Object.fromEntries(G.map(g=>[g,by[g]||by.GEN||[]]));}return out;},G);};
 // il file vero, creato dal pulsante
 const file=async()=>{for(const f of files(home))if(path.basename(f).startsWith('scheduler_input_'))fs.unlinkSync(f);await go('prep');await p.evaluate(()=>{window.__gopv94Export();});await delay(900);const vai=p.locator('dialog[open] [data-go]');if(await vai.count())await vai.first().click();
  let f;for(let i=0;i<100&&!f;i++){await delay(200);f=files(home).find(x=>path.basename(x).startsWith('scheduler_input_'));}if(!f)console.log(await p.evaluate(()=>document.querySelector('#panels>.panel.on')?.innerText.slice(0,900)+' | '+[...document.querySelectorAll('dialog[open]')].map(x=>x.innerText).join('|').slice(0,900)));a.ok(f,'file creato');await delay(300);
  const q=JSON.parse(fs.readFileSync(f)),o={};for(const g of q.gruppi_presidio)o[g.nome]=Object.fromEntries(G.map(d=>[d,g.fasce_v95[d].map(x=>[x.dal,x.al,x.min,x.des,x.obl===x.min?'fisso':String(x.pct_min||0)])]));return o;};
 const uguali=async(m)=>{const t=await tabella(),f=await file();for(const n in f)for(const d of G)a.deepEqual(f[n][d],t[n][d],`${m}: ${n} ${d}`);console.log('PASS '+m+': il file per Colab dice quello che dice la tabella');return f;};
 const nome=i=>p.evaluate(i=>D.gruppi_presidio[i].nome,i),N1=await nome(1),N2=await nome(2);
 let f=await uguali('partenza con numeri propri');a.equal(f[N1].LUN[0][4],'0');
 // 1) solo questa settimana, e subito «Crea l’orario» senza uscire dal campo
 await go('ore');await set(C,'1','rmin','100');await set(C,'2','min','1');await set(C,'2','rmin','100');if(await p.locator(C+'[data-r95f="2@DOM|0|rmin"]').count())await set(C,'2@DOM','rmin','100');
 await p.locator(C+'[data-r95f="1|0|min"]').fill('3');f=await uguali('«Solo questa settimana»');a.deepEqual(G.map(d=>f[N1][d][0].slice(2)),G.map(()=>[3,3,'fisso']));a.equal(f[N2].DOM[0][4],'fisso');
 await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await pronto();f=await uguali('dopo salvataggio e riapertura');a.equal(f[N1].SAB[0][2],3);
 // 2) «Sempre» senza rispondere: la settimana resta com’era, e si legge
 await go('reparti');await set(Rp,'1','min','4');const ask=p.locator(Rp+'[data-r452="ask"]');a.equal(await ask.count(),1);f=await uguali('«Sempre» senza rispondere');a.equal(f[N1].LUN[0][2],3);
 // 3) no, poi 4) sì
 await go('reparti');await set(Rp,'1','min','5');await p.locator(Rp+'[data-u="r95askno"]').click();await delay(300);f=await uguali('«Sempre» con «No»');a.equal(f[N1].LUN[0][2],3);
 await p.evaluate(()=>{GOPVUI.ctxFor({id:'reparti393'}).r95ask=null;});await go('reparti');await set(Rp,'1','min','6');await p.locator(Rp+'[data-u="r95askok"]').click();await delay(300);f=await uguali('«Sempre» con «Sì»');a.equal(f[N1].LUN[0][2],6);
 await p.evaluate(()=>gopvSaveNow('manual'));await p.reload();await pronto();f=await uguali('riapertura dopo «Sì»');a.equal(f[N1].DOM[0][2],6);
 a.deepEqual(errs,[]);await b.close();process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
