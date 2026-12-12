/* EV-27 — Copia intelligente della settimana, nella settimana aperta (nessuna schermata nuova: Pianificazione › «Copia da…»).
 * Fonti: settimana precedente, una settimana salvata a scelta, la stessa settimana dell'anno prima.
 * Si copiano SOLO gli orari dei turni (e il reparto del giorno). Mai: malattie, ferie e altre causali, «R», deroghe, note,
 * stati della settimana, attività. Ogni cella è rivalutata sulla settimana di arrivo:
 *  - persona non più in anagrafica / esclusa dalla pianificazione → saltata;
 *  - assente in quel giorno (ferie/permesso approvati nel calendario) → saltata;
 *  - negozio chiuso quel giorno (calendario/orari) → saltata;
 *  - cella già compilata (turno, causale, «R») → lasciata com'è (salvo «sostituisci i turni già scritti»: mai causali e «R»).
 * Anteprima con conteggi e motivi; poi il controllo finale prima/dopo. Applica = una sola modifica (Ctrl+Z annulla).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const H=()=>root.GOPVHours||(typeof require==='function'?require('./hours.js'):null);
const FER=()=>root.GOPVFerie||null,CAL=()=>root.GOPVCal||null;
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i;
const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
function mondayOf(iso){const d=new Date(String(iso).slice(0,10)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
/** Stessa settimana dell'anno prima: il lunedì della stessa settimana ISO (52 settimane prima, stesso giorno della settimana). */
const yearBefore=w=>addDays(w,-364);
function entriesOf(D,w){if(!w)return null;if(D.week_start===w)return D.entries;return D.week_archive?.[w]?.entries||null;}
function sources(D){const w=D.week_start||'';const all=Object.keys(D.week_archive||{}).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&x!==w).sort().reverse();
 const has=x=>!!entriesOf(D,x)&&DAYS.some(g=>(entriesOf(D,x)[g]||[]).some(r=>r?.dipendente&&H().rowMinutes(r)>0));
 return {precedente:has(addDays(w,-7))?addDays(w,-7):null,anno_prima:has(yearBefore(w))?yearBefore(w):null,settimane:all.filter(has)};}
function closed(D,g,date){const C=CAL();if(C?.resolveDay){try{const r=C.resolveDay(D,date);const o=r?.orari?.v;if(o&&o.chiuso)return true;if(o&&o.a)return false;}catch(_){}}
 return !!D.scheduler_cfg?.chiuso_gg?.[g];}
function absent(D,n,date){const F=FER();if(F?.absentOn)return F.absentOn(D,n,date);const e=D.ferie_annuali?.[date.slice(0,4)]?.[n]?.[date];return !!(e&&typeof e==='object'&&/ferie|malattia|permesso|assenza/i.test(String(e.tipo||''))&&String(e.stato||'approvato')!=='respinto');}
const segText=r=>H().segments(r).map(s=>{const f=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');return f(s.from)+'-'+f(s.to);}).join(' ');

/** Anteprima: cosa si copia e cosa no, con il motivo. Non scrive. */
function plan(D,from,opt={}){const src=entriesOf(D,from);if(!src)throw new Error('Settimana di origine non trovata: '+from);
 const w=D.week_start,rows=[];
 for(let i=0;i<7;i++){const g=DAYS[i],date=addDays(w,i);
  for(const r of src[g]||[]){if(!r?.dipendente||!(H().rowMinutes(r)>0)||ABS.test(String(r.causale||'')))continue;const n=r.dipendente,db=D.turni_db?.[n];
   const it={persona:n,giorno:g,data:date,testo:segText(r)};
   const cur=(D.entries?.[g]||[]).find(x=>x?.dipendente===n);
   if(!db){rows.push({...it,azione:'salta',motivo:'non più in anagrafica'});continue;}
   if(db.escluso_pianificazione||db.attivo===false||db.cessato){rows.push({...it,azione:'salta',motivo:'esclusa dalla pianificazione'});continue;}
   if(closed(D,g,date)){rows.push({...it,azione:'salta',motivo:'negozio chiuso'});continue;}
   if(absent(D,n,date)){rows.push({...it,azione:'salta',motivo:'assente (calendario ferie e assenze)'});continue;}
   if(cur&&(ABS.test(String(cur.causale||''))||cur.riposo_esplicito)){rows.push({...it,azione:'salta',motivo:cur.riposo_esplicito?'riposo deciso («R»)':'causale già presente: '+cur.causale});continue;}
   if(cur&&H().rowMinutes(cur)>0&&!opt.sostituisci){rows.push({...it,azione:'salta',motivo:'turno già scritto'});continue;}
   rows.push({...it,azione:'copia',sorgente:{segs:H().segments(r).map(s=>[s.from,s.to]),dept:r.dept||r._grp||''}});}}
 const c=rows.filter(x=>x.azione==='copia');
 return {da:from,a:w,righe:rows,copie:c.length,saltate:rows.length-c.length,ore:Math.round(c.reduce((z,x)=>z+x.sorgente.segs.reduce((y,s)=>y+s[1]-s[0],0),0)/6)/10};}

/** Applica l'anteprima (dentro GOPVUI.commit). Solo orari e reparto del giorno; nient'altro. */
function apply(D,p){const W=root.GOPVWeek||(typeof require==='function'?require('./ui90-week-model.js'):null);let n=0;
 if(p.a!==D.week_start)throw new Error('La settimana aperta è cambiata: rifai l\'anteprima.');
 const f=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 for(const x of p.righe){if(x.azione!=='copia')continue;const row=W.writeCell(D,x.persona,x.giorno,{kind:'shift',segs:x.sorgente.segs.map(([a,b])=>[f(a),f(b)])});
  if(row){row.copiato_da_v100=p.da;if(x.sorgente.dept&&x.sorgente.dept!==(row._grp||''))row.dept=x.sorgente.dept;n++;}}
 return n;}

const api={sources,plan,apply,yearBefore,mondayOf};
root.GOPVCopia=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
