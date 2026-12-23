'use strict';
// Giro 98.9.0 (Marco 23/12), logica pura con dati sintetici.
const a=require('node:assert/strict');const C=require('../app/cancella406.js');const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
// ---------- D-406 Cancella orario ----------
const row=(n,x={})=>({dipendente:n,_grp:'V',solver_mode:'auto',turno:'',causale:'',note:'',e1:'',u1:'',e2:'',u2:'',...x});
function make(){const D={week_start:'2027-03-01',week_status:'bozza',week_status_by_week:{},turni_db:{ANNA:{},BRUNO:{},CARLA:{},DINO:{}},causali_week:[],entries:Object.fromEntries(DAYS.map(g=>[g,[]])),ui_v66:{solver_runs96:{r1:{id:'r1',week:'2027-03-01',status:'importato'}},solver_by_week:{'2027-03-01':{}}}};
 D.entries.LUN=[row('ANNA',{e1:'09:00',u1:'13:00'}),row('BRUNO',{e1:'10:00',u1:'14:00',solver_mode:'locked'}),row('CARLA',{causale:'FERIE'}),row('DINO')];return D;}
function importa(D){C.remember(D,'2027-02-20T10:00:00Z');const L=D.entries.LUN;Object.assign(L[0],{e1:'12:00',u1:'20:00',generated_by_solver:true});Object.assign(L[3],{e1:'09:00',u1:'17:00',generated_by_solver:true});D.straordinari_v375={'2027-03-01':{A:1}};D.ui_v66.solver_by_week['2027-03-01'].applied={imported_at:'x'};return D;}
let D=importa(make());a.deepEqual(C.count(D),{colab:2,mano:0,bloccato:1,assenza:1});
Object.assign(D.entries.LUN[3],{causale:'MALATTIA',e1:'',u1:'',generated_by_solver:false});// malattia arrivata dopo l'import
Object.assign(D.entries.LUN[2],{causale:''});// ferie tolte dopo l'import
const p=C.plan(D,'prima');a.deepEqual(p.after,{colab:0,mano:1,bloccato:1,assenza:1});a.equal(D.entries.LUN[0].e1,'12:00','plan non tocca i dati');
C.run(D,'prima');a.equal(D.entries.LUN[0].e1,'09:00');a.equal(D.entries.LUN[3].causale,'MALATTIA');a.equal(D.entries.LUN[2].causale,'');a.equal(D.straordinari_v375['2027-03-01'],undefined);
a.equal(D.ui_v66.solver_runs96.r1.status,'tolto');a.equal(C.snap(D),null);a.equal(D.ui_v66.solver_by_week['2027-03-01'].applied,undefined);
D=importa(make());D.entries.MAR=[row('ANNA',{e1:'09:00',u1:'12:00',generated_by_solver:false,manuale_v97:true})];C.run(D,'turni');a.deepEqual(C.count(D),{colab:0,mano:1,bloccato:1,assenza:1});
D=importa(make());C.run(D,'tutto');a.deepEqual(C.count(D),{colab:0,mano:0,bloccato:0,assenza:0});a.equal(D.entries.LUN[1].solver_mode,'auto');
D=importa(make());D.week_status_by_week['2027-03-01']='pubblicata';a.throws(()=>C.run(D,'tutto'),/riaprila/);
D=make();a.throws(()=>C.run(D,'prima'),/copia/);for(const w of ['2027-03-08','2027-03-15','2027-03-22','2027-03-29']){D.week_start=w;C.remember(D,w+'T00:00:00Z');}a.equal(Object.keys(D[C.KEY]).length,3,'solo le ultime 3 copie');
console.log('PASS D-406 Cancella orario: tre scelte, assenze sempre attuali, settimana pubblicata esclusa, registro coerente');
// ---------- D-407 cassa: indennità → abilitazione ----------
{const P=require('../app/presidi95.js');const g=(nome,x={})=>({nome,...x});
 const S={gruppi_presidio:[g('VENDITA'),g('BARRIERA',{solo_cassa:true})],turni_db:{A:{gruppo_presidio:'VENDITA',indennita_cassa:true},B:{gruppo_presidio:'VENDITA',indennita_cassa:false},C:{gruppo_presidio:'BARRIERA',indennita_cassa:true},D:{gruppo_presidio:'VENDITA',reparti_abilitati:['BARRIERA'],indennita_cassa:true}}};
 a.equal(P.migraCassa(S),1);a.deepEqual(S.turni_db.A,{gruppo_presidio:'VENDITA',reparti_abilitati:['BARRIERA']});a.deepEqual(S.turni_db.B,{gruppo_presidio:'VENDITA'});a.equal(S.turni_db.C.reparti_abilitati,undefined);a.deepEqual(S.turni_db.D.reparti_abilitati,['BARRIERA']);a.equal(P.migraCassa(S),0,'una volta sola');
 const S2={gruppi_presidio:[g('VENDITA')],turni_db:{A:{gruppo_presidio:'VENDITA',indennita_cassa:true}}};a.equal(P.migraCassa(S2),0);a.equal(S2.turni_db.A.indennita_cassa,true,'senza reparto cassa niente si perde');
 const X=require('../app/people82.js');a.ok(!X.headers.people.includes('Indennità cassa')&&X.headers.people.includes('Figura di responsabilità'));
 const o=X.headers.peopleOrder,v=o.map(()=>'');const set=(h,x)=>v[o.indexOf(h)]=x;set('Matricola','9');set('Cognome','Rossi');set('Nome','Ada');set('Ore settimanali',24);set('Reparto','VENDITA');set('Indennità cassa','Sì');set('Figura di responsabilità','Vice');
 const r=X.inspect(S,{people:[{row:2,values:v}],shifts:[]});a.deepEqual(r.errors,[]);a.deepEqual(r.changes[0].person.reparti_abilitati,['BARRIERA']);a.equal(r.changes[0].person.responsabilita,'Vice');a.equal(r.changes[0].person.indennita_cassa,undefined);
 console.log('PASS D-407 cassa: chi aveva l’indennità è abilitato al reparto cassa (anche con un altro nome), file Excel vecchi compresi');}
