'use strict';
// Consolidamento RC, Fase 5 (estensione di RC-03 ai riepiloghi): le ore del turno erano arrotondate a 2 decimali
// giorno per giorno (oreGG) e i totali del riepilogo sommavano valori già arrotondati. Con orari a 5/10 minuti il totale
// non era la somma dei dettagli non arrotondati. Dati sintetici; funzioni estratte da index.html.
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const H=require('../app/hours');
const html=fs.readFileSync(require('node:path').join(__dirname,'../app/index.html'),'utf8');
const grab=re=>{const m=html.match(re);a.ok(m,'funzione non trovata: '+re);return m[0];};
const code=[grab(/const r2=\(n\)=>Math\.round\(n\*100\)\/100;/),grab(/function oreGG\(entry\)\{[\s\S]*?\n\}/),grab(/function wkTotali\(nome\)\{[\s\S]*?\n\}/)].join('\n');
const GG=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const D={turni_db:{A:{fte:21},B:{fte:21},C:{fte:21}},entries:{}};
GG.forEach((g,i)=>D.entries[g]=i<5?['A','B','C'].map(n=>({dipendente:n,e1:'09:00',u1:'13:10'})):[]);
const ctx={GG,D,GOPVHours:H,tipoOre:e=>e.e1?'effettive':'',isCausaleWeek:()=>false,causaleWeekInfo:()=>null,_calendarTipoForEntry:()=>null,
 _oreAssenzaNormalizzateSettimana:()=>({}),_isRiposoStrutturale:()=>false,_orePerGiornoFerie:()=>0,causaleInfo:()=>({tipo:''}),mb:(e,u)=>H.slotMinutes(e,u)/60};
vm.runInNewContext(code+';this.oreGG=oreGG;this.wkTotali=wkTotali;',ctx);
// 09:00-13:10 = 250 minuti = 4,1667 h al giorno; 5 giorni = 1250 minuti = 20,8333 h a persona; 3 persone = 62,5 h
a.equal(Math.round(ctx.oreGG(D.entries.LUN[0])*60),250,'oreGG in minuti interi');
const w=ctx.wkTotali('A');a.equal(Math.round(w.raw.eff*60),1250);a.equal(w.eff,20.83,'dettaglio mostrato 20,83');
const tot=['A','B','C'].reduce((t,n)=>t+ctx.wkTotali(n).raw.eff,0);
a.equal(Math.round(tot*100)/100,62.5,'totale = somma dei dettagli non arrotondati (62,50 h, prima 62,55 h)');
D.turni_db.A.fte=20;a.equal(Math.round(ctx.wkTotali('A').raw.strao*60),50,'contratto 20 h: 50 minuti oltre, in minuti esatti');
console.log('PASS riepilogo: ore del turno in minuti interi, totale = somma dei dettagli non arrotondati (3 × 20 h 50 min = 62,50 h)');
