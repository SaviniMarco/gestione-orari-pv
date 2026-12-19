'use strict';
// D-385 (decisione Marco 19/12): trattamento delle ore dei giorni chiusi scelto nel Calendario annuale, data per data.
// Festività chiusa senza scelta = «Scala le ore a tutti». Dati SINTETICI.
const a=require('node:assert/strict');
globalThis.GOPVFestivi=require('../app/festivi95.js');globalThis.GOPV86=require('../app/productivity86.js');
const C=require('../app/calendario330.js'),W=require('../app/week-audit83.js');globalThis.GOPVWeekAudit=W;globalThis.GOPVCal=C;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],all=v=>Object.fromEntries(DAYS.map(g=>[g,v]));
const base=(policy)=>({week_start:'2026-12-21',week_status:'bozza',produttivita:{},
 scheduler_cfg:{apertura_gg:all('09:00'),chiusura_gg:all('20:00'),chiuso_gg:{},presidio_min_default:3,presidio_min_fasce:{},
  ...(policy?{chiusura_policy:policy}:{}),chiusura_policy_gg:all('default')}});
const pol=(D,g)=>W.effectiveConfig(D).chiusura_policy_gg?.[g];

// 1. Senza calendario: nessun cambiamento (stesso oggetto di prima)
{const D=base();a.equal(W.effectiveConfig(D),D.scheduler_cfg,'1: senza chiusure la configurazione resta la stessa');}
// 2. Natale chiuso (regola festività) senza scelta: venerdì 25/12/2026 = scala a tutti
{const D=base();C.setHoliday(D,'Natale',{chiuso:true});const cfg=W.effectiveConfig(D);
 a.equal(cfg.chiuso_gg.VEN,true,'2: Natale chiuso');a.equal(cfg.chiusura_policy_gg.VEN,'scala_tutti','2: predefinito festività = scala a tutti');
 a.equal(cfg.chiusura_policy_gg.LUN,'default','2: gli altri giorni non cambiano');
 a.equal(D.scheduler_cfg.chiusura_policy_gg.VEN,'default','2: la regola generale salvata non viene toccata');
 a.deepEqual(C.closureTreatment(D,'2026-12-25'),{v:'scala',src:'F',label:'Natale (predefinito per le festività)'});}
// 3. Regola della festività: riposo per tutti
{const D=base();C.setHoliday(D,'Natale',{chiuso:true,ore:'riposo'});a.equal(pol(D,'VEN'),'riposo_tutti','3: festività riposo per tutti');
 a.equal(D.calendario_v330.festivita.Natale.ore,'riposo');
 a.throws(()=>C.setHoliday(D,'Natale',{chiuso:true,ore:'boh'}),/non valido/,'3: valore non valido rifiutato');}
// 4. Scelta della singola data vince sulla festività
{const D=base();C.setHoliday(D,'Natale',{chiuso:true,ore:'riposo'});C.setClosureTreatment(D,'2026-12-25','flag');
 a.equal(pol(D,'VEN'),'riposo_flag_scala_ore','4: scelta della data');C.setClosureTreatment(D,'2026-12-25',null);a.equal(pol(D,'VEN'),'riposo_tutti','4: tolta la scelta torna la festività');}
// 5. Chiusura come evento del giorno su una festività (senza regola) = predefinito; su un giorno normale = regola generale
{const D=base();C.setDayOpening(D,'2026-12-25',{chiuso:true});a.equal(pol(D,'VEN'),'scala_tutti','5: evento Chiusura a Natale = scala');
 C.setDayOpening(D,'2026-12-23',{chiuso:true});a.equal(W.effectiveConfig(D).chiuso_gg.MER,true);a.equal(pol(D,'MER'),'default','5: chiusura di un giorno qualsiasi = regola generale');
 C.setClosureTreatment(D,'2026-12-23','riposo');a.equal(pol(D,'MER'),'riposo_tutti','5: scelta su chiusura qualsiasi');}
// 6. Domenica chiusa ogni settimana che coincide con una festività: NON prende il predefinito (Pasqua 2027 = 28/03)
{const D=base();D.week_start='2027-03-22';D.scheduler_cfg.chiuso_gg={DOM:true};const cfg=W.effectiveConfig(D);
 a.equal(cfg.chiusura_policy_gg?.DOM,'default','6: domenica chiusa per regola generale resta alla regola generale');}
// 7. Giorno aperto a Natale (orario speciale): nessun trattamento di chiusura
{const D=base();C.setHoliday(D,'Natale',{a:'10:00',b:'13:00'});C.setClosureTreatment(D,'2026-12-25','riposo');const cfg=W.effectiveConfig(D);
 a.equal(cfg.chiuso_gg.VEN,false);a.equal(cfg.chiusura_policy_gg.VEN,'default','7: giorno aperto = nessun trattamento');}
// 8. Settimana pubblicata: fotografia v3 conserva il trattamento; cambiarlo dopo non tocca la settimana
{const D=base();C.setHoliday(D,'Natale',{chiuso:true});D.week_status='pubblicata';D.week_status_by_week={'2026-12-21':'pubblicata'};
 const s=C.freeze(D,'2026-12-21');a.equal(s.v,3);a.equal(s.days[4].chiusura_ore,'scala');a.equal(s.days[0].chiusura_ore,null);
 C.setHoliday(D,'Natale',{chiuso:true,ore:'riposo'});a.equal(pol(D,'VEN'),'scala_tutti','8: la settimana pubblicata resta con le ore scalate');}
// 9. Fotografia vecchia (v2): regola generale di allora, come prima di questa versione
{const D=base();C.setHoliday(D,'Natale',{chiuso:true});D.week_status='pubblicata';D.week_status_by_week={'2026-12-21':'pubblicata'};
 const s=C.freeze(D,'2026-12-21');s.v=2;s.days.forEach(x=>delete x.chiusura_ore);
 a.equal(W.effectiveConfig(D).chiuso_gg.VEN,true);a.equal(pol(D,'VEN'),'default','9: fotografia v2 = regola generale');}
// 10. Regola generale per il pannello: corrispondenza con scheduler_cfg.chiusura_policy
a.equal(C.generalTreatment({}),'flag');a.equal(C.generalTreatment({chiusura_policy:'riposo_tutti'}),'riposo');a.equal(C.generalTreatment({chiusura_policy:'scala_tutti'}),'scala');
// 11. Ore dovute del controllo finale (40 h su 5 giorni, Natale venerdì): scala 32 h; riposo 40 h; flag solo per chi ce l'ha
{globalThis.GOPVHours=require('../app/hours.js');
 const D=base();D.entries=Object.fromEntries(DAYS.map(g=>[g,[]]));D.gruppi_presidio=[];D.scheduler_cfg.presidio_min_default=0;
 D.turni_db={'ROSSI A':{nome:'ROSSI A',fte:40,giorni_lav_contratto:5,gruppo_presidio:'X'},'BIANCHI B':{nome:'BIANCHI B',fte:40,giorni_lav_contratto:5,gruppo_presidio:'X',chiusura_come_riposo:true}};
 const due=()=>{const d=W.forState(D).auditSchedule().due;return Object.fromEntries(Object.entries(d).map(([k,v])=>[k,v.dovute_h??v.target]));};
 a.deepEqual(due(),{'ROSSI A':40,'BIANCHI B':40},'11: settimana aperta tutta');
 C.setHoliday(D,'Natale',{chiuso:true});a.deepEqual(due(),{'ROSSI A':32,'BIANCHI B':32},'11: Natale chiuso = scala a tutti (anche a chi ha il flag)');
 C.setHoliday(D,'Natale',{chiuso:true,ore:'riposo'});a.deepEqual(due(),{'ROSSI A':40,'BIANCHI B':40},'11: riposo per tutti');
 C.setClosureTreatment(D,'2026-12-25','flag');a.deepEqual(due(),{'ROSSI A':32,'BIANCHI B':40},'11: flag sulla data');
 D.scheduler_cfg.chiusura_dip_policy_gg={VEN:{'ROSSI A':'riposo'}};a.deepEqual(due(),{'ROSSI A':40,'BIANCHI B':40},'11: eccezione della persona vince');}
console.log('test_chiusure385: 11 scenari PASS');
