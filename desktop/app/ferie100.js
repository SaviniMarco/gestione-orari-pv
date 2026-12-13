/* Ferie predittive (EV-19, blocco D del piano evoluzione, mandato Marco 12/12).
 * Prima di approvare una richiesta: che cosa succede alle settimane toccate, anche future e senza orario.
 * Nessuna modifica al database: si lavora su una copia. Nessuna approvazione automatica.
 * Fonti: calendario (aperture e presidio minimo per data, GOPVCal.resolveDay), anagrafica (FTE, giorni di contratto, giorni
 * liberi fissi, chiavi), assenze già approvate (D.ferie_annuali), attività operative (GOPVRisorse.operativeMin).
 * Modello volutamente semplice e leggibile (non è il motore): per ogni giorno aperto persone disponibili contro il picco del
 * presidio minimo e contro le chiavi; per la settimana ore contrattuali disponibili contro ore minime (presidio + attività).
 */
(function(root,factory){const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
 const api=factory(()=>root.GOPVCal||req('./calendario330.js'),()=>root.GOPVRisorse||req('./risorse100.js'));
 if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVFerie=api;})(typeof window!=='undefined'?window:globalThis,function(CAL,RS){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const ABS=new Set(['ferie','permesso','malattia','formazione','congedo','assenza','aspettativa','festivita','indisp_giornata','infortunio','maternita','paternita','legge104','lutto','donazione_sangue']);
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const add=(iso,n)=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d);};
const monday=iso=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d);};
const dow=iso=>DAYS[(new Date(iso+'T12:00:00').getDay()+6)%7];
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const pt=t=>{const m=String(t||'').match(/^(\d{1,2})[:.](\d\d)$/);return m?+m[1]*60+ +m[2]:-1;};
// stessi stati del controllo finale (week-audit83 _normStatoPermesso); stato mancante = approvato (come Ferie e assenze)
const norm=e=>{const s=String(e?.stato||'approvato').trim().toLowerCase();if(['approvato','approvata','approved','accettato','accettata'].includes(s))return 'approvato';
 if(['respinto','respinta','rifiutato','rifiutata','rejected','declined','negato','negata','annullato','annullata'].includes(s))return 'respinto';return 'da_approvare';};
const approved=e=>norm(e)==='approvato';
// AU-03 (audit 13/12): persone pianificabili (anche il direttore escluso dal presidio: può aprire e chiudere); il presidio usa
// solo chi conta nel presidio. Il rapporto di lavoro si verifica GIORNO PER GIORNO (GOPVRisorse.contractActive: assunzione,
// inizio/fine contratto, cessazione): prima un assunto ad aprile contava a marzo.
const planned=D=>Object.keys(D.turni_db||{}).filter(n=>{const p=D.turni_db[n];return p&&!p.escluso_pianificazione&&(p.pianificazione||'auto')!=='esclusa';});
const people=D=>planned(D).filter(n=>D.turni_db[n].escluso_presidio!==true);
const activeOn=(D,n,date)=>{const p=D.turni_db?.[n];if(!p)return false;const R=RS();return R&&R.contractActive?R.contractActive(p,date):!p.cessato;};
function absentOn(D,n,date,extra){if(extra&&extra.nome===n&&extra.date.has(date))return true;
 const e=D.ferie_annuali?.[date.slice(0,4)]?.[n]?.[date];return !!(e&&typeof e==='object'&&ABS.has(String(e.tipo||'').toLowerCase())&&e.lavorata!==true&&approved(e));}
/** Fasce in cui la persona non c'è (permesso a ore, indisponibilità oraria; anche la richiesta simulata con fascia). */
function rangesOn(D,n,date,extra){const out=[];if(extra&&extra.nome===n&&extra.date.has(date)&&extra.ranges)out.push(...extra.ranges);
 const e=D.ferie_annuali?.[date.slice(0,4)]?.[n]?.[date];if(e&&typeof e==='object'&&approved(e)&&e.lavorata!==true){const arr=Array.isArray(e.fasce_orarie)?e.fasce_orarie.map(x=>[pt(x.dal),pt(x.al)]):[[pt(e.fascia_dal),pt(e.fascia_al)]];
  for(const [x,y] of arr)if(x>=0&&y>x)out.push([x,y]);}return out;}
/** Assente per tutto il giorno (un permesso a ore non lo è: vedi rangesOn). */
function fullAbsent(D,n,date,extra){if(extra&&extra.nome===n&&extra.date.has(date)&&!extra.ranges)return true;
 const e=D.ferie_annuali?.[date.slice(0,4)]?.[n]?.[date];return !!(e&&typeof e==='object'&&ABS.has(String(e.tipo||'').toLowerCase())&&e.lavorata!==true&&approved(e)&&!rangesOn(D,n,date,null).length);}
const freeAt=(D,n,date,extra,t)=>!fullAbsent(D,n,date,extra)&&!rangesOn(D,n,date,extra).some(([x,y])=>x<=t&&t<y);
const up=s=>String(s||'').trim().toUpperCase();
function canCash(p,gn){const en=[p.gruppo_presidio,...(p.reparti_abilitati||[])].map(up);return !!p.indennita_cassa||en.includes(gn);}
/** Giorno risolto dal calendario: {aperto, a, b, picco (persone minime contemporanee), ore_min (ore-persona minime)}. */
function dayNeed(D,date){const C=CAL();const r=C?C.resolveDay(D,date):null,cfg=D.scheduler_cfg||{},g=dow(date);
 const o=r?r.orari.v:(cfg.chiuso_gg?.[g]?{chiuso:true}:{apertura:cfg.apertura_gg?.[g]||cfg.apertura||'09:00',chiusura:cfg.chiusura_gg?.[g]||cfg.chiusura||'21:00'});
 if(!o||o.chiuso)return {aperto:false,picco:0,ore_min:0};
 const a=pt(o.apertura||o.a||o.dalle),b=pt(o.chiusura||o.b||o.alle);if(a<0||b<=a)return {aperto:false,picco:0,ore_min:0};
 const base=r?num(r.presidio_min.v,3):num(cfg.presidio_min_default,3),fasce=(r?r.presidio_fasce.v:cfg.presidio_min_fasce?.[g])||{};
 let picco=0,ore=0;for(let h=Math.floor(a/60)*60;h<b;h+=60){const k=pad(h/60)+':00',mn=Math.max(0,num(fasce[k],base));const dur=Math.min(b,h+60)-Math.max(a,h);if(dur<=0)continue;picco=Math.max(picco,mn);ore+=mn*dur/60;}
 return {aperto:true,a,b,picco,ore_min:ore};}
/** Una settimana (lunedì ISO), con o senza la richiesta extra={nome,date:Set}. Nessuna scrittura su D. */
function weekCheck(D,week,extra){const P=people(D),ALL=planned(D),lim=D.scheduler_cfg?.rules_v61?.limiti||{},cfg=D.scheduler_cfg||{},R=RS();
 const maxDay=num(lim.max_ore_giorno,num(cfg.max_turno_h,8));const kA=Math.max(0,Math.round(num(lim.apertura_min_chiavi,num(cfg.apertura_min_chiavi,1))));const kC=Math.max(0,Math.round(num(lim.chiusura_min_chiavi,num(cfg.chiusura_min_chiavi,1))));
 const occ=R&&R.hasActivities(D)?R.occurrences(D,week,g=>{const nd=dayNeed(D,add(week,DAYS.indexOf(g)));return nd.aperto?{a:nd.a,b:nd.b}:null;}).filter(o=>o.obbligatoria!==false&&o.giorno):[];
 const h={dbFor:n=>D.turni_db?.[n]||{}};
 const cashG=(D.gruppi_presidio||[]).filter(g=>(g.solo_cassa||up(g.nome)==='CASSA')&&g.vincolo_min_attivo!==false&&!g.escludi);
 const days=[],issues=[];let oreMin=0;
 for(let i=0;i<7;i++){const date=add(week,i),g=DAYS[i],nd=dayNeed(D,date),dl=`${g} ${date.slice(8)}/${date.slice(5,7)}`;if(!nd.aperto){days.push({date,g,aperto:false});continue;}
  // in servizio quel giorno: contratto valido, non giorno libero fisso, weekend se disponibile, non assente tutto il giorno
  const base=ALL.filter(n=>activeOn(D,n,date)&&!fullAbsent(D,n,date,extra)&&!(D.turni_db[n].off_days_fissi||[]).includes(g)&&!((g==='SAB'||g==='DOM')&&D.turni_db[n].wk_disponibile===false));
  // presidio (stima prudente come prima): chi conta nel presidio e non ha nemmeno un'assenza a ore quel giorno
  const av=base.filter(n=>P.includes(n)&&!absentOn(D,n,date,extra));
  // chiavi al primo ingresso e all'ultima uscita: attività obbligatorie prima dell'apertura / dopo la chiusura (AU-01)
  const dOcc=occ.filter(o=>o.giorno===g),pre=dOcc.filter(o=>o.da<nd.a),post=dOcc.filter(o=>o.a>nd.b);
  const tA=pre.length?Math.min(...pre.map(o=>o.da)):nd.a,tC=post.length?Math.max(...post.map(o=>o.a)):nd.b;
  const actAt=(t,first)=>dOcc.filter(o=>first?o.da===t:o.a===t).filter(o=>o.def?.apertura_chiusura!==false);
  const holders=(flag,t,first,outside)=>base.filter(n=>D.turni_db[n][flag]&&freeAt(D,n,date,extra,first?t:t-1)&&(!outside||actAt(t,first).some(o=>R.enabledFor(o.def,n,h))));
  const ka=holders('chiavi_apertura',tA,true,tA<nd.a).length,kc=holders('chiavi_chiusura',tC,false,tC>nd.b).length;
  const cap=av.length*maxDay;oreMin+=nd.ore_min;
  const d={date,g,aperto:true,disponibili:av.length,picco:nd.picco,ore_min:nd.ore_min,capacita:cap,chiavi_apertura:ka,chiavi_chiusura:kc};
  if(av.length<nd.picco)issues.push({date,tipo:'persone',msg:`${dl}: ${av.length} persone disponibili, ne servono almeno ${nd.picco} insieme`});
  else if(cap<nd.ore_min)issues.push({date,tipo:'ore_giorno',msg:`${dl}: ${Math.round(cap)} ore possibili contro ${Math.round(nd.ore_min)} di presidio minimo`});
  const lab=(t,L)=>L.length?` alle ${String(Math.floor(t/60)).padStart(2,'0')}:${pad(t%60)} (${L.map(o=>o.nome).join(', ')})`:'';
  if(kA&&ka<kA)issues.push({date,tipo:'chiavi',msg:`${dl}: chiavi per l'apertura${lab(tA,tA<nd.a?actAt(tA,true):[])} ${ka} su ${kA}`});
  if(kC&&kc<kC)issues.push({date,tipo:'chiavi',msg:`${dl}: chiavi per la chiusura${lab(tC,tC>nd.b?actAt(tC,false):[])} ${kc} su ${kC}`});
  // unico cassiere assente: cassa minima contro chi può stare in cassa quel giorno
  for(const cg of cashG){const mn=Math.max(0,Math.round(num(cg.min_persone??cg.min,1))),gn=up(cg.nome),n=av.filter(x=>canCash(D.turni_db[x],gn)).length;
   if(mn>0&&n<mn)issues.push({date,tipo:'cassa',msg:`${dl}: cassa ${n} persone abilitate, minimo ${mn}`});}
  // attività obbligatorie del giorno: persone abilitate in servizio e libere nell'orario dell'attività
  for(const o of dOcc){const need=Math.max(0,o.persone_min||0);if(!need)continue;const ok=base.filter(n=>R.enabledFor(o.def,n,h)&&freeAt(D,n,date,extra,o.da));
   if(ok.length<need)issues.push({date,tipo:'attivita',msg:`${dl}: ${o.nome} richiede ${need} ${need===1?'persona abilitata':'persone abilitate'}, disponibili ${ok.length}`});}
  days.push(d);}
 // ore della settimana: quota contratto per giorno lavorabile non assente (FTE / giorni di contratto), al massimo l'FTE; solo i
 // giorni in cui il contratto è valido (AU-03: assunto/cessato in settimana = quota dei giorni di contratto)
 let ore=0;for(const n of P){const p=D.turni_db[n],fte=num(p.fte,40),gc=Math.max(1,num(p.giorni_lav_contratto,5));let lost=0,work=0;
  for(const d of days){if(!d.aperto)continue;if((p.off_days_fissi||[]).includes(d.g)||!activeOn(D,n,d.date))continue;work++;if(absentOn(D,n,d.date,extra))lost++;}
  ore+=Math.max(0,Math.min(fte,fte*Math.min(work,gc)/gc)-fte*lost/gc);}
 const att=R&&R.hasActivities(D)?R.operativeMin(D,week)/60:0,need=oreMin+att,margin=ore-need;
 if(margin<0)issues.push({date:week,tipo:'ore_settimana',msg:`Settimana: ${Math.round(ore)} ore contrattuali disponibili contro ${Math.round(need)} minime (presidio${att?' + attività':''})`});
 const esito=issues.length?'rosso':need>0&&margin<need*0.1?'giallo':'verde';
 return {week,days,ore_disponibili:Math.round(ore*100)/100,ore_minime:Math.round(need*100)/100,ore_attivita:Math.round(att*100)/100,margine:Math.round(margin*100)/100,esito,problemi:issues};}
function datesOf(dal,al,D,nome){const out=new Set();for(let d=dal;d<=al;d=add(d,1)){const g=dow(d);if((D.turni_db?.[nome]?.off_days_fissi||[]).includes(g))continue;if(dayNeed(D,d).aperto)out.add(d);}return out;}
const RANK={verde:0,giallo:1,rosso:2};
/** Simula una richiesta {nome, dal, al}: settimane toccate prima e dopo, esito complessivo, periodi alternativi. */
function simulate(D,req,{alternative=3,raggio=6}={}){const nome=req.nome,dal=req.dal,al=req.al||req.dal,rng=(pt(req.fascia_dal)>=0&&pt(req.fascia_al)>pt(req.fascia_dal))?[[pt(req.fascia_dal),pt(req.fascia_al)]]:null;
 const dates=datesOf(dal,al,D,nome),weeks=[...new Set([...dates].map(monday))].sort();if(!weeks.length)weeks.push(monday(dal));
 const rows=weeks.map(w=>({week:w,prima:weekCheck(D,w,null),dopo:weekCheck(D,w,{nome,date:dates,ranges:rng})}));
 const peggiore=rows.reduce((z,r)=>RANK[r.dopo.esito]>RANK[z]?r.dopo.esito:z,'verde');
 const nuovi=rows.flatMap(r=>r.dopo.problemi.filter(p=>!r.prima.problemi.some(q=>q.msg===p.msg)));
 const alt=[];if(alternative&&(peggiore!=='verde')){const len=Math.round((new Date(al+'T12:00:00')-new Date(dal+'T12:00:00'))/864e5);
  for(let k=1;k<=raggio;k++)for(const s of [k,-k]){const d0=add(dal,7*s),d1=add(d0,len),ds=datesOf(d0,d1,D,nome);if(!ds.size)continue;
   const ws=[...new Set([...ds].map(monday))];const ch=ws.map(w=>weekCheck(D,w,{nome,date:ds}));const worst=ch.reduce((z,c)=>RANK[c.esito]>RANK[z]?c.esito:z,'verde');
   if(RANK[worst]<RANK[peggiore])alt.push({dal:d0,al:d1,esito:worst,margine:Math.min(...ch.map(c=>c.margine)),spostamento_settimane:s});}
  alt.sort((p,q)=>RANK[p.esito]-RANK[q.esito]||Math.abs(p.spostamento_settimane)-Math.abs(q.spostamento_settimane)||q.margine-p.margine);}
 // stima preliminare: la verifica completa della fattibilità è «Prepara la settimana» (controllo preventivo) e il controllo finale
 return {stima:true,nome,dal,al,giorni_lavorativi:dates.size,settimane:rows,esito:peggiore,nuovi_problemi:nuovi,alternative:alt.slice(0,alternative)};}
/** Calendario di sostenibilità: n settimane da `from` (lunedì), senza nessuna richiesta aggiunta. */
function sustainability(D,from,n=8){const w0=monday(from);return Array.from({length:n},(_,i)=>weekCheck(D,add(w0,7*i),null));}
/** Giorni consecutivi in attesa della stessa persona attorno a una data: la «richiesta» da simulare. */
function pendingRequest(D,nome,date){const pend=d=>{const e=D.ferie_annuali?.[d.slice(0,4)]?.[nome]?.[d];return !!(e&&typeof e==='object'&&norm(e)==='da_approvare');};
 if(!pend(date))return null;let a=date,b=date;for(let i=0;i<40&&pend(add(a,-1));i++)a=add(a,-1);for(let i=0;i<40&&pend(add(b,1));i++)b=add(b,1);return {nome,dal:a,al:b};}
return {simulate,sustainability,weekCheck,dayNeed,pendingRequest,absentOn,monday};
});
