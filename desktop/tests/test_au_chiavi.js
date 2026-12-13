'use strict';
// AU-01 (audit indipendente 13/12 sulla 98.3.0): chiavi al PRIMO INGRESSO e all'ULTIMA USCITA operativa, non solo
// all'apertura/chiusura commerciale. Dati SINTETICI. Negozio 09–13, scarico 08–09.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVRisorse=require(app('risorse100.js'));const W=require(app('week-audit83.js'));
const ACT={id:'att-001',nome:'Scarico merce',stato:'attiva',modalita:'fissa',ora_da:'08:00',ora_a:'09:00',persone_min:1,obbligatoria:true,
 presidio_vendita:false,presenza_fisica:true,apertura_chiusura:true,ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{abilitate:['A','B','C']}};
function make({A=['08:00','12:00'],B=['09:00','13:00'],C=null,keys={B:{chiavi_apertura:true,chiavi_chiusura:true}},vincoli={},lim={},acts=[ACT],att={A:[['08:00','09:00']]},
  chiuso=false,causali={}}={}){
 const row=(n,t)=>{if(causali[n])return {dipendente:n,causale:causali[n],_grp:'V'};if(!t)return null;const r={dipendente:n,_grp:'V',e1:t[0],u1:t[1]};
  if(att[n])r.attivita=att[n].map(([da,aa,id])=>({id:id||'att-001',da,a:aa}));return r;};
 const LUN=[row('A',A),row('B',B),row('C',C)].filter(Boolean);
 return {week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'13:00',chiuso_gg:chiuso?{LUN:true}:{},
   rules_v61:{vincoli:{chiavi_apertura:'hard',chiavi_chiusura:'hard',...vincoli},limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1,...lim}}},
  turni_db:{A:{gruppo_presidio:'V',...keys.A},B:{gruppo_presidio:'V',...keys.B},C:{gruppo_presidio:'V',...keys.C}},
  attivita_v100:{catalogo:acts,rev:1},entries:{LUN,MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]}};}
const keyIssues=D=>W.forState(D).auditSchedule().errors.filter(e=>/^CHIAVI_/.test(e.code)&&(e.day||e.key.split('|')[1])==='LUN');
const codes=D=>keyIssues(D).map(e=>e.code+(e.time?'@'+e.time:'')).sort();

// 1. Scenario dell'audit: A senza chiavi entra alle 08 (scarico), B con chiavi alle 09 → nessuno può aprire alle 08.
let L=keyIssues(make());a.ok(L.some(e=>e.code==='CHIAVI_APERTURA'&&e.time==='08:00'),'primo ingresso senza chiavi: '+JSON.stringify(L));
a.match(L.find(e=>e.code==='CHIAVI_APERTURA').message,/primo ingresso delle 08:00/);
console.log('PASS 1 primo ingresso senza chiavi (08:00, apertura al pubblico 09:00) = CHIAVI_APERTURA');
// 2. Primo ingresso con chiavi: A ha le chiavi d'apertura → nessun errore d'apertura (una sola apertura, non due).
a.deepEqual(codes(make({keys:{A:{chiavi_apertura:true},B:{chiavi_apertura:true,chiavi_chiusura:true}}})),[]);
a.deepEqual(codes(make({keys:{A:{chiavi_apertura:true},B:{chiavi_chiusura:true}}})),[],'aperto alle 08 da A: alle 09 non serve una seconda apertura');
console.log('PASS 2 primo ingresso con chiavi: nessun errore; alle 09 non serve una seconda apertura');
// 3. Chiavi disponibili solo all'apertura commerciale (B alle 09) → errore come in 1, anche se B entra alle 09:15 (prima: solo quel caso).
a.deepEqual(codes(make({B:['09:15','13:00']})),['CHIAVI_APERTURA@08:00']);
console.log('PASS 3 chiavi solo all\'apertura commerciale: errore al primo ingresso');
// 4. Ultima uscita senza chiavi: B (chiavi) esce alle 12, C (senza) resta fino alle 13 → chiusura scoperta.
a.deepEqual(codes(make({keys:{A:{chiavi_apertura:true},B:{chiavi_apertura:true,chiavi_chiusura:true}},B:['08:00','12:00'],A:['09:00','13:00'],att:{B:[['08:00','09:00']]}})),['CHIAVI_CHIUSURA@13:00']);
console.log('PASS 4 ultima uscita senza chiavi = CHIAVI_CHIUSURA');
// 5. Attività dopo la chiusura: riordino 13–14 di C senza chiavi, B (chiavi) esce alle 13 → nessuno chiude alle 14.
const POST={...ACT,id:'att-002',nome:'Riordino',ora_da:'13:00',ora_a:'14:00'};
a.deepEqual(codes(make({keys:{A:{chiavi_apertura:true},B:{chiavi_chiusura:true}},acts:[ACT,POST],C:['10:00','14:00'],att:{A:[['08:00','09:00']],C:[['13:00','14:00','att-002']]}})),['CHIAVI_CHIUSURA@14:00']);
a.deepEqual(codes(make({keys:{A:{chiavi_apertura:true},B:{chiavi_chiusura:true},C:{chiavi_chiusura:true}},acts:[ACT,POST],C:['10:00','14:00'],att:{A:[['08:00','09:00']],C:[['13:00','14:00','att-002']]}})),[]);
console.log('PASS 5 attività dopo la chiusura: serve chi chiude alle 14:00');
// 6. Giorno chiuso al pubblico con inventario 08–12: serve chi apre e chi chiude anche se il negozio è chiuso.
const INV={...ACT,id:'att-003',nome:'Inventario',ora_da:'08:00',ora_a:'12:00'};
L=codes(make({chiuso:true,acts:[INV],A:['08:00','12:00'],B:null,att:{A:[['08:00','12:00','att-003']]}}));
a.deepEqual(L,['CHIAVI_APERTURA@08:00','CHIAVI_CHIUSURA@12:00']);
a.deepEqual(codes(make({chiuso:true,acts:[INV],A:['08:00','12:00'],B:null,keys:{A:{chiavi_apertura:true,chiavi_chiusura:true}},att:{A:[['08:00','12:00','att-003']]}})),[]);
a.deepEqual(codes(make({chiuso:true,A:null,B:null})),[],'giorno chiuso senza nessuno: nessun controllo');
console.log('PASS 6 giorno chiuso con inventario: apertura e chiusura richieste; nessuno al lavoro = nessun controllo');
// 7. Attività che non consente di aprire (apertura_chiusura=false): A ha le chiavi ma alle 08 è in un'attività esterna.
const EXT={...ACT,id:'att-004',nome:'Ritiro merce in sede',apertura_chiusura:false};
a.deepEqual(codes(make({acts:[EXT],keys:{A:{chiavi_apertura:true},B:{chiavi_chiusura:true}},att:{A:[['08:00','09:00','att-004']]}})),['CHIAVI_APERTURA@08:00']);
console.log('PASS 7 attività che impedisce di aprire: chi la fa non conta per le chiavi in quella fascia');
// 8. Regola disattivata · 9. minimo 0: nessun errore.
a.deepEqual(codes(make({vincoli:{chiavi_apertura:'off'}})),[]);a.deepEqual(codes(make({lim:{apertura_min_chiavi:0}})),[]);
console.log('PASS 8–9 regola disattivata / minimo 0: nessun errore');
// 10. Minimo due persone con chiavi: A e B entrambi con chiavi ma B entra alle 09 → al primo ingresso solo 1 su 2.
L=keyIssues(make({lim:{apertura_min_chiavi:2},keys:{A:{chiavi_apertura:true},B:{chiavi_apertura:true,chiavi_chiusura:true}}}));
a.ok(L.some(e=>e.code==='CHIAVI_APERTURA'&&/1\/2/.test(e.message)),JSON.stringify(L));
a.deepEqual(codes(make({lim:{apertura_min_chiavi:2},B:['08:00','13:00'],keys:{A:{chiavi_apertura:true},B:{chiavi_apertura:true,chiavi_chiusura:true}}})),[]);
console.log('PASS 10 minimo 2: 1/2 al primo ingresso; con entrambi alle 08 nessun errore');
// 11. Malattia dell'unico responsabile con le chiavi: B in malattia → apertura e chiusura scoperte.
a.deepEqual(codes(make({causali:{B:'MALATTIA'},keys:{B:{chiavi_apertura:true,chiavi_chiusura:true}},C:['09:00','13:00']})),['CHIAVI_APERTURA@08:00','CHIAVI_CHIUSURA@13:00']);
console.log('PASS 11 malattia dell\'unico con le chiavi: apertura e chiusura scoperte');
// 12. Modifica manuale dell'ora d'ingresso: B anticipato alle 08 → errore sparisce; posticipato alle 09:15 → torna.
a.deepEqual(codes(make({B:['08:00','13:00']})),[]);a.deepEqual(codes(make({B:['09:15','13:00']})),['CHIAVI_APERTURA@08:00']);
console.log('PASS 12 modifica manuale dell\'ingresso: il controllo segue l\'ora scritta');
// Senza attività né ingressi anticipati: identico a prima (apertura e chiusura commerciale).
a.deepEqual(codes(make({acts:[],att:{},A:['09:00','12:00']})),[]);
a.deepEqual(codes(make({acts:[],att:{},A:['09:00','12:00'],keys:{B:{chiavi_chiusura:true}}})),['CHIAVI_APERTURA@09:00']);
console.log('PASS non regressione: senza attività vale l\'apertura commerciale come prima');
// Controllo preventivo (Prepara la settimana): scarico obbligatorio 08–09 che solo A e C (senza chiavi) possono fare.
require(app('presidi95.js'));const F=require(app('feasibility92.js'));
const pay=(keys,abil)=>({week_start:'2027-03-01',config:{gran_slot:15,apertura_min:540,chiusura_min:780,chiuso_gg:{SAB:true,DOM:true},presidio_min_default:1,ore_full_time:40,
 apertura_min_chiavi:1,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{chiavi_apertura:'hard',chiavi_chiusura:'off'}},vincoli:{chiavi_apertura:'hard',chiavi_chiusura:'off'}},
 gruppi_presidio:[],dipendenti:['A','B','C'].map(n=>({nome:n,giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],fte:40,chiavi_apertura:keys.includes(n)})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{},
 attivita_v100:[{id:'att-001',gruppo:'ATT:ATT-001',nome:'Scarico merce',vendita:false,obbligatoria:true,apertura:true,abilitati:abil,obbligatori:[],obbligatori_assenti:[],responsabili:[],responsabili_min:0,slot_min:[480,495,510,525].map(s=>['LUN',s,1,1]),totali:[]}]});
const kp=r=>r.problemi.filter(p=>/Chiavi apertura/.test(p.tipo)).map(p=>p.dove);
a.deepEqual(kp(F.analyze(pay(['B'],['A','C']))),['LUN primo ingresso 08:00']);
a.deepEqual(kp(F.analyze(pay(['A'],['A','C']))),[]);
const p0=pay(['B'],['A','C']);p0.attivita_v100=[];a.deepEqual(kp(F.analyze(p0)),[],'senza attività: come prima');
console.log('PASS preventivo: scarico 08:00 che solo chi non ha le chiavi può fare = «Chiavi apertura impossibili · primo ingresso 08:00»');
// La proprietà apertura_chiusura arriva al motore nel file per Colab.
const R=global.GOPVRisorse,Dx=make({acts:[EXT]});const blk=R.solverBlock(Dx);a.equal(blk.find(b=>b.id==='att-004').apertura,false);
a.equal(R.solverBlock(make()).find(b=>b.id==='att-001').apertura,true);
console.log('PASS export Colab: «apertura» dell\'attività nel blocco attivita_v100');
