'use strict';
// Resoconto settimane (collaudo 11/12, T-271), logica pura con dati sintetici: stati da fare / in preparazione /
// preventivo pubblicato / modificata dopo la pubblicazione / consuntivata, differenze per persona e giorno,
// preventivo che non cambia alle ripubblicazioni, settimane pubblicate prima di questa versione (dall'archivio).
const a=require('node:assert/strict');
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
const ra=r.diff.rows.find(x=>x.nome==='A');a.deepEqual(ra.giorni[0],{g:'MAR',prima:'09:00–17:00',dopo:'MALATTIA',ore:-8});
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
