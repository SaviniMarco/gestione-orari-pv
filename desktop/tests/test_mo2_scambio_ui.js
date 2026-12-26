'use strict';
// MO-2 nel programma reale (server + SQLite + Chromium), dati SINTETICI: malattia in griglia → la scheda «Sostituzione»
// propone «lavora qui e riposa GIO»; Applica cambia solo 2 celle; Ctrl+Z torna com'era; nessun errore JavaScript.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mo2-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{cwd:path.join(__dirname,'..'),env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2027-02-26'},stdio:'ignore'});
function seed(){const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],PLAN={LUN:['ANNA','BRUNO'],MAR:['ANNA','BRUNO'],MER:['ANNA','CARLA'],GIO:['ANNA','BRUNO','CARLA'],VEN:['BRUNO','CARLA'],SAB:['ANNA','CARLA'],DOM:['BRUNO','CARLA']};
 const names=['ANNA','BRUNO','CARLA'],entries={};for(const g of DAYS)entries[g]=PLAN[g].map(n=>({dipendente:n,_grp:'VENDITA',dept:'VENDITA',_slot:0,e1:'09:00',u1:'15:00'}));
 Object.assign(D,{nome_pv:'PV Prova',codice_negozio:'MO2',week_start:'2027-03-01',week_status:'bozza',week_status_by_week:{'2027-03-01':'bozza'},entries,gruppi_presidio:[{nome:'VENDITA',righe:3,min_persone:0}],
  turni_db:Object.fromEntries(names.map((n,i)=>[n,{nome:n,matricola:'M'+i,fte:30,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,turni:{A:{},B:{},C:{}}}])),_dipOrdine:names});
 Object.assign(D.scheduler_cfg,{apertura:'09:00',chiusura:'15:00',apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'15:00'])),chiuso_gg:{},presidio_min_default:2,presidio_min_fasce:{},apertura_min_chiavi:0,chiusura_min_chiavi:0});
 D.scheduler_cfg.rules_v61=Object.assign(D.scheduler_cfg.rules_v61||{},{vincoli:{...(D.scheduler_cfg.rules_v61?.vincoli||{}),chiavi_apertura:'off',chiavi_chiusura:'off'},limiti:{...(D.scheduler_cfg.rules_v61?.limiti||{}),max_ore_giorno:8,min_ore_turno:3,min_riposi_ft:2,min_riposi_pt:2,max_giorni_consecutivi:6,presidio_min_default:2}});
 document.getElementById('wkstart').value='2027-03-01';updateWkLbl();buildTabs();v68ShowHome();}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch();const p=await b.newPage({viewport:{width:1366,height:900}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPVSostituzioni);await p.waitForTimeout(4200);
 await p.evaluate('('+seed.toString()+')()');await delay(300);
 await p.locator('#gopv-nav [data-nav="planning"]').click();await p.locator('#panels>.panel.on>.ui90').waitFor();
 await p.locator('#u-week td[data-cell="ANNA|MAR"]').click();const ed=p.locator('#u-week input.u-cell-in');await ed.waitFor();await ed.fill('mal');await ed.press('Enter');
 await p.waitForSelector('.u-sub');const card=p.locator('.u-sub');const txt=await card.innerText();
 a.match(txt,/Sostituzione · ANNA · Martedì/);const row=card.locator('tr[data-sub="CARLA"]');a.equal(await row.count(),1,txt);
 a.match(await row.innerText(),/lavora qui e riposa GIO/);a.match(await row.innerText(),/riposa GIO \(tolto 09:00–15:00\)/);
 console.log('PASS scheda Sostituzione: CARLA «lavora qui e riposa GIO», 0 h in più');
 const before=await p.evaluate(()=>JSON.stringify(D.entries));
 await row.locator('[data-u="sub-apply"]').click();await p.waitForSelector('[data-sub-done]');a.match(await p.locator('[data-sub-done]').innerText(),/riposo spostato a GIO/);
 const ch=await p.evaluate(b0=>{const B=JSON.parse(b0),out=[];for(const g of Object.keys(D.entries))for(const n of ['ANNA','BRUNO','CARLA']){const f=(E)=>{const r=(E[g]||[]).find(x=>x.dipendente===n);return r?(r.e1||'')+'-'+(r.u1||''):'-';};if(f(B)!==f(D.entries))out.push(g+' '+n);}return out.sort();},before);
 a.deepEqual(ch,['GIO CARLA','MAR CARLA']);console.log('PASS applicata: cambiano solo CARLA martedì e CARLA giovedì');
 await p.locator('body').click({position:{x:5,y:5}}).catch(()=>{});await p.keyboard.press('Control+z');await p.waitForFunction(s=>JSON.stringify(D.entries)===s,before);
 console.log('PASS Ctrl+Z: settimana com’era');
 a.deepEqual(errors,[]);console.log('PASS nessun errore JavaScript');
 await b.close();srv.kill();process.exit(0);})().catch(async e=>{console.error(e);try{await b?.close();}catch{}srv.kill();process.exit(1);});
