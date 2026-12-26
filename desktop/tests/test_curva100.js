'use strict';
// v96 (T-100) · regole pure della curva: Money Time unico, arrotondamento senza perdere ore, obiettivi manuali e ripristino,
// indicatori di confronto senza compensazioni. Solo dati sintetici, senza browser.
const a=require('node:assert/strict');
const C=require('../app/curva100.js');
const V=require('../app/ui100-curve.js');

// ── Money Time: una sola regola, criterio dichiarato ──
const rows=[];const add=(day,hour,ingress)=>rows.push({key:day+'|'+hour,day,hour,ingress});
['10:00','11:00','12:00','13:00'].forEach((h,i)=>add('LUN',h,[100,200,180,50][i]));
['10:00','11:00','12:00','13:00'].forEach((h,i)=>add('SAB',h,[400,1000,900,300][i]));
add('MAR','10:00',null);add('MAR','11:00',0);
let mt=C.moneyTime(rows,C.mtConfig({}),'2026-12-14');
a.deepEqual(Object.keys(mt).filter(k=>mt[k].on).sort(),['LUN|11:00','LUN|12:00','SAB|11:00','SAB|12:00'],'picco del giorno, soglia 80%');
a.equal(mt['MAR|10:00'].on,false);a.match(mt['MAR|10:00'].why,/non inseriti/,'ingresso mancante distinto da zero');
a.match(mt['MAR|11:00'].why,/nessun ingresso/);
a.match(mt['LUN|11:00'].why,/100% del picco del giorno \(200\); soglia 80%/,'motivazione leggibile');
mt=C.moneyTime(rows,C.mtConfig({scheduler_cfg:{money_time_v100:{criterio:'settimana'}}}),'2026-12-14');
a.deepEqual(Object.keys(mt).filter(k=>mt[k].on).sort(),['SAB|11:00','SAB|12:00'],'picco della settimana: il picco del lunedì non vale quanto il sabato');
mt=C.moneyTime(rows,C.mtConfig({scheduler_cfg:{money_time_v100:{soglia:80,soglia_weekend:95}}}),'x');
a.deepEqual(Object.keys(mt).filter(k=>mt[k].on&&k.startsWith('SAB')),['SAB|11:00'],'soglia del weekend separata');
const cfgMix=C.mtConfig({scheduler_cfg:{money_time_v100:{mode:'misto',manuale:{LUN:{'13:00':true,'11:00':false}},settimane:{'2026-12-14':{SAB:{'10:00':true}}}}}});
mt=C.moneyTime(rows,cfgMix,'2026-12-14');
a.equal(mt['LUN|13:00'].on,true);a.equal(mt['LUN|13:00'].src,'manuale');a.equal(mt['LUN|11:00'].on,false);
a.equal(mt['SAB|10:00'].on,true);a.equal(mt['SAB|10:00'].src,'settimana','eccezione della sola settimana');
a.equal(C.moneyTime(rows,cfgMix,'2026-12-21')['SAB|10:00'].on,false,'l’eccezione non vale per un’altra settimana');
mt=C.moneyTime(rows,C.mtConfig({scheduler_cfg:{money_time_v100:{mode:'manuale',manuale:{SAB:{'13:00':true}}}}}),'x');
a.deepEqual(Object.keys(mt).filter(k=>mt[k].on),['SAB|13:00'],'modalità manuale: solo le fasce scelte');
mt=C.moneyTime(rows,C.mtConfig({scheduler_cfg:{money_time_v100:{mode:'auto',manuale:{SAB:{'13:00':true}}}}}),'x');
a.equal(mt['SAB|13:00'].on,false,'modalità automatica: le scelte manuali restano salvate ma non si applicano');
console.log('PASS Money Time: picco del giorno o della settimana, soglia weekend, modalità automatica/mista/manuale, eccezioni della settimana, motivazione, ingresso mancante ≠ zero');

// ── Arrotondamento: ore-persona conservate per giorno, limiti rispettati ──
const items=[];[[2.4,3,10],[3.6,3,10],[5.5,3,6],[6.9,3,6],[3.2,3,3]].forEach(([v,lo,hi],i)=>items.push({key:'LUN|'+i,day:'LUN',value:v,duration:1,lo,hi}));
items.push({key:'LUN|half',day:'LUN',value:4.5,duration:.5,lo:3,hi:10});
const r=C.roundByDay(items),tot=items.reduce((s,x)=>s+x.value*x.duration,0),got=items.reduce((s,x)=>s+r[x.key]*x.duration,0);
a.ok(Math.abs(got-tot)<=0.5+1e-9,`ore conservate (${tot} → ${got})`);
for(const x of items){a.ok(r[x.key]>=x.lo,'mai sotto il minimo');a.ok(r[x.key]<=Math.max(x.lo,x.hi),'mai oltre le persone disponibili');}
a.equal(r['LUN|0'],3,'2,4 con minimo 3 → 3');a.equal(r['LUN|3'],6,'6,9 con 6 persone disponibili → 6');
console.log('PASS arrotondamento a persone: ore del giorno conservate (±½ fascia), minimo e persone disponibili rispettati');

// ── Obiettivi manuali: origine, ripristino, valori storici ──
const D={scheduler_cfg:{presidio_bdg:{LUN:{'10:00':5},SAB:{}}}};
let man=C.manual(D);a.equal(man['LUN|10:00'].kind,'storico','valore senza origine registrata = da verificare');
C.setManual(D,'SAB|16:00',12,'evento',9);man=C.manual(D);
a.deepEqual([man['SAB|16:00'].value,man['SAB|16:00'].kind,man['SAB|16:00'].auto],[12,'evento',9]);
a.equal(D.scheduler_cfg.presidio_bdg.SAB['16:00'],12,'stesso campo letto dal file per Colab e dal controllo');
C.setManual(D,'SAB|16:00','');a.equal(C.manual(D)['SAB|16:00'],undefined,'vuoto = automatico');
C.setManual(D,'SAB|17:00',10,'direttore',10);C.setManual(D,'DOM|17:00',8,'settimana',7);
a.equal(C.restoreAuto(D,'SAB'),1,'ripristino di un giorno');a.equal(Object.keys(C.manual(D)).length,2);
a.equal(C.restoreAuto(D),2,'ripristino di tutte le fasce');a.deepEqual(C.manual(D),{});
a.deepEqual(D.scheduler_cfg.presidio_bdg._v100,{},'nessuna origine orfana');
console.log('PASS obiettivi manuali: origine (direttore, evento, settimana, storico), valore automatico al momento della scelta, ripristino per giorno o totale');

// ── Persone del presidio commerciale: stessa regola del motore ──
a.equal(C.followsCurve({nome:'MAGAZZINO',segue_curva_ingressi:false}),false);a.equal(C.followsCurve({nome:'X',logica_copertura:'solo_presidio'}),false);
a.equal(C.followsCurve({nome:'X',escludi:true}),false);a.equal(C.followsCurve({nome:'VENDITA'}),true);a.equal(C.followsCurve(undefined),true);
console.log('PASS presidio commerciale: reparti che non seguono gli ingressi ed esclusi fuori dal conteggio (come _group_counts_curve)');

// ── Indicatori: niente compensazione, «non disponibile» senza obiettivo ──
const ir=[{day:'SAB',duration:1,ingress:1000,target:10,minimum:3,estimate:10,mt:true,value:6},{day:'SAB',duration:1,ingress:200,target:4,minimum:3,estimate:4,mt:false,value:8},
 {day:'LUN',duration:1,ingress:300,target:5,minimum:3,estimate:5,mt:false,value:5}];
let ind=C.indicators(ir);
a.equal(ind.mancanti,4,'4 ore-persona mancanti nel picco');a.equal(ind.eccedenti,4,'4 eccedenti nella fascia debole: non compensano');
a.equal(Math.round(ind.copertura_obiettivo*10)/10,Math.round((6+4+5)/19*1000)/10);a.equal(ind.copertura_mt,60);a.equal(ind.sotto_obiettivo,1);
a.ok(Math.abs(ind.byDay.SAB.quota_ingressi-1200/1500*100)<1e-9);
// P2-2 (D-342): mancanza divisa in migliorabile (persone presenti) e non ottenibile (oltre le persone presenti)
let ic=C.indicators(ir.map((x,i)=>({...x,cap:i===0?8:10})));
a.equal(ic.migliorabili,2,'SAB 16: 8 presenti, 6 pianificati -> 2 migliorabili');a.equal(ic.non_soddisfabili,2,'obiettivo 10 con 8 presenti -> 2 non ottenibili');
a.equal(C.indicators(ir).non_soddisfabili,null,'fotografia senza persone presenti: non calcolabile');
ind=C.indicators(ir.map(x=>({...x,target:x.minimum})));
a.equal(ind.copertura_obiettivo,null,'obiettivo = minimo: copertura commerciale non disponibile (non 100%)');a.equal(ind.obiettivo_significativo,false);
console.log('PASS indicatori: scoperture ed eccedenze separate, copertura Money Time, «non disponibile» quando l’obiettivo coincide con il minimo');

// ── P2-1 (D-346): scostamento quota ore vs quota ingressi scomposto per causa, somma esatta ──
{const R=[{day:'SAB',duration:1,ingress:600,theory:6,estimate:5,sent:5,planned:4},{day:'LUN',duration:1,ingress:400,theory:4,estimate:5,sent:6,planned:6}];
 const sc=C.decompose(R),S=sc.SAB;
 a.ok(Math.abs(S.minimi+S.persone+S.manuali-S.obiettivo)<1e-9&&Math.abs(S.obiettivo+S.calcolo-S.finale)<1e-9,'le cause sommano allo scostamento');
 a.ok(Math.abs(S.persone-(50-60))<1e-9,'SAB: persone disponibili -10 punti');a.ok(Math.abs(S.finale-(40-60))<1e-9,'SAB: orario 20 punti sotto gli ingressi');
 a.equal(C.decompose([{day:'LUN',duration:1,ingress:0,theory:1,estimate:1,sent:1,planned:1}]),null,'senza ingressi: non calcolabile');}
console.log('PASS scostamento dagli ingressi scomposto per causa (minimi, persone, manuali, calcolo)');

// ── Media settimanale del grafico: giorni chiusi e dati mancanti esclusi ──
const cr=[{day:'LUN',hour:'10:00',from:'10:00',to:'11:00',ingress:100,moneyTime:false,sent:4},{day:'MAR',hour:'10:00',from:'10:00',to:'11:00',ingress:null,moneyTime:false,sent:6},
 {day:'SAB',hour:'10:00',from:'10:00',to:'11:00',ingress:300,moneyTime:true,sent:8}];
const p=V.points(cr,'media',null,['sent'])[0];
a.equal(p.ingress,200,'media degli ingressi solo dove inseriti (MAR mancante non vale zero; DOM chiuso non compare)');a.equal(p.values.sent,6,'media delle persone sui 3 giorni aperti');
console.log('PASS grafico, media settimanale: solo fasce aperte, ingresso mancante escluso dalla media');
