/* Genera con Colab (UI 90): tre passi con stato visibile — prepara il file, calcola su Colab, importa e rivedi.
 * Nessun calcolo locale: il programma crea il file, Google Colab calcola, il programma importa (vincolo permanente).
 * blockers(D) è la fonte unica dei controlli «prima del calcolo» (usata anche dalla vista classica).
 */
(function(root){
'use strict';
const U=root.GOPVUI;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function pendingCount(){try{return root._permessoPendingSettimana?(root._permessoPendingSettimana()||[]).length:0;}catch(_){return 0;}}
/** D-401: esito unico di «Prepara la settimana» (stesso criterio di Home, fasi e del pulsante in Prepara). */
function gateOf(){try{return root.GOPV94Prepare?.gate?.()||null;}catch(_){return null;}}
/** Controlli prima di creare il file: [{text, fn, args}] (fn = funzione che porta alla correzione). */
function blockers(D){const out=[];
 if(!D.week_start)out.push({text:'Seleziona la settimana.',fn:'focusWeek',args:[]});
 if(!Object.keys(D.turni_db||{}).length)out.push({text:'Inserisci i dipendenti.',fn:'v68ShowPeople',args:['db']});
 const p=pendingCount();if(p)out.push({text:`Gestisci ${p===1?'la richiesta':'le '+p+' richieste'} in attesa.`,fn:'v68ShowPeople',args:['ferie']});
 // Turni A/B/C: fonte unica turni95.js. Le anomalie correggibili da sole sono un'unica riga verso «Prepara la settimana».
 const T=root.GOPV95Turni,iss=T?T.scan(D):[],fix=iss.filter(i=>i.fixable).length;
 if(fix)out.push({text:`${fix} orari dei turni A/B/C scritti in modo non standard: si sistemano con «Normalizza automaticamente».`,fn:'v66RunPrecheck',args:[]});
 const seen=new Set();for(const i of iss.filter(i=>!i.fixable)){const k=i.nome+'|'+i.turno+'|'+i.giorno;if(seen.has(k))continue;seen.add(k);
  out.push({text:i.code==='FISSO_SENZA_MODELLO'?`${i.nome}: manca un turno fisso. Compila A; B e C sono facoltativi.`:`${i.nome} · turno ${i.turno} ${i.giorno}: ${i.text}.`,fn:i.turno?'gopvOpenTurno':'gopvOpenPerson',args:i.turno?[i.nome,i.turno,i.giorno,i.field]:[i.nome]});}
 // I motivi precisi di dati mancanti e turni A/B/C sono già qui sopra; mancanze e turni a mano fuori regola no.
 const g=out.length?null:gateOf();if(g&&!g.go)out.push({text:g.text,fn:'gopvPrepare94',args:[],t:g.t,gate:true});
 return out;}
function progress(D){try{return root.v81SolverProgress?root.v81SolverProgress():{exported:null,imported:null};}catch(_){return {exported:null,imported:null};}}
const when=t=>t?new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';

// UX-03: impostazioni del calcolo solo qui (prima anche in Regole › Calcolo con Colab), in un riquadro chiuso.
function calcBox(c,D){const S=root.GOPVCalcSettings;if(!S)return '';
 return `<details class="u-adv" data-ux03="calcolo" ${c.calcOpen?'open':''} style="margin-top:8px"><summary><b>Impostazioni avanzate</b> <span class="u-muted">· ${esc(S.summary(D))}</span></summary><div style="margin-top:6px">${S.html(D)}</div></details>`;}
/** D-421: i turni fissi fuori dall'apertura non impediscono il calcolo, ma il risultato non si potrà approvare: si dice prima. */
function fuoriBox(g){const L=g.fuori||[];if(!L.length)return '';
 return `<div class="u-alert warn" data-fuori421 style="margin:0"><b>${L.length===1?'Un turno fisso è':L.length+' turni fissi sono'} fuori dall’orario di apertura: l’orario calcolato non si potrà approvare.</b>${L.slice(0,4).map(x=>`<div>${esc(x)}</div>`).join('')}${L.length>4?`<div>e altri ${L.length-4}</div>`:''}<button class="ds-btn sec" style="margin-top:6px" ${U.go('gopvPrepare94')}>${L.length===1?'Spostalo':'Spostali'} prima del calcolo <span aria-hidden="true">→</span></button></div>`;}
function render(c,D){const b=blockers(D),g=b.length?null:gateOf(),{exported,imported}=progress(D),R=root.GOPV96Runs;
 let est={estimate:['?','?'],max:0};try{est=root.GOPV82.timing(root._v61SolverComplexity?.(),D.scheduler_cfg?.tempo_max_a_min);}catch(_){}
 const s1=exported?'done':b.length?'block':'cur',s2=imported?'done':exported?'cur':'',s3=imported?'done':exported?'cur':'';
 const rows=Object.values(D.entries||{}).flat().filter(r=>r?.dipendente&&root.GOPVHours?.rowMinutes(r)>0).length;
 return `<div class="u-page">${(root.GOPVFlusso?root.GOPVFlusso.bar(D,'genera'):'')+U.head({title:'Genera l’orario',sub:`${esc(U.weekLabel(D))} · ${imported?'risultato importato il '+when(imported):exported?'file creato il '+when(exported)+': continua su Colab':'prepara il file di calcolo'}${rows&&!imported?` · in griglia ${rows===1?'c’è già 1 turno':`ci sono già ${rows} turni`}`:''}`,
  actions:''})}
 <div class="u-steps">
  <section class="u-step ${s1}"><h2>Prepara il file</h2><p>Persone, disponibilità, assenze, regole e minimi di copertura della settimana in un file per Colab.</p>
   ${b.length?`<div class="u-alert bad" style="margin:0"><b>Da sistemare prima del calcolo (${b.length})</b>${b.map(x=>`<div class="u-issue"><span class="t">${esc(x.text)}</span>${x.gate?'':`<button class="ds-btn sec" ${U.go(x.fn,x.args)}>Risolvi <span aria-hidden="true">→</span></button>`}</div>`).join('')}</div>`:g?.dati?`${fuoriBox(g)}${g.dati>(g.fuori||[]).length?`<p class="ok">✓ Il file si può creare. ${g.dati-(g.fuori||[]).length===1?'Un dato resta':(g.dati-(g.fuori||[]).length)+' dati restano'} da completare: non ${g.dati-(g.fuori||[]).length===1?'blocca':'bloccano'} il calcolo. <button class="ds-btn link" ${U.go('gopvPrepare94')}>Vedi →</button></p>`:''}`:g?'<p class="ok">✓ Controlli superati: il file si può creare.</p>':'<p class="u-muted">I controlli completi si fanno quando crei il file.</p>'}
   ${(()=>{const L=root.GOPVCopertura441?.spenti(D)||[];return L.length?`<div class="u-alert warn" data-c441="colab" style="margin:0 0 8px"><b>Minimi dei reparti spenti.</b> Il calcolo non controlla se in ogni reparto c’è qualcuno. <button class="ds-btn link" ${U.go('gopvPrepare94')}>Vedi e decidi →</button></div>`:'';})()}
   ${R?R.renderMode(D,U.go):''}
   ${calcBox(c,D)}
   <div class="row">${b.length===1&&b[0].gate?`<button class="ds-btn" ${U.go(b[0].fn,b[0].args)}>${esc(b[0].t)} <span aria-hidden="true">→</span></button>`:`<button class="ds-btn" ${U.go('v66ExportForColab')} ${b.length?'disabled':''}>Crea il file per Colab</button>`}${U.moreActions('Altre azioni',`<button class="ds-btn link" ${U.go('v66RunPrecheck')}>Verifica dati e regole<small>controlli completi senza creare il file</small></button>`)}</div></section>
  <section class="u-step ${s2}"><h2>Calcola su Google Colab</h2><p>Attesa indicativa <b>${esc(est.estimate.join('–'))} minuti</b> (massimo ${esc(Math.round((est.max||0)/60))} min per la soluzione A).</p>
   <details class="u-come" ${D.last_solver_import_v70?'':'open'}><summary>Come si fa, passo per passo</summary><ol style="margin:0;padding-left:18px;color:var(--ds-muted)"><li>Apri Colab e carica il notebook del programma (File → Carica notebook).</li><li>Premi «Esegui tutto» e trascina nel riquadro blu il file creato al passo 1 (o premi «Scegli il file»).</li><li>Segui il cruscotto: mostra la prima soluzione completa e i miglioramenti. Per fermare prima, premi ■ (Interrompi): l’orario già trovato non si perde.</li><li>Attendi il download del file risultato (.zip).</li></ol></details>
   ${R?R.renderVersions(D):''}
   ${root.GOPVColabFiles?root.GOPVColabFiles.renderFiles(D):''}
   <div class="row"><button class="ds-btn ${s2==='cur'?'':'sec'}" ${U.go('v66OpenGoogleColab')}>Apri Google Colab</button>${U.moreActions('Altre azioni',`<button class="ds-btn link" ${U.go(root.GOPVDesktop?'gopvOpenColabFolder':'v66OpenSolverFolder')}>Cartella Colab<small>notebook e file da trascinare</small></button><button class="ds-btn link" ${U.go('v832OpenSolverArchive')}>File creati<small>elenco dei file per Colab di questa settimana</small></button>`)}</div></section>
  <section class="u-step ${s3}"><h2>Importa e rivedi</h2><p>Se Colab propone due soluzioni (A senza straordinari, B con straordinari) potrai scegliere quale applicare.</p>
   ${root.GOPVColabFiles?root.GOPVColabFiles.renderImport():''}
   <div class="row"><button class="ds-btn ${s3==='cur'?'':'sec'}" ${U.go('v66ImportColabResult')}>Importa il risultato</button>${imported?`<button class="ds-btn sec" ${U.go('gopvShowWeek')}>Apri la griglia</button><button class="ds-btn" ${U.go('v68ShowFinal',['controls'])}>Verifica e pubblica <span aria-hidden="true">→</span></button>`:''}</div></section>
 </div>
 ${root.GOPV100Curve?root.GOPV100Curve.colabCard(D):''}
 ${R?R.renderHistory(D,U.go):''}
 <p class="u-hint">Il calcolo avviene solo su Google Colab: sul PC non viene installato alcun motore di calcolo. I nomi dei dipendenti nel file sono pseudonimizzati.</p></div>`;}

root.gopvOpenColabFolder=()=>root.GOPVDesktop?.openPath('colab');
const api={blockers,progress};root.GOPVColab=api;
if(U)U.screen({id:'colab',title:'Genera orario',panels:['colab'],render,
 action:(a,b,e,ctx,box)=>{root.GOPVColabFiles?.action(a,b,e,box);},bind:box=>{root.GOPVColabFiles?.bind(box);if(box.__ux03)return;box.__ux03=true;
  box.addEventListener('change',e=>root.GOPVCalcSettings?.change(e));
  box.addEventListener('toggle',e=>{if(e.target?.dataset?.ux03==='calcolo')U.ctxFor({id:'colab'}).calcOpen=e.target.open;},true);},
 sig:(D,c)=>JSON.stringify([c&&c.calcOpen,D.scheduler_cfg?.solver_strategy,D.scheduler_cfg?.freeze_mode,D.week_start,D.turni_db,D.ui_v66,D.scheduler_cfg?.arresto_v96,root.GOPV96Runs?.fingerprint(D).hash,D.last_solver_import_file_v711,D.last_solver_import_v70,D.straordinari_v375,D.ferie_annuali,D.richieste_ferie,D.scheduler_cfg?.tempo_max_a_min,D.entries,D.attivita_v100,D.coperture_forzate_v92,D.minimi_fascia_v92,D.prese_atto_v94,D.riposi_v94,D.calendario_v330,D.rules_v61,D.scheduler_cfg?.rules_v61,D.produttivita?.curva_ingressi,D.scheduler_cfg?.presidio_bdg,D.scheduler_cfg?.money_time_v100,D.gruppi_presidio])});
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
