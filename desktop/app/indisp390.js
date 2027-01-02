/* Indisponibilità fisse del dipendente (D-391, Marco 21/12: «voci fisse di indisponibilità in alcuni giorni, non solo su
 * richiesta»). Regole nella scheda dipendente: turni_db[nome].indisp_fisse = [{id, giorno, da, a, motivo, valida_dal, valida_al}]
 * (da/a vuoti = tutto il giorno; valida_dal/al vuoti = sempre).
 * Le regole diventano eventi del calendario Ferie e assenze (ferie_annuali), gli stessi di «Non disponibile (giornata)» e
 * «Non disponibile (fascia oraria)»: Colab, controlli, griglia e Prepara li trattano già, senza regole nuove.
 * Eventi generati: source = 'fissa390', dalla settimana di oggi a fine anno successivo, mai nelle settimane validate o
 * pubblicate, mai sopra un evento inserito a mano nella stessa data (quello vince). sync() è idempotente: se nulla cambia
 * non tocca i dati.
 * D-408 (Marco 23/12): ogni indisponibilità è «tassativa» (come sopra) oppure «da evitare se possibile» (forza:'evitare').
 * Quella da evitare NON diventa un'assenza: resta fuori dal calendario, Colab cerca di rispettarla e Verifica dà un avviso.
 * Date singole da evitare: turni_db[nome].da_evitare = {'AAAA-MM-GG':{fasce:[{dal,al}],note}} (fasce vuote = tutto il giorno).
 */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVIndispFisse=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],SRC='fissa390';
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d,12);};
const add=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d);};
const dayOf=s=>DAYS[(parse(s).getDay()+6)%7];
const monday=s=>add(s,-DAYS.indexOf(dayOf(s)));
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))&&iso(parse(s))===s;
const mins=t=>{const m=/^(\d\d):(\d\d)$/.exec(String(t||''));return m?+m[1]*60+ +m[2]:null;};
/** «9», «9.30», «930», «09:30» → «09:30»; «24» / «24:00» solo come fine. */
function clock(v,end){const s=String(v??'').trim();if(!s)return '';let m=/^(\d{1,2})(?:[:.,hH]?(\d{2}))?$/.exec(s);if(!m)return null;
 const h=+m[1],mi=+(m[2]||0);if(end&&h===24&&mi===0)return '24:00';if(h>23||mi>59)return null;return pad(h)+':'+pad(mi);}
function rules(p){return Array.isArray(p?.indisp_fisse)?p.indisp_fisse:[];}
/** Errori di una regola (vuoto = valida). */
function validate(r){const e=[];if(!DAYS.includes(r?.giorno))e.push('Scegli il giorno.');
 const a=r?.da||'',b=r?.a||'';if(a||b){const x=mins(a),y=mins(b)??(b==='24:00'?1440:null);if(x==null||y==null)e.push('Orario non valido: scrivi per esempio 14:00.');else if(y<=x)e.push('«Alle» deve essere dopo «Dalle».');}
 if(r?.valida_dal&&!isDate(r.valida_dal))e.push('«Valida dal»: data non valida.');if(r?.valida_al&&!isDate(r.valida_al))e.push('«Valida al»: data non valida.');
 if(r?.valida_dal&&r?.valida_al&&r.valida_al<r.valida_dal)e.push('«Valida al» deve essere dopo «Valida dal».');return e;}
/** Regola normalizzata dal modulo (giorno, dalle, alle, motivo, dal, al) oppure {errors}. */
function make(f,id){const da=clock(f?.da),a=clock(f?.a);if(da===null||a===null)return {errors:['Orario non valido: scrivi per esempio 14:00.']};
 if(!!da!==!!a)return {errors:['Scrivi sia «dalle» sia «alle», oppure lasciali vuoti per tutto il giorno.']};
 const r={id:id||'if-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),giorno:String(f?.giorno||'').toUpperCase(),da:da||'',a:a||'',
  motivo:String(f?.motivo||'').trim().slice(0,120),valida_dal:String(f?.valida_dal||'').trim(),valida_al:String(f?.valida_al||'').trim()};
 if(f?.forza==='evitare')r.forza='evitare';
 const errors=validate(r);return errors.length?{errors}:{rule:r};}
function label(r){const t=r.da?`${r.da}–${r.a}`:'tutto il giorno';const p=r.valida_dal||r.valida_al?` (${r.valida_dal?'dal '+r.valida_dal.split('-').reverse().join('/'):''}${r.valida_dal&&r.valida_al?' ':''}${r.valida_al?'al '+r.valida_al.split('-').reverse().join('/'):''})`:'';return `${r.giorno} ${t}${p}${soft(r)?' (da evitare se possibile)':''}`;}
function soft(r){return r?.forza==='evitare';}
const active=(r,d)=>r.giorno===dayOf(d)&&(!r.valida_dal||d>=r.valida_dal)&&(!r.valida_al||d<=r.valida_al);
/** Momenti «da evitare se possibile» della persona nella data: null oppure {giornata, fasce:[{dal,al}], note, data:true se è una data singola}. */
function evitaOn(D,n,d){const p=D?.turni_db?.[n];if(!p||!isDate(d))return null;const one=p.da_evitare?.[d],R=rules(p).filter(r=>soft(r)&&!validate(r).length&&active(r,d));
 if(!one&&!R.length)return null;const fs=[...(one?one.fasce||[]:[]),...R.filter(r=>r.da).map(r=>({dal:r.da,al:r.a}))],whole=(one&&!(one.fasce||[]).length)||R.some(r=>!r.da);
 return {giornata:!!whole,fasce:whole?[]:merge(fs),note:[one?.note,...R.map(r=>r.motivo)].map(x=>String(x||'').trim()).filter(Boolean).join('; '),data:!!one};}
/** Date singole da evitare: scrive (fasce vuote = tutto il giorno) o toglie. Ritorna i giorni toccati. */
function setEvita(D,n,dal,al,fasce,note){const p=D?.turni_db?.[n];if(!p)throw new Error('Persona non trovata.');if(!isDate(dal)||!isDate(al||dal)||(al||dal)<dal)throw new Error('Intervallo date non valido.');
 p.da_evitare=p.da_evitare||{};let k=0;for(let d=dal;d<=(al||dal);d=add(d,1)){p.da_evitare[d]={fasce:(fasce||[]).map(f=>({dal:f.dal,al:f.al})),note:String(note||'').trim().slice(0,250)};if(++k>366)break;}return k;}
function rmEvita(D,n,d){const p=D?.turni_db?.[n];if(!p?.da_evitare?.[d])return false;delete p.da_evitare[d];if(!Object.keys(p.da_evitare).length)delete p.da_evitare;return true;}
/** Per il file Colab: {LUN:[{dal,al}]} della settimana; giornata intera = 00:00–24:00. */
function evitaWeek(D,n,w){const out={};DAYS.forEach((g,i)=>{const e=evitaOn(D,n,add(w,i));if(e)out[g]=e.giornata?[{dal:'00:00',al:'24:00'}]:e.fasce;});return out;}
function merge(list){const s=list.map(f=>({dal:f.dal,al:f.al})).sort((x,y)=>mins(x.dal)-mins(y.dal)),out=[];
 for(const f of s){const l=out[out.length-1];const end=v=>v==='24:00'?1440:mins(v);if(l&&mins(f.dal)<=end(l.al)){if(end(f.al)>end(l.al))l.al=f.al;}else out.push({...f});}return out;}
function frozenWeek(D,mon){const C=root.GOPVCal;if(C?.frozen)return !!C.frozen(D,mon);
 const s=D?.week_status_by_week?.[mon]||(mon===D?.week_start?D?.week_status:'')||D?.week_archive?.[mon]?.status||'';return ['validata','pubblicata'].includes(String(s));}
const todayIso=()=>{try{const t=root.GOPV_TEST_TODAY;if(isDate(t))return t;}catch(_){}return iso(new Date());};
/** Allinea gli eventi generati alle regole. opt.today (AAAA-MM-GG), opt.until. Ritorna {added, removed, changed}. */
function sync(D,opt={}){if(!D||typeof D!=='object')return {added:0,removed:0,changed:false};
 const today=isDate(opt.today)?opt.today:todayIso(),ws=isDate(D.week_start)?monday(D.week_start):'',from=ws&&ws<monday(today)?ws:monday(today),until=isDate(opt.until)?opt.until:`${+today.slice(0,4)+1}-12-31`;
 const fa=D.ferie_annuali||{};let removed=0,added=0;
 const fz=new Map(),isFrozen=d=>{const m=monday(d);if(!fz.has(m))fz.set(m,frozenWeek(D,m));return fz.get(m);};
 // 1) eventi voluti dalle regole valide (una data inserita a mano vince sempre)
 const want=new Map();
 for(const [n,p] of Object.entries(D.turni_db||{})){const R=rules(p).filter(r=>!soft(r)&&!validate(r).length);if(!R.length)continue;
  const skip=new Set(Array.isArray(p.indisp_fisse_salta)?p.indisp_fisse_salta:[]);// date tolte a mano in Ferie e assenze
  for(let d=from;d<=until;d=add(d,1)){if(skip.has(d))continue;const g=dayOf(d),hit=R.filter(r=>r.giorno===g&&(!r.valida_dal||d>=r.valida_dal)&&(!r.valida_al||d<=r.valida_al));
   if(!hit.length||isFrozen(d))continue;const cur=fa[d.slice(0,4)]?.[n]?.[d];if(cur&&cur.source!==SRC)continue;
   const whole=hit.some(r=>!r.da),fs=whole?[]:merge(hit.map(r=>({dal:r.da,al:r.a})));
   const note=[...new Set(hit.map(r=>String(r.motivo||'').trim()).filter(Boolean))].join('; ')||'Indisponibilità fissa';
   want.set(n+'|'+d,{n,p,d,tipo:whole?'indisp_giornata':'indisp_oraria',fs,note});}}
 // 2) eventi generati già presenti nel periodo modificabile: restano se uguali, altrimenti tolti
 for(const byP of Object.values(fa))for(const [n,m] of Object.entries(byP||{}))for(const [d,e] of Object.entries(m||{})){
  if(!e||e.source!==SRC||d<from||isFrozen(d))continue;const w=want.get(n+'|'+d);
  if(w&&e.tipo===w.tipo&&e.note===w.note&&JSON.stringify(e.fasce_orarie||[])===JSON.stringify(w.fs)){want.delete(n+'|'+d);continue;}
  delete m[d];removed++;}
 // 3) nuovi
 for(const {n,p,d,tipo,fs,note} of want.values()){const whole=tipo==='indisp_giornata';D.ferie_annuali=fa;
  ((fa[d.slice(0,4)]??={})[n]??={})[d]={tipo,ore:0,note,stato:'approvato',presidio:false,employee_id:p.employee_id||'',event_id:'fix-'+(p.employee_id||n.replace(/\W+/g,'_'))+'-'+d,
   updated_at:new Date().toISOString(),source:SRC,tipo_richiesta:whole?'giorno':'fascia',fasce_orarie:fs,fascia_dal:fs[0]?.dal||'',fascia_al:fs[0]?.al||''};added++;}
 // mappe vuote lasciate dalla pulizia
 for(const [y,byP] of Object.entries(fa)){for(const [n,m] of Object.entries(byP||{}))if(m&&typeof m==='object'&&!Object.keys(m).length)delete byP[n];}
 return {added,removed,changed:added>0||removed>0};}
/** Eventi generati di una persona (per la scheda). */
function generated(D,n){const out=[];for(const byP of Object.values(D?.ferie_annuali||{}))for(const [d,e] of Object.entries(byP?.[n]||{}))if(e?.source===SRC)out.push(d);return out.sort();}
/** Tolta a mano una data generata (Ferie e assenze › elimina): resta tolta. */
function skipDate(D,n,d){const p=D?.turni_db?.[n];if(!p||!isDate(d))return;const s=new Set(p.indisp_fisse_salta||[]);s.add(d);p.indisp_fisse_salta=[...s].sort();}
// All'avvio (e dopo ogni caricamento del database): eventi allineati alle regole, il periodo avanza da solo.
if(typeof window!=='undefined')window.addEventListener('gopv-ready',()=>{try{if(!window.__GOPV_READY__||typeof D==='undefined')return;const r=sync(D);
 if(r.changed){try{window.v63NormalizeCalendar?.(true);}catch(_){}try{window.setMod?.();}catch(_){}}}catch(e){console.error('indisponibilità fisse',e);}});
return {DAYS,SRC,clock,validate,make,label,merge,sync,generated,rules,skipDate,soft,evitaOn,setEvita,rmEvita,evitaWeek};});
