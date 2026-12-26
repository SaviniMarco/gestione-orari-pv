/* D-430: risponde alle finestre di conferma del programma nelle prove con il browser, premendo il pulsante vero.
 * auto(page, risposta, visti): risposta 'si' | 'no' | funzione(testo)→bool|string; visti = array in cui annotare i testi.
 * Le finestre native restano gestite da page.on('dialog') (chiusura pagina, modifiche non salvate). */
function auto(page,risposta='si',visti){
 const fn=typeof risposta==='function';
 // Senza attese intermedie: vale anche se chi chiama non aspetta e apre subito la pagina.
 const a=page.exposeFunction('__dlgVisto',(msg,kind)=>{visti?.push(msg);return fn?risposta(msg,kind):null;});
 const b=page.addInitScript(({r,fn})=>{const go=async d=>{const m=d.__msg,k=d.__kind;let v=r;const p=window.__dlgVisto(m,k);if(fn){const x=await p;v=x===false?'no':'si';if(typeof x==='string'){const i=d.querySelector('input');if(i)i.value=x;}}
   (d.querySelector(`[data-dlg="${v}"]`)||d.querySelector('[data-dlg="si"]')).click();};
  const on=()=>new MutationObserver(L=>{for(const x of L)for(const n of x.addedNodes)if(n.classList?.contains('gopv-dlg'))queueMicrotask(()=>go(n));}).observe(document.body,{childList:true});
  document.body?on():document.addEventListener('DOMContentLoaded',on);},{r:fn?null:risposta,fn});
 return Promise.all([a,b]);
}
module.exports={auto};
