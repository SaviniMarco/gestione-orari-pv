/* Backup e ripristino (UX-20/UX-21/UX-04, decisione di Marco 10/12/2026, docs/AUDIT_UI_97.md).
 * - Tutto si salva da solo nel database del PC. I «punti di ripristino» sono le copie del database che il programma crea:
 *   all'apertura di ogni giorno, alla validazione/pubblicazione, prima di ogni operazione rischiosa e a richiesta.
 *   Conservati: ultimi 30 + uno al mese per 12 mesi (server.js prune), copia su Google Drive se attivata.
 * - Ripristino selettivo: tutto, una settimana, persone e contratti, ferie e assenze, regole/calendario/budget.
 *   Prima mostra le differenze, poi crea un punto di ripristino e solo dopo applica.
 * - Zona pericolosa: cancella i turni di una settimana (non validata), reset totale o «tutto tranne persone, regole e
 *   calendario», disinstallazione. Conferma scritta e punto di ripristino automatico prima.
 * Logica pura (scopes, diff, apply, clearWeek, resetState) esportata per i test node.
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const FINAL=new Set(['validata','pubblicata']);
const WD=()=>root.GOPVWeekData||(typeof require==='function'?require('./settimane375.js'):null);// blocco C: catalogo dei dati di settimana
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const REASONS={giornaliero:'Apertura del giorno',manuale:'Creato a mano',validata:'Settimana validata',pubblicata:'Settimana pubblicata',
 prima_del_ripristino:'Prima di un ripristino',prima_recupero_modifiche:'Prima del recupero di modifiche',prima_cancella_settimana:'Prima di cancellare una settimana',
 prima_del_reset:'Prima del reset',prima_import_json:'Prima di un’importazione',aggiornamento:'Prima di un aggiornamento del programma',precedente:'Copia precedente',
 // revisione 22/12: motivi che comparivano grezzi (es. «prima excel unico»)
 prima_disinstallazione:'Prima della disinstallazione',prima_excel_anno:'Prima dell’import dell’Excel dell’anno',prima_excel_unico:'Prima dell’import dell’Excel unico',
 prima_import_dipendenti_excel:'Prima dell’import dei dipendenti da Excel',prima_import_produttivita:'Prima dell’import della produttività',prima_import_solver:'Prima dell’import del risultato Colab',prima_modifica_reparti:'Prima di una modifica ai reparti'};
const SCOPES=[['tutto','Tutto'],['settimana','Una settimana'],['persone','Persone e contratti'],['assenze','Ferie e assenze'],['regole','Regole, calendario e budget']];
const KEYS={persone:['turni_db','_dipOrdine'],assenze:['ferie_annuali','richieste_ferie'],
 regole:['scheduler_cfg','gruppi_presidio','causali','causali_week','calendario_v330','nome_pv','codice_negozio','nome_manager','patrono_data','patrono_nome','ore_full_time']};
const RLAB={scheduler_cfg:'regole dei turni e orari',gruppi_presidio:'reparti',causali:'causali',causali_week:'causali settimanali',calendario_v330:'calendario annuale',
 nome_pv:'nome del negozio',codice_negozio:'codice negozio',nome_manager:'store manager',patrono_data:'patrono',patrono_nome:'patrono',ore_full_time:'ore di un tempo pieno',annual86:'budget e ingressi (libro annuale)'};

// ---------- logica pura ----------
function weekStatus(st,w){return st?.week_status_by_week?.[w]||st?.week_archive?.[w]?.status||(st?.week_start===w?st.week_status:'')||'bozza';}
function weekEntries(st,w){return st?.week_start===w?st.entries:st?.week_archive?.[w]?.entries;}
function weeks(st){const s=new Set(Object.keys(st?.week_archive||{}));if(st?.week_start)s.add(st.week_start);return [...s].filter(w=>/^\d{4}-\d{2}-\d{2}$/.test(w)).sort().reverse();}
function shifts(e){let n=0;for(const g of DAYS)for(const r of e?.[g]||[])if(r&&r.dipendente&&(r.e1||r.e2||r.causale))n++;return n;}
const wLabel=w=>w?`${w.slice(8)}/${w.slice(5,7)}/${w.slice(0,4)}`:'';
function absMap(st){const m={};for(const [y,people] of Object.entries(st?.ferie_annuali||{}))for(const [n,days] of Object.entries(people||{}))for(const [d,e] of Object.entries(days||{}))m[y+'|'+n+'|'+d]=e;return m;}
function count(a,b){const ka=Object.keys(a||{}),kb=Object.keys(b||{});return {add:kb.filter(k=>!(k in (a||{}))).length,del:ka.filter(k=>!(k in (b||{}))).length,chg:ka.filter(k=>k in (b||{})&&!same(a[k],b[k])).length};}
const pl=(n,one,many)=>`${n} ${n===1?one:many}`;
const cnt=(c,[one,many])=>[c.add&&pl(c.add,one,many)+' in più nel punto',c.del&&pl(c.del,one,many)+' che il punto non ha',c.chg&&pl(c.chg,one,many)+' con dati diversi'].filter(Boolean).join(', ');
/** Differenze tra lo stato attuale (cur) e il punto (old) per l'ambito scelto: righe di testo in italiano. */
function diff(cur,old,scope,w){const out=[];
 if(scope==='tutto'||scope==='persone'){const c=count(cur?.turni_db,old?.turni_db),t=cnt(c,['persona','persone']);out.push('Persone e contratti: '+(t||'nessuna differenza'));}
 if(scope==='tutto'||scope==='assenze'){const c=count(absMap(cur),absMap(old)),r=count(Object.fromEntries((cur?.richieste_ferie||[]).map((x,i)=>[x?.id||i,x])),Object.fromEntries((old?.richieste_ferie||[]).map((x,i)=>[x?.id||i,x])));
  const t=cnt(c,['giorno di assenza','giorni di assenza']);out.push('Ferie e assenze: '+(t||'nessuna differenza')+(r.add+r.del+r.chg?` · richieste: ${r.add+r.del+r.chg} diverse`:''));}
 if(scope==='tutto'||scope==='regole'){const k=KEYS.regole.filter(k=>!same(cur?.[k],old?.[k])).map(k=>RLAB[k]);const ca=cur?.produttivita?.annual86,oa=old?.produttivita?.annual86;if(!same(ca,oa))k.push(RLAB.annual86);
  // RS-09: punto creato prima del libro annuale (campo assente) ≠ libro vuoto ≠ valori a zero: l'anteprima lo dice.
  if(ca!==undefined&&oa===undefined)out.push('Budget e ingressi (libro annuale): il punto non ce l’ha (creato prima di questa funzione o dopo una cancellazione): quelli di ora verranno cancellati.');
  out.push('Regole, calendario e budget: '+(k.length?'diversi '+[...new Set(k)].join(', '):'nessuna differenza'));}
 if(scope==='settimana'){const a=weekEntries(cur,w),b=weekEntries(old,w);
  if(!b)out.push(`La settimana del ${wLabel(w)} non c’è in questo punto.`);
  else{let rows=0;for(const g of DAYS)if(!same(a?.[g],b?.[g]))rows++;out.push(`Settimana del ${wLabel(w)}: ${shifts(a)} turni e assenze ora, ${shifts(b)} nel punto · ${rows?pl(rows,'giorno diverso','giorni diversi'):'nessuna differenza'}`);
   if(FINAL.has(weekStatus(old,w)))out.push(`Nel punto era ${weekStatus(old,w)}: tornerà in bozza e andrà validata di nuovo.`);
   for(const t of WD().restoreDiff(cur,old,w))out.push('Settimana del '+wLabel(w)+' · '+t);}}
 if(scope==='tutto'){const a=weeks(cur),b=weeks(old);const only=b.filter(x=>!a.includes(x)).length,gone=a.filter(x=>!b.includes(x)).length;
  out.push(`Settimane: ${a.length} ora, ${b.length} nel punto${only?` (${only} solo nel punto)`:''}${gone?` (${gone} create dopo: verranno perse)`:''}`);}
 return out;}
/** Applica al solo ambito scelto i dati del punto. Errore (nessuna modifica) se la settimana è validata o pubblicata. */
function apply(cur,old,scope,w){
 if(scope==='settimana'){if(!w)throw new Error('Scegli la settimana da ripristinare.');
  if(FINAL.has(weekStatus(cur,w)))throw new Error(`La settimana del ${wLabel(w)} è ${weekStatus(cur,w)}: riaprila prima di ripristinarla.`);
  const e=clone(weekEntries(old,w));if(!e)throw new Error(`La settimana del ${wLabel(w)} non c’è in questo punto di ripristino.`);
  cur.week_status_by_week=cur.week_status_by_week||{};
  if(cur.week_start===w){cur.entries=e;cur.week_status='bozza';}
  if(cur.week_start!==w||cur.week_archive?.[w]){cur.week_archive=cur.week_archive||{};cur.week_archive[w]={...(cur.week_archive[w]||clone(old.week_archive?.[w])||{schema:'v63_week',week_start:w}),entries:clone(e),status:'bozza',saved_at:new Date().toISOString()};}
  cur.week_status_by_week[w]='bozza';
  // RS-03 / blocco C: con i turni tornano com'erano nel punto anche calcolo (straordinari), decisioni e bozze della settimana.
  WD().restore(cur,old,w);
  return cur;}
 const keys=KEYS[scope];if(!keys)throw new Error('Ambito non valido: '+scope);
 for(const k of keys){if(old[k]===undefined)delete cur[k];else cur[k]=clone(old[k]);}
 // RS-09: il libro annuale segue il punto anche quando il punto non ce l'ha (prima restava quello attuale).
 if(scope==='regole'){const oa=old.produttivita?.annual86;if(oa!==undefined){cur.produttivita=cur.produttivita||{};cur.produttivita.annual86=clone(oa);}else if(cur.produttivita)delete cur.produttivita.annual86;}
 return cur;}
/** Cancella i turni di una settimana (non validata né pubblicata). */
function clearWeek(cur,w){if(!w)throw new Error('Scegli la settimana.');
 if(FINAL.has(weekStatus(cur,w)))throw new Error(`La settimana del ${wLabel(w)} è ${weekStatus(cur,w)}: riaprila prima di cancellarla.`);
 if(cur.week_start===w){cur.entries=Object.fromEntries(DAYS.map(g=>[g,[]]));cur.week_status='bozza';}
 // RS-03 / blocco C: piano, stato, calcolo (straordinari) e bozze; restano decisioni, storico protetto e calendario.
 WD().clear(cur,w);
 return cur;}
/** Stato dopo il reset: programma appena installato; con keep restano persone, regole, calendario e budget. */
function resetState(cur,blank,keep){const next=clone(blank);if(!next||!next.entries||!next.turni_db)throw new Error('Stato iniziale non disponibile: riapri il programma e riprova.');
 if(keep){for(const k of [...KEYS.persone,...KEYS.regole])if(cur[k]!==undefined)next[k]=clone(cur[k]);
  if(cur.produttivita?.annual86){next.produttivita=next.produttivita||{};next.produttivita.annual86=clone(cur.produttivita.annual86);}}
 return next;}
function summaryText(s){if(!s)return '—';const pl=(n,a,b)=>`${n} ${n===1?a:b}`;return [pl(s.persone,'persona','persone'),pl(s.settimane,'settimana','settimane')+(s.settimane_validate?` (${s.settimane_validate} ${s.settimane_validate===1?'validata':'validate'})`:''),pl(s.assenze,'giorno di assenza','giorni di assenza')].join(' · ');}
const api={SCOPES,KEYS,REASONS,weekStatus,weeks,diff,apply,clearWeek,resetState,summaryText,wLabel};
root.GOPVSalv=api;
if(typeof module==='object'&&module.exports)module.exports=api;

// ---------- schermata ----------
const U=root.GOPVUI;if(!U||typeof document==='undefined')return;
const DK=()=>root.GOPVDesktop;
const when=t=>{try{return new Date(t).toLocaleString('it-IT',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(_){return t||'—';}};
const reasonLabel=r=>REASONS[r]||String(r||'').replace(/_/g,' ')||'—';
function ctx(){const s=U.screens?.find(x=>x.id==='backup97');return U.ctxFor(s||{id:'backup97'});}
async function load(c){c.loading=true;try{const d=DK();if(!d?.listRestorePoints)throw new Error('Disponibile solo nel programma installato sul PC.');
 const [st,points]=await Promise.all([d.status(),d.listRestorePoints()]);c.st=st;c.points=points;c.err='';}catch(e){c.err=e.message;c.points=c.points||[];}finally{c.loading=false;c.loaded=true;U.rerender();}}
async function payloadOf(c,name){c.cache=c.cache||{};if(!c.cache[name]){const r=await DK().readRestorePoint(name);if(!r?.payload)throw new Error('Punto di ripristino senza dati.');c.cache[name]=JSON.parse(r.payload);}return c.cache[name];}

function pointsHtml(c){const list=c.points||[],shown=c.all?list:list.slice(0,10);
 if(!list.length)return '<p class="u-empty">Nessun punto di ripristino ancora: il primo si crea alla prossima apertura del giorno, oppure ora con il pulsante qui sopra.</p>';
 return `<div class="u-scroll" style="max-height:none"><table class="u-tab" data-ux21="punti"><thead><tr><th>Quando</th><th>Motivo</th><th>Contenuto</th><th></th></tr></thead><tbody>
 ${shown.map(p=>`<tr data-key="${esc(p.name)}" class="${c.sel===p.name?'on':''}"><td class="u-nowrap">${esc(when(p.at))}</td><td>${esc(reasonLabel(p.reason))}${p.protected?' <small class="u-muted">(protetto)</small>':''}</td><td><small>${esc(summaryText(p.summary))}</small></td>
 <td class="n"><button class="ds-btn ${c.sel===p.name?'':'sec'}" data-u="b97sel" data-k="${esc(p.name)}">Ripristina…</button></td></tr>${c.sel===p.name?`<tr class="u-sub"><td colspan="4">${restoreHtml(c,p)}</td></tr>`:''}`).join('')}</tbody></table></div>
 ${list.length>10?`<button class="ds-btn link" data-u="b97all">${c.all?'Mostra solo gli ultimi 10':`Mostra tutti (${list.length})`}</button>`:''}`;}
function restoreHtml(c,p){const old=c.cache?.[p.name],ws=old?weeks(old):[];const scope=c.scope||'settimana',w=c.week||ws[0]||'';
 return `<div class="u-card" data-ux21="ripristino" style="margin:6px 0"><h3 style="margin-top:0">Cosa vuoi riprendere da questo punto (${esc(when(p.at))})?</h3>
 <div class="u-chips" role="radiogroup" aria-label="Cosa ripristinare">${SCOPES.map(([k,l])=>`<label class="u-switch"><input type="radio" name="b97scope" data-b97="scope" value="${k}" ${k===scope?'checked':''}> ${esc(l)}</label>`).join('')}</div>
 ${scope==='settimana'?(old?`<label class="u-field" style="max-width:340px"><span>Settimana</span><select data-b97="week">${ws.map(x=>`<option value="${x}" ${x===w?'selected':''}>${esc(wLabel(x))} · ${esc(weekStatus(old,x))}</option>`).join('')}</select></label>`:''):''}
 ${old?`<div class="u-alert ${c.rerr?'bad':'info'}" data-ux21="differenze" style="margin:8px 0"><b>Differenze rispetto a ora</b><ul style="margin:4px 0 0 18px">${diff(U.state(),old,scope,w).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${c.rerr?`<p class="bad" role="alert">${esc(c.rerr)}</p>`:''}</div>`:'<p class="u-muted">Lettura del punto di ripristino…</p>'}
 <p class="u-note">${scope==='tutto'?'Tutto il database torna com’era in quel momento: quello che hai fatto dopo si perde (resta nel punto di ripristino creato prima).':'Cambia solo la parte scelta; il resto resta com’è ora.'} Prima di ripristinare il programma crea un punto di ripristino, così puoi tornare indietro.</p>
 <div class="row"><button class="ds-btn" data-u="b97do" ${old?'':'disabled'}>Ripristina ${esc((SCOPES.find(x=>x[0]===scope)||[])[1]?.toLowerCase()||'')}</button><button class="ds-btn link" data-u="b97sel" data-k="">Annulla</button></div></div>`;}
function dangerHtml(c,D){const ws=weeks(D),w=c.cw||D.week_start||ws[0]||'',fin=FINAL.has(weekStatus(D,w));
 return `<details class="u-card b97-danger" data-ux04="zona" ${c.dangerOpen?'open':''}><summary><b>Zona pericolosa</b> <span class="u-muted">· cancellazioni e reset, con conferma scritta e punto di ripristino automatico</span></summary>
 <div class="u-rule"><div><b>Cancella i turni di una settimana</b><small>Toglie turni e assenze scritti in griglia per quella settimana. Le settimane validate o pubblicate vanno prima riaperte.</small></div>
  <div class="ctl" style="grid-column:1/-1"><select data-b97="cw" aria-label="Settimana da cancellare">${ws.map(x=>`<option value="${x}" ${x===w?'selected':''}>${esc(wLabel(x))} · ${esc(weekStatus(D,x))}</option>`).join('')||'<option value="">Nessuna settimana</option>'}</select>
  <input type="text" data-b97="cwtxt" placeholder="scrivi ${esc(wLabel(w))}" aria-label="Conferma scritta: data della settimana" value="${esc(c.cwtxt||'')}" style="width:150px" ${fin?'disabled':''}>
  <button class="ds-btn danger" data-u="b97clear" ${fin||!w?'disabled':''}>Cancella settimana</button>${fin?` <small class="warn">Settimana ${esc(weekStatus(D,w))}: riaprila da Verifica e pubblica.</small>`:''}</div></div>
 <div class="u-rule"><div><b>Svuota il giorno o la settimana aperta</b><small>Solo orari e/o causali; si può annullare con ↶. Per togliere un orario importato da Colab usa «Cancella orario» in Pianificazione turni.</small></div><div class="ctl"><button class="ds-btn sec" ${U.go('_menuSvuotaGiorno')}>Svuota giorno…</button><button class="ds-btn sec" ${U.go('_menuSvuotaSettimana')}>Svuota settimana…</button></div></div>
 <div class="u-rule"><div><b>Reset dei dati</b><small>Riporta il programma come appena installato. Prima crea un punto di ripristino.</small></div>
  <div class="ctl" style="grid-column:1/-1"><label class="u-switch"><input type="radio" name="b97reset" data-b97="rkeep" value="1" ${c.rkeep!==false?'checked':''}> Tutto tranne persone, regole, calendario e budget</label>
  <label class="u-switch"><input type="radio" name="b97reset" data-b97="rkeep" value="0" ${c.rkeep===false?'checked':''}> Tutto</label>
  <input type="text" data-b97="rtxt" placeholder="scrivi RESET" aria-label="Conferma scritta: RESET" value="${esc(c.rtxt||'')}" style="width:120px"><button class="ds-btn danger" data-u="b97reset">Reset</button></div></div>
 ${DK()?.uninstall?`<div class="u-rule"><div><b>Disinstalla il programma</b><small>I dati e i backup restano nella cartella del programma.</small></div><div class="ctl"><button class="ds-btn sec" ${U.go('v77Uninstall')}>Disinstalla…</button></div></div>`:''}
 ${c.derr?`<p class="bad" role="alert">${esc(c.derr)}</p>`:''}</details>`;}
function render(c,D){if(!c.loaded&&!c.loading)setTimeout(()=>load(c),0);const st=c.st||{},last=st.lastBackup||{};
 return `<div class="u-page" data-ux20="backup">${U.head({title:'Backup e ripristino',sub:`Ogni modifica si salva da sola nel database del PC${st.lastStateSave?` · ultimo salvataggio ${esc(when(st.lastStateSave))}`:''}`,actions:''})}
 ${c.err?`<div class="u-alert bad" role="alert">${esc(c.err)}</div>`:''}${c.ok?`<div class="u-alert ok" role="status">${esc(c.ok)}</div>`:''}
 <section class="u-card" data-ux21="salvataggi"><h2>Salvataggi e ripristino</h2>
  <p class="u-note" style="margin-top:0">Punti di ripristino automatici: all’apertura di ogni giorno, quando validi o pubblichi una settimana e prima di ogni operazione rischiosa. Si tengono gli ultimi ${esc(st.retention||30)} e uno al mese per 12 mesi.</p>
  <div class="row"><button class="ds-btn sec" data-u="b97new">Crea un punto di ripristino ora</button><button class="ds-btn link" ${U.go('v64OpenPath',['localBackups'])}>Apri la cartella</button></div>
  ${c.loading&&!c.points?'<p class="u-muted">Caricamento…</p>':pointsHtml(c)}</section>
 <section class="u-card" data-ux20="drive"><h2>Copia su Google Drive</h2>
  <p style="margin-top:0">${st.driveEnabled?`<span class="ok">Attiva</span> · cartella ${esc(st.drivePath||'—')}${last.driveError?` · <span class="bad">ultimo errore: ${esc(last.driveError)}</span>`:''}`:'<span class="u-muted">Non attiva.</span> Facoltativa: ogni punto di ripristino viene copiato anche in una cartella di Google Drive per desktop.'}</p>
  <div class="row"><button class="ds-btn sec" ${U.go('v64ConfigureDrive')}>${st.driveEnabled?'Cambia cartella':'Scegli la cartella di Drive'}</button>${st.driveEnabled?`<button class="ds-btn link" ${U.go('v64DisableDrive')}>Disattiva</button>`:''}</div></section>
 <section class="u-card" data-ux20="esportazioni"><h2>Copie su file ed esportazioni</h2>
  <div class="u-rule"><div><b>Copia completa su file</b><small>Tutto il database in un file (cartella Export), da conservare o portare su un altro PC.</small></div><div class="ctl"><button class="ds-btn sec" data-u="b97copy">Crea la copia</button></div></div>
  <div class="u-rule"><div><b>Ripristina da una copia completa</b><small>Sostituisce tutto con il contenuto del file scelto. Prima crea un punto di ripristino.</small></div><div class="ctl"><button class="ds-btn sec" ${U.go('v64Restore')}>Scegli il file…</button></div></div>
  <div class="u-rule"><div><b>Importa da una versione precedente del programma</b><small>Solo per il primo passaggio dai vecchi file (.orario, .json, .pvdb): sostituisce tutti i dati.</small></div><div class="ctl"><button class="ds-btn sec" ${U.go('gopvImportArchive')}>Importa…</button></div></div>
  <div class="u-rule"><div><b>Excel annuale (budget, consuntivo, ingressi)</b><small>Si scarica e si importa in Budget e produttività › Archivio annuale ed Excel.</small></div><div class="ctl"><button class="ds-btn link" ${U.go('gopvOpenProd',['archive'])}>Apri →</button></div></div>
  <div class="row"><button class="ds-btn link" ${U.go('v64OpenPath',['exports'])}>Apri la cartella Export</button></div></section>
 ${storicoHtml(c,D)}${dangerHtml(c,D)}</div>`;}
/** EV-26: storico delle modifiche (operazioni logiche), filtri e ripristino di un turno com'era. */
const STT=[['','tutte'],['turno','turni'],['persone','persone e contratti'],['assenze','ferie e assenze'],['regole','regole e orari'],['reparti','reparti e presidi'],['attivita','attività operative'],['calendario','calendario']];
function storicoHtml(c,D){const S=root.GOPVStorico;if(!S)return '';const f={settimana:c.stw==='tutte'?'':(D.week_start||''),tipo:c.stt||'',persona:c.stp||''};
 const all=S.list(D,f),L=all.slice(0,c.stn||50);const fmtTs=t=>{try{return new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}catch(_){return t;}};
 return `<section class="u-card" data-ev26="storico"><h2>Storico delle modifiche</h2>
  <p class="u-note" style="margin-top:0">Ogni modifica fatta nelle schermate, come operazione leggibile (chi, giorno, prima → dopo). «Ripristina com'era» rimette un turno della settimana aperta come prima di quella modifica e registra un nuovo passaggio: lo storico non si cancella. Per persone, regole e calendario usa i punti di ripristino qui sopra. Si tengono le ultime ${S.MAX} operazioni.</p>
  <div class="row"><label>Settimana <select data-b97="stw"><option value="">quella aperta</option><option value="tutte" ${c.stw==='tutte'?'selected':''}>tutte</option></select></label>
   <label>Tipo <select data-b97="stt">${STT.map(([k,l])=>`<option value="${k}" ${k===(c.stt||'')?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
   <label>Persona <input type="search" data-b97="stp" value="${esc(c.stp||'')}" placeholder="nome"></label></div>
  ${L.length?`<table class="u-tab" data-ev26="tab"><thead><tr><th>Quando</th><th>Settimana</th><th>Modifica</th><th></th></tr></thead><tbody>${L.map(o=>`<tr data-op="${o.id}"><td>${esc(fmtTs(o.ts))}</td><td>${esc(o.settimana?o.settimana.slice(8)+'/'+o.settimana.slice(5,7):'')}</td><td>${esc(o.testo)}${o.origine?` <small class="u-muted">(ripristino della modifica n. ${o.origine})</small>`:''}</td><td>${S.restorable(D,o)?`<button class="ds-btn link" data-u="b97strest" data-k="${o.id}">Ripristina com'era</button>`:''}</td></tr>`).join('')}</tbody></table>${all.length>L.length?`<div class="row"><button class="ds-btn link" data-u="b97stmore">Mostra altre (${all.length-L.length})</button></div>`:''}`
   :'<p class="u-muted">Nessuna modifica registrata con questi filtri.</p>'}</section>`;}

const typed=(a,b)=>String(a||'').trim().toUpperCase()===String(b||'').trim().toUpperCase();
// RS-10 (revisione straordinaria, §10): prima di ogni operazione distruttiva il salvataggio preliminare DEVE riuscire.
// gopvSaveNow restituisce null quando il database non conferma: prima veniva ignorato e l'operazione proseguiva.
async function before(reason){const d=DK();if(!d?.createBackup)throw new Error('Disponibile solo nel programma installato sul PC.');
 const r=await root.gopvSaveNow?.('manual');if(!r)throw new Error('Operazione annullata: il salvataggio preliminare nel database non è riuscito, quindi niente è stato cambiato. Aspetta che la barra di salvataggio torni verde (o premi «Riprova ora») e ripeti.');
 const bk=await d.createBackup(reason,false);if(!bk||bk.error)throw new Error('Operazione annullata: il punto di ripristino non è stato creato'+(bk?.error?' ('+bk.error+')':'')+'. Niente è stato cambiato.');return bk;}
// RS-10: se dopo la modifica il salvataggio fallisce, la finestra torna allo stato di prima (già salvato da before):
// niente dati cambiati a metà, niente copia di recupero con la modifica non confermata.
function rollback(D,snap){if(!snap)return;const prev=JSON.parse(snap);Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,prev);try{(typeof window!=="undefined"?window:globalThis).gopvHistorySync?.('sostituzione-dati');}catch(_){}/*RS-18*/try{DK()?.replaceUnsaved?.(null);}catch(_){}}
async function saveAndReload(reason,msg){const r=await root.gopvSaveNow?.(reason);if(!r)throw new Error('Salvataggio non riuscito: nessuna modifica confermata. Controlla la barra di salvataggio e riprova.');await root.GOPVDialog.say(msg);DK().reload();}
async function action(a,b){const c=ctx(),D=U.state();if(!a.startsWith('b97'))return;c.ok='';let snap=null;
 try{
  if(a==='b97all'){c.all=!c.all;return U.rerender();}
  if(a==='b97stmore'){c.stn=(c.stn||50)+100;return U.rerender();}
  if(a==='b97strest'){const id=+b.dataset.k;const o=U.commit(D=>root.GOPVStorico.restore(D,id),{origine:id});c.ok=`Ripristinato: ${o.persona} · ${o.giorno} com'era prima della modifica n. ${id}.`;return U.rerender();}
  if(a==='b97sel'){c.sel=b.dataset.k||null;c.rerr='';c.scope=c.scope||'settimana';c.week='';U.rerender();if(c.sel){await payloadOf(c,c.sel);const ws=weeks(c.cache[c.sel]);c.week=ws.includes(D.week_start)?D.week_start:ws[0]||'';U.rerender();}return;}
  if(a==='b97new'){b.disabled=true;await before('manuale');c.ok='Punto di ripristino creato.';c.loaded=false;return U.rerender();}
  if(a==='b97copy'){b.disabled=true;if(!await root.gopvSaveNow?.('manual'))throw new Error('Copia non creata: il salvataggio nel database non è riuscito, la copia non avrebbe le ultime modifiche. Riprova quando la barra di salvataggio è verde.');const p=await DK().exportFullCopy();c.ok='Copia completa salvata: '+p;return U.rerender();}
  if(a==='b97do'){const p=(c.points||[]).find(x=>x.name===c.sel);if(!p)return;const scope=c.scope||'settimana',lab=(SCOPES.find(x=>x[0]===scope)||[])[1];
   if(scope==='tutto'){if(!await root.GOPVDialog.ask(`Ripristinare tutto com’era il ${when(p.at)}?\n\nQuello fatto dopo resta solo nel punto di ripristino creato adesso.`,{ok:'Ripristina tutto',danger:true}))return;
    b.disabled=true;await before('prima_del_ripristino');await DK().restorePoint(p.name);await root.GOPVDialog.say('Ripristino completato\n\nIl programma si riapre.');return DK().reload();}
   const old=await payloadOf(c,p.name);apply(clone(D),old,scope,c.week);// prova su una copia: se c'è un errore non cambia niente
   if(!await root.GOPVDialog.ask(`Ripristinare «${lab}»${scope==='settimana'?' del '+wLabel(c.week):''} com’era il ${when(p.at)}?`,{ok:'Ripristina'}))return;
   b.disabled=true;await before('prima_del_ripristino');snap=JSON.stringify(D);apply(D,old,scope,c.week);
   return await saveAndReload('ripristino',`Ripristinato: ${lab}${scope==='settimana'?' del '+wLabel(c.week):''}. Il programma si riapre.`);}
  if(a==='b97clear'){const w=c.cw||D.week_start;if(!typed(c.cwtxt,wLabel(w))){c.derr=`Per confermare scrivi la data della settimana: ${wLabel(w)}.`;return U.rerender();}
   clearWeek(clone(D),w);b.disabled=true;await before('prima_cancella_settimana');snap=JSON.stringify(D);clearWeek(D,w);if(D.week_start===w)DAYS.forEach(g=>{try{root.ensureGroupRows?.(g);}catch(_){}});
   return await saveAndReload('cancella_settimana',`Turni della settimana del ${wLabel(w)} cancellati. Il programma si riapre.`);}
  if(a==='b97reset'){if(!typed(c.rtxt,'RESET')){c.derr='Per confermare scrivi RESET.';return U.rerender();}const keep=c.rkeep!==false;
   const next=resetState(D,JSON.parse(root.__GOPV_BLANK_D__||'null'),keep);b.disabled=true;await before('prima_del_reset');snap=JSON.stringify(D);
   Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,next);try{(typeof window!=="undefined"?window:globalThis).gopvHistorySync?.('sostituzione-dati');}catch(_){}/*RS-18*/
   return await saveAndReload('reset',keep?'Reset fatto: restano persone, regole, calendario e budget. Il programma si riapre.':'Reset totale fatto. Il programma si riapre.');}
 }catch(e){if(snap){rollback(D,snap);e=new Error(e.message+' La modifica è stata annullata: i dati sono come prima.');}if(a==='b97do'||a==='b97sel')c.rerr=e.message;else if(a==='b97clear'||a==='b97reset')c.derr=e.message;else c.err=e.message;b.disabled=false;U.rerender();}}
function bind(box){if(box.__b97)return;box.__b97=true;
 box.addEventListener('change',e=>{const t=e.target,c=ctx(),k=t.dataset?.b97;if(!k)return;
  if(k==='scope'){c.scope=t.value;c.rerr='';}else if(k==='week')c.week=t.value;else if(k==='cw'){c.cw=t.value;c.cwtxt='';c.derr='';}else if(k==='rkeep')c.rkeep=t.value==='1';else if(k==='stw')c.stw=t.value;else if(k==='stt')c.stt=t.value;else if(k==='stp'){c.stp=t.value;}else return;U.rerender();});
 box.addEventListener('input',e=>{const t=e.target,c=ctx(),k=t.dataset?.b97;if(k==='cwtxt')c.cwtxt=t.value;else if(k==='rtxt')c.rtxt=t.value;});
 box.addEventListener('toggle',e=>{if(e.target?.dataset?.ux04==='zona')ctx().dangerOpen=e.target.open;},true);}
U.screen({id:'backup97',title:'Backup e ripristino',panels:['backup97'],render,bind,action:(a,b)=>{action(a,b);},
 sig:(D,c)=>JSON.stringify([D.storico_v100?.next,c.stw,c.stt,c.stp,c.stn,c.loaded,c.loading,c.err,c.ok,c.sel,c.scope,c.week,c.all,c.rerr,c.derr,c.cw,c.rkeep,c.dangerOpen,!!(c.sel&&c.cache?.[c.sel]),c.points?.length,c.st?.lastStateSave,D.week_start,D.week_status_by_week,Object.keys(D.week_archive||{})])});
function show(){let p=document.getElementById('p-backup97');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-backup97';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));const c=ctx();c.loaded=false;c.ok='';c.err='';U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;}
root.gopvShowBackup=show;
})(typeof window!=='undefined'?window:globalThis);
