'use strict';
// EV-34 (blocco B2): logica dell'editor stile Excel della matrice delle attività (matrice100.js), dati sintetici.
// Fasce ⇄ celle, scrittura in massa, Canc, riempi, copia/incolla anche da Excel, copia giorno, orari relativi conservati, totali.
const a=require('node:assert/strict'),path=require('path');
const R=require(path.join(__dirname,'..','app','risorse100.js')),X=require(path.join(__dirname,'..','app','matrice100.js'));
const D={week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'19:00',apertura_gg:{DOM:'10:00'},chiusura_gg:{DOM:'19:00'},chiuso_gg:{}},turni_db:{A:{},B:{},C:{}},entries:{}};
const open=R.openFromCfg(D),gran=15;
const act=over=>R.blank(Object.assign({nome:'Riassortimento',modalita:'matrice',ricorrenza:{tipo:'giornaliera',giorni:[]},matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{}}},over||{}));
let n=0;const ok=m=>{n++;console.log('PASS',m);};

// 1) scrittura in massa su un rettangolo e su celle sparse (Ctrl), fasce ricavate con il valore giusto
{const x=act(),slots=X.rows(x,open,gran);a.equal(slots[0],420);a.equal(slots[slots.length-1],1200-15);
 const sel=[];for(let s=420;s<540;s+=15)sel.push(['MAR',s]);X.write(x,X.apply(x,open,gran,X.fill(sel,X.parseVal('2'))));
 X.write(x,X.apply(x,open,gran,X.fill([['MAR',720],['MAR',735],['MAR',1020]],X.parseVal('1-3'))));
 a.deepEqual(x.matrice.giorni.MAR,[{da:'07:00',a:'09:00',min:2,des:2,max:2},{da:'12:00',a:'12:30',min:1,des:1,max:3},{da:'17:00',a:'17:15',min:1,des:1,max:3}]);
 a.deepEqual(R.validate(x),[]);ok('scrittura in massa: 07–09 2 persone, 12–12:30 e 17–17:15 da 1 a 3 (fasce non consecutive)');
 // Canc su metà fascia: la fascia si spezza, non si sposta
 X.write(x,X.apply(x,open,gran,X.fill([['MAR',450],['MAR',465]],null)));
 a.deepEqual(x.matrice.giorni.MAR.slice(0,2).map(f=>f.da+'-'+f.a),['07:00-07:30','08:00-09:00']);
 X.write(x,X.apply(x,open,gran,X.fill([['MAR',720],['MAR',735],['MAR',1020]],null)));
 a.deepEqual(x.matrice.giorni.MAR.map(f=>f.da+'-'+f.a),['07:00-07:30','08:00-09:00']);ok('Canc: cancella solo le celle scelte, le altre restano dove sono');}

// 2) valori: 2 / 1-3 / 1/2/3, non validi, finestre
{a.deepEqual(X.parseVal('2'),[2,2,2]);a.deepEqual(X.parseVal('1-3'),[1,1,3]);a.deepEqual(X.parseVal('1/2/3'),[1,2,3]);a.equal(X.parseVal(''),null);a.equal(X.parseVal('0'),null);
 a.equal(X.parseVal('3-1'),undefined);a.equal(X.parseVal('abc'),undefined);a.equal(X.parseVal('3/2/1'),undefined);a.deepEqual(X.parseVal('x','finestre'),[1,1,1]);a.deepEqual(X.parseVal('1','finestre'),[1,1,1]);
 a.equal(X.fmtVal([2,2,2]),'2');a.equal(X.fmtVal([1,1,3]),'1-3');a.equal(X.fmtVal([1,2,3]),'1/2/3');a.equal(X.fmtVal([1,1,1],'finestre'),'✓');ok('valori: 2, 1-3, 1/2/3, vuoto/0 = cella libera, errori riconosciuti');}

// 3) copia e incolla (anche da Excel: tab e a capo), errori senza incollare nulla
{const x=act(),slots=X.rows(x,open,gran);X.write(x,X.apply(x,open,gran,X.fill([['LUN',480],['LUN',495],['MAR',480]],[2,2,2])));
 const {cells}=X.cellsOf(x,open,gran),t=X.toTSV(cells,R.DAYS,slots,{g0:'LUN',g1:'MAR',s0:480,s1:495});a.equal(t,'2\t2\n2\t');
 let r=X.pasteTSV(t,R.DAYS,slots,{g:'GIO',sl:600});a.deepEqual(r.errors,[]);X.write(x,X.apply(x,open,gran,r.changes));
 a.deepEqual(x.matrice.giorni.GIO,[{da:'10:00',a:'10:30',min:2,des:2,max:2}]);a.deepEqual(x.matrice.giorni.VEN,[{da:'10:00',a:'10:15',min:2,des:2,max:2}]);
 r=X.pasteTSV('1\t1-2\r\n\t3\r\n',R.DAYS,slots,{g:'DOM',sl:slots[slots.length-1]});a.equal(r.skipped,2,'fuori dalla matrice: non incollati');
 r=X.pasteTSV('2\tciao',R.DAYS,slots,{g:'LUN',sl:600});a.equal(r.errors.length,1);a.match(r.errors[0],/MAR 10:00: «ciao»/);ok('copia/incolla: testo Excel, celle vuote liberano, valori fuori matrice contati, valore non valido = errore');}

// 4) copia giorno, riempi in basso / a destra
{const x=act(),slots=X.rows(x,open,gran);x.matrice.giorni.LUN=[{da:'07:00',a:'08:00',min:2,des:2,max:3},{da:'A-30',a:'A',min:1,des:1,max:1}];
 X.write(x,X.copyDay(x,open,'LUN',['MER','SAB']));a.deepEqual(x.matrice.giorni.MER,x.matrice.giorni.LUN);a.deepEqual(x.matrice.giorni.SAB,x.matrice.giorni.LUN);
 const {cells}=X.cellsOf(x,open,gran);let ch=X.fillFrom(cells,R.DAYS,slots,{g0:'LUN',g1:'LUN',s0:420,s1:600},'basso');X.write(x,X.apply(x,open,gran,ch));
 a.deepEqual(x.matrice.giorni.LUN,[{da:'07:00',a:'10:15',min:2,des:2,max:3}]);
 const c2=X.cellsOf(x,open,gran).cells;ch=X.fillFrom(c2,R.DAYS,slots,{g0:'LUN',g1:'MAR',s0:420,s1:435},'destra');X.write(x,X.apply(x,open,gran,ch));
 a.deepEqual(x.matrice.giorni.MAR,[{da:'07:00',a:'07:30',min:2,des:2,max:3}]);ok('copia giorno su più giorni; riempi in basso e a destra');}

// 5) orari relativi: una fascia non toccata resta «A-60»; la domenica (apertura 10) si adatta
{const x=act();x.matrice.giorni.DOM=[{da:'A-60',a:'A',min:2,des:2,max:2},{da:'C',a:'C+30',min:1,des:1,max:1}];x.matrice.giorni.LUN=[{da:'A-60',a:'A',min:2,des:2,max:2}];
 const {cells}=X.cellsOf(x,open,gran);a.ok(cells.DOM[540]&&!cells.DOM[480]);a.ok(cells.LUN[480]);
 X.write(x,X.apply(x,open,gran,X.fill([['DOM',720]],[1,1,1])));
 a.deepEqual(x.matrice.giorni.DOM,[{da:'A-60',a:'A',min:2,des:2,max:2},{da:'12:00',a:'12:15',min:1,des:1,max:1},{da:'C',a:'C+30',min:1,des:1,max:1}]);
 const D2=JSON.parse(JSON.stringify(D));D2.scheduler_cfg.chiuso_gg.LUN=true;const t=X.totals(x,R.openFromCfg(D2),gran,['A']);a.ok(t.hidden.LUN);
 ok('orari relativi conservati dopo una modifica nello stesso giorno; domenica 09–10 e 19–19:30; giorno chiuso segnalato');}

// 6) totali in tempo reale e incompatibilità
{const x=act({persone:{abilitate:['A','B']}});x.matrice.giorni.MAR=[{da:'07:00',a:'09:00',min:2,des:2,max:3},{da:'10:00',a:'11:00',min:3,des:3,max:3}];
 const t=X.totals(x,open,gran,['A','B','C']);a.equal(t.abilitati,2);a.equal(t.days.MAR.min,2*120+3*60);a.equal(t.days.MAR.fuori,2*120);a.equal(t.days.MAR.vendita,180);a.equal(t.days.MAR.picco,3);
 a.ok(t.incompatibili.some(z=>/MAR 10:00: servono 3 persone ma ne possono farla 2/.test(z.msg)));
 x.presidio_vendita=true;a.equal(X.totals(x,open,gran,['A','B','C']).days.MAR.vendita,0);
 x.fuori_orario=false;a.ok(X.totals(x,open,gran,['A','B','C']).incompatibili.some(z=>z.tipo==='orario'));
 const f=act({persone_max:1});f.matrice={tipo:'finestre',monte_min:180,monte_per:'settimana',giorni:{LUN:[{da:'09:00',a:'10:00'}],MAR:[{da:'15:00',a:'16:00'}]}};
 const tf=X.totals(f,open,gran,['A']);a.equal(tf.week.monte,180);a.equal(tf.week.capienza,120);a.ok(tf.incompatibili.some(z=>z.tipo==='monte'));
 ok('totali: ore-persona 7 h, fuori orario 4 h, tolte alla vendita 3 h, picco 3; 3 persone con 2 abilitati = incompatibile; monte che non entra');}

// 7) finestre: celle ✓ → fasce senza persone; blocco Colab invariato nel formato
{const x=act({persone_max:2,persone:{abilitate:['A','B','C']}});x.matrice={tipo:'finestre',monte_min:120,monte_per:'settimana',giorni:{}};
 X.write(x,X.apply(x,open,gran,X.fill([['MER',600],['MER',615],['GIO',840]],X.parseVal('x','finestre'))));
 a.deepEqual(x.matrice.giorni,{MER:[{da:'10:00',a:'10:30'}],GIO:[{da:'14:00',a:'14:15'}]});a.deepEqual(R.validate(x),[]);
 const S={...D,attivita_v100:{catalogo:[x],rev:1}},b=R.solverBlock(S,{gran:15});a.equal(b.length,1);a.equal(b[0].totali[0].slots.length,3);a.equal(b[0].totali[0].need,8);
 ok('finestre: 3 celle consentite, monte 2 h → Colab riceve 3 intervalli e 8 quarti d’ora da collocare');}
console.log(`\n${n} PASS`);
