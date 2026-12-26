'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync('app/index.html','utf8');
function snippet(a,b){const start=html.indexOf(a),end=html.indexOf(b,start);assert(start>=0&&end>start);return html.slice(start,end);}
const el=()=>({value:'',attrs:{},classList:{toggle(){}},setAttribute(k,v){this.attrs[k]=v;},style:{}});
const nodes=new Map(),element=id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id);};
const D={week_start:'2026-11-23',week_status:'bozza',week_status_by_week:{'2026-11-23':'pubblicata'},entries:{},scheduler_cfg:{solver_strategy:{tempo_max_a_min:45,tempo_max_b_min:12,n_workers:8,gran_slot_final:15}}};
const alerts=[];
const ctx=vm.createContext({document:{getElementById:element},D,ensure63(){},setMod(){},notify(){},alert:s=>alerts.push(s),setModSilent(){},_schCfg:()=>D.scheduler_cfg});
ctx.window=ctx;
ctx.GOPV82=require('../app/correttiva82');ctx.GOPV84Privacy=require('../app/privacy84');
vm.runInContext(fs.readFileSync('app/week-audit83.js','utf8'),ctx);
ctx.document.addEventListener=()=>{};ctx.addEventListener=()=>{};ctx.document.readyState='loading';
function load(a,b){vm.runInContext(snippet(a,b),ctx);}
load('function fmtTime(raw)','// ═══════════');
load('const shiftFields=','function _apriSlotInput(');
load('function _salvaSlotInput(', '// Global mouseup');
load('function currentStatus63(){','const oldAgg63=');
load('async function saveSolverInput81(','// ── IMPORT JSON TURNI DA COLAB');
load('function markSolverApplied81(','function _schShowResult(');
load('function ensure(){D.ui_v66=','function peopleCount()');
load('function salvaImpostazioniAvanzate(){','function ripristinaImpostazioniAvanzate');
load('  window._v61DefaultSolverStrategy=','  window._v61RulesForExport=');
vm.runInContext(fs.readFileSync('app/calcoli96.js','utf8'),ctx);ctx.v72ValidateSolverIdentity=raw=>ctx.GOPV96Runs.validate(raw,D);// D-431: controllo in uso, non più in index.html
const run=code=>vm.runInContext(code,ctx);
for(const prefix of ['me','sip']){
 const v=(k,s)=>{element(prefix+'-'+k).value=s;};
 const read=()=>run(`readShiftEditor('${prefix}')`);
 const button=element(prefix+'-time-apply');
 v('e1','2500');v('u1','1300');assert.equal(read(),null);assert.equal(button.disabled,true);
 assert.equal(element(prefix+'-e1').attrs['aria-invalid'],'true');
 for(const x of ['abcd','9:99','23:5','100000','a0900']){v('e1',x);assert.equal(read(),null,x);}
 v('e1','915');v('u1','');assert.equal(read(),null);assert.match(element(prefix+'-time-error').textContent,/manca l’uscita/);
 v('u1','0900');assert.equal(read(),null);assert.match(element(prefix+'-time-error').textContent,/dopo l’entrata/);
 v('u1','13:00');v('e2','1230');v('u2','1500');assert.equal(read(),null);assert.match(element(prefix+'-time-error').textContent,/sovrapposta/);
 v('e2','1300');v('e4','1600');v('u4','1700');const valid=read();
 assert.equal(valid.e1,'09:15');assert.equal(valid.u4,'17:00');assert.equal(button.disabled,false);
}
const row={_grp:'CASSA',dipendente:'TEST',e1:'08:00',u1:'12:00',e4:'16:00',u4:'17:00'};
D.entries.LUN=[row];let saves=0;ctx.setMod=()=>saves++;ctx._pushHistory=()=>{};ctx.renderDay=()=>{};element('slot-input-popup').remove=()=>{};
element('sip-e1').value='25:00';run("_salvaSlotInput('LUN','CASSA',0)");assert.equal(row.e1,'08:00');assert.equal(saves,0);
element('sip-e1').value='915';run("_salvaSlotInput('LUN','CASSA',0)");assert.equal(row.e1,'09:15');assert.equal(row.u4,'17:00');assert.equal(saves,1);
console.log('PASS entrambi gli editor: validazione immediata, nessuna modifica in caso di errore e quarta fascia mantenuta');

const badge=element('v63-week-state');run('v81RenderWeekState()');assert.match(badge.textContent,/PUBBLICATA/);
D.week_status_by_week[D.week_start]='modificata';run('v81RenderWeekState()');assert.match(badge.textContent,/MODIFICATA/);
D.week_start='2026-11-30';run('v81RenderWeekState()');assert.match(badge.textContent,/BOZZA/);
assert.match(snippet('async function loadDesktopState(){','function installHooks(){'),/v81RenderWeekState/);
console.log('PASS badge: pubblicata, modificata e altra settimana in bozza');

ctx.deepMerge=(obj,defaults)=>{for(const [k,v] of Object.entries(defaults))if(obj[k]===undefined)obj[k]=v;return obj;};
ctx.clone=x=>structuredClone(x);ctx._v61DefaultRules=()=>({limiti:{},vincoli:{},pesi:{}});
for(const [key,value] of Object.entries({tempo_a:5,tempo_b:4,workers:2,gran_slot:30}))element('av-'+key).value=String(value);
run('salvaImpostazioniAvanzate(); _v61EnsureRules();');
assert.equal(D.scheduler_cfg.tempo_max_a_min,5);assert.equal(D.scheduler_cfg.tempo_max_b_min,4);assert.equal(D.scheduler_cfg.n_workers,2);assert.equal(D.scheduler_cfg.gran_slot,30);
assert.equal(D.scheduler_cfg.solver_strategy.tempo_max_a_min,5);
const payloadConfig=run('((cfg)=>({'+snippet('      tempo_max_a_s: (cfg.tempo_max_a_min','      straordinario_b_attivo:')+'}))(D.scheduler_cfg)');
assert.deepEqual(JSON.parse(JSON.stringify(payloadConfig)),{tempo_max_a_s:300,tempo_max_b_s:240,n_workers:2,gran_slot:30});
const prep=require('../app/solver79').prepare;
assert.equal(prep({config:payloadConfig}).config.tempo_probe_a_v72_s,240);
console.log('PASS impostazioni avanzate → configurazione usata dal JSON: A 300 s, B 240 s, 2 thread, 30 min');

(async()=>{
 const results=[];
 ctx.GOPVDesktop={saveState:async()=>({}),saveText:async(file,text,type)=>{results.push({file,data:JSON.parse(text),type});throw new Error('disco di prova non disponibile');}};
 const payload={week_start:D.week_start,solver_input_id:'prova-1',config:payloadConfig};
 ctx.payload=payload;
 assert.equal(await run('saveSolverInput81(payload)'),null);
 assert.equal(D.last_solver_input_id,undefined);assert(!run('v81SolverProgress().exported'));assert.match(alerts.at(-1),/non salvato/);
 ctx.GOPVDesktop.saveText=async(file,text,type)=>{results.push({file,data:JSON.parse(text),type});return '/solver/Input/'+file;};
 assert((await run('saveSolverInput81(payload)')).path);
 assert.equal(results.at(-1).data.config.tempo_max_a_s,300);assert.equal(results.at(-1).type,'solverInput');
 assert(run('v81SolverProgress().exported'));assert(!run('v81SolverProgress().imported'));
 run('markSolverApplied81(payload)');assert(run('v81SolverProgress().imported'));
 ctx.payload={...payload,solver_input_id:'prova-2'};await run('saveSolverInput81(payload)');
 assert(!run('v81SolverProgress().imported'));const id=(k,w)=>{ctx.r={solver_input_id:k,solver_engine_version:'v80_COPERTURA_REPARTI',week_start:w||D.week_start};return run('v72ValidateSolverIdentity(r)');};
 // T-120: vale il risultato di ogni calcolo creato da qui per questa settimana (anche il precedente); gli altri sono respinti
 assert.equal(id('prova-1'),true);assert.equal(id('prova-2'),true);assert.equal(id('prova-9'),false);assert.equal(id('prova-2','2026-12-07'),false);
 D.week_start='2026-12-07';assert(!run('v81SolverProgress().exported'));assert(!run('v81SolverProgress().imported'));
 console.log('PASS wizard: errore disco, file confermato, risultato applicato, nuovo calcolo e cambio settimana');
})().catch(e=>{console.error(e);process.exitCode=1;});
