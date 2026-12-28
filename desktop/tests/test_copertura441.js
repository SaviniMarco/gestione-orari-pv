'use strict';
// D-441/D-442/D-444 (99.6.0): reparti vuoti con i minimi spenti, giorni sbilanciati, riposo tra domenica e lunedì di due settimane,
// persone rinominate mai in chiaro nel file per Colab. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path'),app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));const P=require(app('presidi95.js')),C=require(app('copertura441.js')),W=require(app('week-audit83.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const row=(n,x,y)=>({dipendente:n,e1:x,u1:y,e2:'',u2:'',causale:''});
const g=(nome,obl,conta=true)=>({nome,presidio_v95:{...P.blank(),attivo:true,pianificato:true,conta_commerciale:conta,fasce:{FERIALI:[{dal:'',al:'',min:obl,des:obl,obl}],SAB:[{dal:'',al:'',min:obl,des:obl,obl}],DOM:[],FESTIVI:'DOM'}}});
const p=r=>({gruppo_presidio:r,fte:40,giorni_lav_contratto:5,riposi_min:2,matricola:'1',wk_disponibile:true});
const make=()=>({week_start:'2027-01-11',nome_pv:'Prova',ferie_annuali:{},produttivita:{},turni_db:{ANNA:p('SCARPE'),LUCA:p('UOMO')},gruppi_presidio:[g('SCARPE',1),g('UOMO',1),g('MAGAZZINO',1,false)],
 entries:Object.fromEntries(DAYS.map(d=>[d,[]])),scheduler_cfg:{apertura:'09:00',chiusura:'20:00',chiuso_gg:{DOM:true},presidio_min_default:0,rules_v61:{meta:{v408:1},vincoli:{presidio_min_reparto:'off',riposo_11h:'hard'},limiti:{riposo_tra_turni_h:11}},
  presidio_bdg:{LUN:{'09:00':1,'10:00':1},SAB:{'09:00':3}}}});
let D=make();a.deepEqual(C.spenti(D).map(x=>x.nome),['SCARPE','UOMO'],'magazzino non conta in sala');
a.deepEqual(C.vuoti(D),[],'nessun turno = settimana da fare, non reparti vuoti');
D.entries.LUN=[row('ANNA','09:00','15:00'),row('LUCA','09:00','20:00')];
let V=C.vuoti(D);a.deepEqual(V.map(x=>[x.nome,x.min,x.lunga.g,x.lunga.a,x.lunga.b]),[['SCARPE',300,'LUN',900,1200]]);
let A=W.forState(D).auditSchedule(),w=A.warnings.filter(x=>x.code==='REPARTO_VUOTO');a.equal(w.length,1);a.match(w[0].message,/SCARPE: 5(:00)? ore .*lunedì 15:00–20:00/);a.equal(A.errors.filter(x=>x.code==='REPARTO_VUOTO').length,0);
C.accendi(D);a.deepEqual(C.spenti(D),[]);a.deepEqual(C.vuoti(D),[]);a.ok(W.forState(D).auditSchedule().errors.some(x=>x.code==='REPARTO_MINIMO'),'accesi: vale la criticità normale');
console.log('PASS reparti vuoti: solo di sala, solo con i minimi spenti, avviso e non blocco');
D=make();D.entries.LUN=[row('ANNA','09:00','15:00'),row('LUCA','09:00','20:00')];D.entries.SAB=[row('ANNA','09:00','15:00')];
a.deepEqual(C.giorni(D).map(x=>[x.g,x.manca,x.oltre]),[['LUN',0,120],['SAB',120,0]]);a.match(C.frase(D),/copertura piena mancano 2/);a.match(C.frase(D),/manca di più è sabato[\s\S]*lunedì/);
console.log('PASS giorni: quanto manca e quanto avanza rispetto alla curva');
// riposo domenica → lunedì
D=make();D.week_archive={'2027-01-04':{entries:{DOM:[row('ANNA','15:00','23:00'),{dipendente:'LUCA',e1:'15:00',u1:'23:30',causale:'MALATTIA'}]}},'2027-01-18':{entries:{LUN:[row('LUCA','06:00','12:00')]}}};
D.entries.LUN=[row('ANNA','08:30','14:30'),row('LUCA','08:30','14:30')];D.scheduler_cfg.chiuso_gg={};D.entries.DOM=[row('LUCA','14:00','20:00')];
a.deepEqual(C.domenicaPrima(D),{ANNA:1380});A=W.forState(D).auditSchedule();
const R=A.errors.filter(x=>x.code==='RIPOSO_11H');a.equal(R.length,1);a.match(R[0].message,/ANNA: riposo 9\.5h tra la domenica/);
a.equal(A.warnings.filter(x=>x.code==='RIPOSO_11H'&&/LUCA.*settimana dopo/.test(x.message)).length,1,'verso la settimana dopo: avviso');
a.deepEqual(C.perColab(D,[],660),{ANNA:1380});a.deepEqual(C.perColab(D,[{nome:'ANNA',e1:'08:30',u1:'14:30'}],660),{},'lunedì bloccato a mano: non rende impossibile il calcolo');
a.deepEqual(C.perColab(D,[{nome:'ANNA',e1:'10:00',u1:'14:30'}],660),{ANNA:1380});
D.week_archive['2027-01-04'].entries.DOM[0]=row('ANNA','14:00','20:30');a.equal(W.forState(D).auditSchedule().errors.filter(x=>x.code==='RIPOSO_11H').length,0);
console.log('PASS riposo tra due settimane: errore sul lunedì, avviso sul lunedì dopo, dato per Colab');
// nomi vecchi
const T={};new Function('window','globalThis',require('fs').readFileSync(app('privacy84.js'),'utf8'))(T,T);const X=T.GOPV84Privacy;
const st={turni_db:{'ROSSI ANNA':{employee_id:'e1'},'BIANCHI LUCA':{employee_id:'e2'}}},sn={dipendenti:{'ROSSI DA COMPLETARE':{employee_id:'e1',ore:40},'USCITA PERSONA':{employee_id:'e9',ore:20}}};
const r=X.anonymize({dipendenti:[{nome:'ROSSI ANNA',employee_id:'e1'}],produttivita_v62:{rotazioni_week:sn},produttivita_v63:{rotazioni_week:sn},rotazioni_v63:{rotazioni_history:{'2026-12-14':sn}}},st),t=JSON.stringify(r.payload);
a.ok(!/ROSSI|USCITA|BIANCHI/.test(t),t);{const k=Object.keys(r.payload.produttivita_v62.rotazioni_week.dipendenti);a.equal(k[0],'P00001','stesso codice della persona rinominata');a.match(k[1],/^P\d{5}$/);a.ok(!['P00001','P00002'].includes(k[1]));};a.equal(r.map.names.P00001,'ROSSI ANNA');
console.log('PASS persone rinominate: stesso codice, nessun nome in chiaro');
