/* Fonte unica del calcolo ore di un turno (B1).
 * Regola, identica al controllo bloccante del server (week-audit83.js):
 *  - fino a 4 fasce per riga (e1/u1 … e4/u4);
 *  - inizio 00:00–23:59, fine 00:01–24:00 ("24:00" = fine giornata);
 *  - una fascia con fine <= inizio non è valida: vale 0 ore ed è segnalata dal controllo (ORARIO_INVALIDO).
 *    I turni a cavallo della mezzanotte non sono ammessi.
 * Arrotondamento al centesimo solo in visualizzazione (r2): le somme usano i minuti esatti.
 */
(function(root){
'use strict';
const SLOTS=[1,2,3,4];
function startMin(t){const m=/^(\d{1,2}):(\d{2})$/.exec(String(t??'').trim());if(!m)return null;const h=+m[1],n=+m[2];return h<=23&&n<=59?h*60+n:null;}
function endMin(t){const s=String(t??'').trim();if(s==='24:00')return 1440;const v=startMin(s);return v===0?null:v;}
/** Minuti di una fascia; 0 se vuota o non valida. */
function slotMinutes(e,u){const a=startMin(e),b=endMin(u);return a!==null&&b!==null&&b>a?b-a:0;}
/** Fasce valide di una riga, ordinate: [{i,from,to}] in minuti. */
function segments(row){const out=[];for(const i of SLOTS){const a=startMin(row?.['e'+i]),b=endMin(row?.['u'+i]);if(a!==null&&b!==null&&b>a)out.push({i,from:a,to:b});}return out.sort((x,y)=>x.from-y.from);}
/** Minuti lavorati della riga (somma delle fasce valide). */
function rowMinutes(row){let m=0;for(const i of SLOTS)m+=slotMinutes(row?.['e'+i],row?.['u'+i]);return m;}
/** Ore lavorate della riga, non arrotondate. */
function rowHours(row){return rowMinutes(row)/60;}
/** Fasce compilate ma non valide (per messaggi all'utente). */
function invalidSlots(row){return SLOTS.filter(i=>(row?.['e'+i]||row?.['u'+i])&&!slotMinutes(row?.['e'+i],row?.['u'+i]));}
const r2=n=>Math.round(n*100)/100;
/** AU-05 (audit 13/12): ore da minuti interi senza arrotondamenti intermedi (255' = 4,25 h). */
const minToH=m=>Math.round(Number(m)||0)/60;
/** Ore in testo con al massimo 2 decimali e punto decimale (come toFixed, che prima era a 1 decimale: 4,25 → «4.3»):
 *  4.25 → "4.25", 8 → "8", 7.5 → "7.5". Solo per la visualizzazione. */
function fmt(v){const n=Number(v);if(!Number.isFinite(n))return '0';const x=r2(n);return String(Object.is(x,-0)?0:x);}
/** Come fmt con la virgola (testo italiano). */
const fmtIt=v=>fmt(v).replace('.',',');
/** Ore e minuti, unico formato delle ore nel programma (99.2.0): 3.25 → "3:15", 40 → "40:00", -2.5 → "−2:30". */
function hm(v){const n=Number(v);if(!Number.isFinite(n))return '—';const m=Math.round(Math.abs(n)*60);return (n<0&&m?'−':'')+Math.floor(m/60).toLocaleString('it-IT')+':'+String(m%60).padStart(2,'0');}
/** Come hm con il segno: 2.5 → "+2:30", 0 → "0:00". */
const hmSgn=v=>(Math.round(Number(v)*60)>0?'+':'')+hm(v);
/** Ore nel testo: intere senza minuti ("40"), altrimenti ore:minuti ("3:15"). */
function ore(v){const n=Number(v);return Number.isFinite(n)?hm(n).replace(/:00$/,''):'—';}
const oreSgn=v=>(Math.round(Number(v)*60)>0?'+':'')+ore(v);
/** Ore dovute della persona nella settimana, fonte unica per Home e Pianificazione. dueRow = voce «due» del controllo finale.
 *  Chi NON riceve un orario da Colab (escluso dalla pianificazione, gruppo REGIA, «temporaneamente non disponibile») non ha ore
 *  dovute (= quelle pianificate). Chi è solo «escluso dal presidio» (es. il direttore) riceve l'orario: dovute = contratto. */
function dueOf(db,dueRow,planned){db=db||{};
 const excl=!!db.escluso_pianificazione||String(db.gruppo_presidio||'').trim().toUpperCase()==='REGIA'||db.pianificazione==='non_disponibile';
 if(excl&&!dueRow)return planned||0;
 const P=typeof window!=='undefined'?window.GOPV86:globalThis.GOPV86;
 return Number(dueRow?.dovute_h??dueRow?.target??(P?.contractHours?P.contractHours(db):db.fte))||0;}
const api={dueOf,SLOTS,startMin,endMin,slotMinutes,segments,rowMinutes,rowHours,invalidSlots,r2,minToH,fmt,fmtIt,hm,hmSgn,ore,oreSgn};
root.GOPVHours=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
