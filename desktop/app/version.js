/* B7: fonte unica di versione. Letto da server.js, dall'interfaccia (window.GOPVVersion),
 * dal workflow Windows (AppVersion del setup) e da tests/test_version_b7.js. */
(function(root){
'use strict';
const api=Object.freeze({
 version:'98.0.0',
 product:'Gestione Orari PV',
 runtime:Object.freeze({node:'24.14.0',sha256:'63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088'}),
 // engine = nome storico del protocollo (invariato); dati = protocollo dati numerato (T-263): cresce quando cambia la
 // struttura del file per Colab o del risultato; dati_accettati = risultati che il programma importa.
 solver:Object.freeze({engine:'v80_COPERTURA_REPARTI',ortools:'9.15.6755',build:'v98.0',notebook:'NB-98.0',dati:3,dati_accettati:Object.freeze([2,3])}),
 title(){return this.product+' '+this.version;}
});
root.GOPVVersion=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
