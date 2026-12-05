'use strict';
// B1: una sola regola per le ore di turno, identica al controllo bloccante del server.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const H=require('../app/hours');
const cases=[
 ['4 fasce 08-10,11-13,14-16,17-19',{e1:'08:00',u1:'10:00',e2:'11:00',u2:'13:00',e3:'14:00',u3:'16:00',e4:'17:00',u4:'19:00'},8],
 ['notturno 22:00-02:00 (non valido)',{e1:'22:00',u1:'02:00'},0],
 ['18:00-24:00',{e1:'18:00',u1:'24:00'},6],
 ['standard 09-13,14-18',{e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'},8],
 ['quarti d\'ora 09:15-13:45',{e1:'09:15',u1:'13:45'},4.5],
 ['fine uguale inizio',{e1:'10:00',u1:'10:00'},0],
 ['orario invalido 12:99',{e1:'12:00',u1:'12:99'},0],
 ['inizio 24:00 non ammesso',{e1:'24:00',u1:'24:00'},0],
];
for(const [name,row,h] of cases)a.equal(H.rowHours(row),h,name);
a.deepEqual(H.invalidSlots({e1:'22:00',u1:'02:00',e2:'09:00',u2:'10:00'}),[1]);
a.deepEqual(H.segments({e2:'14:00',u2:'18:00',e1:'09:00',u1:'13:00'}).map(x=>x.i),[1,2]);
console.log('PASS hours.js: 4 fasce, 24:00, turni a cavallo di mezzanotte non validi, minuti esatti');
// Nessuna formula ore duplicata deve sopravvivere nel codice dell'interfaccia.
const html=fs.readFileSync(path.join(__dirname,'..','app','index.html'),'utf8');
a.equal((html.match(/ur<es\?ur\+1440:ur|if\(b<a\)b\+=1440|if\(en<s\)en\+=1440/g)||[]).length,0,'formula ore con mezzanotte ancora presente');
a.equal((html.match(/\[\['e1','u1'\],\['e2','u2'\],\['e3','u3'\]\]/g)||[]).length,0,'formula ore a 3 fasce ancora presente');
console.log('PASS nessuna formula ore alternativa in index.html');
const {chromium}=require('playwright'),audit=require('../app/week-audit83');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'hours-b1-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));let b;
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<100&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 b=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined});
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__);
 const got=await p.evaluate(rows=>rows.map(r=>[oreEff({dipendente:'X',...r}),oreGG({dipendente:'X',...r}),slotsPresidio({dipendente:'X',...r}).size/4]),cases.map(c=>c[1]));
 cases.forEach(([name,,h],i)=>{a.equal(got[i][0],h,'oreEff '+name);a.equal(got[i][2],h,'presidio (slot da 15 min) '+name);});
 console.log('PASS interfaccia: oreEff e slot di presidio coincidono con hours.js su tutti i casi');
 const st={week_start:'2026-11-23',turni_db:{X:{fte:40}},entries:{LUN:[{dipendente:'X',e1:'22:00',u1:'02:00'}],MAR:[],MER:[],GIO:[],VEN:[],SAB:[],DOM:[]},scheduler_cfg:{}};
 const r=audit.forState(st).auditSchedule();a.ok(r.errors.some(e=>e.code==='ORARIO_INVALIDO'),'il server deve bloccare la fascia a cavallo di mezzanotte');
 console.log('PASS server: la fascia che vale 0 ore è segnalata come non valida (ORARIO_INVALIDO)');
 a.deepEqual(errors,[],errors.join(' / '));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await b?.close();srv.kill();if(srv.exitCode===null)await new Promise(r=>srv.once('exit',r));fs.rmSync(root,{recursive:true,force:true})});
