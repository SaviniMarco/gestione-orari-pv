/* Turni fissi nei giorni con orario del negozio diverso dal solito (D-438, Marco 28/12: «queste variazioni devono essere
 * segnalate ma fatte in automatico dal programma … visto che il 6 è festa ed il negozio aprirà alle 10, l'ingresso è alle
 * 9.30, quindi per il part time con orari fissi scarichiamo ferie per quelle ore, altrimenti gestiamo manualmente»).
 *
 * Quando in una data l'apertura è diversa da quella generale e il turno fisso (A/B/C) di quel giorno non ci sta più:
 *  - ingresso = l'apertura, o prima se la regola di pre-apertura vale per quella persona (apre alle 10 con 30 minuti = 9:30);
 *    uscita = quella del turno fisso, o la chiusura (più la post-chiusura) se il negozio chiude prima;
 *  - part time con orario fisso: il turno adattato si scrive in griglia e le ore perse diventano «Ferie a ore» (calendario
 *    Ferie e assenze). Così ore dovute = ore pianificabili e Colab può calcolare;
 *  - tempo pieno e casi dubbi: solo segnalati, si decide in «Prepara la settimana»;
 *  - i turni A/B/C della scheda e le altre settimane non cambiano.
 * Se l'orario torna quello solito l'adattamento si toglie da solo. Un turno cambiato a mano vince sempre e il programma toglie
 * le ferie che aveva messo. Settimane validate, pubblicate o passate: mai toccate.
 * Registro: D.adatta_fissi_v438[settimana][nome] = {k:modello, giorni:{MER:{prima,dopo,ferie:[{dal,al}],stato:'auto'|'mano'}}}.
 * Un solo modello per la settimana, come vuole Colab: se si adatta il turno A, il file di quella settimana propone solo A.
 * plan(D) è una lettura pura; sync(D) applica; ensure() è usata dalle pagine (Prepara e creazione del file).
 */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVFissi=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],SRC='fissi438',KEY='adatta_fissi_v438',FINAL=['validata','pubblicata'];
const req=(g,f)=>root[g]||(typeof require==='function'?(()=>{try{return require(f);}catch(_){return null;}})():null);
const F=()=>req('GOPVFuori','./fuori392.js'),X=()=>req('GOPVDisp','./disponibilita100.js'),WA=()=>req('GOPVWeekAudit','./week-audit83.js'),B=()=>req('GOPV86','./productivity86.js');
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d;};
const tm=t=>{const m=/^(\d{1,2}):(\d{2})/.exec(String(t||''));return m?+m[1]*60+ +m[2]:null;};
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const iso=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const today=()=>{const t=root.GOPV_TEST_TODAY;if(iso(t))return t;const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const segs=r=>{const o=[];for(const i of [1,2,3,4]){const a=tm(r?.['e'+i]),b=tm(r?.['u'+i]);if(a!=null&&b!=null&&b>a)o.push([a,b]);}return o.sort((p,q)=>p[0]-q[0]);};
const mins=L=>L.reduce((t,[a,b])=>t+b-a,0),txt=L=>L.map(([a,b])=>hh(a)+'–'+hh(b)).join(' / '),same=(p,q)=>JSON.stringify(p)===JSON.stringify(q);
const clip=(L,da,a)=>L.map(([x,y])=>[Math.max(x,da),Math.min(y,a)]).filter(([x,y])=>y>x);
/** Pezzi del turno originale che non si lavorano più. */
function lost(L,da,a){const o=[];for(const [x,y] of L){if(x<da)o.push([x,Math.min(y,da)]);if(y>a)o.push([Math.max(x,a),y]);}return o;}
const giorniC=p=>Math.max(1,Math.min(7,Math.round(num(p?.giorni_lav_contratto)>0?num(p.giorni_lav_contratto):7-num(p?.riposi_min,2))));
const full=D=>{try{return num(B().fullTimeHours(D),40)||40;}catch(_){return num(D?.ore_full_time,40)||40;}};
const final=D=>FINAL.includes(D?.week_status_by_week?.[D?.week_start]||D?.week_status);
const active=D=>iso(D?.week_start)&&!final(D)&&add(D.week_start,6)>=today();
const open=(c,g)=>{if(c?.chiuso_gg?.[g])return null;const a=tm(c?.apertura_gg?.[g]||c?.apertura||'09:00'),b=tm(c?.chiusura_gg?.[g]||c?.chiusura||'21:00');return a!=null&&b!=null&&b>a?[a,b]:null;};
const effective=D=>{try{return WA().effectiveConfig(D);}catch(_){return D?.scheduler_cfg||{};}};
const rec=(D,n)=>D?.[KEY]?.[D.week_start]?.[n]||null;
const rowOf=(D,g,n)=>(D.entries?.[g]||[]).find(r=>r?.dipendente===n)||null;
const evOf=(D,n,d)=>{const e=D?.ferie_annuali?.[d.slice(0,4)]?.[n]?.[d];return e&&typeof e==='object'&&e.tipo?e:null;};

/** Giorni della settimana con apertura diversa dalla regola generale: {MER:{date,op,usual,win(nome)}}. */
function special(D,cfg){const gen=D.scheduler_cfg||{},out={},W=(()=>{try{return F().windows(D,cfg);}catch(_){return [];}})();
 DAYS.forEach((g,i)=>{const op=open(cfg,g),us=open(gen,g);if(!op||!us||same(op,us))return;const date=add(D.week_start,i);
  out[g]={date,op,usual:us,win:n=>{let [a,b]=op;for(const x of W){if(x.g!==g||!x.ammessi.includes(n))continue;if(x.tipo==='pre')a=Math.min(a,tm(x.da));else b=Math.max(b,tm(x.a));}return [a,b];}};});
 return out;}
/** Cosa serve per una persona: null (niente) oppure {k,giorni:{g:{prima,dopo,perso,ferie,motivo}},auto}. force = adatta anche il tempo pieno. */
function need(D,n,SP,cfg){const p=D.turni_db?.[n];if(!p||p.fless||p.escluso_pianificazione||!Object.keys(SP).length)return null;
 const off=new Set(p.off_days_fissi||[]),w=D.week_start,inizio=p.data_inizio_contratto||p.data_assunzione||'',fine=p.data_fine_contratto||'';
 const can=g=>{const d=add(w,DAYS.indexOf(g));return !off.has(g)&&!(p.wk_disponibile===false&&(g==='SAB'||g==='DOM'))&&!(inizio&&d<inizio)&&!(fine&&d>fine);};
 const away=g=>{const e=evOf(D,n,add(w,DAYS.indexOf(g))),c=X().classify(e);if(c.attivo&&c.giornata)return true;const r=rowOf(D,g,n);return !!r&&!!String(r.causale||'').trim();};
 const cand=[];
 for(const k of ['A','B','C']){const T=DAYS.map(g=>[g,segs(p.turni?.[k]?.[g])]).filter(([g,L])=>L.length&&can(g));if(!T.length)continue;
  const gg={};let normBad=0,loss=0;
  for(const [g,L] of T){const op=open(cfg,g);if(!op||away(g))continue;if(L[0][0]>=op[0]&&L[L.length-1][1]<=op[1])continue;// ci sta: niente da fare
   const s=SP[g];if(!s||L[0][0]<s.usual[0]||L[L.length-1][1]>s.usual[1]){normBad++;continue;}// non sta nemmeno nell'orario solito
   const [da,a]=s.win(n),dopo=clip(L,da,a),perso=mins(L)-mins(dopo);gg[g]={date:s.date,op:s.op,prima:L,dopo,perso,via:lost(L,da,a)};loss+=perso;}
  cand.push({k,T,gg,normBad,loss});}
 if(!cand.length)return null;cand.sort((a,b)=>a.normBad-b.normBad||a.loss-b.loss||a.k.localeCompare(b.k));
 const c=cand[0];if(!Object.keys(c.gg).length)return null;// un modello ci sta tutta la settimana: Colab usa quello
 const lim=cfg?.rules_v61?.limiti||{},minT=Math.round(num(lim.min_ore_turno,num(cfg?.min_turno_h,3))*60);
 // ore dei modelli oltre il contratto (es. 6 giorni da 6 h su 35 h): quelle non sono ore perse
 let extra=Math.max(0,c.T.reduce((t,[,L])=>t+mins(L),0)-Math.round(num(p.fte)*60));
 const part=num(p.fte)<full(D)-1e-6,scelta=c.T.length>giorniC(p);
 for(const g of DAYS){const x=c.gg[g];if(!x)continue;const e=evOf(D,n,x.date),ce=X().classify(e);
  if(mins(x.dopo)<minT)x.motivo=`resterebbero solo ${hh(mins(x.dopo))} ore, meno del turno minimo`;
  else if(e&&e.source!==SRC&&ce.stato!=='respinto')x.motivo='in quel giorno c’è già un permesso o un’indisponibilità';
  else if(scelta)x.motivo=`il turno fisso ha ${c.T.length} giorni e il contratto ${giorniC(p)}: in quel giorno può stare a riposo`;
  else if(!part)x.motivo='tempo pieno: decidi tu se scalare le ore';
  const cut=Math.min(extra,x.perso);extra-=cut;let left=x.perso-cut;x.ferie=[];
  for(const [a,b] of x.via){if(left<=0)break;const m=Math.min(left,b-a);x.ferie.push(a<x.dopo[0]?.[0]?[b-m,b]:[a,a+m]);left-=m;}}
 return {k:c.k,giorni:c.gg,part};}

const nota=L=>'FERIE '+L.map(([a,b])=>hh(a)+'-'+hh(b)).join(' ');
const senzaNota=s=>String(s||'').split(' | ').filter(x=>!/^FERIE \d\d:\d\d-/.test(x)).join(' | ');
function writeRow(D,g,n,L,note,rigidi){D.entries=D.entries||{};const list=D.entries[g]=Array.isArray(D.entries[g])?D.entries[g]:[],grp=String(D.turni_db?.[n]?.gruppo_presidio||'').trim();
 let r=rowOf(D,g,n);if(!r){r=list.find(q=>!q.dipendente&&!q.causale&&!q.turno&&(q._grp||'')===grp&&!segs(q).length);
  if(r)r.dipendente=n;else{r={_grp:grp,_slot:list.filter(q=>q._grp===grp).length,dipendente:n,turno:'',dept:grp,note:'',pda:'',causale:'',solver_mode:'auto'};list.push(r);}}
 for(const i of [1,2,3,4]){r['e'+i]=L[i-1]?hh(L[i-1][0]):'';r['u'+i]=L[i-1]?hh(L[i-1][1]):'';}
 r.turno='';r.generated_by_solver=false;delete r.riposo_esplicito;delete r.manuale_v97;r.adattato_v438=true;if(!rigidi)r.solver_mode='locked';
 r.note=[senzaNota(r.note),note].filter(Boolean).join(' | ');return r;}
function clearRow(D,g,n,segsOurs){const r=rowOf(D,g,n);if(!r)return;r.note=senzaNota(r.note);
 if(segsOurs&&same(segs(r),segsOurs)){for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}r.turno='';if(r.adattato_v438&&r.solver_mode==='locked')r.solver_mode='auto';}
 delete r.adattato_v438;}
const parse=L=>(L||[]).map(([a,b])=>[a,b]);
function putEvent(D,n,date,L){const p=D.turni_db[n],fa=D.ferie_annuali=D.ferie_annuali||{},m=((fa[date.slice(0,4)]??={})[n]??={}),fs=L.map(([a,b])=>({dal:hh(a),al:hh(b)}));
 m[date]={tipo:'permesso_ore',sottotipo:'ferie',ore:Math.round(mins(L)/60*100)/100,note:'Turno fisso adattato all’orario del negozio',stato:'approvato',presidio:false,employee_id:p.employee_id||'',event_id:'fissi-'+(p.employee_id||n.replace(/\W+/g,'_'))+'-'+date,
  updated_at:new Date().toISOString(),source:SRC,tipo_richiesta:'fascia',fasce_orarie:fs,fascia_dal:fs[0]?.dal||'',fascia_al:fs[0]?.al||''};}
function rmEvent(D,n,date){const y=D.ferie_annuali?.[date.slice(0,4)],m=y?.[n];if(m?.[date]?.source!==SRC)return false;delete m[date];if(!Object.keys(m).length)delete y[n];return true;}

/** Operazioni da fare: [{op:'adatta'|'togli'|'mano', n, g, date, x, k}] e stato da mostrare (items). Non scrive nulla. */
function plan(D){const ops=[],items=[];if(!iso(D?.week_start))return {ops,items};const cfg=effective(D),SP=special(D,cfg),R=D[KEY]?.[D.week_start]||{},on=active(D);
 for(const n of new Set([...Object.keys(D.turni_db||{}),...Object.keys(R)])){const nd=D.turni_db?.[n]?need(D,n,SP,cfg):null,old=R[n];
  for(const g of DAYS){const x=nd?.giorni[g],o=old?.giorni?.[g],date=add(D.week_start,DAYS.indexOf(g)),r=rowOf(D,g,n),cur=segs(r);
   if(!x&&!o||!on&&!o)continue;const it={n,g,date,k:nd?.k||old?.k,op:SP[g]?.op||null,usual:SP[g]?.usual||null,prima:x?.prima||o?.prima,dopo:x?.dopo||o?.dopo,ferie:x?.ferie||o?.ferie||[]};
   if(!x){if(on&&o)ops.push({op:'togli',n,g,date,o});continue;}
   if(o?.stato==='mano'){items.push({...it,stato:'mano',cur});continue;}
   if(o&&cur.length&&!same(cur,o.dopo)&&!same(cur,x.dopo)&&!same(cur,x.prima)){if(on)ops.push({op:'mano',n,g,date,o,k:nd.k,x});items.push({...it,stato:'mano',cur});continue;}
   if(!o&&cur.length&&!same(cur,x.prima)&&!same(cur,x.dopo))continue;// turno già deciso (a mano o da Colab)
   if(!o&&r&&(r.riposo_esplicito||r.solver_mode==='locked'||r.manuale_v97&&cur.length))continue;
   const auto=o?.stato==='auto'&&o.scelto||!x.motivo;
   if(!auto){items.push({...it,stato:'segnala',motivo:x.motivo,corto:/turno minimo/.test(x.motivo),occupato:/già un permesso/.test(x.motivo)});continue;}
   const e=evOf(D,n,date),tolte=!!o&&(o.senza_ferie||o.ferie.length&&e?.source!==SRC)&&same(o.dopo,x.dopo),ferie=tolte?[]:x.ferie;
   if(!same(cur,x.dopo)||!o||!same(o.ferie,ferie)||old.k!==nd.k)ops.push({op:'adatta',n,g,date,k:nd.k,x:{...x,ferie},senza:tolte,scelto:!!o?.scelto});
   items.push({...it,ferie,senza_ferie:tolte,stato:'auto'});}}
 return {ops:on?ops:[],items};}
function put(D,n,k,g,v){const W=((D[KEY]??={})[D.week_start]??={}),P=W[n]??={k,giorni:{}};P.k=k;P.giorni[g]=v;}
function drop(D,n,g){const W=D[KEY]?.[D.week_start],P=W?.[n];if(!P)return;delete P.giorni[g];if(!Object.keys(P.giorni).length)delete W[n];if(!Object.keys(W).length)delete D[KEY][D.week_start];if(!Object.keys(D[KEY]).length)delete D[KEY];}
/** Applica le operazioni di plan(). Ritorna l'elenco (vuoto = niente di cambiato). */
function sync(D){const {ops}=plan(D);if(!ops.length)return ops;const rig=effective(D)?.fissi_rigidi!==false;
 for(const z of ops){
  if(z.op==='togli'){if(z.o.stato!=='mano')clearRow(D,z.g,z.n,parse(z.o.dopo));rmEvent(D,z.n,z.date);drop(D,z.n,z.g);continue;}
  if(z.op==='mano'){clearRow(D,z.g,z.n,null);rmEvent(D,z.n,z.date);put(D,z.n,z.k,z.g,{prima:z.x.prima,dopo:z.x.dopo,ferie:[],stato:'mano'});continue;}
  writeRow(D,z.g,z.n,z.x.dopo,z.x.ferie.length?nota(z.x.ferie):'',rig);if(z.x.ferie.length)putEvent(D,z.n,z.date,z.x.ferie);else rmEvent(D,z.n,z.date);
  put(D,z.n,z.k,z.g,{prima:z.x.prima,dopo:z.x.dopo,ferie:z.x.ferie,stato:'auto',...(z.senza?{senza_ferie:true}:{}),...(z.scelto?{scelto:true}:{})});}
 return ops;}
/** «Gestisco a mano»: via il turno adattato e le ferie automatiche; il programma non ci torna più in quella data. */
function manual(D,n,g){const it=plan(D).items.find(x=>x.n===n&&x.g===g);if(!it)return false;const o=rec(D,n)?.giorni?.[g];
 if(o&&o.stato!=='mano')clearRow(D,g,n,parse(o.dopo));rmEvent(D,n,it.date);put(D,n,it.k,g,{prima:it.prima,dopo:it.dopo,ferie:[],stato:'mano'});return true;}
/** «Adatta»: applica (anche al tempo pieno) o torna in automatico dopo una gestione a mano. */
function adapt(D,n,g){const o=rec(D,n)?.giorni?.[g],it=plan(D).items.find(x=>x.n===n&&x.g===g);if(!it||it.corto||it.occupato)return false;
 const r=rowOf(D,g,n);if(r){for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}r.turno='';delete r.manuale_v97;delete r.riposo_esplicito;if(o)r.solver_mode='auto';}
 put(D,n,it.k,g,{prima:it.prima,dopo:it.dopo,ferie:[],stato:'auto',scelto:true});sync(D);return true;}
/** Cella scritta o svuotata dalla persona (ui90-week-model.writeCell): da quel momento decide lei. */
function touched(D,n,g){const o=rec(D,n)?.giorni?.[g];if(!o||o.stato==='mano')return;const d=add(D.week_start,DAYS.indexOf(g));rmEvent(D,n,d);const r=rowOf(D,g,n);if(r){r.note=senzaNota(r.note);delete r.adattato_v438;if(r.solver_mode==='locked'&&!r.riposo_esplicito)r.solver_mode='auto';}
 o.stato='mano';o.ferie=[];delete o.scelto;delete o.senza_ferie;}
/** File per Colab: nella settimana con un turno adattato la persona usa un solo modello (stesso formato di dip.db). */
function onlyModel(D,n,db){const R=rec(D,n);if(!R||!db||!Object.values(R.giorni).some(x=>x.stato==='auto'))return db;const out={};for(const [g,m] of Object.entries(db))out[g]=m&&typeof m==='object'&&R.k in m?{[R.k]:m[R.k]}:m;return out;}

/** Dalle pagine: allinea e avvisa. Un'unica modifica nella cronologia. */
let busy=false;
function ensure(){const U=root.GOPVUI;if(busy||!U?.commit)return 0;const D=U.state();let ops;try{ops=plan(D).ops;}catch(e){console.warn('turni fissi',e);return 0;}if(!ops.length)return 0;busy=true;
 try{U.commit(D=>{sync(D);try{root.v63NormalizeCalendar?.(true);}catch(_){}});}finally{busy=false;}
 for(const g of new Set(ops.map(z=>z.g)))try{root.renderDay?.(g);}catch(_){}
 const a=ops.filter(z=>z.op==='adatta').length,t=ops.filter(z=>z.op==='togli').length;
 if(a||t)root.notify?.([a?`${a} ${a===1?'turno fisso adattato':'turni fissi adattati'} all’orario del negozio`:'',t?`${t} ${t===1?'adattamento tolto':'adattamenti tolti'}: l’orario è tornato quello solito`:''].filter(Boolean).join(' · ')+'.');
 return ops.length;}
return {SRC,KEY,plan,sync,need,special,manual,adapt,touched,onlyModel,ensure,txt,mins,active};});
