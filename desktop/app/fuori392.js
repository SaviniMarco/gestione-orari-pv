/* D-392 (Marco 21/12, scheda «Sì, per giorno e per data» + 16:01): pre-apertura e post-chiusura SENZA attività.
 * Prima dell'apertura e dopo la chiusura servono almeno N persone per M minuti, come un presidio:
 *  - regola per giorno della settimana: scheduler_cfg.fuori_orario_v392 = {pre:{gg:{LUN:{minuti,min}}, chi}, post:{…}}
 *  - eccezione per data (Calendario › giorno): calendario_v330.fuori_date[data] = {pre?:{minuti,min}, post?:{minuti,min}}
 *    ({minuti:0} o {min:0} = niente quel giorno).
 *  - a chi si applica: chi = {modo:'tutti'|'reparti'|'persone', reparti:[], persone:[]}. Chi ha turni fissi o bloccati
 *    resta com'è: conta solo se il suo turno copre già quelle fasce (il motore non lo sposta).
 * Le ore prima/dopo contano come lavorate; non entrano nel presidio di negozio/reparti né nella produttività.
 * D-405 (Marco 23/12): oltre al numero di persone si può chiedere «di cui almeno N figure di responsabilità» (campo
 * responsabilita della scheda) e «N con le chiavi»: {minuti,min,resp,chiavi}; livello x.modo 'hard' (predefinito) | 'soft'.
 * Una riga incompleta (solo minuti o solo persone) resta salvata e segnalata: non vale finché non è completa.
 * Il motore riceve payload.fuori_orario_v392 = {LUN:[{tipo,da,a,slots:[min…],min,ammessi:[nomi]}]}; il controllo
 * finale (week-audit83) segnala le fasce sotto il minimo. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVFuori=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],KINDS=['pre','post'],LABEL={pre:'Pre-apertura',post:'Post-chiusura'};
const DAY=86400000,iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const tm=t=>{const m=/^([01]\d|2[0-3]):([0-5]\d)$|^24:00$/.exec(String(t||''));return m?(m[0]==='24:00'?1440:+m[1]*60+ +m[2]):null;};
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const int=(v,lo,hi)=>{if(v===''||v==null)return null;const n=Number(String(v).replace(',','.'));return Number.isInteger(n)&&n>=lo&&n<=hi?n:NaN;};
const MAXMIN=240,MAXP=30;
/** Valore normalizzato {minuti,min} oppure null (niente). Errore se non valido. */
function norm(x,where='Valore'){if(!x||typeof x!=='object')return null;const mi=int(x.minuti,0,MAXMIN),p=int(x.min,0,MAXP);
 if(Number.isNaN(mi))throw new Error(`${where}: minuti tra 0 e ${MAXMIN}, a passi di 15 (es. 30, 60).`);
 if(Number.isNaN(p))throw new Error(`${where}: persone tra 0 e ${MAXP}.`);
 const r=int(x.resp,0,MAXP),ch=int(x.chiavi,0,MAXP);
 if(Number.isNaN(r))throw new Error(`${where}: responsabili tra 0 e ${MAXP}.`);if(Number.isNaN(ch))throw new Error(`${where}: persone con le chiavi tra 0 e ${MAXP}.`);
 if(mi!=null&&mi%15)throw new Error(`${where}: minuti a passi di 15 (es. 15, 30, 45, 60).`);
 if(mi==null&&p==null&&!r&&!ch)return null;return {minuti:mi??0,min:p??0,...(r?{resp:r}:{}),...(ch?{chiavi:ch}:{})};}
/** Persone che servono davvero: mai meno dei responsabili o di chi ha le chiavi richiesti. */
const need=v=>Math.max(v?.min||0,v?.resp||0,v?.chiavi||0);
const on=v=>!!v&&v.minuti>0&&need(v)>0;
/** Riga iniziata ma non completa: '' se a posto, altrimenti cosa manca. */
const incompleta=v=>!v||on(v)?'':v.minuti>0?'mancano le persone':need(v)>0?'mancano i minuti':'';
const FIG=p=>!!String(p?.responsabilita||'').trim();
const KEYF={pre:'chiavi_apertura',post:'chiavi_chiusura'};
function modo(cfg,k){return conf(cfg)[k]?.modo==='soft'?'soft':'hard';}
/** «4 persone, di cui almeno 1 responsabile e 1 con le chiavi» */
function testo(v){const n=need(v),d=[];if(v.resp)d.push(v.resp===1?'1 responsabile':v.resp+' responsabili');if(v.chiavi)d.push(v.chiavi+' con le chiavi');
 return `${n} ${n===1?'persona':'persone'}${d.length?', di cui almeno '+d.join(' e '):''}`;}
function conf(cfg){const c=cfg?.fuori_orario_v392;return c&&typeof c==='object'?c:{};}
function chi(cfg,k){const c=conf(cfg)[k]?.chi||{};const modo=['tutti','reparti','persone'].includes(c.modo)?c.modo:'tutti';
 return {modo,reparti:Array.isArray(c.reparti)?c.reparti.filter(Boolean):[],persone:Array.isArray(c.persone)?c.persone.filter(Boolean):[]};}
function general(cfg,g,k){try{return norm(conf(cfg)[k]?.gg?.[g]);}catch(_){return null;}}
function dateOverride(D,date,k){const x=D?.calendario_v330?.fuori_date?.[date];if(!x||x[k]===undefined)return undefined;try{return norm(x[k])||{minuti:0,min:0};}catch(_){return undefined;}}
function opening(cfg,g){if(cfg?.chiuso_gg?.[g])return null;const a=tm(cfg?.apertura_gg?.[g]||cfg?.apertura||'09:00'),b=tm(cfg?.chiusura_gg?.[g]||cfg?.chiusura||'21:00');return a!=null&&b!=null&&b>a?{a,b}:null;}
function effCfg(D){try{return root.GOPVWeekAudit?.effectiveConfig?root.GOPVWeekAudit.effectiveConfig(D):D?.scheduler_cfg||{};}catch(_){return D?.scheduler_cfg||{};}}
/** Regola di una data: {pre:{minuti,min,src},post:{…}} (src 'G' giorno della settimana, 'D' data). */
function forDate(D,date,cfg=D?.scheduler_cfg){const g=DAYS[(new Date(date+'T00:00:00Z').getUTCDay()+6)%7],out={};
 for(const k of KINDS){const o=dateOverride(D,date,k);out[k]=o!==undefined?{...o,src:'D'}:{...(general(cfg,g,k)||{minuti:0,min:0}),src:'G'};}return out;}
/** Persone a cui si applica la regola (nomi di turni_db). */
function eligible(D,k,cfg=D?.scheduler_cfg){const c=chi(cfg,k),names=Object.keys(D?.turni_db||{});
 if(c.modo==='reparti'){const s=new Set(c.reparti.map(x=>String(x).trim().toUpperCase()));return names.filter(n=>s.has(String(D.turni_db[n]?.gruppo_presidio||'').trim().toUpperCase()));}
 if(c.modo==='persone'){const s=new Set(c.persone);return names.filter(n=>s.has(n));}
 return names;}
/** Finestre della settimana aperta: [{g,date,tipo,da,a,min,src,ammessi}] (solo giorni aperti con minuti e persone > 0). */
function windows(D,cfg){cfg=cfg||effCfg(D);const w=D?.week_start;if(!iso(w))return [];const out=[];const el={pre:eligible(D,'pre',cfg),post:eligible(D,'post',cfg)};
 DAYS.forEach((g,i)=>{const date=add(w,i),o=opening(cfg,g);if(!o)return;const r=forDate(D,date,cfg);
  for(const k of KINDS){const v=r[k];if(!on(v))continue;const da=k==='pre'?Math.max(0,o.a-v.minuti):o.b,a=k==='pre'?o.a:Math.min(1440,o.b+v.minuti);if(a<=da)continue;
   out.push({g,date,tipo:k,da:hh(da),a:hh(a),minuti:a-da,min:need(v),src:v.src,ammessi:el[k],modo:modo(cfg,k),resp:v.resp||0,chiavi:v.chiavi||0,
    responsabili:v.resp?el[k].filter(n=>FIG(D.turni_db[n])):[],con_chiavi:v.chiavi?el[k].filter(n=>!!D.turni_db[n]?.[KEYF[k]]):[]});}});
 return out;}
/** Blocco per Colab: {LUN:[{tipo,da,a,slots,min,ammessi}]}; null se non c'è niente (il file non cambia). */
function solverBlock(D,{gran=15,cfg}={}){const W=windows(D,cfg);if(!W.length)return null;const out={};
 for(const x of W){const s=[];for(let m=tm(x.da);m<tm(x.a);m+=gran)s.push(m);(out[x.g]=out[x.g]||[]).push({tipo:x.tipo,da:x.da,a:x.a,slots:s,min:x.min,ammessi:x.ammessi,...(x.modo==='soft'?{modo:'soft'}:{}),...(x.resp?{resp:x.resp,responsabili:x.responsabili}:{}),...(x.chiavi?{chiavi:x.chiavi,con_chiavi:x.con_chiavi}:{})});}
 return out;}
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA|INFORTUNIO/i;
function segs(r){const out=[];for(const i of [1,2,3,4]){const a=tm(r?.['e'+i]),b=tm(r?.['u'+i]);if(a!=null&&b!=null&&b>a)out.push([a,b]);}return out;}
/** Controllo: fasce di 15' con meno persone del minimo. entries = D.entries della settimana. [{g,tipo,da,a,min,peggio,fasce:[{t,n}]}]. */
function check(D,cfg,entries=D?.entries){const out=[];
 for(const x of windows(D,cfg)){const rows=(entries?.[x.g]||[]).filter(r=>r?.dipendente&&!ABS.test(String(r.causale||'')));const miss=[],mR=[],mK=[],P=n=>D?.turni_db?.[n];
  for(let m=tm(x.da);m<tm(x.a);m+=15){const L=[...new Set(rows.filter(r=>segs(r).some(([a,b])=>a<=m&&m<b)).map(r=>r.dipendente))],n=L.length;if(n<x.min)miss.push({t:hh(m),n});
   if(x.resp){const k=L.filter(q=>FIG(P(q))).length;if(k<x.resp)mR.push({t:hh(m),n:k});}
   if(x.chiavi){const k=L.filter(q=>!!P(q)?.[KEYF[x.tipo]]).length;if(k<x.chiavi)mK.push({t:hh(m),n:k});}}
  const add=(cosa,L,min)=>{if(L.length)out.push({...x,cosa,min,peggio:Math.min(...L.map(f=>f.n)),fasce:L});};
  add('persone',miss,x.min);add('responsabili',mR,x.resp);add('con le chiavi',mK,x.chiavi);}
 return out;}
/** Il tratto [a,b) fuori dall'orario op={a,b} di quel giorno è tutto dentro finestre in cui «name» è ammesso? */
function allowed(D,cfg,g,name,a,b,op){const W=windows(D,cfg).filter(x=>x.g===g&&x.ammessi.includes(name));if(!W.length)return false;
 for(let t=a;t<b;t+=5){if(op&&t>=op.a&&t<op.b)continue;if(!W.some(x=>tm(x.da)<=t&&t<tm(x.a)))return false;}return true;}
/** Fattibilità prima del calcolo: persone a cui si applica che quel giorno possono esserci (non assenti tutto il giorno). */
function feasibility(D,cfg){const out=[];const y=d=>D?.ferie_annuali?.[d.slice(0,4)]||{};
 for(const x of windows(D,cfg)){const free=x.ammessi.filter(n=>{const e=y(x.date)[n]?.[x.date];if(e&&!['indisp_oraria','permesso_ore','vincolo_pianif'].includes(String(e.tipo))&&String(e.stato||'approvato')!=='respinto')return false;
   const off=D.turni_db?.[n]?.off_days_fissi;return !(Array.isArray(off)&&off.includes(x.g));});
  if(free.length<x.min)out.push({...x,cosa:'persone',disponibili:free.length});
  if(x.resp){const k=free.filter(n=>x.responsabili.includes(n)).length;if(k<x.resp)out.push({...x,cosa:'responsabili',min:x.resp,disponibili:k});}
  if(x.chiavi){const k=free.filter(n=>x.con_chiavi.includes(n)).length;if(k<x.chiavi)out.push({...x,cosa:'con le chiavi',min:x.chiavi,disponibili:k});}}
 return out;}
/** Righe iniziate e non complete della settimana (regola del giorno o data): [{g,tipo,manca}]. */
function incomplete(D){const w=D?.week_start;if(!iso(w))return [];const out=[];DAYS.forEach((g,i)=>{const r=forDate(D,add(w,i));for(const k of KINDS){const m=incompleta(r[k]);if(m)out.push({g,tipo:k,manca:m});}});return out;}
// ---------- scrittura ----------
function setGeneral(D,k,g,v){if(!KINDS.includes(k)||!DAYS.includes(g))throw new Error('Giorno non valido.');const n=norm(v,`${LABEL[k]} ${g}`);
 const c=D.scheduler_cfg=D.scheduler_cfg||{},f=c.fuori_orario_v392=c.fuori_orario_v392&&typeof c.fuori_orario_v392==='object'?c.fuori_orario_v392:{};
 const x=f[k]=f[k]||{},gg=x.gg=x.gg||{};if(on(n)||incompleta(n))gg[g]=n;else delete gg[g];return n;}
function setModo(D,k,m){if(!KINDS.includes(k))throw new Error('Regola non valida.');const c=D.scheduler_cfg=D.scheduler_cfg||{},f=c.fuori_orario_v392=c.fuori_orario_v392||{},x=f[k]=f[k]||{};if(m==='soft')x.modo='soft';else delete x.modo;return modo(c,k);}
function setChi(D,k,c){if(!KINDS.includes(k))throw new Error('Regola non valida.');const modo=['tutti','reparti','persone'].includes(c?.modo)?c.modo:'tutti';
 const cf=D.scheduler_cfg=D.scheduler_cfg||{},f=cf.fuori_orario_v392=cf.fuori_orario_v392||{},x=f[k]=f[k]||{};
 x.chi={modo,reparti:modo==='reparti'?[...new Set((c.reparti||[]).filter(Boolean))]:[],persone:modo==='persone'?[...new Set((c.persone||[]).filter(Boolean))]:[]};return x.chi;}
/** Eccezione di una data: v = {pre, post}; un tipo assente/undefined = eredita; {minuti:0} = niente quel giorno. */
function setDate(D,date,v){if(!iso(date))throw new Error('Data non valida.');const c=D.calendario_v330=D.calendario_v330&&typeof D.calendario_v330==='object'?D.calendario_v330:{};
 const m=c.fuori_date=c.fuori_date||{},x={};
 for(const k of KINDS){if(v?.[k]===undefined||v[k]===null)continue;const n=norm(v[k],`${LABEL[k]} del ${date.split('-').reverse().join('/')}`);x[k]=n||{minuti:0,min:0};}
 if(Object.keys(x).length)m[date]=x;else delete m[date];return x;}
const api={DAYS,KINDS,LABEL,norm,on,chi,general,forDate,eligible,windows,solverBlock,check,feasibility,allowed,setGeneral,setChi,setDate,dateOverride,need,incompleta,incomplete,modo,setModo,testo,FIG,KEYF,FIELDS:['minuti','min','resp','chiavi']};
return api;});
