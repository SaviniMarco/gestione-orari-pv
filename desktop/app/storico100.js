/* EV-26 — Storico delle modifiche per operazioni logiche (non battute di tasto) e ripristino che crea una nuova modifica.
 * Ogni modifica fatta dalle schermate (GOPVUI.commit) viene confrontata prima/dopo e registrata come operazioni leggibili:
 *  - turno: persona × giorno della settimana aperta, con la riga prima e dopo (ripristinabile);
 *  - persone / assenze / regole / attività / reparti: «modificati …» (si ripristinano dai punti di ripristino, UX-21).
 * Lo storico sta nello stato (D.storico_v100.ops), quindi si salva nello stesso salvataggio SQLite atomico del resto e segue
 * Annulla/Ripeti. Conservazione controllata: ultime MAX operazioni. Ripristinare un turno NON cancella lo storico: scrive la
 * riga di allora e registra una nuova operazione «ripristino» che rimanda all'originale. Preventivo, pubblicazioni e
 * consuntivo restano in resoconto99 (versioni della settimana), qui non si duplicano.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const MAX=3000;
const W=()=>root.GOPVWeek||null;
const TRACK=[['turni_db','persone','Persone e contratti'],['ferie_annuali','assenze','Ferie e assenze'],['scheduler_cfg','regole','Regole e orari'],
 ['gruppi_presidio','reparti','Reparti e presidi'],['attivita_v100','attivita','Attività operative'],['calendario_v330','calendario','Calendario annuale']];
const FIELDS=['e1','u1','e2','u2','e3','u3','e4','u4','causale','turno','riposo_esplicito','attivita','dept','note'];
const pick=r=>r?Object.fromEntries(FIELDS.filter(k=>r[k]!==undefined&&r[k]!==''&&r[k]!==false).map(k=>[k,JSON.parse(JSON.stringify(r[k]))])):null;
const txt=r=>{if(!r)return '—';const w=W();if(w){const t=w.editText(r);return t||'—';}return [r.e1&&r.e1+'-'+r.u1,r.e2&&r.e2+'-'+r.u2,r.causale].filter(Boolean).join(' ')||'—';};
const sameRow=(a,b)=>JSON.stringify(pick(a)||{})===JSON.stringify(pick(b)||{});
function log(D){D.storico_v100=D.storico_v100&&Array.isArray(D.storico_v100.ops)?D.storico_v100:{ops:[],next:1};return D.storico_v100;}

/** Fotografia leggera prima di una modifica. */
function pre(D){if(!D)return null;const rows={};for(const g of DAYS)for(const r of D.entries?.[g]||[])if(r?.dipendente)rows[g+'|'+r.dipendente]=pick(r);
 return {w:D.week_start||'',rows,keys:Object.fromEntries(TRACK.map(([k])=>[k,JSON.stringify(D[k]??null)]))};}

/** Operazioni logiche tra la fotografia e lo stato attuale (non scrive). */
function diff(D,p){if(!D||!p)return [];const ops=[];
 if(p.w===(D.week_start||'')){const now={};for(const g of DAYS)for(const r of D.entries?.[g]||[])if(r?.dipendente)now[g+'|'+r.dipendente]=pick(r);
  for(const k of new Set([...Object.keys(p.rows),...Object.keys(now)])){const a=p.rows[k]||null,b=now[k]||null;if(sameRow(a,b))continue;
   const [g,n]=[k.slice(0,3),k.slice(4)];ops.push({tipo:'turno',settimana:p.w,giorno:g,persona:n,prima:a,dopo:b,testo:`${n} · ${g}: ${txt(a)} → ${txt(b)}`});}}
 for(const [k,tipo,lab] of TRACK)if(JSON.stringify(D[k]??null)!==p.keys[k])ops.push({tipo,settimana:D.week_start||'',testo:`Modificati: ${lab}`});
 return ops;}

/** Registra le operazioni (dopo la modifica). extra: {origine, nota}. Ritorna le operazioni registrate. */
function post(D,p,extra={}){const ops=diff(D,p);if(!ops.length)return [];const L=log(D),ts=new Date().toISOString();
 for(const o of ops){o.id=L.next++;o.ts=ts;Object.assign(o,extra);L.ops.push(o);}
 if(L.ops.length>MAX)L.ops.splice(0,L.ops.length-MAX);return ops;}

function list(D,f={}){const L=D?.storico_v100?.ops||[];const q=String(f.persona||'').trim().toUpperCase();
 return L.filter(o=>(!f.settimana||o.settimana===f.settimana)&&(!f.tipo||o.tipo===f.tipo)&&(!q||String(o.persona||o.testo||'').toUpperCase().includes(q))).slice().reverse();}

/** Si può ripristinare: operazione su un turno della settimana aperta. */
function restorable(D,o){return !!o&&o.tipo==='turno'&&o.settimana===(D.week_start||'');}
/** Ripristina la riga com'era PRIMA dell'operazione (da chiamare dentro GOPVUI.commit: la nuova operazione si registra da sola). */
function restore(D,id){const o=(D.storico_v100?.ops||[]).find(x=>x.id===id);if(!restorable(D,o))throw new Error('Si possono ripristinare solo i turni della settimana aperta.');
 const list=D.entries[o.giorno]=D.entries[o.giorno]||[];let row=list.find(r=>r?.dipendente===o.persona);
 if(!row){const grp=String(D.turni_db?.[o.persona]?.gruppo_presidio||'').trim();row={_grp:grp,dipendente:o.persona,dept:grp,turno:'',note:'',causale:'',solver_mode:'auto'};list.push(row);}
 for(const k of FIELDS)delete row[k];for(const i of [1,2,3,4]){row['e'+i]='';row['u'+i]='';}row.causale='';row.turno='';
 Object.assign(row,JSON.parse(JSON.stringify(o.prima||{})));if(row.riposo_esplicito)row.solver_mode='locked';else if(row.solver_mode==='locked'&&!o.prima)row.solver_mode='auto';
 return o;}

const api={pre,diff,post,list,restorable,restore,MAX,TRACK};
root.GOPVStorico=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
