'use strict';
// Turni A/B/C (turni95.js): causa reale del blocco «formato non valido (e2=16:00, u2=20:00)» del collaudo 91.0.0
// (settimana 14–20/12/2026) e normalizzazione sicura. Solo dati sintetici.
const a=require('node:assert/strict'),T=require('../app/turni95.js');
const NB=String.fromCharCode(160),ZW=String.fromCharCode(0x200b);
const codes=o=>T.checkDay(o).issues.map(i=>i.code+(i.fixable?'+':'-')).join(',');
const fixed=o=>T.checkDay(o).fixed;

// 1. turni validi: nessuna anomalia (spezzato, continuo, fasce contigue, uscita 24:00)
for(const o of [{e1:'09:00',u1:'13:00',e2:'16:00',u2:'20:00'},{e1:'14:00',u1:'20:00',e2:'',u2:''},{e1:'09:00',u1:'13:00',e2:'13:00',u2:'24:00'}])a.equal(codes(o),'',JSON.stringify(o));
console.log('PASS turni validi: nessuna segnalazione');

// 2. i tre esempi del collaudo: formato corretto, causa diversa e ora dichiarata
a.equal(codes({e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'}),'DUPLICATA+');
a.deepEqual(fixed({e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'}),{e1:'16:00',u1:'20:00',e2:'',u2:''});
a.equal(codes({e1:'14:00',u1:'20:00',e2:'15:00',u2:'20:00'}),'DUPLICATA+');
a.equal(codes({e1:'',u1:'',e2:'14:00',u2:'20:00'}),'SOLO_FASCIA2+');
a.deepEqual(fixed({e1:'',u1:'',e2:'14:00',u2:'20:00'}),{e1:'14:00',u1:'20:00',e2:'',u2:''});
a.equal(codes({e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'}),'FASCE_SOVRAPPOSTE-');
a.match(T.checkDay({e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'}).issues[0].text,/09:00–17:00 e 16:00–20:00 si sovrappongono dalle 16:00 alle 17:00/);
a.equal(codes({e1:'16:00',u1:'20:00',e2:'09:00',u2:'13:00'}),'SCAMBIATE+');
a.deepEqual(fixed({e1:'16:00',u1:'20:00',e2:'09:00',u2:'13:00'}),{e1:'09:00',u1:'13:00',e2:'16:00',u2:'20:00'});
console.log('PASS e2=16:00/u2=20:00, e2=14:00/u2=20:00, e2=15:00/u2=20:00: causa reale (fascia ripetuta, solo seconda fascia, sovrapposizione), non «formato»');

// 3. formati e caratteri invisibili (import Excel, copia-incolla, database vecchi)
a.deepEqual(fixed({e1:'9.00',u1:NB+'13:00',e2:'1600',u2:'20:00:00'}),{e1:'09:00',u1:'13:00',e2:'16:00',u2:'20:00'});
a.deepEqual(fixed({e1:0.375,u1:'1899-12-30T13:00:00',e2:ZW,u2:''}),{e1:'09:00',u1:'13:00',e2:'',u2:''});
a.match(T.checkDay({e1:'09:00',u1:NB+'13:00'}).issues[0].text,/caratteri invisibili/);
for(const [o,c] of [[{e1:'abc',u1:'13:00'},'ORARIO_ILLEGGIBILE-'],[{e1:'13:00',u1:'09:00'},'FASCIA_INVERTITA-'],[{e1:'09:00',u1:''},'COPPIA_INCOMPLETA-'],[{e1:'25:00',u1:'26:00'},'ORARIO_ILLEGGIBILE-,ORARIO_ILLEGGIBILE-']])a.equal(codes(o),c,JSON.stringify(o));
console.log('PASS formati: spazi/caratteri invisibili, 9.00, 0900, 09:00:00, ore Excel normalizzati; testi e orari impossibili restano da correggere');

// 4. database: scansione, normalizzazione con registro, idempotenza, nessun dato perso
const D={turni_db:{
 'DIP UNO':{fless:false,turni:{A:{LUN:{e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'},MAR:{e1:'09:00',u1:'13:00',e2:'16:00',u2:'20:00'}},B:{MER:{e1:'',u1:'',e2:'15:00',u2:'20:00'}},C:{}}},
 'DIP DUE':{fless:false,turni:{A:{GIO:{e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'}},B:{},C:{}}},
 'DIP TRE':{fless:false,turni:{A:{VEN:{e1:'',u1:'',e2:'14:00',u2:'20:00'}},B:{},C:{}}},
 'DIP QUATTRO':{fless:false,turni:{A:{},B:{},C:{}}},
 'DIP FLESSIBILE':{fless:true,turni:{A:{},B:{},C:{}}}}};
const before=T.scan(D);
a.deepEqual(before.map(i=>[i.nome,i.code,i.fixable]),[['DIP UNO','DUPLICATA',true],['DIP UNO','SOLO_FASCIA2',true],['DIP DUE','FASCE_SOVRAPPOSTE',false],['DIP TRE','SOLO_FASCIA2',true],['DIP TRE','FISSO_SENZA_MODELLO',true],['DIP QUATTRO','FISSO_SENZA_MODELLO',false]]);
const msg=T.exportMessages(D).join('\n');a.doesNotMatch(msg,/formato non valido/);a.match(msg,/DIP DUE — turno A GIO: le fasce 09:00–17:00 e 16:00–20:00 si sovrappongono/);
const r=T.normalize(D);a.equal(r.corretti,3);a.deepEqual(r.persone.sort(),['DIP TRE','DIP UNO']);
a.deepEqual(D.turni_db['DIP UNO'].turni.A.LUN,{e1:'16:00',u1:'20:00',e2:'',u2:''});
a.deepEqual(D.turni_db['DIP UNO'].turni.A.MAR,{e1:'09:00',u1:'13:00',e2:'16:00',u2:'20:00'},'turno valido intatto');
a.deepEqual(D.turni_db['DIP DUE'].turni.A.GIO,{e1:'09:00',u1:'17:00',e2:'16:00',u2:'20:00'},'sovrapposizione non toccata');
a.equal(D.normalizzazioni_turni_v95.length,3);a.deepEqual(D.normalizzazioni_turni_v95[0].prima,{e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'});
a.deepEqual(T.scan(D).map(i=>i.code),['FASCE_SOVRAPPOSTE','FISSO_SENZA_MODELLO']);
a.equal(T.normalize(D).corretti,0,'idempotente');a.equal(D.normalizzazioni_turni_v95.length,3);
console.log('PASS database: 3 turni sistemati con registro prima/dopo, sovrapposizione e fisso senza turni lasciati alla persona, seconda esecuzione senza modifiche');

// 5. ore del motore: dopo la normalizzazione la durata calcolata è quella reale (prima la fascia ripetuta contava doppio)
const minutes=o=>[['e1','u1'],['e2','u2']].reduce((t,[x,y])=>t+(o[x]&&o[y]?(+o[y].slice(0,2)*60+ +o[y].slice(3))-(+o[x].slice(0,2)*60+ +o[x].slice(3)):0),0);
a.equal(minutes({e1:'16:00',u1:'20:00',e2:'16:00',u2:'20:00'}),480);a.equal(minutes(D.turni_db['DIP UNO'].turni.A.LUN),240);
console.log('PASS ore: turno 16–20 scritto due volte valeva 8 h per il motore, dopo la normalizzazione 4 h');
