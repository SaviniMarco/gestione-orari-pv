'use strict';
// P1-1 / D-323 — messaggi d'errore: ogni gruppo di criticità dice cosa, perché, dati, se blocca davvero, dove, cosa fare,
// conseguenze e come verificare; il blocco di validazione spiega per gruppo invece di un elenco di codici. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
require(path.join(__dirname,'..','app','weeks95.js'));const W=globalThis.GOPVWeeks;
const errs=[{code:'PRESIDIO_MINIMO',message:'LUN 09:00–10:00: presidio 1/2.',sev:'blocca'},{code:'PRESIDIO_MINIMO',message:'MAR 18:00–19:00: presidio 1/2.',sev:'blocca'},
 {code:'RIPOSO_11H',message:'ROSSI ANNA: 9 h tra MAR e MER.',sev:'blocca'},{code:'REPARTO_SOTTO_MINIMO_ACCETTATO',message:'CALZATURE: coperto il 85%.',sev:'avviso'}];
// 1) ogni codice del controllo dell'orario ha una famiglia propria (nessun «altro» generico)
const fs=require('fs'),src=fs.readFileSync(path.join(__dirname,'..','app','week-audit83.js'),'utf8');
const codes=[...new Set([...src.matchAll(/makeIssue\('([A-Z0-9_]+)'/g)].map(m=>m[1]))];
const orfani=codes.filter(c=>W.famOf(c)==='altro');a.deepEqual(orfani,[],'codici senza spiegazione: '+orfani.join(', '));
for(const k of Object.keys(W.FAM))a.ok(W.CONSEG[k],'conseguenza mancante per '+k);
console.log(`PASS ${codes.length} codici del controllo, tutti con spiegazione e conseguenza`);
// 2) scheda del gruppo: tutte le voci
const html=W.groupsHtml(W.groups(errs));
for(const t of ['Problema','Perché','Dati interessati','Dove intervenire','Cosa modificare','Blocca?','Se resta così','Come verificare'])a.ok(html.includes(`<dt>${t}</dt>`),t);
a.match(html,/Sì: finché non è corretto la settimana non si può validare/);a.match(html,/No: puoi validare e pubblicare/);
console.log('PASS scheda: problema, perché, dati, dove, cosa, blocca sì/no, conseguenze, verifica');
// 3) messaggio del blocco di validazione
const m=W.blockMessage(errs.filter(x=>x.sev==='blocca'),'Validazione bloccata');
a.match(m,/^⛔ Validazione bloccata: 3 criticità bloccanti in 2 gruppi\. La settimana resta com’era/);
a.match(m,/2\. 2 fasce con meno persone del minimo richiesto\n   Perché: .+\n   Esempio: LUN 09:00–10:00: presidio 1\/2\. \(e altri 1\)\n   Cosa fare: .+\n   Dove: Pianificazione turni/);
a.match(m,/1\. 1 caso di riposi non rispettati/);a.match(m,/pulsante «Correggi»/);a.ok(!/RIPOSO_11H|PRESIDIO_MINIMO/.test(m),'nessun codice tecnico nel messaggio');
console.log('PASS blocco di validazione: per gruppo con perché, esempio, cosa fare, dove; nessun codice tecnico');
