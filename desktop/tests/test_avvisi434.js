'use strict';
// D-434 / D-435 (27/12), dati SINTETICI: attività con persone che calano prima dell'apertura (o crescono dopo la chiusura) =
// scoperte in ogni caso; avviso quando il tempo massimo è troppo basso per un negozio grande.
const a=require('node:assert/strict');
globalThis.GOPV82=require('../app/correttiva82.js');const F=require('../app/feasibility92.js'),R=require('../app/calcoli96.js');
const N=['P1','P2','P3','P4','P5'],G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const slots=(da,al,n,d='MAR')=>{const o=[];for(let t=da;t<al;t+=15)o.push([d,t,n,n]);return o;};
function input(slot_min,extra={}){return {week_start:'2026-12-14',dipendenti:N.map(nome=>({nome,fte:40,giorni_lav_contratto:5,gruppo_presidio:'VENDITA'})),
 config:{apertura_min_gg:Object.fromEntries(G.map(g=>[g,540])),chiusura_min_gg:Object.fromEntries(G.map(g=>[g,1200])),apertura_gg:Object.fromEntries(G.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(G.map(g=>[g,'20:00'])),gran_slot_min:15,vincoli:{min_parte_spezzato:'hard',parti_turno_con_pausa:'hard'},limiti:{min_parte_spezzato_h:3}},
 rules_v61:{vincoli:{min_parte_spezzato:'hard',parti_turno_con_pausa:'hard'},limiti:{min_parte_spezzato_h:3}},
 presidio:{},presidio_min:{},gruppi_presidio:[],attivita_v100:[{id:'x',gruppo:'ATT:X',nome:'Riassortimento',obbligatoria:true,abilitati:N,slot_min}],...extra};}
const step=p=>F.analyze(p).problemi.filter(x=>x.gradino);
let r=step(input([...slots(450,525,3),...slots(525,540,2)]));a.equal(r.length,1);a.match(r[0].perche,/3 persone alle 07:30 ma solo 2 alle 08:45/);a.deepEqual([r[0].giorno,r[0].dal,r[0].al],['MAR','07:30','08:45']);
a.equal(step(input(slots(450,540,3))).length,0,'stesse persone fino all’apertura');
a.equal(step(input([...slots(450,480,2),...slots(480,540,3)])).length,0,'persone che aumentano verso l’apertura');
a.equal(step(input([...slots(450,540,3),...slots(540,570,2)])).length,0,'il calo dopo l’apertura non è un problema');
a.equal(step(input([...slots(300,480,3),...slots(480,540,2)])).length,0,'3 ore bastano per un pezzo di turno: chi smonta può andare via');
r=step(input([...slots(1200,1215,2),...slots(1215,1260,3)]));a.equal(r.length,1);a.match(r[0].perche,/dopo la chiusura delle 20:00/);
a.equal(step(input([...slots(1200,1215,3),...slots(1215,1260,2)])).length,0,'dopo la chiusura si può calare');
const altra=input([...slots(450,525,3),...slots(525,540,2)]);altra.attivita_v100.push({id:'y',gruppo:'ATT:Y',nome:'Pulizia',obbligatoria:false,abilitati:N,slot_min:[['MAR',525,0,1]]});
a.equal(step(altra).length,0,'un’altra attività può tenere occupata la persona in più');
console.log('PASS D-434: gradino prima dell’apertura e dopo la chiusura, nessun falso allarme nei casi possibili');
const big={dipendenti:33,gruppi:8,score:500,gran_slot_min:15},small={dipendenti:10,gruppi:2,score:150,gran_slot_min:15};
const D=(modalita,min)=>({scheduler_cfg:{tempo_max_a_min:min,solver_strategy:{tempo_max_a_min:min},arresto_v96:{modalita}}});
a.equal(R.shortTime(D('rapida',25),big).minuti,10);a.equal(R.shortTime(D('bilanciata',10),big).minuti,10);
a.equal(R.shortTime(D('bilanciata',25),big),null);a.equal(R.shortTime(D('rapida',25),small),null);a.equal(R.shortTime(D('bilanciata',5),small),null);
console.log('PASS D-435: avviso solo nei negozi grandi con meno di 18 minuti effettivi');
