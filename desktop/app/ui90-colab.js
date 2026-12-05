/* Genera con Colab (UI 90): tre passi con stato visibile — prepara il file, calcola su Colab, importa e rivedi.
 * Nessun calcolo locale: il programma crea il file, Google Colab calcola, il programma importa (vincolo permanente).
 * blockers(D) è la fonte unica dei controlli «prima del calcolo» (usata anche dalla vista classica).
 */
(function(root){
'use strict';
const U=root.GOPVUI;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TIME=v=>/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(v||'');
function pendingCount(){try{return root._permessoPendingSettimana?(root._permessoPendingSettimana()||[]).length:0;}catch(_){return 0;}}
/** Controlli prima di creare il file: [{text, fn, args}] (fn = funzione che porta alla correzione). */
function blockers(D){const out=[];
 if(!D.week_start)out.push({text:'Seleziona la settimana.',fn:'focusWeek',args:[]});
 if(!Object.keys(D.turni_db||{}).length)out.push({text:'Inserisci i dipendenti.',fn:'v68ShowPeople',args:['db']});
 const p=pendingCount();if(p)out.push({text:`Gestisci ${p===1?'la richiesta':'le '+p+' richieste'} in attesa.`,fn:'v68ShowPeople',args:['ferie']});
 for(const [name,t] of Object.entries(D.turni_db||{})){let count=0;
  for(const letter of ['A','B','C'])for(const [g,o] of Object.entries(t.turni?.[letter]||{})){if(!o||![o.e1,o.u1,o.e2,o.u2].some(Boolean))continue;
   if(!TIME(o.e1)||!TIME(o.u1)||o.e1>=o.u1||((o.e2||o.u2)&&(!TIME(o.e2)||!TIME(o.u2)||o.e2<o.u1||o.e2>=o.u2)))out.push({text:name+' · turno '+letter+' '+g+': verifica entrata e uscita.',fn:'gopvOpenPerson',args:[name]});else count++;}
  if(!t.fless&&!count)out.push({text:name+': manca un turno fisso. Compila A; B e C sono facoltativi.',fn:'gopvOpenPerson',args:[name]});}
 return out;}
function progress(D){try{return root.v81SolverProgress?root.v81SolverProgress():{exported:null,imported:null};}catch(_){return {exported:null,imported:null};}}
const when=t=>t?new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';

function render(c,D){const b=blockers(D),{exported,imported}=progress(D),hist=Object.entries(D.ui_v66?.solver_history84||{}).filter(([,r])=>r.week===D.week_start).reverse();
 let est={estimate:['?','?'],max:0};try{est=root.GOPV82.timing(root._v61SolverComplexity?.(),D.scheduler_cfg?.tempo_max_a_min);}catch(_){}
 const s1=exported?'done':b.length?'block':'cur',s2=imported?'done':exported?'cur':'',s3=imported?'done':exported?'cur':'';
 const rows=Object.values(D.entries||{}).flat().filter(r=>r?.dipendente&&root.GOPVHours?.rowMinutes(r)>0).length;
 return `<div class="u-page">${U.head({title:'Genera l’orario con Colab',sub:`${esc(U.weekLabel(D))} · ${imported?'risultato importato il '+when(imported):exported?'file creato il '+when(exported)+': continua su Colab':'prepara il file di calcolo'}${rows&&!imported?` · in griglia ci sono già ${rows} turni`:''}`,
  actions:`<button class="ds-btn sec" ${U.go('v68ShowDemand',['rules'])}>Regole del calcolo</button>${U.classicLink()}`})}
 <div class="u-steps">
  <section class="u-step ${s1}"><h2>Prepara il file</h2><p>Persone, disponibilità, assenze, regole e minimi di copertura della settimana in un file per Colab.</p>
   ${b.length?`<div class="u-alert bad" style="margin:0"><b>Da sistemare prima del calcolo (${b.length})</b>${b.slice(0,6).map(x=>`<div class="u-issue"><span class="t">${esc(x.text)}</span><button class="ds-btn sec" ${U.go(x.fn,x.args)}>Risolvi <span aria-hidden="true">→</span></button></div>`).join('')}${b.length>6?`<p class="u-muted">… altri ${b.length-6}</p>`:''}</div>`:'<p class="ok">✓ Dati pronti. I controlli completi si ripetono quando crei il file.</p>'}
   <div class="row"><button class="ds-btn" ${U.go('v66ExportForColab')} ${b.length?'disabled':''}>Crea il file per Colab</button><button class="ds-btn sec" ${U.go('v66RunPrecheck')}>Verifica dati e regole</button></div></section>
  <section class="u-step ${s2}"><h2>Calcola su Google Colab</h2><p>Attesa indicativa <b>${esc(est.estimate.join('–'))} minuti</b> (massimo ${esc(Math.round((est.max||0)/60))} min per la soluzione A).</p>
   <ol style="margin:0;padding-left:18px;color:var(--ds-muted)"><li>Apri Colab e carica il notebook del programma (File → Carica notebook).</li><li>Premi «Esegui tutto» e scegli il file creato al passo 1.</li><li>Attendi il download del file risultato (.zip).</li></ol>
   <div class="row"><button class="ds-btn ${s2==='cur'?'':'sec'}" ${U.go('v66OpenGoogleColab')}>Apri Google Colab</button><button class="ds-btn sec" ${U.go('v66OpenSolverFolder')}>Cartella del notebook</button><button class="ds-btn sec" ${U.go('v832OpenSolverArchive')}>File creati</button></div></section>
  <section class="u-step ${s3}"><h2>Importa e rivedi</h2><p>Scegli il file risultato scaricato da Colab. Se Colab propone due soluzioni (A senza straordinari, B con straordinari) potrai scegliere quale applicare.</p>
   <div class="row"><button class="ds-btn ${s3==='cur'?'':'sec'}" ${U.go('v66ImportColabResult')}>Importa il risultato</button>${imported?`<button class="ds-btn sec" ${U.go('gopvShowWeek')}>Apri la griglia</button><button class="ds-btn" ${U.go('v68ShowFinal',['controls'])}>Verifica e pubblica <span aria-hidden="true">→</span></button>`:''}</div></section>
 </div>
 ${hist.length?`<div class="u-card" style="margin-top:10px"><h2>Calcoli di questa settimana</h2><table class="u-tab"><thead><tr><th>Data</th><th>Calcolo</th><th>Esito</th><th>Soluzione</th></tr></thead><tbody>${hist.map(([id,r])=>`<tr><td>${esc(when(r.exported_at||r.imported_at))}</td><td>${esc(id.slice(-12))}</td><td>${esc(r.status||'in attesa')}</td><td>${esc(r.mode||'—')}</td></tr>`).join('')}</tbody></table></div>`:''}
 <p class="u-hint">Il calcolo avviene solo su Google Colab: sul PC non viene installato alcun motore di calcolo. I nomi dei dipendenti nel file sono pseudonimizzati.</p></div>`;}

const api={blockers,progress};root.GOPVColab=api;
if(U)U.screen({id:'colab',title:'Genera con Colab',panels:['colab'],render,
 sig:D=>JSON.stringify([D.week_start,D.turni_db,D.ui_v66,D.last_solver_import_file_v711,D.last_solver_import_v70,D.ferie_annuali,D.richieste_ferie,D.scheduler_cfg?.tempo_max_a_min,Object.values(D.entries||{}).flat().length])});
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
