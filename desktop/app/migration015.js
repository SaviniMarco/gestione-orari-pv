/* Migrazione archivio v0.15 (.pvdb Electron) → stato Desktop.
 * Formato v0.15: {schema_version:15, master:<stato senza turni>, weeks:{AAAA-MM-GG:{state,updated_at}}, last_week_start}.
 * - Anagrafica, calendario, regole e produttività arrivano da `master` (fonte permanente v0.15).
 * - La settimana aperta è `last_week_start` (o la più recente); le altre vanno in `week_archive`.
 * - Le settimane importate restano "bozza": la validazione/pubblicazione va rifatta con i controlli attuali.
 *   Lo stato originale è conservato in `stato_originale_v015`.
 */
(function(root){
'use strict';
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const clone=o=>JSON.parse(JSON.stringify(o));
const isObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
function isPvdb(p){return isObj(p)&&isObj(p.weeks)&&('master' in p)&&!('entries' in p);}
function convert(p){
 if(!isPvdb(p))return null;
 const rows=Object.entries(p.weeks).filter(([w,r])=>/^\d{4}-\d{2}-\d{2}$/.test(w)&&isObj(r?.state)).sort(([a],[b])=>a.localeCompare(b));
 const current=(p.last_week_start&&rows.find(([w])=>w===p.last_week_start))||rows.at(-1)||null;
 const base=isObj(p.master)?clone(p.master):current?clone(current[1].state):null;
 if(!base)throw new Error('Archivio v0.15 vuoto: nessuna anagrafica e nessuna settimana.');
 for(const k of ['_tipo','_contenuto','_salvato','_dipPosizioni','_native_master'])delete base[k];
 if(!isObj(base.turni_db))base.turni_db=current&&isObj(current[1].state.turni_db)?clone(current[1].state.turni_db):{};
 const entriesOf=s=>Object.fromEntries(days.map(g=>[g,Array.isArray(s?.entries?.[g])?clone(s.entries[g]):[]]));
 if(current){base.week_start=current[0];base.entries=entriesOf(current[1].state);}
 else{base.week_start=base.week_start||'';base.entries=entriesOf(base);}
 base.week_status='bozza';
 base.week_status_by_week=isObj(base.week_status_by_week)?base.week_status_by_week:{};
 base.week_archive=isObj(base.week_archive)?base.week_archive:{};
 const original={};
 for(const [w,r] of rows){
  const st=r.state.week_status_by_week?.[w]||r.state.week_status||'bozza';original[w]=st;
  base.week_status_by_week[w]='bozza';
  if(current&&w===current[0])continue;
  base.week_archive[w]={schema:'v63_week',week_start:w,status:'bozza',entries:entriesOf(r.state),saved_at:r.updated_at||null,source:'v0.15',label:r.label||w};
 }
 base.stato_originale_v015=original;
 base.migrazione_v015={at:new Date().toISOString(),settimane:rows.length,archivio:p.archive_label||null,app_version:p.app_version||null};
 return base;
}
const api={isPvdb,convert};
root.GOPVMigration015=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
