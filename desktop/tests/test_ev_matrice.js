'use strict';
// EV-33 (blocco B2): matrice temporale delle attività, dati SINTETICI. Esempio di Marco (martedì 07:30-08:00 = 2,
// 08:00-09:00 = 3, 13:30-14:00 = 1, 17:00-17:30 = 1, vuoto altrove), fasce diverse tra i giorni, fascia di 15',
// orari relativi all'apertura (anche con la domenica che apre più tardi), monte ore nelle sole celle consentite,
// controllo finale (persone per fascia, celle non autorizzate), file per Colab senza fasce aggiunte, ricorrenze ed eccezioni.
const a=require('node:assert/strict'),path=require('path');
const R=require(path.join(__dirname,'..','app','risorse100.js'));
const W='2027-03-01';// lunedì
const base=()=>({week_start:W,scheduler_cfg:{apertura:'09:00',chiusura:'20:00',apertura_gg:{DOM:'10:00'},chiusura_gg:{DOM:'19:00'},chiuso_gg:{}},
 turni_db:{P1:{},P2:{},P3:{},P4:{}},entries:{}});
const F=(da,a_,min,des,max)=>({da,a:a_,min,des:des??min,max:max??des??min});
const mat=(tipo,giorni,extra={})=>R.blank({nome:'Riassortimento',modalita:'matrice',obbligatoria:true,ricorrenza:{tipo:'giorni',giorni:[],ogni_n:1,inizio:'',date:[],giorno_mese:1},
 matrice:{tipo,monte_min:0,monte_per:'settimana',giorni,...extra},persone:{obbligatorie:[],preferenziali:[],abilitate:['P1','P2','P3','P4'],escluse:[],responsabili:[]}});
const open=R.openFromCfg(base());

// 1) esempio di Marco + altri giorni diversi + una fascia di 15'
const D=base();const r=R.upsert(D,mat('fabbisogno',{MAR:[F('07:30','08:00',2),F('08:00','09:00',3),F('13:30','14:00',1),F('17:00','17:30',1)],GIO:[F('19:45','20:00',1)],
 DOM:[F('A-60','A',2),F('C','C+30',1)]}));a.ok(r.ok,JSON.stringify(r.errors));
const occ=R.occurrences(D,W,open);a.deepEqual(occ.map(o=>o.giorno),['MAR','GIO','DOM']);
const mar=occ[0];a.deepEqual(mar.fasce.map(f=>[R.hh?f.a:f.a,f.b,f.min]),[[450,480,2],[480,540,3],[810,840,1],[1020,1050,1]]);
a.equal(mar.ore_persona_min,30*2+60*3+30+30,'ore-persona = somma per fascia');a.equal(occ[1].ore_persona_min,15);
a.deepEqual(occ[2].fasce.map(f=>[f.a,f.b]),[[540,600],[1140,1170]],'domenica: relativi all\'apertura delle 10 e alla chiusura delle 19');
console.log('PASS 1: quattro fasce separate con vuoti, persone diverse per fascia, fascia di 15\', giorni diversi, orari relativi (domenica 09-10 e 19-19:30)');

// 2) file per Colab: una riga per fascia di 15' solo dove indicato (nessun riempimento); fuori apertura contato a parte
const sb=R.solverBlock(D,{gran:15})[0];const marSl=sb.slot_min.filter(x=>x[0]==='MAR');
a.deepEqual(marSl.map(x=>[x[1],x[2]]),[[450,2],[465,2],[480,3],[495,3],[510,3],[525,3],[810,1],[825,1],[1020,1],[1035,1]],'07:30-09:00 prima dell\'apertura (EV-36), 13:30-14:00 e 17:00-17:30');
a.ok(!sb.slot_min.some(x=>x[0]==='MAR'&&x[1]>=540&&x[1]<810),'09:00-13:30 vuoto resta vuoto');
const outMin=(30*2+60*3)+(60*2+30*1);a.equal(sb.fuori_apertura_min,outMin,'07:30-09:00 martedì e domenica fuori apertura');a.equal(sb.fuori_chiuso_min,0,'nessuna parte persa: tutto va al motore');
{const D3=JSON.parse(JSON.stringify(D));D3.attivita_v100.catalogo[0].fuori_orario=false;const s3=R.solverBlock(D3,{gran:15})[0];a.equal(s3.fuori_chiuso_min,outMin,'non ammessa fuori orario: non modellata');a.ok(!s3.slot_min.some(x=>x[1]<540));}
a.deepEqual(sb.slot_min.filter(x=>x[0]==='GIO'),[['GIO',1185,1,1]]);
console.log('PASS 2: file per Colab con le sole fasce indicate, anche prima dell\'apertura e dopo la chiusura ('+outMin+' minuti-persona)');

// 3) controllo finale: persone per fascia e celle non autorizzate
const h={validSegments:r=>[{a:R.pt?0:0,b:0}].slice(0,0).concat([[r.e1,r.u1]].filter(x=>x[0]).map(([x,y])=>({a:+x.slice(0,2)*60+ +x.slice(3),b:+y.slice(0,2)*60+ +y.slice(3)}))),isAbsRow:()=>false,opening:open,gran:15,people:['P1','P2','P3','P4'],dbFor:()=>({}),absentOn:()=>null};
D.entries.MAR=[{dipendente:'P1',e1:'07:30',u1:'14:00',attivita:[{id:'att-001',da:'07:30',a:'09:00'},{id:'att-001',da:'13:30',a:'14:00'}]},
 {dipendente:'P2',e1:'07:30',u1:'13:00',attivita:[{id:'att-001',da:'07:30',a:'09:30'}]},{dipendente:'P3',e1:'08:00',u1:'14:00',attivita:[{id:'att-001',da:'08:00',a:'09:00'}]},
 {dipendente:'P4',e1:'12:00',u1:'20:00'}];
let res=R.audit(D,W,h);const codes=res.errors.map(e=>e.code);
a.ok(res.errors.some(e=>e.code==='ATTIVITA_FUORI_FASCIA'&&/P2/.test(e.message)&&/30 min/.test(e.message)),JSON.stringify(res.errors));
a.ok(res.errors.some(e=>e.code==='ATTIVITA_PERSONE_MANCANTI'&&/17:00–17:30/.test(e.message)),'17:00-17:30 scoperta');
a.ok(!res.errors.some(e=>e.code==='ATTIVITA_PERSONE_MANCANTI'&&/(07:30|08:00|13:30)–/.test(e.message)),'fasce coperte non segnalate: '+codes.join());
console.log('PASS 3: controllo finale — 30\' fuori dalle fasce indicate (P2 09:00-09:30) e fascia 17:00-17:30 scoperta; le altre coperte');

// 4) monte ore con celle consentite: settimanale e giornaliero
const E=base();R.upsert(E,mat('finestre',{LUN:[F('09:00','10:00')],MER:[F('A-30','A'),F('14:00','15:00')]},{monte_min:120,monte_per:'settimana'}));
const oW=R.occurrences(E,W,open);a.equal(oW.length,1);a.equal(oW[0].giorno,null);a.equal(oW[0].ore_persona_min,120);
const tW=R.solverBlock(E,{gran:15})[0].totali[0];a.deepEqual(tW.slots.map(x=>x.join(' ')),['LUN 540','LUN 555','LUN 570','LUN 585','MER 510','MER 525','MER 840','MER 855','MER 870','MER 885'],'solo le celle consentite, anche prima dell\'apertura (EV-36)');a.equal(tW.need,8);
const E2=base();R.upsert(E2,mat('finestre',{LUN:[F('09:00','12:00')],VEN:[F('15:00','18:00')]},{monte_min:60,monte_per:'giorno'}));
a.deepEqual(R.occurrences(E2,W,open).map(o=>[o.giorno,o.ore_persona_min]),[['LUN',60],['VEN',60]]);
E.entries.MER=[{dipendente:'P1',e1:'08:30',u1:'16:00',attivita:[{id:'att-001',da:'08:30',a:'09:00'},{id:'att-001',da:'14:00',a:'15:00'}]}];
res=R.audit(E,W,h);a.ok(res.errors.some(e=>e.code==='ATTIVITA_ORE_MANCANTI'&&/1 h 30 min assegnate/.test(e.message)),JSON.stringify(res.errors));
a.ok(!res.errors.some(e=>e.code==='ATTIVITA_FUORI_FASCIA'),'08:30-09:00 = «A-30»: consentito');
console.log('PASS 4: monte ore nelle sole celle consentite (settimana: 8 celle, 2 h; giorno: 1 h per giorno); 1 h 30 su 2 h → ore mancanti');

// 5) validazione: sovrapposte, minimo > desiderato, matrice vuota, monte mancante
const bad=m=>R.validate(R.blank({nome:'X',modalita:'matrice',matrice:m}));
a.ok(bad({tipo:'fabbisogno',giorni:{LUN:[F('08:00','09:00',1),F('08:30','10:00',1)]}}).some(e=>/sovrapposte/.test(e)));
a.ok(bad({tipo:'fabbisogno',giorni:{LUN:[F('08:00','09:00',3,2,4)]}}).some(e=>/minimo ≤ desiderato/.test(e)));
a.ok(bad({tipo:'fabbisogno',giorni:{}}).some(e=>/vuota/.test(e)));a.ok(bad({tipo:'finestre',giorni:{LUN:[F('08:00','09:00')]},monte_min:0}).some(e=>/Monte ore/.test(e)));
a.deepEqual(bad({tipo:'fabbisogno',giorni:{LUN:Array.from({length:20},(_,i)=>F(R.hh(420+i*45),R.hh(435+i*45),1))}}),[],'20 fasce nello stesso giorno: nessun limite');
console.log('PASS 5: validazione (sovrapposte, minimo > desiderato, vuota, monte mancante); 20 fasce in un giorno accettate');

// 6) ricorrenze ed eccezioni: ogni 2 settimane, annullata una settimana, nessuna duplicazione
const G=base();R.upsert(G,mat('fabbisogno',{LUN:[F('07:00','08:00',1)]},{}));const x=R.byId(G,'att-001');x.ricorrenza={tipo:'ogni_n_settimane',giorni:[],ogni_n:2,inizio:W,date:[],giorno_mese:1};
a.equal(R.occurrences(G,W,open).length,1);a.equal(R.occurrences(G,'2027-03-08',open).length,0);a.equal(R.occurrences(G,'2027-03-15',open).length,1);
R.setException(G,'att-001',{data:'2027-03-15',tipo:'annulla'});a.equal(R.occurrences(G,'2027-03-15',open).length,0);a.equal(R.occurrences(G,W,open).length,1);
G.scheduler_cfg.chiuso_gg={LUN:true};a.equal(R.occurrences(G,W,R.openFromCfg(G)).length,0,'giorno chiuso non autorizzato: niente');
console.log('PASS 6: ogni 2 settimane, eccezione annulla, giorno chiuso');

// 7) mappa coperture a 15' con la matrice
D.entries.MAR.push({dipendente:'P4',e1:'12:00',u1:'20:00',attivita:[{id:'att-001',da:'17:00',a:'17:30'}]});D.entries.MAR.splice(3,1);
const cw=R.coverageWeek(D)[0].cells[1];a.equal(cw.miss,0,JSON.stringify(cw));a.equal(cw.req,mar.ore_persona_min);
console.log('PASS 7: mappa coperture del martedì: '+cw.req/60+' ore-persona richieste, nessuna fascia scoperta');
