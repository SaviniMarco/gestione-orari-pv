'use strict';
// D-387 (Marco 19/12 10:25): giornate eccezionali (es. 24/12) = «Ingressi rispetto al solito %» per data nel Calendario.
// L'evento sta nel libro annuale (stesso campo pct già usato dalla curva ingressi). Dati SINTETICI.
const a=require('node:assert/strict');
globalThis.GOPVFestivi=require('../app/festivi95.js');globalThis.GOPV86=require('../app/productivity86.js');
const C=require('../app/calendario330.js'),W=require('../app/week-audit83.js'),A=globalThis.GOPV86;globalThis.GOPVWeekAudit=W;globalThis.GOPVCal=C;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],all=v=>Object.fromEntries(DAYS.map(g=>[g,v]));
const base=()=>({week_start:'2026-12-21',week_status:'bozza',produttivita:{},scheduler_cfg:{apertura_gg:all('09:00'),chiusura_gg:all('20:00'),chiuso_gg:{},presidio_min_default:3,presidio_min_fasce:{}}});
// 1. +200 sul 24/12: salvato come evento pct, letto da dayTraffic e dal libro (A.event)
{const D=base();a.equal(C.setDayTraffic(D,'2026-12-24','+200'),200);a.equal(C.dayTraffic(D,'2026-12-24'),200);
 a.equal(A.event(A.book(D.produttivita),'2026-12-24')?.pct,200,'1: evento nel libro annuale');
 // il giorno resta aperto: nessuna chiusura introdotta
 a.ok(!W.effectiveConfig(D).chiuso_gg?.GIO,'1: il giorno resta aperto');}
// 2. formato italiano e negativo; 0 o vuoto tolgono la variazione senza lasciare eventi vuoti
{const D=base();C.setDayTraffic(D,'2026-12-24','-30,4');a.equal(C.dayTraffic(D,'2026-12-24'),-30);
 C.setDayTraffic(D,'2026-12-24','');a.equal(C.dayTraffic(D,'2026-12-24'),0);
 a.equal(D.produttivita.annual86.years[2026].events?.['2026-12-24']??null,null,'2: nessun evento vuoto');}
// 3. limiti: −100 o oltre +500 rifiutati, dato invariato
{const D=base();C.setDayTraffic(D,'2026-12-24',50);for(const bad of ['-100','600','abc'])a.throws(()=>C.setDayTraffic(D,'2026-12-24',bad));a.equal(C.dayTraffic(D,'2026-12-24'),50,'3: valore precedente invariato');}
// 4. su una chiusura esistente la variazione non toglie la chiusura (tipo e orari restano)
{const D=base();const book=A.book(D.produttivita);A.apply(book,2026,[{path:['events','2026-12-26'],old:undefined,value:{type:'Chiusura'}}],'test');
 C.setDayTraffic(D,'2026-12-26',20);a.equal(A.event(book,'2026-12-26').type,'Chiusura');C.setDayTraffic(D,'2026-12-26',0);a.equal(A.event(book,'2026-12-26').type,'Chiusura','4: chiusura conservata');}
console.log('PASS D-387 ingressi rispetto al solito per data: salvataggio, rimozione, limiti, chiusure conservate (4 scenari)');
