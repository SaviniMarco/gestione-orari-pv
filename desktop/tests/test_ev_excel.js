'use strict';
// EV-12 (blocco B): attività operative nell'Excel unico del negozio, solo dati sintetici.
// Fogli «Attività» e «Attività persone»: andata e ritorno senza differenze; nuova attività con codice vuoto; modifica;
// ruoli delle persone per matricola; vuoto = invariato, «-» toglie; nessuna eliminazione (Stato = Archiviata);
// errori chiari (codice inventato, nome già usato, giorno sbagliato, dati incoerenti, matricola sconosciuta) senza
// salvataggio; un file senza i due fogli (modello precedente) si carica come prima; due file insieme.
const a=require('node:assert/strict');
const M=require('../app/master98.js'),R=require('../app/risorse100.js');
const JSZip=require('../app/jszip.min.js');
const P=(c,n,m,fte)=>({nome:c+' '+n,cognome:c,nome_dip:n,matricola:m,fte,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,wk_disponibile:true});
const st=()=>{const D={nome_pv:'Negozio prova',week_start:'2026-12-14',week_status_by_week:{},entries:{},ferie_annuali:{},produttivita:{},gruppi_presidio:[{nome:'VENDITA',righe:2,min_persone:1}],
 turni_db:{'ROSSI ANNA':P('ROSSI','ANNA','001',40),'BIANCHI LUCA':P('BIANCHI','LUCA','002',24),'VERDI SARA':P('VERDI','SARA','003',30)},
 scheduler_cfg:{apertura:'09:00',chiusura:'20:00',presidio_min_default:2}};
 R.upsert(D,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'07:00',ora_a:'09:00',persone_min:2,persone_desiderate:2,persone_max:2,
  ricorrenza:{tipo:'giorni',giorni:['LUN','GIO'],ogni_n:1,inizio:'',date:[],giorno_mese:1},persone:{obbligatorie:['ROSSI ANNA'],preferenziali:[],abilitate:['BIANCHI LUCA'],escluse:[],responsabili:['ROSSI ANNA']}}));
 R.upsert(D,R.blank({nome:'Ordini web',modalita:'monte_settimana',monte_min:240,obbligatoria:false,persone_min:1,persone_desiderate:1,persone_max:1,ricorrenza:{tipo:'settimanale',giorni:['MAR','MER','GIO'],ogni_n:1,inizio:'',date:[],giorno_mese:1}}));
 return D;};
const row=(T,sh,first)=>T[sh].find(r=>String(r[0])===String(first));
const col=(T,sh,name)=>{const j=T[sh][0].indexOf(name);a.ok(j>=0,sh+' '+name);return j;};
(async()=>{
// 1. modello: fogli, contenuto, andata e ritorno
const D=st(),T=M.tables(D,2026);
a.ok(T['Attività']&&T['Attività persone'],'fogli presenti');
const r1=row(T,'Attività','att-001');a.equal(r1[1],'Scarico merce');a.equal(r1[3],'Orario fisso');a.equal(r1[9],'LUN,GIO');a.equal(r1[19],'Sì');
a.equal(row(T,'Attività','att-002')[7],4,'monte ore in ore');
a.deepEqual(T['Attività persone'].slice(1).map(r=>[r[0],r[2],r[4],r[5]]),[['att-001','001','Obbligatoria','Sì'],['att-001','002','Abilitata','No']]);
let r=M.inspect(D,T);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.deepEqual(r.changes,[],JSON.stringify(r.changes));
const zip=await JSZip.loadAsync(await M.write(T,JSZip,'nodebuffer'));const wb=await zip.file('xl/workbook.xml').async('string');
a.ok(/name="Attività"/.test(wb)&&/name="Attività persone"/.test(wb),'fogli nel file xlsx');
const all=await Promise.all(Object.keys(zip.files).filter(f=>/worksheets\/sheet\d+\.xml$/.test(f)).map(f=>zip.file(f).async('string')));
a.ok(all.some(x=>/Orario fisso,Fascia flessibile/.test(x)),'elenco a tendina Modalità');a.ok(all.some(x=>/Obbligatoria,Preferenziale,Abilitata,Esclusa/.test(x)),'elenco a tendina Ruolo');
a.ok(T.Istruzioni.some(x=>/^Attività:/.test(x[0]))&&T.Istruzioni.some(x=>/^Attività persone:/.test(x[0])),'istruzioni');
console.log('PASS fogli Attività e Attività persone: contenuto, elenchi a tendina, andata e ritorno senza differenze');

// 2. modifiche: nuova attività, modifica, ruoli, «-», archiviazione
const T2=M.tables(D,2026),H=T2['Attività'][0];
const nuova=H.map(()=>'');Object.assign(nuova,{1:'Inventario',3:'Orario fisso',4:'06:00',5:'10:00',8:'Una volta',12:'20/12/2026',15:3,16:3,17:4,19:'Sì'});T2['Attività'].push(nuova);
const s=row(T2,'Attività','att-001');s[col(T2,'Attività','Alle')]='09:30';s[col(T2,'Attività','Giorni')]='LUN,MER,GIO';s[col(T2,'Attività','Descrizione')]='Camion del mattino';
row(T2,'Attività','att-002')[col(T2,'Attività','Stato')]='Archiviata';
T2['Attività persone'].push(['att-001','','003','','Preferenziale','']);
T2['Attività persone'].find(x=>x[2]==='002')[4]='-';
T2['Attività persone'].push(['','Inventario','002','','Obbligatoria','Sì']);
r=M.inspect(D,T2);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.ok(r.ready);
const N=r.next,inv=R.catalog(N).find(x=>x.nome==='Inventario');
a.ok(inv&&inv.id==='att-003'&&inv.modalita==='fissa'&&inv.ora_da==='06:00'&&inv.persone_max===4&&inv.ricorrenza.tipo==='una_tantum'&&inv.ricorrenza.date[0]==='2026-12-20','nuova attività');
a.deepEqual(inv.persone.obbligatorie,['BIANCHI LUCA']);a.deepEqual(inv.persone.responsabili,['BIANCHI LUCA']);
const sc=R.byId(N,'att-001');a.equal(sc.ora_a,'09:30');a.deepEqual(sc.ricorrenza.giorni,['LUN','MER','GIO']);a.equal(sc.descrizione,'Camion del mattino');
a.deepEqual(sc.persone.preferenziali,['VERDI SARA']);a.deepEqual(sc.persone.abilitate,[],'«-» toglie il ruolo');a.deepEqual(sc.persone.obbligatorie,['ROSSI ANNA'],'persone non elencate invariate');
a.equal(R.byId(N,'att-002').stato,'archiviata');a.equal(R.catalog(N).length,3,'nessuna eliminazione');
a.ok(r.changes.some(c=>c.area==='Attività'&&/Nuova: Inventario/.test(c.text))&&r.changes.some(c=>c.area==='Attività persone'));
a.equal(R.catalog(D).length,2,'lo stato originale non cambia prima del salvataggio');
// ricaricare il file appena scaricato dopo l'import = 0 differenze
const back=M.inspect(N,M.tables(N,2026));a.deepEqual(back.errors,[]);a.deepEqual(back.changes,[],JSON.stringify(back.changes));
console.log('PASS nuova attività, modifiche, ruoli per matricola, «-», archiviazione; ricaricato = 0 differenze');

// 3. errori senza salvataggio
const bad=(f,re,label)=>{const T3=M.tables(D,2026);f(T3);const x=M.inspect(D,T3);a.ok(!x.ready&&x.next===null,label+': non salva');a.ok(x.errors.some(e=>re.test(e.message)),label+': '+JSON.stringify(x.errors));};
bad(T=>{T['Attività'].push(['att-099','X']);},/sconosciuto/,'codice inventato');
bad(T=>{T['Attività'].push(['','scarico merce']);},/esiste già/,'nome già usato');
bad(T=>{row(T,'Attività','att-001')[9]='LUN,XYZ';},/Giorni/,'giorno sbagliato');
bad(T=>{const x=row(T,'Attività','att-001');x[15]=3;x[16]=2;},/minimo/,'minimo > desiderato');
bad(T=>{row(T,'Attività','att-001')[3]='Boh';},/Modalità/,'modalità fuori elenco');
bad(T=>{T['Attività persone'].push(['att-001','','999','','Abilitata','']);},/Matricola/,'matricola sconosciuta');
bad(T=>{T['Attività persone'].push(['att-001','','001','','Esclusa','']);},/esclusa/,'obbligatoria e responsabile resa esclusa');
bad(T=>{T['Attività'].push(['att-001','Scarico merce']);},/ripetuta/,'attività ripetuta');
console.log('PASS 8 casi di errore senza salvataggio');

// 4. file del modello precedente (senza i due fogli) e stato senza attività
const T4=M.tables(D,2026);delete T4['Attività'];delete T4['Attività persone'];
r=M.inspect(D,T4);a.deepEqual(r.errors,[]);a.deepEqual(r.changes,[]);a.equal(R.catalog(r.next).length,2,'attività invariate');
const E=st();delete E.attivita_v100;const T5=M.tables(E,2026);a.equal(T5['Attività'].length,1,'senza attività: solo intestazione');
r=M.inspect(E,T5);a.deepEqual(r.errors,[]);a.deepEqual(r.changes,[]);a.equal(r.next.attivita_v100,undefined,'nessun archivio attività creato');
// 5. due file insieme: il secondo non riporta indietro il primo
const base=M.tables(D,2026),F1=M.tables(D,2026),F2=M.tables(D,2026);
row(F1,'Attività','att-001')[col(F1,'Attività','Alle')]='10:00';row(F2,'Attività','att-002')[col(F2,'Attività','Priorità')]=1;
let n1=M.inspect(D,M.onlyEdits(F1,base)).next;const r2=M.inspect(n1,M.onlyEdits(F2,base));a.deepEqual(r2.errors,[]);
a.equal(R.byId(r2.next,'att-001').ora_a,'10:00');a.equal(R.byId(r2.next,'att-002').priorita,1);
console.log('PASS file del modello precedente, nessuna attività, due file insieme');
// 6. EV-39: matrice temporale nel foglio «Attività fasce»
{const D6=st();const F=(da,a_,min)=>({da,a:a_,min,des:min,max:min});
 R.upsert(D6,R.blank({nome:'Riassortimento',modalita:'matrice',matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{MAR:[F('07:30','08:00',2),F('08:00','09:00',3),F('13:30','14:00',1),F('17:00','17:30',1)],DOM:[F('A-60','A',2)]}},ricorrenza:{tipo:'giorni',giorni:[],ogni_n:1,inizio:'',date:[],giorno_mese:1}}));
 const T6=M.tables(D6,2026);a.equal(row(T6,'Attività','att-003')[3],'Matrice: persone per fascia');
 a.deepEqual(T6['Attività fasce'].slice(1).map(r=>r.slice(2,6)),[['MAR','07:30','08:00',2],['MAR','08:00','09:00',3],['MAR','13:30','14:00',1],['MAR','17:00','17:30',1],['DOM','A-60','A',2]]);
 let r6=M.inspect(D6,T6);a.deepEqual(r6.errors,[]);a.deepEqual(r6.changes,[],JSON.stringify(r6.changes));
 // modifica: martedì sostituito, domenica svuotata, giovedì nuovo con orario relativo; nuova attività a finestre con il suo monte ore
 const T7=M.tables(D6,2026);T7['Attività fasce']=[T7['Attività fasce'][0],['att-003','','MAR','07:00','08:00',2,3,3],['att-003','','DOM','-','','','',''],['att-003','','GIO','C','C+30',1,'',''],
  ['','Ordini web 2','LUN','09:00','12:00','','',''],['','Ordini web 2','VEN','15:00','18:00','','','']];
 const nr=T7['Attività'][0].map(()=>'');Object.assign(nr,{1:'Ordini web 2',3:'Matrice: monte ore nella settimana nelle fasce',7:2,8:'Giorni scelti',15:1,16:1,17:1,19:'No'});T7['Attività'].push(nr);
 r6=M.inspect(D6,T7);a.deepEqual(r6.errors,[],JSON.stringify(r6.errors));
 const m6=R.byId(r6.next,'att-003').matrice.giorni;a.deepEqual(m6.MAR,[{da:'07:00',a:'08:00',min:2,des:3,max:3}]);a.equal(m6.DOM,undefined);a.deepEqual(m6.GIO,[{da:'C',a:'C+30',min:1,des:1,max:1}]);
 const w6=R.catalog(r6.next).find(x=>x.nome==='Ordini web 2');a.equal(w6.matrice.tipo,'finestre');a.equal(w6.matrice.monte_per,'settimana');a.equal(w6.matrice.monte_min,120);a.deepEqual(Object.keys(w6.matrice.giorni),['LUN','VEN']);
 const back6=M.inspect(r6.next,M.tables(r6.next,2026));a.deepEqual(back6.errors,[]);a.deepEqual(back6.changes,[],JSON.stringify(back6.changes));
 // errori: fasce sovrapposte, attività non a matrice, matrice nuova senza fasce
 const e1=M.tables(D6,2026);e1['Attività fasce'].push(['att-003','','MAR','08:30','09:30',1,1,1]);let x6=M.inspect(D6,e1);a.ok(!x6.ready&&x6.errors.some(e=>/sovrapposte/.test(e.message)),JSON.stringify(x6.errors));
 const e2=M.tables(D6,2026);e2['Attività fasce'].push(['att-001','','LUN','08:00','09:00',1,1,1]);x6=M.inspect(D6,e2);a.ok(x6.errors.some(e=>/non è a matrice/.test(e.message)));
 const e3=M.tables(D6,2026);const n3=e3['Attività'][0].map(()=>'');Object.assign(n3,{1:'Vuota',3:'Matrice: persone per fascia',8:'Giorni scelti'});e3['Attività'].push(n3);x6=M.inspect(D6,e3);a.ok(x6.errors.some(e=>/Matrice vuota/.test(e.message)),JSON.stringify(x6.errors));
 // file 98.1 senza il foglio delle fasce: matrice invariata
 const e4=M.tables(D6,2026);delete e4['Attività fasce'];x6=M.inspect(D6,e4);a.deepEqual(x6.errors,[]);a.equal(R.byId(x6.next,'att-003').matrice.giorni.MAR.length,4);
 console.log('PASS matrice nell’Excel: fasce per giorno (anche relative), sostituzione del giorno, «-» svuota, nuova attività a finestre con monte ore, ricaricato = 0 differenze, 3 errori, file 98.1 senza foglio');}

})().catch(e=>{console.error(e);process.exit(1);});
