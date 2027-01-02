'use strict';
// Consolidamento RC, Fase 4: regola domeniche (massimo 2 domeniche di riposo nel mese civile) nei casi limite del
// mandato 12/12: mese con 5 domeniche, settimana a cavallo di mese (lunedì in ottobre, domenica in novembre) e di anno,
// domenica di ferie che non conta, nessun doppio conteggio della settimana in corso. Dati sintetici.
const a=require('node:assert/strict');
const audit=require('../app/week-audit83');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const week=(sun)=>{const e={};DAYS.forEach((g,i)=>e[g]=i<5?[{dipendente:'X',e1:'09:00',u1:'13:00'}]:[]);if(sun==='work')e.DOM=[{dipendente:'X',e1:'10:00',u1:'14:00'}];return e;};
function S(cur,archive,extra={}){const st={week_start:cur,turni_db:{X:{fte:20,giorni_lav_contratto:5}},entries:week(),week_archive:{},week_status_by_week:{},scheduler_cfg:{},...extra};
 for(const [w,sun] of Object.entries(archive)){st.week_archive[w]={status:'pubblicata',entries:week(sun)};st.week_status_by_week[w]='pubblicata';}
 st.week_archive[cur]={status:'bozza',entries:week()};return st;}
const L=(s)=>audit.sundayLedger(s,'X');
// novembre 2026: domeniche 1, 8, 15, 22, 29 (cinque). Settimana 26/10 = lunedì in ottobre, domenica 1/11.
{const s=S('2026-11-23',{'2026-10-26':'rest','2026-11-02':'work','2026-11-09':'rest','2026-11-16':'work'});
 a.deepEqual(L(s).dates,['2026-11-01','2026-11-15'],'settimana a cavallo: conta la domenica 1/11 (mese della domenica)');
 a.equal(L(s).atApproval,'rest');
 const r=audit.forState(s).auditSchedule();a.ok(r.errors.some(e=>e.code==='DOMENICHE_RIPOSO_MESE'),'terza domenica di riposo (22/11) in un mese con 5 domeniche: errore');
 console.log('PASS mese con 5 domeniche e settimana a cavallo di mese: la terza domenica di riposo è bloccata');}
{const s=S('2026-11-23',{'2026-10-26':'rest','2026-11-02':'work','2026-11-09':'work','2026-11-16':'work'});
 a.ok(!audit.forState(s).auditSchedule().errors.some(e=>e.code==='DOMENICHE_RIPOSO_MESE'),'seconda domenica di riposo: ammessa');
 a.deepEqual(L(s).dates,['2026-11-01'],'la settimana in corso non è contata due volte (anche se è nell\'archivio come bozza)');
 console.log('PASS seconda domenica ammessa; settimana in corso non contata due volte');}
// ferie la domenica 15/11: non concorre al limite
{const s=S('2026-11-23',{'2026-10-26':'rest','2026-11-09':'rest'},{ferie_annuali:{'2026':{X:{'2026-11-15':{tipo:'ferie',stato:'approvata'}}}}});
 a.deepEqual(L(s).dates,['2026-11-01'],'domenica di ferie esclusa');
 a.ok(!audit.forState(s).auditSchedule().errors.some(e=>e.code==='DOMENICHE_RIPOSO_MESE'));
 console.log('PASS domenica di ferie non concorre al limite');}
// cambio anno: settimana 28/12/2026 - 03/01/2027. Le domeniche di dicembre non contano per gennaio.
{const s=S('2026-12-28',{'2026-11-30':'rest','2026-12-07':'rest','2026-12-14':'rest','2026-12-21':'work'});
 a.equal(L(s).date,'2027-01-03');a.deepEqual(L(s).dates,[],'nessuna domenica di gennaio prima del 3/1');
 a.ok(!audit.forState(s).auditSchedule().errors.some(e=>e.code==='DOMENICHE_RIPOSO_MESE'));
 console.log('PASS cambio anno: le domeniche di dicembre non contano per gennaio');}
// nuovo assunto dal 10/11: le domeniche prima dell'assunzione non sono riposi
{const s=S('2026-11-23',{'2026-10-26':'rest','2026-11-09':'rest'});
 for(const w of ['2026-10-26','2026-11-09'])s.week_archive[w].contratti={X:{fte:20,data_assunzione:'2026-11-10'}};
 a.deepEqual(L(s).dates,['2026-11-15'],'1/11 prima dell\'assunzione non è un riposo; 15/11 sì');
 console.log('PASS nuovo assunto: le domeniche prima dell\'assunzione non contano come riposi');}
