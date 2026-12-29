/* Curva degli ingressi, obiettivi per fascia e Money Time — fonte unica (v96, D-100…D-106).
 *
 * Problema del collaudo reale v95 (BUG-100): senza budget (FTE budget = 0) GOPV86UI.softTargets() restituiva null e il file
 * per Colab conteneva solo il presidio minimo: il motore riceveva «3 persone» come obiettivo commerciale in ogni fascia
 * e distribuiva le ore senza guardare gli ingressi.
 *
 * Regola nuova (D-100): l'obiettivo automatico per fascia è il PRESIDIO STIMATO SULLA DISPONIBILITÀ EFFETTIVA:
 *   ore realmente disponibili delle persone che contano nel presidio commerciale (contratto − ferie/assenze)
 *   → distribuite sulle fasce aperte in proporzione agli ingressi, partendo dal minimo di ogni fascia
 *   → con il limite delle persone fisicamente disponibili in quella fascia e delle ore di ciascuno (flusso massimo GOPV86.staffed)
 *   → arrotondate a persone giorno per giorno senza perdere ore (resti più grandi).
 * Il budget non serve più per avere una distribuzione coerente: se c'è, resta un riferimento (Presidio a budget, Fabbisogno teorico).
 *
 * Livelli per fascia (persone, mai FTE):
 *   theory    fabbisogno teorico ideale: ore di riferimento (budget, altrimenti disponibili) sugli ingressi senza limite di persone
 *   budget    presidio a budget: ore budget sugli ingressi con il limite delle persone presenti (null senza budget)
 *   estimate  presidio stimato sulla disponibilità effettiva (decimale)
 *   minimum   presidio minimo obbligatorio
 *   auto      obiettivo automatico (estimate arrotondato, mai sotto il minimo)
 *   manual    obiettivo impostato a mano (scheduler_cfg.presidio_bdg, per settimana) con la sua origine
 *   sent      obiettivo inviato a Colab = manuale se presente, altrimenti automatico; mai sotto il minimo
 *   planned   presidio pianificato dai turni (persone del presidio commerciale, pause escluse)
 *
 * Money Time (D-102): una sola regola per vista giorno, vista settimana, file Colab e motore: moneyTime().
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const isWE=d=>d==='SAB'||d==='DOM';
const pad=n=>String(n).padStart(2,'0');
const fmtN=(v,d=0)=>v==null||!Number.isFinite(+v)?'—':(+v).toLocaleString('it-IT',{minimumFractionDigits:0,maximumFractionDigits:d});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const META='_v100';
// Stato del programma: D è una variabile globale lessicale di index.html (non una proprietà di window).
const st=()=>{try{return D;}catch(_){return root.D;}};

// ───────────────────────── Money Time ─────────────────────────
const MT_SOURCES={auto:'automatica',manuale:'impostata dal direttore',settimana:'eccezione della settimana'};
// v330 (D-334): Money Time per giorno dal calendario annuale (periodo, settimana, giorno). Senza calendario: invariato.
function calCfg(D){try{const C=root.GOPVCal;if(!C||!D)return null;return C.patchConfig(D,D.scheduler_cfg||{});}catch(_){return null;}}
function mtConfig(D){const c=D?.scheduler_cfg?.money_time_v100||{};
 const n=(v,d)=>{v=Number(v);return Number.isFinite(v)&&v>=1&&v<=100?v:d;};
 const soglia=n(c.soglia,80),mode=['auto','manuale','misto'].includes(c.mode)?c.mode:'auto';
 const giorni={};const cc=calCfg(D)?.money_time_gg_v330;
 if(cc)for(const [g,x] of Object.entries(cc)){const s=n(x.soglia,soglia);giorni[g]={mode:['auto','manuale','misto'].includes(x.mode)?x.mode:mode,soglia:s,soglia_weekend:n(x.soglia_weekend,x.soglia!=null?s:n(c.soglia_weekend,soglia))};}
 return {mode,soglia,soglia_weekend:n(c.soglia_weekend,soglia),
  criterio:c.criterio==='settimana'?'settimana':'giorno',manuale:c.manuale||{},settimane:c.settimane||{},giorni};}
/** rows: [{key:'LUN|10:00', day, hour, ingress (null = non inserito)}]. Ritorna {key:{on,auto,src,why,share}}.
 *  criterio «giorno»: soglia sul picco del giorno (regola storica, predefinita); «settimana»: soglia sul picco della settimana,
 *  così un picco modesto di un giorno debole non vale quanto il picco del sabato. */
function moneyTime(rows,cfg,week){cfg=cfg||mtConfig({});
 const peakDay={};let peakWeek=0;
 for(const r of rows)if(r.ingress>0){peakDay[r.day]=Math.max(peakDay[r.day]||0,r.ingress);peakWeek=Math.max(peakWeek,r.ingress);}
 const exc=(cfg.settimane||{})[week]||{},out={};
 for(const r of rows){
  const dc=cfg.giorni?.[r.day]||cfg,mode=dc.mode||cfg.mode;
  const soglia=isWE(r.day)?dc.soglia_weekend:dc.soglia,peak=cfg.criterio==='settimana'?peakWeek:(peakDay[r.day]||0);
  const share=peak>0&&r.ingress>0?r.ingress/peak*100:0,autoOn=peak>0&&r.ingress>0&&share>=soglia-1e-9;
  const base=r.ingress==null?'ingressi non inseriti':!(peak>0)?'nessun ingresso '+(cfg.criterio==='settimana'?'nella settimana':'nel giorno')
   :`${fmtN(r.ingress)} ingressi = ${fmtN(share)}% del picco ${cfg.criterio==='settimana'?'della settimana':'del giorno'} (${fmtN(peak)}); soglia ${fmtN(soglia)}%`;
  let on=autoOn,src='auto',why=base;
  const man=cfg.manuale?.[r.day]?.[r.hour];
  if(mode==='manuale'){on=man===true;src='manuale';why=on?'impostata dal direttore':'non impostata dal direttore (modalità manuale)';}
  else if(mode==='misto'&&typeof man==='boolean'&&man!==autoOn){on=man;src='manuale';why=(man?'aggiunta':'tolta')+' dal direttore · calcolo automatico: '+base;}
  const ex=exc?.[r.day]?.[r.hour];
  if(typeof ex==='boolean'){on=ex;src='settimana';why=(ex?'aggiunta':'tolta')+' solo per questa settimana · calcolo automatico: '+base;}
  out[r.key]={on,auto:autoOn,src,why,share};}
 return out;}

// ───────────────────────── Arrotondamento senza perdere ore ─────────────────────────
/** items [{key,day,value,duration,lo,hi}] → {key:intero}. Per ogni giorno conserva le ore-persona (resti più grandi),
 *  rispetta lo ≤ x ≤ hi (hi = persone disponibili, mai sotto il minimo).
 *  D-401: gli scarti dei giorni (fino a ±½ fascia ciascuno) si sommavano (fino a ±2,7 h la settimana): dopo il giorno si
 *  compensa sulla settimana, spostando di una persona le fasce con il resto più adatto, senza mai uscire dall'intero sotto o
 *  sopra il valore calcolato e con ogni giorno entro una fascia dal suo totale. */
function roundByDay(items){const out={},byDay={};
 for(const it of items)(byDay[it.day]??=[]).push(it);
 for(const list of Object.values(byDay)){
  const total=list.reduce((a,x)=>a+Math.max(0,x.value)*x.duration,0);
  for(const x of list){x.hiE=Math.max(x.lo,x.hi);out[x.key]=Math.min(x.hiE,Math.max(x.lo,Math.floor(x.value+1e-9)));}
  let left=total-list.reduce((a,x)=>a+out[x.key]*x.duration,0);
  const order=[...list].sort((a,b)=>((b.value-Math.floor(b.value+1e-9))-(a.value-Math.floor(a.value+1e-9)))||b.value-a.value);
  for(let pass=0;pass<3&&left>1e-6;pass++)for(const x of order){if(left<x.duration/2-1e-9)continue;if(out[x.key]>=x.hiE)continue;
   if(pass===0&&out[x.key]>x.value+1e-9)continue;out[x.key]++;left-=x.duration;}
 }
 const err=list=>list.reduce((a,x)=>a+(out[x.key]-Math.max(0,x.value))*x.duration,0);
 let e=err(items);const day=Object.fromEntries(Object.entries(byDay).map(([g,l])=>[g,err(l)]));
 while(Math.abs(e)>1e-6){const s=e>0?-1:1;let best=null;
  for(const x of items){const v=Math.max(0,x.value),n=out[x.key]+s;if(n<x.lo||n>x.hiE||Math.abs(n-v)>=1-1e-9)continue;
   if(Math.abs(e+s*x.duration)>=Math.abs(e)-1e-9)continue;const d=Math.abs(day[x.day]+s*x.duration);if(d>1+1e-9)continue;
   const c=Math.abs(n-v)-Math.abs(out[x.key]-v)+d*0.01;if(!best||c<best.c-1e-12)best={x,c};}
  if(!best)break;out[best.x.key]+=s;e+=s*best.x.duration;day[best.x.day]+=s*best.x.duration;}
 // D-404 (verifica 23/12): con fasce di durata diversa (apertura 9:15, chiusura 20:30) una fascia sola non basta a chiudere
 // lo scarto (es. 60' in più e 45' in meno = +15'): si spostano due fasce insieme, con gli stessi limiti di sopra.
 if(Math.abs(e)>1e-6&&new Set(items.map(x=>x.duration)).size>1){
  const moves=()=>{const L=[];for(const x of items)for(const s of [1,-1]){const v=Math.max(0,x.value),n=out[x.key]+s;if(n<x.lo||n>x.hiE||Math.abs(n-v)>=1-1e-9)continue;
   L.push({x,s,dt:s*x.duration,c:Math.abs(n-v)-Math.abs(out[x.key]-v)});}return L;};
  for(let pass=0;pass<4&&Math.abs(e)>1e-6;pass++){const L=moves();let best=null;
   for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.x===b.x)continue;const r=Math.abs(e+a.dt+b.dt);if(r>=Math.abs(e)-1e-9||best&&r>best.r+1e-9)continue;
    const same=a.x.day===b.x.day,da=Math.abs(day[a.x.day]+a.dt+(same?b.dt:0)),db=same?da:Math.abs(day[b.x.day]+b.dt);if(da>1+1e-9||db>1+1e-9)continue;
    const c=a.c+b.c+(da+db)*0.01;if(!best||r<best.r-1e-9||c<best.c-1e-12)best={a,b,r,c};}
   if(!best)break;for(const m of [best.a,best.b]){out[m.x.key]+=m.s;e+=m.dt;day[m.x.day]+=m.dt;}}}
 return out;}

// ───────────────────────── Obiettivi impostati a mano ─────────────────────────
const MANUAL_KIND={direttore:'impostato dal direttore',evento:'modificato per un evento o una promozione',settimana:'eccezione solo di questa settimana',
 giornaliero:'da «Obiettivi giornalieri»',storico:'impostato in una versione precedente (origine non registrata)'};
function metaOf(D){const p=D?.scheduler_cfg?.presidio_bdg;return p&&typeof p[META]==='object'&&p[META]?p[META]:{};}
/** Valori manuali presenti: {key:{value,kind,at,auto}}. Un valore senza registrazione è «storico». */
function manual(D){const p=D?.scheduler_cfg?.presidio_bdg||{},meta=metaOf(D),out={};
 for(const g of DAYS)for(const [h,v] of Object.entries(p[g]||{})){if(v===''||v==null)continue;const n=Number(v);if(!Number.isFinite(n))continue;
  const m=meta[g+'|'+h]||{};out[g+'|'+h]={value:n,kind:MANUAL_KIND[m.kind]?m.kind:'storico',at:m.at||null,auto:Number.isFinite(m.auto)?m.auto:null};}
 return out;}
function setManual(D,key,value,kind='direttore',auto=null){const c=D.scheduler_cfg=D.scheduler_cfg||{},p=c.presidio_bdg=c.presidio_bdg||{};
 const [g,h]=key.split('|');p[g]=p[g]||{};const meta=p[META]=p[META]&&typeof p[META]==='object'?p[META]:{};
 if(value===null||value===''){delete p[g][h];delete meta[key];return;}
 p[g][h]=value;meta[key]={kind:MANUAL_KIND[kind]?kind:'direttore',at:new Date().toISOString(),...(Number.isFinite(auto)?{auto}:{})};}
/** Ripristina il calcolo automatico: tutte le fasce (keys omesso), un giorno ('LUN') o un elenco di chiavi. */
function restoreAuto(D,keys){const p=D?.scheduler_cfg?.presidio_bdg;if(!p)return 0;let n=0;const meta=p[META]||{};
 const match=k=>!keys||(Array.isArray(keys)?keys.includes(k):k.startsWith(keys+'|'));
 for(const g of DAYS)for(const h of Object.keys(p[g]||{})){const k=g+'|'+h;if(match(k)){delete p[g][h];delete meta[k];n++;}}
 return n;}
/** Registra l'origine dei valori appena scritti da un comando (es. «Obiettivi giornalieri → Applica»). */
function tagDay(D,g,kind,autoMap){const p=D?.scheduler_cfg?.presidio_bdg;if(!p)return;const meta=p[META]=p[META]&&typeof p[META]==='object'?p[META]:{};
 for(const h of Object.keys(p[g]||{}))meta[g+'|'+h]={kind,at:new Date().toISOString(),...(Number.isFinite(autoMap?.[g+'|'+h])?{auto:autoMap[g+'|'+h]}:{})};}

// ───────────────────────── Calcolo (programma) ─────────────────────────
function upper(s){return String(s||'').trim().toUpperCase();}
function followsCurve(gdef){if(!gdef)return true;if(gdef.escludi)return false;
 if('segue_curva_ingressi' in gdef)return gdef.segue_curva_ingressi!==false;if('conta_curva_ingressi' in gdef)return gdef.conta_curva_ingressi!==false;
 return !['solo_presidio','presidio','minimo'].includes(String(gdef.logica_copertura||'').trim().toLowerCase());}
/** Persone che contano nel presidio commerciale (stessa regola del motore _group_counts_curve sul reparto di appartenenza). */
function curvePeople(D){const gd=Object.fromEntries((D.gruppi_presidio||[]).map(g=>[upper(g.nome),g]));
 return n=>followsCurve(gd[upper(D.turni_db?.[n]?.gruppo_presidio)]);}
const time=v=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||'').trim());return m?(+m[1])*60+(+m[2]):null;};
/** Presenza media nella fascia [a,b) delle sole persone indicate (pause escluse, una persona conta una volta). */
function plannedAt(D,g,a,b,ok){if(b<=a)return 0;const byId=new Map();
 for(const r of D.entries?.[g]||[]){if(!r?.dipendente||!ok(r.dipendente))continue;if(typeof root.tipoOre==='function'&&root.tipoOre(r)!=='effettive')continue;
  // EV-10: il tempo in attività esclusa dalla vendita (es. scarico) non è presidio pianificato
  let iv=[];for(let i=1;i<=4;i++){const s=time(r['e'+i]),e=time(r['u'+i]);if(s==null||e==null||e<=s)continue;iv.push({a:s,b:e});}
  if(r.attivita?.length&&root.GOPVRisorse)iv=root.GOPVRisorse.sellingIntervals(D,r,iv).map(([x,y])=>({a:x,b:y}));
  for(const {a:s,b:e} of iv){const f=Math.max(a,s),t=Math.min(b,e);if(t>f){if(!byId.has(r.dipendente))byId.set(r.dipendente,[]);byId.get(r.dipendente).push([f,t]);}}}
 let sum=0;for(const xs of byId.values()){let last=a;for(const [f,t] of xs.sort((x,y)=>x[0]-y[0])){sum+=Math.max(0,t-Math.max(f,last));last=Math.max(last,t);}}
 return sum/(b-a);}
function rowHours(r){try{return root.GOPVHours?root.GOPVHours.rowMinutes(r)/60:0;}catch(_){return 0;}}

/** Modello completo della settimana (solo nel programma: usa le funzioni della Produttività). Memorizzato per firma dei dati. */
let cache={sig:null,val:null};
function sig(D){return JSON.stringify([D.ripartizione_v388?.[D.week_start],D.attivita_v100,D.produttivita?.giorni,D.calendario_v330,D.week_status_by_week?.[D.week_start],D.week_start,D.entries,D.turni_db,D.gruppi_presidio,D.produttivita?.curva_ingressi,D.produttivita?.fte_bdg,D.produttivita?.fte_cons,D.produttivita?._fteConsMode85,D.produttivita?.ferie_ore_sett,D.produttivita?.strao_bdg,D.produttivita?.annual86?.years,D.scheduler_cfg,D.ferie_annuali,D.calendario,D.ore_full_time]);}
function compute(D){D=D||st();const s=sig(D);if(cache.sig===s)return cache.val;
 const with_=typeof root._prod85With==='function'?root._prod85With:(f=>f());
 const val=with_(()=>build(D));cache={sig:s,val};return val;}
/** Turni già scritti che il file per Colab blocca (stessa regola di _schExportJSON: «lock» esplicito, oppure
 * modalità «completa_blocca» per i dipendenti flessibili con turno scritto a mano). Chi ha un turno bloccato
 * quel giorno conta in una fascia solo se il turno la copre: l'obiettivo non chiede persone che non possono esserci
 * (stesso limite di «Crea l’orario»). */
function fixedFilter(D){
 let cfg={};try{cfg=(root.GOPVWeekAudit?.effectiveConfig?.(D,root._schCfg())||root._schCfg?.())||{};}catch(_){cfg=D.scheduler_cfg||{};}
 const mode=cfg.export_mode||(cfg.manual_export_lock_existing!==false?'completa_blocca':'libero');
 const autoLock=mode==='completa_blocca'&&cfg.manual_export_lock_existing!==false,memo=new Map();
 const segs=r=>[1,2,3,4].map(i=>[time(r['e'+i]),time(r['u'+i])]).filter(([a,b])=>a!=null&&b!=null&&b>a);
 const lockedSegs=(n,d)=>{const k=n+'|'+d;if(memo.has(k))return memo.get(k);
  const db=(D.turni_db||{})[n]||{};let out=null;
  for(const r of (D.entries?.[d]||[])){if(r.dipendente!==n)continue;const sm=r.solver_mode||'auto',sg=segs(r);if(!sg.length||(r.causale||'').trim())continue;
   const lock=sm==='locked'||(sm!=='preferred'&&db.fless===true&&autoLock&&r.generated_by_solver!==true);
   if(lock)(out=out||[]).push(...sg);}
  memo.set(k,out);return out;};
 return (n,d,h,dur)=>{const sg=lockedSegs(n,d);if(!sg)return true;const a=time(h);if(a==null)return true;
  const o=root.GOPV86UI?.open?.(d),st=Math.max(a,o?.[0]??a),en=Math.min(a+60,o?.[1]??a+60);
  let cur=st;for(const [x,y] of sg.slice().sort((p,q)=>p[0]-q[0])){if(x<=cur&&y>cur)cur=y;if(cur>=en)return true;}return false;};
}
// ───────────── D-447 (Marco 28/12): «quanti soldi a budget dobbiamo fare quel giorno… in base a quello la curva degli ingressi» ─────────────
/** Valori tra lo e hi, proporzionali a w, con somma = tot (chi sta sotto lo sale a lo, chi supera hi scende a hi). */
function proporzione(items,tot){const v=(x,k)=>Math.min(x.hi,Math.max(x.lo,k*x.w)),sum=k=>items.reduce((a,x)=>a+v(x,k),0);
 const W=items.reduce((a,x)=>a+x.w,0);if(!(W>0))items=items.map(x=>({...x,w:x.n||1}));
 let a=0,b=1;for(let i=0;i<200&&sum(b)<tot-1e-9;i++)b*=2;for(let i=0;i<100;i++){const m=(a+b)/2;if(sum(m)<tot)a=m;else b=m;}
 const out=items.map(x=>v(x,b));let left=tot-out.reduce((s,x)=>s+x,0);// restano ore solo se le fasce con peso sono piene: vanno dove c'è posto
 for(let i=0;i<out.length&&left>1e-9;i++){const q=Math.min(left,items[i].hi-out[i]);if(q>0){out[i]+=q;left-=q;}}
 return out;}
/** Ore del giorno in proporzione ai ricavi a budget, poi dentro il giorno alla curva degli ingressi. Il presidio minimo è solo la
 *  soglia sotto cui non si scende (prima le sue ore si toglievano dal totale e il budget divideva solo il resto: il fine settimana
 *  perdeva ore a favore dei giorni deboli). Stessa forma del risultato di GOPV85.allocate; null = i minimi da soli superano le ore. */
function allocaBudget(slots,hours,min,share){const lo=s=>Math.min(s.cap,s.minimum??min)*s.duration,hi=s=>s.cap*s.duration,obs=slots.filter(s=>s.weight!=null),mean=obs.length?obs.reduce((a,s)=>a+s.weight,0)/obs.length:1;
 const G=[...new Set(slots.map(s=>s.day))].map(g=>{const S=slots.filter(s=>s.day===g);return {g,S,w:share[g]||0,lo:S.reduce((a,s)=>a+lo(s),0),hi:S.reduce((a,s)=>a+hi(s),0),n:S.length};});
 const floor=G.reduce((a,x)=>a+x.lo,0);if(!(hours>0)||floor>hours+1e-9)return null;
 const T=proporzione(G,Math.min(hours,G.reduce((a,x)=>a+x.hi,0))),values={};let distributed=0;
 G.forEach((x,i)=>{const H=proporzione(x.S.map(s=>({w:Math.max(0,s.weight??mean),lo:lo(s),hi:hi(s),n:s.duration})),T[i]);x.S.forEach((s,j)=>{values[s.key]=H[j]/s.duration;distributed+=H[j];});});
 return {values,distributed,missing:slots.filter(s=>s.weight==null).length,minimumShort:slots.filter(s=>values[s.key]+1e-8<(s.minimum??min)).length};}
// ───────────── D-388 (Marco 20/12): come si dividono tra i giorni le ore che restano dopo le regole ─────────────
// Ordine: 1) regole (minimi per fascia, attività a orario tolte nella loro fascia, persone presenti) 2) le ore restanti si
// dividono tra i giorni col criterio scelto 3) dentro il giorno seguono la curva media degli ingressi (e le % per fascia).
// Con 'ricavi' (D-447) è tutto il giorno, non solo le ore che restano, a seguire il budget: i minimi fanno da soglia.
// Criteri: 'ingressi' (quota ingressi della settimana, come prima: predefinito) · 'ricavi' (quota dei ricavi a budget del
// giorno: ufficiali del Calendario, altrimenti stimati, altrimenti Budget e ingressi) · 'manuale' (% scritte dal direttore).
// Generale in scheduler_cfg.ripartizione_giorni; per la singola settimana in D.ripartizione_v388[lunedì] = {mode, pct}.
const RIP=['ingressi','ricavi','manuale'],RIP_LABEL={ingressi:'Ingressi della settimana',ricavi:'Ricavi a budget, poi curva ingressi',manuale:'Manuale (% per giorno)'};
function ripGeneral(D){const v=D?.scheduler_cfg?.ripartizione_giorni;if(RIP.includes(v))return v;
 // D-449 (Marco 29/12: «in base al budget le ore della settimana vengono suddivise per le varie giornate»): senza una scelta scritta
 // vale il budget quando la settimana ce l'ha, altrimenti gli ingressi.
 return conBudget(D)?'ricavi':'ingressi';}
function conBudget(D){try{const wb=root.GOPVCal?.weekBudget?.(D);if(wb&&wb.days.some(d=>Number(d.v)>0))return true;}catch(_){}
 return (D?.produttivita?.giorni||[]).some(x=>{const v=x?.ricavi_bdg,n=typeof v==='number'?v:Number(String(v??'').replace(/\./g,'').replace(',','.'));return Number.isFinite(n)&&n>0;});}
function ripWeek(D,week){week=week||D?.week_start;const w=D?.ripartizione_v388?.[week];
 return {mode:RIP.includes(w?.mode)?w.mode:ripGeneral(D),own:RIP.includes(w?.mode),pct:w?.pct&&typeof w.pct==='object'?{...w.pct}:null,week};}
/** Imposta il criterio della settimana (mode null = torna al generale). pct solo per 'manuale': {LUN:…} ≥ 0, normalizzate al 100%. */
function setRipWeek(D,week,mode,pct){week=week||D.week_start;if(mode!=null&&!RIP.includes(mode))throw new Error('Criterio di ripartizione non valido.');
 const s=D.ripartizione_v388=D.ripartizione_v388&&typeof D.ripartizione_v388==='object'?D.ripartizione_v388:{};
 if(mode==null){delete s[week];return null;}
 const rec={mode};if(mode==='manuale'){const p={};for(const g of DAYS){const raw=pct?.[g];if(raw===''||raw==null)continue;const n=Number(String(raw).replace(',','.').replace('%',''));
   if(!Number.isFinite(n)||n<0||n>100)throw new Error(`${g}: percentuale tra 0 e 100.`);p[g]=n;}
  const tot=Object.values(p).reduce((a,b)=>a+b,0);if(pct&&!(tot>0))throw new Error('Scrivi almeno una percentuale maggiore di 0.');rec.pct=tot>0?p:(s[week]?.pct||null);}
 else if(s[week]?.pct)rec.pct=s[week].pct;// le % manuali restano se si torna a «manuale»
 if(mode===ripGeneral(D)&&!rec.pct){delete s[week];return null;}
 s[week]=rec;return rec;}
/** Quote dei giorni secondo il criterio: {mode, src, fallback, share:{g:0..1}, valori:{g:€|%}} o null se 'ingressi'. */
function ripShares(D,open){const r=ripWeek(D);if(r.mode==='ingressi')return {mode:'ingressi',share:null};
 const openDays=DAYS.filter(g=>open(g));let val={},src='';
 if(r.mode==='manuale'){if(r.pct)for(const g of openDays)val[g]=Math.max(0,Number(r.pct[g])||0);src='manuale';}
 else{try{const wb=root.GOPVCal?.weekBudget?.(D);if(wb&&wb.days.some(d=>d.v!=null)){wb.days.forEach((d,i)=>{if(openDays.includes(DAYS[i]))val[DAYS[i]]=Math.max(0,Number(d.v)||0);});src=wb.days.every(d=>d.chiuso||d.tipo==='ufficiale')?'calendario':'calendario_stimato';}}catch(_){}
  if(!src){const gg=D.produttivita?.giorni||[];const num=x=>{const n=typeof x==='number'?x:Number(String(x??'').replace(/\./g,'').replace(',','.'));return Number.isFinite(n)?n:0;};// un numero già salvato (16803.14) non va riletto come «16.803,14»: con importi tondi e non tondi insieme falsava le quote
   if(gg.some(x=>num(x?.ricavi_bdg)>0)){for(const g of openDays)val[g]=Math.max(0,num(gg[DAYS.indexOf(g)]?.ricavi_bdg));src='produttivita';}}}
 const tot=Object.values(val).reduce((a,b)=>a+b,0);
 if(!(tot>0))return {mode:r.mode,share:null,fallback:true,src:r.mode==='manuale'?'manuale':'nessun_budget'};
 return {mode:r.mode,src,share:Object.fromEntries(openDays.map(g=>[g,(val[g]||0)/tot])),valori:val};}
/** Ripesa le fasce: la quota del giorno diventa quella del criterio, la forma dentro il giorno resta quella degli ingressi. */
function reweight(slots,share){if(!share)return slots;const obs=slots.filter(s=>s.weight!=null),mean=obs.length?obs.reduce((a,s)=>a+s.weight,0)/obs.length:1;
 const w=s=>Math.max(0,s.weight??mean),tot=slots.reduce((a,s)=>a+w(s),0)||1,byDay={},nDay={};
 for(const s of slots){byDay[s.day]=(byDay[s.day]||0)+w(s);nDay[s.day]=(nDay[s.day]||0)+s.duration;}
 return slots.map(s=>{const q=share[s.day]||0;const nw=q<=0?0:byDay[s.day]>0?w(s)/byDay[s.day]*q*tot:q*tot*s.duration/nDay[s.day];return {...s,weight:nw};});}
/** Attività a orario fisso (non di vendita): le persone impegnate non sono in vendita in quelle fasce → meno persone presenti. */
function activityCut(D){const R=root.GOPVRisorse;const cut={};if(!R?.occurrences||!R.hasActivities?.(D))return cut;
 let occ=[];try{occ=R.occurrences(D,D.week_start,R.openFromCfg(D));}catch(_){return cut;}
 for(const o of occ){if(!o.giorno||o.def?.presidio_vendita===true||(R.needsPeople&&R.needsPeople(o.def||{})))continue;
  const bands=o.modalita==='fissa'?[{a:o.da,b:o.a,n:o.persone_min}]:o.modalita==='matrice'&&o.tipo==='fabbisogno'?(o.fasce||[]).map(f=>({a:f.a,b:f.b,n:f.min})):[];
  for(const f of bands){if(!(f.b>f.a)||!(f.n>0))continue;for(let h=Math.floor(f.a/60);h<Math.ceil(f.b/60);h++){const ov=Math.min(f.b,h*60+60)-Math.max(f.a,h*60);if(ov<=0)continue;
   const k=o.giorno+'|'+pad(h)+':00';cut[k]=Math.max(cut[k]||0,0)+f.n*ov/60;}}}
 return cut;}
function build(D){
 const P=root.GOPV86UI,A=root.GOPV86,R=root.GOPV85;
 const risk=P.riskSummary(),minOf=risk.minimum,curve=curvePeople(D),open=g=>P.open(g);
 const budgetsAll=root._prod86Budgets(),budgets=Object.fromEntries(Object.entries(budgetsAll).filter(([n])=>curve(n)));
 // EV-11: lo stimato usa la disponibilità commerciale (ore meno attività escluse dalla vendita), in proporzione per persona.
 // La produttività aziendale (ricavi / ore lavorate, confronto Power BI) NON cambia: qui cambia solo la curva dello stimato.
 {const opH=(root.GOPVRisorse?.operativeMin(D)||0)/60,tot=Object.values(budgets).reduce((a,b)=>a+b,0);if(opH>0&&tot>0){const k=Math.max(0,(tot-opH)/tot);for(const n of Object.keys(budgets))budgets[n]*=k;}}
 const lockedOk=fixedFilter(D);
 const cut=activityCut(D);
 const slots0=root._prod85Slots().map(s=>{const [d0,h0]=s.key.split('|');const people=s.people.filter(n=>curve(n)&&lockedOk(n,d0,h0,s.duration));const [day,hour]=s.key.split('|');
  const busy=Math.max(0,Math.ceil((cut[s.key]||0)-0.01));return {...s,day,hour,people,cap:Math.max(0,people.length-busy),busy,minimum:minOf(s)};});
 // D-388: le ore restanti tra i giorni secondo il criterio scelto (ingressi = come prima); slots0 tiene gli ingressi veri
 const rip=ripShares(D,open),slots=reweight(slots0,rip.share),ingOf=Object.fromEntries(slots0.map(s=>[s.key,s.weight]));
 const hours=Object.values(budgets).reduce((a,b)=>a+b,0),min=root._prod85Min();
 // P2-2 (D-342): lo stimato rispetta anche le ore massime al giorno di ciascuno (prima poteva chiedere più del massimo ottenibile)
 const maxDayH=Math.max(1,Number(D.scheduler_cfg?.max_turno_h)||8);
 const alloca=(S,H)=>(rip.mode==='ricavi'&&rip.share&&allocaBudget(S,H,min,rip.share))||R.allocate(S,H,min);// D-447
 const base=alloca(slots,hours),est=A.staffed(slots,budgets,{...base,requested:hours},maxDayH);
 const bdgH=Math.max(0,Number(root.calcOreDispo())||0),hasBudget=bdgH>0;
 const refH=hasBudget?bdgH:hours,theory=alloca(slots.map(s=>({...s,cap:Math.max(s.minimum,refH/s.duration)})),refH);
 const bdg=hasBudget?alloca(slots,bdgH):null;
 const auto=roundByDay(slots.map(s=>({key:s.key,day:s.day,value:est.values[s.key]||0,duration:s.duration,lo:s.minimum,hi:Math.max(s.minimum,s.cap)})));
 const man=manual(D),mtc=mtConfig(D),desMap=calCfg(D)?.presidio_des_gg_v330||{},desOf=g=>Number.isFinite(desMap[g])?desMap[g]:null;
 const mt=moneyTime(slots0.map(s=>({key:s.key,day:s.day,hour:s.hour,ingress:s.weight})),mtc,D.week_start);
 const rows=slots.map(s=>{const o=open(s.day)||[0,0],k=time(s.hour),a=Math.max(k,o[0]),b=Math.min(k+60,o[1]),m=man[s.key];
  // v330: presidio desiderato del calendario = obiettivo commerciale minimo della fascia, mai sopra le persone presenti
  const des=desOf(s.day),floor=des!=null?Math.min(des,Math.max(s.minimum,s.cap)):null,autoV=floor!=null?Math.max(auto[s.key],floor):auto[s.key];
  const sent=m?Math.max(m.value,s.minimum):autoV;
  return {key:s.key,day:s.day,gi:s.gi,hour:s.hour,from:pad(Math.floor(a/60))+':'+pad(a%60),to:pad(Math.floor(b/60))+':'+pad(b%60),duration:s.duration,
   ingress:ingOf[s.key],weight:s.weight,busy:s.busy||0,minimum:s.minimum,cap:s.cap,max:s.cap,theory:theory.values[s.key]??0,budget:bdg?bdg.values[s.key]??0:null,estimate:est.values[s.key]||0,
   auto:autoV,desired:floor,manual:m||null,stale:!!(m&&m.auto!=null&&m.auto!==autoV),sent,source:m?'manuale':'automatico',
   moneyTime:!!mt[s.key]?.on,mt:mt[s.key],planned:plannedAt(D,s.day,a,b,n=>curve(n)&&root._isDipPresidioAttivo(n))};});
 // Riepilogo ore (persone fisiche → ore; FTE solo come informazione)
 const names=Object.keys(D.turni_db||{}).filter(n=>{const p=D.turni_db[n];return p&&p.attivo!==false&&p.inattivo!==true;});
 const contract=n=>Math.max(0,Number(A.contractHours?A.contractHours(D.turni_db[n]):D.turni_db[n]?.fte)||0);
 const presidio=names.filter(n=>root._isDipPresidioAttivo(n)),excluded=names.filter(n=>!root._isDipPresidioAttivo(n)),nonCurve=presidio.filter(n=>!curve(n));
 const manualRows=DAYS.flatMap(g=>(D.entries?.[g]||[]).filter(r=>r?.dipendente&&curve(r.dipendente)&&root._isDipPresidioAttivo(r.dipendente)&&['locked','preferred'].includes(r.solver_mode)&&rowHours(r)>0));
 const sum=(xs,f)=>xs.reduce((a,x)=>a+f(x),0);
 const dayOf=(g,f)=>sum(rows.filter(r=>r.day===g),r=>f(r)*r.duration);
 const minHours=sum(rows,r=>r.minimum*r.duration),distributed=est.distributed||0;
 // P2-2 (D-342): massimo ottenibile. Per fascia = persone fisicamente presenti (cap). Per giorno = min(somma delle fasce,
 // somma per persona di min(ore massime al giorno, ore della settimana)). Non tiene conto di riposi e preferenze.
 const ottenibili=g=>{const xs=slots.filter(s=>s.day===g);if(!xs.length)return 0;
  const ppl=new Set(xs.flatMap(s=>s.people));return Math.min(sum(xs,s=>s.cap*s.duration),sum([...ppl],n=>Math.min(maxDayH,budgets[n]||0)));};
 const summary={
  contrattuali:sum(names,contract),esclusi_presidio:sum(excluded,contract),persone_escluse:excluded.length,
  reparti_non_commerciali:sum(nonCurve,n=>budgetsAll[n]||0),persone_non_commerciali:nonCurve.length,
  assenze:sum(presidio.filter(curve),n=>Math.max(0,contract(n)-(budgetsAll[n]??contract(n)))),
  disponibili:hours,persone:Object.keys(budgets).length,manuali:sum(manualRows,rowHours),
  residue:Math.max(0,hours-sum(manualRows,rowHours)),minimi:minHours,distribuite:distributed,non_distribuibili:Math.max(0,hours-distributed),
  budget:hasBudget?bdgH:null,fonte_teorico:hasBudget?'budget':'disponibilità',
  per_giorno:Object.fromEntries(DAYS.map(g=>[g,{ingressi:sum(rows.filter(r=>r.day===g&&r.ingress>0),r=>r.ingress),stimate:dayOf(g,r=>r.estimate),obiettivo:dayOf(g,r=>r.sent),minimo:dayOf(g,r=>r.minimum),pianificate:dayOf(g,r=>r.planned),ottenibili:ottenibili(g),aperto:!!open(g)}])),
  fasce_mt:rows.filter(r=>r.moneyTime).length,fasce:rows.length,fasce_manuali:rows.filter(r=>r.manual).length};
 summary.scostamento=decompose(rows);
 summary.ripartizione={mode:rip.mode,src:rip.src||'ingressi',fallback:!!rip.fallback,share:rip.share||null,valori:rip.valori||null,attivita_fasce:Object.keys(cut).length};
 return {rows,summary,issues:issues(rows,summary),mt:mtc,hasBudget};}

/** P2-1 (D-346): scostamento tra quota ore e quota ingressi per giorno, scomposto per causa (punti percentuali, somma esatta):
 *  minimi     = quota del fabbisogno teorico (con i minimi) − quota ingressi
 *  persone    = quota del presidio stimato (persone presenti, ore e massimo al giorno) − quota teorica
 *  manuali    = quota dell'obiettivo inviato (manuali, desiderato del calendario, arrotondamento) − quota stimata
 *  calcolo    = quota pianificata (turni) − quota obiettivo  → scostamento finale = somma delle quattro voci */
function decompose(rows){const tot=f=>rows.reduce((a,r)=>a+(f(r)||0)*r.duration,0),inT=rows.reduce((a,r)=>a+(r.ingress>0?r.ingress:0),0);
 const T={th:tot(r=>r.theory),es:tot(r=>r.estimate),se:tot(r=>r.sent),pl:tot(r=>r.planned)};if(!inT||!T.se)return null;
 const q=(g,f,t)=>t>0?rows.filter(r=>r.day===g).reduce((a,r)=>a+(f(r)||0)*r.duration,0)/t*100:0;
 const out={};for(const g of DAYS){if(!rows.some(r=>r.day===g))continue;
  const qi=rows.filter(r=>r.day===g).reduce((a,r)=>a+(r.ingress>0?r.ingress:0),0)/inT*100,qt=q(g,r=>r.theory,T.th),qe=q(g,r=>r.estimate,T.es),qs=q(g,r=>r.sent,T.se),qp=T.pl>0?q(g,r=>r.planned,T.pl):null;
  out[g]={quota_ingressi:qi,minimi:qt-qi,persone:qe-qt,manuali:qs-qe,obiettivo:qs-qi,calcolo:qp==null?null:qp-qs,finale:qp==null?null:qp-qi,ore_per_punto:T.se/100};}
 return out;}
/** Criticità sugli obiettivi (prima del file per Colab). */
function issues(rows,s){const out=[],withIn=rows.filter(r=>r.ingress>0);
 const significant=rows.some(r=>r.sent>r.minimum);
 if(withIn.length&&!significant){
  out.push({code:'NESSUN_OBIETTIVO',level:'bad',text:s.disponibili<=s.minimi+1e-6
   ?`Ci sono gli ingressi ma le ore disponibili (${fmtN(s.disponibili,1)} h) bastano solo per i minimi (${fmtN(s.minimi,1)} h): l’orario non potrà seguire il traffico.`
   :`Ci sono gli ingressi ma gli obiettivi inviati a Colab coincidono con i minimi: il calcolo non seguirebbe il traffico.`,
   fix:s.disponibili>s.minimi+1e-6?'auto':null});}
 const missing=rows.filter(r=>r.ingress==null).length;
 if(missing)out.push({code:'INGRESSI_MANCANTI',level:'warn',text:`${missing} fasce aperte senza ingressi inseriti: per queste fasce si usa la media delle fasce compilate.`});
 const hist=rows.filter(r=>r.manual?.kind==='storico').length;
 if(hist)out.push({code:'MANUALI_STORICI',level:'warn',text:`${hist} fasce hanno un obiettivo scritto a mano in passato, senza origine registrata: non si aggiorna da solo quando cambiano ingressi o persone.`,fix:'auto'});
 const stale=rows.filter(r=>r.stale);
 if(stale.length)out.push({code:'MANUALI_SUPERATI',level:'warn',text:`${stale.length} obiettivi manuali sono stati impostati con dati diversi da quelli attuali (es. ${stale[0].day} ${stale[0].hour}: automatico allora ${stale[0].manual.auto}, oggi ${stale[0].auto}).`,fix:'auto'});
 if(s.non_distribuibili>0.5)out.push({code:'NON_DISTRIBUIBILI',level:'warn',text:`${fmtN(s.non_distribuibili,1)} h non distribuibili sulle fasce aperte per il limite delle persone disponibili (fasce in cui non c'è nessuno libero).`});
 const over=DAYS.filter(g=>{const x=s.per_giorno?.[g];return x&&x.aperto&&x.obiettivo>x.ottenibili+0.5;});
 if(over.length){const g=over[0],x=s.per_giorno[g];out.push({code:'OBIETTIVO_OLTRE_OTTENIBILE',level:'warn',text:`${over.length} giorni chiedono più ore di quante se ne possano ottenere con le persone presenti e le ore massime al giorno (es. ${g}: obiettivo ${fmtN(x.obiettivo,1)} h, massimo ottenibile ${fmtN(x.ottenibili,1)} h). La differenza resterà scoperta: non è un errore del calcolo.`});}
 const imp=rows.filter(r=>r.minimum>r.cap);
 if(imp.length)out.push({code:'MINIMO_IMPOSSIBILE',level:'bad',text:`${imp.length} fasce con minimo superiore alle persone disponibili (es. ${imp[0].day} ${imp[0].hour}: ${imp[0].minimum} richiesti, ${imp[0].cap} disponibili).`});
 return out;}

// ───────────────────────── Fotografia prima del calcolo e confronto ─────────────────────────
const SNAP_MAX=30;
function snapshot(D,payload){try{const m=compute(D),id=String(payload?.solver_input_id||'');if(!id)return null;
  const store=D.curve_snapshots_v100=D.curve_snapshots_v100&&typeof D.curve_snapshots_v100==='object'?D.curve_snapshots_v100:{};
  if(store[id])return store[id];// il riferimento iniziale non si sovrascrive mai
  store[id]={id,week:payload.week_start||D.week_start||'',at:new Date().toISOString(),mt_mode:m.mt.mode,
   rows:m.rows.map(r=>({k:r.key,f:r.from,t:r.to,d:r.duration,i:r.ingress,min:r.minimum,th:+r.theory.toFixed(3),b:r.budget==null?null:+r.budget.toFixed(3),e:+r.estimate.toFixed(3),s:r.sent,c:r.cap,src:r.source==='manuale'?r.manual.kind:'auto',mt:r.moneyTime?1:0,p0:+r.planned.toFixed(3)})),
   summary:m.summary,generated:null};
  const ids=Object.keys(store).sort((a,b)=>String(store[a].at).localeCompare(String(store[b].at)));while(ids.length>SNAP_MAX)delete store[ids.shift()];
  return store[id];}catch(e){console.error('GOPV100 snapshot',e);return null;}}
/** Dopo l'importazione: presidio generato da Colab (prima di qualsiasi modifica manuale). */
function recordGenerated(D,id){const snap=D?.curve_snapshots_v100?.[id];if(!snap||snap.generated)return snap||null;
 const curve=curvePeople(D),ok=n=>curve(n)&&(typeof root._isDipPresidioAttivo!=='function'||root._isDipPresidioAttivo(n));
 snap.generated={};for(const r of snap.rows){const [g]=r.k.split('|');snap.generated[r.k]=+plannedAt(D,g,time(r.f),time(r.t),ok).toFixed(3);}
 snap.imported_at=new Date().toISOString();return snap;}
function latestSnapshot(D,week){const s=Object.values(D?.curve_snapshots_v100||{}).filter(x=>x.week===(week??D.week_start));
 return s.sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0]||null;}
/** Indicatori di confronto. rows: [{day,duration,ingress,target,estimate,minimum,mt,value}] dove value = presidio da valutare.
 *  Scoperture ed eccedenze sono sommate separatamente: un'eccedenza non compensa una scopertura in un'altra fascia. */
function indicators(rows){const sum=(xs,f)=>xs.reduce((a,x)=>a+f(x),0);
 const totIn=sum(rows,r=>r.ingress>0?r.ingress:0),totH=sum(rows,r=>r.value*r.duration);
 const significant=rows.some(r=>r.target>r.minimum);
 const cov=xs=>{const t=sum(xs,r=>r.target*r.duration);return t>0&&significant?sum(xs,r=>Math.min(r.value,r.target)*r.duration)/t*100:null;};
 const byDay=Object.fromEntries(DAYS.map(g=>{const xs=rows.filter(r=>r.day===g);if(!xs.length)return [g,null];
  const inn=sum(xs,r=>r.ingress>0?r.ingress:0),h=sum(xs,r=>r.value*r.duration);
  return [g,{ingressi:inn,ore:h,quota_ingressi:totIn>0?inn/totIn*100:null,quota_ore:totH>0?h/totH*100:null,
   scarto_pp:totIn>0&&totH>0?h/totH*100-inn/totIn*100:null,copertura:cov(xs),mancanti:sum(xs,r=>Math.max(0,r.target-r.value)*r.duration),
   eccedenti:sum(xs,r=>Math.max(0,r.value-r.target)*r.duration)}];}));
 const mts=rows.filter(r=>r.mt);
 return {ore:totH,copertura_obiettivo:cov(rows),copertura_mt:mts.length?cov(mts):null,obiettivo_significativo:significant,
  sotto_minimo:rows.filter(r=>r.value+1e-6<r.minimum).length,sotto_obiettivo:rows.filter(r=>r.value+1e-6<r.target).length,
  mancanti:sum(rows,r=>Math.max(0,r.target-r.value)*r.duration),
  // P2-2: la parte di mancanza oltre le persone presenti non è soddisfabile; il resto è migliorabile (null = fotografia vecchia)
  non_soddisfabili:rows.every(r=>r.cap!=null)?sum(rows,r=>Math.min(Math.max(0,r.target-r.value),Math.max(0,r.target-r.cap))*r.duration):null,
  migliorabili:rows.every(r=>r.cap!=null)?sum(rows,r=>Math.max(0,Math.min(r.target,r.cap)-r.value)*r.duration):null,eccedenti:sum(rows,r=>Math.max(0,r.value-r.target)*r.duration),
  scarto_stimato:sum(rows,r=>Math.abs(r.value-r.estimate)*r.duration),byDay};}
/** Confronto prima/dopo: obiettivo originale, stimato originale, generato, attuale. */
function compare(D,snap){snap=snap||latestSnapshot(D);if(!snap)return null;
 const curve=curvePeople(D),ok=n=>curve(n)&&(typeof root._isDipPresidioAttivo!=='function'||root._isDipPresidioAttivo(n));
 const rows=snap.rows.map(r=>{const [day]=r.k.split('|');return {key:r.k,day,from:r.f,to:r.t,duration:r.d,ingress:r.i,minimum:r.min,target:r.s,estimate:r.e,cap:r.c??null,mt:!!r.mt,
  generated:snap.generated?snap.generated[r.k]??0:null,current:plannedAt(D,day,time(r.f),time(r.t),ok)};});
 const pick=k=>rows.map(r=>({...r,value:r[k]??0}));
 return {snap,rows,generated:snap.generated?indicators(pick('generated')):null,current:indicators(pick('current'))};}

// ───────────────────────── Programma: integrazione ─────────────────────────
function softTargets(){const m=compute(st());return Object.fromEntries(m.rows.map(r=>[r.key,r.auto]));}
function moneyTimeExport(){const m=compute(st()),out={};for(const r of m.rows)if(r.moneyTime)(out[r.day]??={})[r.hour]=true;return out;}
/** Informazioni aggiuntive nel file per Colab (lette dal motore per diagnostica e indicatori, non sono vincoli). */
function exportInfo(){const m=compute(st()),s=m.summary;
 return {versione:1,regola:'presidio_stimato_disponibilita',money_time:{modalita:m.mt.mode,criterio:m.mt.criterio,soglia:m.mt.soglia,soglia_weekend:m.mt.soglia_weekend},
  fonte:Object.fromEntries(m.rows.map(r=>[r.key,r.source==='manuale'?'manuale_'+r.manual.kind:'automatico'])),
  stimato:Object.fromEntries(m.rows.map(r=>[r.key,+r.estimate.toFixed(3)])),
  ingressi:Object.fromEntries(m.rows.map(r=>[r.key,r.ingress])),
  riepilogo:{ore_disponibili:+s.disponibili.toFixed(2),ore_minimi:+s.minimi.toFixed(2),ore_non_distribuibili:+s.non_distribuibili.toFixed(2),budget:s.budget},
  obiettivo_significativo:m.rows.some(r=>r.sent>r.minimum)};}

// ── Finestra di controllo prima del file per Colab (solo se ci sono problemi da decidere) ──
function dialog(html,buttons){return new Promise(res=>{const d=document.createElement('dialog');d.className='p86-dialog gopv100-dlg';
 d.innerHTML=`<form method="dialog">${html}<div class="p86-actions">${buttons.map(([v,l,c])=>`<button value="${v}" class="ds-btn ${c||'sec'}">${esc(l)}</button>`).join('')}</div></form>`;
 d.addEventListener('close',()=>{const v=d.returnValue;d.remove();res(v||'cancel');},{once:true});document.body.append(d);d.showModal();});}
function summaryHtml(m,compact=false){const s=m.summary,h=v=>root.GOPVHours?.ore&&Number.isFinite(+v)?root.GOPVHours.ore(v)+' h':fmtN(v,1)+' h';
 const dayRows=DAYS.map((g,i)=>{const x=s.per_giorno[g];if(!x.aperto)return `<tr><td>${DAY_LONG[i]}</td><td class="n" colspan="4"><small class="u-muted">chiuso</small></td></tr>`;
  const inS=sumIn(s)>0?x.ingressi/sumIn(s)*100:null,hS=s.distribuite>0?x.stimate/s.distribuite*100:null;
  return `<tr><td>${DAY_LONG[i]}</td><td class="n">${fmtN(x.ingressi)}${inS!=null?` <small class="u-muted">${fmtN(inS,1)}%</small>`:''}</td><td class="n">${h(x.minimo)}</td><td class="n"><b>${h(x.obiettivo)}</b></td><td class="n">${h(x.stimate)}${hS!=null?` <small class="u-muted">${fmtN(hS,1)}%</small>`:''}</td></tr>`;}).join('');
 return `<div class="gopv100-sum"><table class="u-tab"><tbody>
  <tr><td>Ore di contratto</td><td class="n">${h(s.contrattuali)}</td></tr>
  <tr><td>Escluse dal presidio commerciale <small class="u-muted">${s.persone_escluse} fuori presidio${s.persone_non_commerciali?` · ${s.persone_non_commerciali} in reparti che non seguono gli ingressi (${h(s.reparti_non_commerciali)})`:''}</small></td><td class="n">${h(s.esclusi_presidio+s.reparti_non_commerciali)}</td></tr>
  <tr><td>Ferie e assenze delle persone di presidio</td><td class="n">${h(s.assenze)}</td></tr>
  <tr><td><b>Ore effettivamente disponibili</b> <small class="u-muted">${s.persone} persone</small></td><td class="n"><b>${h(s.disponibili)}</b></td></tr>
  <tr><td>Già assegnate a mano (turni bloccati o preferiti)</td><td class="n">${h(s.manuali)}</td></tr>
  <tr><td>Residue da pianificare</td><td class="n">${h(s.residue)}</td></tr>
  <tr><td>Necessarie per i minimi</td><td class="n">${h(s.minimi)}</td></tr>
  ${s.non_distribuibili>0.05?`<tr><td class="warn">Non distribuibili (nessuno libero nelle fasce)</td><td class="n warn">${h(s.non_distribuibili)}</td></tr>`:''}
  ${s.budget!=null?`<tr><td>Ore a budget <small class="u-muted">solo riferimento</small></td><td class="n">${h(s.budget)}</td></tr>`:'<tr><td>Budget</td><td class="n"><small class="u-muted">non inserito: si usano le ore disponibili</small></td></tr>'}
 </tbody></table>
 ${compact?'':`<table class="u-tab"><thead><tr><th>Giorno</th><th class="n">Ingressi</th><th class="n">Minimi</th><th class="n">Obiettivo a Colab</th><th class="n">Stimato</th></tr></thead><tbody>${dayRows}</tbody></table>`}
 <p class="u-note">Obiettivi per fascia: ${s.fasce-s.fasce_manuali} automatici, ${s.fasce_manuali} impostati a mano · Money Time: ${s.fasce_mt} fasce (${esc(({auto:'automatico',manuale:'manuale',misto:'misto'})[m.mt.mode])}, soglia ${fmtN(m.mt.soglia)}%${m.mt.soglia_weekend!==m.mt.soglia?`, weekend ${fmtN(m.mt.soglia_weekend)}%`:''}, sul picco ${m.mt.criterio==='settimana'?'della settimana':'del giorno'}) · presidi di reparto: in Reparti.</p></div>`;}
function sumIn(s){return DAYS.reduce((a,g)=>a+(s.per_giorno[g]?.ingressi||0),0);}
async function beforeExport(){const D=st();let m;try{m=compute(D);}catch(e){console.error('GOPV100',e);return true;}
 const need=m.issues.filter(i=>['NESSUN_OBIETTIVO','MANUALI_STORICI','MANUALI_SUPERATI','MINIMO_IMPOSSIBILE'].includes(i.code));
 if(!need.length)return true;
 const fixable=need.some(i=>i.fix==='auto');
 // Test automatici: risposta predefinita senza finestra (api.autoAnswer), salvo richiesta esplicita della finestra.
 const auto=api.autoAnswer??(root.navigator?.webdriver&&!api.forceDialog?'go':null);
 const v=auto||await dialog(`<h3>Obiettivi commerciali da controllare</h3>${need.map(i=>`<p class="${i.level==='bad'?'bad':'warn'}">${esc(i.text)}</p>`).join('')}
  ${fixable?'<p>«Usa il calcolo automatico» ricalcola gli obiettivi di tutte le fasce dagli ingressi e dalle ore realmente disponibili (i valori scritti a mano vengono tolti).</p>':''}${summaryHtml(m,true)}`,
  [...(fixable?[['auto','Usa il calcolo automatico','']]:[]),['go','Prosegui così','sec'],['cancel','Annulla','sec']]);
 if(v==='cancel')return false;
 if(v==='auto'){restoreAuto(D);cache.sig=null;try{root.setMod?.();}catch(_){} }
 return true;}
function colabCard(D){let m;try{m=compute(D);}catch(e){return '';}
 const bad=m.issues.filter(i=>i.level==='bad');
 return `<details class="u-card gopv100-card" ${bad.length?'open':''}><summary><b>Ore e obiettivi commerciali inviati a Colab</b> · ${root.GOPVHours?.ore?root.GOPVHours.ore(m.summary.disponibili):fmtN(m.summary.disponibili,1)} h disponibili, ${m.summary.fasce_mt} fasce Money Time${m.issues.length?` · <span class="${bad.length?'bad':'warn'}">${m.issues.length} da controllare</span>`:''}</summary>
  ${m.issues.map(i=>`<p class="${i.level==='bad'?'bad':'warn'}">${esc(i.text)}${i.fix==='auto'?` <button type="button" class="ds-btn sec" data-u="go" data-args="${esc(JSON.stringify(['gopv100RestoreAuto',[]]))}">Usa il calcolo automatico</button>`:''}</p>`).join('')}
  ${summaryHtml(m)}<p class="u-note"><button type="button" class="ds-btn link" data-u="go" data-args="${esc(JSON.stringify(['gopv100OpenCurve',[]]))}">Vedi le curve per fascia</button></p></details>`;}

let inExport=false;
function install(){
 // Prima del file per Colab: controllo obiettivi (finestra solo se c'è qualcosa da decidere). Si avvolge _schExportJSON, il punto
 // per cui passano tutti i percorsi (Colab, Crea l’orario, vista classica); la prova a secco del controllo coperture salta il dialogo.
 const exp=root._schExportJSON;
 if(typeof exp==='function'&&!exp.__v100){const w=function(){const self=this,args=arguments;
   if(inExport||root.GOPV92Coverage?.isDryRun?.()||root.__gopv92Dry)return exp.apply(self,args);
   return (async()=>{if(!(await beforeExport()))return null;inExport=true;try{return await exp.apply(self,args);}finally{inExport=false;}})();};
  w.__v100=true;root._schExportJSON=w;try{root.eval('_schExportJSON=window._schExportJSON');}catch(_){}}
 // Dopo l'importazione: registra il presidio generato da Colab nella fotografia del calcolo.
 const arc=root.v832ArchiveSolverResult;
 if(typeof arc==='function'&&!arc.__v100){root.v832ArchiveSolverResult=function(raw){try{if(recordGenerated(st(),raw?.solver_input_id))root.setModSilent?.();}catch(e){console.error(e);}return arc.apply(this,arguments);};root.v832ArchiveSolverResult.__v100=true;}
}
root.gopv100RestoreAuto=function(scope){const U=root.GOPVUI;const f=D=>{const n=restoreAuto(D,scope||undefined);cache.sig=null;root.notify?.(n?`✓ Calcolo automatico ripristinato su ${n} fasce.`:'Nessun obiettivo manuale da togliere.');};
 if(U)U.commit(f);else{f(st());root.setMod?.();}};
root.gopv100OpenCurve=function(){root.v68ShowDemand?.('prod');const U=root.GOPVUI;if(U){const c=U.ctxFor({id:'productivity'});c.tab='traffic';c.day='*';U.rerender();}};

const api={allocaBudget,RIP,RIP_LABEL,ripGeneral,ripWeek,setRipWeek,ripShares,reweight,activityCut,DAYS,decompose,mtConfig,moneyTime,roundByDay,manual,setManual,restoreAuto,tagDay,followsCurve,curvePeople,plannedAt,compute,softTargets,moneyTimeExport,exportInfo,
 snapshot,recordGenerated,latestSnapshot,indicators,compare,issues,summaryHtml,colabCard,beforeExport,install,MANUAL_KIND,MT_SOURCES,_reset:()=>{cache={sig:null,val:null};}};
root.GOPV100Curve=api;
if(typeof module==='object'&&module.exports)module.exports=api;
else if(typeof document!=='undefined'){const go=()=>setTimeout(install,0);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
 // altri moduli (prepare94, coverage92) avvolgono v66ExportForColab dopo il caricamento: si ricontrolla a intervalli brevi.
 let n=0;const t=setInterval(()=>{install();if(++n>20)clearInterval(t);},500);}
})(typeof window!=='undefined'?window:globalThis);
