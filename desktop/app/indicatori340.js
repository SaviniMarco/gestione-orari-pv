/* P2-6 (D-340): indicatori distinti al posto del punteggio unico.
   Legge sol.indicatori_v100.indicatori (motore v97); per risultati vecchi ricostruisce
   gli indicatori disponibili da metriche/v79SolutionMetrics. Nessun voto complessivo. */
(function(root){
  'use strict';
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const OLD=[['vincoli','Regole obbligatorie rispettate (persone)','pct_ccnl'],['presidio','Presidio minimo coperto (fasce)','pct_min_reale'],['commerciale','Obiettivo commerciale coperto','pct_curva'],['money_time','Money Time coperto','pct_mt'],['reparti','Minimi di reparto coperti','pct_reparti'],['ore','Ore di contratto esatte (persone)','pct_ore_esatte']];
  function list(sol){
    if(!sol)return[];
    const L=sol.indicatori_v100&&Array.isArray(sol.indicatori_v100.indicatori)?sol.indicatori_v100.indicatori:null;
    if(L)return L.map(x=>({k:x.k,etichetta:x.etichetta,valore:Number.isFinite(Number(x.valore))&&x.valore!==null?Number(x.valore):null,nota:x.nota||''}));
    const m=(root.v79SolutionMetrics?root.v79SolutionMetrics(sol):sol.metriche)||{};
    return OLD.map(([k,l,f])=>({k,etichetta:l,valore:Number.isFinite(Number(m[f]))&&m[f]!==null?Number(m[f]):null,nota:m[f]==null?'Non calcolato da questa versione del calcolo.':''}));
  }
  const col=v=>v==null?'#9E9E9E':v>=95?'#2E7D32':v>=80?'#E65100':'#C62828';
  function cell(x){return x&&x.valore!=null?`<b style="color:${col(x.valore)}">${(Math.round(x.valore*10)/10).toLocaleString('it-IT')}%</b>`:'<span style="color:#757575">Non disponibile</span>';}
  function panel(solA,solB){
    const A=list(solA),B=solB?list(solB):[];const keys=[...new Set([...A,...B].map(x=>x.k))];
    const g=(L,k)=>L.find(x=>x.k===k);
    const rows=keys.map(k=>{const a=g(A,k),b=g(B,k),x=a||b;const nota=[a&&a.nota,b&&b.nota&&b.nota!==(a&&a.nota)?'B: '+b.nota:''].filter(Boolean).join(' ');
      let diff='';if(solB&&a&&b&&a.valore!=null&&b.valore!=null){const d=b.valore-a.valore;diff=d>0.05?`<span style="color:#2E7D32">B +${d.toFixed(1)}</span>`:d<-0.05?`<span style="color:#C62828">B ${d.toFixed(1)}</span>`:'uguale';}
      return `<tr data-ind="${esc(k)}"><td style="padding:4px 8px">${esc(x.etichetta)}${nota?`<div style="font-size:10px;color:#757575">${esc(nota)}</div>`:''}</td><td style="text-align:center">${cell(a)}</td>${solB?`<td style="text-align:center">${cell(b)}</td><td style="text-align:center;font-size:11px">${diff}</td>`:''}</tr>`;}).join('');
    return `<div class="ind340"><div style="font-size:11px;color:#555;margin-bottom:6px">Ogni indicatore è misurato a parte: non esiste un voto unico. «Non disponibile» significa che il dato non si può calcolare, non che vale 100%.</div><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="background:#37474F;color:#fff"><th style="padding:5px 8px;text-align:left">Indicatore</th><th>Sol. A</th>${solB?'<th>Sol. B</th><th>Differenza</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const api={list,panel};
  root.GOPV340Ind=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
