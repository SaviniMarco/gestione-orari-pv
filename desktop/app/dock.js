/* Dock notifiche (A2).
 * Unica area per avvisi e pannello Alert. Non è sovrapposta al contenuto:
 * quando contiene elementi, il layout riserva la sua larghezza (body.gopv-dock-open
 * + variabile --gopv-dock-w), quindi nessun avviso copre i comandi operativi.
 */
(function(root){
'use strict';
function host(){
 if(typeof document==='undefined'||!document.body)return null;
 let el=document.getElementById('gopv-dock');
 if(!el){
  el=document.createElement('aside');el.id='gopv-dock';el.setAttribute('aria-label','Avvisi');
  const toasts=document.createElement('div');toasts.id='gopv82-toasts';toasts.setAttribute('aria-live','polite');
  el.append(toasts);document.body.append(el);
  new MutationObserver(sync).observe(el,{childList:true,subtree:true});
 }
 return el;
}
function sync(){
 const el=document.getElementById('gopv-dock');if(!el)return;
 const open=[...el.querySelectorAll(':scope > #gopv82-toasts > *, :scope > :not(#gopv82-toasts)')].length>0;
 document.body.classList.toggle('gopv-dock-open',open);
}
/** Monta un pannello nel dock (sostituisce eventuale pannello con lo stesso id). */
function mount(panel){const el=host();if(!el)return null;const old=panel.id&&document.getElementById(panel.id);if(old&&old!==panel)old.remove();el.append(panel);sync();return panel;}
function toastHost(){host();return document.getElementById('gopv82-toasts');}
const api={host,mount,toastHost,sync};
root.GOPVDock=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
