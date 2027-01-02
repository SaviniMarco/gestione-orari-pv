'use strict';
const assert=require('node:assert/strict');
const {inspect,stage,headers}=require('../app/people82');
const at=h=>headers.peopleOrder.indexOf(h);// posizione della colonna: il file si legge per intestazione, non per numero
const state={week_start:'2026-11-23',week_status_by_week:{'2026-11-23':'pubblicata'},
  gruppi_presidio:[{nome:'VENDITA',righe:1},{nome:'CASSA',righe:1}],
  turni_db:{'Verdi Anna':{matricola:'00007',employee_id:'emp-old',cognome:'Verdi',nome_dip:'Anna',fte:40,fless:true,gruppo_presidio:'VENDITA',chiavi_chiusura:true,turni:{B:{MAR:{e1:'10:00',u1:'15:00'}}}}},
  entries:{LUN:[{dipendente:'Verdi Anna',_grp:'VENDITA',e1:'09:00',u1:'13:00'}]},
  ferie_annuali:{2026:{'Verdi Anna':{'2026-11-25':{tipo:'ferie'}}}}};
const newRow={row:2,values:['00042','D’Amico','Niccolò','24,5','cassa','Fisso','Sì','No','No','5','2','Sì','MAR;DOM','VENDITA','Sì','12','No','Sì','Nota di prova']};
const update={row:3,values:['00007','','',36,'','','Sì','','','','1']};
const fixed=['A','B','C'].map((l,i)=>({row:i+2,values:['00042',l,'LUN',.375,'13:00','14:00','17:00']}));
let r=inspect(state,{people:[newRow,update],shifts:fixed});
assert.deepEqual(r.errors,[]);assert.deepEqual(r.warnings,[]);
const next=stage(state,r),p=next.turni_db['D’Amico Niccolò'],updated=next.turni_db['Verdi Anna'];
assert.equal(p.matricola,'00042');assert.equal(p.fte,24.5);assert.equal(p.gruppo_presidio,'CASSA');
assert.equal(p.chiavi_apertura,true);assert.equal(p.wk_disponibile,false);assert.equal(p.ore_cassa_max_sett,12);
assert.deepEqual(p.off_days_fissi,['MAR','DOM']);assert.deepEqual(p.reparti_abilitati,['VENDITA']);
assert.deepEqual(p.turni.C.LUN,{e1:'09:00',u1:'13:00',e2:'14:00',u2:'17:00'});
assert.equal(updated.employee_id,'emp-old');assert.equal(updated.chiavi_chiusura,true);
assert.deepEqual(updated.turni,state.turni_db['Verdi Anna'].turni);
assert.deepEqual(next.entries.LUN[0],state.entries.LUN[0]);assert.deepEqual(next.ferie_annuali,state.ferie_annuali);
assert.equal(next.entries.LUN[1].e1,'');assert.equal(next.week_status,'modificata');
assert.equal(Object.keys(state.turni_db).length,1);
for(const [rows,shifts,error] of [
 [[newRow,{...newRow,row:6}],fixed,/ripetuta/],
 [[newRow],[],/almeno un modello/],
 [[{row:2,values:['999','Verdi','Anna',24,'CASSA']}],[],/già presente/],
 [[{row:2,values:['999','Rossi','Anna',0,'CASSA']}],[],/Ore settimanali/],
 [[{row:2,values:['999','Rossi','Anna',24,'INVENTATO']}],[],/non configurato/],
 [[newRow],[{row:5,values:['00042','B','MER','14:00','09:00']}],/invertite/],
 [[newRow],[{row:4,values:['999','A','LUN','09:00','13:00']}],/deve comparire/],
]){
 r=inspect(state,{people:rows,shifts});assert.match(r.errors[0].message,error);
 assert.throws(()=>stage(state,r),/Correggi/);
}
console.log('PASS Excel: nuovo, aggiornamento per matricola, zeri iniziali, orari A/B/C, errori bloccanti, ferie e orari esistenti conservati');

const modern={row:2,values:['00123','Rossi','Anna',30,'CASSA','Fisso','','','','5','2']};
modern.values[at('Riposo MAR')]='Sì';
modern.values[at('Riposo VEN')]='Sì';
const abc=['A','B','C'].flatMap(letter=>['LUN','MER','GIO','SAB','DOM'].map(day=>({row:2,values:['00123',letter,day,'09:00','15:00']})));
let preview=inspect(state,{people:[modern],shifts:abc});
assert.deepEqual(preview.errors,[]);
let imported=stage(state,preview);
assert.deepEqual(imported.turni_db['Rossi Anna'].off_days_fissi,['MAR','VEN']);
assert.equal(imported.turni_db['Rossi Anna'].turni.C.DOM.u1,'15:00');
let patch={row:3,values:['00123']};patch.values[at('Riposo MAR')]='No';
preview=inspect(imported,{people:[patch],shifts:[]});
assert.deepEqual(preview.errors,[]);
imported=stage(imported,preview);
assert.deepEqual(imported.turni_db['Rossi Anna'].off_days_fissi,['VEN']);
const bad=inspect(state,{people:[modern],shifts:[{row:5,values:['00123','C','VEN','09:00','15:00']}]});
assert.match(bad.errors[0].message,/VEN è un riposo fisso/);
modern.values[10]='1';
assert.match(inspect(state,{people:[modern],shifts:[]}).errors[0].message,/devono essere 2/);
console.log('PASS tendine riposi multipli, aggiornamento di un solo giorno, tre schemi e controllo incompatibilità');
