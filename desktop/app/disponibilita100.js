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
 min_parte_spezzato:{def:'hard'},max_pausa_spezzato:{def:'hard'},no_spezzato_sotto_6h:{def:'hard'},max_ore_continue:{def:'hard'},domeniche_riposo:{def:'hard'},regole_pausa:{def:'soft'},max_spezzati_sett:{def:'soft'},
 parti_turno_con_pausa:{def:'soft'},max_giorni_consecutivi:{def:'soft'},presidio_target_curva:{def:'soft'},presidio_target_reparto:{def:'soft'},
 presidio_max_generale:{def:'soft'},cassa_max_ore_persona:{def:'soft'},fallback_reparto:{def:'soft'},cambi_reparto:{def:'soft'},equita_weekend:{def:'soft'},
 equita_spezzati:{def:'soft'},equita_chiusure:{def:'soft'},tipologie_settimana:{def:'soft'},ferie_malattia_permessi:{def:'hard'},
 indisponibilita:{def:'hard'},formazione_fuori_pv:{def:'hard'},stabilita_post_pubblicazione:{def:'soft'},turni_manual_locked:{def:'hard'},
 turni_manual_preferred:{def:'soft'},zucchetti_matricola:{def:'hard'}};
const ALIAS={hard:'hard',obbligatoria:'hard',obbligatorio:'hard',obbligo:'hard',true:'hard',on:'hard',si:'hard',
 soft:'soft',preferenziale:'soft',preferita:'soft',preferibile:'soft',
 off:'off',disattivata:'off',disattivato:'off',spenta:'off',false:'off',no:'off',none:'off'};
/** Nome della stessa regola nel vecchio config.vincoli (motore _v63_prepare_data, mapping). */
const ENGINE_NAME={presidio_min_generale:'presidio_min_gen',presidio_max_generale:'presidio_max_gen',presidio_min_reparto:'presidio_min_rep',
 presidio_target_reparto:'target_rep',cassa_min:'cassa'};
/** Dati certi: sempre obbligatori, come nel motore. D-408: il riposo tra due turni segue la pagina Regole (limiti408.js). */
const SAFETY=new Set(['indisponibilita','ferie_malattia_permessi','formazione_fuori_pv']);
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

// ---------------- controllo simultaneo di una fascia (audit coerenza simultanea 14/12, 98.6.0) ----------------
/* Una persona fa una sola cosa per volta. Per ogni quarto d'ora si cerca un'assegnazione persone -> richieste (flusso
 * massimo, Dinic, lo stesso algoritmo del controllo preventivo feasibility92) che soddisfi INSIEME presidio di vendita,
 * reparti, cassa, attività e chiavi. Compatibilità ammesse (le stesse del controllo finale week-audit83):
 *  - reparti «curva» e attività che contano nel presidio vendita sono parte del presidio generale (sotto-richieste);
 *  - reparti fuori curva, cassa e attività non di vendita sono richieste separate: la stessa persona non le copre insieme;
 *  - chi ha le chiavi conta nel presidio e può aprire/chiudere salvo che sia in un'attività con apertura_chiusura=false.
 * Il controllo per fascia è NECESSARIO, non sufficiente: dice che cosa è certamente impossibile in quel quarto d'ora; non
 * garantisce che esista un orario (ore di contratto, riposi, turni minimi li verifica il motore). */
function Flow(n){const g=Array.from({length:n},()=>[]);return{g,n,add(u,v,c){const a={v,c,r:null},b={v:u,c:0,r:a};a.r=b;g[u].push(a);g[v].push(b);return a;},
 max(s,t){let f=0;for(;;){const lvl=new Array(n).fill(-1);lvl[s]=0;const q=[s];for(let i=0;i<q.length;i++)for(const e of g[q[i]])if(e.c>0&&lvl[e.v]<0){lvl[e.v]=lvl[q[i]]+1;q.push(e.v);}
  if(lvl[t]<0)return f;const it=new Array(n).fill(0);const dfs=(u,p)=>{if(u===t)return p;for(;it[u]<g[u].length;it[u]++){const e=g[u][it[u]];if(e.c>0&&lvl[e.v]===lvl[u]+1){const d=dfs(e.v,Math.min(p,e.c));if(d>0){e.c-=d;e.r.c+=d;return d;}}}return 0;};
  for(let p;(p=dfs(s,Infinity))>0;)f+=p;}}};}
/** spec = {
 *   persone:[{id, gen:bool (conta nel presidio di vendita senza reparto), domande:[id], chiavi:bool, solo:id|null (obbligata)}],
 *   domande:[{id, need, negozio:bool (sotto-richiesta del presidio di vendita), chiavi_ok:bool (false = chi la fa non apre/chiude),
 *             prima:bool (servita per prima: attività obbligatorie)}],
 *   negozio: minimo del presidio di vendita (0 = nessuno), chiavi: persone con le chiavi richieste (0 = nessun controllo) }
 * Ritorna {ok, mancanti:{id:n, NEGOZIO:n}, chiavi:{need,have,impegnate:[id]}, uso:{persona:id|'NEGOZIO'|null},
 *   conflitti:[{domande:[id], persone:[id], mancanti:{id:n}}] (gruppi di richieste che si contendono le stesse persone;
 *   richieste dell'insieme − persone dell'insieme = persone mancanti), conflitto (unione), esatto:bool}. */
function slotFlow(spec){const P=spec.persone||[],Q=(spec.domande||[]).filter(d=>d&&d.need>0),idx=new Map(Q.map((d,i)=>[d.id,i]));
 const K=Math.max(0,Math.round(num(spec.chiavi,0))),storeNeed=Math.max(0,Math.round(num(spec.negozio,0)));
 const subNeed=Q.filter(d=>d.negozio).reduce((t,d)=>t+d.need,0),storeExtra=Math.max(0,storeNeed-subNeed);
 const run=(blockKeys)=>{const S=0,T=1,GEN=2,qi=i=>3+i,pi=k=>3+Q.length+k,fl=Flow(3+Q.length+P.length),qE=[],pE=[];
  Q.forEach((d,i)=>{qE.push(fl.add(qi(i),T,d.need));if(d.negozio)fl.add(qi(i),GEN,1e9);});
  const genE=fl.add(GEN,T,storeExtra);
  P.forEach((p,k)=>{fl.add(S,pi(k),1);const es={};const L=p.solo!=null&&idx.has(p.solo)?[p.solo]:(p.domande||[]);
   for(const id of L){const i=idx.get(id);if(i===undefined)continue;if(blockKeys&&blockKeys.has(p.id)&&Q[i].chiavi_ok===false)continue;es[id]=fl.add(pi(k),qi(i),1);}
   if(p.gen&&p.solo==null)es.NEGOZIO=fl.add(pi(k),GEN,1);pE.push(es);});
  const keep=[];if(Q.some(d=>d.prima)){Q.forEach((d,i)=>{if(!d.prima){keep.push([qE[i],qE[i].c]);qE[i].c=0;}});keep.push([genE,genE.c]);genE.c=0;}
  let got=keep.length?fl.max(S,T):0;for(const [e,c] of keep)e.c=c;got+=fl.max(S,T);
  // presidio di vendita: persone in vendita = sotto-richieste coperte + flusso nel nodo generale. Se una sotto-richiesta
  // (reparto curva, attività di vendita) resta scoperta manca anche al presidio: si dice per entrambe, la persona è una.
  const mancanti={};Q.forEach((d,i)=>{if(qE[i].c>0)mancanti[d.id]=qE[i].c;});
  // in vendita: chi è assegnato a una sotto-richiesta di vendita (anche oltre il suo minimo) o al presidio, più chi può
  // vendere ed è libero
  const sub=new Set(Q.filter(d=>d.negozio).map(d=>d.id));
  const served=P.filter((p,k)=>{const used=Object.entries(pE[k]).find(([,e])=>e.r.c>0);return used?(used[0]==='NEGOZIO'||sub.has(used[0])):(p.gen&&p.solo==null);}).length;
  if(storeNeed>served)mancanti.NEGOZIO=storeNeed-served;
  const uso={};P.forEach((p,k)=>{uso[p.id]=null;for(const [id,e] of Object.entries(pE[k]))if(e.r.c>0){uso[p.id]=id;break;}});
  // insieme in conflitto (Hall/König): dalle richieste scoperte, le persone che potrebbero coprirle, poi le richieste a cui
  // quelle persone sono già assegnate, fino a stabilità. Richieste dell'insieme > persone dell'insieme = mancanza certa.
  let conflitto=null,conflitti=[];if(Object.keys(mancanti).length){
   const close=start=>{const W=new Set([start]),N=new Set();let ch=true;
    while(ch){ch=false;if(W.has('NEGOZIO'))for(const d of Q)if(d.negozio&&!W.has(d.id)){W.add(d.id);ch=true;}
     P.forEach((p,k)=>{if(N.has(p.id))return;if(!Object.keys(pE[k]).some(id=>W.has(id)))return;N.add(p.id);ch=true;const u=uso[p.id];if(u&&!W.has(u))W.add(u);});}
    return {W,N};};
   // un insieme per richiesta scoperta; insiemi che condividono richieste o persone sono uniti (stesso conflitto)
   // presidio di vendita scoperto SOLO perché manca una sua sotto-richiesta (es. attività di vendita senza abilitati): non è
   // un conflitto a sé; si mostra nello stesso gruppo della sotto-richiesta (la persona mancante è una sola)
   const subMiss=Q.filter(d=>d.negozio).reduce((t,d)=>t+(mancanti[d.id]||0),0),derived=mancanti.NEGOZIO&&mancanti.NEGOZIO<=subMiss;
   let C=Object.keys(mancanti).filter(id=>!(derived&&id==='NEGOZIO')).map(close);for(let merged=true;merged;){merged=false;
    for(let i=0;i<C.length&&!merged;i++)for(let j=i+1;j<C.length&&!merged;j++){const x=C[i],y=C[j];
     if([...y.W].some(v=>x.W.has(v))||[...y.N].some(v=>x.N.has(v))){for(const v of y.W)x.W.add(v);for(const v of y.N)x.N.add(v);C.splice(j,1);merged=true;}}}
   conflitti=C.map(({W,N})=>({domande:Q.filter(d=>W.has(d.id)).map(d=>d.id).concat(W.has('NEGOZIO')?['NEGOZIO']:[]),persone:P.filter(p=>N.has(p.id)).map(p=>p.id),
    mancanti:Object.fromEntries(Object.entries(mancanti).filter(([id])=>W.has(id)||(id==='NEGOZIO'&&derived&&Q.some(d=>d.negozio&&mancanti[d.id]&&W.has(d.id))))),
    persone_mancanti:Object.entries(mancanti).filter(([id])=>W.has(id)&&id!=='NEGOZIO').reduce((t,[,m])=>t+m,0)+(W.has('NEGOZIO')?Math.max(0,(mancanti.NEGOZIO||0)-Q.filter(d=>d.negozio).reduce((t,d)=>t+(mancanti[d.id]||0),0)):0)}));
   conflitto={domande:[...new Set(conflitti.flatMap(c=>c.domande))],persone:[...new Set(conflitti.flatMap(c=>c.persone))]};}
  return {got,mancanti,uso,conflitto,conflitti};};
 const base=run(null);
 const out={ok:!Object.keys(base.mancanti).length,mancanti:base.mancanti,uso:base.uso,conflitto:base.conflitto,conflitti:base.conflitti,chiavi:null,esatto:true};
 if(K>0){const H=P.filter(p=>p.chiavi).map(p=>p.id);const inc=new Set(Q.filter(d=>d.chiavi_ok===false).map(d=>d.id));
  const freeH=H.filter(id=>!inc.has(base.uso[id]));let have=Math.min(K,freeH.length);
  if(have<K&&H.length>have){// si cerca un insieme di K titolari tenuti fuori dalle attività incompatibili senza perdere copertura
   const comb=(arr,k)=>{const R=[];const rec=(s,cur)=>{if(R.length>400)return;if(cur.length===k){R.push(cur.slice());return;}for(let i=s;i<arr.length;i++){cur.push(arr[i]);rec(i+1,cur);cur.pop();}};rec(0,[]);return R;};
   for(let j=Math.min(K,H.length);j>have;j--){const C=comb(H,j);if(C.length>400)out.esatto=false;if(C.some(c=>{const z=run(new Set(c));return z.got>=base.got&&Object.keys(z.mancanti).length<=Object.keys(base.mancanti).length;})){have=j;break;}}}
  out.chiavi={need:K,have,titolari:H,impegnate:H.filter(id=>inc.has(base.uso[id]))};if(have<K)out.ok=false;}
 return out;}

return {slotFlow,Flow,DAYS,RULES,ruleMode,ruleNeed,severity,status,classify,rangesOf,merge,overlap,permitMinutes,eventOn,dayInfo,freeAt,freeMinutes,freeOver,pt};
});
