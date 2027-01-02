'use strict';
// T-330 · calendario annuale (calendario330.js): strati generale → periodo → settimana → festività → giorno, settimane validate
// fissate, budget giornaliero ufficiale/stimato, totali solare/commerciale, incolla da Excel, copia anno. Solo dati sintetici, senza browser.
const a=require('node:assert/strict');
globalThis.GOPVFestivi=require('../app/festivi95.js');globalThis.GOPV86=require('../app/productivity86.js');
const C=require('../app/calendario330.js'),W=require('../app/week-audit83.js'),O=require('../app/opening90.js');
globalThis.GOPVWeekAudit=W;globalThis.GOPVCal=C;const C100=require('../app/curva100.js');
const base=()=>({week_start:'2026-12-21',week_status_by_week:{},produttivita:{giorni:Array.from({length:7},()=>({ricavi_bdg:0}))},
 scheduler_cfg:{apertura_gg:{LUN:'09:00',MAR:'09:00',MER:'09:00',GIO:'09:00',VEN:'09:00',SAB:'09:00',DOM:'10:00'},
  chiusura_gg:{LUN:'20:00',MAR:'20:00',MER:'20:00',GIO:'20:00',VEN:'20:00',SAB:'20:00',DOM:'20:00'},chiuso_gg:{},presidio_min_default:3,presidio_min_fasce:{LUN:{'09:00':2}},money_time_v100:{soglia:80}}});

// 1. senza calendario: configurazione invariata (stesso oggetto) → nessuna regressione
let D=base();a.equal(C.patchConfig(D,D.scheduler_cfg),D.scheduler_cfg);a.equal(W.effectiveConfig(D),D.scheduler_cfg);
console.log('PASS senza calendario: la configurazione della settimana è quella di oggi (nessuna migrazione)');

// 2. periodo: orari, presidio, Money Time; vince il periodo più corto; strato visibile con il valore «sotto»
const tutti=h=>Object.fromEntries(C.DAYS.map(g=>[g,h]));
C.savePeriod(D,{nome:'Natale',dal:'2026-12-01',al:'2026-12-31',valori:{orari:tutti({a:'09:00',b:'21:00'}),presidio_min:4,presidio_des:6,mt:{soglia:75}}});
C.savePeriod(D,{nome:'Ultima settimana',dal:'2026-12-21',al:'2026-12-27',valori:{presidio_min:5}});
let r=C.resolveDay(D,'2026-12-22');a.deepEqual(r.orari.v,{a:'09:00',b:'21:00'});a.equal(r.orari.src,'P');a.equal(r.orari.label,'Natale');
a.equal(r.presidio_min.v,5);a.equal(r.presidio_min.label,'Ultima settimana');a.equal(r.presidio_min.under.v,4,'valore senza l’eccezione resta visibile');
a.equal(r.mt.v.soglia,75);a.equal(r.presidio_des.v,6);
let cfg=W.effectiveConfig(D);a.equal(cfg.chiusura_gg.MAR,'21:00');a.equal(cfg.presidio_min_fasce.MAR['20:00'],5);a.equal(cfg.presidio_min_fasce.LUN['09:00'],5,'il minimo del periodo sostituisce l’eccezione oraria generale');
a.equal(O.effective(D,'MAR').b,'21:00');a.equal(cfg.money_time_gg_v330.MAR.soglia,75);a.equal(cfg.presidio_des_gg_v330.SAB,6);
D.calendario_v330.precedenza='ordine';a.equal(C.resolveDay(D,'2026-12-22').presidio_min.v,4,'con «ordine» vince il primo dell’elenco');D.calendario_v330.precedenza='corto';
a.equal(C.resolveDay(D,'2026-11-30').orari.src,'G','fuori periodo: regola generale');
console.log('PASS periodi: orari, presidio, desiderato e Money Time per periodo; il più corto vince; il valore ereditato resta visibile');

// 3. festività per nome (Natale chiuso, S. Stefano orario) e mobili; giorno; evento del libro annuale vince ancora per gli orari
C.setHoliday(D,'Natale',{chiuso:true});C.setHoliday(D,'Santo Stefano',{a:'10:00',b:'19:00'});
cfg=W.effectiveConfig(D);a.equal(cfg.chiuso_gg.VEN,true);a.equal(cfg.apertura_gg.SAB,'10:00');a.equal(cfg.chiuso_gg.SAB,false);
C.setHoliday(D,'Pasqua',{chiuso:true});a.equal(C.resolveDay(D,'2027-03-28').orari.v.chiuso,true,'Pasqua 2027 = 28 marzo');a.equal(C.resolveDay(D,'2026-04-05').orari.v.chiuso,true);
C.setDayOpening(D,'2026-12-24',{a:'09:00',b:'18:00'});cfg=W.effectiveConfig(D);a.equal(cfg.chiusura_gg.GIO,'18:00');
C.setDay(D,'2026-12-24',{presidio_min:6,mt:{mode:'misto'}},'Vigilia');r=C.resolveDay(D,'2026-12-24');a.equal(r.presidio_min.v,6);a.equal(r.presidio_min.src,'D');a.equal(r.mt.v.mode,'misto');a.equal(r.mt.v.soglia,75,'Money Time: il giorno cambia solo la modalità');
a.throws(()=>C.setDay(D,'2026-12-24',{orari:{a:'09:00',b:'18:00'}}),/evento/);
a.throws(()=>C.savePeriod(D,{nome:'X',dal:'2026-02-10',al:'2026-02-01'}),/precedere/);
a.throws(()=>C.savePeriod(D,{nome:'X',dal:'2026-02-01',al:'2026-02-10',valori:{presidio_min:4,presidio_des:2}}),/desiderato/);
C.setWeek(D,'2026-12-21',{mt:{soglia:60}});a.equal(C.resolveDay(D,'2026-12-23').mt.v.soglia,60);a.equal(C.resolveDay(D,'2026-12-23').mt.src,'S');
console.log('PASS festività per nome (anche Pasqua mobile), eccezione del giorno, evento del giorno per gli orari, eccezione di settimana');

// 4. Money Time per giorno nel calcolo (soglia diversa il martedì)
const mc=C100.mtConfig(D);a.equal(mc.giorni.MAR.soglia,60);
const rows=[{key:'MAR|10:00',day:'MAR',hour:'10:00',ingress:70},{key:'MAR|11:00',day:'MAR',hour:'11:00',ingress:100},{key:'LUN|10:00',day:'LUN',hour:'10:00',ingress:70},{key:'LUN|11:00',day:'LUN',hour:'11:00',ingress:100}];
const mt=C100.moneyTime(rows,{...mc,giorni:{MAR:{mode:'auto',soglia:60,soglia_weekend:60}}},D.week_start);a.equal(mt['MAR|10:00'].on,true);a.equal(mt['LUN|10:00'].on,false);
console.log('PASS Money Time: soglia del giorno dal calendario (70% acceso con soglia 60%, spento con 80%)');

// 5. settimana validata: valori fissati; modifiche successive non la cambiano; in bozza torna al calendario
C.freeze(D,'2026-12-21');D.week_status_by_week['2026-12-21']='validata';
const before=JSON.stringify(W.effectiveConfig(D));C.savePeriod(D,{nome:'Dopo',dal:'2026-12-22',al:'2026-12-22',valori:{presidio_min:9}});
a.equal(JSON.stringify(W.effectiveConfig(D)),before,'settimana validata invariata');a.equal(C.resolveWeek(D).frozen,true);
D.week_status_by_week['2026-12-21']='bozza';a.equal(C.resolveDay(D,'2026-12-22').presidio_min.v,9);
const old=base();old.week_status_by_week['2026-12-21']='pubblicata';old.calendario_v330=JSON.parse(JSON.stringify(D.calendario_v330));delete old.calendario_v330.congelate['2026-12-21'];
a.equal(W.effectiveConfig(old).chiusura_gg.MAR,'20:00','pubblicata prima del calendario e senza fotografia: regole con cui è stata validata');
console.log('PASS settimane validate/pubblicate: valori fissati; senza fotografia restano le regole generali');

// 6. budget: ufficiale per data, stimato dal settimanale, quadratura, totali solare/commerciale, incolla da Excel
D=base();const p=C.parsePaste('Data\tBudget\n21/12/2026\t9.800\n2026-12-22\t10.100,50\n23/12/2026\t\n24/12/2026\tabc');
a.equal(p.rows.length,3);a.equal(p.rows[1].value,10100.5);a.equal(p.rows[2].value,null);a.equal(p.errors.length,1);a.match(p.errors[0],/abc/);
C.applyPaste(D,p.rows);a.equal(C.budgetOf(D,'2026-12-21'),9800);
const col=C.parsePaste('1.000\n2.000\n3.000','2026-12-30');a.deepEqual(col.rows.map(x=>x.date),['2026-12-30','2026-12-31','2027-01-01']);C.applyPaste(D,col.rows);
a.deepEqual(C.monthTotal(D,2026,12),{totale:9800+10100.5+1000+2000,giorni:4});a.equal(C.monthTotal(D,2027,1).totale,3000,'settimana a cavallo dell’anno divisa per data');
a.equal(C.monthTotal(D,2026,12,'commerciale').totale,25900.5,'mese commerciale: settimane di dicembre, compreso l’1/1/2027 della settimana 53');
D.produttivita.annual86={version:1,years:{2026:{weeks:{'2026-12-21':{budget:{sales:70000}}},traffic:{},events:{}}},overrides:{},audit:[]};
let wb=C.weekBudget(D,'2026-12-21','uniforme');a.equal(wb.days[0].tipo,'ufficiale');a.equal(wb.days[2].tipo,'stimato');
a.equal(Math.round(wb.totale),70000);a.equal(wb.quadra,null);a.equal(wb.days.filter(d=>d.tipo==='stimato').length,5);
a.equal(C.syncWeekBudget(D),2);a.equal(D.produttivita.giorni[0].ricavi_bdg,9800);a.equal(D.produttivita.giorni[2].ricavi_bdg,0,'lo stimato non viene scritto come ufficiale');
a.equal(D.produttivita._budget_v330.src.LUN,'ufficiale');
a.throws(()=>C.setBudget(D,'2026-13-01',5),/Data/);a.throws(()=>C.setBudget(D,'2026-12-01',-5),/non valido/);
console.log('PASS budget: incolla da Excel (date o colonna), ufficiale vs stimato, mese solare/commerciale, cavallo d’anno, settimana aperta');

// 7. copia sull'anno successivo: periodi alle stesse date, eccezioni dei giorni da confermare con il giorno della settimana
D=base();C.savePeriod(D,{nome:'Natale',dal:'2026-12-01',al:'2026-12-31',valori:{presidio_min:4}});C.setDay(D,'2026-12-24',{presidio_min:6},'Vigilia');C.setHoliday(D,'Natale',{chiuso:true});
const pv=C.copyYearPreview(D,2026,2027);a.equal(pv.periodi[0].dal,'2027-12-01');a.deepEqual([pv.giorni[0].a,pv.giorni[0].giorno_da,pv.giorni[0].giorno_a,pv.giorni[0].cambia],['2027-12-24','GIO','VEN',true]);
a.ok(pv.festivita.some(f=>f.nome==='Pasqua'&&f.data==='2027-03-28'));a.ok(pv.festivita.find(f=>f.nome==='Natale').regola.chiuso);
let res=C.copyYearApply(D,pv,{giorni:[]});a.deepEqual(res,{periodi:1,giorni:0});a.equal(C.copyYearPreview(D,2026,2027).periodi[0].esiste,true,'seconda copia: nessun doppione');
res=C.copyYearApply(D,C.copyYearPreview(D,2026,2027),{giorni:['2026-12-24']});a.deepEqual(res,{periodi:0,giorni:1});a.equal(C.resolveDay(D,'2027-12-24').presidio_min.v,6);
console.log('PASS copia sul 2027: periodi alle stesse date, festività alla data del nuovo anno, eccezioni solo se confermate, nessun doppione');
