'use strict';
// Audit coerenza 14/12 (98.4.0), CR-04: stato delle regole interpretato in un solo punto (GOPVDisp.ruleMode/ruleNeed) e
// usato da ferie predittive, controllo finale, controllo preventivo (feasibility92, prepare94). Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
const X=require(app('disponibilita100.js'));global.GOPVDisp=X;global.GOPVRisorse=require(app('risorse100.js'));const W=require(app('week-audit83.js'));
let n=0;const ok=m=>{n++;console.log('PASS',m);};

// 1. stato: rules_v61 autorevole (come _v63_prepare_data del motore), poi config.vincoli col nome del motore, poi predefinito
{const c=(rv,lv)=>({rules_v61:{vincoli:rv,limiti:{apertura_min_chiavi:2}},vincoli:lv});
 a.equal(X.ruleMode(c({},{}),'chiavi_apertura'),'hard');a.equal(X.ruleMode(c({},{}),'max_spezzati_sett'),'soft','predefinito del motore');
 a.equal(X.ruleMode(c({ore_contrattuali:'soft'},{ore_contrattuali:'hard'}),'ore_contrattuali'),'soft','rules_v61 prima del vecchio config.vincoli');
 a.equal(X.ruleMode(c({},{presidio_min_gen:'off'}),'presidio_min_generale'),'off','nome del motore');
 for(const [v,m] of [['obbligatoria','hard'],['preferenziale','soft'],['disattivata','off'],['OFF','off'],[' soft ','soft'],['boh','hard']])a.equal(X.ruleMode(c({chiavi_apertura:v},{}),'chiavi_apertura'),m,v);
 for(const k of ['indisponibilita','ferie_malattia_permessi','formazione_fuori_pv','riposo_11h'])a.equal(X.ruleMode(c({[k]:'off'},{}),k),'hard',k+': sempre obbligatoria come nel motore');
 a.deepEqual(X.ruleNeed(c({},{}),'chiavi_apertura'),{mode:'hard',min:2,severity:'errore'});a.deepEqual(X.ruleNeed(c({chiavi_apertura:'off'},{}),'chiavi_apertura'),{mode:'off',min:0,severity:null});
 a.equal(X.ruleNeed(c({chiavi_apertura:'soft'},{}),'chiavi_apertura').severity,'avviso');
 ok('stato regole: rules_v61 autorevole, nomi del motore, sinonimi, regole di sicurezza sempre obbligatorie, minimo 0 se disattivata');}

// 2. controllo finale: chiavi obbligatorie = errore, preferenziali = avviso (98.4.0: nessun controllo), off = niente
{const ACT={id:'att-001',nome:'Scarico',stato:'attiva',modalita:'fissa',ora_da:'08:00',ora_a:'09:00',persone_min:1,obbligatoria:true,apertura_chiusura:true,ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{abilitate:['A']}};
 const make=v=>({week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'13:00',chiuso_gg:{},rules_v61:{vincoli:v,limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1}}},
  turni_db:{A:{gruppo_presidio:'V'},B:{gruppo_presidio:'V'}},attivita_v100:{catalogo:[ACT],rev:1},
  entries:{LUN:[{dipendente:'A',_grp:'V',e1:'08:00',u1:'12:00',attivita:[{id:'att-001',da:'08:00',a:'09:00'}]},{dipendente:'B',_grp:'V',e1:'09:00',u1:'13:00'}],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]}});
 const k=(v,L)=>W.forState(make(v)).auditSchedule()[L].filter(e=>/^CHIAVI_/.test(e.code)&&/^LUN/.test(e.message)).map(e=>e.code).sort();
 a.deepEqual(k({chiavi_apertura:'hard',chiavi_chiusura:'hard'},'errors'),['CHIAVI_APERTURA','CHIAVI_CHIUSURA']);
 a.deepEqual(k({chiavi_apertura:'soft',chiavi_chiusura:'soft'},'errors'),[]);a.deepEqual(k({chiavi_apertura:'soft',chiavi_chiusura:'soft'},'warnings'),['CHIAVI_APERTURA','CHIAVI_CHIUSURA']);
 a.deepEqual(k({chiavi_apertura:'off',chiavi_chiusura:'off'},'errors'),[]);a.deepEqual(k({chiavi_apertura:'off',chiavi_chiusura:'off'},'warnings'),[]);
 a.deepEqual(k({chiavi_apertura:'off',chiavi_chiusura:'hard'},'errors'),['CHIAVI_CHIUSURA']);
 a.deepEqual(k({chiavi_apertura:'obbligatoria',chiavi_chiusura:'disattivata'},'errors'),['CHIAVI_APERTURA'],'sinonimi');
 ok('controllo finale chiavi: obbligatoria = errore, preferenziale = avviso (98.4.0: ignorata), off = nulla, combinazioni e sinonimi');}

// 3. controllo preventivo (file per Colab): stessa lettura; il vecchio config.vincoli non scavalca la pagina Regole
{const F=require(app('feasibility92.js'));const src=require('fs').readFileSync(app('feasibility92.js'),'utf8');
 a.ok(/X\.ruleMode\(cfg,alt\|\|k,def\)/.test(src),'feasibility92 usa GOPVDisp.ruleMode');a.ok(F);
 const P=require(app('prepare94.js'));const s2=require('fs').readFileSync(app('prepare94.js'),'utf8');a.ok(/X\.ruleMode\(/.test(s2),'prepare94 usa GOPVDisp.ruleMode');a.ok(P);
 ok('controllo preventivo (feasibility92) e prepara settimana (prepare94) leggono lo stato dallo stesso punto');}
console.log(`\n${n} gruppi di controlli superati`);
