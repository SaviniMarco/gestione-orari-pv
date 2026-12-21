'use strict';
// D-391 (Marco 21/12, scheda «Sì, giorni e fasce fisse» + «manca anche la maternità»): indisponibilità fisse del
// dipendente (giorno della settimana, intero o dalle–alle, motivo, periodo facoltativo). Le regole stanno nella scheda;
// il programma le trasforma in eventi «Non disponibile» del calendario (stesso percorso delle indisponibilità a mano,
// quindi Prepara, controlli e Colab le vedono senza modifiche al motore). Una data inserita a mano vince sempre;
// le settimane validate/pubblicate non si toccano; una data tolta a mano resta tolta. Excel unico: foglio facoltativo.
// Maternità: si salva come Congedo con sottotipo, quindi conta come il Congedo in tutte le regole.
const a=require('node:assert/strict'),path=require('path');const app=p=>path.join(__dirname,'..','app',p);
const I=require(app('indisp390.js'));global.GOPVIndispFisse=I;const M=require(app('master98.js'));
const P=(c,n,m)=>({nome:c+' '+n,cognome:c,nome_dip:n,matricola:m,employee_id:'e'+m,fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,wk_disponibile:true});
const mk=()=>{const D={nome_pv:'Prova',week_start:'2027-03-01',week_status_by_week:{'2027-03-08':'pubblicata'},entries:{},ferie_annuali:{},produttivita:{},gruppi_presidio:[{nome:'VENDITA',righe:2,min_persone:1}],
 scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{}},turni_db:{'ROSSI ANNA':P('ROSSI','ANNA','001'),'BIANCHI LUCA':P('BIANCHI','LUCA','002')}};
 ['LUN','MAR','MER','GIO','VEN','SAB','DOM'].forEach(g=>D.entries[g]=[]);return D;};
const O={today:'2027-03-03',until:'2027-04-30'},ev=(D,n,d)=>D.ferie_annuali[d.slice(0,4)]?.[n]?.[d];
// 1. modulo: orari e periodo controllati
a.ok(I.make({giorno:'MAR',da:'14:00',a:'',motivo:''}).errors,'1: solo «dalle» non basta');
a.ok(I.make({giorno:'MAR',da:'20:00',a:'14:00'}).errors,'1: «alle» prima di «dalle»');
a.ok(I.make({giorno:'XXX'}).errors,'1: giorno non valido');
a.ok(I.make({giorno:'GIO',valida_dal:'2027-05-01',valida_al:'2027-04-01'}).errors,'1: periodo rovesciato');
const r1=I.make({giorno:'MAR',da:'14:00',a:'20:00',motivo:'università'});a.ok(r1.rule&&r1.rule.id,'1: regola valida con id');
console.log('PASS 1 modulo: orari, giorno e periodo controllati');
// 2. generazione: fasce unite, giornata intera vince, periodo rispettato, settimana pubblicata intatta
const D=mk();D.turni_db['ROSSI ANNA'].indisp_fisse=[r1.rule,I.make({giorno:'MAR',da:'09:00',a:'10:00'}).rule,I.make({giorno:'MAR',da:'19:00',a:'21:00'}).rule,
 I.make({giorno:'GIO',motivo:'visita',valida_dal:'2027-03-01',valida_al:'2027-03-31'}).rule,I.make({giorno:'GIO',da:'09:00',a:'12:00'}).rule];
D.ferie_annuali['2027']={'ROSSI ANNA':{'2027-03-16':{tipo:'ferie',ore:8,stato:'approvato',source:'ui90'}}};
let r=I.sync(D,O);a.ok(r.changed&&r.added>0);
const m2=ev(D,'ROSSI ANNA','2027-03-02');a.equal(m2.tipo,'indisp_oraria');a.deepEqual(m2.fasce_orarie,[{dal:'09:00',al:'10:00'},{dal:'14:00',al:'21:00'}],'2: fasce unite');
a.equal(m2.source,I.SRC);a.equal(m2.ore,0);a.equal(m2.note,'università','2: motivo nella nota');
a.equal(ev(D,'ROSSI ANNA','2027-03-04').tipo,'indisp_giornata','2: giornata intera vince sulla fascia');
a.equal(ev(D,'ROSSI ANNA','2027-04-01').tipo,'indisp_oraria','2: fuori periodo resta solo la fascia');
a.equal(ev(D,'ROSSI ANNA','2027-03-09'),undefined,'2: settimana pubblicata non toccata');a.equal(ev(D,'ROSSI ANNA','2027-03-11'),undefined);
a.equal(ev(D,'ROSSI ANNA','2027-03-16').tipo,'ferie','2: la data inserita a mano vince');
a.equal(ev(D,'BIANCHI LUCA','2027-03-02'),undefined,'2: solo la persona con la regola');
a.ok(!Object.keys(D.ferie_annuali['2027']['ROSSI ANNA']).some(d=>d>O.until),'2: fino alla data indicata');
console.log('PASS 2 generazione: fasce unite, giornata intera, periodo, settimana pubblicata, data a mano vince');
// 3. stabile: secondo allineamento identico
const snap=JSON.stringify(D);r=I.sync(D,O);a.equal(r.changed,false);a.equal(JSON.stringify(D),snap,'3: nessuna modifica');
console.log('PASS 3 secondo allineamento senza modifiche');
// 4. tolta una data a mano: resta tolta; tolta la ferie a mano: torna la fissa
I.skipDate(D,'ROSSI ANNA','2027-03-23');delete D.ferie_annuali['2027']['ROSSI ANNA']['2027-03-23'];I.sync(D,O);
a.equal(ev(D,'ROSSI ANNA','2027-03-23'),undefined,'4: la data tolta resta tolta');
delete D.ferie_annuali['2027']['ROSSI ANNA']['2027-03-16'];I.sync(D,O);a.equal(ev(D,'ROSSI ANNA','2027-03-16').source,I.SRC,'4: tolta la ferie torna la fissa');
console.log('PASS 4 data tolta resta tolta; assenza a mano tolta → torna la fissa');
// 5. regola tolta: eventi generati tolti, eventi a mano intatti; settimana pubblicata intatta anche se aveva eventi
D.ferie_annuali['2027']['ROSSI ANNA']['2027-03-09']={tipo:'indisp_oraria',source:I.SRC,fasce_orarie:[{dal:'14:00',al:'20:00'}]};
D.ferie_annuali['2027']['ROSSI ANNA']['2027-03-24']={tipo:'malattia',ore:8,source:'ui90'};
D.turni_db['ROSSI ANNA'].indisp_fisse=[];r=I.sync(D,O);
a.deepEqual(I.generated(D,'ROSSI ANNA'),['2027-03-09'],'5: resta solo quello della settimana pubblicata');a.equal(ev(D,'ROSSI ANNA','2027-03-24').tipo,'malattia');
console.log('PASS 5 regola tolta: generati tolti, a mano e settimane pubblicate intatti');
// 6. Excel unico: andata e ritorno senza differenze; modifica dal foglio; foglio assente = invariato; riga errata = nulla cambia
const E=mk();E.turni_db['ROSSI ANNA'].indisp_fisse=[r1.rule,I.make({giorno:'GIO',motivo:'visita',valida_dal:'2027-03-01',valida_al:'2027-03-31'}).rule];
E.ferie_annuali['2027']={'BIANCHI LUCA':{'2027-03-05':{tipo:'congedo',sottotipo:'maternita',ore:8,stato:'approvato',source:'ui90'}}};
let T=M.tables(E,2027);const sh=T['Indisponibilità fisse'];a.ok(sh,'6: foglio presente');a.equal(sh.length,3);a.deepEqual(sh[1].slice(2,6),['MAR','14:00','20:00','università']);
let x=M.inspect(E,T);a.deepEqual(x.errors,[],JSON.stringify(x.errors));a.deepEqual(x.changes,[],JSON.stringify(x.changes));
const ab=T['Ferie e assenze'].find(r=>r.includes('2027-03-05')||String(r).includes('05/03/2027'));a.ok(ab&&ab.some(c=>/maternit/i.test(String(c))),'6: maternità esportata con il suo nome');
T=M.tables(E,2027);T['Indisponibilità fisse']=[T['Indisponibilità fisse'][0],['002','BIANCHI LUCA','VEN','','','famiglia','','']];
x=M.inspect(E,T);a.deepEqual(x.errors,[]);a.equal(x.next.turni_db['ROSSI ANNA'].indisp_fisse,undefined,'6: tolte se non nel foglio');
a.deepEqual(x.next.turni_db['BIANCHI LUCA'].indisp_fisse.map(r=>[r.giorno,r.da,r.motivo]),[['VEN','','famiglia']]);
a.ok(Object.values(x.next.ferie_annuali).some(y=>Object.values(y['BIANCHI LUCA']||{}).some(e=>e.source===I.SRC&&e.tipo==='indisp_giornata')),'6: eventi generati dopo l’import');
T=M.tables(E,2027);delete T['Indisponibilità fisse'];x=M.inspect(E,T);a.deepEqual(x.errors,[]);a.equal(x.next.turni_db['ROSSI ANNA'].indisp_fisse.length,2,'6: file vecchio senza foglio = invariato');
T=M.tables(E,2027);T['Indisponibilità fisse'].push(['001','ROSSI ANNA','MAR','14:00','','','','']);x=M.inspect(E,T);a.ok(x.errors.some(e=>e.tab==='Indisponibilità fisse'),'6: riga errata segnalata');
console.log('PASS 6 Excel unico: andata e ritorno, modifica, file senza foglio, riga errata');
// 7. maternità dall'Excel: salvata come Congedo + sottotipo; eventi generati non esportati nelle assenze
T=M.tables(E,2027);const fa=T['Ferie e assenze'],h=fa[0];const row=[...fa.find(r=>r.some(c=>/maternit/i.test(String(c))))];
const ci=h.indexOf('Data dal')>=0?h.indexOf('Data dal'):h.findIndex(c=>/dal/i.test(c));
const ix=fa.indexOf(fa.find(r=>r.some(c=>/maternit/i.test(String(c)))));
row[ci]=typeof row[ci]==='string'&&row[ci].includes('/')?'08/03/2027':'2027-03-08';const al=h.findIndex(c=>/^Data al|^Al$/i.test(c));if(al>=0)row[al]=row[ci];fa.splice(ix+1,0,row);
x=M.inspect(E,T);a.deepEqual(x.errors,[],JSON.stringify(x.errors));const nm=x.next.ferie_annuali['2027']['BIANCHI LUCA']['2027-03-08'];
a.equal(nm.tipo,'congedo');a.equal(nm.sottotipo,'maternita','7: maternità = congedo con sottotipo');
I.sync(E,O);a.ok(!M.tables(E,2027)['Ferie e assenze'].some(r=>r.includes('ROSSI ANNA')),'7: le indisponibilità fisse non finiscono nelle assenze dell’Excel');
console.log('PASS 7 maternità dall’Excel come congedo con sottotipo; fisse fuori dal foglio assenze');
