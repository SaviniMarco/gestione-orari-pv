'use strict';
// AU-06 (audit indipendente 13/12, punto 6 «regole condivise»): validità del contratto giorno per giorno usata da TUTTE
// le funzioni (controllo finale, ore dovute, sostituzioni, blocco attività per Colab), con un'unica regola
// GOPVRisorse.contractActive / weekContractHours. Dati SINTETICI. Settimana 01/03/2027 (lunedì), negozio aperto LUN–SAB.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const R=global.GOPVRisorse,W=global.GOPVWeekAudit,S=require(app('sostituzioni100.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const emp=(x={})=>({fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'V',chiavi_apertura:true,chiavi_chiusura:true,...x});
function state(db,entries={}){const E={};DAYS.forEach(g=>E[g]=(entries[g]||[]).map(r=>({_grp:'V',dept:'V',...r})));
 return {week_start:'2027-03-01',turni_db:db,entries:E,gruppi_presidio:[{nome:'V'}],
  scheduler_cfg:{gran_slot:15,apertura:'09:00',chiusura:'17:00',chiuso_gg:{DOM:true},presidio_min_default:1,
   rules_v61:{vincoli:{ore_contrattuali:'soft'},limiti:{max_ore_giorno:10,min_ore_turno:3,apertura_min_chiavi:1,chiusura_min_chiavi:1}}}};}
const open=g=>g==='DOM'?null:{a:540,b:1020};

// 1. Regola unica: inizio = data_inizio_contratto o data_assunzione; fine = data_fine_contratto o data_cessazione.
a.equal(R.contractActive(emp({data_assunzione:'2027-03-04'}),'2027-03-03'),false);
a.equal(R.contractActive(emp({data_assunzione:'2027-03-04'}),'2027-03-04'),true);
a.equal(R.contractActive(emp({data_fine_contratto:'2027-03-02'}),'2027-03-02'),true);
a.equal(R.contractActive(emp({data_fine_contratto:'2027-03-02'}),'2027-03-03'),false);
a.equal(R.contractActive(emp({cessato:true}),'2027-03-01'),false,'cessato senza data = fuori organico');
a.equal(R.contractActive(emp({cessato:true,data_cessazione:'2027-03-05'}),'2027-03-05'),true,'cessato con data: valido fino a quel giorno');
console.log('PASS 1 regola unica del contratto valido (assunzione, fine contratto, cessazione)');

// 2. Ore di contratto della settimana (decisione consigliata, scheda a Marco): quota giornaliera × giorni in contratto.
a.deepEqual(R.weekContractHours(emp(),'2027-03-01',open),{fte:40,ridotte:false,giorni_in_contratto:6});
let w=R.weekContractHours(emp({data_assunzione:'2027-03-04'}),'2027-03-01',open);
a.equal(w.fte,24,'assunto giovedì: GIO VEN SAB = 3 × 8 h');a.equal(w.ridotte,true);a.equal(w.giorni_fuori_contratto,3);
w=R.weekContractHours(emp({data_fine_contratto:'2027-03-02'}),'2027-03-01',open);a.equal(w.fte,16,'termina martedì: LUN MAR = 2 × 8 h');
w=R.weekContractHours(emp({data_assunzione:'2027-03-02'}),'2027-03-01',open);a.equal(w.fte,40,'5 giorni lavorabili in contratto: mai oltre l\'FTE');
w=R.weekContractHours(emp({data_assunzione:'2027-03-04',off_days_fissi:['VEN']}),'2027-03-01',open);a.equal(w.fte,16,'giorno off fisso non conta');
w=R.weekContractHours(emp({cessato:true}),'2027-03-01',open);a.equal(w.fte,0,'fuori organico tutta la settimana = 0');
console.log('PASS 2 ore di contratto della settimana: 40 / 24 / 16 / 40 / 16 / 0');

// 3. Controllo finale: turno in un giorno fuori contratto = errore FUORI_CONTRATTO; ore dovute in proporzione.
const sh=(n,e1,u1)=>({dipendente:n,e1,u1});
let D=state({NUOVO:emp({data_assunzione:'2027-03-04'}),ANNA:emp()},{MER:[sh('NUOVO','09:00','17:00'),sh('ANNA','09:00','17:00')],GIO:[sh('NUOVO','09:00','17:00')]});
let au=W.forState(D).auditSchedule();
const fc=au.errors.filter(e=>e.code==='FUORI_CONTRATTO');
a.deepEqual(fc.map(e=>e.key),['FUORI_CONTRATTO|NUOVO|MER'],JSON.stringify(fc));a.match(fc[0].message,/assunto dal 04\/03\/2027/);
a.equal(au.due.NUOVO.contratto_h,24);a.equal(au.due.NUOVO.contratto_ridotto,true);
a.equal(au.due.ANNA.contratto_h,40);a.equal(au.due.ANNA.contratto_ridotto,undefined);
a.ok(au.due.NUOVO.target<=24,'dovute non oltre la quota dei giorni in contratto: '+au.due.NUOVO.target);
D=state({VEC:emp({data_fine_contratto:'2027-03-02'})},{MER:[sh('VEC','09:00','17:00')]});au=W.forState(D).auditSchedule();
a.ok(au.errors.some(e=>e.code==='FUORI_CONTRATTO'&&/contratto terminato il 02\/03\/2027/.test(e.message)));a.equal(au.due.VEC.contratto_h,16);
console.log('PASS 3 controllo finale: FUORI_CONTRATTO sul giorno sbagliato, dovute 24 h (assunto giovedì) e 16 h (fine martedì)');

// 4. Sostituzioni: chi non è ancora assunto (o ha finito il contratto) nel giorno dell'assenza non è proposto.
D=state({ANNA:emp(),NUOVO:emp({data_assunzione:'2027-03-04'}),LIBERO:emp()},{MER:[sh('ANNA','09:00','15:00')]});
const lost=S.lostShift(D.entries.MER[0]);Object.assign(D.entries.MER[0],{e1:'',u1:'',causale:'MALATTIA'});
const r=S.propose(D,'ANNA','MER',lost);
a.ok(r.scartate.some(x=>x.nome==='NUOVO'&&/fuori dal periodo di contratto/.test(x.motivo)),JSON.stringify(r.scartate));
a.ok(!r.proposte.some(p=>p.nome==='NUOVO'));a.ok(r.proposte.some(p=>p.nome==='LIBERO'),'chi è in contratto resta proposto');
console.log('PASS 4 sostituzioni: fuori contratto scartato, gli altri proposti');

// 5. File per Colab (blocco attività): giorni fuori contratto = assente; persona fuori organico tutta la settimana non è tra le abilitabili.
D=state({NUOVO:emp({data_assunzione:'2027-03-04'}),EX:emp({cessato:true})});
a.equal(R.absentDay(D,'NUOVO','MER'),true);a.equal(R.absentDay(D,'NUOVO','GIO'),false);a.equal(R.absentDay(D,'EX','LUN'),true);
D.attivita_v100={rev:1,catalogo:[{id:'att-001',nome:'Scarico',stato:'attiva',modalita:'fissa',ora_da:'09:00',ora_a:'10:00',persone_min:1,obbligatoria:true,
 presidio_vendita:false,presenza_fisica:true,ricorrenza:{tipo:'giorni',giorni:['LUN','GIO']},persone:{abilitate:['NUOVO','EX']}}]};
const blk=R.solverBlock(D);a.ok(blk,'blocco attività presente');const txt=JSON.stringify(blk);
a.ok(!/"EX"/.test(txt),'cessato senza data fuori dal blocco: '+txt.slice(0,300));
console.log('PASS 5 Colab: fuori contratto = assente nel giorno; cessato fuori dal blocco attività');
console.log('PASS test_au_contratto');
