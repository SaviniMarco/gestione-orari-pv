/* Verifica e pubblica (UI 90): un'unica pagina con stato della settimana, esito del controllo (stessa fonte
 * della Home: GOPVHome.current → GOPVWeekAudit), azioni Valida / Pubblica / Riporta in bozza (sempre attivi: i blocchi
 * e i relativi messaggi restano in v63SetWeekStatus, fonte unica) e uscite
 * (Zucchetti, stampa, backup). Le transizioni di stato usano v63SetWeekStatus (stessi blocchi, consolidamento e backup).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt}=U;
let ctx=null;
const ORDER=['Orari','Presidio','Reparti','Ore','Assenze','Apertura','Chiusura','Anagrafica','Settimana','Regole'];
function zuc(){try{return root.v63AnalyzeZucchetti?.()||null;}catch(_){return null;}}
function render(c,D){ctx=c;const st=U.status(D),m=root.GOPVHome?root.GOPVHome.current(D):{issues:[],blocking:0,planned:0,rows:0};
 const iss=m.issues||[],block=iss.filter(x=>x.sev==='blocca'),warn=iss.filter(x=>x.sev!=='blocca'),z=zuc();
 const areas={};for(const x of iss){const a=areas[x.area]=areas[x.area]||{b:0,w:0};x.sev==='blocca'?a.b++:a.w++;}
 const steps=[['bozza','Bozza','turni in preparazione'],['validata','Validata','controllata e consolidata nello storico'],['pubblicata','Pubblicata','orario comunicato']];
 const cur=st==='modificata'?0:Math.max(0,steps.findIndex(s=>s[0]===st));
 const canVal=!block.length&&m.rows>0&&st!=='validata'&&st!=='pubblicata',canPub=st==='validata'&&!block.length&&m.rows>0;
 const show=c.all?block:block.slice(0,10);
 return `<div class="u-page">${U.head({title:'Verifica e pubblica',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · ${U.pill(st)}`,actions:`${U.moreActions('Dettagli del controllo',`<button class="ds-btn sec" ${U.go('v76Check')}>Controllo completo (dettaglio)</button>${U.classicLink()}`)}`})}
 <div class="u-steps" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:10px">${steps.map(([k,l,d],i)=>`<section class="u-step ${i<cur||(i===cur&&i===2)?'done':i===cur?'cur':''}"><h2>${l}</h2><p>${d}</p></section>`).join('')}</div>
 ${st==='modificata'?'<div class="u-alert warn"><b>Settimana modificata dopo la validazione.</b> Verifica di nuovo e valida per riportarla allo stato corretto.</div>':''}
 <div class="u-cols"><div class="u-card"><h2>Esito del controllo <span class="u-chip ${block.length?'bad':'ok'}">${block.length} bloccanti</span><span class="u-chip ${warn.length?'warn':''}">${warn.length} avvisi</span></h2>
  ${!m.rows?`<p class="u-empty">Nessun turno pianificato. <button class="ds-btn link" ${U.go('v68ShowFinal',['colab'])}>Genera con Colab →</button> oppure <button class="ds-btn link" ${U.go('gopvShowWeek')}>inserisci i turni →</button></p>`:''}
  <div class="u-chips" style="margin-bottom:8px">${Object.entries(areas).sort((a,b)=>ORDER.indexOf(a[0])-ORDER.indexOf(b[0])).map(([a,n])=>`<span class="u-chip ${n.b?'bad':'warn'}">${esc(a)}: ${n.b?n.b+' bloccanti':''}${n.b&&n.w?' · ':''}${n.w?n.w+' avvisi':''}</span>`).join('')}</div>
  ${show.map(x=>`<div class="u-issue"><span class="sev blocca">Blocca</span><span class="t"><b>${esc(x.area)}</b> · ${esc(x.message)}</span><button class="ds-btn sec" ${U.go(x.go.fn,x.go.args)}>${esc(x.go.label)} <span aria-hidden="true">→</span></button></div>`).join('')||(m.rows?'<p class="ok">✓ Nessuna criticità bloccante: la settimana può essere validata.</p>':'')}
  ${block.length>show.length?`<button class="ds-btn link" data-u="all">Mostra tutte le ${block.length} criticità bloccanti</button>`:''}
  ${warn.length?`<details style="margin-top:8px"><summary>${warn.length} avvisi (non bloccano)</summary>${warn.map(x=>`<div class="u-issue"><span class="sev avviso">Avviso</span><span class="t"><b>${esc(x.area)}</b> · ${esc(x.message)}</span></div>`).join('')}</details>`:''}</div>
 <div><div class="u-card"><h2>Stato della settimana</h2>
  <div class="u-kv"><span>Ore pianificate</span><b>${fmt(m.planned,1)} h</b><span>Persone in turno</span><b>${m.worked??'—'} / ${m.headcount??'—'}</b><span>Presidio minimo</span><b class="${m.presHours?'bad':'ok'}">${m.presHours?fmt(m.presHours,1)+' h scoperte':'coperto'}</b></div>
  <p class="u-note">${!m.rows?'Inserisci almeno un turno per validare.':block.length?'Correggi i problemi bloccanti prima di validare o pubblicare.':st==='pubblicata'?'Orario pubblicato.':canPub?'Settimana validata: puoi pubblicare.':'Controlla i turni, poi valida la settimana.'}</p><div class="u-chips" style="margin-top:12px">
   <button class="ds-btn ${canVal?'':'sec'}" data-u="status" data-k="validata" ${canVal?'':'disabled'} title="${block.length?'Ci sono criticità bloccanti: la validazione verrà respinta con il dettaglio':st==='validata'||st==='pubblicata'?'Già validata':'Consolida la settimana nello storico'}">Valida</button>
   <button class="ds-btn ${canPub?'':'sec'}" data-u="status" data-k="pubblicata" ${canPub?'':'disabled'} title="${canPub?'Segna l’orario come comunicato':'Richiede una settimana validata e senza criticità bloccanti'}">Pubblica</button>
   ${st!=='bozza'?`<button class="ds-btn sec" data-u="status" data-k="bozza">Riporta in bozza</button>`:''}
   <button class="ds-btn link" ${U.go('v63OpenState')}>Storico stati</button></div>
  <p class="u-note">Validare salva la settimana nello storico (rotazioni, weekend, chiusure) e crea un backup. Una modifica successiva la riporta a «modificata».</p></div>
 <div class="u-card"><h2>Esporta per Zucchetti</h2><p class="${z?.bad?'bad':z?.warn?'warn':'u-muted'}" style="margin:0 0 8px">${z?z.bad?`${z.bad} errori bloccanti nel tracciato.`:z.warn?`${z.warn} avvisi da verificare.`:'Controllo formale senza errori.':'Controllo del tracciato al momento dell’esportazione.'}</p>
  <div class="u-chips"><button class="ds-btn sec" ${U.go('apriPreviewZucchetti')}>Anteprima</button><button class="ds-btn sec" ${U.go('esportaZucchetti')} ${st==='pubblicata'||st==='validata'?'':'title="Consigliato dopo la validazione"'}>Scarica CSV</button><button class="ds-btn link" ${U.go('v63OpenZucchettiProfile')}>Profilo Zucchetti</button></div></div>
 <div class="u-card"><h2>Stampa e backup</h2><div class="u-chips"><button class="ds-btn sec" ${U.go('apriMenuStampa')}>Stampa / PDF</button><button class="ds-btn sec" data-u="backup">Backup ora</button><button class="ds-btn link" ${U.go('v64OpenDesktop')}>Gestione dati e ripristino</button></div></div></div></div></div>`;}
function action(a,b){
 if(a==='all'){ctx.all=true;U.rerender();return;}
 if(a==='status'){const k=b.dataset.k;if(k==='bozza'&&root.confirm&&!root.confirm('Riportare la settimana in bozza? Dovrai validarla di nuovo prima di pubblicarla.'))return;// I blocchi (audit server, consolidamento, backup) restano in v63SetWeekStatus: fonte unica, con messaggio all'utente.
  Promise.resolve(root.v63SetWeekStatus?.(k)).catch(()=>{}).finally(()=>{U.rerender();root.GOPVShell?.badges?.();});return;}
 if(a==='backup'){if(root.v64Backup)root.v64Backup(true);else root.salvaMaster?.();}}
U.screen({id:'publish',title:'Verifica e pubblica',panels:['controls'],render,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.week_status,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D.scheduler_cfg,D.gruppi_presidio,D.ferie_annuali,D.richieste_ferie,D.ore_full_time,c.all])});
})(typeof window!=='undefined'?window:globalThis);
