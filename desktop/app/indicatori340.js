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
  // EV-25: mai «100%» se manca qualcosa (99,96 si mostra 99,9).
  const shown=v=>{const r=Math.round(v*10)/10;return v<100&&r>=100?99.9:r;};
  function cell(x){return x&&x.valore!=null?`<b style="color:${col(x.valore)}">${shown(x.valore).toLocaleString('it-IT')}%</b>`:'<span style="color:#757575">Non disponibile</span>';}
  function panel(solA,solB){
    const A=list(solA),B=solB?list(solB):[];const keys=[...new Set([...A,...B].map(x=>x.k))];
    const g=(L,k)=>L.find(x=>x.k===k);
    const rows=keys.map(k=>{const a=g(A,k),b=g(B,k),x=a||b;const nota=[a&&a.nota,b&&b.nota&&b.nota!==(a&&a.nota)?'B: '+b.nota:''].filter(Boolean).join(' ');
      let diff='';if(solB&&a&&b&&a.valore!=null&&b.valore!=null){const d=b.valore-a.valore;diff=d>0.05?`<span style="color:#2E7D32">B +${d.toFixed(1)}</span>`:d<-0.05?`<span style="color:#C62828">B ${d.toFixed(1)}</span>`:'uguale';}
      return `<tr data-ind="${esc(k)}"><td style="padding:4px 8px;white-space:normal;text-align:left">${esc(x.etichetta)}${nota?`<div style="font-size:10px;color:#757575">${esc(nota)}</div>`:''}</td><td style="text-align:center">${cell(a)}</td>${solB?`<td style="text-align:center">${cell(b)}</td><td style="text-align:center;font-size:11px">${diff}</td>`:''}</tr>`;}).join('');
    return `<div class="ind340">${verdictHtml(solA,solB?'Soluzione A':'')}${solB?verdictHtml(solB,'Soluzione B'):''}<div style="font-size:11px;color:#555;margin-bottom:6px">Ogni indicatore è misurato a parte: non esiste un voto unico. «Non disponibile» significa che il dato non si può calcolare, non che vale 100%. L’obiettivo commerciale è misurato dal motore di calcolo: può differire di qualche punto da quello delle altre pagine.</div><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="background:#37474F;color:#fff"><th style="padding:5px 8px;text-align:left">Indicatore</th><th>Sol. A</th>${solB?'<th>Sol. B</th><th>Differenza</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  /* EV-25 — Esito di qualità trasparente (nessun voto unico, D-340 invariata). Regola documentata in docs/MATRICE_REGOLE.md:
   *  NON APPROVABILE se: regole obbligatorie < 100% nei turni generati, presidio minimo < 100%, minimi di reparto < 100%,
   *    attività obbligatorie scoperte, oppure esito del calcolo non approvabile;
   *  DA MIGLIORARE se approvabile ma un indicatore misurato è sotto il 95% (commerciale, Money Time, ore, equità, preferenze,
   *    continuità);
   *  BUONO altrimenti. Gli indicatori «non disponibili» non contano né a favore né contro.
   *  Ogni motivo porta un suggerimento concreto (dove intervenire). */
  // EV-21: livello 1 dalla gerarchia comune (gerarchia100.js); elenco di riserva identico se il modulo non è caricato.
  const GER=()=>root.GOPVGerarchia||(typeof require==='function'?(()=>{try{return require('./gerarchia100.js');}catch(_){return null;}})():null);
  const blockKeys=()=>GER()?['vincoli','presidio','reparti','commerciale','money_time','ore','equita_settimana','equita_anno','preferenze','continuita'].filter(k=>GER().ofIndicator(k)===1):['vincoli','presidio','reparti'];
  const TIP={vincoli:'Apri «Verifica e pubblica»: l\'elenco mostra persona e giorno di ogni regola non rispettata.',
   presidio:'In «Pianificazione › Giorno» usa «Migliora la copertura» sulle fasce rosse, oppure riduci il minimo solo per questa settimana in «Prepara la settimana».',
   reparti:'In «Presidio per reparto» sposta una persona abilitata sulla fascia scoperta.',
   commerciale:'Aumenta il tempo di calcolo o sposta ore dalle fasce oltre l\'obiettivo a quelle sotto (vista Copertura).',
   money_time:'Controlla le fasce Money Time nel Calendario annuale e ripeti il calcolo con più tempo.',
   ore:'In griglia la colonna Δ indica chi ha ore in più o in meno rispetto al contratto.',
   equita_settimana:'Nel report «Equità e rotazioni» guarda chi ha più chiusure/spezzati e scambia un turno.',
   equita_anno:'Nel report «Equità e rotazioni» filtra «da riequilibrare».',
   preferenze:'Le preferenze non rispettate sono elencate nella nota: valuta «R» se il riposo è necessario.',
   continuita:'In «Presidio per reparto» riduci i cambi di reparto nello stesso turno.'};
  function verdict(sol){
    if(!sol)return null;const L=list(sol),why=[],BLOCK=blockKeys();let level=2;
    const es=sol.esito_v93||{},att=(es.attivita_mancanti||[]).filter(z=>z&&z.obbligatoria);
    for(const x of L){if(x.valore==null)continue;
      if(BLOCK.includes(x.k)&&x.valore<100){level=0;why.push({k:x.k,grave:true,testo:`${x.etichetta}: ${shown(x.valore).toLocaleString('it-IT')}%`,consiglio:TIP[x.k]});}
      else if(!BLOCK.includes(x.k)&&x.valore<95){level=Math.min(level,1);why.push({k:x.k,grave:false,testo:`${x.etichetta}: ${shown(x.valore).toLocaleString('it-IT')}%`,consiglio:TIP[x.k]||''});}}
    if(att.length){level=0;why.unshift({k:'attivita',grave:true,testo:`Attività obbligatorie scoperte: ${att.slice(0,3).map(z=>`${z.nome} ${z.giorno} ${z.fascia}`).join('; ')}${att.length>3?` e altre ${att.length-3}`:''}`,consiglio:'In «Attività operative» controlla le persone abilitate, oppure sposta o annulla l\'attività solo per questa settimana.'});}
    if(es.approvabile===false&&level>0){level=0;why.unshift({k:'esito',grave:true,testo:es.messaggio||'Il calcolo non è approvabile.',consiglio:'Leggi il messaggio del calcolo e ripeti con più tempo o correggi i dati indicati.'});}
    return {livello:level,stato:['NON APPROVABILE','DA MIGLIORARE','BUONO'][level],motivi:why};}
  function verdictHtml(sol,label){const v=verdict(sol);if(!v)return '';const c=['#C62828','#E65100','#2E7D32'][v.livello];
    return `<div class="ind340-v" data-verdict="${esc(v.stato)}" style="border-left:4px solid ${c};padding:6px 10px;margin:6px 0;background:#FAFAFA;font-size:12px"><b style="color:${c}">${label?esc(label)+': ':''}${v.stato}</b>${v.motivi.length?`<ul style="margin:4px 0 0 16px;padding:0">${v.motivi.map(m=>`<li>${esc(m.testo)}${m.consiglio?`<div style="color:#546E7A">→ ${esc(m.consiglio)}</div>`:''}</li>`).join('')}</ul>`:'<div style="color:#546E7A">Tutti gli indicatori misurati sono almeno al 95% e non ci sono regole obbligatorie violate.</div>'}</div>`;}
  const api={list,panel,verdict,verdictHtml};
  root.GOPV340Ind=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
