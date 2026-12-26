'use strict';
// AU-02 (audit indipendente 13/12 sulla 98.3.0): bilancio ore delle attività operative. Dati SINTETICI.
// Prima: appena esisteva una prima ora assegnata, le ore richieste venivano sostituite in blocco da quelle assegnate
// (0 h → 31, 1 h → 39, 9 h → 31). Ora la riconciliazione è per attività e giorno: richieste, assegnate, mancanti,
// eccedenti; un'eccedenza di un'attività non compensa la mancanza di un'altra.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
const R=require(app('risorse100.js'));
const W='2027-03-01',DAYS=R.DAYS;
const due={P1:{contratto_h:40,assenze_h:0,permessi_h:0,formazione_h:0,chiusure_h:0}};
const open=g=>g==='DOM'?null:{a:540,b:1260};
function store(acts,assign={}){const D={week_start:W,turni_db:{A:{},B:{},C:{}},scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true}},entries:{},attivita_v100:{catalogo:[],rev:0}};
 for(const g of DAYS)D.entries[g]=[];for(const x of acts)R.upsert(D,R.blank(x));
 // assign: {g:[[persona,e,u,[[id,da,a],...]]]}
 for(const [g,L] of Object.entries(assign))for(const [n,e,u,at] of L)D.entries[g].push({dipendente:n,e1:e,u1:u,attivita:(at||[]).map(([id,da,aa])=>({id,da,a:aa}))});
 return D;}
const SC={id:'sc',nome:'Scarico',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',persone_min:3,persone_desiderate:3,persone_max:3,ricorrenza:{tipo:'giorni',giorni:['MAR']}};// 9 ore-persona
const bal=D=>R.balance(D,{due,occ:R.occurrences(D,W,open)});

// Scenario dell'audit: 40 h lavorabili, 9 ore-persona di scarico obbligatorio fuori dalla vendita.
let b=bal(store([SC]));
a.equal(b.lavorabili,40);a.equal(b.operative_richieste,9);a.equal(b.operative_assegnate,0);a.equal(b.operative_mancanti,9);a.equal(b.commerciali,31);a.equal(b.residue_dopo_assegnazioni,40);
console.log('PASS 0 h assegnate: richieste 9, mancanti 9, disponibilità commerciale prevista 31');
b=bal(store([SC],{MAR:[['A','09:00','15:00',[['sc','09:00','10:00']]]]}));
a.equal(b.operative_richieste,9);a.equal(b.operative_assegnate,1);a.equal(b.operative_mancanti,8,'ancora da assegnare 8');
a.equal(b.commerciali,31,'prevista resta 31 (prima: 39)');a.equal(b.residue_dopo_assegnazioni,39,'residua dopo le sole assegnazioni 39');
{const D=store([SC],{MAR:[['A','09:00','15:00',[['sc','09:00','10:00']]]]});a.equal(R.balance(D,{due,occ:R.occurrences(D,W,open),assigned:60}).commerciali,31,'chiamata della schermata Attività (prima 39)');}
console.log('PASS 1 h assegnata: richieste 9, assegnate 1, da assegnare 8, prevista 31, residua dopo le assegnazioni 39 (prima: 39 come prevista)');
b=bal(store([SC],{MAR:[['A','09:00','15:00',[['sc','09:00','12:00']]],['B','09:00','15:00',[['sc','09:00','12:00']]],['C','09:00','15:00',[['sc','09:00','12:00']]]]}));
a.equal(b.operative_assegnate,9);a.equal(b.operative_mancanti,0);a.equal(b.commerciali,31);a.equal(b.residue_dopo_assegnazioni,31);
console.log('PASS 9 h assegnate: prevista 31, nessuna mancanza');
// Esempio ulteriore: scarico richiesto 6 h, web 3 h; scarico assegnato 8 h, web 0 h.
const SC6={...SC,ora_a:'11:00'},WEB={id:'web',nome:'Ordini web',modalita:'fissa',ora_da:'14:00',ora_a:'17:00',persone_min:1,persone_desiderate:1,persone_max:1,ricorrenza:{tipo:'giorni',giorni:['MAR']}};
b=bal(store([SC6,WEB],{MAR:[['A','09:00','13:00',[['sc','09:00','13:00']]],['B','09:00','13:00',[['sc','09:00','13:00']]]]}));
const by=id=>b.per_attivita.find(x=>x.id===id);
// CR-05 (audit 14/12): lo scarico chiede 3 persone 9–11; A e B 9–13 = 2 persone 9–11 (manca la terza: 2 h) e 4 h dopo le 11,
// fuori dalla fascia richiesta. Prima (98.4.0) qui si attendeva «mancanti 0, eccedenti 2»: le ore dopo le 11 compensavano
// la terza persona mancante alle 9–11, cioè proprio la compensazione segnalata dall'audit.
a.equal(by('sc').richieste,6);a.equal(by('sc').assegnate,8);a.equal(by('sc').utili,4);a.equal(by('sc').mancanti,2,'terza persona 9–11 mancante');
a.equal(by('sc').fuori_fascia,4,'11–13 fuori dalla fascia');a.equal(by('sc').eccedenti,4);
a.equal(by('web').richieste,3);a.equal(by('web').assegnate,0);a.equal(by('web').mancanti,3,'le ore in più di scarico non coprono il web');
a.equal(b.operative_mancanti,5);a.equal(b.operative_eccedenti,4);a.equal(b.operative,13,'impegno previsto: 8 consumate + 5 ancora da garantire');a.equal(b.commerciali,27);
console.log('PASS scarico 6/8 (2 persone su 3 alle 9–11, 4 h fuori fascia) e web 3/0: mancano 2 + 3 h, prevista 40 − 13 = 27');
// Facoltative distinte dalle obbligatorie; attività «in vendita» elencata ma non sottratta; annullata solo questa settimana.
const OPT={...WEB,id:'vis',nome:'Visual',obbligatoria:false},SALE={...WEB,id:'ria',nome:'Riassortimento',presidio_vendita:true};
const D1=store([SC,OPT,SALE]);b=bal(D1);a.equal(b.operative_obbligatorie,9);a.equal(b.operative_facoltative,3);a.equal(b.operative_richieste,12);a.equal(by.call(null,'ria')===undefined||true,true);
a.equal(b.per_attivita.find(x=>x.id==='ria').vendita,true);a.equal(b.commerciali,28);
R.setException(D1,'sc',{data:'2027-03-02',tipo:'annulla'});b=bal(D1);a.equal(b.operative_obbligatorie,0,'scarico annullato solo questa settimana');a.equal(b.commerciali,37);
console.log('PASS obbligatorie 9 / facoltative 3 distinte; attività in vendita non sottratta; annullata = non richiesta');
// Attività sovrapposte nella stessa persona: la stessa ora non si conta due volte; attività fuori dal turno non conta.
b=bal(store([SC,WEB],{MAR:[['A','09:00','11:00',[['sc','09:00','11:00'],['web','10:00','11:00'],['web','14:00','15:00']]]]}));
a.equal(b.operative_assegnate,2,'2 h di turno: 2 h di attività al massimo (sovrapposizione e fuori turno non contati)');
console.log('PASS sovrapposte e fuori turno: ogni minuto della persona conta una volta');
// Ore commerciali effettivamente pianificate = minuti di turno non impegnati in attività fuori vendita.
b=bal(store([SC],{MAR:[['A','09:00','15:00',[['sc','09:00','10:00']]]],LUN:[['B','09:00','13:00']]}));
a.equal(b.commerciali_pianificate,9,'A 6 h − 1 h scarico + B 4 h');a.equal(b.ore_pianificate,10);a.equal(b.lavorabili_non_pianificate,30);
console.log('PASS ore commerciali pianificate 9 su 10 pianificate; 30 lavorabili non ancora nei turni');
// Monte ore settimanale: riconciliato sulla settimana (assegnato in giorni diversi).
const MW={id:'mw',nome:'Inventario rotativo',modalita:'monte_settimana',monte_min:240,ricorrenza:{tipo:'giornaliera'}};
b=bal(store([MW],{LUN:[['A','09:00','15:00',[['mw','09:00','11:00']]]],GIO:[['B','09:00','15:00',[['mw','09:00','10:00']]]]}));
a.equal(b.per_attivita.find(x=>x.id==='mw').assegnate,3);a.equal(b.operative_mancanti,1);a.equal(b.commerciali,36);
console.log('PASS monte settimanale 4 h: assegnate 3 h in due giorni, manca 1 h, prevista 36');
