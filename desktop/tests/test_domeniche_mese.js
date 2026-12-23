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
D.entries.DOM=[rest];a.throws(()=>eq.applyToPayload(payload()),/oltre il massimo di 2 nel mese/);
D.entries.DOM=[{dipendente:n,causale:'FERIE'}];a.equal(eq.applyToPayload(payload()).dipendenti[0].domenica_lavoro_per_limite,false);
a.ok(!audit.forState(D).auditSchedule().errors.some(x=>x.code==='DOMENICHE_RIPOSO_MESE'));
D.entries.DOM=[work];a.ok(!audit.forState(D).auditSchedule().errors.some(x=>x.code==='DOMENICHE_RIPOSO_MESE'));
console.log('PASS mese civile, cambio anno, riposo futuro, ferie, bozza vuota, export e validazione');

// Una domanda commerciale alta non è un minimo; l'unico titolare di chiavi non va proposto.
delete global.D;// collaudo 95.0.0: si propone solo a chi ha un motivo nello storico (ha lavorato più della media)
const hist=(names)=>({'2027-01-04':{dipendenti:Object.fromEntries(names.map(([nm,dom])=>[nm,{giorni:5,domeniche:dom}]))}});
global.D={week_start:W,turni_db:{},rotazioni_history:hist([['Chiavi',0],['Collega',1],['Terzo',1],['Quarto',0]])};
{const noHist={week_start:W,config:{apertura_min:540,chiusura_min:780,presidio_min_default:1},dipendenti:[{nome:'Nuovo1',fte:24},{nome:'Nuovo2',fte:24},{nome:'Nuovo3',fte:24}],presidio:{}};
 a.deepEqual(eq.proposals(noHist,{days:['DOM','SAB']}).map(x=>x.nome),[],'senza storico nessuna proposta');
 a.deepEqual(eq.proposals({...noHist,dipendenti:[{nome:'Quarto',fte:24},{nome:'Collega',fte:24}]},{days:['DOM']}).map(x=>x.nome),['Collega'],'solo chi ha lavorato più della media');
 console.log('PASS senza storico nessuna proposta di riposo; con storico solo chi ha lavorato più della media (collaudo 95.0.0)');}
const sunday={week_start:W,config:{apertura_min:540,chiusura_min:780,presidio_min_default:1,chiusura_min_chiavi:1},
 dipendenti:[{nome:'Chiavi',fte:24,chiavi_apertura:true,chiavi_chiusura:true},{nome:'Collega',fte:24}],
 presidio:{DOM:{'09:00':8,'10:00':8,'11:00':8,'12:00':8}}};
a.deepEqual(eq.proposals(sunday,{days:['DOM']}).map(x=>x.nome),['Collega']);
console.log('PASS domenica proposta solo al collega, senza lasciare scoperta la chiusura');
// EV-18 (D-73 invariata): indice di precedenza solo informativo, ordinato per debito di domeniche; nessuna scrittura.
{const before=JSON.stringify(global.D);
 const pr=eq.priority({week_start:W,config:{apertura_min:540,chiusura_min:780,presidio_min_default:1},dipendenti:['Chiavi','Collega','Terzo','Quarto'].map(nome=>({nome,fte:24})),presidio:{}},'DOM');
 a.deepEqual(pr.map(x=>x.nome),['Collega','Terzo','Chiavi','Quarto'],'prima chi ha lavorato più domeniche');
 a.deepEqual(pr.map(x=>x.pos),[1,2,3,4]);a.equal(pr[0].motivo,true);a.equal(pr[2].motivo,false);a.match(pr[0].spiegazione,/0\/2 domeniche di riposo nel mese.*ha lavorato 1 domeniche su 1/);
 a.equal(JSON.stringify(global.D),before,'nessuna modifica ai dati');
 console.log('PASS EV-18 precedenza domenica libera: ordine per debito, spiegazione, nessuna scrittura');}

// Una mancanza della domenica già presente e non aggravata (nessuno ha le chiavi di apertura) non blocca la
// domenica libera di chi non c'entra; un riposo che la aggrava resta escluso.
const pre={...sunday,config:{...sunday.config,apertura_min_chiavi:1},presidio:{},
 dipendenti:[{nome:'Chiavi',fte:24,chiavi_chiusura:true},{nome:'Collega',fte:24},{nome:'Terzo',fte:24}]};
const F=globalThis.GOPV92Feasibility;
a.ok(F.analyze(pre).problemi.some(x=>x.giorno==='DOM'),'scenario: problema della domenica già presente');
const names=eq.proposals(pre,{days:['DOM']}).map(x=>x.nome);
a.ok(names.length>=1&&!names.includes('Chiavi'),'proposte: '+names);
console.log('PASS domenica con un problema già presente e non legato al riposo: proposta a',names.join(', '));

// D-65: «Prepara la settimana» spiega quando la domenica obbligatoria (2 riposi già nel mese) non è pianificabile.
{
 const cfgB={apertura_min:540,chiusura_min:1200,presidio_min_default:0};
 const emp=(x={})=>({nome:'Obbligata',fte:24,domenica_lavoro_per_limite:true,...x});
 const prob=p=>F.analyze(p).problemi.filter(x=>x.tipo==='Domenica obbligatoria non pianificabile');
 const base={week_start:W,config:cfgB,dipendenti:[emp()]};
 a.equal(prob(base).length,0,'domenica libera da altri vincoli: nessun problema');
 const p1=prob({...base,dipendenti:[emp({fasce_orarie_indisp:{DOM:[{dal:'09:00',al:'19:00'}]}})]});
 a.equal(p1.length,1);a.match(p1[0].perche,/2 domeniche di riposo.*disponibile solo/);a.equal(p1[0].persona,'Obbligata');
 a.equal(prob({...base,dipendenti:[emp({off_days_fissi:['DOM']})]}).length,0,'giorno libero fisso: il motore non la impone');
 console.log('PASS domenica obbligatoria non pianificabile segnalata con persona e causa:',p1[0].perche);
 // registro mensile: con giorno libero fisso la domenica non è un riposo scelto
 global.D={week_start:W,turni_db:{[n]:{fte:20,off_days_fissi:['DOM']}},week_archive:{'2027-01-04':archived(rest),'2027-01-18':archived(rest)},entries:{LUN:[work],DOM:[]}};
 a.deepEqual(audit.sundayLedger(D,n,W).dates,[]);a.equal(eq.applyToPayload(payload()).dipendenti[0].domenica_lavoro_per_limite,false);
 console.log('PASS giorno libero fisso la domenica: non conta tra i riposi del mese');
}
