'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {retained,prepareImport,timing,profileUpdate}=require('../app/correttiva82');
const html=fs.readFileSync('app/index.html','utf8');
const empty=()=>({LUN:[
 {dipendente:'Manuale',e1:'09:00',u1:'13:00'},
 {dipendente:'Automatico',generated_by_solver:true,e1:'09:00',u1:'13:00'},
 {dipendente:'Assenza',causale:'FORMAZIONE',e1:'09:00',u1:'13:00'},
 {dipendente:'Bloccato',solver_mode:'locked',e1:'09:00',u1:'13:00'}]});
const state={entries:empty()};
assert.equal(retained(state).manual.size,1);
assert.equal(retained(state).cells,2);
assert.equal(retained(state).protectedRows,2);
let kept=prepareImport(state,'keep',()=>{});
assert(kept.has(state.entries.LUN[0]));assert.equal(state.entries.LUN[1].e1,'');
state.entries=empty();prepareImport(state,'replace',()=>{});
assert.deepEqual(state.entries.LUN.map(e=>e.e1),['','','09:00','09:00']);
console.log('PASS 3: modalità conserva/sostituisci, conteggio celle, assenze e blocchi protetti');

const timingOrdinary=timing({dipendenti:10,gruppi:1,score:260,gran_slot_min:15});
assert.equal(timingOrdinary.heavy,false);assert.equal(timingOrdinary.max,1500);
const timingLarge=timing({dipendenti:18,gruppi:4,score:500,gran_slot_min:15},25);
assert(timingLarge.heavy);assert.deepEqual(timingLarge.estimate,[18,25]);
assert.equal(timingLarge.search+timingLarge.reserve,1500);
assert.equal(timing({},5).max,300);
assert.match(html,/tempo_max_a_min:25,tempo_max_b_min:12/);
assert.match(html,/payload.config.budget_a_s=/);
console.log('PASS 2/5: soglia 10 persone, complessità alta e budget ricerca + riserva');

const draft={date_format:'DD/MM/YYYY',causali_map:{FERIE:'FER'}};
const verified=profileUpdate({...draft,confirmed:false},draft,'mark');
assert.equal(verified.confirmed,true);
assert.equal(profileUpdate(verified,{date_format:'YYYY-MM-DD'},true).confirmed,false);
assert.equal(profileUpdate(verified,{causali_map:{FERIE:'FER'}},true).confirmed,true);
assert.equal((html.match(/>Segna profilo verificato<\/button>/g)||[]).length,1);
assert.match(html,/risultato_\.\.\.zip/);
assert.match(html,/updateSaveLabel\(false,e\.message\)/);
console.log('PASS 6/7: wizard unificato, messaggio conflitto e verifica Zucchetti unica');

const el=()=>({children:[],dataset:{},setAttribute(){},append(...xs){this.children.push(...xs)},remove(){this.removed=true}});
const body=el();const win={alert:()=>assert.fail('alert nativo invocato')};
const context={window:win,document:{getElementById:()=>null,createElement:el,body,addEventListener(){}},setTimeout(){}};
vm.runInNewContext(fs.readFileSync('app/correttiva82.js','utf8'),context);
win.alert('<img> errore');
assert.equal(body.children[0].children[0].children[0].textContent,'<img> errore');
assert(!html.includes("confirm('Caso solver pesante"));
console.log('PASS 2: alert informativi reindirizzati a un avviso non bloccante con testo inerte');

const create=(id)=>html.indexOf('id="'+id+'"');assert(create('rif-dip')>=0&&create('arif-dip')>=0);
assert.equal((html.match(/id="rif-dip"/g)||[]).length,1);
assert.match(html,/const dip=document\.getElementById\('arif-dip'\)/);
assert.match(html,/function setModSilent\(\)\{\s*markWeekModified84/);
console.log('PASS 1/9: hook modifiche silenziose e ID distinti per richiesta nuova e modifica');

// Run the actual import routine in addition to its pure planning helper.
const start=html.indexOf("function _schApplyTurni(data"),end=html.indexOf("function markSolverApplied81(",start);
const D={week_start:'2026-11-30',entries:empty(),turni_db:{Manuale:{},Automatico:{},Assenza:{},Bloccato:{}},gruppi_presidio:[]};
const c={D,structuredClone,window:{GOPV82:{prepareImport}},_clearSolverRepartoFields(e){e.generated_by_solver=false;},_fmtRepartoFasceRaw:()=>'',isCausaleWeek:()=>false,setMod(){},_schShowResult(){},markSolverApplied81(){},setTimeout(){}};
vm.createContext(c);vm.runInContext(html.slice(start,end),c);
const result={week_start:D.week_start,turni:{LUN:[
 {nome:'Manuale',e1:'10:00',u1:'15:00'},
 {nome:'Bloccato',e1:'12:00',u1:'16:00',manual_source:'locked'}
]}};
assert(c._schApplyTurni(result,'keep'));
assert.equal(D.entries.LUN[0].e1,'09:00');
assert.equal(D.entries.LUN[1].e1,'');assert.equal(D.entries.LUN[3].e1,'09:00');
D.entries=empty();assert(c._schApplyTurni(result,'replace'));
assert.equal(D.entries.LUN[0].e1,'10:00');assert.equal(D.entries.LUN[3].e1,'09:00');
assert.equal(D.entries.LUN[2].causale,'FORMAZIONE');
assert.equal((html.match(/id="v75-practical"/g)||[]).length,1);
assert.match(fs.readFileSync('app/correttiva82.css','utf8'),/#tabs\{[^}]*overflow-x:auto/);
console.log('PASS 3/8/9: routine effettiva di import, scroll schede e ID dello stile distinti');
