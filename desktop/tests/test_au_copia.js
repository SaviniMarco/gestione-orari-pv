'use strict';
// AU-04 e AU-05 (audit indipendente 13/12 sulla 98.3.0): copia settimana con contratto terminato e ore in minuti interi.
// Dati SINTETICI. Prima: un turno di chi ha data_fine_contratto 07/03 veniva copiato nella settimana dell'08/03; un turno
// 09:00–13:15 valeva 4,3 h nell'anteprima.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVWeek=require(app('ui90-week-model.js'));global.GOPVRisorse=require(app('risorse100.js'));
const C=require(app('copia100.js'));
const row=(n,e1,u1,x={})=>({dipendente:n,_grp:'V',dept:'V',e1,u1,...x});
function store(){const prev={LUN:[row('Ex','09:00','13:15'),row('Anna','09:00','13:15'),row('Nuovo','09:00','13:00'),row('Fisso','09:00','13:00')],MAR:[row('Anna','10:00','12:00'),row('Perm','09:00','13:00')],
  MER:[row('Anna','09:00','15:00')],GIO:[row('Anna','09:00','10:15')],VEN:[row('Anna','09:00','09:45')],SAB:[row('Wk','09:00','13:00')],DOM:[]};
 return {week_start:'2027-03-08',scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true},apertura_gg:{MER:'10:00'}},
  turni_db:{Ex:{gruppo_presidio:'V',data_fine_contratto:'2027-03-07'},Anna:{gruppo_presidio:'V'},Nuovo:{gruppo_presidio:'V',data_assunzione:'2027-03-09'},
   Fisso:{gruppo_presidio:'V',off_days_fissi:['LUN']},Perm:{gruppo_presidio:'V'},Wk:{gruppo_presidio:'V',wk_disponibile:false}},
  ferie_annuali:{'2027':{Perm:{'2027-03-09':{tipo:'permesso',stato:'approvato',fascia_dal:'11:00',fascia_al:'12:00'}}}},
  entries:{LUN:[],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]},week_archive:{'2027-03-01':{entries:prev}}};}
let D=store();const snap=JSON.stringify(D);const p=C.plan(D,'2027-03-01');a.equal(JSON.stringify(D),snap,'anteprima: nessuna scrittura');
const by=(n,g)=>p.righe.find(x=>x.persona===n&&x.giorno===g);
// AU-04: contratto terminato il 07/03 → incompatibile nella settimana dell'08/03 (prima: copiato).
a.equal(by('Ex','LUN').azione,'salta');a.equal(by('Ex','LUN').categoria,'incompatibile');a.match(by('Ex','LUN').motivo,/contratto terminato il 07\/03\/2027/);
a.equal(by('Nuovo','LUN').categoria,'incompatibile');a.match(by('Nuovo','LUN').motivo,/assunto dal 09\/03\/2027/);
a.equal(by('Fisso','LUN').categoria,'incompatibile');a.match(by('Fisso','LUN').motivo,/giorno libero fisso/);
a.equal(by('Wk','SAB').categoria,'incompatibile');a.match(by('Wk','SAB').motivo,/weekend/);
console.log('PASS contratto terminato / non ancora assunto / giorno libero fisso / weekend non disponibile: incompatibili, con motivo');
// Da rivalutare: permesso a ore sovrapposto, turno fuori dall'orario speciale del giorno (MER apre alle 10).
a.equal(by('Perm','MAR').azione,'rivaluta');a.equal(by('Perm','MAR').categoria,'da_rivalutare');a.match(by('Perm','MAR').motivo,/indisponibile 11:00–12:00/);
a.equal(by('Anna','MER').categoria,'da_rivalutare');a.match(by('Anna','MER').motivo,/fuori dall'orario del negozio di quel giorno \(10:00–21:00\)/);
a.equal(p.da_rivalutare,2);a.equal(p.incompatibili,4);
console.log('PASS da rivalutare (permesso a ore sovrapposto, orario speciale del giorno): mostrati e non copiati da soli');
// AU-05: ore in minuti interi. Anna LUN 255' + MAR 120' + GIO 75' + VEN 45' = 495' = 8,25 h (prima: 4,3 + … arrotondati).
a.equal(by('Anna','LUN').minuti,255);a.equal(by('Anna','LUN').ore,4.25);a.equal(by('Anna','GIO').ore,1.25);a.equal(by('Anna','VEN').ore,0.75);
a.equal(p.copie,4);a.equal(p.minuti,495);a.equal(p.ore,8.25);
console.log('PASS ore: 255\' = 4,25 h, 75\' = 1,25 h, 45\' = 0,75 h; totale 495\' = 8,25 h (nessun arrotondamento a 0,1)');
// Ricontrollo all'applicazione: se dopo l'anteprima Anna va in ferie martedì, quel turno non si scrive.
D.ferie_annuali['2027'].Anna={'2027-03-09':{tipo:'ferie',stato:'approvato'}};
const n=C.apply(D,p);a.equal(n,3,'3 su 4: il martedì è ricontrollato e saltato');a.equal(p.ricontrollo.length,1);a.match(p.ricontrollo[0].motivo,/assente/);
a.ok(!D.entries.MAR.some(r=>r.dipendente==='Anna'&&r.e1),'nessun turno sopra le ferie');a.ok(!D.entries.LUN.some(r=>r.dipendente==='Ex'),'contratto terminato: nessun turno');
console.log('PASS applica: condizioni ricontrollate (ferie inserite dopo l\'anteprima = turno non scritto, motivo indicato)');
// Mai sopra riposi confermati, assenze o turni protetti, anche con «sostituisci».
D=store();D.entries.LUN=[{dipendente:'Anna',riposo_esplicito:true,_grp:'V'}];D.entries.GIO=[row('Anna','15:00','19:00',{solver_mode:'locked'})];
const p2=C.plan(D,'2027-03-01',{sostituisci:true});
a.equal(p2.righe.find(x=>x.persona==='Anna'&&x.giorno==='LUN').categoria,'saltato');
a.equal(p2.righe.find(x=>x.persona==='Anna'&&x.giorno==='GIO').categoria,'saltato','turno bloccato = protetto anche con «sostituisci»');
console.log('PASS riposo «R» e turno bloccato mai sovrascritti, anche con «sostituisci»');
