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
 ['genera','Genera','Genera l’orario: file, calcolo su Google Colab, importazione',['v68ShowFinal','colab']],
 ['correggi','Correggi','Pianificazione: correggi i turni, sostituzioni, migliora la copertura',['v68ShowPlanning','LUN']],
 ['verifica','Verifica','Controllo finale: criticità bloccanti e prese d’atto',['v68ShowFinal','controls']],
 ['pubblica','Pubblica','Valida e pubblica la settimana',['v68ShowFinal','controls']],
 ['consuntiva','Consuntiva','Resoconto settimane: preventivo e consuntivo',['gopvShowResoconto']]];
/** Passo corrente dalla fase della settimana (weeks95): C → configura, A/B → prepara o genera, E → correggi,
 * D → verifica, F → pubblica, G → consuntiva (dal lunedì successivo) o pubblica. */
function current(D,ph,gate){const code=ph?.code||ph||'A';
 if(code==='C')return 'configura';if(code==='A')return 'prepara';
 // D-401: finché il file per Colab non si può creare (mancanze o turni a mano da decidere) la settimana è ancora in «Prepara»
 if(code==='B'&&gate&&!gate.go)return 'prepara';
 if(code==='B'){const hasRows=Object.values(D?.entries||{}).some(L=>(L||[]).some(r=>r?.dipendente&&(r.e1||r.e2)));return hasRows?'correggi':'genera';}
 if(code==='E')return 'correggi';if(code==='D')return 'verifica';if(code==='F')return 'pubblica';
 if(code==='G'){const w=D?.week_start;const today=root.GOPVWeeks?.today?.()||new Date().toISOString().slice(0,10);
  if(w){const d=new Date(w+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7);if(today>=d.toISOString().slice(0,10))return 'consuntiva';}return 'pubblica';}
 return 'prepara';}
/* Revisione UX/UI 15/12 (D-361): il direttore vede 4 FASI (Prepara, Pianifica, Controlla, Pubblica) invece di 7 passi.
 * I 7 passi interni restano (current() e i test li usano) e si raggruppano così:
 * Prepara = configura+prepara · Pianifica = genera+correggi · Controlla = verifica · Pubblica = pubblica+consuntiva. */
const PHASES=[
 ['prepara','Prepara',['configura','prepara'],'Persone, ferie, budget e decisioni della settimana',['gopvFlussoGo','prepara']],
 ['pianifica','Pianifica',['genera','correggi'],'Genera l’orario (calcolo su Google Colab) e correggi i turni',['v68ShowPlanning','LUN']],
 ['controlla','Controlla',['verifica'],'Criticità bloccanti e prese d’atto',['v68ShowFinal','controls']],
 ['pubblica','Pubblica',['pubblica','consuntiva'],'Valida, pubblica ed esporta; poi il consuntivo',['v68ShowFinal','controls']]];
const phaseOf=step=>PHASES.find(p=>p[2].includes(step))?.[0]||'prepara';
/** Testo breve sotto la fase corrente: lo stato della settimana, senza lettere. */
function note(D,ph,k,cur){if(k!==cur)return '';const W=root.GOPVWeeks;if(!ph||!W)return '';
 const t=W.stateText?W.stateText(D,D?.week_start,ph.code):'';const nb=ph.early?ph.blockingShown:ph.blocking??ph.blockingShown;
 return t+(nb&&!ph.early?` · ${nb} ${nb===1?'bloccante':'bloccanti'}`:'');}
/* V18-07 (verifica 18/12): la fase evidenziata è quella della SETTIMANA; la pagina aperta, se diversa, è segnata «sei qui». */
function bar(D,here){let ph=null;try{ph=root.GOPVWeeks?.phase?.(D);}catch(_){}let gate=null;try{gate=ph?.code==='B'?root.GOPV94Prepare?.gate?.({peek:true}):null;}catch(_){}const step=current(D,ph,gate),cur=phaseOf(step),ci=PHASES.findIndex(p=>p[0]===cur),hp=here?phaseOf(here):'';
 // Pianifica porta a Colab finché la settimana non ha turni
 const go=(k,g)=>k==='pianifica'&&step==='genera'?['v68ShowFinal','colab']:g;
 return `<nav class="f100" aria-label="Fasi della settimana" data-f100="${step}" data-f100-fase="${cur}"><ol>${PHASES.map(([k,l,,t,g],i)=>`<li class="${i<ci?'done':i===ci?'cur':''}${k===hp?' here':''}" data-fase="${k}"><button type="button" data-f100go="${esc(JSON.stringify(go(k,g)))}" title="${esc(t)}" aria-label="Fase ${i+1}: ${esc(l)}${i<ci?' (fatta)':i===ci?' (fase della settimana)':''}${k===hp?' (pagina aperta)':''}" ${i===ci?'aria-current="step"':''}><b aria-hidden="true">${i<ci?'✓':i+1}</b><span class="t">${esc(l)}</span>${i===ci?`<small>${esc(note(D,ph,k,cur))}</small>`:k===hp?'<small class="f100-here">sei qui</small>':''}</button></li>`).join('')}</ol></nav>`;}
function go(btn){try{const [fn,...args]=JSON.parse(btn.dataset.f100go);if(fn==='gopvFlussoGo'){root.GOPV94Prepare?.show?.();return;}
 if(fn==='gopvNav'){const b=document.querySelector(`#gopv-nav [data-nav="${args[0]}"]`);if(b){b.click();return;}}
 const f=root[fn];if(typeof f==='function')f(...args);}catch(e){console.error('flusso',e);}}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target.closest?.('[data-f100go]');if(b){e.preventDefault();go(b);}},true);
const api={STEPS,PHASES,phaseOf,current,bar};
root.GOPVFlusso=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
