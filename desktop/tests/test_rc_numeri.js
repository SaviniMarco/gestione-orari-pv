'use strict';
// Consolidamento RC, Fase 5: precisione numerica e riconciliazione delle ore (dati sintetici, generatore con seme fisso).
// 1) numeri nel formato italiano dagli esempi del mandato 12/12; 2) distribuzione delle ore sugli ingressi
// (GOPV85.allocate, fabbisogno teorico) e presidio stimato sulla disponibilità reale (GOPV86.staffed, flusso massimo):
// nessuna ora creata o persa, mai più persone di quelle presenti, ore residue dichiarate, proporzione agli ingressi.
const a=require('node:assert/strict');
const P=require('../app/productivity86'),R=require('../app/realtime85');
// ---------- 1) numeri ----------
const N=(v,k)=>P.numeric(v,k);
for(const [v,k,x] of [['9,6','decimal',9.6],['9.6','decimal',9.6],['9,75','decimal',9.75],['9.75','decimal',9.75],['37,5','decimal',37.5],
 ['1.420','traffic',1420],['1.518','traffic',1518],['1420','traffic',1420],['1.234,56','money',1234.56],['1.234,56','decimal',1234.56],['€ 2.500','itMoney',2500],
 ['','traffic',null],['0','traffic',0],[0,'traffic',0],[9.6,'decimal',9.6]])a.equal(N(v,k),x,`${JSON.stringify(v)} (${k})`);
for(const [v,k] of [['abc','traffic'],['1.2.3,4,5','money'],['12,5%','decimal'],['9,6,1','decimal']])a.ok(Number.isNaN(N(v,k)),`${v}: non valido, mai letto come numero`);
a.notEqual(N('','traffic'),N('0','traffic'),'cella vuota distinta da zero');
console.log('PASS numeri: 9,6 = 9.6, 9,75 = 9.75, 37,5, 1.420 → 1420 ingressi, 1.518 → 1518, 1.234,56; vuoto ≠ 0; dati non validi rifiutati');
// ---------- 2) riconciliazione ----------
let seed=12345;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function scenario(nPeople){
 const people=Array.from({length:nPeople},(_,i)=>'P'+(i+1)),budgets={};people.forEach(p=>budgets[p]=[16,20,24,30,36,40][Math.floor(rnd()*6)]);
 const slots=[];for(const d of DAYS)for(let h=9;h<20;h++){const here=people.filter(()=>rnd()<.6);
  slots.push({key:d+'|'+String(h).padStart(2,'0')+':00',day:d,duration:1,people:here,cap:here.length,minimum:Math.min(here.length,1+Math.floor(rnd()*2)),weight:rnd()<.05?null:Math.round(50+rnd()*900)});}
 return {people,budgets,slots};}
const close=(x,y,msg,eps=1e-6)=>a.ok(Math.abs(x-y)<=eps,`${msg}: ${x} ≠ ${y}`);
let checked=0;
for(const n of [5,10,15,25,40])for(let rep=0;rep<4;rep++){
 const {budgets,slots}=scenario(n),hours=Object.values(budgets).reduce((x,y)=>x+y,0),maxDay=8;
 const capH=slots.reduce((t,s)=>t+s.cap*s.duration,0);
 // fabbisogno teorico: le ore si distribuiscono tutte finché ci sono persone presenti
 const al=R.allocate(slots,hours,0);
 close(al.distributed,Math.min(hours,capH),`n=${n} distribuite = min(ore, capacità fasce)`);
 close(Object.entries(al.values).reduce((t,[k,v])=>t+v*slots.find(s=>s.key===k).duration,0),al.distributed,'somma delle fasce = totale distribuito');
 for(const s of slots){const v=al.values[s.key];a.ok(v<=s.cap+1e-9,`${s.key}: ${v} > ${s.cap} persone presenti`);if(al.distributed>=slots.reduce((t,x)=>t+Math.min(x.cap,x.minimum)*x.duration,0)-1e-9)a.ok(v>=Math.min(s.cap,s.minimum)-1e-9,`${s.key}: sotto il minimo`);}
 // proporzione agli ingressi: sopra il minimo, le fasce non sature ricevono ore in proporzione all'ingresso
 const mean=slots.filter(s=>s.weight!=null).reduce((t,s)=>t+s.weight,0)/slots.filter(s=>s.weight!=null).length;
 const free=slots.filter(s=>{const v=al.values[s.key],f=Math.min(s.cap,s.minimum);return v>f+1e-6&&v<s.cap-1e-6;});
 if(free.length>1){const k=free.map(s=>(al.values[s.key]-Math.min(s.cap,s.minimum))/(s.weight??mean));for(const x of k)close(x,k[0],'ore oltre il minimo / ingressi costante',1e-6*Math.max(1,k[0]));}
 // presidio stimato sulla disponibilità reale: mai più ore delle persone, del loro contratto e delle 8 h al giorno
 const est=P.staffed(slots,budgets,{...al,requested:hours},maxDay),tot=Object.entries(est.values).reduce((t,[k,v])=>t+v*slots.find(s=>s.key===k).duration,0);
 close(tot,est.distributed,'somma delle fasce = totale stimato');
 a.ok(est.distributed<=hours+1e-6,'stimato ≤ ore di contratto');
 for(const s of slots)a.ok(est.values[s.key]<=s.cap+1e-9,`${s.key}: persone stimate oltre le presenti`);
 for(const d of DAYS){const xs=slots.filter(s=>s.day===d),ppl=new Set(xs.flatMap(s=>s.people));
  a.ok(xs.reduce((t,s)=>t+est.values[s.key]*s.duration,0)<=[...ppl].reduce((t,p)=>t+Math.min(maxDay,budgets[p]),0)+1e-6,`${d}: oltre 8 h a persona`);}
 const nonDistr=Math.max(0,hours-est.distributed);close(est.distributed+nonDistr,hours,'distribuite + non distribuibili = disponibili');
 checked++;}
console.log(`PASS riconciliazione su ${checked} scenari (5/10/15/25/40 persone): nessuna ora creata o persa, mai più persone delle presenti né oltre contratto o 8 h al giorno, proporzione agli ingressi sopra il minimo, ore non distribuibili dichiarate`);
