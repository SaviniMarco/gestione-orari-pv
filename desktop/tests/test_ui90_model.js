'use strict';
// UI 90 · modello della griglia (GOPVWeek): lettura del testo rapido, scrittura di una cella senza perdere righe,
// testo mostrato e ripristinabile, rifiuto dei valori non validi. Solo dati sintetici.
const a=require('node:assert/strict');
const W=require('../app/ui90-week-model.js');
const H=require('../app/hours.js');

// 1. Lettura del testo rapido.
a.deepEqual(W.parse('9-13 15-20'),{kind:'shift',segs:[['09:00','13:00'],['15:00','20:00']]});
a.deepEqual(W.parse('9:30-14'),{kind:'shift',segs:[['09:30','14:00']]});
a.deepEqual(W.parse('09.00 - 13.00'),{kind:'shift',segs:[['09:00','13:00']]});
a.deepEqual(W.parse('15-20 9-13'),{kind:'shift',segs:[['09:00','13:00'],['15:00','20:00']]},'fasce ordinate');
a.deepEqual(W.parse('14-24'),{kind:'shift',segs:[['14:00','24:00']]},'fine giornata 24:00 ammessa');
for(const [t,c] of [['ferie','FERIE'],['mal','MALATTIA'],['perm','PERMESSO'],['form','FORMAZIONE'],['cong','CONGEDO'],['fest','FESTIVITA'],['aspet','ASPETTATIVA']])
 a.deepEqual(W.parse(t),{kind:'abs',causale:c},t);
for(const t of ['','-','—'])a.deepEqual(W.parse(t),{kind:'clear'},'«'+t+'» = giorno libero pianificabile');
for(const t of ['R','riposo'])a.deepEqual(W.parse(t),{kind:'rest'},'«'+t+'» = riposo deciso (D-51)');
a.deepEqual(W.parse('A',{standard:{A:{e1:'09:00',u1:'13:00',e2:'15:00',u2:'19:00'}}}),{kind:'shift',segs:[['09:00','13:00'],['15:00','19:00']],code:'A'});
console.log('PASS parse: fasce, separatori, 24:00, assenze, riposo e turno standard');

for(const [t,re] of [['13-9',/fine deve essere dopo/],['9-13 12-15',/sovrappongono/],['8-9 10-11 12-13 14-15 16-17',/4 fasce/],['25-26',/non valido/],['9:75-12',/non valido/],['nove',/non è una fascia/],['Z',/non è configurato/],['22-02',/fine deve essere dopo/]])
 a.match(W.parse(t).error||'',re,t);
console.log('PASS parse: valori non validi respinti con messaggio comprensibile (nessun turno oltre mezzanotte)');

// 2. Scrittura: riusa la riga vuota del reparto, non cancella righe, non tocca le altre persone.
const D={turni_db:{'ROSSI A':{gruppo_presidio:'CASSE'},'BIANCHI L':{gruppo_presidio:'CASSE'}},entries:{LUN:[
 {_grp:'CASSE',_slot:0,dipendente:'BIANCHI L',turno:'',causale:'',solver_mode:'locked',e1:'10:00',u1:'14:00',e2:'',u2:'',e3:'',u3:'',e4:'',u4:''},
 {_grp:'CASSE',_slot:1,dipendente:'',turno:'',causale:'',solver_mode:'auto',e1:'',u1:'',e2:'',u2:'',e3:'',u3:'',e4:'',u4:''}]}};
const before=JSON.stringify(D.entries.LUN[0]);
W.writeCell(D,'ROSSI A','LUN',W.parse('9-13 15-19'));
a.equal(D.entries.LUN.length,2,'riga vuota riutilizzata');
a.equal(D.entries.LUN[1].dipendente,'ROSSI A');a.equal(H.rowMinutes(D.entries.LUN[1]),480);
a.equal(JSON.stringify(D.entries.LUN[0]),before,'altra persona invariata');
a.equal(W.text(D.entries.LUN[1]),'9–13 15–19');a.equal(W.editText(D.entries.LUN[1]),'9-13 15-19');
a.deepEqual(W.parse(W.editText(D.entries.LUN[1])).segs,[['09:00','13:00'],['15:00','19:00']],'testo di modifica ripristinabile');
W.writeCell(D,'ROSSI A','MAR',W.parse('9-13'));
a.equal(D.entries.MAR.length,1);a.equal(D.entries.MAR[0]._grp,'CASSE');a.equal(D.entries.MAR[0].solver_mode,'auto');
console.log('PASS writeCell: riga vuota del reparto riutilizzata o creata, nessuna riga cancellata, altre persone intatte');

// 3. Assenza, riposo e modalità solver.
W.writeCell(D,'BIANCHI L','LUN',W.parse('9-12'));a.equal(D.entries.LUN[0].solver_mode,'locked','la modalità solver non cambia modificando l’orario');
W.writeCell(D,'ROSSI A','LUN',W.parse('ferie'));
a.equal(D.entries.LUN[1].causale,'FERIE');a.equal(H.rowMinutes(D.entries.LUN[1]),0,'assenza: nessuna ora lavorata');a.equal(W.kindOf(D.entries.LUN[1]),'abs');a.equal(W.text(D.entries.LUN[1]),'FERIE');
W.writeCell(D,'ROSSI A','LUN',W.parse('9-13'));a.equal(D.entries.LUN[1].causale,'','un orario sostituisce l’assenza');
W.writeCell(D,'BIANCHI L','LUN',W.parse('R'));
a.equal(D.entries.LUN.length,2,'il riposo svuota la cella senza eliminare la riga');a.equal(H.rowMinutes(D.entries.LUN[0]),0);a.equal(D.entries.LUN[0].solver_mode,'locked');a.equal(D.entries.LUN[0].riposo_esplicito,true);
W.writeCell(D,'BIANCHI L','LUN',W.parse(''));a.equal(D.entries.LUN[0].solver_mode,'auto');a.equal(D.entries.LUN[0].riposo_esplicito,undefined);
a.equal(W.writeCell(D,'BIANCHI L','DOM',W.parse('')),null,'riposo su cella inesistente: nessuna riga creata');a.equal((D.entries.DOM||[]).length,0);
a.throws(()=>W.writeCell(D,'ROSSI A','LUN',W.parse('13-9')),/fine deve essere dopo/);
a.equal(H.rowMinutes(D.entries.LUN[1]),240,'valore non valido: cella invariata');
console.log('PASS writeCell: assenze, riposo, modalità solver conservata, valore non valido rifiutato senza modifiche');

// 4. Ordine persone: _dipOrdine prima, poi le altre; nessun duplicato.
a.deepEqual(W.order({_dipOrdine:['BIANCHI L','X NON ESISTE','BIANCHI L'],turni_db:{'ROSSI A':{},'BIANCHI L':{}}}),['BIANCHI L','ROSSI A']);
a.equal(W.clock('930'),null);a.equal(W.clock('0930'),'09:30');a.equal(W.clock('24',true),'24:00');a.equal(W.clock('24'),null);
console.log('PASS ordine persone e orari brevi');
