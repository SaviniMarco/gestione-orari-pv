/* Fase 10 — Definizione UNICA di apertura, chiusura e spezzato e finestra dello storico (D-53).
 * Usata dal programma (storico rotazioni «calcRot63» e «storico anno») e replicata identica nel motore Colab
 * (_v93_shift_flags / _v93_history_week_ok), per turni inseriti a mano e turni calcolati.
 *  - apertura : il turno inizia entro l'orario di apertura del giorno + tolleranza (15 minuti)
 *  - chiusura : il turno finisce dall'orario di chiusura del giorno - tolleranza (15 minuti) in poi
 *  - spezzato : due o più parti con una pausa >= «soglia di conteggio spezzato» (predefinita 120 minuti)
 *  - tipo     : (v96) mattina / pomeriggio / intermedio / spezzato, vedi type()
 *  - storico  : solo settimane PRECEDENTI a quella pianificata e dello stesso anno di riferimento
 *               (anno del giovedì della settimana, ISO 8601: la settimana 29/12/2025-04/01/2026 è del 2026)
 * Prima esistevano tre definizioni diverse (±15'/120'; 10:00/19:00/«ha una seconda fascia»; ultimo quarto d'ora del
 * motore) e lo storico anno usava l'anno del PC (AE-06, AE-07 in docs/AUDIT_EQUITA_ROTAZIONI.md).
 */
(function(root){
'use strict';
const TOL=15,SPLIT=120;
const tm=s=>{const m=String(s??'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
function segments(row){const out=[];for(const [a,b] of [['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']]){const s=tm(row?.[a]),e=tm(row?.[b]);if(s!=null&&e!=null&&e>s)out.push([s,e]);}return out.sort((x,y)=>x[0]-y[0]);}
/** row: turno (e1/u1...); open/close: minuti o "HH:MM"; opt.splitMin: soglia spezzato (minuti). */
function classify(row,open,close,opt={}){
 const s=segments(row);if(!s.length)return{lavora:false,apertura:false,chiusura:false,spezzato:false,minuti:0};
 const o=typeof open==='number'?open:tm(open),c=typeof close==='number'?close:tm(close),tol=opt.tolleranza??TOL,split=Number(opt.splitMin)||SPLIT;
 let gap=0;for(let i=0;i<s.length-1;i++)gap=Math.max(gap,s[i+1][0]-s[i][1]);
 const spezzato=s.length>1&&gap>=split;
 return{lavora:true,apertura:o!=null&&s[0][0]<=o+tol,chiusura:c!=null&&s[s.length-1][1]>=c-tol,spezzato,tipo:type(s,o,c,spezzato),minuti:s.reduce((t,[a,b])=>t+b-a,0)};
}
/** v96 (D-142) tipologia: 'spezzato' (pausa >= soglia; una pausa breve obbligatoria non è uno spezzato), 'mattina'
 * (continuato che non lavora oltre metà giornata + 60'), 'pomeriggio' (non lavora prima di metà giornata − 60'),
 * 'intermedio' (il resto). Identica al motore (_v96_shift_type). */
const ZONA=60;
function type(s,o,c,spezzato){if(!s.length)return null;if(spezzato)return'spezzato';if(o==null||c==null)return'intermedio';
 const mid=(o+c)/2,early=s[0][0]<mid-ZONA,late=s[s.length-1][1]>mid+ZONA;return early&&!late?'mattina':late&&!early?'pomeriggio':'intermedio';}
function monday(iso){const d=new Date(String(iso).slice(0,10)+'T00:00:00Z');if(isNaN(d))return null;d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d;}
/** Anno di riferimento della settimana (anno del giovedì). */
function referenceYear(weekStart){const m=monday(weekStart);if(!m)return null;m.setUTCDate(m.getUTCDate()+3);return m.getUTCFullYear();}
/** true se la settimana «key» può entrare nello storico usato per pianificare «weekStart». */
function historyWeekOk(key,weekStart){const a=monday(key),b=monday(weekStart);if(!a||!b)return false;return a<b&&referenceYear(key)===referenceYear(weekStart);}
const api={classify,referenceYear,historyWeekOk,segments,TOLLERANZA_MIN:TOL,SOGLIA_SPEZZATO_MIN:SPLIT,ZONA_CENTRALE_MIN:ZONA};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV93Rotation=api;
})(typeof window!=='undefined'?window:globalThis);
