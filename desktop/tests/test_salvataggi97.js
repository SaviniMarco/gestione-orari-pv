'use strict';
// UX-21: ripristino selettivo, cancella settimana e reset (logica pura di app/salvataggi97.js), dati sintetici.
const a=require('node:assert/strict'),S=require('../app/salvataggi97.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],E=n=>Object.fromEntries(DAYS.map(g=>[g,g==='LUN'?Array.from({length:n},(_,i)=>({dipendente:'TEST '+i,e1:'09:00',u1:'13:00'})):[]]));
const base=()=>({week_start:'2026-12-07',week_status:'bozza',entries:E(2),week_status_by_week:{'2026-11-30':'pubblicata','2026-12-07':'bozza'},
 week_archive:{'2026-11-30':{status:'pubblicata',entries:E(3)},'2026-11-23':{status:'bozza',entries:E(1)}},
 turni_db:{'TEST 0':{fte:40},'TEST 1':{fte:30}},_dipOrdine:['TEST 0','TEST 1'],ferie_annuali:{2026:{'TEST 0':{'2026-12-08':{tipo:'ferie',ore:8}}}},richieste_ferie:[],
 scheduler_cfg:{apertura:'09:00'},gruppi_presidio:[{nome:'VENDITA'}],causali:['FERIE'],produttivita:{annual86:{years:{2026:{weeks:{'2026-12-07':{budget:{sales:1000}}}}}}}});
const old=base();const cur=base();
// cambi dopo il punto
delete cur.turni_db['TEST 1'];cur.turni_db['TEST 2']={fte:20};cur.turni_db['TEST 0'].fte=38;cur.entries=E(5);cur.ferie_annuali[2026]['TEST 0']['2026-12-09']={tipo:'ferie',ore:8};
cur.scheduler_cfg.apertura='10:00';cur.produttivita.annual86.years[2026].weeks['2026-12-07'].budget.sales=2000;
const dp=S.diff(cur,old,'persone');a.match(dp[0],/1 persona in più nel punto, 1 persona che il punto non ha, 1 persona con dati diversi/);
a.match(S.diff(cur,old,'assenze')[0],/1 giorno di assenza che il punto non ha/);
a.match(S.diff(cur,old,'regole')[0],/regole dei turni e orari, budget e ingressi/);
a.match(S.diff(cur,old,'settimana','2026-12-07')[0],/5 turni e assenze ora, 2 nel punto · 1 giorno diverso/);
a.equal(S.diff(cur,old,'tutto').length,4);
console.log('PASS differenze in italiano per persone, assenze, regole/budget, settimana e tutto');
// ripristino selettivo: cambia solo l'ambito scelto
let x=JSON.parse(JSON.stringify(cur));S.apply(x,old,'persone');a.deepEqual(x.turni_db,old.turni_db);a.equal(x.entries.LUN.length,5,'la settimana non cambia');a.equal(x.scheduler_cfg.apertura,'10:00');
x=JSON.parse(JSON.stringify(cur));S.apply(x,old,'regole');a.equal(x.scheduler_cfg.apertura,'09:00');a.equal(x.produttivita.annual86.years[2026].weeks['2026-12-07'].budget.sales,1000);a.equal(x.turni_db['TEST 0'].fte,38);
x=JSON.parse(JSON.stringify(cur));S.apply(x,old,'assenze');a.deepEqual(x.ferie_annuali,old.ferie_annuali);
x=JSON.parse(JSON.stringify(cur));S.apply(x,old,'settimana','2026-12-07');a.equal(x.entries.LUN.length,2);a.equal(x.week_status_by_week['2026-12-07'],'bozza');a.equal(x.turni_db['TEST 2'].fte,20);
// settimana archiviata pubblicata nel punto: torna in bozza (va validata di nuovo); se ora è pubblicata, rifiuto
x=JSON.parse(JSON.stringify(cur));x.week_status_by_week['2026-11-30']='bozza';x.week_archive['2026-11-30'].status='bozza';x.week_archive['2026-11-30'].entries=E(0);
a.match(S.diff(x,old,'settimana','2026-11-30').join(' '),/tornerà in bozza/);S.apply(x,old,'settimana','2026-11-30');a.equal(x.week_archive['2026-11-30'].entries.LUN.length,3);a.equal(x.week_archive['2026-11-30'].status,'bozza');
a.throws(()=>S.apply(JSON.parse(JSON.stringify(cur)),old,'settimana','2026-11-30'),/pubblicata: riaprila prima/);
a.throws(()=>S.apply(JSON.parse(JSON.stringify(cur)),old,'settimana','2026-10-05'),/non c’è in questo punto/);
console.log('PASS ripristino selettivo: cambia solo la parte scelta; settimana pubblicata da riaprire, dal punto torna in bozza');
// cancella settimana
x=JSON.parse(JSON.stringify(cur));S.clearWeek(x,'2026-12-07');a.equal(x.entries.LUN.length,0);a.equal(x.week_status_by_week['2026-12-07'],undefined);
x=JSON.parse(JSON.stringify(cur));S.clearWeek(x,'2026-11-23');a.equal(x.week_archive['2026-11-23'],undefined);a.equal(x.entries.LUN.length,5);
a.throws(()=>S.clearWeek(JSON.parse(JSON.stringify(cur)),'2026-11-30'),/riaprila prima/);
console.log('PASS cancella settimana: aperta o archiviata; pubblicata solo dopo averla riaperta');
// reset
const blank={week_start:'',entries:E(0),turni_db:{},week_archive:{},scheduler_cfg:{apertura:'09:00'},produttivita:{}};
x=S.resetState(cur,blank,true);a.deepEqual(Object.keys(x.turni_db),['TEST 0','TEST 2']);a.equal(x.scheduler_cfg.apertura,'10:00');a.deepEqual(x.week_archive,{});a.equal(x.ferie_annuali,undefined);a.equal(x.produttivita.annual86.years[2026].weeks['2026-12-07'].budget.sales,2000);
x=S.resetState(cur,blank,false);a.deepEqual(x.turni_db,{});a.equal(x.scheduler_cfg.apertura,'09:00');
a.throws(()=>S.resetState(cur,null,true),/Stato iniziale non disponibile/);
console.log('PASS reset: tutto, oppure tutto tranne persone, regole, calendario e budget');
