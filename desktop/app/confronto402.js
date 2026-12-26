/* D-402 — Confronto prima/dopo quando si cambia un turno a mano in Pianificazione.
 * measure(): fotografia di ciò che il cambio può toccare (cella, ore della persona, presidio del giorno per negozio e reparto,
 * criticità). diff(): solo quello che è cambiato. Nessuna regola nuova: numeri del controllo finale (GOPVWeekAudit) e delle ore
 * (GOPVHours). Nessuna scrittura.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const req=(k,f)=>root[k]||(typeof require==='function'?require(f):null);
const H=()=>req('GOPVHours','./hours.js'),A=()=>req('GOPVWeekAudit','./week-audit83.js');
const rowFor=(D,g,n)=>(D.entries?.[g]||[]).find(r=>r?.dipendente===n)||null;
// coperture: si leggono come ore mancanti, non come elenco di criticità. Ore di contratto: si leggono nelle ore della persona.
const SKIP=new Set(['PRESIDIO_MINIMO','REPARTO_MINIMO','CASSA_MINIMA','TARGET_REPARTO_HARD','TARGET_CURVA_HARD','ORE_CONTRATTUALI','ORE_CONTRATTUALI_GRANULARITA']);
function cell(row){if(!row)return '—';const s=H().segments(row).map(x=>hm(x.from)+'–'+hm(x.to));return s.join(' ')||String(row.causale||'').trim()||(row.riposo_esplicito?'riposo':'—');}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
/** audit = controllo finale già calcolato per lo stesso stato (Home), se c'è. */
function measure(D,name,g,audit){const au=A().forState(D);audit=audit||au.auditSchedule();const c=au.coverage(g),reparti={};let negozio=0;
 for(const s of c?.slots||[]){negozio+=Math.max(0,s.required-s.have)*c.gran;for(const [k,v] of Object.entries(s.groups||{}))reparti[k]=(reparti[k]||0)+Math.max(0,v.required-v.have)*c.gran;}
 const ore=DAYS.reduce((t,d)=>t+(rowFor(D,d,name)?H().rowHours(rowFor(D,d,name)):0),0);
 const pick=(L,f)=>Object.fromEntries((L||[]).filter(x=>!SKIP.has(x.code)&&(!f||f(x))).map(x=>[x.key,{code:x.code,t:x.message||x.code}]));
 const mine=x=>x.employee===name||String(x.key||'').split('|').includes(name);
 return {cella:cell(rowFor(D,g,name)),ore,dovute:H().dueOf(D.turni_db?.[name],audit.due?.[name],ore),negozio,reparti,chiuso:!c,errori:pick(audit.errors),avvisi:pick(audit.warnings,mine)};}
function diff(b,a,codes){const ok=x=>!codes||codes.has(x.code),nuove=(x,y)=>Object.keys(y).filter(k=>!(k in x)&&ok(y[k])).map(k=>y[k].t);
 const reparti=[...new Set([...Object.keys(b.reparti),...Object.keys(a.reparti)])].map(k=>({reparto:k,prima:b.reparti[k]||0,dopo:a.reparti[k]||0})).filter(x=>x.prima!==x.dopo);
 return {cella:[b.cella,a.cella],ore:[b.ore,a.ore],dovute:a.dovute,negozio:[b.negozio,a.negozio],chiuso:a.chiuso,reparti,nuove:nuove(b.errori,a.errori),risolte:nuove(a.errori,b.errori),avvisi:nuove(b.avvisi,a.avvisi),
  cambiato:b.cella!==a.cella||b.ore!==a.ore||b.negozio!==a.negozio||reparti.length>0};}
const api={measure,diff};root.GOPVConfronto=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
