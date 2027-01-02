/* Colab senza cercare i file (T-200, D-200…D-203).
 * - Export: il file della settimana viene copiato in «Documenti\Gestione Orari PV\Colab» insieme al notebook
 *   (una sola cartella, nomi leggibili). La pagina mostra il percorso con «Copia percorso» e «Mostra il file»
 *   (Esplora risorse si apre con il file già selezionato, pronto da trascinare su Colab).
 * - Import: area visibile «trascina qui lo ZIP» e risultati dei calcoli della settimana trovati nella cartella Download
 *   (riconosciuti dall'identificativo del calcolo nel nome dello ZIP, D-204),
 *   con la stessa importazione del pulsante (gopvImportSolverFile): nessun controllo saltato.
 * L'archivio Calcoli/<settimana>/<id>/input.json resta la fonte del registro calcoli: la cartella Colab è solo una copia.
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const desk=()=>root.GOPVDesktop&&root.GOPVDesktop.colabStage?root.GOPVDesktop:null;
const state=()=>{try{return root.GOPVUI?.state?.()||root.D||{};}catch(_){return {};}};
const say=m=>{try{if(typeof root.notify==='function')root.notify(m);else root.alert(m);}catch(_){}};
const when=t=>t?new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'';

/** Copia nella cartella Colab il file del calcolo (settimana, id) e il notebook; salva i percorsi per la pagina. */
async function stage(week,id,{reveal=true}={}){
 const api=desk();if(!api||!week||!id)return null;
 const r=await api.colabStage(week,id);
 const D=state(),ui=D.ui_v66||(D.ui_v66={});
 ui.colab_stage200={...(ui.colab_stage200||{}),[week]:{input:r.input,notebook:r.notebook,folder:r.folder,id,at:new Date().toISOString()}};
 try{root.setModSilent?.();root._scheduleAutosave?.();}catch(_){}
 if(reveal)api.colabReveal(r.input).catch(()=>{});
 return r;}
/** Dal percorso dell'archivio (…/Calcoli/<settimana>/<id>/input.json) alla copia nella cartella Colab. */
function stageFromPath(p){const m=String(p||'').match(/[\\/](\d{4}-\d{2}-\d{2})[\\/](solver-[A-Za-z0-9-]+)[\\/]input\.json$/);
 if(!m)return Promise.reject(new Error('Percorso del calcolo non riconosciuto'));return stage(m[1],m[2]);}
function staged(D){const s=D?.ui_v66?.colab_stage200?.[D.week_start];return s&&s.input?s:null;}

async function copy(text){
 try{await root.navigator.clipboard.writeText(text);}catch(_){
  const t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();
  try{document.execCommand('copy');}finally{t.remove();}}
 say('Percorso copiato. Su Colab, nella finestra di scelta del file, incollalo nel campo «Nome file» (Ctrl+V) e premi Invio.');}
function reveal(p){const api=desk();if(!api)return;api.colabReveal(p).catch(e=>say('Non riesco ad aprire la cartella: '+e.message));}

function pathRow(label,p,hint){return `<div class="c200-file"><div class="c200-l">${esc(label)}</div><code class="c200-p" title="${esc(p)}">${esc(p)}</code>
 <div class="c200-b"><button class="ds-btn sec" data-u="c200copy" data-p="${esc(p)}">Copia percorso</button><button class="ds-btn sec" data-u="c200show" data-p="${esc(p)}">Mostra il file</button></div>${hint?`<div class="c200-h">${hint}</div>`:''}</div>`;}

/** Riquadro del passo 2: dove sono notebook e file da caricare. */
function renderFiles(D){
 if(!desk())return '';
 const s=staged(D);
 if(!s)return `<p class="u-hint" style="margin:0">Quando crei il file, il programma lo mette con il notebook in <b>Documenti › Gestione Orari PV › Colab</b> e te lo mostra già selezionato.</p>`;
 return `<div class="c200-box">${s.notebook?pathRow('Notebook (File → Carica notebook)',s.notebook):''}
  ${pathRow('File da caricare dopo «Esegui tutto» (creato il '+when(s.at)+')',s.input,'Trascina il file dalla cartella nell’area di caricamento di Colab, oppure clicca «Scegli file», incolla il percorso nel campo <b>Nome file</b> e premi Invio.')}</div>`;}

/** Riquadro del passo 3: area di trascinamento visibile + ultimo ZIP scaricato (riempito dopo il disegno). */
function renderImport(){
 return `<div class="c200-drop" data-c200drop tabindex="0" role="button" aria-label="Trascina qui lo ZIP scaricato da Colab oppure clicca per sceglierlo" data-u="c200pick">
  <b>Trascina qui lo ZIP scaricato da Colab</b><span>oppure clicca per sceglierlo (non serve estrarlo)</span></div>
  ${desk()?'<div class="c200-last" data-keep="1" data-c200last></div>':''}`;}

let cache=null;
async function results(force){const api=desk();if(!api)return null;
 if(!force&&cache&&Date.now()-cache.t<4000)return cache.r;
 const r=await api.colabResults();cache={t:Date.now(),r};return r;}
/** D-204: abbina gli ZIP dei Download ai calcoli della settimana tramite l'identificativo nel nome
 * (risultato_<settimana>_<ultimi 12 caratteri dell'id>.zip, scritto dal notebook). Mai «l'ultimo ZIP scaricato».
 * Ritorna [{run,file}] dal calcolo più recente; per ogni calcolo lo ZIP più recente. */
function match(D,files){
 const R=root.GOPV96Runs,week=D?.week_start;if(!R||!week)return [];
 const out=[];
 for(const run of R.runs(D,week)){const tail=String(run.id||'').slice(-12);
  const f=(files||[]).filter(x=>x.week===week&&x.id_tail&&x.id_tail===tail).sort((a,b)=>b.mtime.localeCompare(a.mtime))[0];
  if(f)out.push({run,file:f});}
 return out;}
async function fillLast(box,force){
 const el=box?.querySelector?.('[data-c200last]');if(!el)return;
 let r;try{r=await results(force);}catch(e){el.innerHTML='';return;}
 const D=state(),R=root.GOPV96Runs,m=match(D,r?.files),latest=R?.runs(D)[0];
 const rows=m.slice(0,3).map(({run,file},i)=>{const st=R.statusOf(run,D),isLast=latest&&run.id===latest.id;
  return `<div class="c200-file" data-c200run="${esc(run.id)}"><div class="c200-l">Risultato del calcolo …${esc(run.id.slice(-12))} · file creato il ${esc(when(run.created_at))}${isLast?' (il più recente)':''} · ${esc(st.label)}</div>
  <code class="c200-p" title="${esc(file.path)}">${esc(file.name)} · scaricato il ${esc(when(file.mtime))}</code>
  <div class="c200-b"><button class="ds-btn ${i?'sec':''}" data-u="c200last" data-p="${esc(file.path)}">Importa questo risultato</button><button class="ds-btn sec" data-u="c200show" data-p="${esc(file.path)}">Mostra il file</button></div></div>`;}).join('');
 el.innerHTML=rows?`<div class="c200-box">${rows}<p class="u-hint" style="margin:0">Riconosciuti dall’identificativo del calcolo nel nome dello ZIP. <button class="ds-btn sec" data-u="c200refresh">Aggiorna</button></p></div>`
  :`<p class="u-hint" style="margin:0">Nella cartella Download${r?.downloads?' ('+esc(r.downloads)+')':''} non c’è ancora il risultato di un calcolo di questa settimana (risultato_${esc(D.week_start||'…')}_….zip). Scegli lo ZIP con «Importa il risultato» o trascinalo qui sopra. <button class="ds-btn sec" data-u="c200refresh">Cerca di nuovo</button></p>`;}

function b64ToFile(b64,name){const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
 return new File([u],name,{type:'application/zip'});}
async function importPath(p){const api=desk();if(!api)return;
 try{const r=await api.colabResultRead(p);await root.gopvImportSolverFile(b64ToFile(r.base64,r.name));}
 catch(e){root.alert?.('Importazione non riuscita: '+e.message);}}
async function importFile(f){
 if(!f)return;if(!/\.(zip|json)$/i.test(f.name)){root.alert?.('Trascina lo ZIP scaricato da Colab (risultato_….zip).');return;}
 try{await root.gopvImportSolverFile(f);}catch(e){root.alert?.('Importazione non riuscita: '+e.message);}}

/** Azioni data-u della pagina Colab (chiamate da ui90-colab.js). true = gestita. */
function action(a,b,e,box){
 if(a==='c200copy'){copy(b.dataset.p);return true;}
 if(a==='c200show'){reveal(b.dataset.p);return true;}
 if(a==='c200last'){importPath(b.dataset.p);return true;}
 if(a==='c200refresh'){fillLast(box,true);return true;}
 if(a==='c200pick'){root.v66ImportColabResult?.();return true;}
 return false;}
function bind(box){
 const z=box.querySelector('[data-c200drop]');
 if(z&&!z.__c200){z.__c200=true;
  // Il trascinamento sulla pagina intera resta in calcoli96.js; qui solo l'evidenza visiva e la tastiera.
  z.addEventListener('dragenter',()=>z.classList.add('on'));z.addEventListener('dragleave',ev=>{if(!z.contains(ev.relatedTarget))z.classList.remove('on');});
  z.addEventListener('drop',()=>z.classList.remove('on'));
  z.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();root.v66ImportColabResult?.();}});}
 fillLast(box,false);}

const api={match,stage,stageFromPath,staged,renderFiles,renderImport,action,bind,results,importPath,importFile,b64ToFile};
root.GOPVColabFiles=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
