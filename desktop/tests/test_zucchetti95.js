'use strict';
// Esportazione Zucchetti (D-66) nel programma reale (server + SQLite + Chromium), solo dati sintetici.
// 1. Database delle versioni ≤ 91 con un formato data scelto in «Regole» ma mai applicato: all'avvio vale il profilo
//    Zucchetti (quello davvero usato nel CSV) e la copia nelle regole viene riallineata.
// 2. Regole e presidi › Esportazione Zucchetti: nessun selettore Obbligatoria/Preferibile/Disattivata per matricola,
//    causali e orari; ognuno è «Sempre obbligatoria» con il motivo. Stesso trattamento per le regole fisse delle assenze.
//    Anche forzando la modalità dal codice della schermata classica la regola resta obbligatoria.
// 3. Formato data: la scelta è salvata in SQLite, resta dopo la riapertura, rende il profilo «da verificare» ed è
//    applicata davvero nel CSV scaricato.
// 3b. Il CSV per Zucchetti si scarica solo da settimana validata o pubblicata; il CSV di controllo sempre.
// 4. Verifica e pubblica › Esporta per Zucchetti: settimana vuota = «Niente da esportare» (mai «senza errori»);
//    matricola mancante = non esportabile; settimana in bozza = tracciato corretto ma non validata.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'zuc95-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,OneDrive:root,OneDriveCommercial:root},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(root,'GestioneOrariPV','data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function saved(pred,what){for(let i=0;i<150;i++){try{if(pred(stored()))return;}catch{}await delay(100);}throw Error('Non salvato in SQLite: '+what);}
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const ctx=await b.newContext({viewport:{width:1366,height:900},acceptDownloads:true});const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');p.setDefaultTimeout(20000);
 const boot=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVUI&&window.GOPV95Zuc);await p.waitForTimeout(4500);};
 const nav=async id=>{await p.locator(`#gopv-nav [data-nav="${id}"]`).click();await p.locator('#panels>.panel.on>.ui90, #panels>.panel.on>.gopv-home').first().waitFor();};
 await p.goto('http://127.0.0.1:'+info.port);await boot();
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(()=>{D.causali_week=[{nome:'FERIE',zucchetti:'FER'}];D.scheduler_cfg.zucchetti_profile.causali_map={FERIE:'FER'};setMod();});
 await saved(d=>d.turni_db?.['ROSSI ANNA']&&d.week_start==='2026-12-07','scenario');

 // 1. database ≤ 91: «AAAA-MM-GG» scelto in Regole (mai applicato), profilo in GG/MM/AAAA e verificato
 await p.evaluate(async()=>{const S=JSON.parse(JSON.stringify(D));S.scheduler_cfg.rules_v61.zucchetti.data_format='YYYY-MM-DD';
  Object.assign(S.scheduler_cfg.zucchetti_profile,{date_format:'DD/MM/YYYY',confirmed:true});
  Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,JSON.parse(JSON.stringify(S)));await GOPVDesktop.saveState(JSON.stringify(S),'manual');});
 await p.reload();await boot();
 const mig=await p.evaluate(()=>({rules:D.scheduler_cfg.rules_v61.zucchetti.data_format,prof:D.scheduler_cfg.zucchetti_profile.date_format,ok:D.scheduler_cfg.zucchetti_profile.confirmed,data:v63AnalyzeZucchetti().rows[0].data}));
 a.deepEqual(mig,{rules:'DD/MM/YYYY',prof:'DD/MM/YYYY',ok:true,data:'07/12/2026'},'vale il formato davvero esportato; copia riallineata; profilo ancora verificato');
 console.log('PASS database ≤ 91: vale il formato del profilo (GG/MM/AAAA, già usato nel CSV), copia nelle regole riallineata');

 // 2. controlli fissi, senza selettori
 await nav('rules');await p.locator('#p-rules .ui90 .u-topic[data-k="zucchetti"]').click();
 const ed=p.locator('#p-rules .ui90 .u-topic-ed');await ed.locator('[data-z95-fixed]').first().waitFor();
 a.equal(await ed.locator('[data-u="mode"]').count(),0,'nessun selettore Obbligatoria/Preferibile/Disattivata');
 a.deepEqual(await ed.locator('[data-z95-fixed]').evaluateAll(n=>n.map(x=>x.dataset.z95Fixed)),['zucchetti_matricola','zucchetti_causale','zucchetti_orari']);
 const txt=await ed.innerText();a.equal((txt.match(/Sempre obbligatoria/g)||[]).length,3);
 a.match(txt,/riconosce la persona solo dalla matricola/);a.match(txt,/quale assenza registrare/);a.match(txt,/rifiutate dall’importazione/);
 a.doesNotMatch(txt,/Preferibile/,'nessuna legenda che faccia pensare a una scelta');
 a.match(await p.locator('#p-rules .ui90 .u-topic[data-k="zucchetti"]').innerText(),/3 controlli sempre obbligatori · data GG\/MM\/AAAA · profilo verificato/);
 await p.locator('#p-rules .ui90 .u-topic[data-k="assenze"]').click();await ed.locator('[data-z95-fixed]').first().waitFor();
 a.deepEqual(await ed.locator('[data-z95-fixed]').evaluateAll(n=>n.map(x=>x.dataset.z95Fixed)),['ferie_malattia_permessi','indisponibilita','formazione_fuori_pv']);
 a.equal(await ed.locator('[data-u="mode"]').count(),6,'restano scegliibili solo turni bloccati e preferiti (3 pulsanti ciascuno)');
 const forced=await p.evaluate(()=>{v664SetMode('scheduler_cfg.rules_v61.vincoli.zucchetti_matricola','off');v664SetMode('scheduler_cfg.rules_v61.vincoli.indisponibilita','soft');const v=D.scheduler_cfg.rules_v61.vincoli;return [v.zucchetti_matricola,v.indisponibilita];});
 a.deepEqual(forced,['hard','hard'],'anche forzando dalla schermata classica restano obbligatorie');
 console.log('PASS controlli Zucchetti e assenze mostrati come «Sempre obbligatoria» con il motivo, nessun selettore inutile');

 // 3. formato data: salvataggio, persistenza, profilo da verificare, CSV
 await p.locator('#p-rules .ui90 .u-topic[data-k="zucchetti"]').click();
 await ed.locator('select[data-zfmt]').selectOption('YYYY-MM-DD');
 await saved(d=>d.scheduler_cfg.zucchetti_profile.date_format==='YYYY-MM-DD','formato data');
 let s=stored();a.equal(s.scheduler_cfg.zucchetti_profile.confirmed,false,'cambiato il formato, il profilo torna da verificare');
 a.equal(s.scheduler_cfg.rules_v61.zucchetti.data_format,'YYYY-MM-DD','copia di compatibilità allineata');
 await p.reload();await boot();await nav('rules');await p.locator('#p-rules .ui90 .u-topic[data-k="zucchetti"]').click();
 a.equal(await ed.locator('select[data-zfmt]').inputValue(),'YYYY-MM-DD','scelta mantenuta dopo la riapertura');
 a.match(await ed.innerText(),/Da verificare/);
 a.equal(await p.evaluate(()=>document.querySelector('#v63-zprofile')?1:0),0);
 await p.evaluate(()=>v63OpenZucchettiProfile());a.equal(await p.locator('#z63-date').inputValue(),'YYYY-MM-DD','il profilo mostra la stessa scelta');
 await p.evaluate(()=>document.getElementById('v63-zprofile').remove());
 // nel programma installato il CSV va nella cartella Documenti › Export › Zucchetti (desktop-api.js → server)
 const findAll=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?findAll(path.join(d,e.name)):/\.csv$/.test(e.name)?[path.join(d,e.name)]:[]);
 const find=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?find(path.join(d,e.name)):/^zucchetti_presenze_.*\.csv$/.test(e.name)?[path.join(d,e.name)]:[]);
 // in bozza il CSV non si scarica, nemmeno forzando dall'anteprima (decisione di Marco, 07/12/2026)
 // i messaggi «alert» del programma sono avvisi a schermo (correttiva82.js): li registro senza cambiarli
 await p.evaluate(()=>{window.__z95msg=[];const o=window.alert;window.alert=m=>{__z95msg.push(String(m));return o(m);};});
 const msgs=async()=>p.evaluate(()=>__z95msg);
 for(const force of [false,true])await p.evaluate(f=>esportaZucchetti(f),force);await delay(1500);
 a.equal(find(root).length,0,'settimana in bozza: nessun CSV Zucchetti');let m=await msgs();a.equal(m.length,2);a.match(m[0],/bloccata: la settimana è in bozza[\s\S]*valida la settimana/);
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='modificata';});await p.evaluate(()=>esportaZucchetti(true));await delay(800);
 a.equal(find(root).length,0);m=await msgs();a.match(m[2],/modificata dopo la validazione/);
 await p.evaluate(()=>v63ExportZucchettiControllo());let ctl;for(let i=0;i<50&&!ctl;i++){await delay(100);ctl=findAll(root).find(f=>/zucchetti_controllo_/.test(f));}a.ok(ctl,'il CSV di controllo resta disponibile');
 a.match(await p.locator('body').innerText(),/Esportazione Zucchetti bloccata: la settimana è modificata dopo la validazione/,'avviso visibile a schermo');
 console.log('PASS in bozza e modificata: CSV Zucchetti bloccato con spiegazione, anche forzando; CSV di controllo disponibile');
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='validata';D.week_status='validata';});
 // RS-01: lo stato «validata» scritto a mano non basta: lo scenario ha violazioni bloccanti ADESSO, quindi niente CSV finale
 await p.evaluate(()=>esportaZucchetti(true));await delay(800);a.equal(find(root).length,0,'RS-01: validata ma non valida adesso = nessun CSV');
 m=await msgs();a.match(m[m.length-1],/bloccata: la settimana è validata ma va ricontrollata[\s\S]*violazion/);
 console.log('PASS RS-01: settimana «validata» con violazioni bloccanti attuali = CSV Zucchetti bloccato («da ricontrollare»)');
 // per provare il formato del file si simula un controllo attuale senza violazioni (lo scenario di prova ne ha di proposito)
 await p.evaluate(()=>{const A=window.GOPVWeekAudit;window.__rsAudit=A;window.GOPVWeekAudit={...A,forState:s=>{const f=A.forState(s);return {...f,auditSchedule:()=>({...f.auditSchedule(),ok:true,errors:[]})};}};});
 await p.evaluate(()=>esportaZucchetti(true));
 let file;for(let i=0;i<100&&!file;i++){await delay(100);file=find(root)[0];}a.ok(file,'CSV Zucchetti scritto');a.match(file,/Export[\\/]Zucchetti/);
 const csv=fs.readFileSync(file,'utf8').split('\r\n');
 a.match(csv[1],/^S\d{3};[^;]*;[^;]*;2026-12-\d\d;/,'il CSV usa AAAA-MM-GG');a.equal(csv.some(r=>/\d\d\/\d\d\/2026/.test(r)),false);
 console.log('PASS formato data AAAA-MM-GG: salvato in SQLite, mantenuto alla riapertura, profilo da verificare, applicato nel CSV ('+csv[1].split(';')[3]+')');
 // ritorno a GG/MM/AAAA dalla schermata classica: stessa fonte
 await p.evaluate(()=>GOPV95Zuc.setFromUi('DD/MM/YYYY'));await saved(d=>d.scheduler_cfg.zucchetti_profile.date_format==='DD/MM/YYYY','formato da schermata classica');
 a.equal(await p.evaluate(()=>v63AnalyzeZucchetti().rows[0].data),'07/12/2026');
 console.log('PASS schermata classica: stesso formato, stessa fonte (07/12/2026)');

 // 4. Verifica e pubblica › Esporta per Zucchetti
 const zcard=async()=>{await nav('controls');const el=p.locator('#p-controls .ui90 [data-z95]');await el.waitFor();return {key:await el.getAttribute('data-z95'),text:await el.innerText()};};
 let z=await zcard();a.equal(z.key,'notvalid',z.text);a.match(z.text,/Tracciato corretto \(\d+ righe\)\. L’esportazione si sblocca quando la settimana è validata/);
 await p.evaluate(()=>{delete D.turni_db['ROSSI ANNA'].matricola;setMod();});
 z=await zcard();a.equal(z.key,'bad');a.match(z.text,/Non esportabile: \d+ errori? bloccant/);
 await p.evaluate(()=>{D.turni_db['ROSSI ANNA'].matricola='S000';D.week_status_by_week[D.week_start]='validata';D.week_status='validata';setMod();D.week_status_by_week[D.week_start]='validata';D.week_status='validata';});
 const rd=await p.evaluate(()=>GOPV95Zuc.readiness(D));a.equal(rd.key,'readywarn',rd.text);
 await p.evaluate(()=>{window.GOPVWeekAudit=window.__rsAudit;});const rr=await p.evaluate(()=>GOPV95Zuc.readiness(D));a.equal(rr.key,'review',rr.text);a.match(rr.text,/da ricontrollare/);a.equal(rd.ready,true);a.match(rd.text,/Pronta per l’esportazione: \d+ righe, data GG\/MM\/AAAA\. Profilo Zucchetti non ancora verificato/);
 await p.evaluate(()=>{D.week_status_by_week[D.week_start]='bozza';D.week_status='bozza';const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];days.forEach(g=>D.entries[g]=[]);setMod();});
 z=await zcard();a.equal(z.key,'empty',z.text);a.match(z.text,/Niente da esportare: la settimana non ha ancora turni né assenze/);
 a.doesNotMatch(await p.locator('#p-controls .ui90').innerText(),/senza errori/,'settimana vuota: nessun «Controllo formale senza errori»');
 console.log('PASS Esporta per Zucchetti: vuota → «Niente da esportare», matricola mancante → non esportabile, bozza → non ancora validata, validata → pronta');
 const st=await p.evaluate(()=>{D.week_status_by_week[D.week_start]='validata';D.week_status='validata';return GOPV95Zuc.readiness(D);});
 a.equal(st.key,'empty','anche validata, una settimana vuota non è «pronta»');a.equal(st.ready,false);
 a.deepEqual(errors,[],errors.join('\n'));
 console.log('PASS nessun errore JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await b?.close();}catch{}srv.kill();});
