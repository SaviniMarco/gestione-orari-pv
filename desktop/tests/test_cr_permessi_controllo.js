'use strict';
// Audit coerenza 14/12 (98.4.0): permessi a ore e stato degli eventi nel CONTROLLO FINALE (week-audit83), con il modello
// condiviso (disponibilita100.js). Dati SINTETICI. Permesso retribuito = minuti delle fasce unite (come il motore,
// _v73_merge_ranges); giorno chiuso = nessun effetto (come il motore); settimana pubblicata = solo la parte del permesso
// dentro il turno pubblicato (D-314, come RC-09 per le assenze a giornata); annullata/rifiutata = nessun effetto.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));const W=require(app('week-audit83.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function mk(evs,{pub=null,entries={}}={}){const E=Object.fromEntries(DAYS.map(g=>[g,entries[g]||[]]));
 const s={week_start:'2027-03-01',turni_db:{A:{fte:40,giorni_lav_contratto:5,gruppo_presidio:'V'}},gruppi_presidio:[{nome:'V'}],entries:E,ferie_annuali:{2027:{A:evs}},
  scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true},chiusura_policy:'riposo_tutti',rules_v61:{vincoli:{ore_contrattuali:'soft'}}}};
 if(pub)s.versioni_settimana_v271={'2027-03-01':{preventivo:{at:'x',entries:pub}}};return s;}
const due=(evs,o)=>W.forState(mk(evs,o)).auditSchedule().due.A;
let n=0;const ok=m=>{n++;console.log('PASS',m);};

{a.equal(due({}).target,40);
 a.equal(due({'2027-03-02':{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'12:00'}}).permessi_h,2);
 a.equal(due({'2027-03-02':{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'10:15'}}).permessi_h,0.25);
 a.equal(due({'2027-03-02':{tipo:'permesso_ore',fasce_orarie:[{dal:'10:00',al:'12:00'},{dal:'11:00',al:'13:00'}]}}).permessi_h,3,'sovrapposti: 3 h (98.4.0: 4)');
 a.equal(due({'2027-03-02':{tipo:'permesso_ore',fasce_orarie:[{dal:'10:00',al:'11:00'},{dal:'15:00',al:'16:00'}]}}).permessi_h,2,'due permessi nel giorno');
 a.equal(due({'2027-03-07':{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'12:00'}}).permessi_h,0,'domenica chiusa: nessun effetto (98.4.0: 2, il motore 0)');
 a.equal(due({'2027-03-02':{tipo:'indisp_oraria',fascia_dal:'10:00',fascia_al:'12:00'}}).permessi_h,0,'indisponibilità: non scala ore');
 ok('permesso 2 h = 2; 15 min = 0,25; sovrapposti 10–12 e 11–13 = 3 (98.4.0: 4); due nel giorno = 2; domenica chiusa = 0 (98.4.0: 2); indisponibilità = 0');}
{const ev={'2027-03-02':{tipo:'permesso_ore',fascia_dal:'13:00',fascia_al:'14:00'}};
 const pub={MAR:[{dipendente:'A',_grp:'V',e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'}]};
 a.equal(due(ev,{pub}).permessi_h,0,'pubblicata: permesso nella pausa = 0');
 a.equal(due({'2027-03-02':{tipo:'permesso_ore',fascia_dal:'12:00',fascia_al:'15:00'}},{pub}).permessi_h,2,'pubblicata, spezzato: 12–13 e 14–15');
 a.equal(due({'2027-03-03':{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'11:00'}},{pub}).permessi_h,0,'pubblicata, giorno senza turno: 0');
 a.equal(due(ev).permessi_h,1,'non pubblicata: durata del permesso (stima)');
 ok('settimana pubblicata: permesso in pausa 0, su spezzato 2 h, giorno senza turno 0; non pubblicata = durata');}
// CR-14 (percorso Store Manager): permesso registrato PRIMA della pubblicazione. Il motore pianifica attorno al permesso
// (turno 09–11 + 12–18 = 7 h + 1 h di permesso): alla pubblicazione il server rifaceva il controllo con il preventivo
// appena registrato e il permesso fuori dal turno valeva 0 → «39 h pianificate, dovute 40» e pubblicazione respinta.
// D-314 vale per i permessi registrati DOPO la pubblicazione; prima = durata (come il motore). Data sconosciuta = D-314.
{const pub={MAR:[{dipendente:'A',_grp:'V',e1:'09:00',u1:'11:00',e2:'12:00',u2:'18:00'}]};
 const evAt=t=>({'2027-03-02':{tipo:'permesso_ore',fascia_dal:'11:00',fascia_al:'12:00',updated_at:t}});
 const mkp=(e)=>{const s=mk(e,{pub,entries:pub});s.versioni_settimana_v271['2027-03-01'].preventivo.at='2027-02-25T10:00:00.000Z';return W.forState(s).auditSchedule();};
 a.equal(mkp(evAt('2027-02-20T09:00:00.000Z')).due.A.permessi_h,1,'registrato prima della pubblicazione: durata 1 h (98.5 bozza: 0)');
 a.equal(mkp(evAt('2027-02-26T09:00:00.000Z')).due.A.permessi_h,0,'registrato dopo: solo la parte dentro il turno pubblicato (D-314)');
 a.equal(mkp(evAt(undefined)).due.A.permessi_h,0,'data sconosciuta: D-314');
 ok('permesso registrato prima della pubblicazione = durata (pubblicazione non più respinta); dopo = parte dentro il turno pubblicato (D-314)');}
{for(const st of ['annullato','annullata','rifiutato','respinto'])a.equal(due({'2027-03-02':{tipo:'ferie',stato:st}}).assenze_h,0,st+': nessun effetto');
 a.equal(due({'2027-03-02':{tipo:'ferie',stato:'approvato'}}).assenze_h,8);a.equal(due({'2027-03-02':{tipo:'ferie',stato:'da_approvare'}}).assenze_h,0);
 ok('ferie annullata/rifiutata (98.4.0: contate come assenza) e in attesa = nessun effetto; approvata = 8 h');}
// sostituti proposti per un'attività: chi ha un permesso a ore durante l'attività non è proposto
{const R=global.GOPVRisorse;const ACT={id:'sc',nome:'Scarico',stato:'attiva',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:1,obbligatoria:true,ricorrenza:{tipo:'giorni',giorni:['MAR']},
  persone:{abilitate:['A','B','C'],obbligatorie:['A']}};
 const s=mk({'2027-03-02':{tipo:'ferie'}},{entries:{MAR:[{dipendente:'A',_grp:'V',causale:'FERIE'},{dipendente:'B',_grp:'V',e1:'09:00',u1:'17:00'},{dipendente:'C',_grp:'V',e1:'09:00',u1:'17:00'}]}});
 s.turni_db.B={fte:40,gruppo_presidio:'V'};s.turni_db.C={fte:40,gruppo_presidio:'V'};s.attivita_v100={catalogo:[ACT],rev:1};
 s.ferie_annuali[2027].B={'2027-03-02':{tipo:'permesso_ore',fascia_dal:'11:00',fascia_al:'12:00'}};
 const au=W.forState(s).auditSchedule(),e=[...au.errors,...au.warnings].find(x=>x.code==='ATTIVITA_OBBLIGATORIO_ASSENTE');a.ok(e,'obbligatoria assente segnalata');
 a.deepEqual(e.sostituti,['C'],'B ha un permesso 11–12: non è un sostituto per 10–12 (98.4.0: B e C)');
 ok('sostituti di un\'attività: escluso chi ha un permesso a ore durante l\'attività');}
console.log(`\n${n} gruppi di controlli superati`);
