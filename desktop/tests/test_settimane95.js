'use strict';
// Fase 12 — settimane e stati A–G (weeks95.js), senza browser, solo dati SINTETICI costruiti nel test.
// 1. Date: lunedì, numero ISO, etichette, passaggio dicembre → gennaio (settimana 53 del 2026), ora legale, fuso Europe/Rome.
// 2. Settimana corrente, prossima, proposta automatica (prima futura non validata/pubblicata), elenco con stato.
// 3. Fasi A–G: settimana vuota = A senza criticità bloccanti mostrate; dati mancanti = C; in compilazione = B;
//    orario completo = D o E; validata = F; pubblicata = G.
// 4. Criticità raggruppate per tipo con perché/dove/cosa/verifica e collegamento alla soluzione.
process.env.TZ='Europe/Rome';
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
require(app('hours.js'));const W=require(app('weeks95.js'));

// 1. date
a.equal(W.monday('2026-12-31'),'2026-12-28');a.equal(W.monday('2027-01-03'),'2026-12-28','domenica 3 gennaio appartiene alla settimana del 28 dicembre');
a.equal(W.monday('2027-01-04'),'2027-01-04');a.equal(W.addWeeks('2026-12-28',1),'2027-01-04');a.equal(W.addWeeks('2027-01-04',-1),'2026-12-28');
a.deepEqual(W.isoWeek('2026-12-28'),{year:2026,week:53});a.deepEqual(W.isoWeek('2027-01-04'),{year:2027,week:1});a.deepEqual(W.isoWeek('2026-12-14'),{year:2026,week:51});
a.equal(W.weeksInYear(2026),53);a.equal(W.weeksInYear(2027),52);
a.equal(W.fromIso(2026,53),'2026-12-28');a.equal(W.fromIso(2027,1),'2027-01-04');a.equal(W.fromIso(2027,53),'','la 2027 non ha la settimana 53');a.equal(W.fromIso(2026,51),'2026-12-14');
a.equal(W.label('2026-12-28'),'28 dic 2026 – 3 gen 2027');a.equal(W.label('2026-12-14'),'14–20 dic 2026');a.equal(W.label('2026-11-30'),'30 nov – 6 dic 2026');
a.equal(W.numLabel('2026-12-28'),'Sett. 53/2026');
// ora legale (28 marzo 2027) e ora solare (31 ottobre 2027): niente slittamenti di un giorno
a.equal(W.addWeeks('2027-03-22',1),'2027-03-29');a.equal(W.monday('2027-03-31'),'2027-03-29');a.equal(W.addWeeks('2027-10-25',1),'2027-11-01');
// 53 settimane consecutive: ogni passo è di 7 giorni e sempre un lunedì
{let w='2026-06-01';for(let i=0;i<60;i++){const n=W.addWeeks(w,1);a.equal(W.monday(n),n);a.equal(Math.round((new Date(n+'T12:00')-new Date(w+'T12:00'))/864e5),7);w=n;}}
console.log('PASS date: 28 dic 2026 – 3 gen 2027 = Sett. 53/2026; poi Sett. 1/2027; ora legale e solare senza slittamenti');

// 2. corrente, prossima, proposta, elenco
globalThis.__GOPV_TODAY__='2026-12-31';
a.equal(W.currentWeek(),'2026-12-28');a.equal(W.nextWeek(),'2027-01-04');
const base=()=>({week_start:'2026-12-28',week_status:'bozza',week_status_by_week:{},week_archive:{},turni_db:{},entries:{},scheduler_cfg:{chiuso_gg:{DOM:true}},produttivita:{giorni:[]}});
{const D=base();a.equal(W.proposed(D),'2027-01-04');
 D.week_status_by_week={'2027-01-04':'validata','2027-01-11':'pubblicata'};a.equal(W.proposed(D),'2027-01-18','salta le settimane già validate o pubblicate');
 D.week_archive={'2026-06-01':{entries:{LUN:[{dipendente:'X',e1:'09:00',u1:'13:00'}]}},'2025-06-02':{entries:{}}};
 const L=W.list(D);const ws=L.map(x=>x.w);
 a.ok(ws.includes('2026-06-01'),'settimana con dati entro un anno in elenco');a.ok(!ws.includes('2025-06-02'),'oltre un anno: non in elenco');
 a.deepEqual(ws,[...ws].sort(),'elenco ordinato');a.ok(ws.includes('2026-11-30')&&ws.includes('2027-03-22'),'4 settimane prima e 12 dopo');
 const by=Object.fromEntries(L.map(x=>[x.w,x]));
 a.equal(by['2026-12-28'].current,true);a.equal(by['2026-12-28'].selected,true);a.equal(by['2027-01-04'].next,true);a.equal(by['2027-01-18'].proposed,true);
 a.equal(by['2027-01-04'].phase,'F');a.equal(by['2027-01-11'].phase,'G');a.equal(by['2026-06-01'].phase,'B','orario parziale archiviato: in compilazione');a.equal(by['2027-02-01'].phase,'A');
 a.equal(by['2026-06-01'].past,true);}
console.log('PASS corrente 28 dic, prossima 4 gen, proposta 18 gen (4 e 11 gen già validate/pubblicate); elenco ordinato con fase per settimana');

// 3. fasi
const iss=(code,extra={})=>({code,sev:'blocca',message:code,go:{label:'Apri',fn:'x',args:[]},...extra});
const presidio=[];for(const g of ['LUN','MAR','MER','GIO','VEN','SAB'])for(let h=9;h<20;h++)presidio.push(iss('PRESIDIO_MINIMO',{day:g,time:h+':00',message:`${g} ${h}:00 presidio 0/1`}));
const people=['A','B','C'].map(n=>iss('ORE_CONTRATTUALI',{employee:n}));
const keys=[iss('CHIAVI_APERTURA'),iss('CHIAVI_CHIUSURA')];
const emptyIssues=[...presidio,...people,...keys];// settimana vuota: tutto dipende dai turni mancanti
const model=x=>({issues:[],rows:0,blocking:0,shop:true,headcount:3,sales:0,status:'bozza',...x,blocking:(x.issues||[]).filter(i=>i.sev==='blocca').length});
{const D=base();
 let ph=W.phase(D,model({issues:emptyIssues}));
 a.equal(ph.code,'A');a.equal(ph.early,true);a.equal(ph.blockingShown,0,'settimana vuota: nessuna criticità bloccante mostrata');a.equal(ph.waiting.length,emptyIssues.length,'restano calcolate come controlli in attesa');
 a.equal(ph.groups.length,0);a.ok(ph.waitingGroups.length>=2);a.match(W.waitingHtml(ph),/non sono errori da correggere ora/);
 a.equal(ph.next.fn,'v68ShowDemand','prossima azione: ricavi budget');a.equal(ph.next.t,'Inserisci i ricavi budget');
 console.log(`PASS settimana vuota = A «${ph.label}»: ${emptyIssues.length} controlli in attesa, 0 bloccanti mostrate; prossima azione «${ph.next.t}»`);
 // dato reale anche a settimana vuota: matricola mancante resta visibile (non dipende dai turni)
 ph=W.phase(D,model({issues:[...emptyIssues,iss('MATRICOLA_MANCANTE',{message:'A: matricola'})]}));
 a.equal(ph.code,'A');a.equal(ph.blockingShown,1);a.equal(ph.groups[0].fam,'anagrafica');a.equal(ph.groups[0].tipo,'dati');
 // C: iniziata (ricavi) ma negozio non configurato
 ph=W.phase(D,model({issues:emptyIssues,sales:1000,shop:false}));a.equal(ph.code,'C');a.equal(ph.missing[0].k,'negozio');a.equal(ph.blockingShown,0);
 // B: dati di base presenti
 ph=W.phase(D,model({issues:emptyIssues,sales:1000}));a.equal(ph.code,'B');a.equal(ph.blockingShown,0);
 // B anche con turni parziali (non tutti i giorni): coperture in attesa, errori di scrittura reali
 D.entries={LUN:[{dipendente:'A',e1:'09:00',u1:'13:00'}]};
 ph=W.phase(D,model({issues:[...emptyIssues,iss('FASCIA_INCOMPLETA',{message:'LUN A fascia 2 incompleta'})],rows:1,sales:1000}));
 a.equal(ph.code,'B');a.equal(ph.blockingShown,1,'il turno scritto male è una criticità vera');a.equal(ph.groups[0].fam,'orari');
 // D / E: orario in tutti i giorni di apertura
 D.entries=Object.fromEntries(['LUN','MAR','MER','GIO','VEN','SAB'].map(g=>[g,[{dipendente:'A',e1:'09:00',u1:'15:00'}]]));
 ph=W.phase(D,model({issues:presidio.slice(0,5),rows:6,sales:1000}));a.equal(ph.code,'E');a.equal(ph.early,false);a.equal(ph.blockingShown,5);a.equal(ph.groups.length,1);
 a.equal(ph.groups[0].items.length,5);a.equal(ph.groups[0].extra.fn,'gopvPrepare94');a.match(ph.next.t,/Risolvi 5 criticità bloccanti/);
 ph=W.phase(D,model({issues:[],rows:6,sales:1000}));a.equal(ph.code,'D');a.equal(ph.next.args[0],'controls');
 // importazione Colab della settimana: generato anche con un giorno vuoto
 D.entries.SAB=[];D.last_solver_import_v70={week_start:'2026-12-28'};ph=W.phase(D,model({issues:[],rows:5,sales:1000}));a.equal(ph.code,'D');
 D.last_solver_import_v70={week_start:'2026-12-21'};ph=W.phase(D,model({issues:[],rows:5,sales:1000}));a.equal(ph.code,'B','import di un’altra settimana non conta');
 // F / G
 D.week_status_by_week={'2026-12-28':'validata'};a.equal(W.phase(D,model({rows:6})).code,'F');
 D.week_status_by_week={'2026-12-28':'pubblicata'};a.equal(W.phase(D,model({rows:6})).code,'G');
 D.week_status_by_week={'2026-12-28':'modificata'};D.entries.SAB=[{dipendente:'A',e1:'09:00',u1:'15:00'}];const pm=W.phase(D,model({rows:6,issues:[iss('RIPOSO_11H')]}));a.equal(pm.code,'E');a.equal(pm.modified,true);
 // nessuna settimana scelta
 a.equal(W.phase({...base(),week_start:''},model({})).next.fn,'gopvWeeksOpen');}
console.log('PASS fasi: A vuota · C dati mancanti · B in compilazione (anche turni parziali) · D completo senza bloccanti · E con criticità · F validata · G pubblicata · modificata = da rivalidare');

// 4. gruppi
{const gs=W.groups([...presidio,...people,...keys,iss('MATRICOLA_MANCANTE'),iss('EQUITA_SABATI'),iss('CONTROLLO'),iss('RIGA_DUPLICATA',{sev:'avviso'})]);
 a.deepEqual(gs.map(g=>g.tipo),['tecnico','dati','regole','personale','personale','preferenze','avvisi'],'ordine per tipo');
 const cov=gs.find(g=>g.fam==='copertura');a.equal(cov.items.length,66);a.equal(cov.titolo,'66 fasce con meno persone del minimo richiesto');
 for(const g of gs){for(const k of ['titolo','perche','dove','cosa','verifica'])a.ok(String(g[k]||'').length>10,g.fam+' '+k);a.ok(g.go&&g.go.fn,'collegamento alla soluzione '+g.fam);}
 const h=W.groupsHtml(gs);a.equal((h.match(/data-w95-grp=/g)||[]).length,gs.length);
 for(const t of ['Problema','Perché','Dati interessati','Dove intervenire','Cosa modificare','Come verificare'])a.ok(h.includes(`<dt>${t}</dt>`),t);
 a.match(h,/Altri 58 casi dello stesso tipo/);a.ok(!/Vedi il messaggio/.test(h));}
console.log('PASS criticità per tipo: 66 fasce di presidio = 1 gruppo; ogni gruppo con problema, perché, dati, dove, cosa, verifica e «Correggi»');
