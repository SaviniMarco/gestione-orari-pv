'use strict';
// Blocco C (revisione straordinaria 17/12): catalogo unico dei dati di settimana (app/settimane375.js) e uso in
// Cancella settimana / ripristino di una settimana (salvataggi97). Solo dati sintetici.
const a=require('node:assert/strict');
const WD=require('../app/settimane375.js'),SV=require('../app/salvataggi97.js');
const clone=x=>JSON.parse(JSON.stringify(x));
const W1='2027-01-04',W2='2027-01-11';
const E=(n='A')=>({LUN:[{dipendente:n,e1:'09:00',u1:'13:00'}],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]});
function S0(){return {week_start:W2,week_status:'bozza',entries:E('B'),turni_db:{A:{},B:{}},
 week_archive:{[W1]:{status:'bozza',entries:E()}},week_status_by_week:{[W1]:'bozza',[W2]:'bozza'},
 straordinari_v375:{[W1]:{input_id:'c1',per_dipendente:{A:1}},[W2]:{input_id:'c2',per_dipendente:{B:2}}},
 coperture_forzate_v92:{[W1]:[{g:'LUN'}]},minimi_fascia_v92:{[W1]:{x:1}},prese_atto_v94:{[W1]:['p']},riposi_v94:{[W1]:[{n:'A'}]},
 rotazioni_draft:{[W1]:{d:1}},storico_turni_draft:{[W1]:{d:1}},storico_turni:{[W1]:{s:1}},rotazioni_history:{[W1]:{h:1}},
 versioni_settimana_v271:{[W1]:{preventivo:{at:'x',entries:E()}}},
 calendario_v330:{version:1,settimane:{[W1]:{valori:{}}},congelate:{}},status_history:[{week_start:W1,status:'pubblicata'}]};}

// inventario e settimane
const S=S0();const inv=WD.inventory(S,W1);
a.ok(inv.find(x=>x.label==='turni').present);a.ok(inv.find(x=>x.path==='straordinari_v375').present);a.ok(!inv.find(x=>x.path==='calendario_v330.congelate').present);
a.deepEqual(WD.weeks(S),[W1,W2]);
console.log('PASS inventario: ogni contenitore della settimana elencato con categoria; settimane da tutti i contenitori');

// Cancella settimana: piano, stato, calcolo e bozze via; decisioni, storico protetto e calendario restano
const c=clone(S);SV.clearWeek(c,W1);
for(const k of ['week_archive','week_status_by_week','straordinari_v375','rotazioni_draft','storico_turni_draft'])a.equal(c[k]?.[W1],undefined,'tolto '+k);
for(const k of ['coperture_forzate_v92','minimi_fascia_v92','prese_atto_v94','riposi_v94','storico_turni','rotazioni_history','versioni_settimana_v271'])a.ok(c[k]?.[W1],'resta '+k);
a.ok(c.calendario_v330.settimane[W1]);a.ok(c.straordinari_v375[W2],'altre settimane intatte');a.ok(c.week_status_by_week[W2]);
console.log('PASS Cancella settimana: tolti turni, stato, straordinari del calcolo e bozze; restano decisioni, storico protetto, calendario e altre settimane');

// ripristino della settimana W1 da un punto: decisioni e calcolo come nel punto; storico protetto invariato
const old=clone(S);old.coperture_forzate_v92={[W1]:[{g:'MAR'}]};delete old.prese_atto_v94;delete old.straordinari_v375[W1];old.storico_turni={[W1]:{s:'vecchio'}};
const cur=clone(S);cur.minimi_fascia_v92[W1]={x:9};
const txt=SV.diff(cur,old,'settimana',W1).join(' | ');
a.match(txt,/coperture forzate: tornano com’erano/);a.match(txt,/prese d’atto: il punto non le ha/);a.match(txt,/straordinari autorizzati dal calcolo: il punto non le ha/);a.match(txt,/minimi di fascia: tornano com’erano/);
SV.apply(cur,old,'settimana',W1);
a.deepEqual(cur.coperture_forzate_v92[W1],[{g:'MAR'}]);a.equal(cur.prese_atto_v94?.[W1],undefined);a.equal(cur.straordinari_v375[W1],undefined);a.deepEqual(cur.minimi_fascia_v92[W1],{x:1});
a.deepEqual(cur.storico_turni[W1],{s:1},'storico protetto non toccato dal ripristino della settimana');a.ok(cur.straordinari_v375[W2],'altre settimane intatte');
console.log('PASS ripristino settimana: decisioni e calcolo come nel punto (anteprima le elenca), storico protetto e altre settimane intatti');

// controllo di coerenza
const k=clone(S);k.week_status_by_week[W1]='pubblicata';k.week_archive[W1].status='pubblicata';delete k.week_archive[W1];
k.calendario_v330.congelate[W2]={days:[]};
const codes=WD.check(k).map(x=>x.w+' '+x.codice);
a.ok(codes.includes(W1+' DEFINITIVA_SENZA_TURNI'));a.ok(codes.includes(W1+' PUBBLICATA_POI_CANCELLATA'));a.ok(codes.includes(W1+' CALCOLO_SENZA_TURNI'));
a.ok(codes.includes(W2+' FOTOGRAFIA_NON_DEFINITIVA'));a.ok(codes.includes(W1+' DEFINITIVA_SENZA_FOTOGRAFIA'));
a.deepEqual(WD.check(S0()).filter(x=>x.w===W2),[],'settimana coerente: nessuna segnalazione');
console.log('PASS controllo di coerenza tra contenitori: '+codes.length+' segnalazioni sul caso costruito, nessuna sulla settimana coerente');
