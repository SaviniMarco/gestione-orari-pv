/* Verifica e pubblica (UI 90): un'unica pagina con stato della settimana, esito del controllo (stessa fonte
 * della Home: GOPVHome.current → GOPVWeekAudit), azioni Valida / Pubblica / Riporta in bozza (UX-18: disattivate con il motivo finché non servono; i blocchi
 * e i relativi messaggi restano in v63SetWeekStatus, fonte unica) e uscite
 * (Zucchetti, stampa, backup). Le transizioni di stato usano v63SetWeekStatus (stessi blocchi, consolidamento e backup).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt}=U;
let ctx=null;
const ORDER=['Orari','Presidio','Reparti','Ore','Assenze','Apertura','Chiusura','Anagrafica','Settimana','Regole'];
// Esito «pronto per l'esportazione» (D-66): settimana vuota, errori, non validata, pronta. Fonte: GOPV95Zuc.readiness.
function zuc(D){try{return root.GOPV95Zuc?.readiness(D)||null;}catch(_){return null;}}
function render(c,D){ctx=c;const st=U.status(D),m=root.GOPVHome?root.GOPVHome.current(D):{issues:[],blocking:0,planned:0,rows:0};
 const iss=m.issues||[],block=iss.filter(x=>x.sev==='blocca'),warn=iss.filter(x=>x.sev!=='blocca'),z=zuc(D);
 const areas={};for(const x of iss){const a=areas[x.area]=areas[x.area]||{b:0,w:0};x.sev==='blocca'?a.b++:a.w++;}
 const steps=[['bozza','Bozza','turni in preparazione'],['validata','Validata','controllata e consolidata nello storico'],['pubblicata','Pubblicata','orario comunicato']];
 const cur=st==='modificata'?0:Math.max(0,steps.findIndex(s=>s[0]===st));
 const canVal=!block.length&&m.rows>0&&st!=='validata'&&st!=='pubblicata',canPub=st==='validata';
 const show=c.all?block:block.slice(0,10);
 // Fase 12: fasi A–G e criticità per tipo (weeks95.js). Senza il modulo resta la vista precedente.
 const W=root.GOPVWeeks;let ph=null;try{ph=W?W.phase(D,m,{prep:true}):null;}catch(_){ph=null;}
 // UX-18: Valida disattivata finché la settimana non ha turni o è ancora nelle fasi A–C (i blocchi restano in v63SetWeekStatus).
 const valOff=!(m.rows>0);// UX-18: solo settimana senza turni (un orario scritto a mano si può validare: il server ripete i controlli)
 return `<div class="u-page">${(root.GOPVFlusso?root.GOPVFlusso.bar(D,'verifica'):'')+U.head({title:'Verifica e pubblica',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · ${U.phasePill(D)}`})}
 ${ph?W.bannerHtml(ph)+W.stepsHtml(ph.code):''}<div class="u-steps" style="${ph?'display:none;':''}grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:10px">${steps.map(([k,l,d],i)=>`<section class="u-step ${i<cur||(i===cur&&i===2)?'done':i===cur?'cur':''}"><h2>${l}</h2><p>${d}</p></section>`).join('')}</div>
 ${st==='modificata'?'<div class="u-alert warn"><b>Settimana modificata dopo la validazione.</b> Verifica di nuovo e valida per riportarla allo stato corretto.</div>':''}
 ${root.GOPVRegoleCalcolo?.html(D)||''}
 ${root.GOPVSettimana101&&m.rows?`<div class="u-card" data-s101="prod-verifica"><h2>Produttività della settimana</h2>${root.GOPVSettimana101.prodHtml(D,null,{pianificata:true})}<p class="u-note">Indicatore: non blocca la validazione e non cambia i turni.</p></div>`:''}
 ${m.rows?root.GOPVCopertura441?.verificaHtml(D)||'':''}
 <div class="u-cols">${ph?phaseCard(ph,c):`<div class="u-card"><h2>Esito del controllo <span class="u-chip ${block.length?'bad':'ok'}">${block.length} ${block.length===1?'bloccante':'bloccanti'}</span><span class="u-chip ${warn.length?'warn':''}">${warn.length} avvisi</span></h2>
  ${!m.rows?`<p class="u-empty">Nessun turno pianificato. <button class="ds-btn link" ${U.go('v68ShowFinal',['colab'])}>Crea l’orario →</button> oppure <button class="ds-btn link" ${U.go('gopvShowWeek')}>inserisci i turni →</button></p>`:''}
  <div class="u-chips" style="margin-bottom:8px">${Object.entries(areas).sort((a,b)=>ORDER.indexOf(a[0])-ORDER.indexOf(b[0])).map(([a,n])=>`<span class="u-chip ${n.b?'bad':'warn'}">${esc(a)}: ${n.b?n.b+(n.b===1?' bloccante':' bloccanti'):''}${n.b&&n.w?' · ':''}${n.w?n.w+' avvisi':''}</span>`).join('')}</div>
  ${show.map(x=>`<div class="u-issue"><span class="sev blocca">Bloccante</span><span class="t"><b>${esc(x.area)}</b> · ${esc(x.message)}</span><button class="ds-btn sec" ${U.go(x.go.fn,x.go.args)}>${esc(x.go.label)} <span aria-hidden="true">→</span></button></div>`).join('')||(m.rows?'<p class="ok">✓ Nessuna criticità bloccante: la settimana può essere validata.</p>':'')}
  ${block.length>show.length?`<button class="ds-btn link" data-u="all">Mostra tutte le ${block.length} criticità bloccanti</button>`:''}
  ${warn.length?`<details style="margin-top:8px"><summary>${warn.length} avvisi (non bloccano)</summary>${warn.slice(0,40).map(x=>`<div class="u-issue"><span class="sev avviso">Avviso</span><span class="t"><b>${esc(x.area)}</b> · ${esc(x.message)}</span></div>`).join('')}</details>`:''}</div>`}
 <div><div class="u-card"><h2>Stato della settimana</h2>
  <div class="u-kv"><span>Ore pianificate</span><b>${U.ore(m.planned)} h</b><span>Persone in turno</span><b>${m.worked??'—'} / ${m.headcount??'—'}</b><span>Copertura</span>${ph&&ph.early?'<b class="u-muted">si verifica a orario generato</b>':`<b class="${m.copertura.stato}">${m.copertura.stato==='ok'?'tutto coperto':esc(m.copertura.testo)}</b>`}</div>
  <div class="u-chips" style="margin-top:12px">
   <button class="ds-btn ${canVal?'':'sec'}${block.length&&!valOff?' u-held':''}" data-u="status" data-k="validata"${valOff?' disabled aria-disabled="true"':''} title="${valOff?'Si può validare quando la settimana ha i turni':block.length?'Ci sono criticità bloccanti: la validazione verrà respinta con il dettaglio':st==='validata'||st==='pubblicata'?'Già validata':'Consolida la settimana nello storico'}">Valida</button>
   <button class="ds-btn ${canPub?'':'sec'}${block.length&&!valOff?' u-held':''}" data-u="status" data-k="pubblicata"${valOff?' disabled aria-disabled="true"':''} title="${valOff?'Si può pubblicare quando la settimana ha i turni':canPub?'Segna l’orario come comunicato':'Valida e pubblica: i controlli vengono ripetuti prima della pubblicazione'}">Pubblica</button>
   ${st!=='bozza'?`<button class="ds-btn sec" data-u="status" data-k="bozza">Riporta in bozza</button>`:''}
   <button class="ds-btn link" ${U.go('v63OpenState')}>Storico stati</button></div>
  ${!valOff&&block.length&&st!=='validata'&&st!=='pubblicata'?(ph&&ph.early&&!ph.blockingShown?`<p class="u-note" data-ux2="motivo" data-v18="attesa">Valida e Pubblica restano fermi finché l’orario non è completo: ${block.length===1?'un controllo dell’orario è':block.length+' controlli dell’orario sono'} ancora in attesa (coperture, chiavi, ore). Genera l’orario o completa i turni, poi torna qui.</p>`:`<p class="u-note bad" data-ux2="motivo">Valida e Pubblica sono fermi: prima correggi ${(ph&&ph.early?ph.blockingShown:block.length)===1?'la criticità bloccante':'le '+(ph&&ph.early?ph.blockingShown:block.length)+' criticità bloccanti'} qui a sinistra. Se premi comunque, il programma mostra cosa manca.</p>`):''}
  ${valOff?`<p class="u-note" data-ux18="motivo">${esc('Valida e Pubblica si attivano quando la settimana ha i turni (Crea l’orario o griglia).')}</p>`:''}
  <p class="u-note">Validare salva la settimana nello storico (rotazioni, weekend, chiusure) e crea un backup. Una modifica successiva la riporta a «modificata».</p></div>
 <div class="u-card"><h2>Esporta per Zucchetti</h2><p class="${z?.cls||'u-muted'}" data-z95="${esc(z?.key||'na')}" style="margin:0 0 8px">${esc(z?.text||'Il controllo del tracciato avviene al momento dell’esportazione.')}</p>
  <div class="u-chips"><button class="ds-btn sec" ${U.go('apriPreviewZucchetti')}${m.rows>0||z?.rows>0?'':' disabled aria-disabled="true" title="Niente da mostrare: la settimana non ha turni né assenze"'}>Anteprima</button><button class="ds-btn sec" ${U.go('esportaZucchetti')} ${st==='pubblicata'||st==='validata'?'':'disabled aria-disabled="true" title="Disponibile dopo la validazione della settimana"'}>Scarica CSV</button><button class="ds-btn link" ${U.go('v63OpenZucchettiProfile')}>Profilo Zucchetti</button></div></div>
 <div class="u-card"><h2>Stampa e backup</h2><div class="u-chips"><button class="ds-btn sec" ${U.go('apriMenuStampa')}>Stampa / PDF</button><button class="ds-btn sec" data-u="backup">Backup ora</button><button class="ds-btn link" ${U.go('v64OpenDesktop')}>Gestione dati e ripristino</button></div></div></div></div></div>`;}
/** Fase 12: esito coerente con la fase. A–C: cosa manca + criticità già reali + controlli in attesa. D–G: criticità per tipo. */
function phaseCard(ph,c){const W=root.GOPVWeeks,nb=ph.blockingShown,nw=ph.shown.length-nb;
 const head=`<h2>${ph.early?'Prima della generazione':'Esito del controllo'} ${ph.early?`<span class="u-chip ${ph.todo.some(x=>!x.ok)?'warn':'ok'}">${ph.todo.filter(x=>!x.ok).length} da fare</span>`:''}<span class="u-chip ${nb?'bad':'ok'}">${nb} ${nb===1?'bloccante':'bloccanti'}</span><span class="u-chip ${nw?'warn':''}">${nw} avvisi</span></h2>`;
 const gs=W.groupsHtml(ph.groups,{go:U.go,limit:c.all?500:6,open:!ph.early});
 const body=ph.early?`${W.todoHtml(ph,{go:U.go})}${ph.groups.length?`<h3>Da sistemare già adesso</h3>${gs}`:''}${W.waitingHtml(ph)}`
  :(gs||'<p class="ok">✓ Nessuna criticità: la settimana può essere validata.</p>')+(ph.groups.some(g=>g.items.length>6)&&!c.all?`<button class="ds-btn link" data-u="all">Mostra tutti i casi</button>`:'');
 return `<div class="u-card" data-w95-publish="${ph.code}">${head}${body}</div>`;}
function action(a,b){
 if(a==='all'){ctx.all=true;U.rerender();return;}
 if(a==='status'){const k=b.dataset.k;if(k==='bozza'&&!root.GOPVDialog.gate('Riportare la settimana in bozza?\n\nDovrai validarla di nuovo prima di pubblicarla.',{ok:'Riporta in bozza'},()=>action(a,b)))return;// I blocchi (audit server, consolidamento, backup) restano in v63SetWeekStatus: fonte unica, con messaggio all'utente.
  Promise.resolve(root.v63SetWeekStatus?.(k)).catch(()=>{}).finally(()=>{U.rerender();root.GOPVShell?.badges?.();});return;}
 if(a==='backup'){if(root.v64Backup)root.v64Backup(true);else root.salvaMaster?.();}}
U.screen({id:'publish',title:'Verifica e pubblica',panels:['controls'],render,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.week_status,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D.scheduler_cfg,D.gruppi_presidio,D.ferie_annuali,D.richieste_ferie,D.ore_full_time,D.last_solver_import_v70,D.straordinari_v375,D.coperture_forzate_v92,D.minimi_fascia_v92,D.prese_atto_v94,D.riposi_v94,D.ui_v66?.solver_runs96&&Object.values(D.ui_v66.solver_runs96).map(r=>[r.id,r.status]),c.all])});
})(typeof window!=='undefined'?window:globalThis);
