'use strict';
// D-423 (99.2.0): «coperto» solo se sono coperti negozio, reparti, cassa, attività e chiavi; persone obbligatorie per fascia = rosso.
const a=require('assert/strict');globalThis.GOPVHours=require('../app/hours.js');const H=require('../app/home89.js'),R=require('../app/reparti280.js');
const A=H.cover||globalThis.GOPVHome.cover;
const I=[{code:'REPARTO_MINIMO',sev:'blocca',day:'GIO',time:'09:00',until:'09:30',group:'ECOMM',message:'GIO ECOMM 0/1'},{code:'REPARTO_MINIMO',sev:'blocca',day:'GIO',time:'14:00',until:'15:30',group:'ECOMM',message:'x'},
 {code:'ATTIVITA_PERSONE_MANCANTI',sev:'blocca',key:'ATTIVITA_PERSONE_MANCANTI|att-1|LUN|450',message:'LUN Scarico'},{code:'TROPPI_SPEZZATI',sev:'avviso',key:'TROPPI_SPEZZATI|X',message:'y'},
 {code:'REPARTO_MINIMO',sev:'avviso',day:'VEN',time:'10:00',until:'11:15',group:'VISUAL',message:'z'}];
a.equal(A(I,'GIO').stato,'bad');a.equal(A(I,'GIO').breve,'ECOMM 2:00 h');a.equal(A(I,'LUN').breve,'1 attività');a.equal(A(I,'VEN').stato,'warn');a.equal(A(I,'MAR').stato,'ok');a.equal(A(I,'MAR').breve,'Tutto coperto');
a.equal(A(I).stato,'bad');a.equal(A(I).testo,'Scoperto: 2 reparti 3:15 h, 1 attività');a.equal(A([I[3]]).stato,'ok','gli spezzati non sono copertura');
a.equal(A([{code:'PRESIDIO_MINIMO',sev:'avviso',day:'LUN',time:'09:00',until:'10:00'}],'LUN').stato,'bad');
a.equal(R.status({min:2,des:2,obl:1,have:0},'soft'),'bad');a.equal(R.status({min:2,des:2,obl:1,have:1},'soft'),'pref');a.equal(R.status({min:2,des:2,have:0},'soft'),'pref');
a.equal(R.kindLabel({kind:'soft',slots:[{min:1,obl:1},{min:0,obl:0}]}),'minimo obbligatorio');a.match(R.kindLabel({kind:'soft',slots:[{min:2,obl:1}]}),/parte obbligatorio/);a.equal(R.kindLabel({kind:'soft',slots:[{min:1}]}),'minimo preferibile');
console.log('PASS D-423: copertura vera per giorno e settimana, fasce obbligatorie nei reparti');
