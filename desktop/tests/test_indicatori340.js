'use strict';// P2-6 (D-340): pannello indicatori nella scelta A/B, senza punteggio unico. Dati sintetici.
const assert=require('assert'),path=require('path');
const I=require(path.join(__dirname,'..','app','indicatori340.js'));
const solA={indicatori_v100:{indicatori:[{k:'vincoli',etichetta:'Regole obbligatorie rispettate (persone)',valore:100,disponibile:true,nota:''},{k:'preferenze',etichetta:'Riposi preferiti rispettati',valore:null,disponibile:false,nota:'Nessuna preferenza di riposo indicata.'}]}};
const solB={indicatori_v100:{indicatori:[{k:'vincoli',etichetta:'Regole obbligatorie rispettate (persone)',valore:90,disponibile:true,nota:''},{k:'preferenze',etichetta:'Riposi preferiti rispettati',valore:null,disponibile:false,nota:'Nessuna preferenza di riposo indicata.'}]}};
const h=I.panel(solA,solB);
assert(/Non disponibile/.test(h)&&/Nessuna preferenza/.test(h),'non disponibile con nota');
assert(/B -10\.0/.test(h),'differenza B vs A');
assert(!/\/100/.test(h)&&/non esiste un voto unico/.test(h),'nessun punteggio /100');
// risultato vecchio: ricostruzione dalle metriche, i mancanti restano «non disponibile»
const old=I.list({metriche:{pct_ccnl:95,pct_curva:88}});
assert.strictEqual(old.find(x=>x.k==='vincoli').valore,95);
assert.strictEqual(old.find(x=>x.k==='reparti').valore,null);
assert.strictEqual(I.panel(solA,null).includes('Sol. B'),false,'senza B nessuna colonna B');
console.log('OK test_indicatori340.js');
