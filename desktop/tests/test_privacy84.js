'use strict';
const A=require('node:assert/strict'),{anonymize,restore}=require('../app/privacy84');
const name='Rossi Niccolò',historical='Verdi Anna';
const payload={
 dipendenti:[{nome:name,employee_id:'mat-00042',matricola:'00042',note_scheduler:'Rossi, 00042',fte:20}],
 calendar_v63:{ferie_annuali:{2030:{[name]:{'2030-01-07':{employee_id:'mat-00042',tipo:'ferie',note:'Niccolò'}}}},richieste_ferie:[{dipendente:historical,notes:'Dati Anna'}]},
 rotazioni_v63:{rotazioni_history:{week:{dipendenti:{[historical]:{employee_id:'old-ana',sabato:1},[name]:{employee_id:'mat-00042',sabato:2}}}}},
 config:{chiusura_dip_policy_gg:{LUN:{[name]:'riposo'}}},
 turni_manual_locked:{LUN:[{nome:name,e1:'09:00',u1:'13:00'}]},rotation_memory_v74:{employee_ids:['mat-00042']}
};
const p=anonymize(payload,{turni_db:{[name]:{employee_id:'mat-00042'}}});
const raw=JSON.stringify(p.payload);
for(const secret of ['Rossi','Niccolò','00042','Verdi','Anna','old-ana','mat-00042'])A(!raw.includes(secret),secret);
const alias=p.payload.dipendenti[0].nome;
A.equal(p.payload.turni_manual_locked.LUN[0].nome,alias);
A.equal(p.payload.config.chiusura_dip_policy_gg.LUN[alias],'riposo');
A.equal(p.payload.dipendenti[0].employee_id,p.payload.rotation_memory_v74.employee_ids[0]);
const out=restore({turni:{LUN:[{nome:alias}]},straordinario_per_dipendente_h:{[alias]:1}},p.map);
A.equal(out.turni.LUN[0].nome,name);A.equal(out.straordinario_per_dipendente_h[name],1);
A.equal(payload.dipendenti[0].matricola,'00042');
console.log('PASS pseudonimi e mappa locale, calendario, storico, turni e straordinari');
