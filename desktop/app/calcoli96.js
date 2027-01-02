/* Registro dei calcoli Colab (collaudo reale 95.0.0, punti 7–13 e 39). Fonte unica per:
 *  - registro di ogni file creato per Colab (identificativo, data, settimana, versioni, impronta dei dati, mappa dei
 *    nomi pseudonimizzati, configurazione, stato, risultato letto/importato);
 *  - controllo di identità di un risultato (window.v72ValidateSolverIdentity delega qui): un risultato di un calcolo
 *    PRECEDENTE della stessa settimana si importa se il calcolo è registrato, il motore è compatibile, la mappa dei nomi
 *    è disponibile e i dati operativi non sono cambiati (se sono cambiati si spiega cosa);
 *  - recupero dei calcoli creati con la 95.0.0 (senza mappa propria): confronto dei due file di input sul disco;
 *  - stati dello storico (mai «in esecuzione»: il programma non comunica con Colab);
 *  - versioni mostrate prima del calcolo e modalità di arresto (Rapida/Bilanciata/Approfondita/Personalizzata).
 * Nessun controllo di sicurezza precedente è stato tolto: settimana, versione del motore, coerenza delle soluzioni,
 * dipendenti sconosciuti/duplicati (privacy84.validateResult) e controllo ripetuto dopo il backup restano invariati.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const FP_V=1;
const MAX_PER_WEEK=12;
const PROTOCOL='v80_COPERTURA_REPARTI';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cur=()=>{try{return typeof D!=='undefined'?D:root.D;}catch(_){return root.D;}};
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));

// ---------- impronta ----------
function stable(v){
 if(v===undefined||typeof v==='function')return undefined;
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(x=>stable(x)??'null').join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>{const s=stable(v[k]);return s===undefined?null:JSON.stringify(k)+':'+s;}).filter(Boolean).join(',')+'}';
}
/** Hash non crittografico a 64 bit (cyrb53 ×2): basta per riconoscere dati uguali/diversi, non è una firma. */
function hash(str){
 str=String(str);let h1=0xdeadbeef,h2=0x41c6ce57;
 for(let i=0;i<str.length;i++){const c=str.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}
 h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
 h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
 return (h2>>>0).toString(16).padStart(8,'0')+(h1>>>0).toString(16).padStart(8,'0');
}
function weekDates(week){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(week||'')))return [];
 const [y,m,d]=week.split('-').map(Number);
 return DAYS.map((_,i)=>{const t=new Date(y,m-1,d+i);return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');});
}
// Campi che non cambiano il calcolo (testi liberi, interfaccia, date di aggiornamento).
const NOISE=/^(note|notes|nota|commento|commenti|ui_.*|_ui.*|updated_at|created_at|last_update|exported_at|saved_at)$/i;
function strip(v){
 if(Array.isArray(v))return v.map(strip);
 if(v&&typeof v==='object'){const o={};for(const [k,x] of Object.entries(v))if(!NOISE.test(k))o[k]=strip(x);return o;}
 return v;
}
// Impostazioni del solo calcolo (tempo, modalità di arresto, strategia): cambiarle non rende vecchio un risultato.
const CALC_KEYS=new Set(['tempo_max_a_min','tempo_max_b_min','tempo_max_a_s','tempo_max_b_s','solver_strategy','arresto_v96','n_workers','attesa_stimata_a_min','budget_a_s']);
const PROD_KEYS=['fte_bdg','fte_cons','ferie_ore_sett','strao_bdg','presidio_min','ore_dispo','prod_bdg','giorni','curva_ingressi','orari_apertura_gg','ore_apertura'];
const SECTION_LABEL={
 persone:'Dipendenti, contratti e turni A/B/C',
 assenze:'Ferie, assenze e indisponibilità della settimana',
 regole:'Regole, orari di apertura, reparti e minimi',
 fabbisogno:'Ingressi, budget e obiettivi di presidio',
 griglia:'Turni inseriti o modificati a mano nella settimana'
};
// Se cambiano persone o assenze il risultato può assegnare turni a chi non c'è più o è assente: si blocca.
// Per le altre sezioni il risultato resta applicabile ma è vecchio: si chiede l'autorizzazione esplicita.
const BLOCKING=new Set(['persone','assenze']);
function inWeek(obj,dates){
 if(!obj||typeof obj!=='object')return false;
 const vals=['data','date','giorno_data','dal','al','data_inizio','data_fine','inizio','fine','from','to'].map(k=>obj[k]).filter(x=>/^\d{4}-\d{2}-\d{2}/.test(String(x||''))).map(x=>String(x).slice(0,10));
 if(!vals.length)return false;
 const a=dates[0],b=dates[6],lo=vals.reduce((m,x)=>x<m?x:m,vals[0]),hi=vals.reduce((m,x)=>x>m?x:m,vals[0]);
 return !(hi<a||lo>b);
}
function sections(D,week){
 const dates=weekDates(week),set=new Set(dates);
 const persone={ordine:Object.keys(D.turni_db||{}),db:strip(D.turni_db||{})};
 const ferie={};
 for(const [anno,people] of Object.entries(D.ferie_annuali||{}))for(const [nome,days] of Object.entries(people||{}))for(const [k,v] of Object.entries(days||{}))
  if(set.has(String(k).slice(0,10)))(ferie[nome]??={})[k]=strip(v);
 const richieste=(Array.isArray(D.richieste_ferie)?D.richieste_ferie:[]).filter(r=>inWeek(r,dates)).map(strip);
 const assenze={ferie,richieste,causali:strip(D.causali_week?.[week]??null)};
 const cfg={};for(const [k,v] of Object.entries(D.scheduler_cfg||{}))if(!CALC_KEYS.has(k)&&k!=='presidio_bdg')cfg[k]=v;
 const regole=strip({cfg,gruppi:D.gruppi_presidio||[],minimi:D.minimi_fascia_v92??null,forzate:D.coperture_forzate_v92??null,reparti:D.reparti??null});
 const prod={};for(const k of PROD_KEYS)if(D.produttivita?.[k]!==undefined)prod[k]=D.produttivita[k];
 const fabbisogno=strip({prod,obiettivi:D.scheduler_cfg?.presidio_bdg??null,driver:D.demand_drivers_v68??null,wfm:D.wfm_v69?.daily??null});
 const griglia={};
 for(const g of DAYS)for(const r of (D.entries?.[g]||[])){
  if(!r?.dipendente||r.generated_by_solver)continue;
  const row={};for(const k of ['e1','u1','e2','u2','e3','u3','e4','u4','causale','turno','solver_mode','locked','bloccato','riposo_esplicito'])if(r[k])row[k]=r[k];
  if(Object.keys(row).length)(griglia[g]??=[]).push([r.dipendente,row]);
 }
 for(const g of Object.keys(griglia))griglia[g].sort((a,b)=>stable(a).localeCompare(stable(b)));
 return {persone,assenze,regole,fabbisogno,griglia};
}
function fingerprint(D,week){
 week=week||D.week_start;const s=sections(D,week),parts={};
 for(const [k,v] of Object.entries(s))parts[k]=hash(stable(v));
 return {v:FP_V,week,hash:hash(stable(parts)),parts};
}
function compare(saved,now){
 if(!saved?.parts||saved.v!==FP_V)return null;
 const changed=Object.keys(SECTION_LABEL).filter(k=>saved.parts[k]!==now.parts[k]);
 return {changed,blocking:changed.filter(k=>BLOCKING.has(k)),labels:changed.map(k=>SECTION_LABEL[k])};
}

// ---------- confronto tra file di input (recupero dei calcoli 95.0.0) ----------
// Differenze attese tra due file creati con gli stessi dati: identificativo, date di creazione, versioni e tempo.
const VOLATILE=new Set(['solver_input_id','input_generated_local_date','created_at','exported_at','last_update','generated_at','app_version','versioni_v96','arresto_v96','attesa_stimata_a_min','budget_a_s','tempo_max_a_s','tempo_max_b_s','input_hash_v96']);
function normalizeInput(v){
 if(Array.isArray(v))return v.map(normalizeInput);
 if(v&&typeof v==='object'){const o={};for(const [k,x] of Object.entries(v))if(!VOLATILE.has(k))o[k]=normalizeInput(x);return o;}
 return v;
}
function inputHash(payload){return hash(stable(normalizeInput(payload)));}
const INPUT_SECTION=[[/^(dipendenti|medie_team|ore_lavorate_fuori_pv)$/,'persone'],[/^(indisponibilita_settimana|fasce_orarie_indisp|calendar_|ore_assenza|calendar_integrity)/,'assenze'],
 [/^(turni_esistenti|turni_manual_|shift_changes|riposi_preferiti|prese_atto)/,'griglia'],[/^(presidio|produttivita|wfm_|cassa_bdg)/,'fabbisogno']];
function inputDiff(a,b){
 const na=normalizeInput(a||{}),nb=normalizeInput(b||{}),out=new Set();
 for(const k of new Set([...Object.keys(na),...Object.keys(nb)])){
  if(stable(na[k])===stable(nb[k]))continue;
  out.add((INPUT_SECTION.find(([re])=>re.test(k))||[null,'regole'])[1]);
 }
 return [...out];
}

// ---------- registro ----------
function ui(D){return D.ui_v66||(D.ui_v66={});}
function registry(D){const u=ui(D);return u.solver_runs96||(u.solver_runs96={});}
function versions(){
 const V=root.GOPVVersion||{};
 return {desktop:V.version||'',protocollo:V.solver?.engine||PROTOCOL,motore:V.solver?.build||'',notebook:V.solver?.notebook||'',dati:V.solver?.dati??null,dati_accettati:V.solver?.dati_accettati||[2]};
}
const MODES={
 rapida:{label:'Rapida',text:'Si ferma quando l’orario completo non migliora più per 1 minuto (dopo almeno 1 minuto di ottimizzazione). Massimo 10 minuti.',min_dopo_prima_s:60,stallo_s:60,soglia_pct:0.5,max_min:10},
 bilanciata:{label:'Bilanciata',text:'Si ferma quando l’orario completo non migliora in modo significativo per 3 minuti (dopo almeno 2 minuti di ottimizzazione), entro il tempo massimo.',min_dopo_prima_s:120,stallo_s:180,soglia_pct:0.2},
 approfondita:{label:'Approfondita',text:'Usa tutto il tempo massimo impostato, anche senza miglioramenti (come la 95.0.0).',min_dopo_prima_s:null,stallo_s:null,soglia_pct:null},
 personalizzata:{label:'Personalizzata',text:'Come Bilanciata, con i minuti senza miglioramenti scelti da te.',min_dopo_prima_s:60,stallo_s:null,soglia_pct:0.2}
};
function mode(D){
 const a=D.scheduler_cfg?.arresto_v96||{},k=MODES[a.modalita]?a.modalita:'bilanciata',m=MODES[k];
 const stallo=k==='personalizzata'?Math.max(1,Math.min(60,Number(a.stallo_min)||5))*60:m.stallo_s;
 return {modalita:k,label:m.label,text:m.text,min_dopo_prima_s:m.min_dopo_prima_s,stallo_s:stallo,soglia_pct:m.soglia_pct,max_min:m.max_min||null,stallo_min:k==='personalizzata'?stallo/60:null};
}
/** Prima della pseudonimizzazione: versioni reali e regola di arresto nel file per Colab. */
function decoratePayload(payload,D){
 const v=versions(),m=mode(D);
 payload.app_version=v.desktop;// prima: 'v74_MEMORIA_ROTAZIONI_CERTIFICATA' (etichetta storica, confondeva)
 payload.versioni_v96={desktop:v.desktop,protocollo:v.protocollo,motore_atteso:v.motore,notebook_atteso:v.notebook,...(v.dati!=null?{protocollo_dati:v.dati}:{})};
 const cfg=payload.config||(payload.config={});
 if(m.max_min&&Number(cfg.tempo_max_a_s||0)>m.max_min*60)cfg.tempo_max_a_s=m.max_min*60;
 cfg.arresto_v96={modalita:m.modalita,min_dopo_prima_s:m.min_dopo_prima_s,stallo_s:m.stallo_s,soglia_pct:m.soglia_pct};
 return payload;
}
function legacyRows(D,week){
 const u=ui(D),out={};
 for(const [id,r] of Object.entries(u.solver_history84||{}))if(!week||r.week===week)out[id]={id,week:r.week,created_at:r.exported_at||r.imported_at||'',input_path:r.input_path||'',legacy:true,legacy_status:r.status||'',imported_at:r.imported_at||'',mode:r.mode||''};
 for(const [w,r] of Object.entries(u.solver_by_week||{}))if((!week||w===week)&&r?.input_id){
  out[r.input_id]={...(out[r.input_id]||{id:r.input_id,week:w,created_at:r.exported_at||'',input_path:r.input_path||'',legacy:true}),identity_map:r.identity_map||null};
 }
 return out;
}
function find(D,id){const reg=registry(D);if(reg[id])return reg[id];return legacyRows(D)[id]||null;}
/** Nuovo file per Colab: chiamato da saveSolverInput81 dopo il salvataggio del file. */
function register(D,payload,map,path,text){
 const id=payload.solver_input_id,week=payload.week_start||D.week_start||'';if(!id)return null;
 const reg=registry(D),v=versions();
 const run={id,week,created_at:new Date().toISOString(),input_path:path||'',input_hash:inputHash(payload),file_hash:text?hash(text):'',
  versions:{desktop:v.desktop,protocollo:payload.solver_engine_expected||v.protocollo,motore:v.motore,notebook:v.notebook,dati:v.dati},
  regole_v410:root.GOPVRegoleCalcolo?.take(D),// D-410: regole usate dal calcolo
  fp:fingerprint(D,week),identity_map:clone(map)||{names:{},ids:{}},
  config:{tempo_max_a_s:payload.config?.tempo_max_a_s??null,arresto:clone(payload.config?.arresto_v96)||null,genera_b:payload.config?.straordinario_b_attivo??null,
   persone:(payload.dipendenti||[]).length},status:'creato'};
 reg[id]=run;prune(D,week);return run;
}
function prune(D,week){
 const reg=registry(D),rows=Object.values(reg).filter(r=>r.week===week).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 for(const r of rows.slice(MAX_PER_WEEK))if(r.status!=='importato')delete reg[r.id];
}
/** Stesso contenuto già esportato e mai usato: proporre di riusarlo invece di creare un doppione. */
function duplicateOf(D,payload){
 const h=inputHash(payload),week=payload.week_start||D.week_start;
 return Object.values(registry(D)).filter(r=>r.week===week&&r.input_hash===h&&!r.result&&r.status==='creato').sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0]||null;
}

// ---------- esito di un risultato ----------
function solutionSummary(sol){
 if(!sol)return null;
 const e=sol.esito_v93||{},m=sol.monitoraggio_v96||null,manc=sol.mancanze||{};
 const rep=Number(e.scoperture?.fasce_sotto_minimo_reparti_cassa||0)+Number(manc.reparti?.fasce_con_mancanza||0);
 const code=e.codice||(['OPTIMAL','FEASIBLE'].includes(sol.solver_status)?(String(sol.solver_solution_mode||'').includes('MANCANZE')?'PARZIALE':'COMPLETO'):'NON_UTILIZZABILE');
 const importabile=e.importabile!==undefined?!!e.importabile:['COMPLETO','PARZIALE'].includes(code);
 const avvisi=code==='COMPLETO'&&(rep>0||Number(manc.totale_segnalazioni||0)>0);
 return {codice:code,importabile,avvisi,esito:!importabile?'non_utilizzabile':code==='PARZIALE'?'parziale':avvisi?'completo_avvisi':'completo',
  persone:e.persone_con_turno??null,ore:e.ore_assegnate??null,sotto_minimo:e.scoperture?.fasce_sotto_minimo_negozio??null,sotto_minimo_reparti:rep||0,minimi_fissi_mancati:e.minimi_fissi_mancati?.ore_persona>0?e.minimi_fissi_mancati.per_reparto:null,
  primo_completo_s:e.primo_orario_completo_s??null,tempo_s:e.tempo_totale_s??null,motore:sol.solver_engine_build||'',
  monitor:m?{modalita:m.modalita,arresto:m.arresto,prima:m.prima_soluzione_completa,finale:m.finale,miglioramenti:m.miglioramenti,overhead_s:m.overhead_s}:null};
}
function resultSummary(raw){
 const sols=raw?.soluzioni?raw.soluzioni:{A:raw};const out={};
 for(const [k,s] of Object.entries(sols||{}))out[k]=solutionSummary(s);
 return out;
}
const ESITO_LABEL={completo:'Completo',completo_avvisi:'Completo con avvisi',parziale:'Parziale',non_utilizzabile:'Non utilizzabile'};

// ---------- controllo di identità ----------
const approvals=new Map();// id → impronta attuale autorizzata dal direttore (vale solo per quei dati)
function say(msg){try{root.alert(msg);}catch(_){}}
function when(t){try{return t?new Date(t).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';}catch(_){return String(t||'');}}
function dataProtocol(raw){const v=raw?.protocollo_dati??raw?.soluzioni?.A?.protocollo_dati;const n=parseInt(v,10);return Number.isFinite(n)?n:2;}
function identityOf(raw){
 return {got:String(raw?.solver_input_id||raw?.input_id||raw?.soluzioni?.A?.solver_input_id||''),week:String(raw?.week_start||raw?.soluzioni?.A?.week_start||''),
  version:String(raw?.solver_engine_version||raw?.soluzioni?.A?.solver_engine_version||'')};
}
/** Ritorna true se il risultato può modificare il planning. Ripetuto prima del salvataggio definitivo. */
function validate(raw,D=cur(),retry){
 const q=pendingChange(raw,D);// D-430: domanda da fare solo se tutti gli altri controlli sono passati
 if(!verify(raw,D))return false;
 if(!q)return true;
 if(!gate(q.msg,q.opz,()=>{approvals.set(q.id,q.hash);retry?.();}))return false;
 approvals.set(q.id,q.hash);return true;
}
function gate(msg,opz,si){if(root.GOPVDialog)return root.GOPVDialog.gate(msg,opz,si);try{return !!root.confirm(msg);}catch(_){return false;}}
/** Come validate(), ma attende la risposta: true = si prosegue (gli altri blocchi li spiega validate). */
async function approve(raw,D=cur()){const q=pendingChange(raw,D);if(!q)return true;
 const ok=root.GOPVDialog?await root.GOPVDialog.ask(q.msg,q.opz):!!root.confirm?.(q.msg);if(ok)approvals.set(q.id,q.hash);return ok;}
/** Dati cambiati dopo il calcolo, senza blocchi: testo della conferma, o null. */
function pendingChange(raw,D){
 const {got,week}=identityOf(raw),run=got&&D?find(D,got):null;if(!run?.fp||!run.identity_map||run.week!==D.week_start||(week&&week!==D.week_start))return null;
 const now=fingerprint(D,run.week),cmp=compare(run.fp,now);
 if(!cmp||cmp.blocking.length||!cmp.changed.length||approvals.get(got)===now.hash)return null;
 return {id:got,hash:now.hash,opz:{ok:'Importa comunque',no:'Non importare'},msg:'Alcuni dati sono cambiati dopo il calcolo\n\nFile per Colab creato il '+when(run.created_at)+'. Da allora sono cambiati:\n• '+cmp.labels.join('\n• ')+
  '\n\nIl risultato usa i dati di prima: importandolo potresti sovrascrivere modifiche fatte dopo. Prima di importare viene fatto un backup.'};
}
function verify(raw,D){
 const {got,week,version}=identityOf(raw);
 if(!D?.week_start){say('⛔ Import bloccato: apri prima la settimana del calcolo.');return false;}
 if(!got){say('⛔ Import bloccato: il risultato non contiene l’identificativo dell’input. È un file vecchio o non compatibile.');return false;}
 if(raw?.soluzioni&&Object.values(raw.soluzioni).some(x=>x&&((x.solver_input_id&&x.solver_input_id!==got)||(x.week_start&&x.week_start!==week)))){say('Il pacchetto contiene soluzioni di settimane o calcoli diversi. Nessun turno modificato.');return false;}
 if(raw?.soluzioni&&Object.values(raw.soluzioni).some(x=>!x||x.solver_engine_version!==PROTOCOL)){say('Risultato con versione motore assente o incompatibile.');return false;}
 if(version!==PROTOCOL){say('Risultato di un motore non compatibile ('+(version||'versione assente')+'). Usa il notebook incluso in questa versione del programma.');return false;}
 {// T-263: protocollo dati numerato (assente = PD-2, motori v96.x)
  const pd=dataProtocol(raw),acc=versions().dati_accettati;
  if(!acc.includes(pd)){say('⛔ Import bloccato: risultato con protocollo dati PD-'+pd+', questo programma ('+versions().desktop+') importa PD-'+acc.join(', PD-')+'. Usa il notebook incluso nella stessa versione del programma. Nessun turno modificato.');return false;}}
 if(week&&week!==D.week_start){say('⛔ Import bloccato: risultato della settimana '+week+', settimana aperta '+D.week_start+'.');return false;}
 const run=find(D,got);
 if(!run){say('⛔ Import bloccato: questo risultato appartiene a un calcolo che non risulta creato da questo programma (altro PC, oppure database ripristinato da un backup precedente). Nessun turno modificato.\n\nCrea un nuovo file per Colab e importa il suo risultato.');return false;}
 if(run.week!==D.week_start){say('⛔ Import bloccato: il calcolo è della settimana '+run.week+', settimana aperta '+D.week_start+'.');return false;}
 if(!run.identity_map){
  say('⛔ Questo risultato appartiene al calcolo del '+when(run.created_at)+', creato con la versione precedente del programma, che conservava i nomi pseudonimizzati solo dell’ultimo file creato. Nessun turno modificato.\n\n'+
   'Per recuperarlo senza rifare il calcolo: premi «Crea il file per Colab» (non serve caricarlo su Colab), poi importa di nuovo lo stesso ZIP. Il programma confronta i due file: se i dati sono identici, il risultato viene importato.');
  return false;
 }
 if(run.fp){
  const now=fingerprint(D,run.week),cmp=compare(run.fp,now);
  if(cmp&&cmp.blocking.length){
   say('⛔ Import bloccato: dopo la creazione del file per Colab ('+when(run.created_at)+') sono cambiati:\n• '+cmp.blocking.map(k=>SECTION_LABEL[k]).join('\n• ')+
    '\n\nIl risultato potrebbe assegnare turni a persone assenti o non più presenti. Nessun turno modificato. Crea un nuovo file per Colab e ricalcola.');
   return false;
  }
 }
 return true;
}
/** Mappa dei nomi del calcolo a cui appartiene il risultato (non più «l'ultima esportazione della settimana»). */
function identityMap(raw,D=cur()){
 const {got}=identityOf(raw);const run=got?find(D,got):null;
 return run?.identity_map||D?.ui_v66?.solver_by_week?.[D?.week_start]?.identity_map||{};
}
/** Recupero di un calcolo 95.0.0 senza mappa: confronta il suo input con quello di un calcolo registrato con mappa. */
async function recover(raw,D=cur(),read=defaultRead){
 const {got}=identityOf(raw);if(!got)return {ok:false};
 const reg=registry(D),run=find(D,got);
 if(!run||run.identity_map||!run.legacy)return {ok:!!run?.identity_map};
 const donors=Object.values(reg).filter(r=>r.week===run.week&&r.identity_map&&r.id!==got&&r.input_hash).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 if(!donors.length)return {ok:false,reason:'nessun_file_recente'};
 let old;try{old=await read(run.week,got);}catch(e){return {ok:false,reason:'file_illeggibile',message:e.message};}
 if(!old)return {ok:false,reason:'file_mancante'};
 for(const donor of donors){
  if(inputHash(old)!==donor.input_hash)continue;
  // Stessi dati e stessa anagrafica: la pseudonimizzazione è deterministica, la mappa del file nuovo vale anche per il vecchio.
  const codes=new Set((old.dipendenti||[]).map(e=>e.nome));
  if(![...codes].every(c=>Object.hasOwn(donor.identity_map.names||{},c)))continue;
  reg[got]={id:got,week:run.week,created_at:run.created_at||'',input_path:run.input_path||'',input_hash:donor.input_hash,versions:{desktop:'95.0.0 o precedente',protocollo:old.solver_engine_expected||PROTOCOL,motore:'',notebook:''},
   fp:clone(donor.fp),identity_map:clone(donor.identity_map),config:{tempo_max_a_s:old.config?.tempo_max_a_s??null,persone:(old.dipendenti||[]).length},status:'creato',
   recuperato:{da:donor.id,at:new Date().toISOString()}};
  return {ok:true,donor:donor.id};
 }
 let diff=[];try{diff=inputDiff(old,await read(donors[0].week,donors[0].id)||{});}catch(_){}
 return {ok:false,reason:'dati_diversi',diff};
}
async function defaultRead(week,id){
 if(!root.GOPVDesktop?.readSolverInput)return null;
 const r=await root.GOPVDesktop.readSolverInput(week,id);
 return r?.text?JSON.parse(r.text):null;
}
/** Prima di ogni import (async): recupero dei calcoli 95.0.0 e spiegazione se non è possibile. */
async function prepare(raw,D=cur()){
 const {got}=identityOf(raw);const run=got?find(D,got):null;
 if(!run||run.identity_map||!run.legacy)return true;
 const r=await recover(raw,D);
 // Il registro recuperato si salva subito (prima restava in memoria fino al salvataggio automatico di 60 s: chiudendo il programma si perdeva).
 if(r.ok){try{root.gopvSaveNow?.('manual');}catch(_){}try{root.notify?.('Calcolo del '+when(run.created_at)+' riconosciuto: dati identici al file creato ora.');}catch(_){}return true;}
 if(r.reason==='dati_diversi'){
  say('⛔ Il risultato appartiene al calcolo del '+when(run.created_at)+'. Il file di quel calcolo è diverso dall’ultimo file creato in:\n• '+(r.diff.length?r.diff.map(k=>SECTION_LABEL[k]).join('\n• '):'dati non identificati')+
   '\n\nNon è possibile sapere con certezza a chi appartengono i turni. Nessun turno modificato.\n\nSe i dati attuali sono quelli del calcolo: premi «Crea il file per Colab» (non serve caricarlo su Colab) e importa di nuovo lo stesso ZIP. Altrimenti usa il risultato dell’ultimo file creato oppure ricalcola.');
  return false;
 }
 if(r.reason==='file_mancante'||r.reason==='file_illeggibile'){say('⛔ Il file di input del calcolo del '+when(run.created_at)+' non è più nella cartella Calcoli: non posso verificare i dati. Nessun turno modificato.');return false;}
 return true;// nessun file recente: validate() spiega come procedere
}

// ---------- stati ----------
function markRead(raw,D=cur()){
 const {got}=identityOf(raw);const reg=registry(D),run=reg[got];if(!run)return;
 run.result={read_at:new Date().toISOString(),solutions:resultSummary(raw),generated_at:raw?.generated_at||''};
 if(run.status==='creato')run.status='disponibile';
}
function markImported(sol,D=cur(),choice){
 const {got}=identityOf(sol);const reg=registry(D),run=reg[got];if(!run)return;
 const now=new Date().toISOString();
 if(!run.result)run.result={read_at:now,solutions:resultSummary(sol)};
 run.status='importato';run.imported_at=now;run.choice=choice||(String(sol?.solver_solution_mode||'').toUpperCase().startsWith('B')?'B':'A');
 run.fp_imported=fingerprint(D,run.week).hash;
 for(const r of Object.values(reg))if(r!==run&&r.week===run.week&&r.status==='importato'){r.status='sostituito';r.replaced_by=run.id;}
}
function statusOf(run,D=cur(),now){
 if(run.legacy)return {key:'storico',label:run.legacy_status?'Versione precedente · '+run.legacy_status:'Versione precedente',tone:''};
 if(run.status==='sostituito')return {key:'sostituito',label:'Sostituito da un calcolo successivo',tone:''};
 if(run.status==='tolto')return {key:'tolto',label:'Tolto dalla griglia · si può importare di nuovo',tone:''};// D-406
 if(run.status==='importato')return {key:'importato',label:'Importato'+(run.choice?' (soluzione '+run.choice+')':''),tone:'ok'};
 now=now||fingerprint(D,run.week);const cmp=compare(run.fp,now);
 if(cmp&&cmp.changed.length)return {key:'non_compatibile',label:cmp.blocking.length?'Non più compatibile':'Dati cambiati dopo il calcolo',tone:cmp.blocking.length?'bad':'warn',changed:cmp.labels};
 if(run.result){const a=run.result.solutions?.A||Object.values(run.result.solutions||{})[0];return {key:'disponibile',label:'Risultato disponibile · '+(ESITO_LABEL[a?.esito]||'da controllare'),tone:a?.importabile?'ok':'bad'};}
 return {key:'creato',label:'Input creato · risultato non ancora acquisito',tone:''};
}
function runs(D,week){
 week=week||D.week_start;const reg=registry(D),legacy=legacyRows(D,week);
 const rows=[...Object.values(reg).filter(r=>r.week===week),...Object.values(legacy).filter(r=>!reg[r.id])];
 return rows.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
}

// ---------- interfaccia (schermata «Genera con Colab») ----------
function renderVersions(D){
 const v=versions(),last=runs(D)[0];
 return `<div class="u-muted" style="font-size:12px;margin-top:6px" data-v96="versioni">Versioni: programma <b>${esc(v.desktop)}</b> · motore <b>${esc(v.motore||'—')}</b> · notebook <b>${esc(v.notebook||'—')}</b>. Il notebook controlla da solo che siano compatibili. <span class="u-muted" title="${esc(`Protocollo ${v.protocollo}${v.dati!=null?' · dati PD-'+v.dati:''}${last&&!last.legacy?' · ultimo calcolo '+last.id:''}`)}">ⓘ dettagli</span></div>`;// UX-07: protocollo e codici solo nel suggerimento
}
/** D-435: negozio grande (come GOPV82.timing: almeno 18 persone o 4 reparti e calcolo complesso) e tempo massimo effettivo sotto i 18
 *  minuti. Misura 27/12, 33 persone: a 10 minuti restavano scoperti pezzi di attività che a 25 minuti erano coperti. */
const MIN_GRANDE=18,TEMPO_GRANDE=25;
function shortTime(D,complexity){const t=root.GOPV82?.timing?.(complexity,D.scheduler_cfg?.solver_strategy?.tempo_max_a_min??D.scheduler_cfg?.tempo_max_a_min);if(!t?.heavy)return null;
 const m=mode(D),min=Math.round(Math.min(t.max/60,m.max_min||Infinity));return min<MIN_GRANDE?{minuti:min,consigliati:TEMPO_GRANDE,persone:Number(complexity?.dipendenti)||0,rapida:!!m.max_min}:null;}
function renderShort(D,go){let s=null;try{s=shortTime(D,root._v61SolverComplexity?.());}catch(_){}
 return s?`<div class="u-alert warn" data-breve435 style="margin:8px 0 0"><b>${s.minuti} minuti sono pochi per ${s.persone} persone.</b> L’orario può uscire con attività o fasce scoperte che con più tempo si coprono.<div><button class="ds-btn sec" style="margin-top:6px" ${go('gopv96TempoConsigliato',[])}>Usa ${s.consigliati} minuti</button></div></div>`:'';}
function renderMode(D,go){
 const m=mode(D);
 return `<div data-v96="modalita" style="margin-top:8px"><div style="font-size:13px;font-weight:600">Durata del calcolo</div>
  <div class="row" role="group" aria-label="Durata del calcolo">${Object.entries(MODES).map(([k,x])=>`<button class="ds-btn ${k===m.modalita?'':'sec'}" aria-pressed="${k===m.modalita}" ${go('gopv96SetMode',[k])}>${x.label}</button>`).join('')}</div>
  <p class="u-muted" style="margin:4px 0 0;font-size:12px">${esc(m.text)}${m.modalita==='personalizzata'?` Ora: ${m.stallo_min} minuti. <button class="ds-btn link" ${go('gopv96SetStallo',[])}>Cambia</button>`:''}</p></div>${renderShort(D,go)}`;
}
function renderHistory(D,go){
 const list=runs(D);if(!list.length)return '';
 const now=fingerprint(D,D.week_start);
 return `<div class="u-card" style="margin-top:10px" data-v96="storico"><h2>Calcoli di questa settimana</h2>
 <p class="u-muted" style="margin-top:0">Puoi importare il risultato di qualsiasi calcolo elencato, se i dati non sono cambiati. Il programma non sa se un calcolo è in corso su Colab: lo stato cambia quando importi il risultato.</p>
 <table class="u-tab"><thead><tr><th>Creato</th><th>Calcolo</th><th>Stato</th><th>Esito</th><th></th></tr></thead><tbody>${list.map(r=>{const s=statusOf(r,D,now),a=r.result?.solutions?.A;
  return `<tr data-run="${esc(r.id)}"><td>${esc(when(r.created_at))}</td><td title="${esc(r.id)}">${esc(r.id.slice(-12))}</td><td><span class="ds-pill ${esc(s.tone)}">${esc(s.label)}</span></td>
  <td>${a?esc((ESITO_LABEL[a.esito]||'—')+(a.ore!=null?' · '+a.ore+' h':'')+(a.persone!=null?' · '+a.persone+' persone':'')):'—'}</td><td><button class="ds-btn sec" ${go('gopv96RunDetails',[r.id])}>Dettagli</button></td></tr>`;}).join('')}</tbody></table></div>`;
}
function detailsHtml(D,id){
 const r=runs(D).find(x=>x.id===id)||find(D,id);if(!r)return '<p>Calcolo non trovato.</p>';
 const s=statusOf(r,D),v=r.versions||{},sols=r.result?.solutions||{};
 const line=(k,v)=>`<tr><th style="text-align:left;width:38%">${esc(k)}</th><td>${v}</td></tr>`;
 const sol=(k,x)=>!x?'':`<h3 style="margin:12px 0 4px">Soluzione ${esc(k)}</h3><table class="u-tab">${line('Esito',esc(ESITO_LABEL[x.esito]||x.codice))}${line('Persone con turno / ore',esc((x.persone??'—')+' / '+(x.ore??'—')+' h'))}
  ${line('Fasce sotto il minimo del negozio',esc(x.sotto_minimo??'—'))}${line('Fasce sotto il minimo di reparto/cassa',esc(x.sotto_minimo_reparti??0))}${x.minimi_fissi_mancati?line('Minimi fissi non coperti (ore)',esc(Object.entries(x.minimi_fissi_mancati).map(([k,v])=>k+' '+String(v).replace('.',',')).join(' · '))):''}
  ${line('Prima soluzione completa',x.primo_completo_s!=null?esc(x.primo_completo_s+' s'):'—')}${line('Durata del calcolo',x.tempo_s!=null?esc(Math.round(x.tempo_s)+' s'):'—')}${line('Motore effettivo',esc(x.motore||'—'))}
  ${x.monitor?line('Modalità e arresto',esc((MODES[x.monitor.modalita]?.label||x.monitor.modalita||'—')+' · '+(x.monitor.arresto?.motivo||'—')))+line('Miglioramento dopo la prima soluzione',esc(improvementText(x.monitor))):''}</table>`;
 return `<table class="u-tab">${line('Calcolo',esc(r.id))}${line('Creato il',esc(when(r.created_at)))}${line('Settimana',esc(r.week))}${line('File di input',esc(r.input_path||'—'))}
  ${line('Versioni',esc(`programma ${v.desktop||'—'} · motore ${v.motore||'—'} · notebook ${v.notebook||'—'} · protocollo ${v.protocollo||'—'}`))}
  ${line('Stato',esc(s.label))}${s.changed?line('Cambiato dopo il calcolo',esc(s.changed.join(' · '))):''}${line('Mappa dei nomi',r.identity_map?'conservata':'non conservata (versione precedente)')}
  ${r.recuperato?line('Recuperato',esc('dati identici al calcolo '+r.recuperato.da.slice(-12))):''}${r.imported_at?line('Importato il',esc(when(r.imported_at))):''}</table>
  ${Object.entries(sols).map(([k,x])=>sol(k,x)).join('')||'<p class="u-muted">Risultato non ancora importato in questo programma.</p>'}`;
}
function improvementText(m){
 const p=m?.prima?.indicatori,f=m?.finale?.indicatori;if(!p||!f)return '—';
 const pct=(a,b)=>a==null||b==null?'':`${a}% → ${b}%`;
 return [p.fabbisogno_pct!=null?'fabbisogno '+pct(p.fabbisogno_pct,f.fabbisogno_pct):'',p.money_time_pct!=null?'Money Time '+pct(p.money_time_pct,f.money_time_pct):'',`in ${Math.round((m.finale.t||0)-(m.prima.t||0))} s`].filter(Boolean).join(' · ');
}
function openDetails(id){
 const D=cur();const box=document.createElement('dialog');box.className='gopv96-dlg';box.style.maxWidth='760px';
 box.innerHTML=`<h2 style="margin-top:0">Dettagli del calcolo</h2>${detailsHtml(D,id)}<div style="text-align:right;margin-top:12px"><button class="ds-btn" data-close>Chiudi</button></div>`;
 box.addEventListener('click',e=>{if(e.target.closest('[data-close]'))box.close();});box.addEventListener('close',()=>box.remove(),{once:true});
 document.body.append(box);try{box.showModal();}catch(_){box.setAttribute('open','');}
}

// ---------- import atomico ----------
/** Esegue fn; se fallisce dopo aver toccato i dati, rimette D com'era (stesso oggetto) e rilancia l'errore. */
async function atomic(fn,D=cur()){
 const snap=JSON.stringify(D);
 try{return await fn();}
 catch(e){
  const old=JSON.parse(snap);for(const k of Object.keys(D))delete D[k];Object.assign(D,old);try{(typeof window!=="undefined"?window:globalThis).gopvHistorySync?.('sostituzione-dati');}catch(_){}/*RS-18*/
  try{root.GOPVUI?.rerender?.();}catch(_){}
  throw e;
 }
}

// ---------- ZIP di Colab ----------
/** Sceglie il file da importare nello ZIP scaricato da Colab, anche se è dentro una cartella. Mai una scelta ambigua. */
function pickZip(zip){
 const files=Object.values(zip.files||{}).filter(f=>!f.dir&&!/(^|\/)__MACOSX\//.test(f.name)&&!/(^|\/)\./.test(f.name.split('/').pop()));
 const base=f=>f.name.split('/').pop().toLowerCase();
 const uni=files.filter(f=>base(f)==='pianificazione_unificata.json');
 if(uni.length>1)throw Error('Lo ZIP contiene più risultati (pianificazione_unificata.json ripetuto): scarica di nuovo lo ZIP da Colab.');
 if(uni.length===1)return uni[0];
 if(files.some(f=>/pilota/i.test(f.name)))throw Error('Questo ZIP è una prova pilota (PILOTA_NON_IMPORTARE): non contiene un orario da importare.');
 const single=files.filter(f=>base(f)==='turni_output.json');
 if(single.length===1)return single[0];
 return null;
}
root.GOPV96Zip={pick:pickZip};

const api={approve,shortTime,dataProtocol,pickZip,DAYS,MODES,SECTION_LABEL,stable,hash,weekDates,sections,fingerprint,compare,normalizeInput,inputHash,inputDiff,versions,mode,decoratePayload,register,duplicateOf,find,runs,
 validate,identityMap,recover,prepare,markRead,markImported,statusOf,resultSummary,renderVersions,renderMode,renderHistory,detailsHtml,improvementText,atomic,approvals};
root.GOPV96Runs=api;
if(typeof window!=='undefined'){
 // Fonte unica del controllo di identità (prima in index.html, v72): stessa firma, stessi controlli, più calcoli per settimana.
 root.v72ValidateSolverIdentity=(raw,retry)=>validate(raw,cur(),retry);
 root.gopv96RunDetails=openDetails;
 // Trascina lo ZIP di Colab sulla pagina «Genera con Colab»: stessa importazione del pulsante.
 if(typeof document!=='undefined'){
  const onColab=e=>!!e.target?.closest?.('[data-screen="colab"]');
  document.addEventListener('dragover',e=>{if(onColab(e)&&[...(e.dataTransfer?.types||[])].includes('Files'))e.preventDefault();});
  document.addEventListener('drop',e=>{if(!onColab(e))return;const f=e.dataTransfer?.files?.[0];if(!f)return;e.preventDefault();
   if(!/\.(zip|json)$/i.test(f.name)){say('Trascina lo ZIP scaricato da Colab (risultato_….zip).');return;}
   Promise.resolve(root.gopvImportSolverFile?.(f)).catch(err=>say('Importazione non riuscita: '+err.message));});
 }
 root.gopv96SetMode=k=>{if(!MODES[k])return;root.GOPVUI?.commit?.(D=>{D.scheduler_cfg=D.scheduler_cfg||{};D.scheduler_cfg.arresto_v96={...(D.scheduler_cfg.arresto_v96||{}),modalita:k};});};
 root.gopv96TempoConsigliato=()=>root.GOPVUI?.commit?.(D=>{const c=D.scheduler_cfg=D.scheduler_cfg||{},s=c.solver_strategy=c.solver_strategy||{};
  if(Number(s.tempo_max_a_min??c.tempo_max_a_min??25)<TEMPO_GRANDE)s.tempo_max_a_min=c.tempo_max_a_min=TEMPO_GRANDE;
  if(mode(D).max_min)c.arresto_v96={...(c.arresto_v96||{}),modalita:'bilanciata'};});
 root.gopv96SetStallo=async()=>{const now=mode(cur()).stallo_min||5;const v=await root.GOPVDialog?.prompt('Minuti senza miglioramenti prima di fermare il calcolo (da 1 a 60)',{value:String(now),ok:'Salva'});const n=Math.round(Number(v));if(!v||!(n>=1&&n<=60))return;
  root.GOPVUI?.commit?.(D=>{D.scheduler_cfg.arresto_v96={...(D.scheduler_cfg.arresto_v96||{}),modalita:'personalizzata',stallo_min:n};});};
}
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
