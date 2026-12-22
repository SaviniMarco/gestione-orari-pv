'use strict';
// Consolidamento RC, Fase 2 (matrice regole, docs/MATRICE_REGOLE.md): incoerenze dimostrate tra programma,
// controllo finale (server), motore e verificatore. Dati sintetici. Ogni blocco falliva sulla versione 746652e.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const audit=require('../app/week-audit83');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const K={chiavi_apertura:true,chiavi_chiusura:true};
function state({v={},l={},split=false,days=5}={}){const entries={};DAYS.forEach((g,i)=>entries[g]=i<days?[split?{dipendente:'X',e1:'09:00',u1:'12:00',e2:'16:00',u2:'19:00'}:{dipendente:'X',e1:'09:00',u1:'13:00'}]:[]);
 const h=split?6*days:4*days;
 return {week_start:'2026-11-23',turni_db:{X:{fte:h,giorni_lav_contratto:days,riposi_min:7-days,matricola:'1',...K}},entries,
  scheduler_cfg:{apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,split?'19:00':'13:00'])),chiuso_gg:{},presidio_min_default:0,chiusura_policy:'riposo_tutti',
  rules_v61:{vincoli:{riposi_minimi:'off',presidio_min_generale:'off',...v},limiti:{...l}}}};}
const codes=r=>[...new Set(r.errors.map(e=>e.code))];
const run=s=>audit.forState(s).auditSchedule();
// 1) predefiniti: se la modalità manca, il controllo finale usava «obbligatoria» dove il programma usa «preferibile»
{const s=state({split:true,l:{max_spezzati_sett:3}});
 a.ok(!codes(run(s)).includes('TROPPI_SPEZZATI'),'max_spezzati_sett senza modalità = preferibile (come programma e motore)');
 s.scheduler_cfg.rules_v61.vincoli.max_spezzati_sett='hard';a.ok(codes(run(s)).includes('TROPPI_SPEZZATI'),'obbligatoria: blocca');
 console.log('PASS predefinito max_spezzati_sett allineato (preferibile) tra controllo finale, programma e motore');}
// 2) limite giorni consecutivi senza valore: 5 come il programma (prima 6 nel controllo finale, motore e verificatore)
{const s=state({days:6,v:{max_giorni_consecutivi:'hard'}});
 a.ok(codes(run(s)).includes('GIORNI_CONSECUTIVI')||run(s).errors.some(e=>/consecutiv/i.test(e.code)),'6 giorni di fila con limite predefinito 5: segnalato');
 s.scheduler_cfg.rules_v61.limiti.max_giorni_consecutivi=6;a.ok(!run(s).errors.some(e=>/consecutiv/i.test(e.code)),'limite 6 configurato: valido');
 console.log('PASS predefinito max_giorni_consecutivi = 5 come nel programma');}
// 3) interfaccia: comandi senza effetto
{const ui=fs.readFileSync(path.join(__dirname,'../app/ui90-rules.js'),'utf8');
 a.ok(!/numIn\(D,\[L\+'presidio_target_default'/.test(ui),'«obiettivo persone» non è più un numero modificabile che nessun calcolo legge');
 const html=fs.readFileSync(path.join(__dirname,'../app/index.html'),'utf8');
 // D-399: la vecchia scheda motore (pagina Scheduler) non c'è più; il minimo chiavi si scrive solo in Regole (limiti)
 // e il calcolo legge prima le Regole: un vecchio valore in scheduler_cfg non le sovrascrive.
 a.ok(!/D\.scheduler_cfg\.apertura_min_chiavi=\+this\.value/.test(html),'nessun campo scrive più il minimo chiavi fuori dalle Regole');
 a.ok(/\[L\+'apertura_min_chiavi','almeno'/.test(ui)&&/\[L\+'chiusura_min_chiavi','almeno'/.test(ui),'minimo chiavi apertura e chiusura modificabile in Regole');
 a.ok(/const _kmin=k=>\{const l=cfg\.rules_v61\?\.limiti\?\.\[k\]/.test(html),'il calcolo legge prima il valore delle Regole');
 console.log('PASS interfaccia: niente comandi senza effetto (obiettivo persone, minimo chiavi nella scheda motore)');}
