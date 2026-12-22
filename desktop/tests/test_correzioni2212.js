'use strict';
// D-401/D-402 (verifica 22/12 su 43022c3): arrotondamento sulla settimana, ore dovute da una sola regola, fasi coerenti con
// «Prepara», Sostituzione con attività rinviabili e direzione in copertura, confronto prima/dopo. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const S=require(app('sostituzioni100.js')),C=require(app('curva100.js')),F=require(app('flusso100.js')),K=require(app('confronto402.js')),R=global.GOPVRisorse;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];

// 1) arrotondamento: 7 giorni con lo stesso resto (+0,4) perdevano 2,8 h la settimana
const items=DAYS.flatMap(g=>[0,1,2,3].map(i=>({key:g+i,day:g,value:3.1,duration:1,lo:1,hi:9})));
const r=C.roundByDay(items),err=l=>l.reduce((t,x)=>t+(r[x.key]-x.value)*x.duration,0);
a.ok(Math.abs(err(items))<=0.5+1e-9,'settimana entro mezza fascia: '+err(items));
for(const g of DAYS)a.ok(Math.abs(err(items.filter(x=>x.day===g)))<=1+1e-9,g);
a.ok(items.every(x=>r[x.key]===3||r[x.key]===4),'mai oltre l’intero sopra o sotto');
const chiuso=items.map(x=>({...x,hi:3})),r1=C.roundByDay(chiuso);a.ok(chiuso.every(x=>r1[x.key]===3),'con le persone al massimo lo scarto resta, nessun limite superato');
console.log('PASS arrotondamento: totale della settimana conservato, ogni giorno entro una fascia, minimi e massimi rispettati');

// 2) ore dovute: una regola sola
const due=GOPVHours.dueOf;a.equal(due({fte:40,escluso_presidio:true},undefined,0),40,'direttore escluso dal presidio: ore dovute = contratto');
a.equal(due({fte:40,escluso_pianificazione:true},undefined,12),12);a.equal(due({fte:40,gruppo_presidio:'regia'},undefined,0),0);a.equal(due({fte:40},{dovute_h:32,target:30},0),32);
console.log('PASS ore dovute: direttore compreso, esclusi dalla pianificazione no');

// 3) fasi: con mancanze da decidere la settimana resta in «Prepara» anche se c’è già un turno
const E={entries:{LUN:[{dipendente:'A',e1:'09:00',u1:'13:00'}]}};
a.equal(F.current(E,{code:'B'},{go:false}),'prepara');a.equal(F.current(E,{code:'B'},{go:true}),'correggi');a.equal(F.current(E,{code:'B'}),'correggi');a.equal(F.current(E,{code:'E'},{go:false}),'correggi');
console.log('PASS fasi: «Prepara» non è fatta finché ci sono mancanze da decidere');

// 4) sostituzione
const W='2027-03-01';
function state(){const entries={};DAYS.forEach(g=>entries[g]=[]);const row=(n,e1,u1,x)=>({dipendente:n,e1,u1,e2:'',u2:'',_grp:'VENDITA',dept:'VENDITA',...x});
 entries.LUN=[row('Bruno','09:00','15:00'),row('Carla','','',{causale:'MALATTIA'}),row('Dora','09:00','15:00',{_grp:'DIREZIONE',dept:'DIREZIONE'})];
 const db=(n,x)=>({fte:30,giorni_lav_contratto:5,riposi_min:1,matricola:n,gruppo_presidio:'VENDITA',chiavi_apertura:true,chiavi_chiusura:true,...x});
 return {week_start:W,turni_db:{Bruno:db('Bruno'),Carla:db('Carla'),Dora:db('Dora',{gruppo_presidio:'DIREZIONE',escluso_presidio:true})},entries,gruppi_presidio:[{nome:'VENDITA'},{nome:'DIREZIONE',vincolo_min_attivo:false},{nome:'CASSA',solo_cassa:true,vincolo_min_attivo:false}],
  scheduler_cfg:{gran_slot:15,apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'15:00'])),chiuso_gg:{MER:true,GIO:true,VEN:true,SAB:true,DOM:true},
   presidio_min_default:1,chiusura_policy:'riposo_tutti',rules_v61:{vincoli:{ore_contrattuali:'soft'},limiti:{max_ore_giorno:10,min_ore_turno:3,apertura_min_chiavi:1,chiusura_min_chiavi:1}}}};}
const lost={segs:[{a:540,b:660}],attivita:[],reparto:'VENDITA'},opt={oggi:'2027-02-20'};
function withAct(x){const D=state(),q=R.upsert(D,R.blank({nome:'Riordino',persone:{...R.blank().persone,tutti:true},ricorrenza:{tipo:'giorni',giorni:['LUN']},...x}));a.ok(q.ok,JSON.stringify(q.errors));
 // Elio 11–15: spostare l’attività dopo le 11 non apre un altro buco
 D.turni_db.Elio={...D.turni_db.Bruno,matricola:'Elio'};D.entries.LUN.push({dipendente:'Elio',e1:'11:00',u1:'15:00',e2:'',u2:'',_grp:'VENDITA',dept:'VENDITA'});
 D.entries.LUN[0].attivita=[{id:q.id,da:'09:00',a:'11:00'}];return {D,id:q.id};}
{// attività flessibile obbligatoria: si sposta nello stesso giorno
 const {D,id}=withAct({modalita:'fascia',ora_da:'09:00',ora_a:'15:00',durata_min:120,obbligatoria:true});const snap=JSON.stringify(D);
 const p=S.propose(D,'Carla','LUN',lost,opt);a.equal(JSON.stringify(D),snap,'nessuna scrittura');const q=p.proposte.find(x=>x.tipo==='attivita');
 a.ok(q,JSON.stringify([p.proposte,p.scartate]));a.equal(q.nome,'Bruno');a.deepEqual(q.att.verso,{giorno:'LUN',da:'11:00',a:'13:00'});a.equal(q.ore_aggiuntive,0);a.ok(q.recuperati>0);
 a.match(q.conseguenze[0],/Bruno torna in reparto 09:00–11:00: «Riordino» si sposta alle 11:00–13:00/);
 S.apply(D,q);const b=D.entries.LUN[0];a.deepEqual(b.attivita,[{id,da:'11:00',a:'13:00'}]);a.equal(b.e1+b.u1,'09:0015:00','turno invariato');}
{// orario fisso e obbligatoria: mai toccata
 const {D}=withAct({modalita:'fissa',ora_da:'09:00',ora_a:'11:00',obbligatoria:true});a.equal(S.propose(D,'Carla','LUN',lost,opt).proposte.filter(x=>x.tipo==='attivita').length,0,'attività obbligatoria a orario fisso non proposta');}
{// facoltativa a orario fisso: si può saltare, detto chiaramente
 const {D}=withAct({modalita:'fissa',ora_da:'09:00',ora_a:'11:00',obbligatoria:false});const q=S.propose(D,'Carla','LUN',lost,opt).proposte.find(x=>x.tipo==='attivita');
 a.ok(q);a.equal(q.att.verso,null);a.match(q.conseguenze[0],/non si fa \(facoltativa\): da riprogrammare/);S.apply(D,q);a.equal(D.entries.LUN[0].attivita,undefined);}
{// monte ore della settimana: se quel giorno non c’è posto, si sposta su un altro giorno di lavoro della persona
 const {D,id}=withAct({modalita:'monte_settimana',monte_min:120,ricorrenza:{tipo:'giorni',giorni:DAYS},obbligatoria:true});D.entries.MAR=[{dipendente:'Bruno',e1:'09:00',u1:'15:00',e2:'',u2:'',_grp:'VENDITA'},{dipendente:'Elio',e1:'09:00',u1:'15:00',e2:'',u2:'',_grp:'VENDITA'}];
 const q=S.propose(D,'Carla','LUN',{segs:[{a:540,b:900}],attivita:[],reparto:'VENDITA'},opt).proposte.find(x=>x.tipo==='attivita');a.ok(q);a.equal(q.att.verso.giorno,'MAR');S.apply(D,q);a.deepEqual(D.entries.MAR[0].attivita,[{id,da:'09:00',a:'11:00'}]);}
console.log('PASS sostituzione, attività: spostata nel giorno o nella settimana, saltata solo se facoltativa, obbligatoria a orario fisso mai');
{// direttrice in turno, fuori dal presidio: può coprire solo come decisione, contata dal controllo finale
 const D=state();D.entries.LUN=D.entries.LUN.filter(x=>x.dipendente!=='Bruno');const before=S.shortage(D,'LUN').store;a.equal(before,360,'la direttrice da sola non conta nel presidio');
 const p=S.propose(D,'Carla','LUN',{segs:[{a:540,b:900}],attivita:[],reparto:'VENDITA'},opt),q=p.proposte.find(x=>x.nome==='Dora'&&x.tipo==='copertura');a.ok(q,JSON.stringify([p.proposte,p.scartate]));
 a.equal(q.ore_aggiuntive,0);a.equal(q.scoperto_dopo,0);a.ok(q.conseguenze.some(x=>/fuori dal presidio: conta solo per questa decisione, in VENDITA/.test(x)),q.conseguenze.join('|'));
 a.ok(p.proposte.findIndex(x=>x.dir)>p.proposte.findIndex(x=>x.nome==='Bruno'),'a parità di copertura prima i colleghi del presidio');
 S.apply(D,q);a.equal(S.shortage(D,'LUN').store,0);const au=GOPVWeekAudit.forState(D).auditSchedule();a.deepEqual(au.errors.filter(x=>/COPERTURA_NON|COMPETENZA/.test(x.code)),[]);
 const f=D.coperture_forzate_v92[W];a.equal(f.length,1);a.deepEqual([f[0].nome,f[0].giorno,f[0].dal,f[0].al,f[0].reparto],['Dora','LUN','09:00','15:00','VENDITA']);
 a.equal(D.entries.LUN.find(x=>x.dipendente==='Dora').u1,'15:00');}
{// in cassa solo se abilitata
 const D=state();D.entries.LUN=D.entries.LUN.filter(x=>x.dipendente!=='Bruno');const p=S.propose(D,'Carla','LUN',{segs:[{a:540,b:900}],attivita:[],reparto:'CASSA'},opt);
 a.ok(!p.proposte.some(x=>x.nome==='Dora'&&x.reparto_forza==='CASSA'));}
console.log('PASS sostituzione, direzione: copertura registrata come decisione, contata dal controllo finale, cassa solo se abilitata');
{// EV-24 «migliora la copertura» resta senza direzione e senza attività
 const D=state();const o=S.optimize(D,'LUN',{a:540,b:900});a.ok(!(o.passi||[]).some(x=>x.nome==='Dora'));}

// 5) confronto prima/dopo
{const D=state(),b=K.measure(D,'Bruno','LUN');D.entries.LUN[0].u1='12:00';const d=K.diff(b,K.measure(D,'Bruno','LUN'));
 a.deepEqual(d.cella,['09:00–15:00','09:00–12:00']);a.deepEqual(d.ore,[6,3]);a.equal(d.dovute>0,true);a.deepEqual(d.negozio,[0,180]);a.ok(d.cambiato);
 const s=K.diff(b,b);a.equal(s.cambiato,false,'nessun cambiamento, nessun confronto');}
console.log('PASS confronto prima/dopo: cella, ore della settimana, presidio del giorno');
