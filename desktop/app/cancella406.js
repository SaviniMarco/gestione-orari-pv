/* D-406 (Marco 23/12: «una volta caricato l'orario da Colab, se voglio cancellarlo come faccio?») — «Cancella orario» nella
 * pagina degli orari della settimana, con tre scelte e il riepilogo di cosa succede prima di confermare:
 *  prima  toglie il risultato importato da Colab e rimette la settimana com'era prima dell'ultima importazione;
 *  turni  toglie i turni calcolati; restano quelli scritti a mano, quelli bloccati e le assenze;
 *  tutto  svuota la settimana (anche turni a mano, bloccati e assenze scritte in griglia).
 * La copia «com'era prima» si salva nel database a ogni importazione (D.prima_colab_v406, ultime 3 settimane); per i risultati
 * importati con una versione precedente si usa il punto di ripristino creato prima dell'importazione.
 * Una sola operazione nella cronologia: ↶ (o «Annulla» nell'avviso) la riporta indietro in un clic. Settimane validate o
 * pubblicate escluse. Logica pura (remember, classify, plan, run) provata in Node.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],TK=['e1','u1','e2','u2','e3','u3','e4','u4'],KEY='prima_colab_v406',KEEP=3;
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const WD=()=>root.GOPVWeekData||(typeof require==='function'?require('./settimane375.js'):null);
const statusOf=(D,w)=>WD().statusOf(D,w);
const isFinal=D=>['validata','pubblicata'].includes(statusOf(D,D.week_start));
const hasT=r=>TK.some(k=>r[k]);
/** Tipo di una riga della griglia: 'vuota' | 'assenza' (causale) | 'bloccato' | 'colab' (turno calcolato) | 'mano'. */
function classify(D,r){if(!r?.dipendente)return 'vuota';
 if(r.causale||(D.causali_week||[]).some(c=>c.nome&&c.nome===r.turno))return 'assenza';
 if(!hasT(r))return 'vuota';if(r.solver_mode==='locked'||r.solver_mode==='manual_locked'||r.locked)return 'bloccato';
 return r.generated_by_solver===true||(r.generated_by_local_v100===true&&!r.manuale_v97)?'colab':'mano';}
function count(D,entries=D.entries){const n={colab:0,mano:0,bloccato:0,assenza:0};for(const g of DAYS)for(const r of entries?.[g]||[]){const k=classify(D,r);if(k in n)n[k]++;}return n;}
/** Fotografia della settimana aperta prima di applicare un risultato di Colab (chiamata dall'importazione). */
function remember(D,now=new Date().toISOString()){const w=D.week_start;if(!w)return null;const S=D[KEY]=D[KEY]&&typeof D[KEY]==='object'?D[KEY]:{};
 S[w]={at:now,entries:clone(D.entries),straordinari:clone(D.straordinari_v375?.[w]),rotazioni:clone(D.rotazioni_draft?.[w]),storico:clone(D.storico_turni_draft?.[w]),
  ultimo:clone(D.last_solver_import_v70),applicato:clone(D.ui_v66?.solver_by_week?.[w]?.applied)};
 for(const k of Object.keys(S).sort((a,b)=>String(S[b].at).localeCompare(String(S[a].at))).slice(KEEP))delete S[k];return S[w];}
const snap=D=>D?.[KEY]?.[D.week_start]||null;
const wipe=r=>{for(const k of TK)r[k]='';r.turno='';r.reparti_assegnati=[];for(const k of ['nota_reparto_solver','nota_reparto','_scheduler_imported','generated_by_local_v100','manuale_v97','attivita'])delete r[k];r.generated_by_solver=false;
 if(root._stripSolverRepartoNoteText&&r.note)r.note=root._stripSolverRepartoNoteText(r.note);};
/** Il calcolo non è più quello in griglia: straordinari autorizzati, bozze e registro tornano coerenti. */
function forget(D,s){const w=D.week_start,put=(box,v)=>{if(v===undefined){if(D[box])delete D[box][w];}else (D[box]=D[box]||{})[w]=clone(v);};
 put('straordinari_v375',s?.straordinari);put('rotazioni_draft',s?.rotazioni);put('storico_turni_draft',s?.storico);
 if(s)D.last_solver_import_v70=clone(s.ultimo)??null;else if(D.last_solver_import_v70?.week_start===w)D.last_solver_import_v70={...D.last_solver_import_v70,overtime_per_employee:{}};
 const run=D.ui_v66?.solver_by_week?.[w];if(run){if(s?.applicato)run.applied=clone(s.applicato);else delete run.applied;}
 for(const r of Object.values(D.ui_v66?.solver_runs96||{}))if(r.week===w&&r.status==='importato'){r.status='tolto';r.removed_at=new Date().toISOString();}
 if(D[KEY])delete D[KEY][w];
 D.week_status='bozza';(D.week_status_by_week=D.week_status_by_week||{})[w]='bozza';}
/** Applica la scelta a D. s = fotografia da usare per 'prima' (predefinita quella salvata nel database). */
function run(D,mode,s=snap(D)){if(isFinal(D))throw new Error('La settimana è '+statusOf(D,D.week_start)+': riaprila da Verifica e pubblica prima di cancellare l’orario.');
 if(mode==='prima'){if(!s?.entries)throw new Error('Non c’è una copia della settimana di prima dell’importazione.');
  // le assenze sono sempre quelle di adesso (possono essere cambiate dopo l'importazione)
  const cur={};for(const g of DAYS)for(const r of D.entries?.[g]||[])if(r.dipendente)cur[g+'|'+r.dipendente]=r;const next=clone(s.entries);
  for(const g of DAYS){next[g]=(next[g]||[]).map(r=>{if(!r.dipendente)return r;if(!D.turni_db?.[r.dipendente]){r.dipendente='';r.causale='';wipe(r);return r;}
    const now=cur[g+'|'+r.dipendente];delete cur[g+'|'+r.dipendente];const a=now?classify(D,now)==='assenza':false,b=classify(D,r)==='assenza';
    if(a){return clone(now);}if(b){r.causale='';wipe(r);}return r;});
   for(const [k,r] of Object.entries(cur))if(k.startsWith(g+'|')&&D.turni_db?.[r.dipendente]){const x=clone(r);if(classify(D,x)!=='assenza')wipe(x);next[g].push(x);}}
  D.entries=next;forget(D,s);return D;}
 if(mode==='turni'){for(const g of DAYS)for(const r of D.entries?.[g]||[])if(classify(D,r)==='colab')wipe(r);forget(D,null);return D;}
 if(mode==='tutto'){for(const g of DAYS)for(const r of D.entries?.[g]||[]){if(!r.dipendente)continue;r.causale='';delete r.causale_sotto;delete r._fasce_orarie;delete r.riposo_esplicito;r.solver_mode='auto';delete r.locked;r.note='';wipe(r);}
  WD().clear(D,D.week_start);forget(D,null);return D;}
 throw new Error('Scelta non valida.');}
/** Cosa succede con una scelta: {toglie:{…},resta:{…}} calcolato davvero su una copia. */
function plan(D,mode,s=snap(D)){const before=count(D),c=clone({entries:D.entries,turni_db:D.turni_db,causali_week:D.causali_week,week_start:D.week_start,week_status:D.week_status,week_status_by_week:D.week_status_by_week});
 run(c,mode,s);const after=count(c);return {before,after};}
const N=[['colab','turno calcolato','turni calcolati'],['mano','turno scritto a mano','turni scritti a mano'],['bloccato','turno bloccato','turni bloccati'],['assenza','assenza','assenze']];
const words=n=>N.filter(([k])=>n[k]).map(([k,a,b])=>`${n[k]} ${n[k]===1?a:b}`).join(', ')||'niente';
const api={KEY,classify,count,remember,snap,run,plan,words,isFinal};
root.GOPVCancella=api;if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;

const U=root.GOPVUI,esc=U?.esc||(x=>String(x));
const when=t=>{try{return new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}catch(_){return '';}};
/** Risultato importato prima della versione 98.9: la copia è nel punto di ripristino «Prima dell'import del risultato Colab». */
async function fromPoint(D){const w=D.week_start,at=D.ui_v66?.solver_by_week?.[w]?.applied?.imported_at||Object.values(D.ui_v66?.solver_runs96||{}).filter(r=>r.week===w&&r.status==='importato').map(r=>r.imported_at).pop();if(!at)return null;
 try{const DK=root.GOPVDesktop,L=await DK.listRestorePoints(),lim=Date.parse(at)+60000;
  for(const p of L.filter(x=>x.reason==='prima_import_solver'&&Date.parse(x.at)<=lim).sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,3)){const r=await DK.readRestorePoint(p.name),o=JSON.parse(r.payload);
   if(o.week_start===w&&o.entries)return {at:p.at,entries:o.entries,straordinari:o.straordinari_v375?.[w],rotazioni:o.rotazioni_draft?.[w],storico:o.storico_turni_draft?.[w],ultimo:o.last_solver_import_v70,applicato:o.ui_v66?.solver_by_week?.[w]?.applied};}
 }catch(_){}return null;}
function undoToast(text){const host=root.GOPVDock?.toastHost?.();if(!host){root.notify?.(text);return;}const it=document.createElement('div');it.dataset.c406='annulla';const l=document.createElement('span');l.textContent=text+' ';
 const b=document.createElement('button');b.type='button';b.className='c406-undo';b.textContent='Annulla';b.onclick=()=>{it.remove();root.undo?.();root.GOPVDock?.sync?.();};const x=document.createElement('button');x.type='button';x.textContent='×';x.setAttribute('aria-label','Chiudi avviso');x.onclick=()=>{it.remove();root.GOPVDock?.sync?.();};
 it.append(l,b,x);host.append(it);setTimeout(()=>{it.remove();root.GOPVDock?.sync?.();},30000);}
let busy=false;
async function open(){if(busy||document.getElementById('c406'))return;const D=U.state();
 if(isFinal(D)){root.alert?.('La settimana è '+statusOf(D,D.week_start)+': riaprila da Verifica e pubblica prima di cancellare l’orario.');return;}
 const n=count(D);if(!n.colab&&!n.mano&&!n.bloccato&&!n.assenza){root.notify?.('La settimana è già vuota.');return;}
 busy=true;let s=snap(D),old=null;try{old=s?null:await fromPoint(D);}finally{busy=false;}s=s||old;const week=D.week_start;
 const opt=(k,t,d,ok=true)=>{let r='';if(ok){const p=plan(D,k,s),gone=Object.fromEntries(N.map(([q])=>[q,Math.max(0,p.before[q]-p.after[q])]));
   r=k==='prima'?`In griglia resteranno: ${words(p.after)}.`:`Toglie: ${words(gone)}. Restano: ${words(p.after)}.`;}
  return `<label class="c406-o${ok?'':' off'}"><input type="radio" name="c406" value="${k}" ${ok?'':'disabled'}><span><b>${t}</b><small>${d}</small>${r?`<small class="c406-r">${esc(r)}</small>`:''}</span></label>`;};
 const edited=s?n.mano-count({...D,entries:s.entries}).mano:0;
 const box=document.createElement('dialog');box.id='c406';box.className='gopv82-dialog c406';box.setAttribute('aria-labelledby','c406-t');
 box.innerHTML=`<h2 id="c406-t">Cancella orario · ${esc(U.weekLabel(D))}</h2><p>In griglia ora: <b>${esc(words(n))}</b>. Scegli cosa fare:</p>
  ${opt('prima','Togli l’orario di Colab e torna a com’era prima',s?`La settimana torna com’era il ${esc(when(s.at))}, prima dell’ultima importazione.${edited>0?` Le modifiche fatte a mano dopo l’importazione si perdono.`:''} Le assenze restano quelle di adesso.`:'Nessun risultato di Colab importato in questa settimana.',!!s)}
  ${opt('turni','Cancella solo i turni calcolati','Tieni i turni scritti a mano, quelli bloccati e le assenze.',n.colab>0)}
  ${opt('tutto','Svuota tutta la settimana','Anche i turni scritti a mano, quelli bloccati e le assenze scritte in griglia. Le assenze registrate in «Ferie e assenze» non si toccano.')}
  <p class="u-note">Dopo puoi tornare indietro in un clic con «Annulla».</p><div class="gopv82-actions"><button type="button" class="ds-btn sec" data-c="no">Chiudi</button><button type="button" class="ds-btn danger" data-c="si" disabled>Cancella</button></div>`;
 document.body.append(box);const go=box.querySelector('[data-c="si"]');box.addEventListener('change',()=>{go.disabled=!box.querySelector('input:checked');});
 box.addEventListener('close',()=>box.remove());box.querySelector('[data-c="no"]').onclick=()=>box.close();
 go.onclick=()=>{const k=box.querySelector('input:checked')?.value,cur=U.state();if(!k)return;box.close();if(cur.week_start!==week)return;
  try{U.commit(d=>run(d,k,s),{origine:'cancella_orario',nota:k});}catch(x){root.alert?.(x.message);return;}
  try{DAYS.forEach(g=>{root.ensureGroupRows?.(g);root.renderDay?.(g);});}catch(_){}U.rerender();
  undoToast(k==='prima'?'Orario di Colab tolto: la settimana è com’era prima.':k==='turni'?'Turni calcolati cancellati.':'Settimana svuotata.');};
 box.showModal();}
api.open=open;api.undoToast=undoToast;root.gopvCancellaOrario=open;
})(typeof window!=='undefined'?window:globalThis);
