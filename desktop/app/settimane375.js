/* Revisione straordinaria 17/12, blocco C — catalogo unico dei dati di una settimana (GOPVWeekData).
 * I dati di una settimana sono in più contenitori del database (compatibilità con gli archivi esistenti: nessuna migrazione).
 * Questo modulo li elenca in UN punto, con la regola di ogni operazione, così cancellare, ripristinare o controllare una
 * settimana tocca sempre gli stessi dati:
 *  - piano      turni (settimana aperta: entries; le altre: week_archive) e stato (week_status_by_week)
 *  - calcolo    riferimenti al calcolo Colab che ha prodotto i turni (straordinari_v375)
 *  - decisioni  scelte di «Prepara la settimana» (coperture forzate, minimi di fascia, prese d'atto, riposi)
 *  - bozza      rotazioni e storico turni NON consolidati
 *  - storico    PROTETTO: versioni pubblicate/consuntivo, storico e rotazioni consolidati (mai toccati da queste operazioni)
 *  - calendario eccezioni della settimana e fotografia della settimana definitiva (gestiti dal calendario)
 * Operazioni: clear (Cancella settimana) toglie piano, stato, calcolo e bozza; tiene decisioni, storico e calendario.
 * restore (ripristino di una settimana da un punto) riporta piano, calcolo, decisioni e bozza com'erano nel punto.
 */
(function(root){
'use strict';
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const RX=/^\d{4}-\d{2}-\d{2}$/;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
// [percorso, categoria, etichetta]
const STORES=[
 ['week_archive','piano','turni archiviati'],
 ['week_status_by_week','piano','stato della settimana'],
 ['straordinari_v375','calcolo','straordinari autorizzati dal calcolo'],
 ['prima_colab_v406','calcolo','copia della settimana prima dell’import da Colab'],
 ['coperture_forzate_v92','decisioni','coperture forzate'],
 ['minimi_fascia_v92','decisioni','minimi di fascia'],
 ['prese_atto_v94','decisioni','prese d’atto'],
 ['riposi_v94','decisioni','riposi decisi'],
 ['rotazioni_draft','bozza','rotazioni in bozza'],
 ['storico_turni_draft','bozza','storico turni in bozza'],
 ['versioni_settimana_v271','storico','versioni pubblicate e consuntivo'],
 ['storico_turni','storico','storico turni consolidato'],
 ['rotazioni_history','storico','rotazioni consolidate'],
 ['calendario_v330.settimane','calendario','eccezioni della settimana'],
 ['calendario_v330.congelate','calendario','fotografia della settimana definitiva'],
 ['produttivita.annual86.overrides','calendario','dati specifici della settimana (budget, eventi)']];
const CLEAR=new Set(['piano','calcolo','bozza']),RESTORE=new Set(['piano','calcolo','decisioni','bozza']);
function box(S,p,make){let o=S;const ks=p.split('.');for(let i=0;i<ks.length;i++){const k=ks[i];
  if(o[k]==null||typeof o[k]!=='object'){if(!make)return null;o[k]={};}o=o[k];}return o;}
function get(S,p,w){return box(S||{},p,false)?.[w];}
function set(S,p,w,v){if(v===undefined){const b=box(S,p,false);if(b)delete b[w];return;}box(S,p,true)[w]=clone(v);}
function isFinal(st){return st==='validata'||st==='pubblicata';}
function statusOf(S,w){return S?.week_status_by_week?.[w]||(S?.week_start===w?S.week_status:'')||S?.week_archive?.[w]?.status||'bozza';}
function entriesOf(S,w){return S?.week_start===w?S.entries:S?.week_archive?.[w]?.entries;}
const has=e=>!!e&&DAYS.some(g=>(e[g]||[]).some(r=>r?.dipendente&&(r.e1||r.e2||r.causale)));
/** Cosa esiste nel database per una settimana: [{path,cat,label,present}] + turni (settimana aperta o archivio). */
function inventory(S,w){const out=STORES.map(([path,cat,label])=>({path,cat,label,present:get(S,path,w)!==undefined}));
 out.unshift({path:S?.week_start===w?'entries':'week_archive.entries',cat:'piano',label:'turni',present:has(entriesOf(S,w))});return out;}
/** Tutte le settimane che hanno almeno un dato, in ordine. */
function weeks(S){const set_=new Set();if(RX.test(S?.week_start||''))set_.add(S.week_start);
 for(const [p] of STORES){const b=box(S||{},p,false);if(b)for(const k of Object.keys(b))if(RX.test(k))set_.add(k);}
 for(const x of S?.status_history||[])if(RX.test(x?.week_start||''))set_.add(x.week_start);return [...set_].sort();}
/** Cancella settimana: piano, stato, calcolo e bozza (decisioni, storico e calendario restano). */
function clear(S,w){for(const [p,cat] of STORES)if(CLEAR.has(cat))set(S,p,w,undefined);
 if(S.last_solver_import_v70?.week_start===w)S.last_solver_import_v70={...S.last_solver_import_v70,overtime_per_employee:{}};return S;}
/** Ripristino della settimana da un punto: piano escluso (lo gestisce salvataggi97.apply), il resto com'era nel punto. */
function restore(cur,old,w){for(const [p,cat] of STORES){if(!RESTORE.has(cat)||p==='week_archive'||p==='week_status_by_week')continue;set(cur,p,w,get(old,p,w));}
 if(cur.last_solver_import_v70?.week_start===w&&JSON.stringify(cur.last_solver_import_v70)!==JSON.stringify(old?.last_solver_import_v70))cur.last_solver_import_v70={...cur.last_solver_import_v70,overtime_per_employee:{}};
 return cur;}
/** Righe dell'anteprima: cosa cambierà oltre ai turni. */
function restoreDiff(cur,old,w){const out=[];for(const [p,cat,label] of STORES){if(!RESTORE.has(cat)||p==='week_archive'||p==='week_status_by_week')continue;
  const a=get(cur,p,w),b=get(old,p,w);if(JSON.stringify(a??null)===JSON.stringify(b??null))continue;
  out.push(b===undefined?`${label}: il punto non le ha, verranno tolte`:a===undefined?`${label}: tornano quelle del punto`:`${label}: tornano com’erano nel punto`);}return out;}
/** Controllo di coerenza tra i contenitori (diagnostica, nessuna modifica). [{w,codice,testo}] */
function check(S){const out=[],push=(w,codice,testo)=>out.push({w,codice,testo});
 for(const w of weeks(S)){const st=statusOf(S,w),e=entriesOf(S,w),v=S?.versioni_settimana_v271?.[w];
  if(isFinal(st)&&!has(e))push(w,'DEFINITIVA_SENZA_TURNI',`Settimana ${st} senza turni salvati.`);
  if(v?.preventivo&&!e)push(w,'PUBBLICATA_POI_CANCELLATA','Turni cancellati dopo la pubblicazione: la versione pubblicata resta conservata.');
  if(S?.straordinari_v375?.[w]&&!has(e))push(w,'CALCOLO_SENZA_TURNI','Straordinari di un calcolo per una settimana senza turni.');
  if(S?.calendario_v330?.congelate?.[w]&&!isFinal(st))push(w,'FOTOGRAFIA_NON_DEFINITIVA','Fotografia presente ma la settimana non è definitiva.');
  if(isFinal(st)&&!S?.calendario_v330?.congelate?.[w])push(w,'DEFINITIVA_SENZA_FOTOGRAFIA','Settimana definitiva senza fotografia delle regole (pubblicata con una versione precedente): si controlla con le regole attuali.');
  if(v?.consuntivo&&!v.preventivo)push(w,'CONSUNTIVO_SENZA_PREVENTIVO','Consuntivo senza versione pubblicata.');}
 return out;}
const api={STORES,inventory,weeks,clear,restore,restoreDiff,check,statusOf};
root.GOPVWeekData=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
