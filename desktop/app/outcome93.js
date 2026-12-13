/* Fase 10 — Esito del calcolo di Colab e importazione sicura (D-49, D-50).
 * Il motore (v93) scrive in ogni risultato «esito_v93»: COMPLETO, PARZIALE (turni effettivi + mancanze dichiarate),
 * NESSUNA_PROPOSTA (nessun turno nel tempo: non prova che manchino persone), IMPOSSIBILE (dimostrato: turno manuale
 * non conforme, dati incoerenti, regole in contrasto), ERRORE_TECNICO.
 * Regola: si importa solo COMPLETO o PARZIALE. Negli altri casi l'orario presente non viene toccato (nessuna
 * sostituzione, nessun backup «prima dell'import», nessun salvataggio) e si spiega cosa fare.
 * Risultati di motori precedenti (senza esito_v93): un risultato senza turni calcolati è trattato come
 * NESSUNA_PROPOSTA, perché in passato la «soluzione d'emergenza» era una griglia vuota.
 * Nessuna dipendenza: usato dal programma (window.GOPV93Outcome) e dai test con Node.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const up=v=>String(v??'').trim().toUpperCase();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=s=>{const m=String(s??'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
const minutes=r=>[['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']].reduce((t,[a,b])=>{const x=tm(r?.[a]),y=tm(r?.[b]);return t+(x!=null&&y!=null&&y>x?y-x:0);},0);
const TITLES={
 COMPLETO:'Orario completo',
 PARZIALE:'Orario parziale con mancanze dichiarate',
 NESSUNA_PROPOSTA:'Nessun orario trovato nel tempo disponibile',
 IMPOSSIBILE:'Orario impossibile con i dati attuali',
 ERRORE_TECNICO:'Errore tecnico del calcolo',
};

/** Conteggi del risultato: persone con almeno un turno e ore (calcolate dal motore = senza i turni inseriti a mano). */
function counts(sol){
 const all=new Set(),calc=new Set();let ore=0,oreCalc=0;
 for(const d of DAYS)for(const r of ((sol?.turni||{})[d]||[])){
  if(!r?.nome||String(r.causale||'').trim())continue;const m=minutes(r);if(m<=0)continue;
  all.add(r.nome);ore+=m;if(!r.manual_source){calc.add(r.nome);oreCalc+=m;}}
 return{persone:all.size,persone_calcolate:calc.size,ore:Math.round(ore/0.6)/100,ore_calcolate:Math.round(oreCalc/0.6)/100};
}

/** Esito di una singola soluzione (turni_output.json o una voce di «soluzioni»). */
function classifySolution(sol){
 const c=counts(sol);
 if(!sol||typeof sol!=='object')return{codice:'ERRORE_TECNICO',importabile:false,messaggio:'File del risultato non valido.',conflitti:[],conteggi:c};
 const es=sol.esito_v93;
 if(es&&es.codice){
  const imp=!!es.importabile&&(es.codice==='COMPLETO'||es.codice==='PARZIALE');
  return{codice:es.codice,importabile:imp,messaggio:es.messaggio||'',conflitti:es.conflitti_turni_manuali||[],conteggi:c,
   completo_impossibile_dimostrato:!!es.completo_impossibile_dimostrato,scoperture:es.scoperture||{}};}
 // Motori precedenti: nessun esito esplicito.
 const st=up(sol.solver_status),mode=up(sol.solver_solution_mode);
 if(st==='RUNTIME_ERROR'||st==='MODEL_INVALID')return{codice:'ERRORE_TECNICO',importabile:false,messaggio:'Il calcolo si è interrotto per un errore tecnico.',conflitti:[],conteggi:c};
 if(st==='INPUT_ERROR')return{codice:'IMPOSSIBILE',importabile:false,messaggio:'Il motore ha trovato dati non coerenti e non ha calcolato l\'orario.',conflitti:[],conteggi:c};
 const full=(st==='OPTIMAL'||st==='FEASIBLE')&&!mode.includes('MANCANZE');
 // Un risultato dichiarato completo dal motore (OPTIMAL/FEASIBLE senza mancanze) resta importabile anche senza turni
 // calcolati; uno non completo (parziale, emergenza, sconosciuto) senza turni calcolati no.
 if(c.persone_calcolate===0&&!full){
  return{codice:'NESSUNA_PROPOSTA',importabile:false,conflitti:[],conteggi:c,
   messaggio:mode.includes('EMERGENZA')?'Il risultato è una griglia vuota («soluzione d\'emergenza» delle versioni precedenti del motore): nessun turno calcolato.':'Il risultato non contiene turni calcolati.'};}
 return{codice:full?'COMPLETO':'PARZIALE',importabile:true,messaggio:'',conflitti:[],conteggi:c};
}

/** Esito di un file di risultato: singolo o unificato (A/B). Importabile se almeno una soluzione lo è. */
function classify(raw){
 if(raw&&raw.soluzioni&&typeof raw.soluzioni==='object'){
  const per={};for(const [k,v] of Object.entries(raw.soluzioni))if(v)per[k]=classifySolution(v);
  const ok=Object.values(per).filter(x=>x.importabile);
  if(ok.length)return{...ok[0],importabile:true,soluzioni:per};
  const first=per.A||Object.values(per)[0]||classifySolution(null);
  return{...first,importabile:false,soluzioni:per};}
 return classifySolution(raw);
}

function advice(r){
 if(r.codice==='NESSUNA_PROPOSTA')return 'Non significa che manchino persone: il calcolo non ha trovato un incastro nel tempo impostato. Aumenta «Tempo massimo soluzione principale» e ripeti il calcolo su Colab. Prima di ripetere puoi aprire «Controllo prima di Colab»: segnala solo le carenze dimostrabili.';
 if(r.codice==='IMPOSSIBILE'&&r.conflitti.length)return 'Correggi i turni indicati in Pianificazione turni (orario, pausa o giorno) oppure la regola in Regole e presidi, poi crea di nuovo il file per Colab.';
 if(r.codice==='IMPOSSIBILE')return 'Apri «Controllo prima di Colab»: indica cosa non torna (persone, ore, reparti, chiavi, turni bloccati). Correggi e ricalcola.';
 if(r.codice==='ERRORE_TECNICO')return 'Riprova il calcolo. Se si ripete, conserva il file del risultato e la diagnostica di Colab per l\'assistenza.';
 return '';
}

function html(r){
 const conf=r.conflitti.length?`<h3>Turni inseriti a mano da correggere</h3><table class="gopv93-t"><thead><tr><th>Persona</th><th>Giorno</th><th>Fascia</th><th>Regola</th></tr></thead><tbody>${
  r.conflitti.map(c=>`<tr><td>${esc(c.persona)}</td><td>${esc(c.giorno)}</td><td>${esc(c.fascia)}</td><td>${esc(c.regola)}</td></tr>`).join('')}</tbody></table>`:'';
 return `<header><h2>${esc(TITLES[r.codice]||r.codice)}</h2></header><div class="body">
  <div class="gopv92-p" data-esito="${esc(r.codice)}"><b>L'orario presente non è stato modificato.</b><div class="why">${esc(r.messaggio)}</div><div class="fix"><strong>Cosa fare:</strong> ${esc(advice(r))}</div></div>
  ${conf}<p class="fix">Turni calcolati nel risultato: ${esc(r.conteggi.persone_calcolate)} persone, ${esc(String(r.conteggi.ore_calcolate).replace('.',','))} ore.</p></div>
  <footer><button class="ds-btn" data-close>Chiudi</button></footer>`;
}

/** Da chiamare PRIMA di qualsiasi modifica: false = non importare (la finestra spiega perché). */
function guard(raw){
 const r=classify(raw);root.__GOPV93_LAST__=r;
 if(r.importabile)return true;
 if(typeof document==='undefined'){return false;}
 if(!document.getElementById('gopv93-css')){const st=document.createElement('style');st.id='gopv93-css';
  st.textContent='.gopv93-t{border-collapse:collapse;width:100%;font-size:13px}.gopv93-t th,.gopv93-t td{border:1px solid var(--ds-line,#ddd);padding:4px 6px;text-align:left;vertical-align:top}'
   +'dialog.gopv93-dlg{margin:auto;inset:0;max-width:820px;width:94vw;max-height:92vh;border:1px solid #ccc;border-radius:10px;padding:0}dialog.gopv93-dlg header,dialog.gopv93-dlg .body,dialog.gopv93-dlg footer{padding:10px 16px}';
  document.head.append(st);}
 const box=document.createElement('dialog');box.className='gopv92-dlg gopv93-dlg';box.innerHTML=html(r);
 box.addEventListener('close',()=>box.remove(),{once:true});box.querySelector('[data-close]').onclick=()=>box.close();
 document.body.append(box);try{box.showModal();}catch(_){box.setAttribute('open','');}
 return false;
}

/** Riga di sintesi per il messaggio dopo un'importazione riuscita. */
function summary(raw){const r=classify(raw);if(!r.importabile)return '';
 if(r.codice==='PARZIALE')return `Orario PARZIALE: ${r.conteggi.persone_calcolate} persone con turni calcolati, ${String(r.conteggi.ore_calcolate).replace('.',',')} ore. `+(r.messaggio||'Controlla le mancanze prima di pubblicare.');
 return '';}

const api={classify,classifySolution,guard,summary,counts,TITLES};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV93Outcome=api;
})(typeof window!=='undefined'?window:globalThis);
