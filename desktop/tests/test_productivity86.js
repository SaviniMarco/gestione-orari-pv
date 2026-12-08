'use strict';
const a=require('node:assert/strict'),P=require('../app/productivity86'),old=require('../app/realtime85'),privacy=require('../app/privacy84'),audit=require('../app/week-audit83');
const near=(x,y)=>a.ok(Math.abs(x-y)<1e-6,x+' != '+y);
for(const [x,y] of [['8,6',8.6],['8.6',8.6],['9,75',9.75],['9.75',9.75],['0',0],[' ',null],['1.234,56',1234.56],['1,234.56',1234.56]])a.equal(P.numeric(x,'money'),y);
a.ok(Number.isNaN(P.numeric('1.234','money')));a.equal(P.numeric('€ 2.500','itMoney'),2500);a.equal(P.numeric('2.500,50 €','money'),2500.5);a.equal(P.numeric('€','money'),null);a.ok(Number.isNaN(P.numeric('1e6')));a.equal(P.numeric('1.234','money','it'),1234);a.equal(P.numeric('1.234','decimal'),1.234);
a.equal(P.budgetHours({fte:0}),0);a.equal(P.budgetHours({}),null);a.equal(P.ratio(100,0),null);a.equal(P.budgetHours({fte:8.6,vacation:1.25,overtime:.5}),343.25);a.equal(P.plausible('fte',168.5,10),true);
a.equal(P.weeks(2026,'march').find(w=>w.start==='2026-11-23').n,39);a.equal(P.year('2027-01-04','march'),2026);a.equal(P.year('2027-03-01','march'),2027);
a.equal(P.weeks(2026).length,53);a.equal(P.weeks(2027).length,52);a.equal(P.year('2027-01-03'),2026);
const store=P.book({}),year=2026,wk=P.weeks(year).at(-1),g={budget:['Budget','budget'],actual:['Consuntivo','actual']};
function table(section,values){const [sheet,key]=g[section];return {[sheet]:[['WK','Lunedì','Domenica','Mese commerciale',...P.fields[key].map(k=>P.names[k])],[wk.n,wk.start,wk.end,wk.month,...values]]};}
const Modello=[['GOPV86-PROD-1'],['Anno commerciale',year],['Codice PV','075']];
const changes=doc=>P.changeSet({Modello,...doc},store,year,'075',()=>[540,1260]);
a.throws(()=>P.changeSet({Modello},store,year,'076',()=>[540,1260]),/negozio/);
const initial=changes({...table('budget',['9,75','1,25','1.234,56',0]),...table('actual',[0,null,0,0,0])});P.apply(store,year,initial,'Excel · origine',{imported:true});
a.equal(P.week(store,wk.start).actual.fte,0);a.equal(P.week(store,wk.start).budget.sales,1234.56);a.equal(P.week(store,wk.start).budget.vacation,1.25);
const only=changes(table('budget',[null,'',2000]));a.equal(only.length,1);P.apply(store,year,only,'Excel · aggiornamento',{imported:true});
a.equal(P.week(store,wk.start).budget.fte,9.75);a.equal(P.week(store,wk.start).budget.sales,2000);
P.undoImport(store);a.equal(P.week(store,wk.start).budget.sales,1234.56);a.equal(P.week(store,wk.start).source.budget.sales.source,'Excel · origine');
const duplicate=table('budget',[1,0,10,0]);duplicate.Budget.push(duplicate.Budget[1]);a.throws(()=>changes(duplicate),/duplicata/);
a.throws(()=>changes(table('budget',[1,0,'ABC'])),/non valido/);a.equal(P.week(store,wk.start).budget.fte,9.75);
const t=P.totals([{actual:{sales:1000,hours:10,fte:3}},{actual:{sales:2400,hours:30,fte:5}},{actual:{sales:500,fte:0}}]);a.equal(t.actual.productivity,85);a.equal(t.actual.matched,2);a.equal(t.actual.fte,8/3);
console.log('PASS numeri, WK52/53, cambio anno, import completo/parziale, zero, duplicati, undo, aggregazione ponderata');
store.years[2026].traffic['12|09:00|LUN']={value:120,from:540,to:600};
store.years[2027]={weeks:{},events:{},traffic:{'1|09:00|VEN':{value:30,from:555,to:600}}};
a.equal(P.profile(store,'2026-12-28','LUN',540,600).value,120);
a.equal(P.profile(store,'2027-01-01','VEN',540,600).value,30);
near([540,555,570,585].reduce((z,x)=>z+(P.profile(store,'2027-01-01','VEN',x,x+15)?.value||0),0),30);
store.years[2027].events['2027-01-01']={type:'Chiusura'};
a.equal(audit.effectiveConfig({week_start:wk.start,produttivita:{annual86:store}}).chiuso_gg.VEN,true);
console.log('PASS profilo a cavallo di anno/mese, conversione 45→15 minuti senza duplicazioni, chiusura condivisa con audit');
for(let mask=0;mask<32;mask++){
 const keys=['ingress','targets','wfm','settings','events'],src=Object.fromEntries(keys.map(k=>[k,{test:k}]));
 const picked=Object.fromEntries(keys.map((k,i)=>[k,!!(mask&(1<<i))]));
 const r=P.copyFields(src,picked);a.deepEqual(Object.keys(r),keys.filter(k=>picked[k]));if(r.ingress){r.ingress.test='x';a.equal(src.ingress.test,'ingress');}
}
a.equal(privacy.validateResult({turni:{LUN:[{nome:'P00001'}]}},{names:{P00001:'Anna'}},{Anna:{}}),true);
a.throws(()=>privacy.validateResult({soluzioni:{A:{turni:{LUN:[{nome:'P00001'}]}},B:{turni:{MAR:[{nome:'P99999'}]}}}},{names:{P00001:'Anna'}},{Anna:{}}),/Nessun turno modificato/);
console.log('PASS 32 combinazioni di payload copia e alias sconosciuto in soluzione B respinto prima dell’applicazione');
let seed=123456;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let test=0;test<500;test++){
 const n=5+Math.floor(random()*41),budgets=Object.fromEntries(Array.from({length:n},(_,i)=>['P'+i,3+Math.floor(random()*38)]));
 const names=Object.keys(budgets),slots=Array.from({length:12+Math.floor(random()*46)},(_,i)=>{
  const people=names.filter(()=>random()<.65);
  return {key:'slot'+i,people,cap:people.length,duration:.25+Math.floor(random()*4)*.25,weight:Math.floor(random()*262),minimum:Math.floor(random()*4)};
 });
 const requested=Math.floor(random()*1300), target={...old.allocate(slots,requested,2),requested},r=P.staffed(slots,budgets,target);
 a.deepEqual(r,P.staffed(slots,budgets,target));a.ok(r.distributed<=requested+1e-6);a.ok(r.distributed<=Object.values(budgets).reduce((x,y)=>x+y,0)+1e-6);
 let amount=0;for(const s of slots){const v=r.values[s.key];a.ok(Number.isFinite(v)&&v>=0&&v<=s.cap+1e-8);amount+=v*s.duration;}
 near(amount,r.distributed);
}
for(const n of [5,10,15,20,30,40,45]){
 const people=Array.from({length:n},(_,i)=>'p'+i), slots=[{key:'one',people,cap:n,duration:1,weight:500}];
 const x=P.staffed(slots,Object.fromEntries(people.map(p=>[p,7.5])),{...old.allocate(slots,200,2),requested:200});
 near(x.values.one,n);near(200-x.distributed,200-n);
}
console.log('PASS 500 scenari deterministici casuali (seed 123456) + 7 tetti espliciti da 5 a 45: cap, ore, finitezza, determinismo');
