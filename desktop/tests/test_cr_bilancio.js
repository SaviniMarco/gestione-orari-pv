'use strict';
// Audit coerenza 14/12 (98.4.0), CR-05: bilancio delle attività riconciliato FASCIA PER FASCIA. Dati SINTETICI.
// 98.4.0: Riassortimento 10–11 min 1 max 2 con 2 persone, 15–16 min 1 max 2 con 0 → «richieste 2, assegnate 2, mancanti 0»,
// mentre il controllo finale segnalava la scopertura delle 15–16. Atteso: 2 richieste, 2 assegnate, 1 utile, 1 oltre il minimo
// (consentita dal massimo), 1 mancante; il bilancio e il controllo finale dicono la stessa cosa.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));const WA=require(app('week-audit83.js'));global.GOPVWeekAudit=WA;
const R=global.GOPVRisorse,DAYS=R.DAYS,W='2027-03-01';
const open=g=>g==='DOM'?null:{a:540,b:1260};
const due={P:{contratto_h:40,assenze_h:0,permessi_h:0,formazione_h:0,chiusure_h:0}};
function store(acts,assign={}){const D={week_start:W,turni_db:{A:{fte:40},B:{fte:40},C:{fte:40}},scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true}},entries:{},attivita_v100:{catalogo:[],rev:0}};
 for(const g of DAYS)D.entries[g]=[];for(const x of acts)R.upsert(D,R.blank(x));
 for(const [g,L] of Object.entries(assign))for(const [n,e,u,at] of L)D.entries[g].push({dipendente:n,e1:e,u1:u,attivita:(at||[]).map(([id,da,aa])=>({id,da,a:aa}))});return D;}
const bal=D=>R.balance(D,{due,occ:R.occurrences(D,W,open)});
const RI=(f)=>({id:'ri',nome:'Riassortimento',modalita:'matrice',persone:{abilitate:['A','B','C']},ricorrenza:{tipo:'giorni',giorni:[]},matrice:{tipo:'fabbisogno',giorni:{MAR:f}}});
const F2=[{da:'10:00',a:'11:00',min:1,des:1,max:2},{da:'15:00',a:'16:00',min:1,des:1,max:2}];
let n=0;const ok=m=>{n++;console.log('PASS',m);};

{const D=store([RI(F2)],{MAR:[['A','09:00','13:00',[['ri','10:00','11:00']]],['B','09:00','13:00',[['ri','10:00','11:00']]]]});const b=bal(D),x=b.per_attivita[0];
 a.equal(x.richieste,2);a.equal(x.assegnate,2);a.equal(x.utili,1,'utile al minimo');a.equal(x.eccedenti,1,'oltre il minimo (consentita dal massimo)');a.equal(x.oltre_massimo,0);
 a.equal(x.mancanti,1,'98.4.0: 0');a.equal(b.operative_mancanti,1);
 const fs=x.giorni[0].fasce;a.deepEqual(fs.map(f=>[f.da,f.utili,f.mancanti,f.oltre_minimo]),[[600,1,0,1],[900,0,1,0]]);
 a.equal(b.lavorabili,40);a.equal(b.operative,3,'2 consumate + 1 ancora da garantire');a.equal(b.commerciali,37,'40 − 2 già fatte − 1 da garantire');
 // stesso verdetto del controllo finale: scoperta 15–16
 const au=WA.forState(D).auditSchedule();const miss=[...au.errors,...au.warnings].filter(e=>e.code==='ATTIVITA_PERSONE_MANCANTI');
 a.ok(miss.some(e=>/15:00/.test(e.message)),JSON.stringify(miss.map(e=>e.message)));a.ok(!miss.some(e=>/10:00–11:00/.test(e.message)));
 ok('Riassortimento 10–11 = 2 persone, 15–16 = 0: utile 1, oltre il minimo 1, mancante 1 (98.4.0: mancanti 0), prevista 37; il controllo finale segnala le 15:00');}
// oltre il massimo e fuori fascia
{const F=[{da:'10:00',a:'11:00',min:1,des:1,max:1}];const D=store([RI(F)],{MAR:[['A','09:00','13:00',[['ri','10:00','12:00']]],['B','09:00','13:00',[['ri','10:00','11:00']]]]});
 const x=bal(D).per_attivita[0];a.equal(x.utili,1);a.equal(x.oltre_massimo,1,'2 persone con massimo 1');a.equal(x.fuori_fascia,1,'11–12 fuori dalle fasce');a.equal(x.mancanti,0);
 ok('2 persone su massimo 1: 1 h oltre il massimo; 11–12 fuori dalle fasce: 1 h incompatibile');}
// fissa a 3 persone: la terza mancante non è compensata da ore in più dopo
{const SC={id:'sc',nome:'Scarico',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['MAR']}};
 const D=store([SC],{MAR:[['A','09:00','15:00',[['sc','10:00','14:00']]]]});const x=bal(D).per_attivita[0];
 a.equal(x.richieste,4);a.equal(x.assegnate,4);a.equal(x.utili,2);a.equal(x.mancanti,2);a.equal(x.fuori_fascia,2);
 ok('scarico 10–12 a 2 persone, una sola persona 10–14: utile 2, mancante 2, fuori fascia 2 (prima: soddisfatto)');}
// monte ore in finestre: nessun minimo per finestra, conta il monte; oltre persone_max non vale
{const MF={id:'mf',nome:'Cambi prezzo',modalita:'matrice',persone_max:1,ricorrenza:{tipo:'giorni',giorni:[]},matrice:{tipo:'finestre',monte_min:120,monte_per:'giorno',giorni:{MAR:[{da:'10:00',a:'12:00'},{da:'15:00',a:'17:00'}]}}};
 let D=store([MF],{MAR:[['A','09:00','18:00',[['mf','15:00','17:00']]]]});let x=bal(D).per_attivita[0];
 a.equal(x.richieste,2);a.equal(x.mancanti,0,'2 h nella seconda finestra bastano: nessun minimo per finestra');
 D=store([MF],{MAR:[['A','09:00','18:00',[['mf','10:00','11:00']]],['B','09:00','18:00',[['mf','10:00','11:00']]]]});x=bal(D).per_attivita[0];
 a.equal(x.utili,1,'massimo 1 persona insieme: 1 h valida');a.equal(x.mancanti,1);a.equal(x.oltre_massimo,1);
 ok('monte 2 h in due finestre: 2 h nella seconda = soddisfatto; 2 persone insieme con massimo 1 = 1 h valida, 1 mancante');}
// 3 ore × 3 persone = 9 ore-persona
{const SC={id:'sc',nome:'Scarico',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',persone_min:3,persone_desiderate:3,persone_max:3,ricorrenza:{tipo:'giorni',giorni:['MAR']}};
 const D=store([SC],{MAR:['A','B','C'].map(p=>[p,'09:00','13:00',[['sc','09:00','12:00']]])});const b=bal(D);
 a.equal(b.operative_richieste,9);a.equal(b.operative_utili,9);a.equal(b.operative_mancanti,0);a.equal(b.operative_eccedenti,0);
 ok('3 ore × 3 persone = 9 ore-persona, tutte utili');}
console.log(`\n${n} gruppi di controlli superati`);
