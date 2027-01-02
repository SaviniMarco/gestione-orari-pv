'use strict';
// D-408 / D-409 / D-410 (Marco 23/12): regole modificabili, spezzati, avviso «regola cambiata dopo il calcolo». Dati sintetici.
const a=require('node:assert/strict');
const L=require('../app/limiti408.js'),W=require('../app/week-audit83.js'),R=require('../app/regole410.js'),I=require('../app/indisp390.js');
const V='scheduler_cfg.rules_v61.vincoli.',N='scheduler_cfg.rules_v61.limiti.',DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];

function make(vincoli={},limiti={},v408=1){return {week_start:'2027-03-01',week_status:'bozza',week_status_by_week:{},gruppi_presidio:[{nome:'V'}],ferie_annuali:{},
 turni_db:{A:{gruppo_presidio:'V',fte:40,giorni_lav_contratto:5}},entries:Object.fromEntries(DAYS.map(g=>[g,[]])),
 scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{},rules_v61:{meta:v408?{v408:1}:{},vincoli:{chiavi_apertura:'off',chiavi_chiusura:'off',presidio_min_generale:'off',ore_contrattuali:'off',min_ore_turno:'off',riposi_minimi:'off',...vincoli},limiti}}};}
const put=(D,g,e1,u1,e2='',u2='')=>D.entries[g]=[{dipendente:'A',_grp:'V',e1,u1,e2,u2,generated_by_solver:true}];
const where=(D,code)=>{const r=W.forState(D).auditSchedule();return r.errors.some(x=>x.code===code)?'errore':r.warnings.some(x=>x.code===code)?'avviso':'nulla';};

// 1. riposo tra due turni: valore, livello, database vecchio
{const D=make();put(D,'LUN','13:00','21:00','','');D.entries.LUN[0].u1='17:00';D.entries.LUN[0].e2='18:00';D.entries.LUN[0].u2='21:00';put(D,'MAR','09:00','13:00');// 12 h
 a.equal(where(D,'RIPOSO_11H'),'nulla');D.scheduler_cfg.rules_v61.limiti.riposo_tra_turni_h=13;a.equal(where(D,'RIPOSO_11H'),'errore');
 D.scheduler_cfg.rules_v61.vincoli.riposo_11h='soft';a.equal(where(D,'RIPOSO_11H'),'avviso');D.scheduler_cfg.rules_v61.vincoli.riposo_11h='off';a.equal(where(D,'RIPOSO_11H'),'nulla');
 delete D.scheduler_cfg.rules_v61.meta.v408;a.equal(where(D,'RIPOSO_11H'),'errore','database vecchio: «off» mai usato non vale');
 a.equal(L.migrate(D),true);a.equal(D.scheduler_cfg.rules_v61.vincoli.riposo_11h,'hard');a.equal(L.migrate(D),false);D.scheduler_cfg.rules_v61.vincoli.riposo_11h='off';a.equal(where(D,'RIPOSO_11H'),'nulla','dopo la conversione vale la scelta');}
// 2. ore di fila
{const D=make();put(D,'LUN','09:00','16:00');a.equal(where(D,'SEGMENTO_OLTRE_6H'),'errore');D.scheduler_cfg.rules_v61.limiti.max_ore_continue_h=7;a.equal(where(D,'SEGMENTO_OLTRE_6H'),'nulla');
 D.scheduler_cfg.rules_v61.limiti.max_ore_continue_h=6;D.scheduler_cfg.rules_v61.vincoli.max_ore_continue='soft';a.equal(where(D,'SEGMENTO_OLTRE_6H'),'avviso');}
// 3. conferma solo quando si scende sotto la legge
a.match(L.loosens(N+'riposo_tra_turni_h',11,10),/11 ore di riposo.*Con 10 ore/);a.equal(L.loosens(N+'riposo_tra_turni_h',11,12),'');a.equal(L.loosens(N+'riposo_tra_turni_h',9,10),'','più stretta di prima');
a.match(L.loosens(N+'max_ore_continue_h',6,7),/oltre|supera 6 ore/);a.match(L.loosens(V+'riposo_11h','hard','soft'),/regola di legge/);a.equal(L.loosens(V+'riposo_11h','soft','hard'),'');a.equal(L.loosens(V+'max_pausa_spezzato','hard','off'),'');
console.log('PASS D-408 riposo e ore di fila modificabili (valore e livello), conferma solo se si allenta la legge, database vecchi protetti');

// 4. indisponibilità da evitare: avviso, mai assenza
{const D=make();const r=I.make({giorno:'LUN',da:'09:00',a:'12:00',motivo:'corso',forza:'evitare'}).rule;D.turni_db.A.indisp_fisse=[r];I.sync(D);
 a.equal(Object.keys(D.ferie_annuali?.['2027']?.A||{}).length,0,'non diventa un evento del calendario');a.deepEqual(I.evitaWeek(D,'A','2027-03-01'),{LUN:[{dal:'09:00',al:'12:00'}]});
 put(D,'LUN','10:00','15:00');a.equal(where(D,'DA_EVITARE'),'avviso');put(D,'LUN','12:00','17:00');a.equal(where(D,'DA_EVITARE'),'nulla');
 I.setEvita(D,'A','2027-03-02','2027-03-02',[], 'visita');put(D,'MAR','09:00','13:00');a.equal(where(D,'DA_EVITARE'),'avviso');a.equal(I.rmEvita(D,'A','2027-03-02'),true);a.equal(D.turni_db.A.da_evitare,undefined);}
console.log('PASS D-408 «da evitare se possibile»: avviso e file per Colab, nessuna assenza creata');

// 5. il massimo a settimana conta tutti gli spezzati, il turno con pausa breve no
{const D=make({max_spezzati_sett:'hard'},{max_spezzati_sett:2});for(const g of ['LUN','MAR','MER'])put(D,g,'09:00','13:00','14:30','18:00');a.equal(where(D,'TROPPI_SPEZZATI'),'errore','pausa di 1 h 30: prima non contava');
 for(const g of ['LUN','MAR','MER'])put(D,g,'09:00','13:00','14:00','18:00');a.equal(where(D,'TROPPI_SPEZZATI'),'nulla','pausa di 1 h: turno con pausa');}
// 6. regole di pausa: di partenza avvisano
{const D=make();D.scheduler_cfg.regole_pausa_v397=[{oltre:6,pausa_min:15,pausa_max:30,ft:true,pt:true}];put(D,'LUN','09:00','13:00','14:00','17:00');
 a.equal(where(D,'PAUSA_FUORI_REGOLA'),'avviso');D.scheduler_cfg.rules_v61.vincoli.regole_pausa='hard';a.equal(where(D,'PAUSA_FUORI_REGOLA'),'errore');D.scheduler_cfg.rules_v61.vincoli.regole_pausa='off';a.equal(where(D,'PAUSA_FUORI_REGOLA'),'nulla');}
console.log('PASS D-409 massimo settimanale su tutti gli spezzati; regole di pausa che di partenza avvisano senza bloccare');

// 7. D-410
{const D=make({riposo_11h:'hard'},{riposo_tra_turni_h:11,max_ore_giorno:8});put(D,'LUN','13:00','21:00');D.entries.LUN[0].u1='17:00';D.entries.LUN[0].e2='18:00';D.entries.LUN[0].u2='21:00';put(D,'MAR','09:00','13:00');
 D.ui_v66={solver_runs96:{r1:{id:'r1',week:D.week_start,status:'importato',imported_at:'2027-02-20',regole_v410:R.take(D)}}};
 a.equal(R.status(D),null,'niente da dire se nulla è cambiato');const before=JSON.stringify(D);
 D.scheduler_cfg.n_workers=4;a.equal(R.status(D),null,'le impostazioni del solo calcolo non sono regole');delete D.scheduler_cfg.n_workers;
 D.scheduler_cfg.rules_v61.limiti.riposo_tra_turni_h=13;const s=R.status(D);a.equal(s.modifiche.length,1);a.match(s.modifiche[0].testo,/prima 11, ora 13/);a.equal(s.bloccanti,1);a.match(s.esempi[0],/A/);
 D.scheduler_cfg.regole_pausa_v397=[{oltre:6,pausa_min:15,pausa_max:30,ft:true,pt:true}];D.gruppi_presidio.push({nome:'NUOVO'});a.deepEqual(R.changes(D).map(x=>x.path).sort(),['regole_pausa_v397','reparto|NUOVO','rules_v61.limiti.riposo_tra_turni_h']);
 const mid=JSON.stringify(D);R.status(D);a.equal(JSON.stringify(D),mid,'il controllo non modifica i dati');a.equal(R.restore(D),true);a.deepEqual(JSON.parse(JSON.stringify(D)),JSON.parse(before),'rimette esattamente le regole del calcolo');
 D.scheduler_cfg.rules_v61.limiti.riposo_tra_turni_h=13;D.ui_v66.solver_runs96.r1.status='tolto';a.equal(R.status(D),null,'orario tolto dalla griglia');
 D.ui_v66.solver_runs96.r1.status='importato';for(const g of DAYS)for(const r of D.entries[g])r.generated_by_solver=false;a.equal(R.status(D),null,'nessun turno di Colab in griglia');
 D.ui_v66.solver_runs96.r1={id:'r1',week:D.week_start,status:'importato'};a.equal(R.status(D),null,'calcolo di una versione precedente: nessuna copia delle regole, nessun avviso inventato');}
console.log('PASS D-410 regole cambiate dopo il calcolo: elenco, nuovi blocchi, ripristino, nessun avviso senza motivo');
