/* Revisione 22/12 (Marco: «deve capire subito cosa voglio scrivere e poter copiare e incollare… veloce e fluido»).
 * Vale per tutti i campi di numeri e orari del programma, senza toccare le singole pagine:
 *  1) controllo mentre scrivi: un valore che non è un numero (o un orario) viene segnalato subito, con un suggerimento
 *     sotto il campo; i dati si salvano come prima, solo all'uscita dal campo e solo se la pagina li accetta;
 *  2) incolla da Excel: un blocco di celle (righe e colonne) incollato in una tabella riempie le celle corrispondenti,
 *     ognuna con il suo controllo; le pagine che hanno già un proprio «incolla» (curva, presidio, matrice) restano loro;
 *  3) Invio: nelle tabelle passa alla cella sotto, negli altri campi di numeri e orari al campo successivo (come Tab);
 *  4) frecce nelle tabelle come in Excel (sinistra/destra cambiano cella solo con il cursore a inizio/fine del testo).
 */
(function(root){
'use strict';
const TXT=e=>e&&e.tagName==='INPUT'&&(e.type==='text'||e.type==='')&&!e.readOnly&&!e.disabled;
/** 'time' | 'int' | 'dec' | null: tipo del campo (orario, numero intero, numero con decimali). */
function kindOf(e){if(!TXT(e))return null;if(e.dataset.it24)return 'time';
 const im=(e.inputMode||e.getAttribute('inputmode')||'').toLowerCase();
 if(im==='numeric')return 'int';if(im==='decimal'||e.classList.contains('num'))return 'dec';return null;}
const money=e=>!!(e&&(e.dataset.pvMoney||/^ricavi|budget|euro/i.test(e.dataset.prodField||'')));
/** Messaggio se il testo non va bene per il campo, altrimenti null (vuoto = va bene: lo decide la pagina). */
function check(raw,kind,o={}){const s=String(raw??'').trim();if(!s||!kind)return null;
 if(kind==='time'){const N=root.GOPVItInputs?.norm;return N&&N(s)===null?'Scrivi un orario, ad esempio 9, 930, 9:30 o 19:00.':null;}
 const n=root.GOPV86?.numeric?root.GOPV86.numeric(s,o.money?'itMoney':'decimal'):Number(s.replace(',','.'));
 if(n===null||!Number.isFinite(n))return kind==='int'?'Scrivi un numero intero, ad esempio 3.':'Scrivi un numero, ad esempio 6,5 (virgola o punto).';
 if(kind==='int'&&!Number.isInteger(n))return 'Qui serve un numero intero, senza decimali.';
 const lo=o.min!=null&&o.min!==''?Number(o.min):null,hi=o.max!=null&&o.max!==''?Number(o.max):null;
 if(lo!=null&&Number.isFinite(lo)&&n<lo||hi!=null&&Number.isFinite(hi)&&n>hi)return `Valore ammesso: da ${String(lo??'').replace('.',',')} a ${String(hi??'').replace('.',',')}.`;
 return null;}
/** Testo copiato da Excel → righe di celle (null se è un valore solo). */
function grid(text){const t=String(text??'').replace(/\r/g,'').replace(/\n+$/,'');if(!/[\t\n]/.test(t))return null;return t.split('\n').map(r=>r.split('\t').map(x=>x.trim()));}
const optsOf=e=>({min:e.dataset.min??e.getAttribute('min'),max:e.dataset.max??e.getAttribute('max'),money:money(e)});
root.GOPVInputFlow={kindOf,check,grid};if(typeof module==='object'&&module.exports)module.exports=root.GOPVInputFlow;
if(typeof document==='undefined')return;

// ---------- 1) suggerimento sotto il campo ----------
let tip=null;
function showTip(e,msg){if(!tip){tip=document.createElement('div');tip.id='gopv-tip';tip.setAttribute('role','status');
  tip.style.cssText='position:fixed;z-index:99999;max-width:320px;padding:5px 9px;border-radius:6px;background:#7f1d1d;color:#fff;font:12.5px/1.35 system-ui,Segoe UI,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none';
  document.body.appendChild(tip);}
 const r=e.getBoundingClientRect();tip.textContent=msg;tip.style.left=Math.max(4,Math.min(r.left,innerWidth-330))+'px';
 tip.style.top=(r.bottom+4+28>innerHeight?r.top-30:r.bottom+4)+'px';tip.hidden=false;}
const hideTip=()=>{if(tip)tip.hidden=true;};
function live(e){const k=kindOf(e);if(!k)return;const m=check(e.value,k,optsOf(e));
 if(m){e.setAttribute('aria-invalid','true');e.dataset.flowBad='1';if(document.activeElement===e)showTip(e,m);}
 else{if(e.dataset.flowBad){e.removeAttribute('aria-invalid');delete e.dataset.flowBad;}hideTip();}}
document.addEventListener('input',e=>live(e.target),true);
document.addEventListener('focusin',e=>{const t=e.target;if(kindOf(t)&&t.getAttribute('aria-invalid')==='true'){const m=check(t.value,kindOf(t),optsOf(t));if(m)showTip(t,m);}},true);
document.addEventListener('focusout',()=>hideTip(),true);
root.addEventListener?.('scroll',hideTip,true);

// ---------- 2) incolla un blocco di celle in una tabella ----------
function cellInput(td){if(!td)return null;return [...td.querySelectorAll('input,select')].find(x=>(x.tagName==='SELECT'||TXT(x))&&x.offsetParent!==null)||null;}
function setVal(x,v){if(x.tagName==='SELECT'){const o=[...x.options].find(o=>o.value===v||o.text.trim().toLowerCase()===v.toLowerCase());if(!o)return false;x.value=o.value;}
 else{if(x.dataset.it24&&root.GOPVItInputs){const n=root.GOPVItInputs.norm(v);if(n)v=n;}x.value=v;live(x);}
 x.dispatchEvent(new Event('input',{bubbles:true}));x.dispatchEvent(new Event('change',{bubbles:true}));return true;}
root.addEventListener?.('paste',e=>{if(e.defaultPrevented)return;const t=e.target;if(!TXT(t))return;const td=t.closest('td,th'),tr=td?.parentElement,tb=tr?.closest('table');if(!tb)return;
 const g=grid(e.clipboardData?.getData('text/plain'));if(!g)return;e.preventDefault();
 const rows=[...tb.rows],r0=rows.indexOf(tr),c0=[...tr.cells].indexOf(td);let n=0,skip=0;
 // un valore alla volta: ogni campo ha il suo controllo e il suo salvataggio (la pagina può ridisegnarsi tra uno e l'altro)
 const todo=[];g.forEach((row,ri)=>row.forEach((v,ci)=>todo.push([ri,ci,v])));
 const step=()=>{const it=todo.shift();if(!it){if(n||skip)showTip(t,`Incollati ${n} valori${skip?`, ${skip} saltati (cella senza campo o valore non ammesso)`:''}.`);setTimeout(hideTip,2500);return;}
  const [ri,ci,v]=it;const R=[...tb.rows][r0+ri],x=cellInput(R?.cells[c0+ci]);if(x&&setVal(x,v))n++;else if(v!=='')skip++;step();};
 step();});

// ---------- 3) Invio = cella sotto (tabelle) o campo successivo ----------
function nextField(e){const all=[...document.querySelectorAll('input,select,textarea,button')].filter(x=>x.offsetParent!==null&&!x.disabled&&x.tabIndex>=0);const i=all.indexOf(e);return all.slice(i+1).find(x=>x.tagName!=='BUTTON')||null;}
root.addEventListener?.('keydown',e=>{if(e.defaultPrevented||e.key!=='Enter'||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;const t=e.target;if(!TXT(t))return;
 const td=t.closest('td'),tr=td?.parentElement,tb=tr?.closest('table');if(!kindOf(t)&&!tb)return;
 if(t.closest('[role="dialog"],#gopv-pal,.ux-palette'))return;
 e.preventDefault();let to=null;
 if(tb){const rows=[...tb.rows],c=[...tr.cells].indexOf(td);for(let i=rows.indexOf(tr)+1;i<rows.length&&!to;i++)to=cellInput(rows[i].cells[c]);}
 if(!to)to=nextField(t);
 if(to&&to.isConnected){to.focus();to.select?.();}else t.blur();});// l'uscita dal campo salva, come con Tab
// ---------- 5) Esc chiude la finestra in primo piano (finestre «Chiudi» che si toglievano solo con il pulsante) ----------
root.addEventListener?.('keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented)return;const m=[...document.querySelectorAll('.v60-modal-bg')].pop();if(!m)return;
 // solo finestre informative: hanno un pulsante «Chiudi» che le toglie; chi chiede una scelta resta aperta
 const close=[...m.querySelectorAll('button')].find(x=>/^\s*(Chiudi|Annulla|×|✕)\s*$/i.test(x.textContent));if(!close)return;e.preventDefault();close.click();});
// ---------- 4) frecce nelle tabelle: su/giù = riga sopra/sotto; sinistra/destra = cella vicina solo a inizio/fine testo ----------
function cellAt(tb,ri,ci){const R=tb.rows[ri];return R?cellInput(R.cells[ci]):null;}
root.addEventListener?.('keydown',e=>{if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||!/^Arrow(Up|Down|Left|Right)$/.test(e.key))return;
 const t=e.target;if(!TXT(t))return;const td=t.closest('td'),tr=td?.parentElement,tb=tr?.closest('table');if(!tb)return;
 const rows=[...tb.rows],r=rows.indexOf(tr),c=[...tr.cells].indexOf(td);let to=null;
 if(e.key==='ArrowUp')for(let i=r-1;i>=0&&!to;i--)to=cellAt(tb,i,c);
 else if(e.key==='ArrowDown')for(let i=r+1;i<rows.length&&!to;i++)to=cellAt(tb,i,c);
 else{let pos;try{pos=[t.selectionStart,t.selectionEnd];}catch(_){pos=[0,0];}const len=t.value.length;
  if(e.key==='ArrowLeft'&&!(pos[0]===0&&pos[1]===0))return;if(e.key==='ArrowRight'&&!(pos[0]===len&&pos[1]===len))return;
  const d=e.key==='ArrowLeft'?-1:1;for(let j=c+d;j>=0&&j<tr.cells.length&&!to;j+=d)to=cellInput(tr.cells[j]);}
 if(!to)return;e.preventDefault();to.focus();to.select?.();});
})(typeof window!=='undefined'?window:globalThis);
