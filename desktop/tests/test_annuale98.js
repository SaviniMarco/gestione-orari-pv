'use strict';
// Excel dell'anno (richiesta Marco 11/12), dati sintetici: un file per anno solare con giorni, settimane, ingressi, periodi,
// festività; l'anno è letto dal file (2027 caricato in anticipo senza toccare il 2026); anteprima con le modifiche;
// tutto o niente; «-» cancella; settimane validate protette; ricaricato sullo stesso DB = nessuna modifica; DB vuoto.
const a=require('node:assert/strict');
const X=require('../app/annuale98.js'),G=require('../app/calendario330.js'),B=require('../app/productivity86.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const blank=()=>({nome_pv:'Negozio prova',codice_negozio:'T001',week_start:'2026-12-07',week_status_by_week:{},
 scheduler_cfg:{apertura:'09:00',chiusura:'20:00',apertura_gg:{},chiusura_gg:{},chiuso_gg:{DOM:true}},produttivita:{}});
const st=blank();
// dati 2026 già presenti: non devono cambiare
B.apply(B.book(st.produttivita),2026,[{path:['weeks','2026-03-02','budget','sales'],old:undefined,value:99000}],'prova');
const y26=JSON.stringify(st.produttivita.annual86.years[2026]);
const T=X.tables(st,2027);
a.deepEqual(Object.keys(T),['Istruzioni','Anno','Giorni','Settimane','Ingressi','Periodi','Festività']);
a.equal(T.Giorni.length,366);a.equal(T.Giorni[1][0],'01/01/2027');a.equal(T.Giorni[1][1],'venerdì');a.equal(T.Giorni[1][2],'Capodanno');
a.equal(T.Anno[1][1],2027);a.equal(T.Settimane.length-1,B.weeks(2027,'iso').length);a.equal(T.Ingressi.length-1,12*11,'12 mesi × ore 09–19');
const row=(sheet,first)=>T[sheet].findIndex(r=>r[0]===first);
const set=(sheet,first,col,v)=>{const i=row(sheet,first);a.ok(i>0,sheet+' '+first);T[sheet][i][T[sheet][0].indexOf(col)]=v;};
set('Giorni','01/01/2027','Chiuso','Sì');
set('Giorni','06/03/2027','Apertura','10:00');set('Giorni','06/03/2027','Chiusura','22:00');set('Giorni','06/03/2027','Budget ricavi (€)','15.000');
set('Giorni','06/03/2027','Variazione ingressi (%)',20);set('Giorni','06/03/2027','Evento','Saldi');set('Giorni','06/03/2027','Presidio minimo',3);
set('Giorni','08/03/2027','Apertura','09:00');set('Giorni','08/03/2027','Chiusura','20:00');// uguale alla regola: nessuna eccezione
set('Giorni','09/03/2027','Nota','inventario');
const wk1=T.Settimane[1];wk1[4]='8,5';wk1[6]='120.000';
set('Ingressi',3,'SAB',85);// prima riga di marzo = 09:00
T.Periodi.push(['Natale','01/12/2027','31/12/2027','','','','','','','','','','','','','10:00','19:00',4,'',  'Misto',70,'','']);
set('Festività','Natale','Regola','Chiuso');
let r=X.inspect(st,T);
a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.equal(r.year,2027);
const n=r.next,yr=n.produttivita.annual86.years[2027];
a.equal(yr.events['2027-01-01'].type,'Chiusura');
a.deepEqual({t:yr.events['2027-03-06'].type,f:yr.events['2027-03-06'].from,to:yr.events['2027-03-06'].to,p:yr.events['2027-03-06'].pct},{t:'Saldi',f:'10:00',to:'22:00',p:20});
a.equal(yr.events['2027-03-08'],undefined,'orario uguale alla regola: nessuna eccezione');a.equal(yr.events['2027-03-09'].note,'inventario');
a.equal(G.budgetOf(n,'2027-03-06'),15000);a.equal(n.calendario_v330.giorni['2027-03-06'].valori.presidio_min,3);
const w1=B.weeks(2027,'iso')[0].start;a.equal(yr.weeks[w1].budget.fte,8.5);a.equal(yr.weeks[w1].budget.sales,120000);
a.deepEqual(yr.traffic['3|09:00|SAB'],{value:85,from:540,to:600});
const per=n.calendario_v330.periodi.find(p=>p.nome==='Natale');a.deepEqual(per.valori,{orari:{DOM:{a:'10:00',b:'19:00'}},presidio_min:4,mt:{mode:'misto',soglia:70}});
a.deepEqual(n.calendario_v330.festivita.Natale,{chiuso:true});
a.equal(G.resolveDay(n,'2027-12-05').orari.v.a,'10:00','domenica di dicembre aperta dal periodo');
a.equal(JSON.stringify(n.produttivita.annual86.years[2026]),y26,'2026 invariato');a.equal(st.calendario_v330,undefined,'stato di partenza non modificato');
a.ok(r.changes.some(c=>/Nuovo periodo «Natale»/.test(c.text)));a.ok(r.changes.some(c=>/WK 1 .* budget FTE: — → 8,5/.test(c.text)));
console.log('PASS anno 2027 letto dal file: chiusura, orario e budget del giorno, variazione ingressi, evento, nota, presidio, budget settimana, ingressi per fascia, periodo Natale con Money Time, festività; 2026 invariato');

// ricaricato sullo stesso DB: nessuna modifica; su DB vuoto: stessi dati
const T2=X.tables(n,2027);a.equal(X.inspect(n,T2).changes.length,0);
r=X.inspect(blank(),T2);a.deepEqual(r.errors,[]);const m=r.next;
a.deepEqual(m.produttivita.annual86.years[2027].traffic,yr.traffic);a.deepEqual(m.produttivita.annual86.years[2027].weeks[w1].budget,yr.weeks[w1].budget);
for(const d of ['2027-01-01','2027-03-06','2027-03-09'])a.deepEqual({...m.produttivita.annual86.years[2027].events[d]},{...yr.events[d]},d);
a.deepEqual(m.calendario_v330.budget['2027-03-06'].v,15000);a.deepEqual(m.calendario_v330.periodi.map(p=>[p.nome,p.dal,p.al,p.valori]),n.calendario_v330.periodi.map(p=>[p.nome,p.dal,p.al,p.valori]));
console.log('PASS esportato e ricaricato: 0 modifiche sullo stesso DB; su un DB vuoto ricostruisce giorni, settimane, ingressi, periodi e festività');

// «-» cancella; valori da Excel (numeri, orari come frazione, date come numero di serie)
const T3=X.tables(n,2027);const i6=T3.Giorni.findIndex(x=>x[0]==='06/03/2027');T3.Giorni[i6][6]='-';T3.Giorni[i6][3]=10/24;T3.Giorni[i6][4]=0.875;T3.Giorni[i6][0]=46452;
r=X.inspect(n,T3);a.deepEqual(r.errors,[]);a.equal(G.budgetOf(r.next,'2027-03-06'),null);a.equal(r.next.produttivita.annual86.years[2027].events['2027-03-06'].to,'21:00');
console.log('PASS «-» cancella il budget; orari come frazione di giorno e data come numero di serie Excel (file compilati da altri programmi o AI)');

// errori: nessun salvataggio
const bad=(edit,re)=>{const t=X.tables(n,2027);edit(t);const x=X.inspect(n,t);a.match(x.errors.map(e=>e.message).join(' | '),re);a.equal(x.next,null);};
bad(t=>{t.Anno[1][1]='';},/Anno non trovato/);
bad(t=>{t.Giorni[5][0]='05/01/2026';},/non è del 2027/);
bad(t=>{t.Giorni[6][0]=t.Giorni[5][0];},/Data ripetuta/);
bad(t=>{t.Giorni[10][3]='09:00';},/apertura e chiusura/);
bad(t=>{t.Giorni[10][3]='12:00';t.Giorni[10][4]='10:00';},/dopo l’apertura/);
bad(t=>{t.Giorni[10][7]='tanto';},/Variazione ingressi/);
bad(t=>{t.Giorni[10][8]='Chiusura';},/Evento: scegli/);
bad(t=>{t.Settimane[2][1]='02/01/2027';},/non è una settimana commerciale/);
bad(t=>{t.Periodi.push(['Estate','01/07/2028','31/08/2028']);},/cadere nel 2027/);
bad(t=>{t.Festività.push(['San Nessuno','','Chiuso']);},/non riconosciuta/);
bad(t=>{t.Ingressi[1][2]='-5';},/numero non valido/);
bad(t=>{delete t.Giorni;delete t.Settimane;delete t.Ingressi;delete t.Periodi;delete t['Festività'];},/nessuno dei fogli/);
bad(t=>{t.Giorni[0]=t.Giorni[0].filter(h=>h!=='Budget ricavi (€)');},/Intestazioni mancanti: Budget ricavi/);
console.log('PASS errori (anno mancante, data di un altro anno, data ripetuta, orario incompleto o invertito, numero non valido, evento non ammesso, settimana non commerciale, periodo fuori anno, festività sconosciuta, foglio senza intestazioni): nessun salvataggio');

// settimana validata: orari e presidio protetti, budget sì
const v=structuredClone(n);v.week_status_by_week['2027-03-01']='validata';
const t4=X.tables(v,2027);t4.Giorni[t4.Giorni.findIndex(x=>x[0]==='04/03/2027')][6]=8000;
r=X.inspect(v,t4);a.deepEqual(r.errors,[]);a.equal(G.budgetOf(r.next,'2027-03-04'),8000);
const t5=X.tables(v,2027);t5.Giorni[t5.Giorni.findIndex(x=>x[0]==='04/03/2027')][5]='Sì';a.match(X.inspect(v,t5).errors[0].message,/riportala in bozza/);
console.log('PASS settimana validata: orari e presidio non cambiano dall’Excel (messaggio chiaro), il budget sì');

// negozio diverso: avviso, non errore
const t6=X.tables(n,2027);t6.Anno[2][1]='ALTRO';t6.Giorni[20][9]='x';r=X.inspect(n,t6);a.deepEqual(r.errors,[]);a.match(r.warnings[0].message,/negozio «ALTRO»/);
console.log('PASS file di un altro negozio: avviso nell’anteprima');
