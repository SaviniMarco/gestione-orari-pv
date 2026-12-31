'use strict';
// Tabella unica dei reparti (Marco 31/12): «Tutti i giorni» e «Giorno diverso» sono solo un modo di leggere gli stessi dati.
const a=require('assert/strict'),P=require('../app/presidi95.js');const f=(min,des=min,dal='',al='',x={})=>({dal,al,min,des,obl:min,...x}),cl=P.clone;
const D7=P.DAYS,giorno=(q,d,fe)=>P.canone(P.dayFasce({...q,versione:2},d,fe)),foto=q=>JSON.stringify(D7.flatMap(d=>[giorno(q,d,false),giorno(q,d,true)]));
const nomi=(q,div,fe)=>P.gruppi(q,div,fe).map(x=>x.nome);
const Q=(F,S,D,FE='DOM',g={})=>({fasce:{FERIALI:F,SAB:S,DOM:D,FESTIVI:FE},giorni:g});
// 1) righe
a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)])),['Tutti i giorni']);
a.deepEqual(nomi(Q([f(1)],[f(2)],[f(1)])),['Altri giorni','Sabato']);
a.deepEqual(nomi(Q([f(1)],[f(2)],[f(3)])),['Lun–Ven','Sabato','Domenica e festivi']);
a.deepEqual(nomi(Q([f(1)],[f(1)],[])),['Lun–Sab','Domenica e festivi']);
a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)],'chiuso')),['Tutti i giorni','Festivi']);a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)],'chiuso'),[],false),['Tutti i giorni'],'settimana senza feste');
a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)],'GIORNO')),['Tutti i giorni']);a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)],[f(4)])),['Tutti i giorni','Festivi']);
a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)],'DOM',{VEN:[f(3)]})).slice(1),['Venerdì']);a.deepEqual(nomi(Q([f(1)],[f(1)],[f(1)]),['MAR']).slice(1),['Martedì'],'separato a mano');
a.equal(nomi(Q([f(1,1,'10:00','20:00')],[f(1,1,'10:00','20:00',{obl:0})],[f(1,1,'10:00','20:00')])).length,2,'regola diversa = riga a parte');
console.log('PASS righe: tutti i giorni uguali = una riga; giorni, domenica e festivi diversi si vedono a parte');
// 2) prova a caso: guardare non cambia niente; cambiare una riga cambia solo i giorni di quella riga
let sd=7;const r=n=>{sd=(sd*1103515245+12345)%2147483648;return sd%n;};const lista=()=>[[],[f(1)],[f(2,3)],[f(1,2,'','14:00'),f(2,2,'14:00','')],[f(1,1,'','',{obl:0,mp:80})]][r(5)].map(cl);
let casi=0;for(let n=0;n<3000;n++){const base=lista(),opz=()=>r(2)?cl(base):lista();const g={};for(const d of D7.slice(0,5))if(!r(4))g[d]=opz();
 const q=Q(base,opz(),opz(),['DOM','GIORNO','chiuso',null][r(4)]||opz(),g),prima=foto(q),raw=JSON.stringify(q),div=D7.filter(()=>!r(6));
 const G=P.gruppi(q,div);a.equal(JSON.stringify(q),raw,'leggere non tocca i dati');
 a.deepEqual(G.filter(x=>x.k!=='FESTIVI').flatMap(x=>x.giorni).sort(),D7.slice().sort(),'ogni giorno in una riga sola');
 for(const x of G)if(x.k!=='FESTIVI')for(const d of x.giorni)a.equal(P.canone(x.fasce),giorno(q,d,false),'la riga dice il vero '+d);
 for(const x of G){const c=cl(q);P.cambia(c,x.k,()=>{},div);if(x.fasce)a.equal(foto(c),prima,'cambio nullo = stesso calcolo');
  const y=cl(q);P.cambia(y,x.k,L=>{L.splice(0,L.length,f(9));},div);for(const d of D7){const mio=x.k!=='FESTIVI'&&x.giorni.includes(d);a.equal(giorno(y,d,false),mio?P.canone([f(9)]):giorno(q,d,false),`${x.k} su ${d}`);}casi++;}}
console.log(`PASS ${casi} modifiche a caso: cambia solo la riga toccata, gli altri giorni restano identici`);
// 3) settimana con numeri propri: la base non la tocca, diversa() lo riconosce, tornaBase la riallinea
const p={...P.blank(),...Q([f(1)],[f(1)],[f(1)])},ws='2027-01-11';a.equal(P.diversa(p,ws),false);P.rivedi(p,ws);a.equal(P.diversa(p,ws),false,'copia uguale: niente da chiedere');
P.cambia(p,'GEN',L=>{L[0].min=2;L[0].des=2;L[0].obl=2;},[]);a.equal(P.diversa(p,ws),true);a.equal(P.weekFasce(p,ws,()=>null).fasce.LUN[0].min,1,'settimana invariata');a.equal(P.weekFasce(p,'2027-01-18',()=>null).fasce.SAB[0].min,2,'le altre seguono la base');
P.tornaBase(p,ws);a.equal(P.weekFasce(p,ws,()=>null).fasce.LUN[0].min,2);
// un giorno separato resta fermo anche quando i numeri sono uguali
const z=Q([f(1)],[f(1)],[f(1)]);P.cambia(z,'GEN',L=>{L[0].min=3;L[0].des=3;L[0].obl=3;},['SAB','MAR']);a.deepEqual([z.fasce.SAB[0].min,z.fasce.DOM[0].min,z.giorni.MAR[0].min],[1,3,1]);P.riunisci(z,'SAB');P.riunisci(z,'MAR');a.deepEqual(nomi(z),['Tutti i giorni']);
console.log('PASS settimana con numeri propri e giorno separato');
