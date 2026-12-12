/* EV-28 — Flusso unico della settimana: CONFIGURA → PREPARA → GENERA → CORREGGI → VERIFICA → PUBBLICA → CONSUNTIVA.
 * Una sola barra, uguale in Pianificazione, Genera con Colab e Verifica e pubblica: mostra dove si è (dalla fase A–G di
 * weeks95, nessuna nuova logica di stato) e porta alla schermata giusta con un clic. «Genera» resta un solo punto
 * (Genera con Colab: prepara, file, importazione). Nessuno stato nuovo salvato.
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STEPS=[
 ['configura','Configura','Persone, regole, calendario e attività',['gopvNav','db']],
 ['prepara','Prepara','Prepara la settimana: decisioni e mancanze prima del calcolo',['gopvFlussoGo','prepara']],
 ['genera','Genera','Genera l’orario con Colab (file, calcolo, importazione)',['v68ShowFinal','colab']],
 ['correggi','Correggi','Pianificazione: correggi i turni, sostituzioni, migliora la copertura',['v68ShowPlanning','LUN']],
 ['verifica','Verifica','Controllo finale: criticità bloccanti e prese d’atto',['v68ShowFinal','controls']],
 ['pubblica','Pubblica','Valida e pubblica la settimana',['v68ShowFinal','controls']],
 ['consuntiva','Consuntiva','Resoconto settimane: preventivo e consuntivo',['gopvShowResoconto']]];
/** Passo corrente dalla fase della settimana (weeks95): C → configura, A/B → prepara o genera, E → correggi,
 * D → verifica, F → pubblica, G → consuntiva (dal lunedì successivo) o pubblica. */
function current(D,ph){const code=ph?.code||ph||'A';
 if(code==='C')return 'configura';if(code==='A')return 'prepara';
 if(code==='B'){const hasRows=Object.values(D?.entries||{}).some(L=>(L||[]).some(r=>r?.dipendente&&(r.e1||r.e2)));return hasRows?'correggi':'genera';}
 if(code==='E')return 'correggi';if(code==='D')return 'verifica';if(code==='F')return 'pubblica';
 if(code==='G'){const w=D?.week_start;const today=root.GOPVWeeks?.today?.()||new Date().toISOString().slice(0,10);
  if(w){const d=new Date(w+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7);if(today>=d.toISOString().slice(0,10))return 'consuntiva';}return 'pubblica';}
 return 'prepara';}
function bar(D,here){let ph=null;try{ph=root.GOPVWeeks?.phase?.(D);}catch(_){}const cur=current(D,ph),ci=STEPS.findIndex(s=>s[0]===cur);
 return `<nav class="f100" aria-label="Flusso della settimana" data-f100="${cur}"><ol>${STEPS.map(([k,l,t,go],i)=>`<li class="${i<ci?'done':i===ci?'cur':''}${k===here?' here':''}"><button type="button" data-f100go="${esc(JSON.stringify(go))}" title="${esc(t)}" ${i===ci?'aria-current="step"':''}><b>${i+1}</b> ${esc(l)}</button></li>`).join('')}</ol></nav>`;}
function go(btn){try{const [fn,...args]=JSON.parse(btn.dataset.f100go);if(fn==='gopvFlussoGo'){root.GOPV94Prepare?.show?.();return;}
 if(fn==='gopvNav'){const b=document.querySelector(`#gopv-nav [data-nav="${args[0]}"]`);if(b){b.click();return;}}
 const f=root[fn];if(typeof f==='function')f(...args);}catch(e){console.error('flusso',e);}}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target.closest?.('[data-f100go]');if(b){e.preventDefault();go(b);}},true);
const api={STEPS,current,bar};
root.GOPVFlusso=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
