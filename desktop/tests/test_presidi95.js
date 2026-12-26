'use strict';
// Fase 12 · presidi95.js (migrazione e fasce) e festivi95.js (Pasqua). Solo dati sintetici, senza browser.
const a=require('node:assert/strict'),P=require('../app/presidi95.js'),F=require('../app/festivi95.js');
const F_=(dal,al,min,des=min)=>({dal,al,min,des});
// festività: Pasqua 2026 = 5 aprile (prima il Sabato Santo risultava «Pasqua» per l'ora UTC)
const y=F.anno(2026);a.equal(y['2026-04-05'],'Pasqua');a.equal(y['2026-04-06'],'Pasquetta');a.equal(y['2026-04-04'],undefined);
a.equal(F.nome('2027-03-28'),'Pasqua');a.equal(F.nome('2026-12-08'),'Immacolata Concezione');a.equal(F.nome('2026-11-15',{patrono_data:'11-15',patrono_nome:'Patrono'}),'Patrono');
console.log('PASS festività: Pasqua 2026/2027 nel giorno giusto, Immacolata, patrono comunale');
// migrazione: minimo fisso, Dalle/Alle, target scelto, righe automatiche ignorate
let g={nome:'A',min_persone:2,ore_dal:'10:00',righe:3,target_persone:3};let m=P.fromLegacy(g);
a.deepEqual(m.fasce.FERIALI,[F_('10:00','',2)],'target uguale a «Righe» = automatico, non è un desiderato');
a.equal(m.fasce.FESTIVI,'GIORNO','i reparti migrati restano come prima nei festivi');
g={nome:'B',min_persone:1,target_persone:2,righe:4};a.deepEqual(P.fromLegacy(g).fasce.SAB,[F_('','',1,2)]);
g={nome:'C',vincolo_min_attivo:false,escludi:true,segue_curva_ingressi:false};m=P.fromLegacy(g);a.deepEqual([m.attivo,m.pianificato,m.conta_commerciale],[false,false,false]);
// griglia oraria: ore consecutive uguali = una fascia; giorni diversi dai feriali più frequenti = fasce proprie
g={nome:'D',presidio_ore_attivo:true,presidio_ore:Object.fromEntries(['LUN','MAR','MER','GIO','VEN'].map(d=>[d,{'09:00':1,'10:00':1,'17:00':2,'18:00':2}]))};g.presidio_ore.VEN['19:00']=2;
m=P.fromLegacy(g);a.deepEqual(m.fasce.FERIALI,[F_('09:00','11:00',1),F_('17:00','19:00',2)]);a.deepEqual(m.giorni.VEN,[F_('09:00','11:00',1),F_('17:00','20:00',2)]);a.deepEqual(Object.keys(m.giorni),['VEN']);
console.log('PASS migrazione: minimo, Dalle/Alle, target, esclusione, griglia oraria (fasce unite, venerdì diverso)');
// ensure: nessuna nuova migrazione se la vista classica riscrive gli stessi valori (target_persone = righe)
g={nome:'E',min_persone:1,righe:2};P.ensure(g);g.presidio_v95.fasce.SAB=[F_('15:00','19:00',3)];g.target_persone=2;g.presidio_ore_attivo=false;P.ensure(g);
a.deepEqual(g.presidio_v95.fasce.SAB,[F_('15:00','19:00',3)],'modifiche conservate');
g.min_persone=4;P.ensure(g);a.deepEqual(g.presidio_v95.fasce.SAB,[F_('','',4)],'cambio dalla vista classica: vale l’ultima modifica');
console.log('PASS conservazione: le modifiche nuove restano; un cambio reale nella vista classica viene ripreso');
// festivi e risoluzione della settimana
const p={...P.blank(),versione:1,fasce:{FERIALI:[F_('09:00','13:00',1)],SAB:[F_('09:00','20:00',2,3)],DOM:[F_('10:00','19:00',1)],FESTIVI:'DOM'},giorni:{VEN:[F_('16:00','20:00',2)]}};
let w=P.weekFasce(p,'2026-12-07',ds=>F.nome(ds));a.deepEqual(w.festivi,['MAR']);a.deepEqual(w.fasce.MAR,p.fasce.DOM);a.deepEqual(w.fasce.VEN,p.giorni.VEN);a.deepEqual(w.fasce.LUN,p.fasce.FERIALI);
p.fasce.FESTIVI='GIORNO';a.deepEqual(P.weekFasce(p,'2026-12-07',ds=>F.nome(ds)).fasce.MAR,p.fasce.FERIALI);
p.fasce.FESTIVI='chiuso';a.deepEqual(P.weekFasce(p,'2026-12-07',ds=>F.nome(ds)).fasce.MAR,[]);
console.log('PASS settimana: 8/12 usa le fasce dei festivi (come domenica / come il giorno / nessuna), venerdì proprio');
// lettura per i controlli e minimo di una fascia cambiato per una settimana
const pg={nome:'X',vincolo_min_attivo:true,fasce_v95:{LUN:[F_('','13:00',1,2),F_('13:00','',2)]}};
a.deepEqual(P.reqAt(pg,'LUN',9*60,[540,1200]),{min:1,des:2});a.deepEqual(P.reqAt(pg,'LUN',19*60+45,[540,1200]),{min:2,des:2});a.equal(P.reqAt({nome:'S',min:1},'LUN',600,[540,1200]),null);
P.overrideHour(pg,'LUN','12:00',3,[540,1200]);a.deepEqual(pg.fasce_v95.LUN,[F_('09:00','12:00',1,2),F_('12:00','13:00',3,3),F_('13:00','',2)]);
a.equal(P.modeOf({modalita_v95:'soft'},'hard'),'soft');a.equal(P.modeOf({modalita_v95:''},'hard'),'hard');
a.deepEqual(P.validate([F_('09:00','12:00',1),F_('11:00','',1)]).length,1);a.match(P.validate([F_('12:00','10:00',1)])[0],/dopo/);a.match(P.validate([F_('09:00','10:00',2,1)])[0],/Se avanzano ore/);
console.log('PASS controlli: minimo e desiderato per fascia, minimo di una sola ora cambiato, modalità per reparto, errori spiegati');
