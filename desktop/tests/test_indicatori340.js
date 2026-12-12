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
// EV-25: esito trasparente, nessun voto unico
{const mk=(o,es)=>({indicatori_v100:{indicatori:Object.entries(o).map(([k,v])=>({k,etichetta:k,valore:v,disponibile:v!=null,nota:''}))},...(es?{esito_v93:es}:{})});
 const ok=I.verdict(mk({vincoli:100,presidio:100,reparti:null,commerciale:97,ore:100}));assert.strictEqual(ok.stato,'BUONO');assert.strictEqual(ok.motivi.length,0);
 const mid=I.verdict(mk({vincoli:100,presidio:100,commerciale:80}));assert.strictEqual(mid.stato,'DA MIGLIORARE');assert(mid.motivi[0].consiglio.length>10,'suggerimento concreto');
 const bad=I.verdict(mk({vincoli:100,presidio:99.96,commerciale:100}));assert.strictEqual(bad.stato,'NON APPROVABILE');assert(/99,9%/.test(bad.motivi[0].testo),'mai 100% con mancanze: '+bad.motivi[0].testo);
 assert(!/>100%</.test(I.panel(mk({presidio:99.96}),null)),'il pannello non mostra 100% per 99,96');
 const att=I.verdict(mk({vincoli:100,presidio:100},{approvabile:false,messaggio:'x',attivita_mancanti:[{nome:'Pulizie',giorno:'LUN',fascia:'08:00-09:00',obbligatoria:true}]}));
 assert.strictEqual(att.stato,'NON APPROVABILE');assert(/Pulizie LUN 08:00-09:00/.test(att.motivi[0].testo));
 assert.strictEqual(I.verdict(mk({vincoli:100,presidio:100},{approvabile:false,messaggio:'Parziale'})).stato,'NON APPROVABILE','esito del calcolo non approvabile');
 assert(/NON APPROVABILE/.test(I.panel(mk({presidio:90}),mk({presidio:100}))),'esito per A e B nel pannello');
 console.log('PASS EV-25 esito: BUONO / DA MIGLIORARE / NON APPROVABILE con motivi e suggerimenti; mai 100% con mancanze');}
console.log('OK test_indicatori340.js');
