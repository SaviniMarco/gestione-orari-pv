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
// 5. solo alcune fasce (Marco 19/12 11:52): salvate, la fascia sostituisce la % del giorno nel profilo, {} le toglie
{const D=base();C.setDayTraffic(D,'2026-12-18','+20',{'17:00':'+150','18:00':'','10:00':'0'});a.deepEqual(C.hourTraffic(D,'2026-12-18'),{'17:00':150});
 const book=A.book(D.produttivita);A.get(book,2026).traffic={'12|10:00|VEN':{from:600,to:660,value:10},'12|17:00|VEN':{from:1020,to:1080,value:10}};
 a.equal(A.profile(book,'2026-12-18','VEN',600,660).value,12,'5: fascia senza variazione propria = % del giorno (+20)');
 a.equal(A.profile(book,'2026-12-18','VEN',1020,1080).value,25,'5: fascia 17 = +150');
 a.throws(()=>C.setDayTraffic(D,'2026-12-18',20,{'19:00':'900'}));a.deepEqual(C.hourTraffic(D,'2026-12-18'),{'17:00':150},'5: valore fuori limite non scrive');
 C.setDayTraffic(D,'2026-12-18',20,{});a.deepEqual(C.hourTraffic(D,'2026-12-18'),{});a.equal(C.dayTraffic(D,'2026-12-18'),20,'5: tolte le fasce resta la % del giorno');
 C.setDayTraffic(D,'2026-12-18',0,{'17:00':50});C.setDayTraffic(D,'2026-12-18',0,undefined);a.deepEqual(C.hourTraffic(D,'2026-12-18'),{'17:00':50},'5: undefined = fasce invariate');}
// 6. Excel dell'anno: colonna «Variazione per fascia» letta; file vecchi senza la colonna ancora importabili
{const store=A.book({}),Modello=[['GOPV86-PROD-1'],['Anno commerciale',2026],['Codice PV','075']],H=A.extraHeaders.Eventi;
 const ch=A.changeSet({Modello,Eventi:[H,['2026-12-24','',200,'','','','17:00 +300; 18.00 +250']]},store,2026,'075',()=>[540,1260]);
 a.deepEqual(ch[0].value,{pct:200,fasce:{'17:00':300,'18:00':250}});a.equal(A.fasceText(ch[0].value.fasce),'17:00 +300; 18:00 +250');
 const old=A.changeSet({Modello,Eventi:[H.slice(0,-1),['2026-12-24','',200,'','','']]},store,2026,'075',()=>[540,1260]);a.deepEqual(old[0].value,{pct:200},'6: file vecchio a 6 colonne');
 a.throws(()=>A.changeSet({Modello,Eventi:[H,['2026-12-24','',0,'','','','sera +50']]},store,2026,'075',()=>[540,1260]),/fascia/);}
console.log('PASS D-387 ingressi rispetto al solito per data: salvataggio, rimozione, limiti, chiusure conservate, singole fasce, Excel (6 scenari)');
