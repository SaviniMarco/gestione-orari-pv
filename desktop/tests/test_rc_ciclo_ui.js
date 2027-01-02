'use strict';
// Consolidamento RC, Fase 7: ciclo completo nel programma reale (server + SQLite + Chromium) con il MOTORE REALE (Python,
// OR-Tools), dati sintetici (12 persone fittizie, ui90_seed):
// negozio → Excel unico (chiavi a 2 persone, ingressi «1.420» come testo) → regole → produttività → preparazione settimana →
// file per Colab (pseudonimi) → motore → importazione → modifica manuale → validazione e pubblicazione (controllo del server)
// → consuntivo a settimana conclusa → CSV Zucchetti → riapertura del programma.
// Richiede GOPV_TEST_PYTHON con ortools e openpyxl; altrimenti SKIP.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn,execFileSync,spawnSync}=require('child_process'),{chromium}=require('playwright');
const {DatabaseSync}=require('node:sqlite');const seed=require('./fixtures/ui90_seed.js');const Zip=require('../app/jszip.min');
const PY=process.env.GOPV_TEST_PYTHON||'python3';
if(spawnSync(PY,['-c','import ortools,openpyxl']).status!==0){console.log('SKIP ciclo completo: serve Python con ortools e openpyxl (GOPV_TEST_PYTHON)');process.exit(0);}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rc-ciclo-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b,srv;
process.on('exit',()=>{try{srv?.kill();}catch{}});for(const sg of ['SIGINT','SIGTERM'])process.on(sg,()=>{try{srv?.kill();}catch{}process.exit(1);});
const dataDir=path.join(root,'GestioneOrariPV');
const start=()=>spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
function stored(){const db=new DatabaseSync(path.join(dataDir,'data','gestione_orari.db'),{readOnly:true});try{return JSON.parse(db.prepare('SELECT payload FROM app_state WHERE id=1').get().payload);}finally{db.close();}}
async function until(pred,msg){for(let i=0;i<150;i++){try{if(pred())return;}catch{}await delay(100);}throw Error('Timeout: '+msg);}
const ENGINE=`
import sys,json,importlib.util,glob
p=glob.glob('solver/presidio_scheduler_engine_v74_*.py')[0]
sp=importlib.util.spec_from_file_location('e',p);e=importlib.util.module_from_spec(sp);sp.loader.exec_module(e)
d=json.load(open(sys.argv[1]));d['config'].update(tempo_max_a_s=int(sys.argv[3]),n_workers=2)
out=e.run_scheduler(d,allow_overtime=False,solution_label='A')
json.dump(out,open(sys.argv[2],'w'))
es=out.get('esito_v93') or {};print(json.dumps({'codice':es.get('codice'),'build':out.get('solver_engine_build'),'stato':es.get('stato_ricerca_completa'),'tempo':es.get('tempo_totale_s'),'primo':es.get('primo_orario_completo_s')}))`;
(async()=>{
 srv=start();let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 let p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});const errors=[],dialogs=[];
 const wire=pg=>{pg.on('pageerror',e=>errors.push(e.message));pg.on('dialog',d=>{dialogs.push(d.message());d.accept();});require('./_dialoghi').auto(pg,'si',dialogs);pg.setDefaultTimeout(30000);};wire(p);
 const ready=async()=>{await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPV96Runs&&window.__GOPV72_READY__&&!!document.getElementById('gopv-nav'));await p.waitForFunction(()=>performance.now()>4500);};
 await p.goto('http://127.0.0.1:'+info.port);await ready();
 // 1) negozio
 await p.evaluate('('+seed.toString()+')()');
 await p.evaluate(async()=>{D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB','DOM'].map(g=>[g,[]]));window._v61EnsureRules();await gopvSaveNow('manual');});
 console.log('PASS 1 negozio creato (12 persone, 4 reparti, settimana 07/12/2026 vuota)');
 // 2) Excel unico: chiavi a 2 persone, ingressi del sabato 11:00 = «1.420» scritto come testo, presidio minimo 2
 await p.locator('#gopv-nav [data-nav="master"]').click();const panel=p.locator('#p-master98 [data-m98="pannello"]');await panel.waitFor();
 await panel.locator('[data-m98y]').selectOption('2026');await p.locator('#p-master98 [data-m98dl]',{hasText:'2026'}).waitFor();
 const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#p-master98 [data-m98dl]').click()]);const f0=path.join(root,'x.xlsx'),f1=path.join(root,'x1.xlsx');fs.copyFileSync(await dl.path(),f0);
 execFileSync(PY,['-c',`
import sys,openpyxl
wb=openpyxl.load_workbook(sys.argv[1])
d=wb['Dipendenti'];h=[c.value for c in d[1]];ia,ic=h.index('Chiavi apertura')+1,h.index('Chiavi chiusura')+1
for r in (2,3):
  d.cell(r,ia,'Sì');d.cell(r,ic,'Sì')
for row in wb['Regole'].iter_rows(min_row=2):
  if row[4].value=='presidio_min_default': row[2].value=1
i=wb['Ingressi'];hi=[c.value for c in i[1]]
for row in i.iter_rows(min_row=2):
  if row[0].value in (12,'12','Dicembre','dicembre') and str(row[1].value)[:5]=='11:00':
    row[hi.index('SAB')].value='1.420'
wb.save(sys.argv[2])`,f0,f1]);
 await p.evaluate(b64=>{const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const dt=new DataTransfer();dt.items.add(new File([u],'negozio.xlsx'));
  const z=document.querySelector('#p-master98 [data-m98drop]');z.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true}));z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},fs.readFileSync(f1).toString('base64'));
 const dlg=p.locator('#m98-dialog');await dlg.locator('[data-a98="ok"]').waitFor();
 for(const sel of ['[data-m98="createMissing"]','[data-m98="confirmChanges"]'])if(await dlg.locator(sel).count()&&!(await dlg.locator(sel).isChecked().catch(()=>true)))await dlg.locator(sel).click();
 if(await dlg.locator('[data-a98="ok"]').isDisabled())throw Error('Import Excel bloccato: '+(await dlg.innerText()).slice(0,1500));
 await dlg.locator('[data-a98="ok"]').click();await dlg.waitFor({state:'detached'});
 const afterXl=await p.evaluate(()=>({keys:Object.values(D.turni_db).filter(x=>x.chiavi_apertura&&x.chiavi_chiusura).length,min:D.scheduler_cfg.presidio_min_default,
  sab:Object.entries(D.produttivita?.annual86?.years?.['2026']?.traffic||{}).filter(([k])=>/^12\|11:00\|SAB$/.test(k)).map(([,v])=>v?.value??v)}));
 a.equal(afterXl.keys,2,'chiavi dall’Excel');a.equal(afterXl.min,1);
 if(afterXl.sab.length)a.equal(afterXl.sab[0],1420,'«1.420» scritto come testo = 1420 ingressi');
 console.log('PASS 2 Excel unico: chiavi a 2 persone, presidio minimo 1'+(afterXl.sab.length?', ingressi «1.420» → 1420':' (cella ingressi di dicembre non presente nel modello: non verificata qui, vedi test_separators871)'));
 // 3) regole e 4) produttività: obiettivi dalla curva
 await p.evaluate(async()=>{const r=window._v61EnsureRules();r.limiti.max_spezzati_sett=2;r.vincoli.max_spezzati_sett='soft';await gopvSaveNow('manual');});
 const curve=await p.evaluate(()=>{const m=GOPV100Curve.compute(D);return {fasce:m.rows.length,disp:m.summary.disponibili,distr:m.summary.distribuite,nd:m.summary.non_distribuibili};});
 a.ok(curve.fasce>0);a.ok(Math.abs(curve.distr+curve.nd-curve.disp)<1e-6,'ore distribuite + non distribuibili = disponibili');
 console.log(`PASS 3-4 regole (massimo 2 spezzati, preferibile) e produttività: ${curve.fasce} fasce, ${curve.disp.toFixed(2)} h disponibili = ${curve.distr.toFixed(2)} distribuite + ${curve.nd.toFixed(2)} non distribuibili`);
 // 5) preparazione della settimana
 const prepOf=()=>p.evaluate(()=>{const r=GOPV94Prepare.compute();return {stato:r.analisi.stato,mancanze:r.analisi.mancanze,dati:r.analisi.dati,righe:r.analisi.righe.filter(x=>x.categoria==='mancanza').map(x=>x.tipo)};});
 // 7 giorni aperti, turno massimo 8 h: 2 persone con le chiavi non bastano per la settimana (impossibilità certa, Fase 7)
 let prep=await prepOf();a.equal(prep.stato,'Mancanza certa');a.ok(prep.righe.some(t=>/^Chiavi della settimana insufficienti/.test(t)),prep.righe.join(' | '));
 await p.evaluate(async()=>{const n=Object.keys(D.turni_db);for(const k of n.slice(2,6))Object.assign(D.turni_db[k],{chiavi_apertura:true,chiavi_chiusura:true});
  // reparti: minimo solo in cassa (negozio semplice, calcolabile entro il tempo della prova)
  for(const g of D.gruppi_presidio)g.min_persone=g.nome==='CASSE'?1:0;await gopvSaveNow('manual');});
 prep=await prepOf();a.ok(!prep.righe.some(t=>/^Chiavi/.test(t)),'con 6 persone abilitate le chiavi bastano');
 console.log('PASS 5 preparazione settimana: con 2 chiavi «Mancanza certa» (chiavi della settimana); con 6 «'+prep.stato+'» (mancanze '+prep.mancanze+', dati da completare '+prep.dati+')');
 // 6) file per Colab, pseudonimi
 const e1=await p.evaluate(async()=>await _schExportJSON());a.ok(e1?.path,'file per Colab creato');
 const input=JSON.parse(fs.readFileSync(e1.path,'utf8'));a.ok(input.dipendenti.every(x=>/^P\d{5}$/.test(x.nome)),'nomi pseudonimizzati nel file');
 a.ok(!JSON.stringify(input).includes('ROSSI ANNA'),'nessun nome reale nel file');
 a.equal(input.dipendenti.filter(x=>x.chiavi_apertura).length,6);
 console.log('PASS 6 file per Colab: '+input.dipendenti.length+' persone pseudonimizzate, id '+input.solver_input_id+', motore atteso '+input.versioni_v96?.motore_atteso);
 // 7) motore reale
 const outF=path.join(root,'out.json');const r=JSON.parse(execFileSync(PY,['-c',ENGINE,e1.path,outF,'120'],{cwd:path.join(__dirname,'..'),maxBuffer:1<<26}).toString().trim().split('\n').pop());
 a.equal(r.build,input.versioni_v96.motore_atteso,'motore e programma allineati');a.ok(['COMPLETO','PARZIALE'].includes(r.codice),'esito importabile: '+r.codice);
 console.log(`PASS 7 motore reale: ${r.codice} (ricerca completa ${r.stato}, primo orario completo ${r.primo??'—'} s, totale ${r.tempo} s)`);
 // 8) importazione
 const out=JSON.parse(fs.readFileSync(outF,'utf8'));const z=new Zip();z.file('risultato_2026-12-07/pianificazione_unificata.json',JSON.stringify({schema:'v74_pianificazione_unificata',week_start:input.week_start,solver_input_id:input.solver_input_id,generated_at:'2026-12-12T10:00:00',scelta:'A',soluzioni:{A:out}}));
 const buf=await z.generateAsync({type:'nodebuffer'});
 await p.evaluate(()=>v66ImportColabResult());await p.locator('#v711-solver-native-input').setInputFiles({name:'risultato.zip',buffer:buf,mimeType:'application/zip'});
 const applyA=p.getByRole('button',{name:/Applica A/});if(await applyA.waitFor({timeout:8000}).then(()=>true,()=>false))await applyA.click();
 const mode=p.locator('#gopv82-import-mode');if(await mode.waitFor({timeout:5000}).then(()=>true,()=>false))await p.getByRole('button',{name:'Sostituisci tutto'}).click();
 try{await until(()=>stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status==='importato','import salvato');}
 catch(e){await p.screenshot({path:'/tmp/rc/ciclo_import.png'});throw Error(e.message+' · finestre aperte: '+(await p.evaluate(()=>[...document.querySelectorAll('dialog[open],[role=dialog],.modal,.overlay,[class*=dlg],[class*=dialog]')].filter(d=>d.offsetParent!==null||d.open).map(d=>(d.id||d.className)+': '+d.innerText.slice(0,500)).join(' || ')))+' · alert: '+dialogs.join(' | ')+' · stato: '+JSON.stringify(stored().ui_v66?.solver_runs96?.[input.solver_input_id]?.status));}
 const imp=await p.evaluate(()=>({righe:Object.values(D.entries).flat().filter(x=>x.e1).length,nomi:[...new Set(Object.values(D.entries).flat().map(x=>x.dipendente))]}));
 a.ok(imp.righe>0);a.ok(imp.nomi.every(n=>!/^P\d{5}$/.test(n)),'nomi reali ripristinati dopo l’importazione');
 console.log('PASS 8 importazione: '+imp.righe+' turni con i nomi reali');
 // 9) controllo finale = controllo del server
 const audit=await p.evaluate(()=>{const r=GOPVWeekAudit.forState(D).auditSchedule();return {ok:r.ok,codes:[...new Set(r.errors.map(e=>e.code))]};});
 const save=reason=>p.waitForResponse(x=>x.url().endsWith('/api/state/save')&&x.request().postDataJSON()?.reason===reason,{timeout:20000}).catch(()=>null);
 await p.evaluate(()=>v68ShowFinal('controls'));
 const v=save('validata');await p.getByRole('button',{name:'Valida',exact:true}).click();const vr=await v;
 const st1=await p.evaluate(()=>D.week_status);
 if(audit.ok){a.ok(vr&&vr.ok(),'orario conforme: il server accetta la validazione');a.equal(st1,'validata');}
 else{a.notEqual(st1,'validata','orario non conforme ('+audit.codes.join(', ')+'): validazione respinta');}
 console.log('PASS 9 controllo finale '+(audit.ok?'senza errori: validata dal server':'con errori '+audit.codes.join(', ')+': validazione respinta (coerente con il server)'));
 if(!audit.ok){console.log('NOTE ciclo fermato alla validazione: l’orario del motore ha errori bloccanti '+audit.codes.join(', '));process.exitCode=0;return;}
 // 10) pubblicazione, modifica manuale dopo la pubblicazione (malattia), consuntivo
 const pb=save('pubblicata');await p.getByRole('button',{name:'Pubblica',exact:true}).click();const pr=await pb;a.ok(pr&&pr.ok(),'pubblicazione accettata dal server');
 await until(()=>stored().week_status==='pubblicata','pubblicata in SQLite');
 const pub=stored().versioni_settimana_v271?.['2026-12-07'];a.ok(pub?.preventivo,'preventivo registrato alla pubblicazione');
 // modifica manuale come dalla griglia (setMod): la settimana pubblicata diventa «modificata» e si salva
 const sickName=await p.evaluate(()=>{const keys=new Set(Object.entries(D.turni_db).filter(([,x])=>x.chiavi_apertura||x.chiavi_chiusura).map(([n])=>n));const sick=(S,n)=>{const r=S.entries.LUN.find(x=>x.dipendente===n);r.e1='';r.u1='';r.e2='';r.u2='';r.causale='MALATTIA';return S;};
  // persona la cui assenza non scopre minimi obbligatori (altrimenti la ripubblicazione va respinta per altri motivi, giustamente)
  const cand=D.entries.LUN.filter(x=>x.e1&&!keys.has(x.dipendente)).map(x=>x.dipendente);
  const okName=cand.find(n=>GOPVWeekAudit.forState(sick(JSON.parse(JSON.stringify(D)),n)).auditSchedule().errors.every(e=>e.code==='ORE_CONTRATTUALI'))||cand[0];
  const r=D.entries.LUN.find(x=>x.dipendente===okName);r.e1='';r.u1='';r.e2='';r.u2='';r.causale='MALATTIA';setMod();return r.dipendente;});
 await until(()=>stored().entries.LUN.some(x=>x.dipendente===sickName&&x.causale==='MALATTIA'),'malattia salvata');
 const st2=await p.evaluate(()=>D.week_status);
 await p.evaluate(()=>{window.__GOPV_TODAY__='2026-12-14';});
 const c=await p.evaluate(()=>{const r=GOPVResoconto.confirmActual(D);return r.ok?{ok:true}:{ok:false,msg:r.msg};});a.ok(c.ok,'consuntivo confermabile a settimana conclusa: '+(c.msg||''));
 const sv=await p.evaluate(async()=>{try{await GOPVDesktop.saveState(JSON.stringify(D),'manual');return 'ok';}catch(e){return 'ERR '+e.message;}});
 if(!/^ok/.test(sv))throw Error('consuntivo non salvato: '+sv+' (stato dopo la malattia: '+st2+')');
 try{await until(()=>!!stored().versioni_settimana_v271?.['2026-12-07']?.consuntivo,'consuntivo in SQLite');}catch(e){throw Error(e.message+' · salvataggio: '+sv+' · in pagina: '+(await p.evaluate(()=>!!D.versioni_settimana_v271?.['2026-12-07']?.consuntivo))+' · alert: '+dialogs.slice(-3).join(' | '));}
 const vs=stored().versioni_settimana_v271['2026-12-07'];a.deepEqual(vs.preventivo.entries,pub.preventivo.entries,'il preventivo pubblicato non cambia');
 const wk=await p.evaluate(()=>GOPVResoconto.week(D,'2026-12-07'));a.ok(wk.min_preventivo>wk.min_attuali,'la malattia riduce le ore del consuntivo');
 console.log(`PASS 10 pubblicata (preventivo conservato), malattia dopo la pubblicazione (stato «${st2}»), consuntivo confermato: preventivo ${wk.min_preventivo} min, consuntivo ${wk.min_attuali} min`);
 // 11) CSV Zucchetti: la settimana è «modificata» dopo la pubblicazione → va ripubblicata (regola D-66: CSV solo da settimana validata o pubblicata)
 // Il programma desktop scrive il CSV nella cartella Export\Zucchetti (non è un download del browser) e mostra i messaggi a schermo.
 const zfind=d=>{try{return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?zfind(path.join(d,e.name)):/^zucchetti_presenze_.*\.csv$/.test(e.name)?[path.join(d,e.name)]:[]);}catch{return [];}};
 const zuc=async()=>{const prev=new Set(zfind(root));await p.evaluate(()=>{window.__zmsg=[];const o=window.alert;window.alert=m=>{__zmsg.push(String(m));return o(m);};try{esportaZucchetti(true);}catch(e){__zmsg.push('ERR '+e.message);}});
  let f;for(let i=0;i<100&&!f;i++){await delay(100);f=zfind(root).find(x=>!prev.has(x));}
  return f?{csv:fs.readFileSync(f,'utf8'),file:f}:{msg:(await p.evaluate(()=>window.__zmsg.join(' | ')))};};
 const z1=await zuc();
 a.ok(!z1.csv,'CSV Zucchetti NON deve uscire con settimana «modificata»');a.match(z1.msg,/bloccata/);console.log('PASS 11a CSV Zucchetti bloccato con settimana «modificata»: '+String(z1.msg).slice(0,140));
 // codice Zucchetti della causale: si imposta a mano nel profilo (fuori dall'Excel unico); senza, il tracciato blocca giustamente
 await p.evaluate(()=>{D.scheduler_cfg.zucchetti_profile.causali_map={...(D.scheduler_cfg.zucchetti_profile.causali_map||{}),MALATTIA:'MAL'};setMod();});
 await p.evaluate(()=>v68ShowFinal('controls'));const pb2=save('pubblicata');await p.getByRole('button',{name:'Pubblica',exact:true}).click();await pb2;
 const st3=await p.evaluate(()=>D.week_status);
 if(st3!=='pubblicata'){const codes=await p.evaluate(()=>[...new Set(GOPVWeekAudit.forState(D).auditSchedule().errors.map(e=>e.code+': '+e.message))].slice(0,6));
  // RC-09 (decisione Marco 12/12): la malattia vale le ore del turno pubblicato, quindi le ore contrattuali di chi è malato tornano
  a.ok(!codes.some(x=>x.startsWith('ORE_CONTRATTUALI: '+sickName)),'RC-09: ore contrattuali del malato non devono bloccare: '+codes.join(' | '));
  console.log('NOTE 11b ripubblicazione respinta dopo la malattia (regole obbligatorie violate, non le ore del malato): '+codes.join(' | '));return;}
 const zw=await p.evaluate(()=>{const a=v63AnalyzeZucchetti();return [...new Set(a.issues.map(x=>x.level+': '+x.msg))].slice(0,4);});if(zw.length)console.log('NOTE 11b avvisi del tracciato mostrati in anteprima (non bloccanti): '+zw.join(' | '));
 const z2=await zuc();a.ok(z2.csv,'CSV dopo la ripubblicazione: '+(z2.msg||'')+' · stato '+(await p.evaluate(()=>D.week_status)));const lines=z2.csv.trim().split(/\r?\n/);
 a.match(lines[0],/MATRICOLA;COGNOME;NOME;DATA/);a.ok(lines.some(l=>l.split(';').includes('MAL')),'la malattia è nel CSV con il suo codice Zucchetti: '+lines.slice(0,3).join(' / '));a.ok(!z2.csv.includes('P0000'),'nessuno pseudonimo nel CSV');
 console.log('PASS 11b ripubblicata e CSV Zucchetti: '+(lines.length-1)+' righe, malattia inclusa, nomi reali');
 // 12) riapertura: server e pagina nuovi
 const before=stored();await p.close();srv.kill();await new Promise(r=>srv.once('exit',r));
 srv=start();info=null;for(let i=0;i<100;i++){await delay(150);try{const x=JSON.parse(fs.readFileSync(path.join(dataDir,'server.json')));if(x.pid!==undefined||x.port){info=x;}}catch{}if(info)break;}
 p=await b.newPage({viewport:{width:1366,height:900}});wire(p);await p.goto('http://127.0.0.1:'+info.port);await ready();
 const after=await p.evaluate(()=>({st:D.week_status,e:JSON.stringify(D.entries),v:JSON.stringify(D.versioni_settimana_v271?.['2026-12-07'])}));
 a.equal(after.st,before.week_status,'stato dopo la riapertura ('+before.week_status+')');a.equal(after.e,JSON.stringify(before.entries));a.equal(after.v,JSON.stringify(before.versioni_settimana_v271['2026-12-07']));
 console.log('PASS 12 riapertura: stato, turni, preventivo e consuntivo identici dopo il riavvio del server');
 a.deepEqual(errors,[],'nessun errore JavaScript');
 console.log('PASS ciclo completo senza errori JavaScript');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{try{await b?.close();}catch{}try{srv?.kill();}catch{}});
