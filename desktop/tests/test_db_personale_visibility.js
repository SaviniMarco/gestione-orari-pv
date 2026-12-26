'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','app','index.html'),'utf8');
const chunk=html.slice(html.indexOf('function _safeHtml('),html.indexOf('function _dipKeys('));
const render=html.slice(html.indexOf('function renderDB(){'),html.indexOf('function deleteCausale(nome){'));
assert(chunk.includes('function _syncDipDb('));
assert(render.includes('function renderDB(){'));
const dataFile=process.env.TEST_PERSONALE_JSON||'/mnt/data/RAVENNA_749_DB_MASTER_PERSONALE_19-10-2026.json';
const testData=fs.existsSync(dataFile)?JSON.parse(fs.readFileSync(dataFile,'utf8')):{turni_db:{'ROSSI MARIO':{nome:'ROSSI MARIO',cognome:'ROSSI',nome_dip:'MARIO',fte:40,turni:{A:{},B:{},C:{}}}},_dipOrdine:['ROSSI MARIO']};
const variants=[
 ['senza causali',undefined,undefined],
 ['causali null',null,null],
 ['causali presenti',['FERIE','MALATTIA'],[{nome:'FERIE WEEK',ore:false,tipo:'ferie',zucchetti:'FER'}]],
 ['causali vuote',[],[]]
];
for(const [name,causali,causali_week] of variants){
 const D=JSON.parse(JSON.stringify(testData));
 if(causali!==undefined)D.causali=causali;
 if(causali_week!==undefined)D.causali_week=causali_week;
 const initialPeople=JSON.stringify(D.turni_db);
 const ctx={D,GOPV85:require("../app/realtime85"),GG:['LUN','MAR','MER','GIO','VEN','SAB','DOM'],GGIS:i=>['L','M','M','G','V','S','D'][i],CAUSALE_BEHAVIOR:{},TCaus:c=>c,document:{getElementById(id){return id==='p-db'?{set innerHTML(s){ctx.html=s;}}:null}},setTimeout:()=>{},renderInfoPV:()=>{}};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(chunk+render,ctx);
 vm.runInContext('renderDB()',ctx);
 assert(ctx.html.includes('Dipendenti'),name+' should draw table');
 assert(ctx.html.includes('ROSSI')||ctx.html.includes('CASADIO'),name+' must contain rows');
 assert(ctx.html.includes('Causali assenza'),name+' should draw causes');
 assert.equal(JSON.stringify(D.turni_db),initialPeople,name+' must not change employee data');
 assert(Array.isArray(D.causali)&&Array.isArray(D.causali_week));
 if(causali===undefined||causali===null)assert(D.causali.includes('MALATTIA'));
 if(Array.isArray(causali))assert.equal(D.causali.length,causali.length);
 console.log('OK:',name,'righe dipendenti:',Object.keys(D.turni_db).length);
}
// La pagina non deve nascondere gli errori reali con uno schermo vuoto.
assert(html.includes('Anagrafica temporaneamente non visualizzabile'));
console.log('OK: gestione errore visibile');
