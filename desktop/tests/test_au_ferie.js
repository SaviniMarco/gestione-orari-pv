'use strict';
// AU-03 (audit indipendente 13/12 sulla 98.3.0): ferie predittive e validità del contratto giorno per giorno. Dati SINTETICI.
// Prima: Bruno, assunto il 1° aprile, contava come persona con le chiavi a marzo → simulazione VERDE con 1 chiave.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVRisorse=require(app('risorse100.js'));const F=require(app('ferie100.js'));
const P=(x={})=>({fte:40,giorni_lav_contratto:5,gruppo_presidio:'V',...x});
function store(over={}){return {week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'13:00',chiuso_gg:{DOM:true},presidio_min_default:1,
  rules_v61:{limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1,max_ore_giorno:8}}},
 turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({chiavi_apertura:true,chiavi_chiusura:true,data_assunzione:'2027-04-01'}),Carla:P(),Dario:P()},
 ferie_annuali:{},gruppi_presidio:[],...over};}
const keyMsgs=r=>r.settimane.flatMap(w=>w.dopo.problemi).filter(p=>p.tipo==='chiavi').map(p=>p.msg);
const snap=D=>JSON.stringify(D);

// Scenario dell'audit: Anna (chiavi) chiede ferie il 1° marzo, Bruno (chiavi) assunto il 1° aprile.
let D=store();const before=snap(D);let r=F.simulate(D,{nome:'Anna',dal:'2027-03-01',al:'2027-03-01'});
a.equal(snap(D),before,'la simulazione non scrive nel database');
a.notEqual(r.esito,'verde','mancanza certa di chiavi: mai verde');a.equal(r.esito,'rosso');
a.ok(keyMsgs(r).some(m=>/LUN 01\/03: chiavi per l'apertura 0 su 1/.test(m)),JSON.stringify(keyMsgs(r)));
a.equal(r.settimane[0].dopo.days[0].chiavi_apertura,0,'Bruno non ancora assunto non conta');
console.log('PASS scenario audit: Bruno assunto il 01/04 non conta a marzo → ROSSO, chiavi 0 su 1; database intatto');
// Dopo l'assunzione Bruno conta: stessa richiesta ad aprile = verde.
D=store();r=F.simulate(D,{nome:'Anna',dal:'2027-04-05',al:'2027-04-05'});a.equal(r.esito,'verde',JSON.stringify(r.settimane[0].dopo.problemi));
console.log('PASS dopo l\'assunzione la stessa richiesta è verde');
// Assunzione a metà settimana: giorni prima esclusi; ore della settimana in proporzione ai giorni di contratto.
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({data_assunzione:'2027-03-04'})}});
let w=F.weekCheck(D,'2027-03-01',null);
a.deepEqual(w.days.filter(x=>x.aperto).map(x=>x.disponibili),[1,1,1,2,2,2],'Bruno disponibile da giovedì');
a.equal(w.ore_disponibili,40+24,'Anna 40 h + Bruno 3 giorni su 5 = 24 h (prima 40 + 40)');
console.log('PASS assunzione giovedì: disponibile da giovedì, 24 h su 40 nella settimana');
// Cessazione a metà settimana e contratto a termine (data_fine_contratto inclusa).
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({data_fine_contratto:'2027-03-02'})}});
w=F.weekCheck(D,'2027-03-01',null);a.deepEqual(w.days.filter(x=>x.aperto).map(x=>x.disponibili),[2,2,1,1,1,1]);a.equal(w.ore_disponibili,40+16);
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({cessato:true})}});a.equal(F.weekCheck(D,'2027-03-01',null).days[0].disponibili,1,'cessato senza data = fuori');
console.log('PASS cessazione martedì (inclusa) e cessato senza data');
// Rinnovo: data_inizio_contratto nuova dopo una fine precedente → conta dalla nuova data.
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({data_assunzione:'2025-01-01',data_inizio_contratto:'2027-03-03'})}});
a.deepEqual(F.weekCheck(D,'2027-03-01',null).days.filter(x=>x.aperto).map(x=>x.disponibili),[1,1,2,2,2,2]);
console.log('PASS rinnovo: conta dalla data di inizio del contratto in corso');
// Direttore escluso dal presidio vendita ma con le chiavi: conta per aprire, non per il presidio.
D=store({turni_db:{Dir:P({escluso_presidio:true,chiavi_apertura:true,chiavi_chiusura:true}),Carla:P()}});
w=F.weekCheck(D,'2027-03-01',null);a.equal(w.days[0].disponibili,1,'presidio: solo Carla');a.equal(w.days[0].chiavi_apertura,1,'chiavi: il direttore apre');
a.ok(!w.problemi.some(p=>p.tipo==='chiavi'),JSON.stringify(w.problemi));
console.log('PASS direttore escluso dal presidio: conta per le chiavi (prima: chiavi 0)');
// Persona disponibile solo in alcune fasce: permesso 09–11 dell'unica con le chiavi = apertura scoperta, chiusura no.
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P()}});
r=F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',fascia_dal:'09:00',fascia_al:'11:00'});
a.deepEqual(keyMsgs(r),['MAR 02/03: chiavi per l\'apertura 0 su 1']);
console.log('PASS permesso 09–11 dell\'unica con le chiavi: apertura scoperta, chiusura coperta');
// Unico cassiere assente: cassa minima 1, solo Carla abilitata.
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P({indennita_cassa:true}),Dario:P()},gruppi_presidio:[{nome:'CASSA',solo_cassa:true,min_persone:1}]});
r=F.simulate(D,{nome:'Carla',dal:'2027-03-03',al:'2027-03-03'});a.equal(r.esito,'rosso');
a.ok(r.nuovi_problemi.some(p=>p.tipo==='cassa'&&/MER 03\/03 09:00–13:00: cassa \(1\)\. Serve 1 persona; nessuna persona utilizzabile\. Carla in ferie\..*scoperto: cassa 0\/1/.test(p.msg)),JSON.stringify(r.nuovi_problemi));
console.log('PASS unico cassiere in ferie: rosso «cassa 0 persone abilitate»');
// Unico responsabile/obbligatorio di un'attività obbligatoria assente.
const R=global.GOPVRisorse;D=store();R.upsert(D,R.blank({id:'inv',nome:'Inventario',modalita:'fissa',ora_da:'09:00',ora_a:'11:00',persone_min:1,persone_desiderate:1,persone_max:1,
 ricorrenza:{tipo:'giorni',giorni:['GIO']},persone:{obbligatorie:['Carla'],abilitate:['Carla']}}));
r=F.simulate(D,{nome:'Carla',dal:'2027-03-04',al:'2027-03-04'});
a.ok(r.nuovi_problemi.some(p=>p.tipo==='attivita'&&/Inventario/.test(p.msg)),JSON.stringify(r.nuovi_problemi));
console.log('PASS unica persona abilitata a un\'attività obbligatoria in ferie: segnalato');
// Attività prima dell'apertura: chi apre alle 08 deve poter fare l'attività.
D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P()}});R.upsert(D,R.blank({id:'sc',nome:'Scarico',modalita:'fissa',ora_da:'08:00',ora_a:'09:00',persone_min:1,persone_desiderate:1,persone_max:1,
 ricorrenza:{tipo:'giorni',giorni:['VEN']},persone:{abilitate:['Carla']}}));
w=F.weekCheck(D,'2027-03-01',null);a.ok(w.problemi.some(p=>p.tipo==='chiavi'&&/VEN 05\/03: chiavi per l'apertura alle 08:00 \(Scarico\) 0 su 1/.test(p.msg)),JSON.stringify(w.problemi));
console.log('PASS scarico 08:00 che può fare solo chi non ha le chiavi: segnalato anche senza ferie');
// Stima, non verifica completa.
a.equal(F.simulate(store(),{nome:'Carla',dal:'2027-03-01',al:'2027-03-01'}).stima,true);
console.log('PASS esito dichiarato come stima preliminare (verifica completa: Prepara la settimana)');
