'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('app/index.html','utf8');
const blocks=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];for(const [i,b]of blocks.entries())new vm.Script(b[2],{filename:'script '+i});
let passed=0;function test(name,fn){fn();passed++;console.log('PASS '+name);}
const ctx={console,Date,Math,JSON,Number,String,Map,Set,Object,Array,alert:()=>{},setTimeout:()=>{},document:{readyState:'loading',addEventListener:()=>{}},D:{}};ctx.window=ctx;ctx.addEventListener=()=>{};vm.createContext(ctx);vm.runInContext(fs.readFileSync('app/hours.js','utf8'),ctx);vm.runInContext(fs.readFileSync('app/limiti408.js','utf8'),ctx);vm.runInContext(fs.readFileSync('app/week-audit83.js','utf8'),ctx);vm.runInContext(blocks.find(x=>x[1].includes('v70-hard-validation-js'))[2],ctx);
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function base(){ctx.D={week_start:'2026-09-28',entries:Object.fromEntries(days.map(g=>[g,[]])),turni_db:{'TEST UNO':{employee_id:'t1',matricola:'001',fte:20,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA'}},scheduler_cfg:{apertura:'09:00',chiusura:'19:00',presidio_min_fasce:0,rules_v61:{vincoli:{presidio_min_generale:'off',reparti_min:'off',cassa_min:'off',riposo_settimanale:'off',max_spezzati_sett:'off',zucchetti_matricola:'off',chiavi_apertura:'off',chiavi_chiusura:'off'}}},gruppi_presidio:[]};for(const g of days.slice(0,5))ctx.D.entries[g]=[{dipendente:'TEST UNO',e1:'09:00',u1:'13:00'}];return ctx.D;}
const audit=()=>ctx.v70AuditScheduleHard(false);const has=c=>audit().errors.some(x=>x.code===c);
test('Orario base 20h corretto',()=>{base();assert.equal(audit().errors.length,0);});
test('RC-01 chiavi obbligatorie senza abilitati',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.chiavi_apertura='hard';assert(has('CHIAVI_APERTURA'));assert(!has('CHIAVI_CHIUSURA'));});
test('Fascia incompleta',()=>{base().entries.LUN[0].u1='';assert(has('FASCIA_INCOMPLETA'));});
test('Orario malformato',()=>{base().entries.LUN[0].u1='12:99';assert(has('ORARIO_INVALIDO'));});
test('Fasce sovrapposte',()=>{Object.assign(base().entries.LUN[0],{e2:'12:00',u2:'15:00'});assert(has('FASCE_SOVRAPPOSTE'));});
test('Riga duplicata',()=>{const d=base();d.entries.LUN.push({...d.entries.LUN[0]});assert(has('RIGA_DUPLICATA'));});
test('Fuori apertura',()=>{base().entries.LUN[0].e1='08:00';assert(has('FUORI_APERTURA'));});
test('Giorno chiuso',()=>{base().scheduler_cfg.chiuso_gg={LUN:true};assert(has('TURNO_GIORNO_CHIUSO'));});
test('Weekend non disponibile',()=>{const d=base();d.turni_db['TEST UNO'].wk_disponibile=false;d.entries.DOM=[{...d.entries.LUN[0]}];assert(has('WEEKEND_NON_DISPONIBILE'));});
test('Ore contrattuali insufficienti',()=>{base().entries.VEN=[];assert(has('ORE_CONTRATTUALI'));});
test('Formazione fuori presidio non doppia detrazione',()=>{const d=base();d.entries.LUN[0].causale='FORMAZIONE';d.ferie_annuali={'2026':{'TEST UNO':{'2026-09-28':{tipo:'formazione',ore:4,stato:'approvata'}}}};assert(!has('ORE_CONTRATTUALI'));});
test('Ferie giornata riducono target',()=>{const d=base();d.entries.LUN[0]={dipendente:'TEST UNO',causale:'FERIE'};assert(!has('ORE_CONTRATTUALI'));});
test('Permesso 1h riduce target solo di 1h',()=>{const d=base();d.entries.LUN[0].u1='12:00';d.ferie_annuali={'2026':{'TEST UNO':{'2026-09-28':{tipo:'permesso_ore',ore:1,stato:'approvata',fascia_dal:'12:00',fascia_al:'13:00'}}}};assert(!has('ORE_CONTRATTUALI'));});
test('Permesso parziale non giornata intera',()=>{const d=base();d.entries.LUN[0].u1='12:00';d.ferie_annuali={'2026':{'TEST UNO':{'2026-09-28':{tipo:'permesso',ore:1,stato:'approvata',fascia_dal:'12:00',fascia_al:'13:00'}}}};assert(!has('ORE_CONTRATTUALI'));});
test('Indisponibilità oraria sovrapposta',()=>{const d=base();d.ferie_annuali={'2026':{'TEST UNO':{'2026-09-28':{tipo:'indisp_oraria',stato:'approvata',fascia_dal:'10:00',fascia_al:'11:00'}}}};assert(has('INDISPONIBILITA_ORARIA'));});
test('Ferie violate',()=>{const d=base();d.ferie_annuali={'2026':{'TEST UNO':{'2026-09-28':{tipo:'ferie',stato:'approvata'}}}};assert(has('ASSENZA_VIOLATA'));});
test('Segmento oltre 6h',()=>{base().entries.LUN[0].u1='16:00';assert(has('SEGMENTO_OLTRE_6H'));});
test('Spezzato corto vietato (turno di Colab)',()=>{Object.assign(base().entries.LUN[0],{u1:'11:00',e2:'13:00',u2:'15:00',generated_by_solver:true});assert(has('SPEZZATO_SOTTO_6H'));});
// v97 (D-310/D-311): pausa fino a 1 h = turno con pausa, non spezzato; turno scritto a mano = decisione: avviso, non errore.
test('Pausa di 1 ora non è uno spezzato',()=>{Object.assign(base().entries.LUN[0],{u1:'11:00',e2:'12:00',u2:'14:00',generated_by_solver:true});const r=audit();assert(!r.errors.some(x=>x.code==='SPEZZATO_SOTTO_6H')&&!r.warnings.some(x=>x.code==='SPEZZATO_SOTTO_6H'));assert(!r.errors.some(x=>x.code==='PARTE_SPEZZATO_CORTA')&&r.warnings.some(x=>x.code==='PARTE_SPEZZATO_CORTA'));});
test('Turno a mano fuori regola = avviso',()=>{Object.assign(base().entries.LUN[0],{u1:'11:00',e2:'13:00',u2:'15:00'});const r=audit();assert(!r.errors.some(x=>x.code==='SPEZZATO_SOTTO_6H')&&r.warnings.some(x=>x.code==='SPEZZATO_SOTTO_6H'&&/tua decisione/.test(x.message||x.text||JSON.stringify(x))));});
test('Turno a mano oltre 6 h di fila resta errore (legge)',()=>{base().entries.LUN[0].u1='16:00';assert(has('SEGMENTO_OLTRE_6H'));});
console.log('TOTAL '+passed+' controlli funzionali + '+blocks.length+' script sintatticamente validi');
test('Formazione non copre presidio',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.presidio_min_generale='hard';d.scheduler_cfg.presidio_min=1;d.entries.LUN[0].causale='FORMAZIONE';assert(audit().errors.some(x=>x.code==='PRESIDIO_MINIMO'&&x.day==='LUN'&&x.time==='09:00'));});
test('Presidio insufficiente rilevato',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.presidio_min_generale='hard';assert(has('PRESIDIO_MINIMO'));});
test('Cassa non coperta rilevata',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.cassa_min='hard';d.gruppi_presidio=[{nome:'CASSA',min_persone:1}];assert(has('CASSA_MINIMA'));});
test('Chiavi apertura mancanti rilevate',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.chiavi_apertura='hard';d.turni_db['TEST UNO'].chiavi_apertura=true;d.entries.LUN[0].e1='10:00';assert(has('CHIAVI_APERTURA'));});
// Controllo di identità del risultato: quello in uso è in calcoli96.js (D-431: tolta la versione coperta di index.html).
vm.runInContext(fs.readFileSync('app/calcoli96.js','utf8'),ctx);ctx.v72ValidateSolverIdentity=raw=>ctx.GOPV96Runs.validate(raw,ctx.D);
const created=()=>{const d=base();d.last_solver_input_id='input-1';d.ui_v66={...(d.ui_v66||{}),solver_by_week:{'2026-09-28':{input_id:'input-1',identity_map:{}}}};return d;};
test('Output di un altro calcolo respinto',()=>{created();assert.equal(ctx.v72ValidateSolverIdentity({solver_input_id:'input-2',solver_engine_version:'v80_COPERTURA_REPARTI',week_start:'2026-09-28'}),false);});
test('Output di un’altra settimana respinto',()=>{created();assert.equal(ctx.v72ValidateSolverIdentity({solver_input_id:'input-1',solver_engine_version:'v80_COPERTURA_REPARTI',week_start:'2026-10-05'}),false);});
test('Output corrispondente accettato',()=>{created();assert.equal(ctx.v72ValidateSolverIdentity({solver_input_id:'input-1',solver_engine_version:'v80_COPERTURA_REPARTI',week_start:'2026-09-28'}),true);});
const core={causaleInfo:()=>({ore:true}),isCausaleWeek:()=>true,causaleWeekInfo:()=>({ore:true})};vm.createContext(core);vm.runInContext(fs.readFileSync('app/hours.js','utf8'),core);
vm.runInContext(html.slice(html.indexOf('const pt=s=>'),html.indexOf('function localDateKey'))+html.slice(html.indexOf('function oreEff(entry){'),html.indexOf('// Ore del turno originale')),core);
test('Quattro fasce conteggiate anche per causale week',()=>{assert.equal(core.oreEff({e1:'09:00',u1:'10:00',e2:'11:00',u2:'12:00',e3:'13:00',u3:'14:00',e4:'15:00',u4:'16:00'}),4);});
test('Ora 12:99 non entra nel calcolo ore',()=>{assert.equal(core.oreEff({e1:'09:00',u1:'12:99'}),0);});
test('Presidio generale conta il reparto assegnato per fascia, non quello anagrafico',()=>{
 const d=base();d.scheduler_cfg.presidio_min_default=1;d.scheduler_cfg.rules_v61.vincoli.presidio_min_generale='hard';
 d.gruppi_presidio=[{nome:'VENDITA',vincolo_min_attivo:false},{nome:'MAGAZZINO',segue_curva_ingressi:false,vincolo_min_attivo:false}];
 d.entries.LUN[0].reparti_assegnati=[{gruppo:'MAGAZZINO',da:'09:00',a:'10:00'}];
 const gaps=audit().errors.filter(x=>x.code==='PRESIDIO_MINIMO'&&x.day==='LUN');
 assert(gaps.some(x=>x.time==='09:00'));assert(!gaps.some(x=>x.time==='10:00'));
});
// v97 (P1-2): riposo di 11 h sempre obbligatorio; massimo per tipologia di turno (regola generale e scheda persona).
test('Riposo 11 h resta obbligatorio anche se impostato «Disattivata»',()=>{const d=base();d.scheduler_cfg.rules_v61.vincoli.riposo_11h='off';d.scheduler_cfg.chiusura='23:00';
 Object.assign(d.entries.LUN[0],{e1:'17:00',u1:'23:00',generated_by_solver:true});Object.assign(d.entries.MAR[0],{e1:'09:00',u1:'13:00',generated_by_solver:true});assert(has('RIPOSO_11H'));});
vm.runInContext(fs.readFileSync('app/rotation93.js','utf8'),ctx);
test('Massimo chiusure per persona',()=>{const d=base();(d.scheduler_cfg.rules_v61.limiti=d.scheduler_cfg.rules_v61.limiti||{}).max_chiusure_sett=1;d.scheduler_cfg.rules_v61.vincoli.tipologie_settimana='hard';
 for(const g of ['LUN','MAR'])Object.assign(d.entries[g][0],{e1:'15:00',u1:'19:00',generated_by_solver:true});
 assert(audit().errors.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'&&/2 chiusure nella settimana, massimo 1/.test(x.message)));
 d.turni_db['TEST UNO'].max_chiusure_sett=2;assert(!audit().errors.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'),'valore della scheda persona');
 d.turni_db['TEST UNO'].max_chiusure_sett=1;d.scheduler_cfg.rules_v61.vincoli.tipologie_settimana='soft';assert(audit().warnings.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'));});
console.log('FINAL TOTAL '+passed+' controlli funzionali');
