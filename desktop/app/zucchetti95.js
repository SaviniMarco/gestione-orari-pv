/* Esportazione Zucchetti: regole fisse, formato data e stato «pronto per l'esportazione» (D-66).
 * Fonte unica del formato data del CSV: scheduler_cfg.zucchetti_profile.date_format (letto da analyzeZ63/dateFmt63).
 * scheduler_cfg.rules_v61.zucchetti.data_format resta solo come copia, per compatibilità con i database esistenti.
 * I tre controlli Zucchetti (matricola, causale, orari) sono sempre bloccanti: installSafetyRules71 li riporta a
 * «hard» e analyzeZ63 li applica comunque. L'interfaccia quindi li mostra come fissi, con il motivo, e non come scelta.
 * Lo stesso vale per le tre regole delle assenze forzate da installSafetyRules71.
 * Il CSV per Zucchetti si scarica solo da una settimana validata o pubblicata (decisione di Marco, 07/12/2026):
 * esportaZucchetti è avvolta qui; il CSV di controllo (v63ExportZucchettiControllo) resta sempre disponibile.
 */
(function(root){
'use strict';
const FORMATS=[['DD/MM/YYYY','GG/MM/AAAA','31/12/2026'],['YYYY-MM-DD','AAAA-MM-GG','2026-12-31']];
const PROFILE0={date_format:'DD/MM/YYYY',delimiter:';',include_header:true,max_fasce:3,causali_map:{},confirmed:false};
// Regole che il programma tiene sempre obbligatorie: [percorso vincolo, nome, motivo]
const FIXED={
 zucchetti_matricola:['Matricola del dipendente','Zucchetti riconosce la persona solo dalla matricola: una riga senza matricola verrebbe scartata o attribuita alla persona sbagliata. Se manca, l’esportazione si blocca e indica chi correggere in Persone.'],
 zucchetti_causale:['Codice delle causali','Senza codice Zucchetti non sa quale assenza registrare (ferie, permesso, malattia) e la giornata risulterebbe scoperta. Il codice si imposta in «Codici causali e profilo Zucchetti».'],
 zucchetti_orari:['Orari validi','Fasce incomplete, sovrapposte o con l’uscita prima dell’entrata vengono rifiutate dall’importazione o generano ore sbagliate in busta paga.'],
 indisponibilita:['Indisponibilità tassative','Una persona indicata come non disponibile non può ricevere turni in quella giornata o fascia. Se per una persona è solo una preferenza, scegli «Da evitare se possibile» nella sua scheda (Disponibilità) o in Ferie e assenze.'],
 ferie_malattia_permessi:['Ferie, malattia e permessi','Un’assenza approvata non può essere coperta con un turno: la persona non è in negozio.'],
 formazione_fuori_pv:['Formazione fuori negozio','Le ore di formazione contano nel contratto ma la persona non è in negozio, quindi non copre il presidio.']};
const ZUC_KEYS=['zucchetti_matricola','zucchetti_causale','zucchetti_orari'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state=()=>typeof D!=='undefined'?D:root.D;
const weekStatus=D=>D.week_status_by_week?.[D.week_start]||D.week_status||'bozza';
const STATUS_TXT={bozza:'in bozza',modificata:'modificata dopo la validazione'};
// RS-01: lo stato «validata/pubblicata» non basta. Se dopo la validazione sono cambiati i dati da cui dipende il controllo
// (es. ripristino di persone e contratti senza chiavi), il controllo di ADESSO ha violazioni bloccanti: la settimana è
// «da ricontrollare» e l'esportazione finale resta bloccata. Il documento pubblicato resta conservato com'era.
function reviewIssues(D){try{const A=root.GOPVWeekAudit;if(!A?.forState)return null;const r=A.forState(D).auditSchedule();return r.ok?null:r.errors;}catch(e){return [{message:'controllo non eseguibile: '+e.message}];}}
function exportBlock(D){const st=weekStatus(D);
 if(st!=='validata'&&st!=='pubblicata')return `Esportazione Zucchetti bloccata: la settimana è ${STATUS_TXT[st]||st}. Zucchetti deve ricevere solo l’orario definitivo: in «Verifica e pubblica» valida la settimana, poi scarica il CSV. Per un controllo senza importare usa «Scarica CSV controllo» nell’anteprima.`;
 const bad=reviewIssues(D);if(!bad)return null;
 return `Esportazione Zucchetti bloccata: la settimana è ${st} ma va ricontrollata. Dopo la ${st==='pubblicata'?'pubblicazione':'validazione'} sono cambiati dati da cui dipende il controllo e ora ci sono ${bad.length} ${bad.length===1?'violazione bloccante':'violazioni bloccanti'} (${String(bad[0]?.message||'').slice(0,160)}). La versione pubblicata resta conservata; correggi i dati o riapri la settimana, poi valida di nuovo.`;}

function profile(D){D.scheduler_cfg=D.scheduler_cfg||{};const c=D.scheduler_cfg;if(!c.zucchetti_profile)c.zucchetti_profile={...PROFILE0,causali_map:{}};return c.zucchetti_profile;}
function dateFormat(D){const f=D?.scheduler_cfg?.zucchetti_profile?.date_format;return FORMATS.some(x=>x[0]===f)?f:'DD/MM/YYYY';}
function formatLabel(f){return (FORMATS.find(x=>x[0]===f)||FORMATS[0])[1];}
// Copia di compatibilità: la sezione Regole delle versioni ≤ 91 scriveva qui un valore che l'esportazione non leggeva.
function mirror(D){const r=D?.scheduler_cfg?.rules_v61;if(!r)return;r.zucchetti=r.zucchetti||{};r.zucchetti.data_format=dateFormat(D);}
// Cambiare formato rende il profilo «da verificare» (stessa regola del profilo: GOPV82.profileUpdate).
function setDateFormat(D,f){if(!FORMATS.some(x=>x[0]===f))throw new Error('Formato data non previsto: '+f);
 const p=profile(D);if(p.date_format!==f){const up=root.GOPV82?.profileUpdate;Object.assign(p,up?up(p,{date_format:f},p.confirmed):{date_format:f,confirmed:false});}
 mirror(D);return p;}
function isFixed(key){return Object.prototype.hasOwnProperty.call(FIXED,String(key).split('.').pop());}
function fixedRow(key){const [name,why]=FIXED[key];return `<div class="u-rule z95-fixed" data-z95-fixed="${esc(key)}"><div><b>${esc(name)}</b><small>${esc(why)}</small></div><div class="ctl"><span class="u-chip bad" title="Non modificabile">Sempre obbligatoria</span></div></div>`;}

// Esito per la scheda «Esporta per Zucchetti»: distingue settimana vuota, errori, settimana non validata, pronta.
function readiness(D){D=D||state();let a=null;try{a=root.v63AnalyzeZucchetti?.()||null;}catch(_){a=null;}
 if(!a)return {key:'na',cls:'u-muted',text:'Il controllo del tracciato avviene al momento dell’esportazione.',ready:false};
 const st=weekStatus(D);
 const rows=a.rows.length,bad=a.issues.filter(x=>x.level==='bad'),warn=a.issues.filter(x=>x.level==='warn');
 if(!D.week_start)return {key:'noweek',cls:'bad',text:'Settimana non selezionata: niente da esportare.',ready:false,rows,bad:bad.length,warn:warn.length};
 if(!rows)return {key:'empty',cls:'u-muted',text:'Niente da esportare: la settimana non ha ancora turni né assenze. Il controllo del tracciato partirà quando l’orario sarà compilato.',ready:false,rows,bad:0,warn:warn.length};
 if(bad.length)return {key:'bad',cls:'bad',text:`Non esportabile: ${bad.length} ${bad.length===1?'errore bloccante':'errori bloccanti'} nel tracciato (es. ${String(bad[0]?.msg||'').replace(/\.$/,'')}). Apri l’anteprima per vedere chi correggere.`,ready:false,rows,bad:bad.length,warn:warn.length};
 const prof=warn.length?' Profilo Zucchetti non ancora verificato sul tracciato aziendale.':'';
 if((st==='validata'||st==='pubblicata')&&reviewIssues(D))return {key:'review',cls:'bad',text:'Settimana da ricontrollare: dopo la validazione sono cambiati dati da cui dipende il controllo. Esportazione bloccata finché non è di nuovo valida.',ready:false,rows,bad:0,warn:warn.length};
 if(st!=='validata'&&st!=='pubblicata')return {key:'notvalid',cls:'warn',text:`Tracciato corretto (${rows} righe). L’esportazione si sblocca quando la settimana è validata.${prof}`,ready:false,rows,bad:0,warn:warn.length};
 return {key:warn.length?'readywarn':'ready',cls:warn.length?'warn':'ok',text:`Pronta per l’esportazione: ${rows} righe, data ${formatLabel(dateFormat(D))}.${prof}`,ready:true,rows,bad:0,warn:warn.length};}

// Schermata classica «Regole del negozio»: stessa presentazione, senza selettori che il programma ignorerebbe.
function classicHtml(){const D=state(),f=dateFormat(D);
 return ZUC_KEYS.map(k=>`<div class="v664-rule-row" data-z95-fixed="${k}"><div><b>${esc(FIXED[k][0])}</b><small>${esc(FIXED[k][1])}</small></div><div class="v664-control"><b>Sempre obbligatoria</b></div></div>`).join('')+
 `<div class="v664-rule-row"><div><b>Formato della data</b><small>Usato nel file CSV per Zucchetti. Cambiarlo richiede di verificare di nuovo il profilo.</small></div><div class="v664-control"><select onchange="GOPV95Zuc.setFromUi(this.value)">${FORMATS.map(([v,l,ex])=>`<option value="${v}" ${v===f?'selected':''}>${l} (${ex})</option>`).join('')}</select></div></div>`;}
function setFromUi(f){const D=state();setDateFormat(D,f);if(typeof root.setMod==='function')root.setMod();root.notify?.('✓ Formato data Zucchetti: '+formatLabel(f));try{root.GOPVUI?.rerender?.();}catch(_){}}

// Copia di compatibilità aggiornata a ogni controllo delle regole (avvio, caricamento DB Master).
function install(){const old=root._v61EnsureRules;if(typeof old!=='function'||old.__z95)return !!old;
 const w=function(){const out=old.apply(this,arguments);try{const D=state();if(D)mirror(D);}catch(_){}return out;};
 w.__z95=true;Object.keys(old).forEach(k=>{if(k!=='__z95')w[k]=old[k];});root._v61EnsureRules=w;try{_v61EnsureRules=w;}catch(_){}return true;}
function installExport(){const old=root.esportaZucchetti;if(typeof old!=='function')return false;if(old.__z95)return true;
 const w=function(){const D=state(),msg=D&&exportBlock(D);if(msg){if(typeof root.alert==='function')root.alert(msg);return;}return old.apply(this,arguments);};
 w.__z95=true;root.esportaZucchetti=w;try{esportaZucchetti=w;}catch(_){}return true;}
// Altri moduli possono ridefinire esportaZucchetti dopo l'avvio: il controllo si reinstalla finché la pagina è aperta.
let tries=0;const tick=setInterval(()=>{const a=install(),b=installExport();if((a&&b&&++tries>100))clearInterval(tick);},100);install();installExport();

root.GOPV95Zuc={reviewIssues,exportBlock,FORMATS,FIXED,ZUC_KEYS,dateFormat,formatLabel,setDateFormat,mirror,isFixed,fixedRow,readiness,classicHtml,setFromUi};
if(typeof module==='object'&&module.exports)module.exports=root.GOPV95Zuc;
})(typeof window!=='undefined'?window:globalThis);
