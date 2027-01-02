'use strict';
// MO-2 (17/12, deciso da Marco: «decidi tu»): dopo una malattia su settimana pubblicata il ricalcolo completo cambia quasi
// tutti i turni perché per coprire serve spostare un giorno di riposo. La Sostituzione ora propone anche «lavora il giorno
// scoperto e riposa in un suo giorno di lavoro futuro» quando togliere quel turno non apre scoperture: 2 celle cambiate.
// Dati SINTETICI: 3 persone 30 h / 5 giorni, turni 09–15, minimo 2 persone ogni giorno; il giovedì sono in 3.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const S=require(app('sostituzioni100.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const PLAN={LUN:['A','B'],MAR:['A','B'],MER:['A','C'],GIO:['A','B','C'],VEN:['B','C'],SAB:['A','C'],DOM:['B','C']};
function state(){const entries={};
 for(const g of DAYS)entries[g]=['A','B','C'].map(n=>PLAN[g].includes(n)?{dipendente:n,e1:'09:00',u1:'15:00',_grp:'VENDITA',dept:'VENDITA'}:{dipendente:n,e1:'',u1:'',_grp:'VENDITA',dept:'VENDITA'});
 const db=n=>({fte:30,giorni_lav_contratto:5,riposi_min:2,matricola:n,gruppo_presidio:'VENDITA'});
 return {week_start:'2027-03-01',week_status:'pubblicata',turni_db:{A:db('A'),B:db('B'),C:db('C')},entries,gruppi_presidio:[{nome:'VENDITA'}],
  scheduler_cfg:{gran_slot:15,apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'15:00'])),chiuso_gg:{},
   presidio_min_default:2,apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{vincoli:{chiavi_apertura:'off',chiavi_chiusura:'off'},limiti:{max_ore_giorno:8,min_ore_turno:3,min_riposi_ft:2,min_riposi_pt:2,max_giorni_consecutivi:6}}}};}
const row=(D,g,n)=>D.entries[g].find(r=>r.dipendente===n);
const sick=D=>{const r=row(D,'MAR','A');const lost=S.lostShift(JSON.parse(JSON.stringify(r)));Object.assign(r,{e1:'',u1:'',causale:'MALATTIA'});return lost;};
let n=0;const ok=m=>{n++;console.log('PASS',m);};
// 1. proposta di scambio: C lavora martedì e riposa giovedì (giovedì restano A e B = minimo)
{const D=state();const lost=sick(D);const snap=JSON.stringify(D);const r=S.propose(D,'A','MAR',lost,{oggi:'2027-02-28'});
 a.equal(JSON.stringify(D),snap,'nessuna scrittura durante la simulazione');a.equal(r.scoperto.tot,360,'prima: manca 1 persona 09–15');
 const c=r.proposte.find(p=>p.nome==='C');a.ok(c,'C proposta: '+JSON.stringify(r.scartate));a.equal(c.tipo,'scambia');a.equal(c.riposo.giorno,'GIO');
 a.equal(c.scoperto_dopo,0);a.equal(c.ore_aggiuntive,0,'stesse ore della settimana');a.deepEqual(c.nuove_scoperture,[]);
 a.ok(c.conseguenze[0].includes('riposa GIO'),c.conseguenze[0]);ok('C chiamata il martedì con riposo spostato al giovedì: presidio coperto, 0 ore in più, nessuna scopertura nuova');
 // applicata: cambiano solo 2 celle (C martedì e C giovedì)
 const before=JSON.parse(JSON.stringify(D));S.apply(D,c);const diff=[];for(const g of DAYS)for(const nm of ['A','B','C']){const x=row(before,g,nm),y=row(D,g,nm);if(x.e1!==y.e1||x.u1!==y.u1)diff.push(g+' '+nm);}
 a.deepEqual(diff.sort(),['GIO C','MAR C']);a.equal(row(D,'MAR','C').e1,'09:00');a.equal(row(D,'GIO','C').e1,'');a.match(row(D,'GIO','C').note,/riposo spostato da MAR/);
 const au=global.GOPVWeekAudit.forState(D).auditSchedule();a.equal(au.errors.filter(e=>/PRESIDIO_MINIMO|RIPOSI_MINIMI/.test(e.code)).length,0,JSON.stringify(au.errors.map(e=>e.code)));
 ok('applicata: cambiano solo C martedì e C giovedì; controllo finale senza presidio scoperto né riposi mancanti');}
// 2. giorni passati mai toccati: se giovedì è già passato lo scambio non si propone
{const D=state();const lost=sick(D);const r=S.propose(D,'A','MAR',lost,{oggi:'2027-03-04'});a.ok(!r.proposte.some(p=>p.tipo==='scambia'),JSON.stringify(r.proposte.map(p=>[p.nome,p.tipo])));
 ok('giovedì già passato: nessuno scambio proposto');}
// 3. turno bloccato (🔒) mai tolto
{const D=state();row(D,'GIO','C').solver_mode='locked';const lost=sick(D);const r=S.propose(D,'A','MAR',lost,{oggi:'2027-02-28'});a.ok(!r.proposte.some(p=>p.tipo==='scambia'));
 ok('turno di giovedì bloccato: nessuno scambio');}
// 4. togliere un turno che apre una scopertura: mai (se il giovedì sono solo in 2)
{const D=state();row(D,'GIO','B').e1='';row(D,'GIO','B').u1='';const lost=sick(D);const r=S.propose(D,'A','MAR',lost,{oggi:'2027-02-28'});
 a.ok(!r.proposte.some(p=>p.tipo==='scambia'&&p.riposo.giorno==='GIO'));ok('giovedì al minimo: il riposo non si sposta lì (nessuna nuova scopertura)');}
// 5. «Migliora la copertura» non usa gli scambi (solo cambiamenti dentro la fascia scelta)
{const D=state();sick(D);const o=S.optimize(D,'MAR',{a:540,b:900});a.ok(!(o.passi||[]).some(p=>p.tipo==='scambia'));ok('ottimizzazione di una fascia: nessuno scambio di riposo');}
console.log(`\n${n} gruppi di controlli superati`);
