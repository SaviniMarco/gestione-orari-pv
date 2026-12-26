'use strict';
// T-280 · copertura per reparto (reparti280.js + GOPVWeekAudit.deptCoverage), solo dati sintetici, in Node:
// esiti per fascia (obbligatorio/preferibile/desiderato/disattivato/non richiesto), conteggio = persone realmente assegnate
// (reparto effettivo per fascia, una persona in un solo reparto), ore-persona e %, candidati solo abilitati con impatto
// sul reparto di provenienza, spostamento per fascia e ritorno, reparto del giorno, filtri, minimo modificato per fascia.
const a=require('node:assert/strict');
const R=require('../app/reparti280.js'),P=require('../app/presidi95.js'),A=require('../app/week-audit83.js');
const audit0=D=>A.forState(D).auditSchedule().errors;
const f=(min,des)=>({dal:'',al:'',min,des});
const grp=(nome,fa,extra={},x={})=>{const g={nome,...x,presidio_v95:{versione:1,attivo:true,modalita:'',conta_commerciale:true,pianificato:true,fasce:{FERIALI:[fa],SAB:[fa],DOM:[fa],FESTIVI:'DOM'},giorni:{},...extra}};g.presidio_v95.legacy_sig=P.legacySig(g);return g;};
function mk(){return {week_start:'2026-12-14',scheduler_cfg:{apertura:'09:00',chiusura:'12:00'},
 gruppi_presidio:[grp('CASSA',f(2,3),{},{solo_cassa:true}),grp('ACTIVE',f(1,2),{modalita:'soft'}),grp('SCARPE',f(1,1),{attivo:false}),grp('MAGAZZINO',f(0,0))],
 turni_db:{A:{gruppo_presidio:'CASSA',indennita_cassa:true},B:{gruppo_presidio:'CASSA',indennita_cassa:true},C:{gruppo_presidio:'ACTIVE',reparti_abilitati:['CASSA'],indennita_cassa:true},
  E:{gruppo_presidio:'ACTIVE'},F:{gruppo_presidio:'SCARPE'},G:{gruppo_presidio:'ACTIVE',reparti_abilitati:['CASSA'],indennita_cassa:true}},
 entries:{LUN:[{dipendente:'A',e1:'09:00',u1:'12:00'},{dipendente:'B',e1:'09:00',u1:'10:00'},{dipendente:'C',e1:'09:00',u1:'12:00'},{dipendente:'E',e1:'10:00',u1:'12:00'},{dipendente:'F',e1:'09:00',u1:'12:00'},{dipendente:'G',causale:'FERIE'}]}};}
let D=mk(),dc=R.day(D,'LUN');const G=n=>dc.groups.find(g=>g.name===n);
a.equal(dc.gran,15);a.equal(G('CASSA').slots.length,12);
a.deepEqual(G('CASSA').slots.map(s=>s.status),[...Array(4).fill('warn'),...Array(8).fill('bad')],'2/3 → arancione; 1/2 obbligatorio → rosso');
a.deepEqual(G('ACTIVE').slots.map(s=>s.status),[...Array(4).fill('warn'),...Array(8).fill('ok')],'C sola 9–10: 1/2 desiderato; poi C+E');
a.ok(G('SCARPE').slots.every(s=>s.status==='off'&&s.have===1&&s.ruleMin===1&&s.min===0),'regola disattivata: grigio, mostra il configurato');
a.ok(G('MAGAZZINO').slots.every(s=>s.status==='na'),'non richiesto');
a.equal(G('CASSA').kind,'hard');a.equal(G('ACTIVE').kind,'soft');a.equal(G('SCARPE').kind,'off');
const s=G('CASSA').sum;a.equal(s.need,9);a.equal(s.got,4);a.equal(s.missMin,2);a.equal(s.missDes,5);a.equal(Math.round(s.pct*10)/10,44.4);a.equal(G('SCARPE').sum.pct,null);
// soft sotto il minimo = pref (mai rosso)
D.entries.LUN.find(r=>r.dipendente==='C').u1='09:15';D.entries.LUN.find(r=>r.dipendente==='C').e2='11:00';D.entries.LUN.find(r=>r.dipendente==='C').u2='12:00';dc=R.day(D,'LUN');
a.equal(G('ACTIVE').slots[1].status,'pref','minimo preferibile non rispettato: arancione a righe, non rosso');
console.log('PASS esiti: rosso solo per minimo obbligatorio, preferibile «pref», desiderato «warn», disattivata grigia (mai verde), non richiesto; ore-persona e %');

D=mk();D.scheduler_cfg.rules_v61={vincoli:{fallback_reparto:'hard'}};// RC Fase 2 (M-03): senza modalità salvata il ripiego è «preferibile» come nel programma; qui il caso obbligatorio
dc=R.day(D,'LUN');
const c=R.candidates(D,dc,'CASSA',600,720);
a.deepEqual(c.move.map(m=>m.name),['C'],'solo abilitati in turno altrove (E non abilitato, G in ferie)');
a.equal(c.move[0].from,'ACTIVE');a.equal(c.move[0].impact,'warn','ACTIVE resta con E (minimo 1 ok) ma sotto il desiderato 2');a.equal(c.move[0].fromHaveAfter,1);
a.deepEqual(c.free,[],'G in ferie non proposta');
a.equal(c.move[0].fallback,true,'ripiego obbligatorio con personale CASSA in turno: avviso');a.ok(audit0(D).some(e=>e.code==='FALLBACK_REPARTO_HARD')===false);
R.moveSlot(D,'LUN','C',600,720,'CASSA');
a.deepEqual(D.entries.LUN.find(r=>r.dipendente==='C').reparti_assegnati,[{gruppo:'CASSA',da:'10:00',a:'12:00',manuale:true}]);
dc=R.day(D,'LUN');a.ok(G('CASSA').slots.slice(4).every(s=>s.have===2&&s.status==='warn'),'CASSA 2/3 dopo lo spostamento');
a.ok(G('ACTIVE').slots.slice(4).every(s=>s.have===1),'ACTIVE perde C');
const cov=A.forState(D).coverage('LUN');
dc.groups[0].slots.forEach((_,i)=>{const n=dc.groups.flatMap(g=>g.slots[i].names);a.equal(new Set(n).size,n.length,'una persona in un solo reparto');a.ok(n.length<=cov.slots[i].present);});
a.ok(dc.people.C.segs.some(x=>x.group==='CASSA'&&x.moved&&x.a===600&&x.b===720));
const audit=A.forState(D).auditSchedule();a.ok(!audit.errors.some(e=>e.code==='CASSA_MINIMA'&&/\|LUN\|1[01]:/.test(e.key)),'«Verifica e pubblica» vede lo stesso spostamento');
a.ok(audit.errors.some(e=>e.code==='FALLBACK_REPARTO_HARD'&&e.key.includes('C|LUN|CASSA')),'avviso coerente con il controllo');
D.scheduler_cfg.rules_v61={vincoli:{fallback_reparto:'soft'}};a.equal(R.candidates(D,R.day(D,'LUN'),'CASSA',600,720).move.length,0,'C già in CASSA');
R.moveSlot(D,'LUN','C',600,720,'ACTIVE');a.equal(R.candidates(D,R.day(D,'LUN'),'CASSA',600,720).move[0].fallback,false,'ripiego preferibile: nessun avviso');a.deepEqual(D.entries.LUN.find(r=>r.dipendente==='C').reparti_assegnati,[],'ritorno al reparto principale');
console.log('PASS candidati solo abilitati con impatto sul reparto di provenienza; sposta per fascia e ritorno; stesso conteggio del controllo');

D=mk();R.moveDay(D,'LUN','C','CASSA');dc=R.day(D,'LUN');a.ok(dc.people.C.segs.every(x=>x.group==='CASSA'));
const au=A.forState(D),dcs={LUN:dc},names=Object.keys(D.turni_db);
a.deepEqual(R.filterPeople(names,{kind:'spostati'},dcs,au,D),['C']);
a.deepEqual(R.filterPeople(names,{kind:'assegnati',group:'CASSA'},dcs,au,D).sort(),['A','B','C']);
a.deepEqual(R.filterPeople(names,{kind:'abilitati',group:'CASSA'},dcs,au,D).sort(),['A','B','C','G']);
a.deepEqual(R.filterPeople(names,{kind:'anag',group:'ACTIVE'},dcs,au,D).sort(),['C','E','G']);
// nota di reparto del calcolo riallineata
D.entries.LUN[0].nota_reparto_solver='📍 09:00-12:00 CASSA';R.moveSlot(D,'LUN','A',540,600,'ACTIVE');a.equal(D.entries.LUN[0].nota_reparto_solver,undefined);
console.log('PASS reparto del giorno (tutto il turno), filtri tutti/anagrafica/assegnati/abilitati/spostati, nota di reparto del calcolo riallineata');

// minimo modificato per fascia (Risolvi scopertura) e settimana
D=mk();D.minimi_fascia_v92={'2026-12-14':[{giorno:'LUN',ora:'11:00',reparto:'CASSA',minimo:1}]};dc=R.day(D,'LUN');
a.ok(G('CASSA').slots.slice(8).every(s=>s.min===1&&s.status==='warn'),'minimo della fascia modificato');
const w=R.week(D);a.equal(w.rows.length,4);a.equal(w.rows[0].cells[0].g,'LUN');a.ok(w.rows[0].tot.missDes>0);
a.ok(R.gaps(R.day(D,'LUN').groups[0]).length>=1);
console.log('PASS minimo modificato per fascia rispettato; matrice settimanale reparti × giorni; intervalli scoperti');
