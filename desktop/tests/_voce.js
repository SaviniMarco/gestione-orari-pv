'use strict';
// D-449: apre una pagina come l'utente: clic sulla voce di menu; le pagine che ora sono schede di un passo
// (Calcolo e risultato, Verifica e pubblica, Ferie e assenze) non hanno più una voce propria e si aprono con la loro funzione.
module.exports=async(p,id)=>{const b=p.locator(`#gopv-nav [data-nav="${id}"]`);if(await b.count())return b.click();
 const ok=await p.evaluate(id=>{const it=GOPVShell.ITEMS.find(x=>x.id===id);if(!it)return false;window[it.fn](...(it.args||[]));GOPVShell.sync();return true;},id);if(!ok)throw new Error('pagina sconosciuta: '+id);};
