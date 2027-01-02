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
  const it1=v=>v.toLocaleString('it-IT',{maximumFractionDigits:1});
  const col=v=>v>=95?'ok':v>=80?'warn':'bad';
  // EV-25: mai «100%» se manca qualcosa (99,96 si mostra 99,9).
  const shown=v=>{const r=Math.round(v*10)/10;return v<100&&r>=100?99.9:r;};
  function cell(x){return x&&x.valore!=null?`<b class="${col(x.valore)}">${shown(x.valore).toLocaleString('it-IT')}%</b>`:'<span class="u-muted">Non disponibile</span>';}
  function panel(solA,solB){
    const A=list(solA),B=solB?list(solB):[];const keys=[...new Set([...A,...B].map(x=>x.k))];
    const g=(L,k)=>L.find(x=>x.k===k);
    const rows=keys.map(k=>{const a=g(A,k),b=g(B,k),x=a||b;const nota=[a&&a.nota,b&&b.nota&&b.nota!==(a&&a.nota)?'B: '+b.nota:''].filter(Boolean).join(' ');
      let diff='';if(solB&&a&&b&&a.valore!=null&&b.valore!=null){const d=b.valore-a.valore;diff=d>0.05?`<span class="ok">B +${it1(d)}</span>`:d<-0.05?`<span class="bad">B −${it1(-d)}</span>`:'uguale';}
      return `<tr data-ind="${esc(k)}"><td>${esc(x.etichetta)}${nota?`<small>${esc(nota)}</small>`:''}</td><td class="n">${cell(a)}</td>${solB?`<td class="n">${cell(b)}</td><td class="n">${diff}</td>`:''}</tr>`;}).join('');
    return `<div class="ind340">${verdictHtml(solA,solB?'Soluzione A':'')}${solB?verdictHtml(solB,'Soluzione B'):''}<table><thead><tr><th>Indicatore</th><th class="n">${solB?'Soluzione A':'Valore'}</th>${solB?'<th class="n">Soluzione B</th><th class="n">Differenza</th>':''}</tr></thead><tbody>${rows}</tbody></table><p class="u-note">Ogni indicatore è misurato a parte: non esiste un voto unico. «Non disponibile» vuol dire che il dato non si può calcolare, non che vale 100%. L’obiettivo commerciale può differire di qualche punto da quello delle altre pagine.</p></div>`;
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
   presidio:'In «Pianificazione › Giorno» usa «Migliora la copertura» sulle fasce rosse, oppure riduci il minimo solo per questa settimana in «Ore e copertura».',
   reparti:'In «Presidio per reparto» sposta una persona abilitata sulla fascia scoperta.',
   commerciale:'Aumenta il tempo di calcolo o sposta ore dalle fasce oltre l\'obiettivo a quelle sotto (vista Copertura).',
   money_time:'Controlla le fasce Money Time nel Calendario annuale e ripeti il calcolo con più tempo.',
   ore:'In griglia la colonna Δ indica chi ha ore in più o in meno rispetto al contratto.',
   equita_settimana:'Nel report «Equità e rotazioni» guarda chi ha più chiusure/spezzati e scambia un turno.',
   equita_anno:'Nel report «Equità e rotazioni» filtra «da riequilibrare».',
   preferenze:'Le preferenze non rispettate sono elencate nella nota: valuta «R» se il riposo è necessario.',
   continuita:'In «Presidio per reparto» riduci i cambi di reparto nello stesso turno.'};
  /** D-451: minimi fissi che il calcolo non ha potuto coprire, per reparto e poi fascia per fascia (le più pesanti prima). */
  function minimiFissi(es){const m=es?.minimi_fissi_mancati;if(!m||!(m.ore_persona>0))return '';
    const n=x=>Number(x).toLocaleString('it-IT'),min=t=>{const [h,k]=String(t).split(':').map(Number);return h*60+k;},GG={LUN:'lun',MAR:'mar',MER:'mer',GIO:'gio',VEN:'ven',SAB:'sab',DOM:'dom'};
    const F=(m.fasce||[]).map(f=>({...f,peso:f.mancano*(min(f.a)-min(f.da))})).sort((a,b)=>b.peso-a.peso);
    return `Minimi fissi non coperti: ${n(m.ore_persona)} ore (${Object.entries(m.per_reparto||{}).map(([k,v])=>`${k} ${n(v)}`).join(', ')})`+
      (F.length?`. Dove: ${F.slice(0,6).map(f=>`${f.reparto} ${GG[f.giorno]||f.giorno} ${f.da}–${f.a} (${f.fissi-f.mancano} su ${f.fissi})`).join('; ')}${F.length>6?` e altre ${F.length-6} fasce`:''}`:'');}
  function verdict(sol){
    if(!sol)return null;const L=list(sol),why=[],BLOCK=blockKeys();let level=2;
    const es=sol.esito_v93||{},att=(es.attivita_mancanti||[]).filter(z=>z&&z.obbligatoria);
    for(const x of L){if(x.valore==null)continue;
      if(BLOCK.includes(x.k)&&x.valore<100){level=0;why.push({k:x.k,grave:true,testo:`${x.etichetta}: ${shown(x.valore).toLocaleString('it-IT')}%`,consiglio:TIP[x.k]});}
      else if(!BLOCK.includes(x.k)&&x.valore<95){level=Math.min(level,1);why.push({k:x.k,grave:false,testo:`${x.etichetta}: ${shown(x.valore).toLocaleString('it-IT')}%`,consiglio:TIP[x.k]||''});}}
    if(att.length){level=0;why.unshift({k:'attivita',grave:true,testo:`Attività obbligatorie scoperte: ${att.slice(0,3).map(z=>`${z.nome} ${z.giorno} ${z.fascia}`).join('; ')}${att.length>3?` e altre ${att.length-3}`:''}`,consiglio:'In «Lavori ricorrenti» controlla le persone abilitate, oppure sposta o annulla l\'attività solo per questa settimana.'});}
    const mf=minimiFissi(es);// D-451
    if(mf){level=0;why.unshift({k:'minimi_fissi',grave:true,testo:mf,consiglio:'In «Ore e copertura» abbassa il minimo di quel reparto in quelle ore, oppure abilita altre persone al reparto, e ripeti il calcolo.'});}
    if(es.approvabile===false&&level>0){level=0;why.unshift({k:'esito',grave:true,testo:es.messaggio||'Il calcolo non è approvabile.',consiglio:'Leggi il messaggio del calcolo e ripeti con più tempo o correggi i dati indicati.'});}
    return {livello:level,stato:['NON APPROVABILE','DA MIGLIORARE','BUONO'][level],motivi:why};}
  /** Esito in chiaro: prima ciò che impedisce di pubblicare, poi i consigli (chiusi, perché facoltativi). */
  function verdictHtml(sol,label){const v=verdict(sol);if(!v)return '';const c=['bad','warn','ok'][v.livello],G=v.motivi.filter(m=>m.grave),A=v.motivi.filter(m=>!m.grave);
    const ul=L=>`<ul>${L.map(m=>`<li>${esc(m.testo)}${m.consiglio?`<small>${esc(m.consiglio)}</small>`:''}</li>`).join('')}</ul>`;
    return `<div class="ind340-v ${c}" data-verdict="${esc(v.stato)}"><b>${label?esc(label)+': ':''}${v.stato}</b>${v.motivi.length?`${G.length?`<h4>Da risolvere prima di pubblicare</h4>${ul(G)}`:''}${A.length?(G.length?`<details><summary>${A.length} ${A.length===1?'consiglio facoltativo':'consigli facoltativi'}</summary>${ul(A)}</details>`:`<h4>Si può migliorare</h4>${ul(A)}`):''}`:'<p>Tutti gli indicatori misurati sono almeno al 95% e non ci sono regole obbligatorie violate.</p>'}</div>`;}
  const api={list,panel,verdict,verdictHtml,minimiFissi};
  root.GOPV340Ind=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
