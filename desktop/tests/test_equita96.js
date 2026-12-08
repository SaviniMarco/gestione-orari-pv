'use strict';
// v96 — programma: storico arricchito, persone da pianificare, report equità (dati SINTETICI). Uso: node tests/test_equita96.js
const assert=require('assert'),fs=require('fs'),path=require('path');
globalThis.GOPV93Rotation=require('../app/rotation93.js');globalThis.GOPVFestivi=require('../app/festivi95.js');
const E=require('../app/equita96.js');
const ok=(c,m)=>{assert.ok(c,m);console.log('PASS',m);};
const row=(n,e1,u1,e2='',u2='',causale='')=>({dipendente:n,e1,u1,e2,u2,causale});
// settimana con festività (8 dicembre 2026 = martedì)
const D={week_start:'2026-12-07',scheduler_cfg:{apertura:'09:00',chiusura:'20:00',chiuso_gg:{}},
 turni_db:{'A SINT':{employee_id:'e-a',fte:30,giorni_lav_contratto:5},'B SINT':{employee_id:'e-b',fte:30,giorni_lav_contratto:5,wk_disponibile:false},'C SINT':{employee_id:'e-c',fte:40,giorni_lav_contratto:5}},
 entries:{LUN:[row('A SINT','09:00','15:00'),row('B SINT','14:00','20:00')],MAR:[row('A SINT','09:00','13:00','16:00','20:00'),row('C SINT','','','','','FERIE')],MER:[row('A SINT','12:00','18:00')],GIO:[],VEN:[],SAB:[row('A SINT','09:00','15:00')],DOM:[row('C SINT','','','','','FERIE')]}};
const rot={week_start:D.week_start,dipendenti:{'A SINT':{employee_id:'e-a',giorni:5,sabati:1,domeniche:0}}};
E.enrich(rot,D);const a=rot.dipendenti['A SINT'],b=rot.dipendenti['B SINT'],c=rot.dipendenti['C SINT'];
ok(a.mattine===2&&a.pomeriggi===0&&a.intermedi===1,'storico: mattine/pomeriggi/intermedi con la classificazione unica (spezzato escluso)');
ok(rot.festivi.MAR&&a.festivi===1&&a.festivi_disponibili===1&&c.festivi_disponibili===0,'storico: festività lavorata e disponibile (ferie = non disponibile)');
ok(a.sab_disponibile&&a.dom_disponibile&&a.weekend_libero===0&&b.sab_disponibile===false&&!('weekend_libero' in b),'storico: disponibilità weekend e weekend libero solo se disponibile entrambi i giorni');
ok(c.dom_disponibile===false&&a.contratto_ore===30&&a.contratto_giorni===5&&rot.classificazione==='v96','storico: ferie di domenica = nessuna occasione; contratto della settimana registrato');
// persone da pianificare
const payload={week_start:'2026-12-07',gruppi_presidio:[{nome:'VENDITA'}],dipendenti:[
 {nome:'A SINT',fte:30,gruppo_presidio:'VENDITA'},{nome:'P SINT',fte:20,gruppo_presidio:'VENDITA',escluso_presidio:true},
 {nome:'M SINT',fte:30,gruppo_presidio:'MAGAZZINO'},{nome:'H SINT',fte:40,gruppo_presidio:'VENDITA',pianificazione:'manuale'},
 {nome:'N SINT',fte:24,gruppo_presidio:'VENDITA',pianificazione:'non_disponibile'},{nome:'F SINT',fte:30,gruppo_presidio:'VENDITA',in_ferie_settimana:true}],
 turni_manual_locked:{LUN:[{nome:'A SINT',e1:'09:00',u1:'13:00',e2:'16:00',u2:'18:00'},{nome:'H SINT',e1:'09:00',u1:'17:00'}],MER:[{nome:'A SINT',riposo_esplicito:true}]}};
const p=E.planning(payload),t=p.totali,by=n=>p.persone.find(x=>x.nome===n);
ok(t.persone===6&&t.colab===3&&t.mano===1&&t.no===2,'pianificazione: 3 da Colab (compresi fuori presidio), 1 a mano, 2 non pianificate');
ok(by('P SINT').chi==='colab'&&by('P SINT').presidio==='fuori'&&by('M SINT').chi==='colab'&&by('M SINT').presidio==='fuori'&&t.fuori_presidio_pianificate===2,'escluso dal presidio e reparto fuori presidio: pianificati, non contano');
ok(by('A SINT').ore_mano===6&&by('A SINT').turni_mano===1&&by('A SINT').riposi_mano===1&&t.ore_mano===14,'ore già scritte a mano e riposi decisi conteggiati');
const pl2=E.planning({...payload,config:{max_turno_min:480,chiuso_gg:{DOM:true}},dipendenti:[{nome:'DIR',fte:40,giorni_lav_contratto:5,escluso_presidio:true}],turni_manual_locked:{SAB:[{nome:'DIR',e1:'14:00',u1:'20:00'}]}});
globalThis.GOPV92Feasibility={netHours:()=>34};const pl3=E.planning({...payload,config:{max_turno_min:480,chiuso_gg:{DOM:true}},dipendenti:[{nome:'DIR',fte:40,giorni_lav_contratto:5,escluso_presidio:true}],turni_manual_locked:{SAB:[{nome:'DIR',e1:'14:00',u1:'20:00'}]}});delete globalThis.GOPV92Feasibility;
ok(pl2.persone[0].ore_non_distribuibili===0&&pl3.persone[0].ore_non_distribuibili===2&&pl3.totali.ore_non_distribuibili===2,'ore residue che non entrano nei giorni rimasti segnalate (40 h, 6 h a mano, 4 giorni × 8 h)');
ok(/motivo|scheda|ferie/.test(by('N SINT').motivo)&&/ferie/.test(by('F SINT').motivo),'motivo di ogni esclusione in chiaro');
// export
globalThis.D={turni_db:{'H SINT':{pianificazione:'manuale',contratto_weekend:true}},week_start:'2026-12-07'};
const pay={week_start:'2026-12-07',dipendenti:[{nome:'H SINT'},{nome:'X'}]};E.applyToPayload(pay);
ok(pay.dipendenti[0].pianificazione==='manuale'&&pay.dipendenti[0].contratto_weekend&&pay.dipendenti[1].pianificazione==='auto'&&pay.festivi_settimana.MAR,'file per Colab: pianificazione, contratto weekend, festività della settimana');
delete globalThis.D;
// report
const st=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/storico_equita96.json'),'utf8'));
const r=E.report(st,E.periodOf('anno','2027-01-11'));
ok(r.settimane===9&&r.persone.length===5,'report anno di riferimento: 9 settimane del 2027 (esclusa quella del 2026)');
const pm=Object.fromEntries(r.persone.map(x=>[x.nome,x.misure]));
ok(pm['C SINT'].domeniche.stato==='equilibrato'&&pm['C SINT'].domeniche.limitazioni.includes('contratto solo weekend')&&pm['D SINT'].domeniche.stato==='nd','report: contratto weekend e non disponibili senza debito');
ok(r.persone.find(x=>x.nome==='B SINT').presenza.settimane===4,'report: periodo di presenza del nuovo assunto');
ok(E.report(st,E.periodOf('tutto')).settimane===10&&E.report(st,E.periodOf('mese','2027-02-01')).settimane===4,'report: storico pluriennale e mese');
const html=E.reportHtml(st,{eq96p:'anno'});
ok(/data-eq96-tab/.test(html)&&/Squilibri da guardare/.test(html)&&/da monitorare|da riequilibrare/.test(html),'report: tabella comparativa e solo squilibri significativi');
// collegamenti nel programma
const app=f=>fs.readFileSync(path.join(__dirname,'../app',f),'utf8');
ok(/GOPV96Equita\.enrich\(rot,D\)/.test(app('index.html'))&&/equita96\.js/.test(app('index.html')),'programma: storico arricchito in calcRot63 e modulo caricato');
ok(/p96-pianificazione/.test(app('prepare94.js'))&&/GOPV96Equita\?\.applyToPayload/.test(app('prepare94.js')),'Prepara la settimana: riepilogo persone e file per Colab');
ok(/pianificazione:\['Chi pianifica i turni'/.test(app('ui90-people.js'))&&/GOPV96Equita\.reportHtml/.test(app('ui90-report.js')),'scheda dipendente e Report e storico collegati');
