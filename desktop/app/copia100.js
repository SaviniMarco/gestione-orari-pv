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

const RS=()=>root.GOPVRisorse||(typeof require==='function'?(()=>{try{return require('./risorse100.js');}catch(_){return null;}})():null);
const it=iso=>iso?`${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`:'';
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const ptm=t=>{const m=String(t||'').match(/^(\d{1,2})[:.](\d\d)$/);return m?+m[1]*60+ +m[2]:-1;};
/** Orario del negozio nel giorno di arrivo (calendario speciale compreso) in minuti, o null se non noto. */
function openOf(D,g,date){const C=CAL();if(C?.resolveDay){try{const o=C.resolveDay(D,date)?.orari?.v;if(o&&!o.chiuso){const a=ptm(o.apertura||o.a||o.dalle),b=ptm(o.chiusura||o.b||o.alle);if(a>=0&&b>a)return {a,b};}}catch(_){}}
 const c=D.scheduler_cfg||{},a=ptm(c.apertura_gg?.[g]||c.apertura||''),b=c.chiusura_gg?.[g]||c.chiusura||'';const bb=b==='24:00'?1440:ptm(b);return a>=0&&bb>a?{a,b:bb}:null;}
/** Fasce orarie in cui la persona non c'è quel giorno (permesso a ore, indisponibilità oraria approvata). */
function partialOf(D,n,date){const e=D.ferie_annuali?.[date.slice(0,4)]?.[n]?.[date];if(!e||typeof e!=='object'||/respint|rifiutat|annull/i.test(String(e.stato||'')))return [];
 const arr=Array.isArray(e.fasce_orarie)&&e.fasce_orarie.length?e.fasce_orarie.map(x=>[ptm(x.dal),ptm(x.al)]):[[ptm(e.fascia_dal),ptm(e.fascia_al)]];return arr.filter(([a,b])=>a>=0&&b>a);}
/** Valutazione di una riga di origine sulla data di arrivo (AU-04, audit 13/12): ogni turno è rivalutato rispetto alla
 *  data di destinazione. Categorie: copiabile · incompatibile (contratto non valido, giorno libero fisso, weekend non
 *  disponibile, assente, negozio chiuso, persona non più in organico) · da_rivalutare (permesso a ore sovrapposto,
 *  turno fuori dall'orario del giorno: si mostra, non si copia da solo) · saltato (cella già decisa: turno, causale, «R»,
 *  turno bloccato). Le ore si contano in minuti interi (AU-05). */
function judge(D,r,g,date,opt){const n=r.dipendente,db=D.turni_db?.[n],segs=H().segments(r).map(s=>[s.from,s.to]),minuti=segs.reduce((z,[a,b])=>z+b-a,0);
 const it0={persona:n,giorno:g,data:date,testo:segText(r),minuti,ore:minuti/60};
 const no=(cat,motivo)=>({...it0,azione:cat==='da_rivalutare'?'rivaluta':'salta',categoria:cat,motivo});
 const cur=(D.entries?.[g]||[]).find(x=>x?.dipendente===n);
 if(!db)return no('incompatibile','non più in anagrafica');
 if(db.escluso_pianificazione||db.attivo===false||(db.cessato&&!db.data_fine_contratto&&!db.data_cessazione))return no('incompatibile','esclusa dalla pianificazione');
 const R=RS(),start=String(db.data_inizio_contratto||db.data_assunzione||'').slice(0,10),end=String(db.data_fine_contratto||db.data_cessazione||'').slice(0,10);
 if(R?.contractActive&&!R.contractActive(db,date))return no('incompatibile',start&&date<start?`assunto dal ${it(start)}`:end&&date>end?`contratto terminato il ${it(end)}`:'contratto non valido in quella data');
 if(closed(D,g,date))return no('incompatibile','negozio chiuso');
 if((db.off_days_fissi||[]).includes(g))return no('incompatibile','giorno libero fisso');
 if((g==='SAB'||g==='DOM')&&db.wk_disponibile===false)return no('incompatibile','non disponibile nel weekend');
 if(absent(D,n,date)&&!partialOf(D,n,date).length)return no('incompatibile','assente (calendario ferie e assenze)');
 if(cur&&(ABS.test(String(cur.causale||''))||cur.riposo_esplicito))return no('saltato',cur.riposo_esplicito?'riposo deciso («R»)':'causale già presente: '+cur.causale);
 if(cur&&cur.solver_mode==='locked')return no('saltato','turno bloccato');
 if(cur&&H().rowMinutes(cur)>0&&!opt.sostituisci)return no('saltato','turno già scritto');
 const part=partialOf(D,n,date).filter(([a,b])=>segs.some(([x,y])=>Math.min(b,y)>Math.max(a,x)));
 if(part.length)return no('da_rivalutare',`indisponibile ${part.map(([a,b])=>hm(a)+'–'+hm(b)).join(', ')} (permesso o indisponibilità a ore)`);
 const op=openOf(D,g,date);if(op&&segs.some(([a,b])=>a<op.a||b>op.b))return no('da_rivalutare',`fuori dall'orario del negozio di quel giorno (${hm(op.a)}–${hm(op.b)})`);
 return {...it0,azione:'copia',categoria:'copiabile',sorgente:{segs,dept:r.dept||r._grp||''}};}
/** Anteprima: cosa si copia e cosa no, con il motivo. Non scrive. */
function plan(D,from,opt={}){const src=entriesOf(D,from);if(!src)throw new Error('Settimana di origine non trovata: '+from);
 const w=D.week_start,rows=[];
 // mai: malattie, ferie e altre causali, «R», attività (occasionali o no), note, deroghe, stato della settimana
 for(let i=0;i<7;i++){const g=DAYS[i],date=addDays(w,i);for(const r of src[g]||[]){if(!r?.dipendente||!(H().rowMinutes(r)>0)||ABS.test(String(r.causale||'')))continue;rows.push(judge(D,r,g,date,opt));}}
 const c=rows.filter(x=>x.azione==='copia'),cnt=k=>rows.filter(x=>x.categoria===k).length,minuti=c.reduce((z,x)=>z+x.minuti,0);
 return {da:from,a:w,opt:{sostituisci:!!opt.sostituisci},righe:rows,copie:c.length,saltate:rows.length-c.length,incompatibili:cnt('incompatibile'),da_rivalutare:cnt('da_rivalutare'),gia_decise:cnt('saltato'),
  minuti,ore:minuti/60};}

/** Applica l'anteprima (dentro GOPVUI.commit). Solo orari e reparto del giorno; nient'altro. Le condizioni si ricontrollano
 *  adesso (AU-04): una riga che nel frattempo non è più copiabile (ferie inserite dopo, contratto cambiato, cella scritta)
 *  non si scrive e finisce in p.ricontrollo con il motivo. */
function apply(D,p){const W=root.GOPVWeek||(typeof require==='function'?require('./ui90-week-model.js'):null);let n=0;
 if(p.a!==D.week_start)throw new Error('La settimana aperta è cambiata: rifai l\'anteprima.');
 const src=entriesOf(D,p.da);p.ricontrollo=[];
 for(const x of p.righe){if(x.azione!=='copia')continue;const r=(src?.[x.giorno]||[]).find(y=>y?.dipendente===x.persona);
  const now=r?judge(D,r,x.giorno,x.data,p.opt||{}):{azione:'salta',motivo:'turno di origine non più presente'};
  if(now.azione!=='copia'||JSON.stringify(now.sorgente.segs)!==JSON.stringify(x.sorgente.segs)){p.ricontrollo.push({persona:x.persona,giorno:x.giorno,motivo:now.motivo||'turno di origine cambiato'});continue;}
  const row=W.writeCell(D,x.persona,x.giorno,{kind:'shift',segs:x.sorgente.segs.map(([a,b])=>[hm(a),hm(b)])});
  if(row){row.copiato_da_v100=p.da;if(x.sorgente.dept&&x.sorgente.dept!==(row._grp||''))row.dept=x.sorgente.dept;n++;}}
 return n;}

const api={sources,plan,apply,yearBefore,mondayOf};
root.GOPVCopia=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
