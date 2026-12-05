/* Orari di apertura: fonte unica (Fase 7, BUG-007).
 * Orario standard del negozio = D.scheduler_cfg.apertura_gg / chiusura_gg / chiuso_gg (letto da controllo, Colab, validazione).
 * Eccezioni di una data = eventi del libro annuale (Chiusura / Apertura straordinaria con orari), già applicati da
 * GOPVWeekAudit.effectiveConfig. La vecchia copia per settimana della Produttività (produttivita.orari_apertura_gg) non è più
 * letta: alla prima apertura viene archiviata in produttivita._orari_apertura_gg_v89 e svuotata. Una versione 89 che riaprisse
 * il database, trovandola vuota, usa a sua volta gli orari del negozio: stessi numeri in entrambe le versioni.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const TEMPLATE='09:00-21:00';// valore predefinito storico della copia Produttività (mai impostato dall'utente)
const ok=t=>/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(String(t||''));
const min=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;};

/** Orario standard di un giorno: {a,b} ("HH:MM") oppure null se chiuso. Senza eventi. */
function base(D,g){const c=D?.scheduler_cfg||{};if(c.chiuso_gg?.[g])return null;
 const a=c.apertura_gg?.[g]||c.apertura||'09:00',b=c.chiusura_gg?.[g]||c.chiusura||'21:00';return ok(a)&&ok(b)&&min(b)>min(a)?{a,b}:null;}
/** Orario effettivo della settimana aperta (eventi compresi), stessa regola del controllo. */
function effective(D,g){const c=root.GOPVWeekAudit?.effectiveConfig?root.GOPVWeekAudit.effectiveConfig(D):D?.scheduler_cfg;return base({scheduler_cfg:c},g);}
/** Imposta l'orario standard (unico punto di scrittura). closed=true chiude il giorno. */
function set(D,g,{a,b,closed}={}){const c=D.scheduler_cfg=D.scheduler_cfg||{};
 if(closed!==undefined)c.chiuso_gg={...(c.chiuso_gg||{}),[g]:!!closed};
 if(a!==undefined||b!==undefined){const cur=base({scheduler_cfg:{...c,chiuso_gg:{}}},g)||{a:'09:00',b:'21:00'};const na=a??cur.a,nb=b??cur.b;
  if(!ok(na)||!ok(nb)||min(nb)<=min(na))throw new Error(`${g}: la chiusura deve essere dopo l’apertura (formato 09:00).`);
  c.apertura_gg={...(c.apertura_gg||{}),[g]:na};c.chiusura_gg={...(c.chiusura_gg||{}),[g]:nb};}
 return base(D,g);}

/** Migrazione idempotente. Restituisce le differenze trovate (giorni in cui la Produttività usava un orario diverso). */
function migrate(D){const p=D?.produttivita;if(!p)return [];const old=p.orari_apertura_gg;
 if(!old||typeof old!=='object'||!Object.keys(old).length)return [];
 const diffs=[];
 for(const g of DAYS){const o=old[g];if(!o?.dal&&!o?.al)continue;const b=base(D,g),dal=o.dal||b?.a,al=o.al||b?.b;
  if(!b||dal!==b.a||al!==b.b){if(`${dal}-${al}`===TEMPLATE)continue;diffs.push({g,prod:`${dal}–${al}`,store:b?`${b.a}–${b.b}`:'chiuso',dal,al});}}
 p._orari_apertura_gg_v89={week:D.week_start||null,values:JSON.parse(JSON.stringify(old)),at:new Date().toISOString()};
 p.orari_apertura_gg={};
 if(diffs.length){const c=D.scheduler_cfg=D.scheduler_cfg||{};c._opening_migration90={week:D.week_start||null,diffs};}
 return diffs;}

/** Trasforma le differenze archiviate in eccezioni (eventi «Apertura straordinaria») per le date della settimana indicata. */
function adoptAsEvents(D){const m=D.scheduler_cfg?._opening_migration90,A=root.GOPV86;if(!m?.week||!A)return 0;let n=0;
 const book=A.book(D.produttivita);
 for(const d of m.diffs){const i=DAYS.indexOf(d.g),date=A.day(m.week,i),y=+date.slice(0,4);if(!ok(d.dal)||!ok(d.al))continue;
  const path=['events',date],old=A.pathVal(A.get(book,y),path);if(old)continue;
  A.apply(book,y,[{path,old,value:{type:'Apertura straordinaria',pct:0,from:d.dal,to:d.al,note:'Da orari della Produttività (migrazione 90)'}}],'Migrazione orari');n++;}
 delete D.scheduler_cfg._opening_migration90;return n;}
function dismiss(D){if(D.scheduler_cfg)delete D.scheduler_cfg._opening_migration90;}

const api={DAYS,base,effective,set,migrate,adoptAsEvents,dismiss};
root.GOPVOpening=api;
if(typeof module==='object'&&module.exports)module.exports=api;
// Migrazione all'apertura del database e dopo ogni caricamento da file.
if(typeof window!=='undefined'){
 const run=()=>{try{const S=typeof D!=='undefined'?D:window.D;/* nessun cambio di stato della settimana: la copia archiviata si salva con la prossima modifica */if(S)migrate(S);}catch(e){console.warn('Migrazione orari',e);}};
 window.addEventListener('gopv-ready',run);
 const wrap=()=>{const f=window.loadState;if(typeof f!=='function'||f.__op90)return;const w=function(){const r=f.apply(this,arguments);try{migrate(arguments[0]);}catch(_){}return r;};w.__op90=true;window.loadState=w;};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wrap);else wrap();
}
})(typeof window!=='undefined'?window:globalThis);
