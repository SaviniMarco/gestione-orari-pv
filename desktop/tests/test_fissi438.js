'use strict';
// D-438 (Marco 28/12): turno fisso adattato da solo quando il negozio ha un orario diverso; part time = ore perse a ferie. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPV_TEST_TODAY='2026-12-28';
for(const [k,f] of [['GOPVHours','hours.js'],['GOPVFestivi','festivi95.js'],['GOPV86','productivity86.js'],['GOPVCal','calendario330.js'],['GOPVDisp','disponibilita100.js'],['GOPVRisorse','risorse100.js'],['GOPVWeekAudit','week-audit83.js'],['GOPVFuori','fuori392.js'],['GOPVFissi','fissi438.js']])global[k]=require(app(f));
const X=GOPVFissi,G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],W='2027-01-04',MER='2027-01-06';
const T=(a1,b1,a2,b2,gg=G.slice(0,6))=>Object.fromEntries(gg.map(g=>[g,{e1:a1,u1:b1,e2:a2||'',u2:b2||''}]));
const P=(x={})=>({fte:36,giorni_lav_contratto:6,riposi_min:1,fless:false,gruppo_presidio:'CASSA',turni:{A:T('09:00','15:00'),B:{...T('09:00','12:00','12:30','15:30'),SAB:{e1:'08:00',u1:'14:00'}},C:{}},...x});
function store(people={Rosa:P()},over={}){const D={week_start:W,ore_full_time:40,scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{},rules_v61:{limiti:{min_ore_turno:3},vincoli:{}},fuori_orario_v392:{pre:{gg:Object.fromEntries(G.map(g=>[g,{minuti:30,min:1}]))}}},
  turni_db:people,ferie_annuali:{},gruppi_presidio:[],entries:Object.fromEntries(G.map(g=>[g,[]])),produttivita:{},...over};GOPVCal.setDayOpening(D,MER,{a:'10:00',b:'20:00'});return D;}
const row=(D,n='Rosa',g='MER')=>D.entries[g].find(r=>r.dipendente===n),ev=(D,n='Rosa',d=MER)=>D.ferie_annuali['2027']?.[n]?.[d],t=r=>r&&[r.e1,r.u1,r.e2||'',r.u2||''].join(' ').trim();
const due=(D,n='Rosa')=>GOPVWeekAudit.forState(D).auditSchedule().due[n],it=(D,n='Rosa')=>X.plan(D).items.find(x=>x.n===n);
let D=store();const scheda=JSON.stringify(D.turni_db);
a.equal(X.sync(D).length,1);a.equal(t(row(D)),'09:30 15:00');a.equal(ev(D).tipo,'permesso_ore');a.equal(ev(D).sottotipo,'ferie');a.deepEqual(ev(D).fasce_orarie,[{dal:'09:00',al:'09:30'}]);a.equal(ev(D).ore,0.5);
a.equal(due(D).target,35.5);a.equal(JSON.stringify(D.turni_db),scheda,'scheda invariata');a.match(row(D).note,/FERIE 09:00-09:30/);
const s=JSON.stringify(D);a.equal(X.sync(D).length,0);a.equal(JSON.stringify(D),s,'idempotente');
console.log('PASS 6 gennaio, apre alle 10 con 30 minuti di pre-apertura: 9:30–15:00 e 30 minuti a ferie, ore dovute 35:30');
// senza pre-apertura (o persona non ammessa) si entra all'apertura
D=store();D.scheduler_cfg.fuori_orario_v392={};X.sync(D);a.equal(t(row(D)),'10:00 15:00');a.equal(ev(D).ore,1);
D=store();D.scheduler_cfg.fuori_orario_v392.pre.chi={modo:'persone',persone:['Altra']};X.sync(D);a.equal(t(row(D)),'10:00 15:00');
console.log('PASS senza pre-apertura per quella persona: ingresso all’apertura, 1 ora a ferie');
// chiude prima
D=store({Rosa:P({turni:{A:T('14:00','20:00')}})});GOPVCal.setDayOpening(D,MER,{a:'09:00',b:'18:00'});X.sync(D);a.equal(t(row(D)),'14:00 18:00');a.deepEqual(ev(D).fasce_orarie,[{dal:'18:00',al:'20:00'}]);
console.log('PASS chiusura anticipata: uscita alla chiusura, 2 ore a ferie');
// l'orario torna quello solito
D=store();X.sync(D);GOPVCal.setDayOpening(D,MER,null);X.sync(D);a.equal(t(row(D)),'');a.equal(ev(D),undefined);a.equal(D[X.KEY],undefined);a.equal(row(D).note,'');a.equal(due(D).target,36);
// l'orario cambia ancora
D=store();X.sync(D);GOPVCal.setDayOpening(D,MER,{a:'11:00',b:'20:00'});X.sync(D);a.equal(t(row(D)),'10:30 15:00');a.equal(ev(D).ore,1.5);
console.log('PASS orario tornato normale: tutto tolto; orario cambiato di nuovo: ricalcolato');
// la mano vince: dalla cella, dal pulsante, e si può tornare in automatico
D=store();X.sync(D);X.touched(D,'Rosa','MER');Object.assign(row(D),{e1:'10:00',u1:'16:00'});a.equal(X.sync(D).length,0);a.equal(t(row(D)),'10:00 16:00');a.equal(ev(D),undefined);a.equal(it(D).stato,'mano');a.equal(due(D).target,36);
a.ok(X.adapt(D,'Rosa','MER'));a.equal(t(row(D)),'09:30 15:00');a.equal(ev(D).ore,.5);
X.manual(D,'Rosa','MER');a.equal(t(row(D)),'');a.equal(ev(D),undefined);a.equal(X.sync(D).length,0);
D=store();X.sync(D);Object.assign(row(D),{e1:'10:00',u1:'16:00'});X.sync(D);a.equal(it(D).stato,'mano','anche se cambiato dal foglio del giorno');a.equal(ev(D),undefined);a.equal(t(row(D)),'10:00 16:00');
console.log('PASS turno cambiato a mano: resta quello, le ferie automatiche si tolgono, si può riadattare');
// ferie tolte a mano: non tornano
D=store();X.sync(D);delete D.ferie_annuali['2027'].Rosa[MER];X.sync(D);a.equal(ev(D),undefined);a.equal(t(row(D)),'09:30 15:00');a.equal(X.sync(D).length,0);a.ok(it(D).senza_ferie);
// orario svuotato con «Cancella orario»: si riadatta
D=store();X.sync(D);for(const k of ['e1','u1'])row(D)[k]='';X.sync(D);a.equal(t(row(D)),'09:30 15:00');
console.log('PASS ferie tolte a mano non tornano; orario cancellato: si riadatta');
// tempo pieno: solo segnalato, poi applicabile
D=store({Rosa:P({fte:40,giorni_lav_contratto:5,turni:{A:T('09:00','17:00',0,0,G.slice(0,5))}})});a.equal(X.sync(D).length,0);a.equal(it(D).stato,'segnala');a.match(it(D).motivo,/tempo pieno/);a.equal(row(D),undefined);
a.ok(X.adapt(D,'Rosa','MER'));a.equal(t(row(D)),'09:30 17:00');a.equal(ev(D).ore,.5);a.equal(X.sync(D).length,0);
console.log('PASS tempo pieno: segnalato, si applica con un clic');
// casi in cui non si tocca nulla
const niente=(p,f,m)=>{const D=store(p);if(f)f(D);const n=X.sync(D).length;a.equal(n,0,m);return D;};
niente({Rosa:P({fless:true})},0,'flessibile');niente({Rosa:P({turni:{A:T('14:00','20:00')}})},0,'il turno ci sta già');niente({Rosa:P({turni:{A:T('09:00','15:00'),B:T('10:00','16:00')}})},0,'il turno B ci sta: sceglie Colab');
niente({Rosa:P()},D=>{D.ferie_annuali={2027:{Rosa:{[MER]:{tipo:'ferie',ore:6,stato:'approvato'}}}};},'già in ferie');
niente({Rosa:P()},D=>{D.week_status_by_week={[W]:'pubblicata'};},'settimana pubblicata');niente({Rosa:P()},D=>GOPVCal.setDayOpening(D,MER,{chiuso:true}),'negozio chiuso: vale la regola dei giorni chiusi');
niente({Rosa:P()},D=>D.entries.MER.push({dipendente:'Rosa',e1:'10:00',u1:'16:00'}),'turno già scritto');
niente({Rosa:P({off_days_fissi:['MER'],giorni_lav_contratto:5,fte:30})},0,'riposo fisso');
D=niente({Rosa:P()},D=>{D.scheduler_cfg.apertura_gg={MER:'10:00'};GOPVCal.setDayOpening(D,MER,null);},'orario diverso ogni settimana: non è un’eccezione');
D=niente({Rosa:P({fte:30,giorni_lav_contratto:5})},0,'6 giorni di turno su 5 di contratto');a.match(it(D).motivo,/riposo/);
D=niente({Rosa:P()},D=>{D.ferie_annuali={2027:{Rosa:{[MER]:{tipo:'permesso_ore',ore:1,stato:'approvato',fasce_orarie:[{dal:'14:00',al:'15:00'}]}}}};},'permesso già presente');a.ok(it(D).occupato);
D=niente({Rosa:P()},D=>GOPVCal.setDayOpening(D,MER,{a:'13:30',b:'20:00'}),'troppo corto');a.ok(it(D).corto);
console.log('PASS flessibili, turno che ci sta, ferie, pubblicata, chiuso, già scritto, riposo, orario fisso del giorno, permesso, troppo corto: niente di automatico');
// modello unico nel file, solo se adattato
D=store();const db={LUN:{A:1,B:2},MER:{A:1,B:2}};a.equal(X.onlyModel(D,'Rosa',db),db);X.sync(D);a.deepEqual(X.onlyModel(D,'Rosa',db),{LUN:{A:1},MER:{A:1}});
console.log('PASS file per Colab: un solo modello nella settimana adattata');
