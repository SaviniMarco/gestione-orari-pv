'use strict';
// Resoconto settimane (collaudo 11/12, T-271), logica pura con dati sintetici: stati da fare / in preparazione /
// preventivo pubblicato / modificata dopo la pubblicazione / consuntivata, differenze per persona e giorno,
// preventivo che non cambia alle ripubblicazioni, settimane pubblicate prima di questa versione (dall'archivio).
const a=require('node:assert/strict');
globalThis.__GOPV_TODAY__='2026-12-20';
const R=require('../app/resoconto99.js');
const W='2026-12-07',T='2026-12-20';
const e=(n,s,u,x={})=>({dipendente:n,e1:s,u1:u,...x});
const base=()=>({LUN:[e('A','09:00','13:00'),e('B','14:00','20:00')],MAR:[e('A','09:00','17:00')],MER:[],GIO:[e('B','10:00','14:00',{e2:'15:00',u2:'19:00'})],VEN:[],SAB:[],DOM:[]});
const S={week_start:W,week_status:'bozza',week_status_by_week:{},entries:{LUN:[],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]},week_archive:{},status_history:[]};
a.equal(R.week(S,W,T).code,'dafare');
S.entries=base();a.equal(R.hours(S.entries),4+6+8+8);
let r=R.week(S,W,T);a.equal(r.code,'prep');a.equal(r.ore_preventivo,null);
a.equal(R.recordPublication(S),null,'senza stato pubblicata non registra');
S.week_status='pubblicata';S.week_status_by_week[W]='pubblicata';R.recordPublication(S);
r=R.week(S,W,T);a.equal(r.code,'prev');a.equal(r.ore_preventivo,26);a.equal(r.diff.giorni,0);
console.log('PASS da fare → in preparazione → preventivo pubblicato (26 ore)');
// modifica dopo la pubblicazione: A in malattia martedì, B un'ora in più lunedì
S.week_status='modificata';S.week_status_by_week[W]='modificata';
S.entries.MAR=[{dipendente:'A',causale:'MALATTIA'}];S.entries.LUN[1].u1='21:00';
r=R.week(S,W,T);a.equal(r.code,'mod');a.equal(r.diff.persone,2);a.equal(r.diff.giorni,2);a.equal(r.diff.ore,-7);
const ra=r.diff.rows.find(x=>x.nome==='A');a.deepEqual(ra.giorni[0],{g:'MAR',tipo:'quantitativa',prima:'09:00–17:00',dopo:'MALATTIA',min:-480,ore:-8});
a.equal(r.ore_preventivo,26,'il preventivo resta quello pubblicato');
console.log('PASS modificata dopo la pubblicazione: 2 persone, 2 giorni, −7 ore, dettaglio per giorno');
// ripubblicazione: il preventivo non cambia
const box=S.versioni_settimana_v271[W],prevAt=box.preventivo.at;
S.week_status_by_week[W]='pubblicata';S.week_status='pubblicata';R.recordPublication(S);
a.equal(box.preventivo.at,prevAt);a.equal(box.preventivo.ore,26);a.equal(box.ultima_pubblicazione.ore,19);
console.log('PASS ripubblicazione: preventivo invariato, ultima pubblicazione aggiornata');
// consuntivo: non prima che la settimana inizi
S.week_start='2099-01-05';a.equal(R.confirmActual(S).ok,false);S.week_start=W;
a.equal(R.confirmActual(S).ok,true);
r=R.week(S,W,T);a.equal(r.code,'cons');a.equal(r.ore_attuali,19);a.equal(r.diff.ore,-7,'differenze sempre dal preventivo');
a.equal(S.week_status_by_week[W],'pubblicata','il consuntivo non cambia lo stato');
S.entries.VEN=[e('A','09:00','12:00')];r=R.week(S,W,T);a.equal(r.code,'mod');a.equal(r.consuntivo_superato,true);
console.log('PASS consuntivo: confermato, stato invariato; modifica successiva → «consuntivo da riconfermare»');
// settimana pubblicata prima di questa versione: preventivo dall'archivio
const W2='2026-11-30',S2={week_start:W,entries:base(),week_status_by_week:{[W2]:'pubblicata'},week_archive:{[W2]:{status:'pubblicata',entries:base(),saved_at:'2026-11-28T10:00:00Z'}},status_history:[{week_start:W2,status:'pubblicata',at:'2026-11-28T10:00:00Z'}]};
r=R.week(S2,W2,T);a.equal(r.code,'prev');a.equal(r.ricostruito,true);a.equal(r.ore_preventivo,26);
const sum=R.summary(S2,2026,T);a.equal(sum.rows.length,53);a.equal(sum.n.prev,1);a.equal(sum.n.prep,1);a.equal(sum.da_consuntivare,1);
a.equal(R.yearWeeks(2027).length,52);a.equal(R.yearWeeks(2027)[0],'2027-01-04');a.equal(R.yearWeeks(2026)[0],'2025-12-29');
console.log('PASS settimane già pubblicate (archivio), riepilogo dell’anno (53 settimane nel 2026), da consuntivare');

// RC-03 (audit 12/12): 15 minuti in più devono valere 0,25 h nel totale e nel dettaglio (prima 0,2 e 0,3)
{const Sa={week_start:W,week_status_by_week:{[W]:'pubblicata'},entries:{LUN:[e('A','09:00','13:15')],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]},status_history:[]};
 R.recordPublication(Sa);Sa.week_status_by_week[W]='modificata';Sa.entries.LUN=[e('A','09:00','13:30')];
 const x=R.week(Sa,W,T);a.equal(x.diff.min,15);a.equal(x.diff.ore,0.25);a.equal(x.diff.rows[0].ore,0.25);a.equal(x.diff.rows[0].giorni[0].min,15);
 a.equal(x.ore_preventivo,4.25);a.equal(x.ore_attuali,4.5);
 const sum=x.diff.rows.reduce((z,r)=>z+r.min,0);a.equal(sum,x.diff.min,'il totale è la somma dei dettagli');
 // somma di molte differenze da 5 minuti: nessun errore di arrotondamento
 const Sb={week_start:W,week_status_by_week:{[W]:'pubblicata'},entries:{LUN:[],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]},status_history:[]};
 const P=Array.from({length:12},(_,i)=>'P'+i);P.forEach(n=>Sb.entries.LUN.push(e(n,'09:00','13:00')));R.recordPublication(Sb);
 Sb.entries.LUN=P.map(n=>e(n,'09:00','13:05'));const y=R.week(Sb,W,T);a.equal(y.diff.min,60);a.equal(y.diff.ore,1);a.equal(y.diff.rows.reduce((z,r)=>z+r.min,0),60);
 console.log('PASS RC-03: differenze in minuti interi (15 min = 0,25 h nel totale e nel dettaglio; 12 × 5 min = 1 h esatta)');}
// RC-04 (audit 12/12): consuntivo solo a settimana conclusa e solo se pubblicata
{const mk=st=>({week_start:W,week_status:st,week_status_by_week:{[W]:st},entries:base(),status_history:[]});
 const Sp=mk('pubblicata');R.recordPublication(Sp);
 for(const t of ['2026-12-07','2026-12-10','2026-12-13'])a.equal(R.canConfirm(Sp,W,t).ok,false,'non durante la settimana: '+t);
 a.equal(R.canConfirm(Sp,W,'2026-12-14').ok,true,'dal lunedì successivo');
 const Sd=mk('bozza');a.equal(R.canConfirm(Sd,W,'2026-12-20').ok,false,'bozza mai pubblicata');a.match(R.canConfirm(Sd,W,'2026-12-20').msg,/mai stata pubblicata/);
 a.equal(R.confirmActual(Sd).ok,false);a.equal(R.week(Sd,W,T).code,'prep','mai pubblicata: non è «preventivata»');
 // settimana a cavallo d'anno
 const Wy='2026-12-28',Sy={week_start:Wy,week_status_by_week:{[Wy]:'pubblicata'},entries:base(),status_history:[]};R.recordPublication(Sy);
 a.equal(R.canConfirm(Sy,Wy,'2027-01-03').ok,false);a.equal(R.canConfirm(Sy,Wy,'2027-01-04').ok,true);
 // fuso di Roma: 23:30 UTC del 13/12 è già il 14/12 a Roma
 a.equal(R.romeToday(new Date('2026-12-13T23:30:00Z')),'2026-12-14');a.equal(R.romeToday(new Date('2026-12-13T22:30:00Z')),'2026-12-13');
 console.log('PASS RC-04: consuntivo dal lunedì successivo (ora di Roma), mai per una bozza mai pubblicata, settimana a cavallo d’anno');}
// RC-04 lato server
{const A=require('../app/approval83.js');process.env.GOPV_TEST_TODAY='2026-12-10';
 const prev={versioni_settimana_v271:{[W]:{preventivo:{at:'x',min:60,entries:base()}}}};
 const early={versioni_settimana_v271:{[W]:{preventivo:prev.versioni_settimana_v271[W].preventivo,consuntivo:{at:'y',entries:base()}}}};
 a.ok(A.validateVersions(early,prev)?.approvalRejected,'consuntivo a settimana in corso rifiutato dal server');
 process.env.GOPV_TEST_TODAY='2026-12-14';a.equal(A.validateVersions(early,prev),null,'dal lunedì successivo accettato');
 a.ok(A.validateVersions({versioni_settimana_v271:{[W]:{consuntivo:{at:'y',entries:base()}}}},{})?.approvalRejected,'senza preventivo rifiutato');
 const changed={versioni_settimana_v271:{[W]:{preventivo:{at:'x',min:61,entries:base()}}}};a.ok(A.validateVersions(changed,prev)?.approvalRejected,'preventivo modificato rifiutato');
 a.ok(A.validateVersions({},prev)?.approvalRejected,'RS-05: registro tolto con un salvataggio normale rifiutato');a.equal(A.validateVersions({},prev,{reset:true}),null,'reset esplicito ammesso');delete process.env.GOPV_TEST_TODAY;
 console.log('PASS RC-04 server: consuntivo anticipato o senza preventivo rifiutato, preventivo non modificabile');}
