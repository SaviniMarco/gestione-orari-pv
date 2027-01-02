'use strict';
// EV-21 (blocco E): gerarchia comune delle regole tra motore Colab, controllo finale ed esito di qualità. Dati SINTETICI.
const a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
const G=require(app('gerarchia100.js'));const I=require(app('indicatori340.js'));const audit=require(app('week-audit83.js'));
// 1. ordine dei livelli nel motore = ordine della gerarchia
const src=fs.readFileSync(path.join(__dirname,'..','solver','presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'),'utf8');
// v98.5 (RS-16, esperimento A spento): la chiamata ha due liste; quella usata di norma è la seconda (dopo «else»), con
// in coda il livello 5 «stabilità» vuoto finché le opzioni sperimentali sono spente (i livelli vuoti sono scartati).
const m=src.match(/_v91_lex_solve\(\s*model,\s*(?:\(\[[^\]]+\]\s*if\s+_stab_prima\s+else\s*)?\[([^\]]+)\]/);a.ok(m,'chiamata _v91_lex_solve trovata');
a.ok(/tiers = \[\(k, terms\) for k, terms in tiers if terms\]/.test(src),'livelli vuoti scartati');
a.ok(/obj_t5 = \[\]\n\s+_stab_prima = bool\(cfg\.get\('sperimentale_stabilita_prima_del_fabbisogno', False\)\)\n\s+if \(bool\(cfg\.get\('sperimentale_stabilita_livello', False\)\) or _stab_prima\)/.test(src),'livello 5 vuoto con le opzioni sperimentali spente');
const order=[...m[1].matchAll(/\(\s*\d+\s*,\s*(obj_\w+)\s*\)/g)].map(x=>x[1]).filter(x=>x!=='obj_t5'&&x!=='obj_ev408');a.deepEqual(order,G.ENGINE_ORDER);
// D-408: «da evitare se possibile» sta tra obblighi e fabbisogno e c'è solo se qualcuno ha momenti da evitare
a.match(m[1],/\(1, obj_t1\), \(6, obj_ev408\), \(2, obj_t2\)/);a.equal((src.match(/obj_ev408\.append/g)||[]).length,2);
const nb=fs.readFileSync(path.join(__dirname,'..','solver','1_APRI_QUESTO_SU_COLAB.ipynb'),'utf8');a.ok(nb.includes('(1, obj_t1), (6, obj_ev408), (2, obj_t2), (4, obj_eq), (7, obj_sp417), (3, obj_t3)'),'notebook con lo stesso ordine');
console.log('PASS EV-21 motore e notebook: livelli risolti in ordine',order.join(' → '),'= obbligatorie → fabbisogno → equità → qualità');
// 2. esito COMPLETO solo senza mancanze obbligatorie (motore)
a.ok(/'approvabile': code == 'COMPLETO'/.test(src));a.ok(/if att_hard and code == 'COMPLETO':\s*\n\s*code = 'PARZIALE'/.test(src));
console.log('PASS EV-21 motore: approvabile solo con esito COMPLETO; attività obbligatoria scoperta → PARZIALE');
// 3. controllo finale: livello 1 = errori; approvabile ⇔ nessun errore (stessa regola del server)
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function st(v){const e={};DAYS.forEach((g,i)=>e[g]=i<5?[{dipendente:'X',e1:'09:00',u1:'13:00'}]:[]);
 return {week_start:'2026-11-23',turni_db:{X:{fte:20,giorni_lav_contratto:5,riposi_min:2,matricola:'1',chiavi_apertura:true,chiavi_chiusura:true}},entries:e,
  scheduler_cfg:{apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'13:00'])),chiuso_gg:{SAB:true,DOM:true},presidio_min_default:1,chiusura_policy:'riposo_tutti',rules_v61:{vincoli:v||{},limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1}}}};}
const ok=audit.forState(st()).auditSchedule();a.equal(G.approvable(ok),ok.ok);a.equal(G.summary(ok)[1],0);
const bad=st();bad.scheduler_cfg.presidio_min_default=2;const rb=audit.forState(bad).auditSchedule();
a.equal(rb.ok,false);a.equal(G.approvable(rb),false);a.ok(G.summary(rb)[1]>0);
const soft=st({presidio_min_generale:'soft'});soft.scheduler_cfg.presidio_min_default=2;const rs=audit.forState(soft).auditSchedule();
a.equal(G.approvable(rs),rs.ok,'regola preferibile: stesso giudizio del controllo finale');
console.log('PASS EV-21 controllo finale: livello 1 = regole obbligatorie violate; approvabile solo senza, come il server; la stessa regola «preferibile» scende di livello');
// 4. esito di qualità: tutti e soli gli indicatori di livello 1 rendono NON APPROVABILE
for(const k of ['vincoli','presidio','reparti','commerciale','money_time','ore','equita_settimana','equita_anno','preferenze','continuita']){
 const v=I.verdict({indicatori_v100:{indicatori:[{k,etichetta:k,valore:90}]}});a.equal(v.stato==='NON APPROVABILE',G.ofIndicator(k)===1,k);}
console.log('PASS EV-21 esito di qualità: NON APPROVABILE solo per indicatori di livello 1 (stessa gerarchia)');
