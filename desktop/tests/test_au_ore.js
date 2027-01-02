'use strict';
// AU-05 (audit indipendente 13/12 sulla 98.3.0): durate in minuti interi, arrotondamento solo in visualizzazione e a
// 2 decimali (prima diverse funzioni nuove arrotondavano a 0,1 h: 09:00–13:15 = 4,3 h). Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path'),fs=require('fs');
const app=p=>path.join(__dirname,'..','app',p);
const H=require(app('hours.js'));
for(const [m,h,t] of [[15,.25,'0.25'],[30,.5,'0.5'],[45,.75,'0.75'],[75,1.25,'1.25'],[255,4.25,'4.25'],[450,7.5,'7.5'],[480,8,'8'],[20,1/3,'0.33'],[10,1/6,'0.17']]){
 a.equal(H.minToH(m),h);a.equal(H.fmt(H.minToH(m)),t);a.equal(H.fmtIt(H.minToH(m)),t.replace('.',','));}
a.equal(H.rowMinutes({e1:'09:00',u1:'13:15'}),255);a.equal(H.rowHours({e1:'09:00',u1:'13:15'}),4.25);a.equal(H.rowMinutes({e1:'09:07',u1:'09:52'}),45,'non multipli di 15 ammessi');
console.log('PASS 15\'=0,25 · 30\'=0,50 · 45\'=0,75 · 75\'=1,25 · 255\'=4,25 · 450\'=7,50 · 20\'=0,33 (solo visualizzazione), minuti non multipli di 15');
// Somme: minuti interi sommati, una sola conversione alla fine (3 × 4 h 15 = 12,75 h, non 3 × 4,3 = 12,9).
const O=require(app('outcome93.js'));const sol={turni:{LUN:[{nome:'A',e1:'09:00',u1:'13:15'}],MAR:[{nome:'A',e1:'09:00',u1:'13:15'}],MER:[{nome:'B',e1:'09:00',u1:'13:15'}]}};
a.equal(O.counts(sol).ore,12.75);
console.log('PASS esito Colab: 3 turni da 4 h 15 = 12,75 h');
// Nessuna conversione a 0,1 h rimasta nei moduli del programma (ricerca sistematica, AU-05).
const bad=[];for(const f of fs.readdirSync(path.join(__dirname,'..','app')).filter(f=>f.endsWith('.js'))){const s=fs.readFileSync(app(f),'utf8');
 s.split('\n').forEach((l,i)=>{if(/\/6\)\/10\b/.test(l)||/Math\.round\(v\*10\)\/10\)\.toLocaleString/.test(l))bad.push(`${f}:${i+1}`);});}
a.deepEqual(bad,[],'conversioni ore a un decimale ancora presenti: '+bad.join(', '));
const idx=fs.readFileSync(app('index.html'),'utf8').split('\n').map((l,i)=>[l,i+1]).filter(([l])=>/(eff|ore|tot|totA|totM|hgg|dur|fte|strao|oreQuota|oreHalf|totTurno)\)?\.toFixed\(1\)/.test(l)&&!/fillText/.test(l));
a.deepEqual(idx.map(x=>x[1]),[],'ore a un decimale nelle viste del programma (index.html)');
console.log('PASS nessuna ora arrotondata a 0,1 nei moduli e nelle viste (le percentuali e le coordinate dei grafici restano a 1 decimale)');
