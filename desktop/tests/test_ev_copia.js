'use strict';
// EV-27 (blocco G): copia intelligente della settimana. Dati SINTETICI. Solo orari, rivalutati sulla settimana aperta.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVWeek=require(app('ui90-week-model.js'));
const C=require(app('copia100.js'));
const row=(n,e1,u1,x={})=>({dipendente:n,_grp:'V',dept:'V',e1,u1,...x});
const prev={LUN:[row('Anna','09:00','13:00',{note:'nota vecchia'}),row('Bruno','14:00','20:00'),row('Ex','09:00','15:00'),{dipendente:'Carla',causale:'MALATTIA',_grp:'V'}],
 MAR:[row('Anna','09:00','15:00'),row('Carla','10:00','16:00')],MER:[row('Bruno','09:00','13:00'),{dipendente:'Anna',riposo_esplicito:true,_grp:'V'}],GIO:[],VEN:[],SAB:[],DOM:[row('Anna','10:00','14:00')]};
const D={week_start:'2027-03-08',turni_db:{Anna:{gruppo_presidio:'V'},Bruno:{gruppo_presidio:'V'},Carla:{gruppo_presidio:'V'}},
 entries:{LUN:[row('Bruno','09:00','12:00')],MAR:[],MER:[{dipendente:'Bruno',causale:'FERIE',_grp:'V'}],GIO:[],VEN:[],SAB:[],DOM:[]},
 week_archive:{'2027-03-01':{entries:prev},'2026-03-09':{entries:{LUN:[row('Anna','11:00','19:00')]}}},
 ferie_annuali:{'2027':{Carla:{'2027-03-09':{tipo:'ferie',ore:8,stato:'approvato'}}}},scheduler_cfg:{chiuso_gg:{DOM:true}}};
const s=C.sources(D);a.equal(s.precedente,'2027-03-01');a.equal(s.anno_prima,'2026-03-09');a.deepEqual(s.settimane,['2027-03-01','2026-03-09']);
const snap=JSON.stringify(D);const p=C.plan(D,'2027-03-01');a.equal(JSON.stringify(D),snap,'anteprima: nessuna scrittura');
const by=(n,g)=>p.righe.find(x=>x.persona===n&&x.giorno===g);
a.equal(by('Anna','LUN').azione,'copia');a.equal(by('Anna','MAR').azione,'copia');
a.equal(by('Bruno','LUN').motivo,'turno già scritto');a.equal(by('Ex','LUN').motivo,'non più in anagrafica');
a.match(by('Carla','MAR').motivo,/assente/);a.equal(by('Anna','DOM').motivo,'negozio chiuso');a.match(by('Bruno','MER').motivo,/causale già presente: FERIE/);
a.ok(!p.righe.some(x=>x.persona==='Carla'&&x.giorno==='LUN'),'la malattia non si copia');a.ok(!p.righe.some(x=>x.persona==='Anna'&&x.giorno==='MER'),'«R» non si copia');
a.equal(p.copie,2);a.equal(p.ore,10);
console.log('PASS EV-27 anteprima: copia solo orari; saltati con motivo (già scritto, non in anagrafica, assente, chiuso, causale); malattie e «R» mai copiati');
const n=C.apply(D,p);a.equal(n,2);const anna=D.entries.LUN.find(x=>x.dipendente==='Anna');a.equal(anna.e1,'09:00');a.equal(anna.u1,'13:00');a.ok(!anna.note,'le note non si copiano');a.equal(anna.copiato_da_v100,'2027-03-01');
a.equal(D.entries.LUN.find(x=>x.dipendente==='Bruno').u1,'12:00','turno già scritto non toccato');
const p2=C.plan(D,'2027-03-01',{sostituisci:true});a.equal(p2.righe.find(x=>x.persona==='Bruno'&&x.giorno==='LUN').azione,'copia');a.match(p2.righe.find(x=>x.persona==='Bruno'&&x.giorno==='MER').motivo,/FERIE/,'anche sostituendo, mai sulle causali');
D.week_start='2027-03-15';a.throws(()=>C.apply(D,p),/rifai l'anteprima/);
console.log('PASS EV-27 applica: solo celle previste, note no, origine registrata; «sostituisci» non tocca mai causali; settimana cambiata = rifare l\'anteprima');
