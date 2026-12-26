/* UI 90 — nucleo comune delle nuove schermate (concept A + vista giorno del B + Ctrl+K/«Da fare» del C).
 * Ogni schermata è un modulo registrato con GOPVUI.screen({...}) e disegnata dentro il pannello esistente
 * (#p-LUN … #p-DOM, #p-db, #p-prod, …): i pannelli e le funzioni di navigazione v68 restano la struttura,
 * il loro contenuto storico resta nel DOM, nascosto, perché alcune funzioni storiche lo leggono (stampa, export).
 * Viste classiche rimosse (T-160, D-160): ogni funzione che offrivano è nella nuova interfaccia (docs/VISTE_CLASSICHE.md).
 * Aggiornamento in tempo reale: ridisegno con confronto del DOM (morph) che non tocca il campo in modifica.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ore=v=>root.GOPVHours.ore(v),oreSgn=v=>root.GOPVHours.oreSgn(v),hm=v=>root.GOPVHours.hm(v);
const fmt=(n,d=0)=>Number(n||0).toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d});
const sgn=(n,d=1)=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n),d);
const state=()=>typeof D!=='undefined'?D:root.D;
const num=(v,kind)=>{const n=root.GOPV86?.numeric?root.GOPV86.numeric(v,kind):Number(v);return Number.isFinite(n)?n:0;};
/** Numero scritto in un campo (6,5 · 6.5 · € 2.500): NaN se vuoto o non valido. num() dà 0 e un testo sbagliato verrebbe salvato come 0. */
const parse=(v,kind)=>{const s=String(v??'').trim();if(!s)return NaN;const n=root.GOPV86?.numeric?root.GOPV86.numeric(s,kind):Number(s.replace(',','.'));return Number.isFinite(n)?n:NaN;};

// ---------- Registro schermate ----------
const screens=[];
/** def: {id, title, panels:[ids], render(ctx)->html, bind?(el,ctx), sig?(D,ctx)->string} */
function screen(def){screens.push(def);return def;}
const activeId=()=>document.querySelector('#panels>.panel.on')?.id?.slice(2)||'';
function forPanel(id){return screens.find(s=>s.panels.includes(id));}
/** Viste classiche rimosse (T-160): sempre false. Le preferenze salvate dalle versioni precedenti vengono cancellate. */
function classic(){return false;}
function clearClassicPrefs(){try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&(k.startsWith('gopv90-classic-')||k==='gopv91-topbar-classic'))localStorage.removeItem(k);}}catch(_){}}
clearClassicPrefs();

// ---------- Morph: aggiorna il DOM senza ricrearlo (focus, selezione e scroll conservati) ----------
function morph(a,b){
 if(a.nodeType!==b.nodeType||a.nodeName!==b.nodeName||(a.nodeType===1&&a.dataset.key!==b.dataset.key)){if(a.parentNode)a.replaceWith(b);return;}
 if(a.nodeType===3||a.nodeType===8){if(a.data!==b.data)a.data=b.data;return;}
 if(a.nodeType!==1)return;
 const focused=a===document.activeElement,field=/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
 for(const at of [...a.attributes])if(!b.hasAttribute(at.name)&&!(a.tagName==='DETAILS'&&at.name==='open'))a.removeAttribute(at.name);
 for(const at of [...b.attributes]){if(focused&&field&&at.name==='value')continue;if(a.tagName==='DETAILS'&&at.name==='open')continue;if(a.getAttribute(at.name)!==at.value)a.setAttribute(at.name,at.value);}
 if(field){if(a.tagName==='SELECT'){morphKids(a,b);if(!focused&&a.value!==b.value)a.value=b.value;}
  else if(!focused){const nv=a.tagName==='TEXTAREA'?b.value:(b.getAttribute('value')??'');if(a.value!==nv)a.value=nv;}// D-390: textarea = contenuto, non attributo
  if(a.type==='checkbox'&&!focused)a.checked=b.hasAttribute('checked');return;}
 if(a.dataset.keep==='1')return; // contenuto gestito dal modulo (es. editor aperto)
 morphKids(a,b);}
function morphKids(a,b){const kids=[...b.childNodes];
 for(let i=0;i<kids.length;i++){const x=a.childNodes[i];if(x)morph(x,kids[i]);else a.append(kids[i]);}
 while(a.childNodes.length>kids.length)a.lastChild.remove();}

// ---------- Montaggio e ridisegno ----------
const ctxs=new Map();let lastSig='';
function ctxFor(s){if(!ctxs.has(s.id))ctxs.set(s.id,{});return ctxs.get(s.id);}
// Nota: ogni scrittura sul DOM è condizionata. La shell osserva #panels: una scrittura «uguale» (es. classList.remove
// di una classe assente) genera comunque una mutazione e quindi un ciclo infinito di sync → mount.
const setCls=(el,c,on)=>{if(el.classList.contains(c)!==on)el.classList.toggle(c,on);};
const setHidden=(el,h)=>{if(el.hidden!==h)el.hidden=h;};
function mount(force){
 if(typeof document==='undefined')return;const id=activeId(),p=id&&document.getElementById('p-'+id);
 document.querySelectorAll('#panels>.panel.ui90-on').forEach(x=>{if(x!==p){setCls(x,'ui90-on',false);setCls(x,'ui90-wrap',false);}});
 if(!p)return;const s=forPanel(id);
 if(!s){setCls(p,'ui90-on',false);setCls(p,'ui90-wrap',false);return;}
 let box=p.querySelector(':scope>.ui90');
 if(!box){box=document.createElement('section');box.className='ui90';box.dataset.screen=s.id;p.prepend(box);force=true;}
 setHidden(box,false);setCls(p,'ui90-on',true);setCls(p,'ui90-wrap',!!s.wrap);
 const D=state(),ctx=ctxFor(s);ctx.panel=id;
 const sig=s.id+'|'+id+'|'+(s.sig?s.sig(D,ctx):baseSig(D))+'|'+JSON.stringify(ctx.ui||{});
 if(!force&&sig===lastSig&&box.dataset.screen===s.id&&box.childElementCount)return;
 lastSig=sig;draw(s,box,ctx);}
// Audit 14/12: sostituire il campo che ha il fuoco fa generare al browser «change»/«blur» su quel campo; il gestore salva e
// chiede un ridisegno DENTRO il ridisegno in corso, che poi lavorava su nodi già staccati («replaceWith … no longer a child»).
// Il ridisegno annidato viene rimandato a fine ridisegno (una volta sola, forzato: i dati sono già cambiati).
let drawing=false,pending=false;
function draw(s,box,ctx){if(drawing){pending=true;return;}drawing=true;try{draw0(s,box,ctx);}finally{drawing=false;}
 if(pending){pending=false;queueMicrotask(()=>mount(true));}}
function draw0(s,box,ctx){const t0=performance.now();let html;
 try{html=s.render(ctx,state());}catch(e){console.error('UI90 '+s.id,e);html=`<div class="u-page"><div class="u-alert bad"><b>La schermata non può essere mostrata.</b> ${esc(e.message)} <button class="ds-btn sec" data-u="retry">Riprova</button> Se il problema resta, salva un backup e segnala il messaggio.</div></div>`;}
 const next=document.createElement('section');next.className='ui90';next.dataset.screen=s.id;next.innerHTML=html;
 if(box.dataset.screen!==s.id||!box.childElementCount){box.innerHTML=html;box.dataset.screen=s.id;}else morphKids(box,next);
 if(!box.__u90bound){box.__u90bound=true;box.addEventListener('click',e=>onClick(e,box));
  for(const t of ['input','change'])box.addEventListener(t,draftKeep,true);}
 draftApply(box);
 try{s.bind?.(box,ctx);}catch(e){console.error(e);}
 root.__gopv90LastRenderMs=performance.now()-t0;}
// ---------- Bozze dei campi (D-405, Marco 23/12: «quando compilo si cancella») ----------
// Dentro un contenitore data-draft="chiave" quello che si scrive resta anche se la pagina si ridisegna (salvataggio di un altro
// campo, aggiornamento, cambio giorno e ritorno), finché non viene applicato: draftDone(chiave) dopo il salvataggio.
const drafts=new Map();
const draftId=el=>el.tagName+'|'+(el.type==='radio'?el.value+'|':'')+Object.entries(el.dataset).map(([k,v])=>k+'='+v).sort().join('|');
const draftVal=el=>el.type==='checkbox'||el.type==='radio'?el.checked:el.value;
function draftBox(el){const c=el?.closest?.('[data-draft]');return c&&/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&el.type!=='file'&&Object.keys(el.dataset).length?c:null;}
function draftKeep(e){const el=e.target,c=draftBox(el);if(!c)return;const k=c.dataset.draft;if(!drafts.has(k))drafts.set(k,new Map());drafts.get(k).set(draftId(el),draftVal(el));if(c.dataset.dirty!=='1')c.dataset.dirty='1';}
function draftApply(box){if(!drafts.size)return;for(const c of box.querySelectorAll('[data-draft]')){const m=drafts.get(c.dataset.draft);if(!m?.size)continue;let n=0;
  for(const el of c.querySelectorAll('input,textarea,select')){const id=draftId(el);if(!m.has(id)||el.disabled||draftBox(el)!==c)continue;const v=m.get(id);
   if(el===document.activeElement){n++;continue;}
   if(draftVal(el)===v){m.delete(id);continue;}// uguale al dato salvato: niente da ricordare
   n++;if(el.type==='checkbox'||el.type==='radio')el.checked=v;else el.value=v;}
  if(n)c.dataset.dirty='1';}}
/** Valore salvato: la bozza del campo (o di tutto il contenitore) non serve più. */
function draftDone(x){if(typeof x==='string'){drafts.delete(x);return;}const c=draftBox(x);if(!c)return;const m=drafts.get(c.dataset.draft);m?.delete(draftId(x));if(m&&!m.size)drafts.delete(c.dataset.draft);}
const draftHas=k=>!!drafts.get(k)?.size;
const baseSig=D=>JSON.stringify([D.week_start,D.week_status,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D._dipOrdine,D.produttivita,D.scheduler_cfg,D.ferie_annuali,D.richieste_ferie,D.gruppi_presidio,D.nome_pv,D.codice_negozio,D.nome_manager,D.ore_full_time,D.colab_v66,D.last_solver_import_v70,D.straordinari_v375,D.hard_validation_v70]);
/** Ridisegna la schermata attiva solo se i dati sono cambiati (chiamato dalla shell dopo ogni modifica e ogni 1,5 s). */
function refresh(){mount(false);}
function rerender(){mount(true);}

// ---------- Azioni comuni (data-u="…") ----------
function onClick(e,box){const b=e.target.closest('[data-u]');if(!b||!box.contains(b))return;const s=screens.find(x=>x.id===box.dataset.screen);
 const a=b.dataset.u;
 if(a==='retry'){e.preventDefault();mount(true);return;}
 if(a==='go'){e.preventDefault();const [fn,args]=JSON.parse(b.dataset.args||'[]');run(fn,args);return;}
 if(a==='undo'){e.preventDefault();root.undo?.();return;}
 if(a==='redo'){e.preventDefault();root.redo?.();return;}
 s?.action?.(a,b,e,ctxFor(s),box);}
function run(fn,args){if(fn==='focusWeek'){if(root.GOPVWeeks?.open){root.GOPVWeeks.open();return;}const w=document.getElementById('wkstart');w?.focus();w?.showPicker?.();return;}const f=root[fn];if(typeof f==='function')return f(...(args||[]));}
const go=(fn,args=[])=>`data-u="go" data-args="${esc(JSON.stringify([fn,args]))}"`;

// ---------- Modifica dei dati: una sola via (storico annulla/ripeti, salvataggio, stato settimana) ----------
// EV-26: ogni modifica dalle schermate entra nello storico delle operazioni (GOPVStorico), extra = {origine, nota}.
function commit(mutator,extra){try{root.gopvHistorySync?.('commit');}catch(_){}// RS-18: base dell'Annulla = stato attuale
 const D=state();let p=null;try{p=root.GOPVStorico?.pre(D)||null;}catch(_){}const r=mutator(D);
 try{if(p)root.GOPVStorico.post(D,p,extra||{});}catch(e){console.error('storico',e);}
 if(typeof root.setMod==='function')root.setMod();
 rerender();root.GOPVShell?.badges?.();return r;}

// ---------- Componenti ----------
function weekLabel(D){if(!D.week_start)return 'settimana da scegliere';const a=new Date(D.week_start+'T12:00:00'),b=new Date(a.getTime()+6*864e5);
 const o={day:'numeric',month:'short'};return a.toLocaleDateString('it-IT',o)+' – '+b.toLocaleDateString('it-IT',{...o,year:'numeric'});}
function dayDate(D,i){if(!D.week_start)return '';const d=new Date(D.week_start+'T12:00:00');d.setDate(d.getDate()+i);return d;}
function status(D){return D.week_status_by_week?.[D.week_start]||D.week_status||'bozza';}
/** Intestazione uniforme di pagina: titolo, sottotitolo, azioni a destra, eventuale sottonavigazione. */
function head({title,sub='',actions='',tabs=''}){return `<div class="u-head"><div class="u-title"><h1>${title}${root.GOPVGuida?'<button type="button" class="ds-btn link u-help" data-g101-page title="Guida a questa pagina (F1)">Guida</button>':''}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="u-actions">${actions}</div></div>${tabs}`;}
function kpi(label,value,detail='',tone=''){return `<div class="u-kpi ${tone}"><div class="l">${label}</div><div class="v">${value}</div>${detail?`<div class="d">${detail}</div>`:''}</div>`;}
/** UX 3.4: produttività calcolata su una pianificazione incompleta = valore provvisorio (formula invariata).
 *  planned/due in ore; incompleta se mancano più di 0,25 h alle ore dovute. */
function provisional(planned,due,sales){planned=+planned||0;due=+due||0;sales=+sales||0;const missing=Math.max(0,due-planned);const incomplete=due>0&&missing>0.25;
 // Verifica esterna 18/12 (V18-05): sotto il 10% la percentuale si legge con un decimale (0,4%, non 0%); a orario completo = ricavi budget ÷ ore dovute.
 const raw=due>0?Math.min(100,planned/due*100):0,pctTxt=raw>0&&raw<10?fmt(raw,1):String(Math.round(raw)),est=incomplete&&sales>0&&due>0?sales/due:0;
 // D-401: a settimana incompleta il numero principale è quello a orario completo; il rapporto sulle sole ore già scritte resta nel dettaglio.
 const now=planned>0&&sales>0?sales/planned:0;
 return {incomplete,planned,due,missing,pct:Math.round(raw),pctTxt,est,now,value:`${incomplete&&est?'≈ '+fmt(est,1):fmt(now,1)} €/h`,
  short:incomplete?`provvisoria · ${pctTxt}%`:'',
  note:incomplete?`<span class="u-prov" data-u-prov="1" title="Pianificazione incompleta: il valore cambierà quando la settimana sarà completa (formula invariata: ricavi budget ÷ ore pianificate)">Provvisoria: ${root.GOPVHours.ore(planned)} h su ${root.GOPVHours.ore(due)} h (${pctTxt}%), mancano ${root.GOPVHours.ore(missing)} h${est?` · a orario completo ≈ ${fmt(est,1)} €/h`:''}${now?` · sulle sole ore già scritte ${fmt(now,1)} €/h`:''}</span>`:''};}
function seg(items,cur,attr='data-u="tab"'){return `<div class="u-seg" role="tablist">${items.map(([k,l])=>`<button type="button" role="tab" aria-selected="${k===cur}" class="${k===cur?'on':''}" ${attr} data-k="${esc(k)}">${l}</button>`).join('')}</div>`;}
/** Menu contestuale «Altro» per le azioni secondarie (ripreso dalla PR #9, T-162). items: html di pulsanti. */
function moreActions(label,html,badge){if(!html)return '';return `<details class="u-tools u-more-actions"><summary class="ds-btn sec">${esc(label)}${badge?` <span class="u-chip warn">${badge}</span>`:''} ▾</summary><div class="u-tools-m" role="menu">${html}</div></details>`;}
if(typeof document!=='undefined'){
 document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const m=document.querySelector('.u-tools[open]');if(m){m.open=false;m.querySelector('summary')?.focus();}});
 document.addEventListener('click',e=>{for(const m of document.querySelectorAll('.u-tools[open]'))if(!m.contains(e.target)||(e.target.closest?.('.u-tools-m button,.u-tools-m a')))m.open=false;});}
/** Compatibilità: la «Vista classica» non esiste più (T-160). */
function classicLink(){return '';}
function pill(st){return `<span class="ds-pill ${esc(st)}">${esc(st)}</span>`;}
// UX-01: lo stato della settimana si mostra sempre con la fase A–G (come in alto e in Home), non con «bozza».
function phasePill(D){const W=root.GOPVWeeks;try{if(W&&D?.week_start){const c=W.lightPhase(D,D.week_start);return W.pillHtml(c);}}catch(_){}return pill(status(D));}

const api={DAYS,DAY_LONG,esc,fmt,ore,oreSgn,hm,hmSgn:v=>root.GOPVHours.hmSgn(v),sgn,num,parse,state,screen,screens,mount,refresh,rerender,morph,commit,draftDone,draftHas,run,go,moreActions,head,kpi,provisional,seg,pill,phasePill,classic,classicLink,weekLabel,dayDate,status,forPanel,activeId,ctxFor};
root.GOPVUI=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
