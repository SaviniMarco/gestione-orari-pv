'use strict';
// EV-19 (blocco D): ferie predittive, dati sintetici. Simulazione prima dell'approvazione senza toccare i dati, settimane future
// senza orario, chiavi, persone minime, ore della settimana con le attività, periodi alternativi, richiesta in attesa.
const a=require('node:assert/strict'),path=require('path');
const F=require(path.join(__dirname,'..','app','ferie100.js')),R=require(path.join(__dirname,'..','app','risorse100.js'));
const P=(over)=>Object.assign({fte:40,giorni_lav_contratto:5,off_days_fissi:[],chiavi_apertura:false,chiavi_chiusura:false},over||{});
function base(){return {week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{DOM:true},presidio_min_default:2,rules_v61:{limiti:{max_ore_giorno:8,apertura_min_chiavi:1,chiusura_min_chiavi:1}}},
 turni_db:{ANNA:P({chiavi_apertura:true,chiavi_chiusura:true}),BRUNO:P({chiavi_apertura:true,chiavi_chiusura:true}),CARLA:P(),DARIO:P(),ELSA:P({fte:24,giorni_lav_contratto:3}),FABIO:P({fte:30,giorni_lav_contratto:4})},
 ferie_annuali:{},entries:{}};}
const fer=(D,n,dal,al,stato)=>{for(let d=new Date(dal+'T12:00:00');;d.setDate(d.getDate()+1)){const k=d.toISOString().slice(0,10);const y=k.slice(0,4);((D.ferie_annuali[y]=D.ferie_annuali[y]||{})[n]=D.ferie_annuali[y][n]||{})[k]={tipo:'ferie',ore:8,stato};if(k===al)break;}};
let n=0;const ok=m=>{n++;console.log('PASS',m);};

// 1) settimana futura senza orario: verde, numeri leggibili
{const D=base(),w=F.weekCheck(D,'2027-03-08',null);a.equal(w.esito,'verde',JSON.stringify(w.problemi));
 a.equal(w.ore_minime,6*10*2,'6 giorni × 10 h × 2 persone');a.equal(w.ore_disponibili,40*4+24+30);a.equal(w.days.filter(d=>d.aperto).length,6);
 ok(`settimana futura senza orario: ${w.ore_disponibili} ore disponibili contro ${w.ore_minime} minime, verde`);}

// 2) ANNA chiede la settimana in cui BRUNO (l'altra chiave) è già in ferie approvate → nessuna chiave: rosso, con il motivo
{const D=base();fer(D,'BRUNO','2027-03-15','2027-03-20','approvato');const before=JSON.stringify(D);
 const s=F.simulate(D,{nome:'ANNA',dal:'2027-03-15',al:'2027-03-19'});
 a.equal(JSON.stringify(D),before,'nessuna modifica ai dati');a.equal(s.esito,'rosso');a.equal(s.giorni_lavorativi,5);a.equal(s.settimane.length,1);
 a.equal(s.settimane[0].prima.esito,'verde');a.ok(s.nuovi_problemi.some(p=>/LUN 15\/03: chiavi per l'apertura 0 su 1/.test(p.msg)),JSON.stringify(s.nuovi_problemi));
 a.ok(s.alternative.length>=1&&s.alternative.every(x=>x.esito!=='rosso'),'periodi alternativi senza problemi');
 a.ok(s.alternative.some(x=>x.dal==='2027-03-08'||x.dal==='2027-03-22'),'la settimana prima o dopo: '+JSON.stringify(s.alternative));
 ok('richiesta che lascia il negozio senza chiavi: rosso con «chiavi per l’apertura 0 su 1», alternative '+s.alternative.map(x=>x.dal+'→'+x.al).join(', ')+'; dati invariati');}

// 3) persone minime: con 3 assenti su 6 il giorno resta coperto (picco 2); con il presidio a 4 la stessa richiesta diventa rossa
{const D=base();fer(D,'CARLA','2027-03-15','2027-03-15','approvato');fer(D,'DARIO','2027-03-15','2027-03-15','approvato');
 let s=F.simulate(D,{nome:'FABIO',dal:'2027-03-15',al:'2027-03-15'});a.notEqual(s.esito,'rosso');
 D.scheduler_cfg.presidio_min_default=4;s=F.simulate(D,{nome:'FABIO',dal:'2027-03-15',al:'2027-03-15'});a.equal(s.esito,'rosso');
 a.ok(s.nuovi_problemi.some(p=>/LUN 15\/03 09:00–19:00: presidio vendita \(4\)\. Servono 4 persone contemporaneamente; utilizzabili ANNA, BRUNO e ELSA\..*scoperto: presidio vendita 3\/4/.test(p.msg)),JSON.stringify(s.nuovi_problemi));
 ok('persone contemporanee: 3 disponibili contro 4 richieste insieme = rosso, con giorno e numeri');}

// 4) ore della settimana con le attività operative non vendita (stesso conteggio del bilancio ore)
{const D=base();D.scheduler_cfg.presidio_min_default=3;
 R.upsert(D,R.blank({nome:'Inventario',modalita:'fissa',ora_da:'09:00',ora_a:'19:00',persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['LUN','MAR','MER','GIO','VEN','SAB']}}));
 const w=F.weekCheck(D,'2027-03-08',null);a.equal(w.ore_attivita,120);a.equal(w.ore_minime,180+120);a.equal(w.esito,'rosso');
 a.ok(w.problemi.some(p=>/ore contrattuali disponibili contro 300 minime \(presidio \+ attività\)/.test(p.msg)));
 ok('attività operative contate nelle ore minime della settimana: 180 presidio + 120 attività contro 214 disponibili = rosso');}

// 5) richiesta in attesa: giorni consecutivi della stessa persona; le approvate e le respinte non contano come richiesta
{const D=base();fer(D,'CARLA','2027-04-05','2027-04-09','da_approvare');fer(D,'CARLA','2027-04-12','2027-04-12','respinto');
 a.deepEqual(F.pendingRequest(D,'CARLA','2027-04-07'),{nome:'CARLA',dal:'2027-04-05',al:'2027-04-09',tipo:'ferie'},'la richiesta porta il suo tipo (audit 14/12, CR-01)');a.equal(F.pendingRequest(D,'CARLA','2027-04-12'),null);
 a.equal(F.weekCheck(D,'2027-04-05',null).ore_disponibili,F.weekCheck(base(),'2027-04-05',null).ore_disponibili,'in attesa: non ancora tolta');
 a.equal(F.absentOn(D,'CARLA','2027-04-12'),false,'respinta: non è un\'assenza');
 const s=F.simulate(D,F.pendingRequest(D,'CARLA','2027-04-07'));a.equal(s.settimane[0].dopo.ore_disponibili,s.settimane[0].prima.ore_disponibili-40);
 ok('richiesta in attesa 05–09/04 riconosciuta; simulata toglie 40 ore; respinta ignorata');}

// 6) calendario di sostenibilità su 8 settimane, giorni liberi fissi e richiesta a cavallo di due settimane
{const D=base();D.turni_db.ELSA.off_days_fissi=['LUN'];const cal=F.sustainability(D,'2027-03-03',8);a.equal(cal.length,8);a.equal(cal[0].week,'2027-03-01');
 a.ok(cal.every(w=>w.esito==='verde'));const s=F.simulate(D,{nome:'ELSA',dal:'2027-03-11',al:'2027-03-16'});a.deepEqual(s.settimane.map(r=>r.week),['2027-03-08','2027-03-15']);
 a.equal(s.giorni_lavorativi,4,'GIO VEN SAB e MAR (il lunedì è il suo giorno libero, la domenica è chiusa)');
 ok('calendario di 8 settimane; richiesta a cavallo di due settimane, giorni liberi fissi e domenica chiusa esclusi');}
console.log(`\n${n} PASS`);
