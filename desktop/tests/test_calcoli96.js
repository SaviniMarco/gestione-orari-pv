'use strict';
// Collaudo reale 95.0.0, punti 7–9, 11, 13 e 39 (logica, senza browser): registro dei calcoli, impronta dei dati,
// controllo di identità con più calcoli della stessa settimana, recupero dei calcoli 95.0.0, stati, ZIP, import atomico.
// Solo dati sintetici.
const A=require('node:assert/strict');
const Zip=require('../app/jszip.min');
const messages=[];let answer=true;
globalThis.alert=m=>messages.push(['alert',m]);globalThis.confirm=m=>{messages.push(['confirm',m]);return answer;};
globalThis.GOPVVersion=require('../app/version.js');
const R=require('../app/calcoli96.js');
const W='2027-03-01';
function state(){
 return {week_start:W,turni_db:{'ROSSI ANNA':{nome:'ROSSI ANNA',fte:40,note:'testo libero'},'BIANCHI LUCA':{nome:'BIANCHI LUCA',fte:24}},
  ferie_annuali:{2027:{'ROSSI ANNA':{'2027-01-10':{tipo:'ferie'}}}},richieste_ferie:[],scheduler_cfg:{apertura:'09:00',tempo_max_a_min:20},
  gruppi_presidio:[{nome:'CASSE',min_persone:1}],produttivita:{curva_ingressi:{LUN:[1,2,3]}},
  entries:{LUN:[{dipendente:'ROSSI ANNA',e1:'09:00',u1:'13:00'},{dipendente:'BIANCHI LUCA',e1:'14:00',u1:'20:00',generated_by_solver:true}]}};
}
function payload(id,extra={}){return {week_start:W,solver_input_id:id,solver_engine_expected:'v80_COPERTURA_REPARTI',input_generated_local_date:'2027-02-20',
 config:{tempo_max_a_s:1200,solver_strategy:{exported_at:'2027-02-20T10:00:00Z'},rules_v61:{meta:{last_update:'2027-02-20T10:00:00Z'}}},
 dipendenti:[{nome:'P00001'},{nome:'P00002'}],rotazioni_v62:{week_current:{created_at:'2027-02-20T10:00:01Z'}},...extra};}
const map={names:{P00001:'ROSSI ANNA',P00002:'BIANCHI LUCA'},ids:{}};
const sol=(id,extra={})=>({week_start:W,solver_input_id:id,solver_engine_version:'v80_COPERTURA_REPARTI',solver_status:'FEASIBLE',solver_solution_mode:'A_COMPLETA',
 esito_v93:{codice:'COMPLETO',importabile:true,persone_con_turno:2,ore_assegnate:60,scoperture:{fasce_sotto_minimo_negozio:0}},turni:{LUN:[{nome:'P00001',e1:'09:00',u1:'17:00'}]},...extra});
let n=0;const ok=t=>{n++;console.log('PASS '+t);};

// 1. Impronta: stabile, ignora testi liberi e impostazioni del solo calcolo, riconosce la sezione cambiata.
{const D=state(),a=R.fingerprint(D),b=R.fingerprint(JSON.parse(JSON.stringify(D)));A.equal(a.hash,b.hash);
 D.turni_db['ROSSI ANNA'].note='altro testo';D.scheduler_cfg.tempo_max_a_min=5;D.scheduler_cfg.arresto_v96={modalita:'rapida'};
 D.entries.LUN[1].e1='15:00';// riga del calcolo, non manuale
 D.ferie_annuali[2027]['ROSSI ANNA']['2027-05-01']={tipo:'ferie'};// fuori settimana
 A.equal(R.fingerprint(D).hash,a.hash);
 const cases=[['persone',D=>D.turni_db['BIANCHI LUCA'].fte=30],['assenze',D=>D.ferie_annuali[2027]['BIANCHI LUCA']={'2027-03-03':{tipo:'ferie'}}],
  ['assenze',D=>D.richieste_ferie.push({dipendente:'ROSSI ANNA',dal:'2027-02-27',al:'2027-03-02'})],['regole',D=>D.scheduler_cfg.apertura='10:00'],
  ['fabbisogno',D=>D.produttivita.curva_ingressi.LUN[0]=9],['griglia',D=>D.entries.LUN[0].u1='14:00']];
 for(const [k,f] of cases){const X=state();f(X);const c=R.compare(a,R.fingerprint(X));A.deepEqual(c.changed,[k],k);}
 ok('impronta dei dati: stabile, sezioni cambiate riconosciute, testi liberi e tempo di calcolo ignorati');}

// 2. Due file con gli stessi dati: stessa impronta dell'input (solo identificativo e date diversi, come nel collaudo).
{const a=payload('solver-'+W+'-aaa'),b=payload('solver-'+W+'-bbb');
 b.input_generated_local_date='2027-02-21';b.config.solver_strategy.exported_at='2027-02-21T11:00:00Z';b.config.rules_v61.meta.last_update='x';b.rotazioni_v62.week_current.created_at='y';b.app_version='95.0.0';
 A.equal(R.inputHash(a),R.inputHash(b));
 const c=payload('solver-'+W+'-ccc',{dipendenti:[{nome:'P00001'},{nome:'P00002'},{nome:'P00003'}]});A.notEqual(R.inputHash(a),R.inputHash(c));
 A.deepEqual(R.inputDiff(a,c),['persone']);
 ok('due esportazioni identiche: impronta dell’input uguale; esportazione con dati diversi riconosciuta (persone)');}

// 3. Primo risultato importabile dopo una seconda esportazione (P0 del collaudo); ogni calcolo usa la SUA mappa.
{const D=state(),id1='solver-'+W+'-uno',id2='solver-'+W+'-due';
 R.register(D,payload(id1),map,'/x/1/input.json','{}');
 const map2={names:{P00001:'BIANCHI LUCA',P00002:'ROSSI ANNA'},ids:{}};// mappa diversa (anagrafica riordinata)
 R.register(D,payload(id2),map2,'/x/2/input.json','{}');
 D.ui_v66.solver_by_week={[W]:{input_id:id2,identity_map:map2}};
 messages.length=0;A.equal(R.validate(sol(id1),D),true,JSON.stringify(messages));A.deepEqual(messages,[]);
 A.deepEqual(R.identityMap(sol(id1),D),map);A.deepEqual(R.identityMap(sol(id2),D),map2);
 ok('risultato del primo calcolo accettato dopo una seconda esportazione; mappe di pseudonimizzazione distinte per calcolo');}

// 4. Controlli di sicurezza invariati: altra settimana, motore incompatibile, identificativo assente, calcolo non registrato.
{const D=state(),id='solver-'+W+'-uno';R.register(D,payload(id),map,'','');
 const bad=[[{...sol(id),week_start:'2027-03-08'},/settimana 2027-03-08/],[{...sol(id),solver_engine_version:'v79'},/non compatibile/],
  [{...sol(id),solver_input_id:''},/identificativo/],[sol('solver-'+W+'-sconosciuto'),/non risulta creato da questo programma/],
  [{week_start:W,solver_input_id:id,soluzioni:{A:sol(id),B:{...sol(id),solver_input_id:'solver-x'}}},/calcoli diversi/]];
 for(const [raw,re] of bad){messages.length=0;A.equal(R.validate(raw,D),false);A.match(messages[0][1],re);}
 ok('respinti: altra settimana, motore incompatibile, identificativo assente, calcolo non registrato, pacchetto misto');}

// 5. Dati cambiati dopo il calcolo: persone/assenze bloccano con spiegazione; griglia chiede autorizzazione esplicita.
{const D=state(),id='solver-'+W+'-uno';R.register(D,payload(id),map,'','');
 D.ferie_annuali[2027]['BIANCHI LUCA']={'2027-03-02':{tipo:'ferie'}};
 messages.length=0;A.equal(R.validate(sol(id),D),false);A.match(messages[0][1],/Ferie, assenze/);A.equal(messages[0][0],'alert');
 delete D.ferie_annuali[2027]['BIANCHI LUCA'];D.entries.LUN[0].u1='15:00';
 messages.length=0;answer=false;A.equal(R.validate(sol(id),D),false);A.match(messages[0][1],/Turni inseriti o modificati a mano/);
 messages.length=0;answer=true;A.equal(R.validate(sol(id),D),true);
 messages.length=0;A.equal(R.validate(sol(id),D),true);A.deepEqual(messages,[],'controllo ripetuto dopo il backup: nessuna seconda domanda con gli stessi dati');
 D.entries.LUN[0].u1='16:00';messages.length=0;answer=false;A.equal(R.validate(sol(id),D),false,'dati cambiati di nuovo tra i due controlli: si richiede di nuovo');answer=true;
 ok('modifiche successive: assenze bloccano con spiegazione, turni manuali richiedono autorizzazione, ricontrollo prima del salvataggio');}

// 6. Recupero dei calcoli creati con la 95.0.0 (senza mappa): stesso input → mappa del file nuovo; input diverso → spiegazione.
(async()=>{
 {const D=state(),old='solver-'+W+'-vecchio',neu='solver-'+W+'-nuovo';
  D.ui_v66={solver_history84:{[old]:{week:W,exported_at:'2027-02-20T10:00:00Z',status:'In attesa'}}};
  messages.length=0;A.equal(R.validate(sol(old),D),false);A.match(messages[0][1],/Crea il file per Colab/);
  R.register(D,payload(neu),map,'','');
  const files={[old]:payload(old),[neu]:payload(neu)};
  const r=await R.recover(sol(old),D,async(w,i)=>JSON.parse(JSON.stringify(files[i])));A.equal(r.ok,true);
  messages.length=0;A.equal(R.validate(sol(old),D),true,JSON.stringify(messages));A.deepEqual(R.identityMap(sol(old),D),map);
  const D2=state();D2.ui_v66={solver_history84:{[old]:{week:W,exported_at:'x'}}};R.register(D2,payload(neu),map,'','');
  files[old]=payload(old,{dipendenti:[{nome:'P00001'}]});
  const r2=await R.recover(sol(old),D2,async(w,i)=>files[i]);A.equal(r2.ok,false);A.deepEqual(r2.diff,['persone']);
  const r3=await R.recover(sol(old),D2,async()=>null);A.equal(r3.reason,'file_mancante');
  ok('calcolo 95.0.0: recuperato se l’input è identico al file nuovo, altrimenti spiegato (persone) e respinto');}

 // 7. Stati dello storico: mai «in esecuzione».
 {const D=state(),id1='solver-'+W+'-uno',id2='solver-'+W+'-due';R.register(D,payload(id1),map,'','');R.register(D,payload(id2),map,'','');
  A.equal(R.statusOf(D.ui_v66.solver_runs96[id1],D).label,'Input creato · risultato non ancora acquisito');
  R.markRead(sol(id1),D);A.match(R.statusOf(D.ui_v66.solver_runs96[id1],D).label,/Risultato disponibile · Completo/);
  R.markImported(sol(id1),D);A.equal(R.statusOf(D.ui_v66.solver_runs96[id1],D).label,'Importato (soluzione A)');
  R.markImported(sol(id2,{solver_solution_mode:'B_STRAORDINARIO_EQUO'}),D);
  A.match(R.statusOf(D.ui_v66.solver_runs96[id1],D).label,/Sostituito/);A.equal(D.ui_v66.solver_runs96[id2].choice,'B');
  const id3='solver-'+W+'-tre';R.register(D,payload(id3),map,'','');D.turni_db['ROSSI ANNA'].fte=30;
  A.equal(R.statusOf(D.ui_v66.solver_runs96[id3],D).label,'Non più compatibile');
  const part=R.resultSummary({soluzioni:{A:sol(id1,{esito_v93:{codice:'PARZIALE',importabile:true}}),B:sol(id1,{esito_v93:{codice:'NESSUNA_PROPOSTA',importabile:false}})}});
  A.equal(part.A.esito,'parziale');A.equal(part.B.esito,'non_utilizzabile');
  A.equal(R.resultSummary(sol(id1,{mancanze:{reparti:{fasce_con_mancanza:3}}})).A.esito,'completo_avvisi');
  const html=R.renderHistory(D,(f,a)=>'data-go="'+f+'"');A.match(html,/Sostituito/);A.doesNotMatch(html,/in esecuzione|In attesa/i);
  ok('stati: input creato, risultato disponibile, completo/parziale/non utilizzabile, importato, sostituito, non più compatibile');}

 // 8. Doppione: stesso input non ancora usato riconosciuto; dopo il risultato non è più proposto.
 {const D=state(),id='solver-'+W+'-uno';R.register(D,payload(id),map,'','');
  A.equal(R.duplicateOf(D,payload('solver-'+W+'-due')).id,id);R.markRead(sol(id),D);A.equal(R.duplicateOf(D,payload('solver-'+W+'-due')),null);
  ok('esportazione doppia con dati identici riconosciuta (riuso proposto)');}

 // 9. ZIP: file nella radice o in una cartella; ambiguo, pilota, vuoto respinti.
 {const mk=async files=>{const z=new Zip();for(const [k,v] of Object.entries(files))z.file(k,v);return Zip.loadAsync(await z.generateAsync({type:'nodebuffer'}));};
  A.equal(R.pickZip(await mk({'pianificazione_unificata.json':'{}','solver_report.pdf':'x'})).name,'pianificazione_unificata.json');
  A.equal(R.pickZip(await mk({'risultato_2027/pianificazione_unificata.json':'{}','__MACOSX/risultato_2027/._pianificazione_unificata.json':'x'})).name,'risultato_2027/pianificazione_unificata.json');
  await A.rejects((async()=>R.pickZip(await mk({'a/pianificazione_unificata.json':'{}','b/pianificazione_unificata.json':'{}'})))(),/più risultati/);
  await A.rejects((async()=>R.pickZip(await mk({'pilota_orario_v91_NON_IMPORTARE.json':'{}'})))(),/prova pilota/);
  A.equal(R.pickZip(await mk({'leggimi.txt':'x'})),null);
  ok('ZIP: riconosciuto anche dentro una cartella; risultati multipli, prova pilota e archivio senza risultato respinti');}

 // 10. Import atomico: un errore dopo la modifica rimette i dati com'erano (stesso oggetto).
 {const D=state(),before=JSON.stringify(D),ref=D;
  await A.rejects(R.atomic(async()=>{D.entries.LUN=[];D.nuovo=1;throw Error('salvataggio non riuscito');},D),/salvataggio/);
  A.equal(JSON.stringify(D),before);A.equal(ref,D);
  ok('import atomico: errore di salvataggio → dati in memoria identici a prima');}

 // 11. Versioni e modalità di arresto nel file per Colab (prima app_version = v74_MEMORIA_ROTAZIONI_CERTIFICATA).
 {const D=state(),p=payload('solver-'+W+'-uno');p.app_version='v74_MEMORIA_ROTAZIONI_CERTIFICATA';R.decoratePayload(p,D);
  A.equal(p.app_version,GOPVVersion.version);A.deepEqual(p.versioni_v96,{desktop:GOPVVersion.version,protocollo:'v80_COPERTURA_REPARTI',motore_atteso:GOPVVersion.solver.build,notebook_atteso:GOPVVersion.solver.notebook,protocollo_dati:GOPVVersion.solver.dati});
  A.equal(p.config.arresto_v96.modalita,'bilanciata');A.equal(p.config.arresto_v96.stallo_s,180);
  D.scheduler_cfg.arresto_v96={modalita:'rapida'};const q=payload('x');R.decoratePayload(q,D);A.equal(q.config.tempo_max_a_s,600);A.equal(q.config.arresto_v96.stallo_s,60);
  D.scheduler_cfg.arresto_v96={modalita:'approfondita'};const r=payload('x');R.decoratePayload(r,D);A.equal(r.config.arresto_v96.stallo_s,null);A.equal(r.config.tempo_max_a_s,1200);
  D.scheduler_cfg.arresto_v96={modalita:'personalizzata',stallo_min:7};const s=payload('x');R.decoratePayload(s,D);A.equal(s.config.arresto_v96.stallo_s,420);
  ok('versioni reali nel file (programma, motore, notebook, protocollo) e modalità Rapida/Bilanciata/Approfondita/Personalizzata');}
 // 12. Il motore dichiarato nel programma è quello incluso (stessa build).
 {const src=require('fs').readFileSync(require('path').join(__dirname,'../solver/presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'),'utf8');
  const builds=[...src.matchAll(/^_V9\d_ENGINE_BUILD = '([^']+)'/gm)].map(m=>m[1]);A.equal(builds.at(-1),GOPVVersion.solver.build);
  const nb=JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'../solver/1_APRI_QUESTO_SU_COLAB.ipynb'),'utf8'));
  A.match(nb.cells.map(c=>c.source.join('')).join('\n'),new RegExp("NOTEBOOK_VERSION = '"+GOPVVersion.solver.notebook+"'"));
  ok('version.js: build del motore e versione del notebook coincidono con i file inclusi nell’installer');}
 console.log(`\n${n} controlli superati`);
})().catch(e=>{console.error(e);process.exit(1);});
