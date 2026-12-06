'use strict';
// Fase 10 — moduli del programma senza browser (solo dati sintetici):
// 1. GOPV93Outcome: cosa si può importare (COMPLETO/PARZIALE sì; NESSUNA_PROPOSTA/IMPOSSIBILE/ERRORE no; griglia
//    d'emergenza vuota dei motori precedenti no; file unificato importabile se almeno una soluzione lo è).
// 2. GOPV93Rotation: definizione unica di apertura/chiusura/spezzato e finestra dello storico (anno di riferimento).
// 3. GOPVWeek: «R» = riposo deciso (bloccato per Colab), cella vuota / «-» = giorno libero pianificabile.
// 4. GOPV92Feasibility: turni inseriti a mano non conformi (persona, giorno, fascia, regola) e riposo deciso.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));
const O=require(app('outcome93.js')),R=require(app('rotation93.js')),F=require(app('feasibility92.js'));
const W=require(app('ui90-week-model.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],empty=()=>Object.fromEntries(DAYS.map(d=>[d,[]]));

// 1. esito
const v93=(codice,importabile,extra={})=>({solver_status:importabile?'FEASIBLE':'UNKNOWN',turni:empty(),esito_v93:{codice,importabile,messaggio:'m',conflitti_turni_manuali:[],...extra}});
a.equal(O.classify(v93('COMPLETO',true)).importabile,true);
a.equal(O.classify(v93('PARZIALE',true)).importabile,true);
for(const c of ['NESSUNA_PROPOSTA','IMPOSSIBILE','ERRORE_TECNICO'])a.equal(O.classify(v93(c,false)).importabile,false,c);
a.equal(O.classify(v93('NESSUNA_PROPOSTA',true)).importabile,false,'un esito non importabile resta tale anche se il flag è incoerente');
const legacy=empty();legacy.LUN=[{nome:'X',tipo:'riposo',e1:'',u1:''}];legacy.MAR=[{nome:'Y',e1:'09:00',u1:'13:00',manual_source:'locked'}];
const em=O.classify({solver_status:'PARTIAL',solver_solution_mode:'A_CON_MANCANZE_EMERGENZA',turni:legacy});
a.equal(em.importabile,false);a.equal(em.codice,'NESSUNA_PROPOSTA');a.match(em.messaggio,/griglia vuota/);
const ok=empty();ok.LUN=[{nome:'X',e1:'09:00',u1:'15:00'}];
a.equal(O.classify({solver_status:'FEASIBLE',solver_solution_mode:'A_COMPLETA',turni:ok}).codice,'COMPLETO');
a.equal(O.classify({solver_status:'PARTIAL',solver_solution_mode:'A_CON_MANCANZE',turni:ok}).codice,'PARZIALE');
const uni=O.classify({soluzioni:{A:v93('NESSUNA_PROPOSTA',false),B:{...v93('PARZIALE',true),turni:ok}}});
a.equal(uni.importabile,true);a.equal(uni.soluzioni.A.importabile,false);
const conf=O.classify(v93('IMPOSSIBILE',false,{conflitti_turni_manuali:[{persona:'MARIO',giorno:'MAR',fascia:'09:00-12:00 / 14:00-17:00',regola:'r'}]}));
a.equal(conf.conflitti.length,1);a.equal(O.guard(v93('NESSUNA_PROPOSTA',false)),false);
console.log('PASS esito: importabili solo COMPLETO e PARZIALE con turni; griglia d\'emergenza vuota dei motori precedenti rifiutata');

// 2. definizione unica e storico
const k=R.classify({e1:'09:10',u1:'13:00',e2:'15:00',u2:'20:45'},'09:00','21:00');
a.deepEqual([k.apertura,k.chiusura,k.spezzato],[true,true,true]);
a.deepEqual((({apertura,chiusura,spezzato})=>[apertura,chiusura,spezzato])(R.classify({e1:'09:30',u1:'13:00',e2:'14:30',u2:'20:30'},'09:00','21:00')),[false,false,false]);
a.equal(R.classify({e1:'09:00',u1:'13:00',e2:'15:30',u2:'19:00'},'09:00','21:00',{splitMin:180}).spezzato,false,'soglia spezzato configurabile');
a.equal(R.referenceYear('2025-12-29'),2026);a.equal(R.referenceYear('2027-01-04'),2027);
a.equal(R.historyWeekOk('2027-01-04','2027-01-11'),true);a.equal(R.historyWeekOk('2027-01-11','2027-01-11'),false);
a.equal(R.historyWeekOk('2027-01-18','2027-01-11'),false);a.equal(R.historyWeekOk('2026-12-21','2027-01-04'),false);
console.log('PASS definizione unica: apertura <= apertura+15\', chiusura >= chiusura-15\', spezzato pausa >= soglia; storico = settimane precedenti dello stesso anno di riferimento');

// 3. «R» riposo deciso / cella vuota
a.deepEqual(W.parse('R'),{kind:'rest'});a.deepEqual(W.parse('riposo'),{kind:'rest'});a.deepEqual(W.parse(''),{kind:'clear'});a.deepEqual(W.parse('-'),{kind:'clear'});
const D={entries:{MER:[]},turni_db:{MARIO:{gruppo_presidio:'CASSA'}}};
let row=W.writeCell(D,'MARIO','MER',W.parse('R'));
a.equal(row.riposo_esplicito,true);a.equal(row.solver_mode,'locked');a.equal(W.editText(row),'R');
row=W.writeCell(D,'MARIO','MER',W.parse('9-15'));a.equal(row.riposo_esplicito,undefined);a.equal(row.e1,'09:00');
row=W.writeCell(D,'MARIO','MER',W.parse(''));a.equal(row.riposo_esplicito,undefined);a.equal(row.solver_mode,'auto');a.equal(W.editText(row),'');
console.log('PASS «R» = riposo deciso (bloccato per Colab); cella vuota o «-» = giorno pianificabile');

// 4. turni manuali non conformi e riposo deciso nel controllo prima di Colab
const pay={week_start:'2027-01-04',config:{gran_slot:15,min_turno_min:180,max_turno_min:480,pausa_ccnl_min:30,riposo_tra_turni_min:660,vincoli:{no_spezzato_sotto_6h:'hard'}},
 dipendenti:[{nome:'MARIO',fte:30,giorni_lav_contratto:5}],turni_esistenti:{},turni_manual_locked:{
  MAR:[{nome:'MARIO',e1:'09:00',u1:'12:00',e2:'14:00',u2:'17:00'}],GIO:[{nome:'MARIO',e1:'15:00',u1:'21:00'}],VEN:[{nome:'MARIO',e1:'07:00',u1:'09:00'}],
  SAB:[{nome:'MARIO',tipo:'riposo',riposo_esplicito:true,solver_mode:'locked',e1:'',u1:''}]}};
const mc=F.manualConflicts(pay);const tipi=mc.map(c=>c.tipo);
a.ok(tipi.includes('SPEZZATO_SOTTO_6H'));a.ok(tipi.includes('TURNO_SOTTO_MINIMO'));a.ok(tipi.includes('RIPOSO_TRA_TURNI'));
const sp=mc.find(c=>c.tipo==='SPEZZATO_SOTTO_6H');a.equal(sp.persona,'MARIO');a.equal(sp.giorno,'MAR');a.equal(sp.fascia,'09:00-12:00 / 14:00-17:00');a.match(sp.regola,/6 h/);
const rp=mc.find(c=>c.tipo==='RIPOSO_TRA_TURNI');a.equal(rp.giorno,'GIO-VEN');a.match(rp.regola,/10 h di riposo/);
a.equal(F.model(pay).absence({nome:'MARIO'},'SAB',null),'riposo deciso','il riposo deciso toglie la persona dal giorno nel controllo');
const ok7={...pay,turni_manual_locked:{MAR:[{nome:'MARIO',e1:'09:00',u1:'13:00',e2:'15:00',u2:'18:00'}]}};
a.deepEqual(F.manualConflicts(ok7),[],'spezzato da 7 h conforme');
console.log(`PASS turni a mano non conformi segnalati prima di Colab con persona, giorno, fascia e regola (${mc.length}: ${[...new Set(tipi)].join(', ')}); riposo deciso = assenza nel controllo`);
// regressione test_browser82: risultato «A» dichiarato completo dal motore precedente senza turni calcolati resta importabile
a.equal(O.classify({solver_status:'FEASIBLE',solver_solution_mode:'A',turni:{LUN:[{nome:'T',tipo:'riposo'}]}}).importabile,true);
a.equal(O.classify({solver_status:'UNKNOWN',solver_solution_mode:'A',turni:{LUN:[{nome:'T',tipo:'riposo'}]}}).importabile,false);
console.log('PASS motore precedente: completo dichiarato importabile; non completo senza turni calcolati rifiutato');
