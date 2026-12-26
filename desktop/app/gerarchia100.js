/* EV-21 — Gerarchia comune delle regole: un solo elenco, usato da controllo finale, esito di qualità (EV-25), sostituzioni
 * (EV-23/24) e documentato per il motore Colab. Livelli:
 *  1 Regole obbligatorie   — mai violate da una soluzione «completa»: contratto, riposi, chiavi, presidio/reparti minimi
 *                            obbligatori, assenze, attività obbligatorie. Nel motore: vincoli del modello + livello obj_t1
 *                            (mancanze ammesse solo in un esito PARZIALE, mai COMPLETO).
 *  2 Fabbisogno            — obiettivo commerciale per fascia, Money Time, ore di contratto esatte. Motore: obj_t2.
 *  3 Equità                — rotazioni settimanali e annuali, domeniche, preferenze di riposo. Motore: obj_eq.
 *  4 Qualità               — continuità di reparto, forma dei turni, stabilità. Motore: obj_sp417 (spezzati, D-417) e poi obj_t3 (ultimo).
 * Ordine del motore: _v91_lex_solve(model, [(1,obj_t1),(2,obj_t2),(4,obj_eq),(7,obj_sp417),(3,obj_t3)]) = livelli 1, 2, 3, 4 qui
 * (il numero interno 4/3 del motore è solo un'etichetta; l'ordine di risoluzione è quello dell'elenco).
 * Un codice del controllo finale vale livello 1 solo se è un errore (regola «obbligatoria»); la stessa regola impostata
 * «preferibile» arriva come avviso e scende al livello della sua famiglia.
 */
(function(root){
'use strict';
const LIVELLI={1:'Regole obbligatorie',2:'Fabbisogno e Money Time',3:'Equità',4:'Qualità'};
const ENGINE_ORDER=['obj_t1','obj_t2','obj_eq','obj_sp417','obj_t3'];// = livelli 1..4; obj_sp417 (D-417, turni spezzati) è la prima parte del livello 4
const IND={vincoli:1,presidio:1,reparti:1,attivita:1,esito:1,commerciale:2,money_time:2,ore:2,equita_settimana:3,equita_anno:3,preferenze:3,continuita:4};
const FAM2=new Set(['TARGET_CURVA_HARD','TARGET_REPARTO_HARD','ORE_CONTRATTUALI','ORE_CONTRATTUALI_GRANULARITA','PRESIDIO_MASSIMO','ORE_CASSA_MAX']);
const FAM3=new Set(['DOMENICHE_RIPOSO_MESE','CAMBI_REPARTO','TIPOLOGIA_OLTRE_MASSIMO','TROPPI_SPEZZATI','STORICO_DOMENICHE_INCERTO','WEEKEND_NON_DISPONIBILE']);
/** Livello di un problema del controllo finale: {code, severity:'error'|'warning'}. */
function ofIssue(x,severity){const sev=severity||x?.severity||(x?.blocking?'error':'warning');const c=String(x?.code||x||'');
 if(sev==='error')return 1;if(FAM2.has(c))return 2;if(FAM3.has(c))return 3;return 4;}
function ofIndicator(k){return IND[k]||4;}
/** Riepilogo del controllo finale per livello: {1:n,2:n,3:n,4:n}. */
function summary(audit){const s={1:0,2:0,3:0,4:0};for(const x of audit?.errors||[])s[ofIssue(x,'error')]++;for(const x of audit?.warnings||[])s[ofIssue(x,'warning')]++;return s;}
/** Regola comune: con anche un solo problema di livello 1 la settimana non è completa né approvabile. */
function approvable(audit){return summary(audit)[1]===0;}
const api={LIVELLI,ENGINE_ORDER,ofIssue,ofIndicator,summary,approvable};
root.GOPVGerarchia=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
