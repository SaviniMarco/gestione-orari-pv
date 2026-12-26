/* Calendario annuale del negozio — fonte unica (D-330…D-334, T-330).
 *
 * Problema (collaudo 08/12): orari di apertura, presidio generale e Money Time erano un'unica impostazione valida tutto l'anno;
 * il budget giornaliero andava reinserito ogni settimana. Il direttore vuole impostare una volta per l'anno solare.
 *
 * Regola (D-330): ogni valore si risolve a strati, dal più generale al più specifico; vince il più specifico.
 *   G  generale     = scheduler_cfg (invariato, nessuna migrazione)
 *   P  periodo      = calendario_v330.periodi  [{id,nome,dal,al,valori}]; sovrapposti: vince il più corto (D-331) oppure,
 *                     con precedenza:'ordine', quello più in alto nell'elenco
 *   S  settimana    = calendario_v330.settimane[lunedì].valori
 *   F  festività    = calendario_v330.festivita[nome] (date da festivi95.js: le mobili cambiano ogni anno). Senza regola: nulla.
 *   D  giorno       = calendario_v330.giorni[data].valori; orari e variazione ingressi del giorno restano negli eventi del libro
 *                     annuale (Chiusura / Apertura straordinaria), già applicati da GOPVWeekAudit.effectiveConfig dopo questo modulo.
 * Campi (tutti facoltativi in ogni strato; un campo assente eredita dallo strato sotto):
 *   orari         {LUN:{a,b}|{chiuso:true}, …}  (nel giorno e nelle festività: {a,b}|{chiuso:true} direttamente)
 *   presidio_min  persone minime in ogni fascia aperta del giorno
 *   presidio_fasce {'HH:00':persone}  eccezioni orarie dello stesso strato (vincono sul suo presidio_min)
 *   presidio_des  presidio desiderato: obiettivo commerciale minimo per fascia (GOPV100Curve, mai sopra le persone presenti)
 *   mt            Money Time {mode,soglia,soglia_weekend}
 * Settimane validate o pubblicate (D-332): al passaggio di stato si fotografano i valori risolti (calendario_v330.congelate);
 * da quel momento la settimana usa la fotografia. Una settimana validata prima di questa versione senza fotografia usa le
 * regole generali, cioè quelle con cui è stata validata.
 *
 * Budget ricavi giornaliero (D-333): calendario_v330.budget[data] = valore UFFICIALE. Il totale di settimana, mese (solare o
 * commerciale) e anno è la somma per data. Se manca il giornaliero e c'è il budget della settimana (libro annuale), la
 * ripartizione sui giorni è STIMATA (criterio configurabile) e non viene mai salvata come ufficiale.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const FIELDS=['orari','presidio_min','presidio_fasce','presidio_des','mt'];
const SRC={G:'generale',P:'periodo',S:'eccezione della settimana',F:'festività',D:'eccezione del giorno',E:'evento del giorno',Z:'settimana validata (valori fissati)'};
const DAY=86400000;
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const dow=s=>DAYS[(new Date(s+'T00:00:00Z').getUTCDay()+6)%7];
const monday=s=>add(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
const span=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/DAY)+1;
const tm=t=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$|^24:00$/.exec(String(t||''));return m?(m[0]==='24:00'?1440:+m[1]*60+ +m[2]):null;};
const copy=o=>o==null?o:JSON.parse(JSON.stringify(o));
const int=(v,lo=0,hi=99)=>{if(v===''||v==null)return null;const n=Number(v);return Number.isInteger(n)&&n>=lo&&n<=hi?n:null;};
const festivi=()=>root.GOPVFestivi||(typeof require==='function'?(()=>{try{return require('./festivi95.js');}catch(_){return null;}})():null);
const FINAL=['validata','pubblicata'];

function store(D){const c=D?.calendario_v330;return c&&typeof c==='object'?c:null;}
function ensure(D){const c=D.calendario_v330=store(D)||{};c.version=1;
 for(const k of ['settimane','giorni','festivita','budget','congelate','chiusure_ore'])if(!c[k]||typeof c[k]!=='object'||Array.isArray(c[k]))c[k]={};
 if(!Array.isArray(c.periodi))c.periodi=[];if(!['corto','ordine'].includes(c.precedenza))c.precedenza='corto';
 if(!Array.isArray(c.audit))c.audit=[];return c;}
function log(c,what){c.audit.push({at:new Date().toISOString(),what});if(c.audit.length>200)c.audit.shift();}
function empty(c){return !c||(!c.periodi?.length&&!Object.keys(c.settimane||{}).length&&!Object.keys(c.giorni||{}).length&&!Object.keys(c.festivita||{}).length);}

// ───────────────────────── Validazione dei valori ─────────────────────────
function cleanOrario(o,where){if(o==null)return undefined;if(o.chiuso===true)return {chiuso:true};
 const a=tm(o.a),b=tm(o.b);if(a==null||b==null||b<=a)throw new Error(`${where}: la chiusura deve essere dopo l’apertura (formato 09:00).`);return {a:o.a,b:o.b};}
/** Normalizza i valori di uno strato. perDay=true: orari è {LUN:…}; false: orari è un solo orario (giorno, festività). */
function clean(v,perDay,where='Valori'){const out={};if(!v||typeof v!=='object')return out;
 if(v.orari!=null){if(perDay){const o={};for(const g of DAYS){const x=cleanOrario(v.orari[g],`${where} ${g}`);if(x)o[g]=x;}if(Object.keys(o).length)out.orari=o;}
  else{const x=cleanOrario(v.orari,where);if(x)out.orari=x;}}
 if(v.presidio_min!=null&&v.presidio_min!==''){const n=int(v.presidio_min);if(n==null)throw new Error(`${where}: presidio minimo non valido (0–99 persone).`);out.presidio_min=n;}
 if(v.presidio_des!=null&&v.presidio_des!==''){const n=int(v.presidio_des);if(n==null)throw new Error(`${where}: presidio desiderato non valido (0–99 persone).`);out.presidio_des=n;}
 if(v.presidio_fasce&&typeof v.presidio_fasce==='object'){const f={};for(const [h,x] of Object.entries(v.presidio_fasce)){if(x===''||x==null)continue;const n=int(x);
   if(!/^([01]\d|2[0-3]):00$/.test(h)||n==null)throw new Error(`${where}: fascia ${h} non valida.`);f[h]=n;}if(Object.keys(f).length)out.presidio_fasce=f;}
 if(v.mt&&typeof v.mt==='object'){const m={};if(['auto','manuale','misto'].includes(v.mt.mode))m.mode=v.mt.mode;
  for(const k of ['soglia','soglia_weekend']){if(v.mt[k]==null||v.mt[k]==='')continue;const n=Number(v.mt[k]);if(!(n>=1&&n<=100))throw new Error(`${where}: soglia Money Time tra 1 e 100%.`);m[k]=n;}
  if(Object.keys(m).length)out.mt=m;}
 if(out.presidio_min!=null&&out.presidio_des!=null&&out.presidio_des<out.presidio_min)throw new Error(`${where}: il desiderato non può essere sotto il minimo.`);
 return out;}

// ───────────────────────── Strati e risoluzione ─────────────────────────
function covering(c,date){const list=(c.periodi||[]).map((p,i)=>({p,i})).filter(({p})=>p.attivo!==false&&iso(p.dal)&&iso(p.al)&&p.dal<=date&&date<=p.al);
 // ordine di applicazione: il primo applicato è il meno importante
 if(c.precedenza==='ordine')return list.sort((x,y)=>y.i-x.i).map(x=>x.p);
 return list.sort((x,y)=>span(y.p.dal,y.p.al)-span(x.p.dal,x.p.al)||x.i-y.i).map(x=>x.p);}
/** Strati di una data, dal meno al più specifico: [{src,label,v}] con v già nel formato «di un giorno». */
function layers(D,date){const c=store(D);if(!c||!iso(date))return [];const g=dow(date),out=[];
 const perDay=(v,src,label)=>{if(!v)return;const x={...v};if(v.orari)x.orari=v.orari[g];if(x.orari===undefined)delete x.orari;if(Object.keys(x).length)out.push({src,label,v:x});};
 for(const p of covering(c,date))perDay(p.valori,'P',p.nome||'periodo');
 perDay(c.settimane?.[monday(date)]?.valori,'S','settimana del '+monday(date));
 const F=festivi(),fn=F?.nome?F.nome(date,D):null;
 if(fn){const r=c.festivita?.[fn]??c.festivita?.['*'];if(r)out.push({src:'F',label:fn,v:{orari:r.chiuso?{chiuso:true}:{a:r.a,b:r.b}}});}
 const gd=c.giorni?.[date];if(gd?.valori&&Object.keys(gd.valori).length)out.push({src:'D',label:gd.nota||'eccezione del giorno',v:gd.valori});
 return out;}
function generalOrario(cfg,g){if(cfg?.chiuso_gg?.[g])return {chiuso:true};const a=cfg?.apertura_gg?.[g]||cfg?.apertura||'09:00',b=cfg?.chiusura_gg?.[g]||cfg?.chiusura||'21:00';return {a,b};}
function generalMt(D){const c=D?.scheduler_cfg?.money_time_v100||{};return {mode:['auto','manuale','misto'].includes(c.mode)?c.mode:'auto',soglia:Number(c.soglia)||80,soglia_weekend:Number(c.soglia_weekend)||Number(c.soglia)||80};}
/** Valori risolti di una data (senza eventi del libro annuale). Ogni campo: {v,src,label,under} (under = valore senza questo strato). */
function resolveDay(D,date,base){const cfg=base||D?.scheduler_cfg||{},g=dow(date),L=layers(D,date);
 const res={date,g,festa:festivi()?.nome?.(date,D)||null,
  orari:{v:generalOrario(cfg,g),src:'G',label:'regola generale'},
  presidio_min:{v:Math.max(0,Math.round(Number(cfg.presidio_min_default??3)||0)),src:'G',label:'regola generale'},
  presidio_fasce:{v:copy(cfg.presidio_min_fasce?.[g]||{}),src:'G',label:'regola generale'},
  presidio_des:{v:null,src:'G',label:'regola generale'},
  mt:{v:generalMt(D),src:'G',label:'regola generale'}};
 for(const l of L)for(const f of FIELDS){if(l.v[f]===undefined)continue;
  const prev=res[f];let v=copy(l.v[f]);
  if(f==='mt')v={...prev.v,...v};
  res[f]={v,src:l.src,label:l.label,under:prev};
  // un minimo di giorno più specifico annulla le eccezioni orarie degli strati sotto
  if(f==='presidio_min'&&l.v.presidio_fasce===undefined)res.presidio_fasce={v:{},src:l.src,label:l.label,under:res.presidio_fasce};}
 return res;}
function weekDates(week){return DAYS.map((_,i)=>add(week,i));}
function weekStatus(D,week){return D?.week_status_by_week?.[week]||(week===D?.week_start?D?.week_status:'')||D?.week_archive?.[week]?.status||'bozza';}
function frozen(D,week){return FINAL.includes(weekStatus(D,week));}
/** Settimana risolta: {week,frozen,snapshot,days:[resolveDay]}. Una settimana validata usa la sua fotografia. */
function resolveWeek(D,week,base){week=week||D?.week_start;if(!iso(week))return null;
 const c=store(D),snap=c?.congelate?.[week];
 if(frozen(D,week)){if(snap)return {week,frozen:true,snapshot:true,days:copy(snap.days)};
  return {week,frozen:true,snapshot:false,days:weekDates(week).map(d=>resolveDay({...D,calendario_v330:null},d,base))};}
 return {week,frozen:false,snapshot:false,days:weekDates(week).map(d=>resolveDay(D,d,base))};}

/** Configurazione effettiva della settimana con il calendario applicato (prima degli eventi del giorno).
 *  Restituisce base invariata (stesso oggetto) se nessuno strato del calendario tocca la settimana. */
function patchConfig(D,base=D?.scheduler_cfg||{}){const week=D?.week_start;if(!iso(week))return base;
 const c=store(D);if(empty(c)&&!c?.congelate?.[week])return base;
 const w=resolveWeek(D,week,base);if(!w)return base;
 // RS-04: settimana definitiva con fotografia = si applicano TUTTI i valori fotografati, anche quelli che allora venivano
 // dalle regole generali (src 'G'), perché le regole generali di oggi possono essere cambiate.
 const all=!!w.snapshot,use=x=>all||x.src!=='G';
 if(!all&&w.days.every(d=>FIELDS.every(f=>d[f].src==='G')))return base;
 const r={...base,apertura_gg:{...base.apertura_gg},chiusura_gg:{...base.chiusura_gg},chiuso_gg:{...base.chiuso_gg},presidio_min_fasce:{...base.presidio_min_fasce}};
 const source={};
 for(const d of w.days){const g=d.g;source[g]={};for(const f of FIELDS)source[g][f]=d[f].src;
  if(use(d.orari)){const o=d.orari.v;if(o.chiuso)r.chiuso_gg[g]=true;else{r.chiuso_gg[g]=false;r.apertura_gg[g]=o.a;r.chiusura_gg[g]=o.b;}}
  if(use(d.presidio_min)||use(d.presidio_fasce)){
   const o=d.orari.v,a=tm(o.a),b=tm(o.b),fasce={};
   if(!o.chiuso&&a!=null&&b!=null)for(let h=Math.floor(a/60);h<Math.ceil(b/60);h++){const k=String(h).padStart(2,'0')+':00';fasce[k]=d.presidio_fasce.v?.[k]??d.presidio_min.v;}
   r.presidio_min_fasce[g]=fasce;}}
 const des=Object.fromEntries(w.days.filter(d=>d.presidio_des.v!=null).map(d=>[d.g,d.presidio_des.v]));
 if(Object.keys(des).length)r.presidio_des_gg_v330=des;
 const mt=Object.fromEntries(w.days.filter(d=>use(d.mt)).map(d=>[d.g,d.mt.v]));
 if(Object.keys(mt).length)r.money_time_gg_v330=mt;
 r._calendario_v330={week,frozen:w.frozen,snapshot:all,source};
 return r;}

// ───────────────────────── Giorni chiusi: trattamento delle ore (D-385, decisione Marco 19/12) ─────────────────────────
// Per ogni data chiusa si sceglie come contano le ore dei dipendenti. Valori del calendario → regola del programma
// (scheduler_cfg.chiusura_policy, già letta da controllo finale, Prepara e motore Colab):
//   scala  = «Scala le ore a tutti» (giorno pagato, non si recupera)       → scala_tutti
//   riposo = «Riposo per tutti» (ore della settimana intere negli altri giorni) → riposo_tutti
//   flag   = «Riposo solo per chi ha il flag» (regola generale storica)     → riposo_flag_scala_ore
// Precedenza: scelta della data (calendario_v330.chiusure_ore[data]) > regola della festività (festivita[nome].ore) >
// festività chiusa senza scelta = «scala» (predefinito deciso da Marco) > regola generale. Un giorno chiuso ogni settimana
// (es. domenica) che coincide con una festività NON prende il predefinito: è chiuso per la regola generale, non per la festa.
// L'eccezione della singola persona (chiusura_dip_policy_gg / chiusura_policy_giorni) vince sempre, come prima.
const ORE={scala:'scala_tutti',riposo:'riposo_tutti',flag:'riposo_flag_scala_ore'};
const ORE_LABEL={scala:'Scala le ore a tutti',riposo:'Riposo per tutti',flag:'Riposo solo per chi ha il flag'};
const POLICY_ORE={scala_tutti:'scala',riposo_tutti:'riposo',riposo_flag_scala_ore:'flag'};
const FEST_DEFAULT='scala';
const okOre=v=>Object.prototype.hasOwnProperty.call(ORE,v);
/** Trattamento ore di una data chiusa: {v:'scala'|'riposo'|'flag'|null, src:'D'|'F'|'G', label}. v=null = regola generale.
 *  event = evento del libro annuale della data (Chiusura), se c'è. */
function closureTreatment(D,date,event){const c=store(D);if(!iso(date))return {v:null,src:'G',label:'regola generale'};
 const own=c?.chiusure_ore?.[date];if(okOre(own))return {v:own,src:'D',label:'scelta per questa data'};
 const F=festivi(),fn=F?.nome?F.nome(date,D):null;if(!fn)return {v:null,src:'G',label:'regola generale'};
 const r=c?.festivita?.[fn]??c?.festivita?.['*'];
 if(r?.chiuso&&okOre(r.ore))return {v:r.ore,src:'F',label:fn};
 if(r?.chiuso||event?.type==='Chiusura')return {v:FEST_DEFAULT,src:'F',label:fn+' (predefinito per le festività)'};
 return {v:null,src:'G',label:'regola generale'};}
function setClosureTreatment(D,date,v){if(!iso(date))throw new Error('Data non valida.');const c=ensure(D);
 if(v==null||v===''){delete c.chiusure_ore[date];log(c,'ore chiusura '+date+': ereditate');return null;}
 if(!okOre(v))throw new Error('Trattamento delle ore non valido.');c.chiusure_ore[date]=v;log(c,'ore chiusura '+date+': '+v);return v;}
/** Regola generale (Regole e presidi): valore del calendario corrispondente a scheduler_cfg.chiusura_policy. */
function generalTreatment(cfg){return POLICY_ORE[String(cfg?.chiusura_policy||'riposo_flag_scala_ore')]||'flag';}

/** Fotografia dei valori risolti al momento della validazione/pubblicazione. */
// RS-04: la fotografia si crea SEMPRE (anche senza periodi o eccezioni): contiene i valori in uso, comprese le regole
// generali ereditate (orari, giorni chiusi, presidio minimo/desiderato/per fascia, Money Time) e gli eventi del libro
// annuale della settimana. Prima, con il calendario vuoto, non si salvava nulla e la settimana pubblicata seguiva le
// regole generali cambiate dopo.
function weekEvents(D,week){const a=D?.produttivita?.annual86;const out={};weekDates(week).forEach((date,i)=>{const g=DAYS[i],y=+date.slice(0,4);
  const e=a?.overrides?.[week]?.events?.[g]??a?.years?.[y]?.events?.[date];out[g]=e?copy(e):null;});return out;}
function freeze(D,week=D?.week_start){if(!iso(week))return null;const c=ensure(D);
 const days=weekDates(week).map(d=>resolveDay(D,d)),eventi=weekEvents(D,week);
 // D-385: trattamento ore dei giorni chiusi fotografato (v:3); fotografie v:2 = regola generale di allora.
 days.forEach((x,i)=>{const ev=eventi[DAYS[i]];const closed=ev?.type==='Chiusura'||(!(ev?.from&&ev?.to)&&x.orari?.v?.chiuso);x.chiusura_ore=closed?closureTreatment(D,x.date,ev).v:null;});
 c.congelate[week]={at:new Date().toISOString(),days,eventi,reparti:copy(D.gruppi_presidio||[]),v:3};return c.congelate[week];}
function unfreeze(D,week){const c=store(D);if(c?.congelate?.[week]){delete c.congelate[week];return true;}return false;}

// ───────────────────────── Modifiche (unico punto di scrittura) ─────────────────────────
const rid=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function savePeriod(D,p){const c=ensure(D);const nome=String(p?.nome||'').trim().slice(0,60);
 if(!nome)throw new Error('Dai un nome al periodo (es. «Natale», «Estate»).');
 if(!iso(p.dal)||!iso(p.al)||p.al<p.dal)throw new Error('Date del periodo non valide: «dal» deve precedere «al».');
 const valori=clean(p.valori,true,nome);
 const item={id:p.id||rid(),nome,dal:p.dal,al:p.al,valori,attivo:p.attivo!==false,...(p.colore?{colore:String(p.colore).slice(0,20)}:{})};
 const i=c.periodi.findIndex(x=>x.id===item.id);if(i>=0)c.periodi[i]=item;else c.periodi.push(item);
 log(c,`periodo ${nome} ${item.dal}…${item.al}`);return item;}
function removePeriod(D,id){const c=ensure(D),i=c.periodi.findIndex(x=>x.id===id);if(i<0)return false;log(c,'eliminato periodo '+c.periodi[i].nome);c.periodi.splice(i,1);return true;}
function movePeriod(D,id,delta){const c=ensure(D),i=c.periodi.findIndex(x=>x.id===id),j=i+delta;if(i<0||j<0||j>=c.periodi.length)return false;[c.periodi[i],c.periodi[j]]=[c.periodi[j],c.periodi[i]];return true;}
function setWeek(D,week,valori){if(!iso(week)||dow(week)!=='LUN')throw new Error('Settimana non valida.');const c=ensure(D),v=clean(valori,true,'Settimana del '+week);
 if(Object.keys(v).length)c.settimane[week]={valori:v,at:new Date().toISOString()};else delete c.settimane[week];log(c,'settimana '+week);return v;}
function setDay(D,date,valori,nota){if(!iso(date))throw new Error('Data non valida.');const c=ensure(D),v=clean(valori,false,date);
 if(v.orari)throw new Error('Gli orari di un singolo giorno sono un evento del calendario (Chiusura o Apertura straordinaria): usa setDayOpening.');
 if(Object.keys(v).length)c.giorni[date]={valori:v,...(nota?{nota:String(nota).slice(0,120)}:{}),at:new Date().toISOString()};else delete c.giorni[date];log(c,'giorno '+date);return v;}
function setHoliday(D,nome,rule){const c=ensure(D);if(!nome)throw new Error('Festività non indicata.');
 if(rule==null){delete c.festivita[nome];return null;}
 if(rule.ore!=null&&rule.ore!==''&&!okOre(rule.ore))throw new Error('Trattamento delle ore non valido.');
 const r=rule.chiuso?{chiuso:true,...(okOre(rule.ore)?{ore:rule.ore}:{})}:cleanOrario(rule,nome);c.festivita[nome]=r;log(c,'festività '+nome);return r;}
/** Orario di un singolo giorno = evento del libro annuale (fonte già usata da controllo, Colab e Produttività). null = togli. */
function setDayOpening(D,date,o){const A=root.GOPV86||(typeof require==='function'?require('./productivity86.js'):null);if(!A||!iso(date))throw new Error('Data non valida.');
 const book=A.book(D.produttivita=D.produttivita||{}),y=+date.slice(0,4),path=['events',date],old=A.pathVal(A.get(book,y),path);
 let value=null;
 if(o){if(o.chiuso)value={...(old||{}),type:'Chiusura'};else{const x=cleanOrario(o,date);value={...(old||{}),type:old?.type&&old.type!=='Chiusura'?old.type:'Apertura straordinaria',from:x.a,to:x.b};}
  if(!('pct' in value))value.pct=0;}
 else if(old){value={...old};delete value.from;delete value.to;if(value.type==='Chiusura'||value.type==='Apertura straordinaria')delete value.type;if(!Object.keys(value).filter(k=>!['pct','note'].includes(k)||value[k]).length)value=null;}
 A.apply(book,y,[{path,old,value}],'Calendario annuale');return value;}

/** Revisione schede 19/12 (24 dicembre: ingressi tripli rispetto alla media): variazione % degli ingressi di una data = campo pct
 *  dell'evento del libro annuale, già usato dalla curva degli ingressi (productivity-ui86 applyWeek: profilo × (1 + pct/100)).
 *  Più ingressi in quel giorno = più ore e persone negli obiettivi per fascia di quel giorno. null/0 = come il solito. */
function trafficNum(x,where){const v=x===''||x==null?0:Number(String(x).replace(',','.').replace('%','').replace('+','').trim());
 if(!Number.isFinite(v)||v<=-100||v>500)throw new Error(`${where}: variazione degli ingressi tra −99% e +500%.`);return Math.round(v);}
/** fasce (facoltativo, richiesta Marco 19/12 11:52): {'HH:MM': %} = variazione solo per quelle fasce orarie; in quella fascia
 *  sostituisce la variazione del giorno. undefined = fasce invariate; {} = tolte. */
function setDayTraffic(D,date,pct,fasce){const A=root.GOPV86||(typeof require==='function'?require('./productivity86.js'):null);if(!A||!iso(date))throw new Error('Data non valida.');
 const v=trafficNum(pct,date);let F;
 if(fasce!==undefined){F={};for(const [k,x] of Object.entries(fasce||{})){if(x===''||x==null)continue;if(!/^\d{2}:\d{2}$/.test(k))throw new Error(`${date}: fascia non valida (${k}).`);const n=trafficNum(x,`${date} ${k}`);if(n)F[k]=n;}}
 const book=A.book(D.produttivita=D.produttivita||{}),y=+date.slice(0,4),path=['events',date],old=A.pathVal(A.get(book,y),path);
 let value=old?{...old}:{};if(v)value.pct=v;else delete value.pct;
 if(F!==undefined){if(Object.keys(F).length)value.fasce=F;else delete value.fasce;}
 if(!Object.keys(value).filter(k=>value[k]!==undefined&&value[k]!==''&&!(k==='pct'&&!value[k])).length)value=null;
 if(JSON.stringify(value)===JSON.stringify(old||null))return v;
 A.apply(book,y,[{path,old,value}],'Calendario annuale');return v;}
function hourTraffic(D,date){const e=D?.produttivita?.annual86?.years?.[+String(date).slice(0,4)]?.events?.[date];return e?.fasce&&typeof e.fasce==='object'?{...e.fasce}:{};}
function dayTraffic(D,date){const e=D?.produttivita?.annual86?.years?.[+String(date).slice(0,4)]?.events?.[date];return Number(e?.pct)||0;}

// ───────────────────────── Budget ricavi ─────────────────────────
function setBudget(D,date,value){if(!iso(date))throw new Error('Data non valida: '+date);const c=ensure(D);
 if(value===null||value===''){delete c.budget[date];return null;}
 const n=typeof value==='number'?value:(root.GOPV86?.numeric?root.GOPV86.numeric(value,'itMoney'):Number(String(value).replace(/\./g,'').replace(',','.')));
 if(!Number.isFinite(n)||n<0||n>1e9)throw new Error(`${date}: budget non valido (${value}).`);
 c.budget[date]={v:Math.round(n*100)/100,at:new Date().toISOString()};return c.budget[date].v;}
function budgetOf(D,date){const b=store(D)?.budget?.[date];return b&&Number.isFinite(b.v)?b.v:null;}
/** Incolla da Excel: righe «data<TAB>valore» (data AAAA-MM-GG o GG/MM/AAAA) oppure, con start, una colonna di valori da quella data. */
function parsePaste(text,start){const rows=[],errors=[];const lines=String(text||'').replace(/\r/g,'').split('\n').filter(l=>l.trim());
 let cur=start&&iso(start)?start:null;
 const toIso=s=>{s=String(s).trim();if(iso(s))return s;const m=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);if(!m)return null;const y=m[3].length===2?'20'+m[3]:m[3];const d=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return iso(d)?d:null;};
 lines.forEach((l,i)=>{const cells=l.split(/\t|;/).map(x=>x.trim());let date,val;
  if(cells.length>=2&&toIso(cells[0])){date=toIso(cells[0]);val=cells[1];}
  else if(cells.length>=2&&/\d[/.-]|[/.-]\d/.test(cells[0])){errors.push(`Riga ${i+1}: data non riconosciuta («${cells[0]}»).`);return;}// P1-6: mai una data sbagliata letta come valore
  else if(cur){date=cur;val=cells[cells.length>=2?1:0];}
  else{if(i===0&&!/\d/.test(cells[1]||cells[0]))return;errors.push(`Riga ${i+1}: data non riconosciuta («${cells[0]}»).`);return;}
  cur=add(date,1);
  if(val===''||val==null){rows.push({date,value:null});return;}
  const n=root.GOPV86?.numeric?root.GOPV86.numeric(val,'itMoney'):Number(String(val).replace(/\./g,'').replace(',','.'));
  if(!Number.isFinite(n)||n<0)errors.push(`Riga ${i+1} (${date}): valore non valido «${val}».`);else rows.push({date,value:n});});
 return {rows,errors};}
function applyPaste(D,rows){let n=0;for(const r of rows){setBudget(D,r.date,r.value);n++;}log(ensure(D),`budget incollato: ${n} giorni`);return n;}
/** Budget settimanale del libro annuale (Produttività › Archivio), se presente. */
function weeklyBook(D,week){const A=root.GOPV86;const a=D?.produttivita?.annual86;if(!A||!a)return null;const r=A.week(a,week);return Number.isFinite(r?.budget?.sales)?r.budget.sales:null;}
/** Pesi della ripartizione stimata. criterio: 'pesi' (per giorno della settimana) | 'ore' (ore di apertura) | 'uniforme'. */
function weights(D,days,criterio){const c=store(D)?.budget_criterio||{};const k=criterio||c.tipo||'ore';
 return days.map(d=>{if(d.chiuso)return 0;if(k==='uniforme')return 1;if(k==='pesi')return Math.max(0,Number(c.pesi?.[d.g])||0);return Math.max(0,(d.b-d.a)/60);});}
/** Budget di una settimana: giorni ufficiali + eventuale ripartizione stimata del settimanale sui giorni senza ufficiale. */
function weekBudget(D,week,criterio){week=week||D?.week_start;if(!iso(week))return null;const w=resolveWeek(D,week);
 const days=w.days.map(x=>{const o=x.orari.v,chiuso=!!o.chiuso;return {date:x.date,g:x.g,chiuso,a:tm(o.a),b:tm(o.b),uff:budgetOf(D,x.date)};});
 const uff=days.reduce((s,d)=>s+(d.uff||0),0),nUff=days.filter(d=>d.uff!=null).length,weekly=weeklyBook(D,week);
 let rest=weekly!=null?Math.max(0,weekly-uff):null;const free=days.filter(d=>d.uff==null);const wt=weights(D,free,criterio),tot=wt.reduce((a,b)=>a+b,0);
 free.forEach((d,i)=>{d.stim=rest!=null&&tot>0?rest*wt[i]/tot:null;});
 const out=days.map(d=>({date:d.date,g:d.g,chiuso:d.chiuso,v:d.uff??d.stim??null,tipo:d.uff!=null?'ufficiale':d.stim!=null?'stimato':null}));
 // RS-07: completezza = ogni giorno APERTO ha un budget ufficiale (anche 0 deciso). Un giorno chiuso non manca mai e il suo
 // 0 non è un dato mancante. Quadratura e scarto solo a settimana completa; ufficiale oltre il settimanale = incoerente
 // (segnalato anche a settimana incompleta), senza cambiare alcun valore ufficiale.
 const chiusi=days.filter(d=>d.chiuso).length,mancanti=days.filter(d=>!d.chiuso&&d.uff==null).length,completo=mancanti===0;
 return {week,days:out,ufficiale:uff,giorni_ufficiali:nUff,settimanale:weekly,totale:out.reduce((s,d)=>s+(d.v||0),0),
  completo,giorni_mancanti:mancanti,giorni_chiusi:chiusi,incoerente:weekly!=null&&uff-weekly>0.5,
  quadra:weekly==null||!completo?null:Math.abs(weekly-uff)<0.5,scarto:weekly!=null&&completo?uff-weekly:null};}
/** Totali per mese solare (date del mese) o commerciale (settimane del mese commerciale: GOPV86.weeks). Solo valori ufficiali. */
function monthTotal(D,y,m,mode='solare'){const b=store(D)?.budget||{};
 if(mode==='solare'){const p=`${y}-${String(m).padStart(2,'0')}-`;let s=0,n=0;for(const [d,x] of Object.entries(b))if(d.startsWith(p)&&Number.isFinite(x?.v)){s+=x.v;n++;}return {totale:s,giorni:n};}
 const A=root.GOPV86;if(!A)return null;const cal=A.weeks(y,D?.produttivita?.annual86?.calendarMode||'iso').filter(w=>w.month===m);let s=0,n=0;
 for(const w of cal)for(const d of weekDates(w.start)){const v=b[d]?.v;if(Number.isFinite(v)){s+=v;n++;}}return {totale:s,giorni:n,settimane:cal.map(w=>w.start)};}
function yearTotal(D,y){const b=store(D)?.budget||{};let s=0,n=0;for(const [d,x] of Object.entries(b))if(d.startsWith(y+'-')&&Number.isFinite(x?.v)){s+=x.v;n++;}return {totale:s,giorni:n};}
/** Riporta il budget sulla settimana aperta (Produttività › Settimana): giorni ufficiali dal calendario, il resto come prima.
 *  Restituisce i giorni aggiornati. Settimane validate: nessuna modifica. */
function syncWeekBudget(D){const week=D?.week_start;if(!iso(week)||frozen(D,week)||!store(D))return 0;const pr=D.produttivita;if(!Array.isArray(pr?.giorni))return 0;
 let n=0;const src={};weekDates(week).forEach((d,i)=>{const v=budgetOf(D,d);if(v==null||!pr.giorni[i])return;src[DAYS[i]]='ufficiale';
  if(Number(pr.giorni[i].ricavi_bdg)!==v){pr.giorni[i].ricavi_bdg=v;n++;}});
 if(Object.keys(src).length){pr._prod85SalesEntered=true;pr._budget_v330={week,src};}else if(pr._budget_v330?.week!==week)delete pr._budget_v330;
 return n;}

// ───────────────────────── Copia sull'anno successivo ─────────────────────────
function shiftYear(s,dy){const y=+s.slice(0,4)+dy,md=s.slice(5);if(md==='02-29'&&!iso(y+'-02-29'))return y+'-02-28';return y+'-'+md;}
/** Anteprima: periodi copiati sulle stesse date; eccezioni del giorno e budget proposti uno per uno con il giorno della settimana. */
function copyYearPreview(D,from,to){const c=store(D)||{},dy=to-from,inY=s=>s.slice(0,4)===String(from);
 const periodi=(c.periodi||[]).filter(p=>inY(p.dal)||inY(p.al)).map(p=>({...copy(p),id:undefined,dal:shiftYear(p.dal,dy),al:shiftYear(p.al,dy),da:p.id,
  esiste:(c.periodi||[]).some(q=>q.nome===p.nome&&q.dal===shiftYear(p.dal,dy))}));
 const giorni=Object.entries(c.giorni||{}).filter(([d])=>inY(d)).map(([d,x])=>{const n=shiftYear(d,dy);return {da:d,a:n,giorno_da:dow(d),giorno_a:dow(n),cambia:dow(d)!==dow(n),esiste:!!c.giorni?.[n],valori:x.valori,nota:x.nota};});
 const F=festivi(),fest=F?Object.entries(F.anno(to,D?.patrono_data,D?.patrono_nome)).map(([d,n])=>({data:d,nome:n,giorno:dow(d),regola:c.festivita?.[n]||c.festivita?.['*']||null})):[];
 return {from,to,periodi,giorni,festivita:fest};}
function copyYearApply(D,preview,{giorni=[]}={}){let p=0,g=0;
 for(const x of preview.periodi){if(x.esiste)continue;savePeriod(D,{nome:x.nome,dal:x.dal,al:x.al,valori:x.valori,colore:x.colore});p++;}
 for(const x of preview.giorni){if(!giorni.includes(x.da)||x.esiste)continue;setDay(D,x.a,x.valori,x.nota);g++;}
 log(ensure(D),`copia ${preview.from}→${preview.to}: ${p} periodi, ${g} giorni`);return {periodi:p,giorni:g};}

// ───────────────────────── Riepilogo per le schermate ─────────────────────────
const fmtO=o=>!o?'—':o.chiuso?'chiuso':`${o.a}–${o.b}`;
function summary(D){const c=store(D);if(empty(c)&&!Object.keys(c?.budget||{}).length)return 'nessun periodo: valgono le regole generali';
 const p=c.periodi.length,s=Object.keys(c.settimane).length,g=Object.keys(c.giorni).length,f=Object.keys(c.festivita).length,b=Object.keys(c.budget).length;
 return [p&&`${p} periodi`,f&&`${f} festività`,s&&`${s} eccezioni di settimana`,g&&`${g} eccezioni di giorno`,b&&`budget su ${b} giorni`].filter(Boolean).join(' · ');}

const api={weekEvents,DAYS,DAY_LONG,FIELDS,SRC,iso,add,dow,monday,weekDates,store,ensure,clean,layers,resolveDay,resolveWeek,patchConfig,frozen,freeze,unfreeze,
 savePeriod,removePeriod,movePeriod,setWeek,setDay,setHoliday,setDayOpening,setBudget,budgetOf,parsePaste,applyPaste,weeklyBook,weekBudget,monthTotal,yearTotal,
 syncWeekBudget,copyYearPreview,copyYearApply,summary,fmtO,covering,ORE,ORE_LABEL,FEST_DEFAULT,closureTreatment,setClosureTreatment,generalTreatment,setDayTraffic,dayTraffic,hourTraffic};
root.GOPVCal=api;
if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const st=()=>{try{return D;}catch(_){return window.D;}};
 // D-332: fotografia alla validazione/pubblicazione; si toglie se la settimana torna in bozza.
 const wrapStatus=()=>{const f=window.v63SetWeekStatus;if(typeof f!=='function'||f.__v330)return;
  const w=function(status){const S=st(),week=S?.week_start;
   if(S&&FINAL.includes(status)&&!frozen(S,week))freeze(S,week);
   const r=f.apply(this,arguments);
   try{if(S&&!frozen(S,week))unfreeze(S,week);}catch(_){}return r;};w.__v330=true;window.v63SetWeekStatus=w;};
 // Budget ufficiale del calendario sulla settimana aperta, all'avvio e dopo ogni cambio settimana.
 const wrapWeek=()=>{const f=window.onWkChange;if(typeof f!=='function'||f.__v330)return;
  const w=function(){const r=f.apply(this,arguments);try{if(syncWeekBudget(st()))window.renderProd?.();}catch(e){console.warn('Budget calendario',e);}return r;};w.__v330=true;window.onWkChange=w;};
 const install=()=>{wrapStatus();wrapWeek();};
 window.addEventListener('gopv-ready',()=>{install();try{syncWeekBudget(st());}catch(_){}});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,0));else setTimeout(install,0);
 let n=0;const t=setInterval(()=>{install();if(++n>20)clearInterval(t);},500);
}
})(typeof window!=='undefined'?window:globalThis);
