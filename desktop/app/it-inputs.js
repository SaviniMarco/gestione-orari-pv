/* UX-06 — orari sempre a 24 ore, indipendenti dalle impostazioni di Windows e del browser.
 * I campi <input type="time"> mostravano 07:00 PM sui PC con il browser in inglese: diventano campi di testo «hh:mm»
 * con lo stesso .value (HH:MM), quindi il codice che li legge non cambia. All'uscita dal campo il testo si normalizza:
 * 9 → 09:00 · 930 → 09:30 · 9.30 / 9,30 / 9:3 → 09:30. Un valore non valido resta com'è e il campo viene segnalato.
 * Le date restano campi data del browser: la finestra del programma si apre in italiano (server.js, --lang=it-IT).
 */
(function(root){
'use strict';
function norm(raw){const s=String(raw||'').trim();if(!s)return '';
 let h,m;const a=s.match(/^(\d{1,2})[:.,h ]?(\d{0,2})$/i);
 if(a&&!/[:.,h ]/i.test(s)&&s.length>=3){h=+s.slice(0,s.length-2);m=+s.slice(-2);}
 else if(a){h=+a[1];m=a[2]===''?0:+(a[2].length===1?a[2]+'0':a[2]);}
 else return null;
 if(!(h>=0&&h<=24&&m>=0&&m<60)||(h===24&&m))return null;
 return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
function fix(el){if(el.type!=='time'&&el.dataset.it24)return;el.dataset.it24='1';const v=el.value;
 try{el.type='text';}catch(_){return;}
 el.setAttribute('inputmode','numeric');el.setAttribute('maxlength','5');el.setAttribute('autocomplete','off');
 if(!el.placeholder)el.placeholder='hh:mm';if(!el.title)el.title='Ora a 24 ore (es. 09:30 o 19:00)';
 el.value=v;if(el.__it24)return;el.__it24=true;
 el.addEventListener('blur',()=>{const n=norm(el.value);if(n===null){el.setAttribute('aria-invalid','true');return;}
  el.removeAttribute('aria-invalid');if(n!==el.value){el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}});}
function scan(node){(node||document).querySelectorAll?.('input[type="time"]').forEach(fix);}
root.GOPVItInputs={norm,scan};
if(typeof document==='undefined')return;
// Anche quando un ridisegno riporta type="time" su un campo esistente (morph degli attributi): lo si riconverte.
const start=()=>{scan(document);new MutationObserver(ms=>{for(const m of ms){if(m.type==='attributes'){if(m.target.matches?.('input[type="time"]'))fix(m.target);continue;}
  for(const n of m.addedNodes)if(n.nodeType===1){if(n.matches?.('input[type="time"]'))fix(n);else scan(n);}}})
 .observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['type']});};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})(typeof window!=='undefined'?window:globalThis);
