'use strict';
// D-388 (Marco 20/12): ore restanti dopo le regole divise tra i giorni per ingressi (predefinito), ricavi a budget o % manuali;
// dentro il giorno resta la forma della curva ingressi. Dati SINTETICI.
const a=require('node:assert/strict');
globalThis.window=globalThis;const K=require('../app/curva100.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const slots=DAYS.flatMap(g=>['10:00','17:00'].map(h=>({key:g+'|'+h,day:g,hour:h,duration:1,weight:h==='17:00'?30:10})));
// 1. predefinito = ingressi, nessun ripeso
{const D={week_start:'2026-12-21',scheduler_cfg:{}};a.equal(K.ripWeek(D).mode,'ingressi');a.equal(K.ripShares(D,()=>true).share,null);}
// 2. reweight: quota del giorno = quota scelta, forma interna invariata (17:00 = 3 × 10:00), totale invariato
{const share=Object.fromEntries(DAYS.map(g=>[g,g==='MER'?0.4:0.1]));const r=K.reweight(slots,share);const tot=x=>x.reduce((s,y)=>s+y.weight,0);
 a.ok(Math.abs(tot(r)-tot(slots))<1e-9);const mer=r.filter(s=>s.day==='MER');a.ok(Math.abs((mer[0].weight+mer[1].weight)/tot(r)-0.4)<1e-9);a.ok(Math.abs(mer[1].weight/mer[0].weight-3)<1e-9);}
// 3. ricavi: dal Calendario (ufficiali), giorni chiusi a 0; senza budget = ripiego sugli ingressi segnalato
{const D={week_start:'2026-12-21',scheduler_cfg:{ripartizione_giorni:'ricavi'}};const v=[10,10,40,0,10,20,10];
 globalThis.GOPVCal={weekBudget:()=>({days:DAYS.map((g,i)=>({g,chiuso:g==='GIO',v:g==='GIO'?0:v[i],tipo:'ufficiale'}))})};
 const r=K.ripShares(D,g=>g!=='GIO');a.equal(r.src,'calendario');a.ok(Math.abs(r.share.MER-0.4)<1e-9);a.equal(r.share.GIO,undefined);
 globalThis.GOPVCal={weekBudget:()=>({days:DAYS.map(g=>({g,v:null}))})};const f=K.ripShares({...D,produttivita:{}},()=>true);a.equal(f.share,null);a.equal(f.fallback,true);
 // ripiego su Budget e produttività › giorni (formato italiano)
 const p=K.ripShares({...D,produttivita:{giorni:DAYS.map((g,i)=>({ricavi_bdg:i===5?'5.000':'1.000'}))}},()=>true);a.equal(p.src,'produttivita');a.ok(Math.abs(p.share.SAB-5/11)<1e-9);delete globalThis.GOPVCal;}
// 4. setRipWeek: settimana singola, manuale validato, ritorno al predefinito
{const D={week_start:'2026-12-21',scheduler_cfg:{}};K.setRipWeek(D,null,'ricavi');a.equal(K.ripWeek(D).mode,'ricavi');a.equal(K.ripWeek(D).own,true);
 a.equal(K.ripWeek(D,'2026-12-28').mode,'ingressi','4: le altre settimane restano col predefinito');
 a.throws(()=>K.setRipWeek(D,null,'manuale',{LUN:'-5'}));a.throws(()=>K.setRipWeek(D,null,'manuale',{LUN:'0'}));a.throws(()=>K.setRipWeek(D,null,'boh'));
 K.setRipWeek(D,null,'manuale',{LUN:'20',MER:'40,5'});a.deepEqual(K.ripWeek(D).pct,{LUN:20,MER:40.5});
 const m=K.ripShares(D,()=>true);a.ok(Math.abs(m.share.MER-40.5/60.5)<1e-9);
 K.setRipWeek(D,null,null);a.equal(K.ripWeek(D).mode,'ingressi');a.equal(D.ripartizione_v388['2026-12-21'],undefined);}
console.log('PASS D-388 ripartizione delle ore tra i giorni: predefinito, ripeso, ricavi/ripiego, settimana singola e manuale (4 scenari)');
