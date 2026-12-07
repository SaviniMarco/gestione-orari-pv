'use strict';
const a=require('node:assert/strict'), audit=require('../app/week-audit83.js');
require('../app/feasibility92.js');require('../app/rotation93.js');
const eq=require('../app/equity94.js'), W='2027-01-11', n='Prova';
const work={dipendente:n,e1:'09:00',u1:'13:00'}, rest={dipendente:n,riposo_esplicito:true};
const archived=(row,status='bozza')=>({status,entries:{LUN:[work],DOM:row?[row]:[]}});
global.D={week_start:W,turni_db:{[n]:{fte:20}},week_archive:{
 '2026-12-28':archived(rest),'2027-01-04':archived({dipendente:n,causale:'FERIE'}),
 [W]:archived(rest),'2027-01-18':archived(rest),'2027-01-25':archived(null),
 '2027-02-01':archived(rest)},entries:{LUN:[work],DOM:[]}};
const get=()=>audit.sundayLedger(D,n,W);
a.deepEqual(get().dates,['2027-01-03','2027-01-24']);a.equal(get().current,'blank');
a.equal(get().atApproval,'rest');
const payload=()=>({week_start:W,config:{},dipendenti:[{nome:n}]});
a.equal(eq.applyToPayload(payload()).dipendenti[0].domenica_lavoro_per_limite,true);
a.ok(audit.forState(D).auditSchedule().errors.some(x=>x.code==='DOMENICHE_RIPOSO_MESE'));
D.entries.DOM=[rest];a.throws(()=>eq.applyToPayload(payload()),/terza domenica/);
D.entries.DOM=[{dipendente:n,causale:'FERIE'}];a.equal(eq.applyToPayload(payload()).dipendenti[0].domenica_lavoro_per_limite,false);
a.ok(!audit.forState(D).auditSchedule().errors.some(x=>x.code==='DOMENICHE_RIPOSO_MESE'));
D.entries.DOM=[work];a.ok(!audit.forState(D).auditSchedule().errors.some(x=>x.code==='DOMENICHE_RIPOSO_MESE'));
console.log('PASS mese civile, cambio anno, riposo futuro, ferie, bozza vuota, export e validazione');

// Una domanda commerciale alta non è un minimo; l'unico titolare di chiavi non va proposto.
delete global.D;global.D={week_start:W,turni_db:{}};
const sunday={week_start:W,config:{apertura_min:540,chiusura_min:780,presidio_min_default:1,chiusura_min_chiavi:1},
 dipendenti:[{nome:'Chiavi',fte:24,chiavi_apertura:true,chiavi_chiusura:true},{nome:'Collega',fte:24}],
 presidio:{DOM:{'09:00':8,'10:00':8,'11:00':8,'12:00':8}}};
a.deepEqual(eq.proposals(sunday,{days:['DOM']}).map(x=>x.nome),['Collega']);
console.log('PASS domenica proposta solo al collega, senza lasciare scoperta la chiusura');
