'use strict';
// Revisione straordinaria 17/12 (audit indipendente su 98.6.0, commit 46a5bf1): anomalie 04–09 a livello di logica,
// senza browser. Ogni blocco riproduce lo scenario dell'audit con dati SINTETICI e verifica il comportamento corretto.
// Le anomalie 01–03 (validazione, straordinari tra settimane, ripristino) sono in test_rs_anomalie_ui.js (programma reale).
const a=require('node:assert/strict');
globalThis.__GOPV_TODAY__='2026-12-30';process.env.GOPV_TEST_TODAY='2026-12-30';
globalThis.GOPVFestivi=require('../app/festivi95.js');globalThis.GOPV86=require('../app/productivity86.js');
globalThis.GOPVHours=require('../app/hours.js');
const C=require('../app/calendario330.js'),W=require('../app/week-audit83.js');globalThis.GOPVWeekAudit=W;globalThis.GOPVCal=C;
const O=require('../app/opening90.js'),AP=require('../app/approval83.js'),R=require('../app/resoconto99.js'),SV=require('../app/salvataggi97.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],clone=x=>JSON.parse(JSON.stringify(x));
const all=v=>Object.fromEntries(DAYS.map(g=>[g,v]));
const _si=globalThis.setInterval;globalThis.setInterval=()=>0;const Z=require('../app/zucchetti95.js');globalThis.setInterval=_si;
const only=process.argv[2];const run=(id,f)=>{if(only&&only!==id)return;f();};

// ── 04 · Fotografia della settimana pubblicata vs nuove regole generali ──
run('04',()=>{
 const D={week_start:'2026-12-07',week_status:'pubblicata',week_status_by_week:{'2026-12-07':'pubblicata'},produttivita:{},
  scheduler_cfg:{apertura_gg:all('09:00'),chiusura_gg:all('20:00'),chiuso_gg:{},presidio_min_default:3,presidio_min_fasce:{}}};
 // al momento della pubblicazione il programma fotografa la settimana (anche senza periodi/eccezioni nel calendario)
 C.freeze(D,'2026-12-07');
 a.ok(D.calendario_v330?.congelate?.['2026-12-07'],'04: fotografia salvata anche con calendario vuoto');
 // dopo la pubblicazione l'orario generale passa alle 10:00
 D.scheduler_cfg.apertura_gg=all('10:00');
 const cfg=W.effectiveConfig(D);
 a.equal(cfg.apertura_gg.LUN,'09:00','04: la settimana pubblicata resta con l’apertura delle 09:00 usata alla pubblicazione');
 a.equal(O.effective(D,'MAR').a,'09:00','04: stessa apertura per opening90');
 // presidio generale e Money Time cambiati dopo: la settimana pubblicata tiene quelli di allora
 D.scheduler_cfg.presidio_min_default=5;D.scheduler_cfg.money_time_v100={mode:'manuale',soglia:60};
 const c2=W.effectiveConfig(D);a.equal(c2.presidio_min_fasce.LUN['10:00'],3,'04: presidio minimo di allora');a.equal(c2.money_time_gg_v330.LUN.soglia,80,'04: Money Time di allora');
 // evento (chiusura) aggiunto nel libro annuale dopo la pubblicazione: non cambia la settimana pubblicata
 D.produttivita.annual86={version:1,years:{2026:{events:{'2026-12-08':{type:'Chiusura'}},weeks:{},traffic:{}}},overrides:{},audit:[]};
 a.notEqual(W.effectiveConfig(D).chiuso_gg.MAR,true,'04: eventi di allora');
 // regole di reparto: il minimo di un reparto alzato dopo la pubblicazione non cambia il controllo della settimana pubblicata
 const R0={...st03(),week_start:'2027-03-01',week_status:'bozza',week_status_by_week:{}};R0.gruppi_presidio=[{nome:'V',min:1}];
 R0.scheduler_cfg.chiusura='13:00';R0.scheduler_cfg.chiuso_gg={MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true};R0.scheduler_cfg.chiusura_policy='riposo_tutti';R0.turni_db.A.fte=4;
 R0.entries.LUN=[{dipendente:'A',_grp:'V',dept:'V',e1:'09:00',u1:'13:00'}];
 const base=W.forState(R0).auditSchedule().errors.length;
 R0.week_status='pubblicata';R0.week_status_by_week={'2027-03-01':'pubblicata'};C.freeze(R0,'2027-03-01');
 R0.gruppi_presidio=[{nome:'V',min_persone:3}];a.ok(W.forState({...R0,week_status:'bozza',week_status_by_week:{}}).auditSchedule().errors.length>base,'04: (controprova) con il minimo nuovo ci sarebbero violazioni');
 a.equal(W.forState(R0).auditSchedule().errors.length,base,'04: regole di reparto di allora');
 // una settimana NON definitiva usa le regole nuove
 const B={...clone(D),week_start:'2026-12-14',week_status:'bozza',week_status_by_week:{'2026-12-07':'pubblicata'}};
 a.equal(W.effectiveConfig(B).apertura_gg.LUN,'10:00','04: le settimane in bozza usano le regole attuali');
 console.log('PASS 04 la fotografia della settimana pubblicata conserva aperture e presidio generali di allora');
});

// ── 05 · Registro versioni: rimozione di una sola settimana ──
run('05',()=>{
 const pv={at:'2026-12-06T10:00:00Z',ore:8,entries:{LUN:[{dipendente:'A',e1:'09:00',u1:'17:00'}]}};
 const prev={versioni_settimana_v271:{'2026-11-30':{preventivo:pv},'2026-12-07':{preventivo:clone(pv)}}};
 const next={versioni_settimana_v271:{'2026-12-07':{preventivo:clone(pv)}}};
 const r=AP.validateVersions(next,prev);
 a.ok(r&&r.approvalRejected,'05: cancellare la settimana 30/11 dal registro deve essere respinto');
 a.match(r.error,/2026-11-30/);
 // registro intero rimosso: anche questo è una cancellazione del preventivo (il reset esplicito passa dal punto di ripristino)
 const r2=AP.validateVersions({},prev);a.ok(r2&&r2.approvalRejected,'05: togliere tutto il registro con un salvataggio normale è respinto');
 // il reset esplicito confermato resta possibile
 a.equal(AP.validateVersions({},prev,{reset:true}),null,'05: reset esplicito ammesso');
 // aggiungere una settimana nuova è sempre ammesso
 a.equal(AP.validateVersions({versioni_settimana_v271:{...clone(prev.versioni_settimana_v271),'2026-12-14':{preventivo:clone(pv)}}},prev),null);
 console.log('PASS 05 il registro versioni non perde una settimana pubblicata con un salvataggio normale');
});

// ── 06 · Preventivo vs attuale: stesso orario, reparto diverso ──
run('06',()=>{
 const pv={LUN:[{dipendente:'A',e1:'09:00',u1:'13:00',dept:'CASSA',_grp:'CASSA'}]};
 const cur={LUN:[{dipendente:'A',e1:'09:00',u1:'13:00',dept:'TESSILE',_grp:'TESSILE'}]};
 const d=R.diff(pv,cur);
 a.equal(d.giorni,1,'06: cambio di reparto a parità di orario = una differenza');
 a.equal(d.min,0,'06: nessuna differenza di ore');
 a.equal(d.rows[0].giorni[0].tipo,'organizzativa');a.match(d.rows[0].giorni[0].dopo,/TESSILE/);
 a.equal(d.organizzative,1);a.equal(d.quantitative,0);
 // fascia di reparto (reparti_assegnati) e attività sono differenze organizzative; un cambio d'ora è quantitativo
 const c2={LUN:[{dipendente:'A',e1:'09:00',u1:'13:00',dept:'CASSA',_grp:'CASSA',reparti_assegnati:[{gruppo:'TESSILE',da:'11:00',a:'13:00',forzata:true}]}]};
 a.equal(R.diff(pv,c2).organizzative,1,'06: fascia in altro reparto');
 const c3={LUN:[{dipendente:'A',e1:'09:00',u1:'13:00',dept:'CASSA',_grp:'CASSA',attivita:[{id:'scarico',da:'09:00',a:'10:00'}]}]};
 a.equal(R.diff(pv,c3).organizzative,1,'06: attività');
 const c4={LUN:[{dipendente:'A',e1:'09:00',u1:'14:00',dept:'CASSA',_grp:'CASSA'}]};
 const d4=R.diff(pv,c4);a.equal(d4.quantitative,1);a.equal(d4.organizzative,0);a.equal(d4.min,60);
 // stesso orario e stesso reparto: nessuna differenza (anche se cambia solo un campo tecnico come _slot)
 a.equal(R.diff(pv,{LUN:[{...pv.LUN[0],_slot:3}]}).giorni,0);
 // il resoconto classifica la settimana come modificata
 const S={week_start:'2026-12-07',week_status:'pubblicata',week_status_by_week:{'2026-12-07':'pubblicata'},entries:cur,
  versioni_settimana_v271:{'2026-12-07':{preventivo:{at:'x',entries:pv}}}};
 a.equal(R.week(S,'2026-12-07').code,'mod','06: settimana modificata dopo la pubblicazione');
 console.log('PASS 06 reparto, fascia di reparto e attività cambiati sono differenze organizzative, separate da quelle di ore');
});

// ── 07 · Quadratura budget con un giorno chiuso a zero e un giorno ancora da stimare ──
run('07',()=>{
 const D={week_start:'2026-12-21',week_status_by_week:{},produttivita:{giorni:Array.from({length:7},()=>({ricavi_bdg:0})),
   annual86:{version:1,years:{2026:{weeks:{'2026-12-21':{budget:{sales:70000}}},traffic:{},events:{}}},overrides:{},audit:[]}},
  scheduler_cfg:{apertura_gg:all('09:00'),chiusura_gg:all('20:00'),chiuso_gg:{DOM:true}}};
 // 5 giorni ufficiali per 50.000, domenica chiusa a 0, sabato da stimare
 ['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25'].forEach(d=>C.setBudget(D,d,10000));C.setBudget(D,'2026-12-27',0);
 const wb=C.weekBudget(D,'2026-12-21','uniforme');
 a.equal(Math.round(wb.totale),70000);
 a.equal(wb.days[5].tipo,'stimato');a.equal(Math.round(wb.days[5].v),20000);
 a.notEqual(wb.quadra,false,'07: con un giorno ancora stimato non è una mancata quadratura');
 a.equal(wb.scarto,null,'07: nessuno scarto finché manca un giorno');
 a.equal(wb.completo,false);a.equal(wb.giorni_mancanti,1);a.equal(wb.giorni_chiusi,1);
 // completato il sabato con 20.000: quadra
 C.setBudget(D,'2026-12-26',20000);const w2=C.weekBudget(D,'2026-12-21','uniforme');
 a.equal(w2.quadra,true);a.equal(w2.scarto,0);a.equal(w2.completo,true);
 // ufficiale oltre il settimanale: segnalato come incoerente, nessun valore ufficiale cambiato
 C.setBudget(D,'2026-12-26',30000);const w3=C.weekBudget(D,'2026-12-21','uniforme');
 a.equal(w3.quadra,false);a.equal(w3.scarto,10000);a.equal(w3.incoerente,true);a.equal(C.budgetOf(D,'2026-12-26'),30000);
 // giorno aperto con budget ufficiale 0 (deciso) ≠ budget mancante
 C.setBudget(D,'2026-12-26',0);const w4=C.weekBudget(D,'2026-12-21','uniforme');a.equal(w4.days[5].tipo,'ufficiale');a.equal(w4.giorni_mancanti,0);a.equal(w4.scarto,-20000);
 console.log('PASS 07 budget: giorno chiuso, giorno da stimare, completezza e scostamento distinti (niente falso −20.000)');
});

// ── 08 · Settimana pubblicata, riaperta e cancellata: stato nel resoconto dopo il cambio settimana ──
run('08',()=>{
 const W0='2026-12-07',ent={LUN:[{dipendente:'A',e1:'09:00',u1:'17:00'}],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]};
 const S={week_start:'2026-12-14',week_status:'bozza',week_status_by_week:{[W0]:'bozza'},entries:{},status_history:[{week_start:W0,status:'pubblicata',at:'x'}],
  week_archive:{[W0]:{status:'bozza',entries:clone(ent)}},versioni_settimana_v271:{[W0]:{preventivo:{at:'x',entries:clone(ent)}}}};
 SV.clearWeek(S,W0);
 const r=R.week(S,W0);
 a.notEqual(r.code,'prev','08: una settimana cancellata non è «Preventivo pubblicato»');
 a.equal(r.code,'mod');a.equal(r.status,'bozza');a.equal(r.min_attuali,0);a.equal(r.cancellata,true);
 a.ok(r.pubblicata_il,'08: la pubblicazione storica resta visibile');
 a.ok(S.versioni_settimana_v271[W0].preventivo,'08: il preventivo resta conservato');
 console.log('PASS 08 settimana pubblicata e poi cancellata: stato reale «modificata/cancellata», preventivo conservato');
});

// ── 09 · Ripristino «Regole, calendario e budget» da un punto senza libro annuale ──
run('09',()=>{
 const old={scheduler_cfg:{a:1},calendario_v330:{version:1},produttivita:{giorni:[]}};// punto creato prima del budget annuale
 const cur={scheduler_cfg:{a:2},calendario_v330:{version:1,budget:{'2026-12-21':{v:5}}},produttivita:{annual86:{version:1,years:{2026:{weeks:{'2026-12-21':{budget:{sales:999}}}}}}}};
 const dif=SV.diff(cur,old,'regole');a.match(dif.join(' '),/budget e ingressi/,'09: anteprima mostra il budget');
 a.match(dif.join(' '),/cancellat|non c/,'09: anteprima dice che il budget verrà tolto');
 SV.apply(cur,clone(old),'regole');
 a.equal(cur.produttivita.annual86,undefined,'09: dopo il ripristino il libro annuale è quello del punto (assente)');
 // campo presente ma vuoto nel punto = ripristinato vuoto; campo con zero = zero
 const old2={produttivita:{annual86:{version:1,years:{}}}};const cur2=clone(cur);SV.apply(cur2,old2,'regole');a.deepEqual(cur2.produttivita.annual86,{version:1,years:{}});
 console.log('PASS 09 ripristino regole e budget: libro annuale assente nel punto = tolto anche ora, con avviso in anteprima');
});

// ── 02 / 03 · Straordinari autorizzati da Colab: per settimana, e solo come margine ──
// (logica del controllo; il percorso reale di importazione e ripristino è in test_rs_anomalie_ui.js)
function st03(extra={}){const E={};DAYS.forEach(g=>E[g]=[]);
 return {week_start:'2027-03-01',week_status_by_week:{},turni_db:{A:{fte:3,giorni_lav_contratto:1,riposi_min:0,gruppo_presidio:'V',chiavi_apertura:true,chiavi_chiusura:true,matricola:'1'}},
  entries:E,gruppi_presidio:[{nome:'V'}],scheduler_cfg:{gran_slot:15,apertura:'09:00',chiusura:'17:00',chiuso_gg:{},presidio_min_default:0,
   rules_v61:{vincoli:{ore_contrattuali:'hard'},limiti:{max_ore_giorno:10,min_ore_turno:1,apertura_min_chiavi:0,chiusura_min_chiavi:0}}},...extra};}
const oreErr=s=>W.forState(s).auditSchedule().errors.filter(x=>x.code==='ORE_CONTRATTUALI');
run('02',()=>{
 const s=st03();s.entries.LUN=[{dipendente:'A',_grp:'V',dept:'V',e1:'09:00',u1:'13:00'}];// 4 h = 3 di contratto + 1 straordinario
 s.straordinari_v375={'2027-03-01':{input_id:'c1',soluzione:'B',per_dipendente:{A:1}}};
 s.last_solver_import_v70={week_start:'2027-03-08',status:'OPTIMAL',mode:'A',overtime_per_employee:{}};// poi importata un'altra settimana
 a.deepEqual(oreErr(s),[],'02: l’importazione di un’altra settimana non toglie lo straordinario autorizzato di questa');
 // archivio vecchio (solo il record unico, stessa settimana): ancora letto
 const l=st03();l.entries.LUN=clone(s.entries.LUN);l.last_solver_import_v70={week_start:'2027-03-01',overtime_per_employee:{A:1}};
 a.deepEqual(oreErr(l),[],'02: compatibilità con il record unico delle versioni precedenti');
 // oltre lo straordinario autorizzato: errore
 const o=clone(s);o.entries.LUN[0].u1='14:00';a.equal(oreErr(o).length,1,'02: 5 h con 1 h autorizzata = 1 h in più');
 console.log('PASS 02 straordinari autorizzati salvati per settimana: importare un’altra settimana non cambia i controlli di questa');
});
run('03',()=>{
 const s=st03();s.entries.LUN=[{dipendente:'A',_grp:'V',dept:'V',e1:'09:00',u1:'13:00'}];s.turni_db.A.fte=4;// contratto 4 h
 s.straordinari_v375={'2027-03-01':{input_id:'c1',soluzione:'B',per_dipendente:{A:2}}};// calcolo precedente con 2 h
 a.deepEqual(oreErr(s),[],'03: pianificazione da 4 h senza straordinari = corretta, non «mancano 2 h»');
 const lg=clone(s);delete lg.straordinari_v375;lg.last_solver_import_v70={week_start:'2027-03-01',overtime_per_employee:{A:2}};
 a.deepEqual(oreErr(lg),[],'03: anche con il record unico delle versioni precedenti');
 // cancellazione e ripristino della settimana tolgono il riferimento al calcolo precedente
 const c=clone(s);SV.clearWeek(c,'2027-03-01');a.equal(c.straordinari_v375?.['2027-03-01'],undefined,'03: cancellare la settimana toglie gli straordinari del calcolo');
 const r=clone(s);SV.apply(r,{week_archive:{'2027-03-01':{entries:clone(s.entries)}}},'settimana','2027-03-01');
 a.equal(r.straordinari_v375?.['2027-03-01'],undefined,'03: ripristinare la settimana toglie gli straordinari del calcolo');
 console.log('PASS 03 straordinari del calcolo = margine massimo; cancellazione e ripristino della settimana li tolgono');
});

// ── 01 · Settimana pubblicata e ripristino di «Persone e contratti» senza chiavi ──
run('01',()=>{
 const s=st03();s.turni_db.A.fte=4;s.scheduler_cfg.rules_v61.limiti.apertura_min_chiavi=1;s.scheduler_cfg.rules_v61.vincoli.apertura_chiavi='hard';
 s.scheduler_cfg.chiusura='13:00';s.scheduler_cfg.chiuso_gg={MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true};s.scheduler_cfg.chiusura_policy='riposo_tutti';
 s.entries.LUN=[{dipendente:'A',_grp:'V',dept:'V',e1:'09:00',u1:'13:00'}];
 const ok=W.forState(s).auditSchedule();a.ok(ok.ok,'01: prima del ripristino la settimana è valida: '+JSON.stringify(ok.errors.map(x=>x.message)));
 s.week_status='pubblicata';s.week_status_by_week={'2027-03-01':'pubblicata'};
 s.versioni_settimana_v271={'2027-03-01':{preventivo:{at:'x',entries:clone(s.entries)}}};
 a.equal(Z.exportBlock(s),null,'01: settimana pubblicata e valida = esportabile');
 // punto di ripristino con la persona senza chiavi
 const old={turni_db:clone(s.turni_db)};old.turni_db.A.chiavi_apertura=false;old.turni_db.A.chiavi_chiusura=false;
 SV.apply(s,old,'persone');
 const now=W.forState(s).auditSchedule();a.equal(now.ok,false,'01: dopo il ripristino il controllo di adesso non è valido');
 const msg=Z.exportBlock(s);a.ok(msg,'01: esportazione Zucchetti bloccata');a.match(msg,/ricontrollata/);
 a.ok(s.versioni_settimana_v271['2027-03-01'].preventivo,'01: il documento pubblicato resta conservato');
 // il server accetta il salvataggio (stato non definitivo cambiato? no) ma non certifica: la validazione salvata non è più la prova
 const prev={...clone(s),turni_db:clone(st03().turni_db)};
 a.equal(AP.validateApproval(clone(s),prev,'ripristino'),null,'01: il ripristino si salva');
 console.log('PASS 01 settimana pubblicata e ripristino persone senza chiavi: «da ricontrollare», Zucchetti bloccato, pubblicato conservato');
});
