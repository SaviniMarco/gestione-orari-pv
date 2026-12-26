'use strict';
// AU-09 (audit 13/12, punto 6 «regole condivise»): orario del giorno. Le attività operative (occorrenze, blocco per Colab,
// bilancio, controllo preventivo) usavano l'orario base di Regole, il controllo finale l'orario EFFETTIVO (calendario annuale:
// chiusure festive, aperture speciali). Dati SINTETICI. Settimana 01/03/2027.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const R=global.GOPVRisorse,W=global.GOPVWeekAudit,DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const act=(id,x)=>R.blank({id,nome:id,obbligatoria:true,ricorrenza:{tipo:'giorni',giorni:['LUN','MAR']},persone:{abilitate:['A'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]},...x});
function make(events){return {week_start:'2027-03-01',turni_db:{A:{gruppo_presidio:'V',fte:20}},gruppi_presidio:[{nome:'V'}],entries:Object.fromEntries(DAYS.map(g=>[g,[]])),
 scheduler_cfg:{apertura:'09:00',chiusura:'20:00',chiuso_gg:{DOM:true}},produttivita:{annual86:{years:{2027:{events}}}},
 attivita_v100:{rev:1,catalogo:[act('scarico',{ora_da:'08:00',ora_a:'09:00'}),act('riordino',{ora_da:'A-60',ora_a:'A'})]}};}
// 1. Chiusura festiva lunedì da calendario: niente attività quel giorno (come il controllo finale, che non vede apertura).
let D=make({'2027-03-01':{type:'Chiusura'}});
a.equal(W.forState(D).coverage('LUN'),null,'controllo finale: LUN chiuso');
let occ=R.occurrences(D,D.week_start,R.openFromCfg(D));
a.deepEqual(occ.filter(o=>o.giorno==='LUN').map(o=>o.id),[],'nessuna attività nel giorno chiuso dal calendario');
a.deepEqual(occ.filter(o=>o.giorno==='MAR').map(o=>o.id).sort(),['riordino','scarico']);
console.log('PASS 1 chiusura da calendario: attività del lunedì non generate (stesso orario del controllo finale)');
// 2. Apertura speciale martedì 10–22: il riordino 09–10 di A è PRIMA dell'apertura (fuori orario), non ore di vendita/apertura.
D=make({'2027-03-02':{type:'Apertura speciale',from:'10:00',to:'22:00'}});
a.equal(W.forState(D).coverage('MAR').open,600);
D.attivita_v100.catalogo=[act('riordino',{ora_da:'09:00',ora_a:'10:00',ricorrenza:{tipo:'giorni',giorni:['MAR']}})];
D.entries.MAR=[{dipendente:'A',_grp:'V',e1:'09:00',u1:'14:00',attivita:[{id:'riordino',da:'09:00',a:'10:00'}]}];
const b=R.balance(D,{due:W.forState(D).auditSchedule().due,occ:R.occurrences(D,D.week_start,R.openFromCfg(D))});
a.equal(b.fuori_apertura_pianificate,1,'09–10 prima dell\'apertura speciale delle 10');a.equal(b.operative_in_apertura_pianificate,0);a.equal(b.commerciali_pianificate,4);
console.log('PASS 2 apertura speciale da calendario: ore prima delle 10 contate fuori orario (stesso orario del controllo finale)');
console.log('PASS test_au_orario');
