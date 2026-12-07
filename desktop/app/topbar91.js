/* Barra superiore unica (Fase 7, D-23). Sostituisce alla vista la testata storica (header) e la seconda barra (#v75-tools),
 * che restano nel DOM, nascoste, perché le funzioni classiche le usano. Nessuna nuova logica: ogni comando chiama la funzione esistente.
 * Contenuto: nome e versione · settimana (‹ data ›) · stato della settimana · stato del salvataggio e Salva · Annulla / Ripeti · Altro.
 * Tolti perché già presenti una sola volta altrove: Regole, Impostazioni negozio (menu Impostazioni), Backup e ripristino,
 * Importa dati / Apri JSON (menu a sinistra), Controllo completo (= Verifica e pubblica), Richieste (Ferie e calendario),
 * export Zucchetti (Verifica e pubblica), ricarica output solver (Genera con Colab).
 * Barra precedente ripristinabile da «Altro → Barra della versione precedente» fino al collaudo (GOPVUI.classic('topbar')).
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state=()=>typeof D!=='undefined'?D:root.D;
const KEY='gopv91-topbar-classic';
const classic=v=>{try{if(v!==undefined)localStorage.setItem(KEY,v?'1':'0');return localStorage.getItem(KEY)==='1';}catch(_){return false;}};
const fn=n=>typeof root[n]==='function'?root[n]:null;
// [gruppo, [etichetta, funzione, argomenti, tono]]
const MENU=[
 ['Settimana',[['Nuova settimana','nuovaSett'],['Copia settimana…','apriCopiaSett'],['Archivio settimane…','apriMenuApri'],['Aggiorna calendari e riepiloghi','sincronizzaCompleta']]],
 ['Stampa ed esportazioni',[['Stampa / PDF…','apriMenuStampa'],['Esporta riepilogo settimanale','esportaRiepilogo'],['Report presenze e festività','apriReportPresenze'],['Esporta settimana (file JSON)…','apriMenuSalva'],['Esporta anagrafica e impostazioni','salvaMaster']]],
 ['Richieste rapide',[['Nuovo vincolo o indisponibilità…','apriNuovaRichiesta',[null,null,null,'vincolo_pianif',null,true]]]],
 ['Svuota (con conferma)',[['Svuota giorno corrente…','_menuSvuotaGiorno',[],'warn'],['Svuota settimana corrente…','_menuSvuotaSettimana',[],'warn'],['Reset completo dei dati…','resetDemoSafe',[],'bad']]],
 ['Aiuto',[['Guida al programma (F1)','v75Help'],['Informazioni','apriInfo'],['Disinstalla programma…','v77Uninstall']]]];

function weekInfo(){const S=state();const w=S?.week_start||'';let label='—';try{label=root.GOPVUI?.weekLabel?root.GOPVUI.weekLabel(S):w;}catch(_){label=w;}return {w,label};}
function shift(days){const w=state()?.week_start;if(!/^\d{4}-\d{2}-\d{2}$/.test(w||''))return;const d=new Date(w+'T00:00:00');d.setDate(d.getDate()+days);
 const v=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');setWeek(v);}
function setWeek(v){const inp=document.getElementById('wkstart');if(!inp||!v)return;inp.value=v;if(typeof root.onWkChange==='function')root.onWkChange();else inp.dispatchEvent(new Event('change',{bubbles:true}));sync();}

function build(){let bar=document.getElementById('gopv-top');if(bar)return bar;
 bar=document.createElement('div');bar.id='gopv-top';bar.setAttribute('role','banner');
 const items=MENU.map(([g,list])=>{const its=list.filter(([,f])=>f==='v77Uninstall'?!!root.GOPVDesktop:fn(f));if(!its.length)return '';
  return `<div class="grp"><div class="gl">${esc(g)}</div>${its.map(([l,f,args,tone])=>`<button type="button" role="menuitem" data-fn="${esc(f)}" data-args="${esc(JSON.stringify(args||[]))}" class="${tone||''}">${esc(l)}</button>`).join('')}</div>`;}).join('');
 bar.innerHTML=`<div class="brand"><b>Gestione Orari PV</b><small id="gopv-top-ver"></small></div>
 <div class="week" role="group" aria-label="Settimana"><button type="button" class="ic" data-t="prev" title="Settimana precedente" aria-label="Settimana precedente">‹</button>
  <label class="wk"><span id="gopv-top-wk"></span><input type="date" id="gopv-top-date" aria-label="Scegli la settimana (lunedì)"></label>
  <button type="button" class="ic" data-t="next" title="Settimana successiva" aria-label="Settimana successiva">›</button><button type="button" class="w95-open" data-t="weeks" title="Elenco delle settimane con il loro stato, settimana corrente, prossima e da pianificare">Settimane ▾</button></div>
 <button type="button" class="st" id="gopv-top-state" data-t="state" title="Stato della settimana: apri Verifica e pubblica"></button>
 <span class="sp"></span>
 <span class="sv" id="gopv-top-save" role="status"></span>
 <button type="button" class="pri" data-t="save" title="Salva ora (Ctrl+S)">Salva</button>
 <span class="ur"><button type="button" class="ic" data-t="undo" id="gopv-top-undo" title="Annulla (Ctrl+Z)" aria-label="Annulla">↶</button><button type="button" class="ic" data-t="redo" id="gopv-top-redo" title="Ripeti" aria-label="Ripeti">↷</button></span>
 <details class="more" id="gopv-top-more"><summary title="Altri comandi">Altro</summary><div class="menu" role="menu">
  <div class="grp"><div class="gl">Dimensione del testo</div><div class="zoom"><button type="button" data-z="-10" aria-label="Riduci">−</button><span id="gopv-top-zoom">100%</span><button type="button" data-z="10" aria-label="Ingrandisci">+</button><button type="button" data-z="0" class="link">Ripristina</button></div></div>
  ${items}<div class="grp"><button type="button" data-t="classic" class="link">Barra della versione precedente</button></div></div></details>`;
 bar.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.t,S=state();
  if(t==='weeks')return root.GOPVWeeks?.open?.();if(t==='prev')return shift(-7);if(t==='next')return shift(7);
  if(t==='state')return fn('v68ShowFinal')?.('controls');
  if(t==='save')return fn('v75Save')?.();
  if(t==='undo')return fn('undo')?.(),setTimeout(sync,0);if(t==='redo')return fn('redo')?.(),setTimeout(sync,0);
  if(t==='classic'){close();return apply(true);}
  if(b.dataset.z!==undefined){fn('setZoom')?.(Number(b.dataset.z));return sync();}
  if(b.dataset.fn){close();const f=fn(b.dataset.fn);if(f)f(...JSON.parse(b.dataset.args||'[]'));setTimeout(sync,0);}});
 bar.querySelector('#gopv-top-date').addEventListener('change',e=>{const v=e.target.value;if(!v)return;const d=new Date(v+'T00:00:00'),dow=d.getDay()||7;d.setDate(d.getDate()-(dow-1));
  setWeek(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));});
 document.addEventListener('click',e=>{const m=document.getElementById('gopv-top-more');if(m?.open&&!m.contains(e.target))m.open=false;});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 const back=document.createElement('button');back.type='button';back.id='gopv-top-back';back.className='ds-btn link';back.textContent='Barra nuova';back.title='Torna alla barra superiore della nuova interfaccia';back.onclick=()=>apply(false);
 // dentro un contenitore: ux76 sposta nel menu i pulsanti figli diretti della testata.
 const wrap=document.createElement('span');wrap.id='gopv-top-back-wrap';wrap.append(back);document.querySelector('header')?.append(wrap);
 document.body.prepend(bar);return bar;}
function close(){const m=document.getElementById('gopv-top-more');if(m)m.open=false;}
function text(el,v){if(el&&el.textContent!==v)el.textContent=v;}
function sync(){const bar=document.getElementById('gopv-top');if(!bar)return;const S=state();
 text(bar.querySelector('#gopv-top-ver'),root.GOPVVersion?.version?root.GOPVVersion.version:(root.__GESTIONE_ORARI_VERSION__||''));
 const {w,label}=weekInfo();text(bar.querySelector('#gopv-top-wk'),label);const di=bar.querySelector('#gopv-top-date');if(di&&document.activeElement!==di&&di.value!==w)di.value=w;
 const st=document.getElementById('v63-week-state'),cls=[...(st?.classList||[])].find(c=>c!=='v63-state')||'bozza',sb=bar.querySelector('#gopv-top-state');
 const lab=(st?.textContent||'Bozza').replace(/^●\s*/,'').toLowerCase();
 // Fase 12: la barra mostra la fase A–G (stessa fonte di Home e Verifica e pubblica); lo stato salvato resta nel titolo.
 let ph=null;try{ph=root.GOPVWeeks&&S?.week_start?root.GOPVWeeks.phase(S):null;}catch(_){ph=null;}
 text(sb,ph?ph.code+' · '+ph.short:lab.charAt(0).toUpperCase()+lab.slice(1));if(sb.dataset.s!==cls){sb.dataset.s=cls;}
 const ttl=ph?ph.label+' (stato salvato: '+lab+'). Apri Verifica e pubblica':'Stato della settimana: apri Verifica e pubblica';if(sb.title!==ttl)sb.title=ttl;if(ph&&sb.dataset.phase!==ph.code)sb.dataset.phase=ph.code;
 const sv=document.getElementById('v75-save-status');text(bar.querySelector('#gopv-top-save'),sv?.textContent||'');bar.querySelector('#gopv-top-save').classList.toggle('error',!!sv?.classList.contains('error'));
 for(const [id,src] of [['gopv-top-undo','btn-undo'],['gopv-top-redo','btn-redo']]){const s=document.getElementById(src),b=bar.querySelector('#'+id);const off=!s||Number(s.style.opacity||1)<.5;if(b.disabled!==off)b.disabled=off;}
 text(bar.querySelector('#gopv-top-zoom'),document.getElementById('zoomlbl')?.textContent||'100%');
 }
function apply(v){if(v!==undefined)classic(v);document.body.classList.toggle('gopv-top91',!classic());sync();root.dispatchEvent(new Event('resize'));}
function init(){build();apply();const obs=new MutationObserver(()=>{clearTimeout(init.t);init.t=setTimeout(sync,30);});
 for(const id of ['btn-undo','btn-redo','v63-week-state','v75-save-status','zoomlbl','wkstart','wklbl']){const el=document.getElementById(id);if(el)obs.observe(el,{attributes:true,childList:true,characterData:true,subtree:true});}
 window.addEventListener('gopv-ready',sync);window.addEventListener('gopv-save',()=>setTimeout(sync,0));setInterval(sync,1500);}
root.GOPVTop={sync,apply,classic};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,0));else init();
})(window);
