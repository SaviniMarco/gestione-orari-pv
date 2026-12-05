/* Report e storico (UI 90): intestazione e schede comuni sopra i report esistenti (storico turni per persona,
 * note della settimana, riepilogo stampabile), restilizzati con il design system. Il riepilogo settimanale non è più
 * una voce di menu: gli stessi dati (turni, ore, contratto, Δ) sono nella griglia della pianificazione (D-15).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const TABS=[['report','Storico turni per persona'],['note','Note della settimana'],['riep','Riepilogo stampabile']];
function render(c,D){const cur=c.panel==='pda'?'report':c.panel;
 return `<div class="u-page">${U.head({title:'Report e storico',sub:`${U.esc(D.nome_pv||'Negozio')} · ${U.esc(U.weekLabel(D))}`,actions:`${U.moreActions('Opzioni report',`<button class="ds-btn sec" ${U.go('apriMenuStampa')}>Stampa / PDF</button>${U.classicLink()}`)}`})}
 <div class="u-tabs" role="tablist" style="margin-bottom:0">${TABS.map(([k,l])=>`<button role="tab" aria-selected="${k===cur}" class="${k===cur?'on':''}" ${U.go('v68ShowFinal',[k])}>${l}</button>`).join('')}</div></div>`;}
U.screen({id:'report',title:'Report e storico',panels:['report','note','riep','pda'],wrap:true,render,sig:(D,c)=>JSON.stringify([D.week_start,D.nome_pv,c.panel])});
})(typeof window!=='undefined'?window:globalThis);
