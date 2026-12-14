/* Modello condiviso della disponibilità delle risorse (audit coerenza 14/12 su 98.4.0, punto 6).
 * Una sola interpretazione, per tutte le schermate, di:
 *  - stato delle regole (obbligatoria / preferenziale / disattivata) e minimo effettivo (anomalia 4);
 *  - eventi del calendario ferie e assenze: stato (approvato / in attesa / respinto o annullato), assenza a giornata,
 *    permesso a ore retribuito, indisponibilità oraria non retribuita, fasce orarie unite (anomalia 1);
 *  - minuti di permesso riconosciuti (durata delle fasce unite; con turno pubblicato: solo la parte nel turno);
 *  - persona libera in un intervallo, fascia per fascia (anomalia 2).
 * Nessuna scrittura sui dati. Nessuna regola aziendale nuova: le regole sono quelle già usate dal controllo finale
 * (week-audit83) e dal motore (_v73_normalize_partial_events, _v73_merge_ranges). Le differenze residue sono in
 * docs/AUDIT_COERENZA_RISORSE.md.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVDisp=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const num=(v,d=0)=>Number.isFinite(Number(v))&&v!==''&&v!==null?Number(v):d;
const pt=t=>{if(t==='24:00')return 1440;const m=String(t??'').trim().match(/^(\d{1,2})[:.](\d\d)$/);return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:-1;};

// ---------------- stato delle regole ----------------
/** Predefinito di ogni regola: lo stesso che usano controllo finale, controllo preventivo e motore. */
const RULES={
 chiavi_apertura:{def:'hard',min:'apertura_min_chiavi',minDef:1},chiavi_chiusura:{def:'hard',min:'chiusura_min_chiavi',minDef:1},
 presidio_min_generale:{def:'hard'},presidio_min_reparto:{def:'hard'},cassa_min:{def:'hard'},ore_contrattuali:{def:'hard'},
 riposi_minimi:{def:'hard'},riposo_11h:{def:'hard'},riposi_consecutivi:{def:'soft'},max_ore_giorno:{def:'hard'},min_ore_turno:{def:'hard'},
 min_parte_spezzato:{def:'hard'},max_pausa_spezzato:{def:'hard'},no_spezzato_sotto_6h:{def:'hard'},max_spezzati_sett:{def:'soft'},
 parti_turno_con_pausa:{def:'soft'},max_giorni_consecutivi:{def:'soft'},presidio_target_curva:{def:'soft'},presidio_target_reparto:{def:'soft'},
 presidio_max_generale:{def:'soft'},cassa_max_ore_persona:{def:'soft'},fallback_reparto:{def:'soft'},equita_weekend:{def:'soft'},
 equita_spezzati:{def:'soft'},equita_chiusure:{def:'soft'},tipologie_settimana:{def:'soft'},ferie_malattia_permessi:{def:'hard'},
 indisponibilita:{def:'hard'},formazione_fuori_pv:{def:'hard'},stabilita_post_pubblicazione:{def:'soft'},turni_manual_locked:{def:'hard'},
 turni_manual_preferred:{def:'soft'},zucchetti_matricola:{def:'hard'}};
const ALIAS={hard:'hard',obbligatoria:'hard',obbligatorio:'hard',obbligo:'hard',true:'hard',on:'hard',si:'hard',
 soft:'soft',preferenziale:'soft',preferita:'soft',preferibile:'soft',
 off:'off',disattivata:'off',disattivato:'off',spenta:'off',false:'off',no:'off',none:'off'};
/** Nome della stessa regola nel vecchio config.vincoli (motore _v63_prepare_data, mapping). */
const ENGINE_NAME={presidio_min_generale:'presidio_min_gen',presidio_max_generale:'presidio_max_gen',presidio_min_reparto:'presidio_min_rep',
 presidio_target_reparto:'target_rep',cassa_min:'cassa'};
/** Norme di legge e dati certi: sempre obbligatorie, come nel motore (v97, D-326). */
const SAFETY=new Set(['indisponibilita','ferie_malattia_permessi','formazione_fuori_pv','riposo_11h']);
/** x = stato (D), scheduler_cfg o config dell'export. Fonte autorevole = rules_v61.vincoli (pagina Regole; il motore la
 *  ricopia sopra config.vincoli in _v63_prepare_data); poi config.vincoli (vecchio nome del motore); poi il predefinito. */
function cfgOf(x){return x&&x.scheduler_cfg?x.scheduler_cfg:(x||{});}
function ruleMode(x,key,def){const c=cfgOf(x),d=def||RULES[key]?.def||'hard';if(SAFETY.has(key))return 'hard';
 const rv=(c.rules_v61||c.rules_v63||{}).vincoli||{},lv=c.vincoli||{};
 const v=rv[key]??lv[ENGINE_NAME[key]||key]??lv[key];
 if(v===undefined||v===null||v==='')return d;return ALIAS[String(v).trim().toLowerCase()]||d;}
/** Minimo effettivo di una regola con soglia (chiavi): 0 se disattivata. severity: 'errore' (obbligatoria) o 'avviso'. */
function ruleNeed(x,key){const c=cfgOf(x),r=RULES[key]||{},mode=ruleMode(x,key);if(mode==='off')return {mode,min:0,severity:null};
 const lim=c.rules_v61?.limiti||{};const raw=r.min?(lim[r.min]??c[r.min]??r.minDef):r.minDef;
 return {mode,min:Math.max(0,Math.round(num(raw,r.minDef||0))),severity:mode==='hard'?'errore':'avviso'};}
const severity=mode=>mode==='hard'?'errore':mode==='soft'?'avviso':null;

// ---------------- eventi del calendario ----------------
const FULL=new Set(['ferie','permesso','malattia','formazione','congedo','assenza','aspettativa','festivita','indisp_giornata','infortunio',
 'maternita','paternita','legge104','lutto','donazione_sangue']);
/** Tipi a giornata che scalano la quota giornaliera del contratto (gli altri: formazione = ore indicate, indisponibilità = nulla). */
const REDUCE_QUOTA=new Set(['ferie','permesso','malattia','congedo','assenza','aspettativa','festivita','infortunio','maternita','paternita','legge104','lutto','donazione_sangue']);
const PAID_PARTIAL=new Set(['permesso_ore','permesso_parziale']);
const BLOCK_PARTIAL=new Set(['indisp_oraria','vincolo_pianif']);
/** Stato normalizzato. Stato mancante = approvato (come Ferie e assenze e il controllo finale). Annullata = respinta. */
function status(e){const s=String(e?.stato??'approvato').trim().toLowerCase();if(!s||['approvato','approvata','approved','accettato','accettata','confermato','confermata'].includes(s))return 'approvato';
 if(['respinto','respinta','rifiutato','rifiutata','rejected','declined','negato','negata','annullato','annullata','cancellato','cancellata','revocato','revocata'].includes(s))return 'respinto';return 'da_approvare';}
/** Fasce unite e ordinate [{a,b}] in minuti (sovrapposte o contigue contano una volta, come _v73_merge_ranges). */
function merge(L){const S=(L||[]).filter(r=>r&&r.a>=0&&r.b>r.a).map(r=>({a:r.a,b:r.b})).sort((p,q)=>p.a-q.a||p.b-q.b),out=[];
 for(const r of S){const l=out[out.length-1];if(l&&r.a<=l.b)l.b=Math.max(l.b,r.b);else out.push(r);}return out;}
function rangesOf(e){if(!e||typeof e!=='object')return [];const arr=Array.isArray(e.fasce_orarie)&&e.fasce_orarie.length?e.fasce_orarie.map(x=>({a:pt(x?.dal),b:pt(x?.al)})):[{a:pt(e.fascia_dal),b:pt(e.fascia_al)}];return merge(arr);}
const NONE=Object.freeze({attivo:false,stato:null,tipo:'',giornata:false,parziale:false,retribuito:false,riduce:'nessuna',ranges:[]});
/** Classifica un evento: giornata intera, a ore retribuito (permesso) o a ore non retribuito (indisponibilità). */
function classify(e){if(!e||typeof e!=='object'||e.lavorata===true)return NONE;const st=status(e),t=String(e.tipo||'').trim().toLowerCase(),R=rangesOf(e);
 if(st!=='approvato')return Object.assign({},NONE,{stato:st,tipo:t});
 const req=String(e.tipo_richiesta||'').trim().toLowerCase(),reqPartial=req&&req!=='giorno';
 const paid=PAID_PARTIAL.has(t)||((t==='permesso'||t==='perm.richies.')&&(R.length>0||reqPartial));
 const block=BLOCK_PARTIAL.has(t)||(!paid&&FULL.has(t)&&R.length>0);
 if(paid||block){// fascia mancante: come il motore, giornata bloccata per prudenza (ore del permesso dalle ore indicate)
  return {attivo:true,stato:st,tipo:t,giornata:!R.length,parziale:true,senza_fascia:!R.length,retribuito:paid,riduce:paid?'ore':'nessuna',ranges:R};}
 if(FULL.has(t))return {attivo:true,stato:st,tipo:t,giornata:true,parziale:false,retribuito:t!=='indisp_giornata'&&t!=='assenza'&&t!=='aspettativa',
  riduce:REDUCE_QUOTA.has(t)?'quota':t==='formazione'?'ore':'nessuna',ranges:[]};
 return Object.assign({},NONE,{stato:st,tipo:t});}
function overlap(R,S){let m=0;for(const r of R)for(const s of S)m+=Math.max(0,Math.min(r.b,s.b)-Math.max(r.a,s.a));return m;}
/** Minuti di permesso riconosciuti nel giorno. Regola attuale (motore e controllo finale): durata delle fasce unite;
 *  senza fascia valida le ore indicate. Con il turno pubblicato (segs) conta solo la parte dentro il turno (D-314). */
function permitMinutes(e,segs){const k=classify(e);if(!k.attivo||!k.retribuito||!k.parziale)return 0;
 if(!k.ranges.length)return Math.max(0,Math.round(num(e.ore,0)*60));
 if(Array.isArray(segs))return overlap(k.ranges,merge(segs));return k.ranges.reduce((t,r)=>t+r.b-r.a,0);}

// ---------------- persona, giorno, intervallo ----------------
/** Evento della persona nel giorno. overlay = richiesta simulata {nome, date:Set, evento} (non scritta nei dati). */
function eventOn(D,n,date,overlay){if(overlay&&overlay.nome===n&&overlay.date.has(date))return overlay.evento;
 const e=D?.ferie_annuali?.[String(date).slice(0,4)]?.[n]?.[date];return e&&typeof e==='object'?e:null;}
function dayInfo(D,n,date,overlay){const e=eventOn(D,n,date,overlay),k=classify(e);return Object.assign({evento:e},k);}
/** Libera nel minuto t: non assente a giornata e non dentro una fascia di permesso o indisponibilità. */
function freeAt(D,n,date,t,overlay){const k=dayInfo(D,n,date,overlay);if(k.attivo&&k.giornata)return false;return !k.ranges.some(r=>r.a<=t&&t<r.b);}
/** Minuti liberi della persona in [a,b) (0 se assente tutto il giorno). */
function freeMinutes(D,n,date,a,b,overlay){if(!(b>a))return 0;const k=dayInfo(D,n,date,overlay);if(k.attivo&&k.giornata)return 0;return (b-a)-overlap([{a,b}],k.ranges);}
/** Libera per tutto [a,b). */
function freeOver(D,n,date,a,b,overlay){return freeMinutes(D,n,date,a,b,overlay)===b-a&&b>a;}

return {DAYS,RULES,ruleMode,ruleNeed,severity,status,classify,rangesOf,merge,overlap,permitMinutes,eventOn,dayInfo,freeAt,freeMinutes,freeOver,pt};
});
