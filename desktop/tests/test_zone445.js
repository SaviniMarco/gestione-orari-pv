'use strict';
// D-445 (Marco 28/12): zone seguite insieme e nomi per reparto. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path'),app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));const P=require(app('presidi95.js')),Z=require(app('zone445.js')),W=require(app('week-audit83.js')),R=require(app('reparti280.js')),F=require(app('feasibility92.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],row=(n,x,y)=>({dipendente:n,e1:x,u1:y,e2:'',u2:'',causale:''});
const g=(nome,n,des=n)=>({nome,presidio_v95:{...P.blank(),attivo:true,pianificato:true,fasce:{FERIALI:[{dal:'',al:'',min:n,des,obl:n}],SAB:[{dal:'',al:'',min:n,des,obl:n}],DOM:[],FESTIVI:'DOM'}}});
const p=(r,...ab)=>({gruppo_presidio:r,reparti_abilitati:ab,fte:40,giorni_lav_contratto:5,riposi_min:2,matricola:'1',wk_disponibile:true});
const make=zone=>({week_start:'2027-01-11',ferie_annuali:{},turni_db:{ANNA:p('UOMO','SOPPALCO'),LUCA:p('UOMO'),EVA:p('SCARPE')},gruppi_presidio:[g('UOMO',1),g('SOPPALCO',1),g('SCARPE',1),g('CASSA',1)],
 entries:Object.fromEntries(DAYS.map(d=>[d,[]])),scheduler_cfg:{apertura:'09:00',chiusura:'20:00',chiuso_gg:{DOM:true},presidio_min_default:0,zone_insieme_v445:zone,
 rules_v61:{meta:{v408:1},vincoli:{presidio_min_reparto:'hard',cassa_min:'off'},limiti:{}}}});
const Zr=(o={})=>({id:'z1',a:'UOMO',b:'SOPPALCO',giorni:[],dal:'',al:'',persone:1,...o});
const miss=(D,G,d='LUN')=>W.forState(D).auditSchedule().errors.filter(x=>x.code==='REPARTO_MINIMO'&&x.key.includes(G+'|'+d)).length;
const fill=D=>{D.entries.LUN=[row('ANNA','09:00','15:00'),row('LUCA','15:00','20:00'),row('EVA','09:00','20:00')];return D;};

let D=fill(make([]));a.equal(miss(D,'SOPPALCO'),44,'senza abbinamenti come prima');a.equal(miss(D,'UOMO'),0);
const base=JSON.stringify(W.forState(fill(make(undefined))).deptCoverage('LUN'));a.equal(JSON.stringify(W.forState(D).deptCoverage('LUN')),base,'elenco vuoto = nessun effetto');
D=fill(make([Zr()]));a.equal(miss(D,'SOPPALCO'),20,'dalle 15 LUCA non è abilitato al soppalco');a.equal(miss(D,'UOMO'),0);
let dc=W.forState(D).deptCoverage('LUN'),s=dc.groups.find(x=>x.name==='SOPPALCO').slots[0];a.deepEqual([s.have,s.names,s.anche],[1,[],['ANNA']]);
a.equal(dc.total[0].have,2,'il totale del negozio conta le persone una volta');a.equal(dc.total[0].inReparti,2);
a.equal(W.forState(D).coverage('LUN').slots[0].have,2,'curva: una persona sola');a.equal(W.forState(D).coverage('LUN').slots[0].groups.SOPPALCO.have,1);
a.equal(miss(fill(make([Zr({dal:'09:00',al:'12:00'})])),'SOPPALCO'),32,'solo nella fascia scelta');
a.equal(miss(fill(make([Zr({giorni:['MAR']})])),'SOPPALCO'),44,'solo nei giorni scelti');
a.equal(miss(fill(make([Zr({b:'CASSA'})])),'SOPPALCO'),44);a.deepEqual(Z.leggi([Zr({b:'CASSA'}),Zr({b:'UOMO'}),Zr({b:'TOLTO'}),Zr({dal:'12:00',al:'10:00'})],D.gruppi_presidio),[],'cassa, stesso reparto, reparto tolto e orario al contrario non valgono');
D=fill(make([Zr()]));D.turni_db.LUCA.reparti_abilitati=['SOPPALCO'];D.entries.LUN[1].e1='09:00';D.gruppi_presidio[1]=g('SOPPALCO',2);a.equal(miss(D,'SOPPALCO'),44,'al massimo una persona vale per due');
D.scheduler_cfg.zone_insieme_v445[0].persone=2;a.equal(miss(D,'SOPPALCO'),20,'con due, finché ci sono entrambe');
console.log('PASS controllo finale: vale chi è abilitato, nei giorni e nelle fasce scelte, una persona sola per la curva');

// spostare chi segue anche un'altra zona: l'effetto si vede
D=fill(make([Zr()]));D.turni_db.ANNA.reparti_abilitati.push('SCARPE');D.gruppi_presidio[0]=g('UOMO',0);const au=W.forState(D),dy=R.day(D,'LUN',au),mv=R.candidates(D,dy,'SCARPE',540,900,au).move.find(x=>x.name==='ANNA');
a.equal(mv.impact,'bad','spostata Anna, il soppalco resta scoperto');
const T=Z.chiCe(W.forState(fill(make([Zr()]))).deptCoverage('LUN'));a.deepEqual(T.map(x=>[x.dal,x.al,x.celle.map(c=>[...c.nomi,...c.anche.map(n=>n+'*')].join('+'))]),[[540,900,['ANNA','ANNA*','EVA','']],[900,1200,['LUCA','','EVA','']]]);
a.match(Z.chiCeHtml(W.forState(D).deptCoverage('LUN'),'u-tab'),/ANNA&nbsp;\*[\s\S]*nessuno/);
console.log('PASS nomi per reparto: una riga per ogni cambio, chi segue due zone con l’asterisco');

// file per Colab e fattibilità
const pay=P.compilePayload(make([Zr({dal:'09:00',persone:2}),Zr({b:'CASSA'})]),{gruppi_presidio:[{nome:'UOMO'},{nome:'SOPPALCO'}]});a.deepEqual(pay.zone_insieme_v445,[{a:'UOMO',b:'SOPPALCO',giorni:[],dal:'09:00',al:'',persone:2}]);
a.ok(!('zone_insieme_v445' in P.compilePayload(make([]),{gruppi_presidio:[{nome:'UOMO'}]})),'elenco vuoto: file uguale a prima');
const L=Z.leggi([Zr(),Zr({a:'SOPPALCO',b:'SCARPE'})],make([]).gruppi_presidio),mn=o=>x=>o[x]||0;
a.deepEqual(['UOMO','SOPPALCO','SCARPE'].map(x=>Z.ridotti(L,'LUN',600,x,mn({UOMO:1,SOPPALCO:1,SCARPE:1}))).reduce((t,x)=>t+x,0),1,'tre zone in fila: una persona può bastare');
a.deepEqual(['UOMO','SOPPALCO'].map(x=>Z.ridotti(Z.leggi([Zr()],make([]).gruppi_presidio),'LUN',600,x,mn({UOMO:1,SOPPALCO:3}))),[0,3]);
console.log('PASS file per Colab e controlli prima del calcolo');
