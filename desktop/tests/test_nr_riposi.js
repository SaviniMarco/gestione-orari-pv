'use strict';
// Giorni non retribuiti «riposi compresi» (richiesta Marco 13/12, PIANO_UNICO §7). Dati SINTETICI.
// Il tipo «Assenza non retribuita» del calendario si registra su tutti i giorni del periodo (riposi e giorni chiusi
// compresi). Ore dovute: ogni giorno di assenza vale la quota giornaliera (FTE ÷ giorni di contratto), al massimo l'FTE,
// come nel motore Colab. Un giorno CHIUSO dentro il periodo non si toglie due volte: lo governa la chiusura (stessa regola
// del motore, «le assenze inserite su un giorno chiuso non vengono conteggiate due volte»).
// Storico domeniche/sabati (scelta di Marco 13/12): come le ferie, nessun debito.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));const W=require(app('week-audit83.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],iso=i=>'2027-03-0'+(i+1);
function mk(idx,policy){const ev={};idx.forEach(i=>ev[iso(i)]={tipo:'assenza',stato:'approvato'});
 const entries=Object.fromEntries(DAYS.map((g,i)=>[g,idx.includes(i)?[{dipendente:'A',_grp:'V',causale:'ASSENZA NON RETRIBUITA',solver_mode:'locked'}]:[]]));
 return {week_start:'2027-03-01',turni_db:{A:{fte:40,giorni_lav_contratto:5,gruppo_presidio:'V'}},gruppi_presidio:[{nome:'V'}],entries,ferie_annuali:{2027:{A:ev}},
  scheduler_cfg:{apertura:'09:00',chiusura:'17:00',chiuso_gg:{DOM:true},chiusura_policy:policy||'riposo_flag_scala_ore',rules_v61:{vincoli:{ore_contrattuali:'soft'}}}};}
const due=(idx,p)=>W.forState(mk(idx,p)).auditSchedule().due.A;
// riferimento senza assenze: domenica chiusa scala 8 h (politica predefinita, persona senza flag «chiusura come riposo»)
const z=due([]);a.equal(z.chiusure_h,8);a.equal(z.target,32);
// LUN–MER (3 giorni, nessun giorno chiuso): 3 × 8 = 24 h tolte → 8 h dovute
let d=due([0,1,2]);a.equal(d.assenze_h,24);a.equal(d.target,8);
console.log('PASS LUN–MER non retribuiti: 24 h tolte, dovute 8 h (32 − 24)');
// SAB–DOM (DOM chiuso): solo SAB come assenza; DOM resta alla chiusura, una volta sola → 32 − 8 = 24
d=due([5,6]);a.equal(d.assenze_h,8,'domenica chiusa non contata anche come assenza: '+JSON.stringify(d));a.equal(d.chiusure_h,8);a.equal(d.target,24);
console.log('PASS SAB–DOM con domenica chiusa: assenza 8 h + chiusura 8 h, non 16 + 8');
// tutta la settimana: 0 h dovute (mai negativo)
d=due([0,1,2,3,4,5,6]);a.equal(d.target,0);
console.log('PASS settimana intera non retribuita: 0 h dovute');
// storico: giorno di assenza non è un\'occasione di lavoro (nessun debito), come le ferie
const src=require('fs').readFileSync(app('equita96.js'),'utf8'),re=new RegExp(src.match(/const ABS=\/([^/]+)\//)[1]);
a.ok(re.test('ASSENZA NON RETRIBUITA'),'equità: il giorno non retribuito è un giorno di assenza (non un\'occasione, nessun debito)');
console.log('PASS storico domeniche/sabati: giorno non retribuito = assenza come le ferie, nessun debito (scelta di Marco)');
console.log('PASS test_nr_riposi');
