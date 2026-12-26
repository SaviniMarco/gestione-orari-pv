'use strict';
// EV-26 (blocco G): storico delle modifiche per operazioni logiche, filtri, ripristino che crea una nuova operazione,
// conservazione controllata. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVWeek=require(app('ui90-week-model.js'));
const S=require(app('storico100.js'));
const D={week_start:'2027-03-01',turni_db:{Anna:{fte:30},Bruno:{fte:20}},entries:{LUN:[{dipendente:'Anna',e1:'09:00',u1:'13:00'}],MAR:[]},scheduler_cfg:{}};
const commit=(fn,extra)=>{const p=S.pre(D);const r=fn(D);S.post(D,p,extra||{});return r;};
commit(d=>GOPVWeek.writeCell(d,'Anna','LUN',GOPVWeek.parse('mal')));
commit(d=>GOPVWeek.writeCell(d,'Bruno','LUN',GOPVWeek.parse('9-15')));
commit(d=>{d.turni_db.Bruno.fte=24;});
commit(()=>{});// nessuna modifica: nessuna operazione
let L=S.list(D);a.equal(L.length,3);
a.match(L[2].testo,/Anna · LUN: 9-13 → MALATTIA/);a.match(L[1].testo,/Bruno · LUN: — → 9-15/);a.equal(L[0].tipo,'persone');a.match(L[0].testo,/Persone e contratti/);
a.deepEqual(S.list(D,{tipo:'turno'}).map(o=>o.persona),['Bruno','Anna']);a.deepEqual(S.list(D,{persona:'ann'}).map(o=>o.id),[1]);a.equal(S.list(D,{settimana:'2027-03-08'}).length,0);
console.log('PASS EV-26 operazioni logiche: turni (prima → dopo), persone; nessuna operazione se nulla cambia; filtri tipo/persona/settimana');
// ripristino: Anna torna 9-13, nuova operazione con origine, storico intatto
const o=commit(d=>S.restore(d,1),{origine:1});a.equal(o.persona,'Anna');
const r=D.entries.LUN.find(x=>x.dipendente==='Anna');a.equal(r.e1,'09:00');a.equal(r.u1,'13:00');a.equal(r.causale||'','');
L=S.list(D);a.equal(L.length,4);a.equal(L[0].origine,1);a.match(L[0].testo,/Anna · LUN: MALATTIA → 9-13/);
console.log('PASS EV-26 «Ripristina com\'era»: riga di prima rimessa, registrata come nuova operazione (origine n. 1), nulla cancellato');
// ripristino di una cella creata: torna vuota
commit(d=>S.restore(d,2),{origine:2});a.equal(GOPVHours.rowMinutes(D.entries.LUN.find(x=>x.dipendente==='Bruno')),0);
// altra settimana: non ripristinabile
D.week_start='2027-03-08';a.equal(S.restorable(D,S.list({storico_v100:D.storico_v100})[0]),false);a.throws(()=>S.restore(D,1),/settimana aperta/);
console.log('PASS EV-26 cella creata ripristinata vuota; turni di un\'altra settimana non ripristinabili da qui');
// conservazione controllata
const big={week_start:'w',entries:{LUN:[]},storico_v100:{ops:Array.from({length:S.MAX},(_,i)=>({id:i+1,tipo:'x'})),next:S.MAX+1}};
const p=S.pre(big);big.scheduler_cfg={a:1};S.post(big,p);a.equal(big.storico_v100.ops.length,S.MAX);a.equal(big.storico_v100.ops[0].id,2);
console.log('PASS EV-26 conservazione: ultime',S.MAX,'operazioni');
