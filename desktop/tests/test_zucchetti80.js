'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('app/index.html','utf8');
const from=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const D={week_start:'2026-11-23',turni_db:{'Rossi Anna':{matricola:'123'}},entries:{},causali_week:[{nome:'FERIE',zucchetti:'FER'},{nome:'PERMESSO',zucchetti:''}]};
const downloads=[],alerts=[];
const window={};
const ctx=vm.createContext({window,D,DAYS63:['LUN','MAR','MER','GIO','VEN','SAB','DOM'],profile63:()=>({max_fasce:4,confirmed:true,delimiter:';',date_format:'YYYY-MM-DD'}),dateFmt63:d=>d.toISOString().slice(0,10),download63:(name,text)=>downloads.push([name,text]),alert:s=>alerts.push(s),notify:()=>{}});
vm.runInContext(from('function normTime63(t)','function dateFmt63(').split('\n').filter(x=>x.startsWith('function normTime63(')||x.startsWith('function validTime63(')).join('\n')+'\n'+from('function causCode63(e)','window.v63OpenZucchettiProfile=')+from('window.esportaZucchetti=function(force){const a=analyzeZ63()', 'const oldSet63='),ctx);
const entry=values=>[{dipendente:'Rossi Anna',...values}];
for(const [turn,pattern] of [
 [{e1:'14:00',u1:'09:00'},/dopo l’entrata/],
 [{e1:'09:00',u1:'09:00'},/dopo l’entrata/],
 [{e1:'09:00',u1:'12:00',e2:'11:00',u2:'13:00'},/sovrapposta/],
 [{e1:'14:00',u1:'17:00',e2:'09:00',u2:'12:00'},/fuori ordine/],
 [{e1:'12:00'},/incompleta/],
 [{turno:'PERMESSO'},/non mappata/],
]){
 D.entries={LUN:entry(turn)};window.esportaZucchetti(true);
 assert.equal(downloads.length,0);assert.match(alerts.at(-1),pattern);
}
console.log('PASS Zucchetti: export bloccato anche forzando fasce inverse, uguali, sovrapposte, incomplete e causale non mappata');
D.entries={LUN:entry({e1:'0900',u1:'12:00',e2:'12:00',u2:'13:00',e3:'14:00',u3:'15:00',e4:'16:00',u4:'17:00'}),MAR:entry({turno:'RIPOSO'}),MER:entry({turno:'FERIE'})};
window.esportaZucchetti();assert.equal(downloads.length,1);
const rows=downloads[0][1].split('\r\n');assert.equal(rows.length,3);
assert.match(rows[1],/09:00;12:00;12:00;13:00;14:00;15:00;16:00;17:00/);
assert.match(rows[2],/;FER;/);
console.log('PASS Zucchetti: quattro fasce valide e causale esportate, riposo omesso');
