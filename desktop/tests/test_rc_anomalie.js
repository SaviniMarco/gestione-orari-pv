'use strict';
// Consolidamento RC (audit indipendente 12/12 su 97.0.0, commit 746652e): anomalie RC-01, RC-02, RC-05 nel controllo
// finale (week-audit83, lo stesso usato dal server per validare e pubblicare) e nel controllo prima di Colab.
// Dati sintetici. Ogni blocco falliva sulla versione 746652e.
const a=require('node:assert/strict');
const audit=require('../app/week-audit83');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function state({keys={},fte=20,from='09:00',to='13:00',v={},l={},db={}}={}){const entries={};DAYS.forEach((g,i)=>entries[g]=i<5?[{dipendente:'X',e1:from,u1:to}]:[]);
 return {week_start:'2026-11-23',turni_db:{X:{fte,giorni_lav_contratto:5,riposi_min:2,matricola:'1',...keys,...db}},entries,
  scheduler_cfg:{apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'13:00'])),chiuso_gg:{SAB:true,DOM:true},presidio_min_default:1,chiusura_policy:'riposo_tutti',
  rules_v61:{vincoli:{chiavi_apertura:'hard',chiavi_chiusura:'hard',...v},limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1,...l}}}};}
const codes=r=>[...new Set(r.errors.map(e=>e.code))].sort();
const run=s=>audit.forState(s).auditSchedule();
// ---------- RC-01 chiavi ----------
{const none=run(state());a.equal(none.ok,false,'nessuno ha le chiavi con regola obbligatoria: NON valido');a.deepEqual(codes(none),['CHIAVI_APERTURA','CHIAVI_CHIUSURA']);
 a.equal(none.errors.filter(e=>e.code==='CHIAVI_APERTURA').length,5,'un errore per ogni giorno aperto');
 a.deepEqual(codes(run(state({keys:{chiavi_apertura:true}}))),['CHIAVI_CHIUSURA'],'solo apertura: manca la chiusura');
 a.deepEqual(codes(run(state({keys:{chiavi_chiusura:true}}))),['CHIAVI_APERTURA'],'solo chiusura: manca l’apertura');
 a.equal(run(state({keys:{chiavi_apertura:true,chiavi_chiusura:true}})).ok,true,'entrambe: valido');
 a.equal(run(state({v:{chiavi_apertura:'off',chiavi_chiusura:'off'}})).ok,true,'regola disattivata: non blocca');
 a.equal(run(state({v:{chiavi_apertura:'soft',chiavi_chiusura:'soft'}})).ok,true,'regola preferenziale: non blocca');
 a.equal(run(state({l:{apertura_min_chiavi:0,chiusura_min_chiavi:0}})).ok,true,'minimo 0: non blocca');
 a.deepEqual(codes(run(state({v:{chiavi_chiusura:'off'}}))),['CHIAVI_APERTURA'],'apertura e chiusura distinte');
 console.log('PASS RC-01 controllo finale: senza abilitati la regola obbligatoria blocca; off/preferenziale/minimo 0 no; apertura e chiusura distinte');}
// controllo prima di Colab (feasibility92) sullo stesso caso
// ---------- RC-02 ore contrattuali in minuti ----------
{const K={chiavi_apertura:true,chiavi_chiusura:true};
 const r1=run(state({keys:K,fte:20.25}));a.equal(r1.ok,false,'20 h contro 20,25: non più accettato in silenzio');
 const e1=r1.errors.find(e=>e.code==='ORE_CONTRATTUALI');a.equal(e1.delta_min,-15);a.equal(e1.direction,'mancanti');a.equal(e1.planned_min,1200);a.equal(e1.due_min,1215);
 a.match(e1.message,/mancano 15 min/);
 const r2=run(state({keys:K,fte:19.75}));a.match(r2.errors.find(e=>e.code==='ORE_CONTRATTUALI').message,/15 min in più/,'eccedenti distinte dalle mancanti');
 // contratti tipici: pianificazione esatta (passi di 15 min) = valido, 15 minuti in meno = errore
 for(const fte of [16,18,20,24,25,30,32,36,37.5,38,40]){const day=fte/5,m=Math.round(day*60),to=`${String(9+Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  const s=state({keys:K,fte,to});s.scheduler_cfg.chiusura_gg=Object.fromEntries(DAYS.map(g=>[g,'21:00']));s.scheduler_cfg.presidio_min_default=0;
  const ok=run(s);a.equal(ok.errors.filter(e=>e.code==='ORE_CONTRATTUALI').length,0,`${fte} h esatte`);
  s.entries.LUN[0].u1=`${String(9+Math.floor((m-15)/60)).padStart(2,'0')}:${String((m-15)%60).padStart(2,'0')}`;
  a.match(run(s).errors.find(e=>e.code==='ORE_CONTRATTUALI')?.message||'',/mancano 15 min/,`${fte} h meno 15 minuti`);}
 // frazione non rappresentabile a passi di 15 minuti: avviso visibile (granularità), non errore
 const fr=run(state({keys:K,fte:20.1}));a.equal(fr.ok,true);a.ok(fr.warnings.some(w=>w.code==='ORE_CONTRATTUALI_GRANULARITA'),'resto di granularità visibile');
 const fr2=run(state({keys:K,fte:20.2}));a.equal(fr2.ok,false,'20,2 h → 20,25 pianificabili (round del motore): 20 h è 15 min in meno');
 // modalità preferenziale: scostamento visibile come avviso
 const so=run(state({keys:K,fte:20.25,v:{ore_contrattuali:'soft'}}));a.equal(so.ok,true);a.ok(so.warnings.some(w=>w.code==='ORE_CONTRATTUALI'));
 console.log('PASS RC-02: confronto in minuti; 15 min mancanti o in più = errore; contratti 16…40 e 37,5 esatti; resto di granularità come avviso; preferenziale = avviso');}
// ---------- RC-05 storico domeniche ----------
{const wk=()=>{const e={};DAYS.forEach((g,i)=>e[g]=i<5?[{dipendente:'X',e1:'09:00',u1:'13:00'}]:[]);return e;};
 const S={week_start:'2026-11-23',turni_db:{X:{fte:20}},entries:wk(),week_archive:{},week_status_by_week:{},scheduler_cfg:{}};
 for(const w of ['2026-11-02','2026-11-09']){S.week_archive[w]={status:'pubblicata',entries:wk(),contratti:audit.contractSnapshot(S)};S.week_status_by_week[w]='pubblicata';}
 a.deepEqual(audit.sundayLedger(S,'X').dates,['2026-11-08','2026-11-15']);
 S.turni_db.X.off_days_fissi=['DOM'];
 a.deepEqual(audit.sundayLedger(S,'X').dates,['2026-11-08','2026-11-15'],'il cambio di contratto non cancella le domeniche già confermate');
 a.equal(audit.sundayLedger(S,'X').incerto,false);
 // archivio senza fotografia (database esistenti): si usa il contratto attuale ma è segnalato
 for(const w of ['2026-11-02','2026-11-09'])delete S.week_archive[w].contratti;
 const m=audit.sundayLedger(S,'X');a.equal(m.incerto,true);a.deepEqual(m.senza_fotografia,['2026-11-02','2026-11-09']);
 S.entries.DOM=[];const r=audit.forState(S).auditSchedule();a.ok(r.warnings.some(w=>w.code==='STORICO_DOMENICHE_INCERTO'),'segnalato, non inventato');
 // persona assunta dopo: assente dalla fotografia = nessuna domenica contata
 S.week_archive['2026-11-02'].contratti={};S.week_archive['2026-11-09'].contratti={};S.turni_db.X.off_days_fissi=[];
 a.deepEqual(audit.sundayLedger(S,'X').dates,['2026-11-08','2026-11-15'],'persona senza riga nella fotografia: si leggono i turni archiviati');
 console.log('PASS RC-05: domeniche confermate lette con il contratto dell’epoca; archivi vecchi segnalati (STORICO_DOMENICHE_INCERTO)');}
// ---------- RC-09 assenza dopo la pubblicazione (decisione Marco 12/12: vale le ore del turno pubblicato) ----------
{const K={chiavi_apertura:true,chiavi_chiusura:true};
 const mk=()=>{const s=state({keys:K,fte:20,to:'13:00'});s.scheduler_cfg.chiusura_gg=Object.fromEntries(DAYS.map(g=>[g,'21:00']));s.scheduler_cfg.presidio_min_default=0;
  s.entries.LUN=[{dipendente:'X',e1:'09:00',u1:'13:30'}];s.entries.MAR=[{dipendente:'X',e1:'09:00',u1:'12:30'}];return s;};
 const s=mk();a.equal(run(s).errors.filter(e=>e.code==='ORE_CONTRATTUALI').length,0,'20 h pianificate (4,5 + 3,5 + 3×4)');
 s.versioni_settimana_v271={[s.week_start]:{preventivo:{at:'x',entries:JSON.parse(JSON.stringify(s.entries))}}};
 s.entries.LUN=[{dipendente:'X',causale:'MALATTIA'}];
 const r=run(s);a.equal(r.errors.filter(e=>e.code==='ORE_CONTRATTUALI').length,0,'malattia sul turno pubblicato da 4,5 h: dovute 15,5 h = pianificate');
 // senza preventivo pubblicato resta la quota giornaliera del contratto (20/5 = 4 h): 15,5 contro 16
 const s2=mk();s2.entries.LUN=[{dipendente:'X',causale:'MALATTIA'}];
 a.match(run(s2).errors.find(e=>e.code==='ORE_CONTRATTUALI')?.message||'',/mancano 30 min/,'senza preventivo: quota giornaliera');
 // giorno già assente nel preventivo (ferie decise prima): quota giornaliera, come prima
 const s3=mk();s3.entries.LUN=[{dipendente:'X',causale:'FERIE'}];s3.entries.MAR=[{dipendente:'X',e1:'09:00',u1:'13:00'}];
 s3.versioni_settimana_v271={[s3.week_start]:{preventivo:{at:'x',entries:JSON.parse(JSON.stringify(s3.entries))}}};
 a.equal(run(s3).errors.filter(e=>e.code==='ORE_CONTRATTUALI').length,0,'ferie nel preventivo: 4 h di quota, 16 h pianificate');
 console.log('PASS RC-09: assenza dopo la pubblicazione = ore del turno pubblicato; senza preventivo o con assenza già pubblicata = quota del contratto');}
