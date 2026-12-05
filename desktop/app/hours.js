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
const api={SLOTS,startMin,endMin,slotMinutes,segments,rowMinutes,rowHours,invalidSlots,r2};
root.GOPVHours=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
