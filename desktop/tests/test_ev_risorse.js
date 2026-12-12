'use strict';
// EV-03, EV-05…EV-11 (mandato Marco 12/12): modello unico del tempo e attività operative. Dati sintetici.
// Test specifici del mandato coperti qui: 1 (600/552/468), 2 (3 h × 3 = 9 h-p), 3 (obbligatorio in ferie), 4 (responsabile
// contato una volta), 11 (singola ricorrenza), 12 (serie futura senza toccare lo storico), 15 (presidio senza chi è in
// attività esclusa), 16 (nessuna doppia sottrazione) + esempio di Mario + nessun cambiamento senza attività.
const a=require('node:assert/strict');
const R=require('../app/risorse100');
const audit=require('../app/week-audit83');
const DAYS=R.DAYS,W='2026-12-07';
const run=s=>audit.forState(s).auditSchedule();
const codes=r=>[...new Set(r.errors.map(e=>e.code))].sort();
function store(){const db=n=>({fte:40,giorni_lav_contratto:5,matricola:n,chiavi_apertura:true,chiavi_chiusura:true,gruppo_presidio:'CALZATURE'});
 const S={week_start:W,turni_db:{MARIO:db('1'),LUCA:db('2'),SARA:db('3'),PAOLO:db('4')},entries:Object.fromEntries(DAYS.map(g=>[g,[]])),
  gruppi_presidio:[{nome:'CALZATURE'},{nome:'CASSA',solo_cassa:true}],
  scheduler_cfg:{apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'21:00'])),chiuso_gg:{DOM:true},presidio_min_default:1,chiusura_policy:'riposo_tutti',
   rules_v61:{vincoli:{ore_contrattuali:'off',riposi_minimi:'off'},limiti:{apertura_min_chiavi:0,chiusura_min_chiavi:0}}}};
 return S;}
// ---------- esempio di Mario: 07–15, 07–10 scarico, 10–15 Calzature ----------
{const S=store();R.upsert(S,R.blank({id:'att-001',nome:'Scarico merce',modalita:'fissa',ora_da:'07:00',ora_a:'10:00',persone_min:1,persone_desiderate:1,persone_max:3,ricorrenza:{tipo:'giorni',giorni:['MAR']}}));
 S.entries.MAR=[{dipendente:'MARIO',e1:'07:00',u1:'15:00',attivita:[{id:'att-001',da:'07:00',a:'10:00'}]}];
 const segs=[{a:420,b:900}],d=R.personDay(S,S.entries.MAR[0],segs,15);
 a.deepEqual([d.lavorate,d.operative,d.vendita],[480,180,300],'8 h lavorate, 3 h operative, 5 h vendita');
 a.equal(R.slotRole(S,S.entries.MAR[0],R.pt('08:00')).vendita,false);a.equal(R.slotRole(S,S.entries.MAR[0],R.pt('08:00')).cassa,false);
 a.equal(R.slotRole(S,S.entries.MAR[0],R.pt('11:00')).vendita,true);
 const r=run(S);a.ok(!r.errors.some(e=>e.code==='FUORI_APERTURA'),'07–09 ammesso: coperto dallo scarico (attività fuori orario)');
 const cov=audit.forState(S).deptCoverage('MAR'),cal=cov.groups.find(g=>g.name==='CALZATURE');
 a.ok(cal,'reparto Calzature nella copertura');
 // senza attività lo stesso turno è fuori apertura
 const S2=store();S2.entries.MAR=[{dipendente:'MARIO',e1:'07:00',u1:'15:00'}];a.ok(run(S2).errors.some(e=>e.code==='FUORI_APERTURA'));
 console.log('PASS esempio Mario: 8 h lavorate = 3 h scarico + 5 h vendita; 0 h in cassa durante lo scarico; scarico prima dell’apertura ammesso');}
// ---------- presidio: chi è in attività esclusa non conta (test 15) ----------
{const S=store();R.upsert(S,R.blank({id:'att-001',nome:'Scarico merce',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',persone_min:1,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['LUN']}}));
 S.entries.LUN=[{dipendente:'MARIO',e1:'09:00',u1:'13:00',attivita:[{id:'att-001',da:'09:00',a:'12:00'}]},{dipendente:'LUCA',e1:'13:00',u1:'17:00'}];
 S.scheduler_cfg.chiusura_gg.LUN='17:00';
 const r=run(S),pm=r.errors.filter(e=>e.code==='PRESIDIO_MINIMO'&&e.day==='LUN');a.equal(pm.length,12,'09–12 scoperto: Mario è allo scarico (12 fasce da 15 min)');
 a.equal(pm[0].time,'09:00');
 // riassortimento in vendita: comportamento configurabile → conta
 S.attivita_v100.catalogo[0].presidio_vendita=true;a.equal(run(S).errors.filter(e=>e.code==='PRESIDIO_MINIMO'&&e.day==='LUN').length,0,'attività configurata «in vendita» conta nel presidio');
 console.log('PASS presidio: persona in attività esclusa dalla vendita non conta (12 fasce scoperte); attività «in vendita» conta');}
// ---------- ore-persona (test 2) e bilancio 600 → 552 → 468 (test 1, 16) ----------
{const S=store();S.week_start=W;
 const fix=R.blank({id:'att-001',nome:'Scarico',modalita:'fissa',ora_da:'07:00',ora_a:'10:00',persone_min:3,persone_desiderate:3,persone_max:3,ricorrenza:{tipo:'giorni',giorni:['MAR']}});
 R.upsert(S,fix);const o=R.occurrences(S,W).filter(x=>x.id==='att-001');a.equal(o.length,1);a.equal(o[0].durata_min,180);a.equal(o[0].ore_persona_min,540,'3 h × 3 persone = 9 ore-persona');
 // bilancio: 15 persone × 40 h = 600; ferie 40 h; permessi 8 h; scarico 18 h, web 36 h, visual 12 h, formazione 8 h, amministrative 10 h
 const due={};for(let i=0;i<15;i++)due['P'+i]={contratto_h:40,assenze_h:i===0?40:0,permessi_h:i===1?8:0,formazione_h:0,chiusure_h:0};
 const T=R.blank;const B=new Map([['sc',['Scarico',360,3,'giorni',['MAR','GIO']]]]);void B;
 const S3=store();
 R.upsert(S3,T({id:'s',nome:'Scarico',modalita:'fissa',ora_da:'07:00',ora_a:'10:00',persone_min:3,persone_desiderate:3,persone_max:3,ricorrenza:{tipo:'giorni',giorni:['MAR','GIO']}}));// 2 × 9 = 18
 R.upsert(S3,T({id:'w',nome:'Web',modalita:'monte_settimana',monte_min:36*60,ricorrenza:{tipo:'giornaliera'}}));// 36
 R.upsert(S3,T({id:'v',nome:'Visual',modalita:'fascia',ora_da:'08:00',ora_a:'13:00',durata_min:120,persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['LUN','MER','VEN']}}));// 3 × 4 = 12
 R.upsert(S3,T({id:'f',nome:'Formazione',modalita:'fissa',ora_da:'09:00',ora_a:'13:00',persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'date',date:['2026-12-09']}}));// 8
 R.upsert(S3,T({id:'m',nome:'Amministrative',modalita:'monte_giorno',monte_min:120,ricorrenza:{tipo:'giorni',giorni:['LUN','MAR','MER','GIO','VEN']}}));// 5 × 2 = 10
 R.upsert(S3,T({id:'r',nome:'Riassortimento',modalita:'monte_giorno',monte_min:240,presidio_vendita:true,ricorrenza:{tipo:'giornaliera'}}));// in vendita: non sottrae
 const occ=R.occurrences(S3,W,g=>g==='DOM'?null:{a:540,b:1260});const bal=R.balance(S3,{due,occ});
 a.equal(bal.contrattuali,600);a.equal(bal.lavorabili,552,'600 − 40 ferie − 8 permessi');a.equal(bal.operative,84);a.equal(bal.commerciali,468,'552 − 84 = 468');
 a.equal(bal.per_attivita.find(x=>x.id==='r').vendita,true,'attività in vendita elencata ma non sottratta');
 // nessuna doppia sottrazione: formazione registrata come assenza esce dalle lavorabili e NON è anche un'attività
 const due2=JSON.parse(JSON.stringify(due));due2.P2.formazione_h=8;const S4=JSON.parse(JSON.stringify(S3));S4.attivita_v100.catalogo=S4.attivita_v100.catalogo.filter(x=>x.id!=='f');
 const b2=R.balance(S4,{due:due2,occ:R.occurrences(S4,W,g=>g==='DOM'?null:{a:540,b:1260})});a.equal(b2.lavorabili,544);a.equal(b2.commerciali,468,'stesso risultato: la formazione si toglie una volta sola');
 console.log('PASS ore-persona (3 h × 3 = 9) e bilancio 600 → 552 → 468, attività «in vendita» non sottratta, formazione mai sottratta due volte');}
// ---------- obbligatorio in ferie (test 3) e responsabile contato una volta (test 4) ----------
{const S=store();S.turni_db.MARIO.competenze=['MAGAZZINO'];
 R.upsert(S,R.blank({id:'att-001',nome:'Scarico',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',persone_min:3,persone_desiderate:3,persone_max:3,responsabili_min:1,
  persone:{obbligatorie:['MARIO'],preferenziali:[],abilitate:['LUCA','SARA','PAOLO','MARIO'],escluse:[],responsabili:['MARIO']},ricorrenza:{tipo:'giorni',giorni:['MAR']}}));
 const act=x=>({attivita:[{id:'att-001',da:'09:00',a:'12:00'}],...x});
 S.entries.MAR=[act({dipendente:'MARIO',e1:'09:00',u1:'13:00'}),act({dipendente:'LUCA',e1:'09:00',u1:'13:00'}),act({dipendente:'SARA',e1:'09:00',u1:'13:00'}),{dipendente:'PAOLO',e1:'09:00',u1:'13:00'}];
 let r=run(S);a.deepEqual(codes(r).filter(c=>c.startsWith('ATTIVITA')),[],'Mario obbligatorio e responsabile insieme: 3 persone bastano (non conta 4)');
 // Mario in ferie: incompatibilità con sostituti proposti, nessuna sostituzione automatica
 S.entries.MAR[0]={dipendente:'MARIO',causale:'FERIE'};
 r=run(S);const ob=r.errors.find(e=>e.code==='ATTIVITA_OBBLIGATORIO_ASSENTE');a.ok(ob,'obbligatorio assente segnalato');a.match(ob.message,/assente \(ferie\)/);
 a.ok(ob.sostituti.includes('PAOLO'),'propone sostituti abilitati');a.ok(r.errors.some(e=>e.code==='ATTIVITA_RESPONSABILE_MANCANTE'),'manca il responsabile');
 a.ok(r.errors.some(e=>e.code==='ATTIVITA_PERSONE_MANCANTI'),'2/3 persone');
 a.equal(S.entries.MAR.filter(x=>x.attivita).length,2,'nessuna assegnazione fatta dal controllo');
 // persona esclusa assegnata
 S.attivita_v100.catalogo[0].persone.escluse=['PAOLO'];S.entries.MAR[3]=act({dipendente:'PAOLO',e1:'09:00',u1:'13:00'});
 a.ok(run(S).errors.some(e=>e.code==='ATTIVITA_PERSONA_ESCLUSA'));
 console.log('PASS obbligatorio in ferie: errore con sostituti proposti, nessuna sostituzione automatica; responsabile obbligatorio contato una volta');}
// ---------- ricorrenze: singola eccezione (test 11), serie futura (test 12), nessuna duplicazione ----------
{const S=store();R.upsert(S,R.blank({id:'att-001',nome:'Visual',modalita:'fissa',ora_da:'09:00',ora_a:'11:00',ricorrenza:{tipo:'giorni',giorni:['LUN']}}));
 const op=g=>g==='DOM'?null:{a:540,b:1260};const L=w=>R.occurrences(S,w,op).filter(o=>o.id==='att-001');
 a.equal(L('2026-12-07').length,1);a.equal(L('2026-12-07').length,1,'ricalcolo = stesso numero (nessuna duplicazione)');
 R.setException(S,'att-001',{data:'2026-12-14',tipo:'sposta',nuova_data:'2026-12-16',ora_da:'10:00',ora_a:'12:00'});
 const m=L('2026-12-14');a.equal(m.length,1);a.equal(m[0].giorno,'MER');a.equal(R.hh(m[0].da),'10:00','spostata la sola ricorrenza del 14/12');
 a.equal(L('2026-12-21')[0].giorno,'LUN','le altre restano');
 R.setException(S,'att-001',{data:'2026-12-21',tipo:'annulla'});a.equal(L('2026-12-21').length,0);
 // serie futura dal 04/01/2027: due ore in più; le settimane prima (anche consuntivate) restano come erano
 a.equal(R.changeSeriesFrom(S,'att-001','2027-01-04',{ora_a:'13:00'}).ok,true);
 a.equal(R.hh(L('2026-12-28')[0].a),'11:00','prima della data: invariata');a.equal(R.hh(L('2027-01-04')[0].a),'13:00','dalla data: nuova');
 // ogni 2 settimane e mensile
 R.upsert(S,R.blank({id:'att-002',nome:'Inventario',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',ricorrenza:{tipo:'ogni_n_settimane',giorni:['MAR'],ogni_n:2,inizio:'2026-12-08'}}));
 const two=['2026-12-07','2026-12-14','2026-12-21','2026-12-28'].map(w=>R.occurrences(S,w,op).filter(o=>o.id==='att-002').length);a.deepEqual(two,[1,0,1,0]);
 R.upsert(S,R.blank({id:'att-003',nome:'Formazione',modalita:'fissa',ora_da:'09:00',ora_a:'12:00',ricorrenza:{tipo:'mensile',giorno_mese:15}}));
 a.equal(R.occurrences(S,'2026-12-14',op).filter(o=>o.id==='att-003')[0].data,'2026-12-15');
 // sospesa: nessuna occorrenza; eliminazione di un'attività usata rifiutata (va archiviata)
 R.setState(S,'att-002','sospesa');a.equal(R.occurrences(S,'2026-12-07',op).filter(o=>o.id==='att-002').length,0);
 S.week_archive={'2026-11-30':{entries:{LUN:[{dipendente:'MARIO',e1:'09:00',u1:'13:00',attivita:[{id:'att-001',da:'09:00',a:'11:00'}]}]}}};
 a.equal(R.remove(S,'att-001').ok,false,'usata nello storico: non si elimina');a.equal(R.remove(S,'att-003').ok,true);
 a.equal(R.duplicate(S,'att-001').item.nome,'Visual (copia)');
 a.deepEqual(R.validate(R.blank({nome:'X',persone_min:3,persone_desiderate:2})).length>0,true,'minimo > desiderato rifiutato');
 console.log('PASS ricorrenze: singola spostata/annullata, serie futura senza toccare le settimane prima, ogni 2 settimane, mensile, sospesa, nessuna duplicazione; elimina solo se mai usata');}
// ---------- giorno di chiusura e attività fuori orario non autorizzata ----------
{const S=store();R.upsert(S,R.blank({id:'att-001',nome:'Inventario',modalita:'fissa',ora_da:'09:00',ora_a:'13:00',giorno_chiuso:true,ricorrenza:{tipo:'date',date:['2026-12-13']}}));
 S.entries.DOM=[{dipendente:'MARIO',e1:'09:00',u1:'13:00',attivita:[{id:'att-001',da:'09:00',a:'13:00'}]}];
 a.ok(!run(S).errors.some(e=>e.code==='TURNO_GIORNO_CHIUSO'),'domenica chiusa: inventario autorizzato');
 S.attivita_v100.catalogo[0].giorno_chiuso=false;a.ok(run(S).errors.some(e=>e.code==='TURNO_GIORNO_CHIUSO'),'non autorizzato: errore');
 const S2=store();R.upsert(S2,R.blank({id:'att-001',nome:'Allestimento',modalita:'fissa',ora_da:'21:00',ora_a:'23:00',fuori_orario:false,ricorrenza:{tipo:'giorni',giorni:['LUN']}}));
 S2.entries.LUN=[{dipendente:'MARIO',e1:'15:00',u1:'23:00',attivita:[{id:'att-001',da:'21:00',a:'23:00'}]}];a.ok(run(S2).errors.some(e=>e.code==='FUORI_APERTURA'),'fuori orario non autorizzato');
 S2.attivita_v100.catalogo[0].fuori_orario=true;a.ok(!run(S2).errors.some(e=>e.code==='FUORI_APERTURA'),'dopo la chiusura autorizzato');
 S2.entries.LUN[0].attivita=[{id:'att-001',da:'20:00',a:'23:30'}];a.ok(run(S2).errors.some(e=>e.code==='ATTIVITA_FUORI_TURNO'),'attività oltre il turno');
 console.log('PASS orario operativo ≠ commerciale: attività dopo la chiusura e in giorno chiuso solo se autorizzate; attività oltre il turno segnalata');}
// ---------- senza attività nessun risultato cambia ----------
{const S=store();S.entries.LUN=[{dipendente:'MARIO',e1:'09:00',u1:'17:00'},{dipendente:'LUCA',e1:'13:00',u1:'21:00'}];S.entries.MAR=[{dipendente:'MARIO',e1:'07:00',u1:'12:00'}];
 const strip=r=>JSON.stringify({ok:r.ok,e:r.errors,w:r.warnings,d:Object.fromEntries(Object.entries(r.due).map(([k,v])=>[k,{planned:v.planned,target:v.target}]))});
 const base=strip(run(S));const S2=JSON.parse(JSON.stringify(S));S2.attivita_v100={catalogo:[],rev:0};a.equal(strip(run(S2)),base,'catalogo vuoto: identico');
 const S3=JSON.parse(JSON.stringify(S));R.upsert(S3,R.blank({id:'att-009',nome:'Mai usata',modalita:'fissa',ora_da:'09:00',ora_a:'10:00',stato:'archiviata'}));a.equal(strip(run(S3)),base,'solo attività archiviate: identico');
 console.log('PASS senza attività (o solo archiviate) il controllo finale dà esattamente lo stesso risultato');}
