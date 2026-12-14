/* Ferie predittive (EV-19, blocco D del piano evoluzione, mandato Marco 12/12).
 * Prima di approvare una richiesta: che cosa succede alle settimane toccate, anche future e senza orario.
 * Nessuna modifica al database: si lavora su una copia. Nessuna approvazione automatica.
 * Fonti: calendario (aperture e presidio minimo per data, GOPVCal.resolveDay), anagrafica (FTE, giorni di contratto, giorni
 * liberi fissi, chiavi), assenze già approvate (D.ferie_annuali), attività operative (GOPVRisorse.operativeMin).
 * Modello volutamente semplice e leggibile (non è il motore): per ogni giorno aperto persone disponibili contro il picco del
 * presidio minimo e contro le chiavi; per la settimana ore contrattuali disponibili contro ore minime (presidio + attività).
 */
(function(root,factory){const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
 const api=factory(()=>root.GOPVCal||req('./calendario330.js'),()=>root.GOPVRisorse||req('./risorse100.js'),()=>root.GOPVDisp||req('./disponibilita100.js'));
 if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVFerie=api;})(typeof window!=='undefined'?window:globalThis,function(CAL,RS,DS){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const add=(iso,n)=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return ymd(d);};
const monday=iso=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d);};
const dow=iso=>DAYS[(new Date(iso+'T12:00:00').getDay()+6)%7];
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const pt=t=>{const m=String(t||'').match(/^(\d{1,2})[:.](\d\d)$/);return m?+m[1]*60+ +m[2]:-1;};
const hh=m=>pad(Math.floor(m/60))+':'+pad(m%60);
const GRAN=15;
// Audit coerenza 14/12: stato degli eventi, permessi a ore, fasce e stato delle regole vengono dal modello condiviso
// (disponibilita100.js, GOPVDisp). Prima qui c'era un modello proprio: un permesso a ore contava come giornata intera
// (CR-01), le attività si controllavano solo al primo minuto (CR-02), i giorni chiusi con attività erano saltati (CR-03),
// le regole delle chiavi «off» erano applicate (CR-04).
const norm=e=>DS().status(e);
// AU-03 (audit 13/12): persone pianificabili (anche il direttore escluso dal presidio: può aprire e chiudere); il presidio usa
// solo chi conta nel presidio. Il rapporto di lavoro si verifica GIORNO PER GIORNO (GOPVRisorse.contractActive).
const planned=D=>Object.keys(D.turni_db||{}).filter(n=>{const p=D.turni_db[n];return p&&!p.escluso_pianificazione&&(p.pianificazione||'auto')!=='esclusa';});
const people=D=>planned(D).filter(n=>D.turni_db[n].escluso_presidio!==true);
const activeOn=(D,n,date)=>{const p=D.turni_db?.[n];if(!p)return false;const R=RS();return R&&R.contractActive?R.contractActive(p,date):!p.cessato;};
/** overlay della richiesta simulata: {nome, date:Set, evento} (vedi simulate). Vecchia forma {nome,date,ranges} accettata. */
function ov(extra){if(!extra||extra.evento||!extra.date)return extra||null;
 return {nome:extra.nome,date:extra.date,evento:extra.ranges?{tipo:'permesso_ore',stato:'approvato',fasce_orarie:extra.ranges.map(([x,y])=>({dal:hh(x),al:hh(y)}))}:{tipo:'ferie',stato:'approvato'}};}
/** Assente quel giorno: qualunque evento approvato (anche a ore). Per le fasce usare GOPVDisp.freeAt. */
function absentOn(D,n,date,extra){return DS().dayInfo(D,n,date,ov(extra)).attivo;}
const fullAbsent=(D,n,date,o)=>{const k=DS().dayInfo(D,n,date,o);return k.attivo&&k.giornata;};
const up=s=>String(s||'').trim().toUpperCase();
function canCash(p,gn){const en=[p.gruppo_presidio,...(p.reparti_abilitati||[])].map(up);return !!p.indennita_cassa||en.includes(gn);}
/** Giorno risolto dal calendario: {aperto, a, b, picco (persone minime contemporanee), ore_min (ore-persona minime), need(sl)}. */
function dayNeed(D,date){const C=CAL();const r=C?C.resolveDay(D,date):null,cfg=D.scheduler_cfg||{},g=dow(date);
 const o=r?r.orari.v:(cfg.chiuso_gg?.[g]?{chiuso:true}:{apertura:cfg.apertura_gg?.[g]||cfg.apertura||'09:00',chiusura:cfg.chiusura_gg?.[g]||cfg.chiusura||'21:00'});
 if(!o||o.chiuso)return {aperto:false,picco:0,ore_min:0};
 const a=pt(o.apertura||o.a||o.dalle),b=pt(o.chiusura||o.b||o.alle);if(a<0||b<=a)return {aperto:false,picco:0,ore_min:0};
 const base=r?num(r.presidio_min.v,3):num(cfg.presidio_min_default,3),fasce=(r?r.presidio_fasce.v:cfg.presidio_min_fasce?.[g])||{};
 const need=sl=>Math.max(0,num(fasce[pad(Math.floor(sl/60))+':00'],base));
 let picco=0,ore=0;for(let h=Math.floor(a/60)*60;h<b;h+=60){const mn=need(h);const dur=Math.min(b,h+60)-Math.max(a,h);if(dur<=0)continue;picco=Math.max(picco,mn);ore+=mn*dur/60;}
 return {aperto:true,a,b,picco,ore_min:ore,need};}
const slotsOf=(a,b)=>{const L=[];for(let s=a;s<b;s+=GRAN)L.push([s,Math.min(GRAN,b-s)]);return L;};
const PL=(n,one,many)=>n===1?one:many;
/** Controllo di un'attività obbligatoria nel giorno (CR-02): fascia per fascia su tutta la durata, con le stesse letture del
 *  motore: alternanza consentita salvo continuità obbligatoria con blocco minimo che copre la fascia (stessa persona);
 *  fascia flessibile = esiste un intervallo libero della durata; monte ore = capacità nelle finestre (persone max). */
function activityIssues(D,o,date,dl,cand,odl,R,h,lv){const out=[],x=o.def||{},DSx=DS(),free=(n,t)=>DSx.freeAt(D,n,date,t,odl);
 const P=x.persone||{},resp=new Set((P.responsabili||[]).map(up)),rmin=Math.max(0,Math.round(num(x.responsabili_min,0)));
 const cont=x.continuita==='obbligatoria',bmin=Math.max(0,Math.round(num(x.blocco_min_min,0)));
 const push=(msg)=>out.push({date,tipo:'attivita',livello:lv,msg:`${dl}: ${msg}`});
 const bands=o.modalita==='matrice'&&o.tipo==='fabbisogno'?(o.fasce||[]).map(f=>({a:f.a,b:f.b,min:f.min})):o.modalita==='fissa'?[{a:o.da,b:o.a,min:Math.max(0,o.persone_min||0)}]:null;
 const span=bands?{a:Math.min(...bands.map(f=>f.a)),b:Math.max(...bands.map(f=>f.b))}:null;
 if(bands){for(const f of bands){if(!(f.b>f.a))continue;const lab=`${o.nome} ${hh(f.a)}–${hh(f.b)}`;
   if(f.min>0){let bad=null;for(const [sl] of slotsOf(f.a,f.b)){const c=cand.filter(n=>free(n,sl)).length;if(c<f.min){bad={sl,c};break;}}
    if(bad)push(`${lab} richiede ${f.min} ${PL(f.min,'persona abilitata','persone abilitate')}, alle ${hh(bad.sl)} ${PL(bad.c,'disponibile','disponibili')} ${bad.c}`);
    else if(cont&&bmin>=f.b-f.a){const c=cand.filter(n=>DSx.freeOver(D,n,date,f.a,f.b,odl)).length;
     if(c<f.min)push(`${lab} richiede la stessa persona per tutta la fascia (continuità obbligatoria): ${c} su ${f.min} libere per tutto l'intervallo`);}}
   if(rmin>0){for(const [sl] of slotsOf(f.a,f.b)){const c=cand.filter(n=>resp.has(up(n))&&free(n,sl)).length;if(c<rmin){push(`${lab}: ${c}/${rmin} ${PL(rmin,'responsabile','responsabili')} alle ${hh(sl)}`);break;}}}}
  for(const n of P.obbligatorie||[]){const k=Object.keys(D.turni_db||{}).find(z=>up(z)===up(n))||n;
   if(!cand.includes(k)||!DSx.freeOver(D,k,date,span.a,span.b,odl))push(`${o.nome} ${hh(span.a)}–${hh(span.b)}: ${k} è obbligatoria ma non è disponibile per tutta l'attività`);}
  return out;}
 const need=Math.max(1,o.persone_min||1),pmax=Math.max(need,o.persone_max||need);
 if(o.modalita==='fascia'){const dur=Math.max(GRAN,o.durata_min||0);let okW=false;
  for(let s=o.da;s+dur<=o.a&&!okW;s+=GRAN){okW=slotsOf(s,s+dur).every(([sl])=>cand.filter(n=>free(n,sl)).length>=need);}
  if(!okW)push(`${o.nome} (${Math.round(dur)} min tra le ${hh(o.da)} e le ${hh(o.a)}) richiede ${need} ${PL(need,'persona abilitata','persone abilitate')}: nessun intervallo libero di quella durata`);
  return out;}
 // monte ore del giorno o matrice a finestre del giorno: capacità delle finestre
 const win=o.modalita==='matrice'?(o.fasce||[]):(o.da>=0&&o.a>o.da?[{a:o.da,b:o.a}]:(o._open?[o._open]:[]));
 const cap=win.reduce((t,f)=>t+slotsOf(f.a,f.b).reduce((z,[sl,st])=>z+Math.min(pmax,cand.filter(n=>free(n,sl)).length)*st,0),0);
 if(cap<o.ore_persona_min)push(`${o.nome}: ${Math.round(o.ore_persona_min/0.6)/100} ore-persona richieste, possibili ${Math.round(cap/0.6)/100} con le persone abilitate libere`);
 return out;}
/** Una settimana (lunedì ISO), con o senza la richiesta extra (overlay {nome,date:Set,evento}). Nessuna scrittura su D. */
function weekCheck(D,week,extra){const P=people(D),ALL=planned(D),lim=D.scheduler_cfg?.rules_v61?.limiti||{},cfg=D.scheduler_cfg||{},R=RS(),X=DS(),o0=ov(extra);
 const maxDay=num(lim.max_ore_giorno,num(cfg.max_turno_h,8));
 const kA=X.ruleNeed(D,'chiavi_apertura'),kC=X.ruleNeed(D,'chiavi_chiusura'),presM=X.ruleMode(D,'presidio_min_generale'),cashM=X.ruleMode(D,'cassa_min');
 const sev=m=>m==='hard'?'errore':'avviso';
 const needs=DAYS.map((g,i)=>dayNeed(D,add(week,i)));
 const occ=R&&R.hasActivities(D)?R.occurrences(D,week,g=>{const nd=needs[DAYS.indexOf(g)];return nd.aperto?{a:nd.a,b:nd.b}:null;}).filter(o=>o.obbligatoria!==false):[];
 const h={dbFor:n=>D.turni_db?.[n]||{}};
 const cashG=(D.gruppi_presidio||[]).filter(g=>(g.solo_cassa||up(g.nome)==='CASSA')&&g.vincolo_min_attivo!==false&&!g.escludi);
 const days=[],issues=[];let oreMin=0;
 for(let i=0;i<7;i++){const date=add(week,i),g=DAYS[i],nd=needs[i],dl=`${g} ${date.slice(8)}/${date.slice(5,7)}`,dOcc=occ.filter(o=>o.giorno===g);
  // CR-03: un giorno chiuso al pubblico con attività autorizzate è un giorno operativo (persone, competenze, chiavi, assenze),
  // senza presidio commerciale. Senza attività resta fuori come prima.
  if(!nd.aperto&&!dOcc.length){days.push({date,g,aperto:false,operativo:false});continue;}
  // in servizio quel giorno: contratto valido, non giorno libero fisso, weekend se disponibile, non assente tutto il giorno
  const base=ALL.filter(n=>activeOn(D,n,date)&&!fullAbsent(D,n,date,o0)&&!(D.turni_db[n].off_days_fissi||[]).includes(g)&&!((g==='SAB'||g==='DOM')&&D.turni_db[n].wk_disponibile===false));
  const av=base.filter(n=>P.includes(n)),free=(n,t)=>X.freeAt(D,n,date,t,o0);
  const d={date,g,aperto:nd.aperto,operativo:!!dOcc.length,disponibili:av.length,picco:nd.picco||0,ore_min:nd.aperto&&presM!=='off'?nd.ore_min:0};
  // chiavi al primo ingresso e all'ultima uscita: attività prima dell'apertura / dopo la chiusura / a negozio chiuso (AU-01)
  const kOcc=dOcc.filter(o=>o.def?.apertura_chiusura!==false&&o.da>=0&&o.a>o.da);
  const pre=kOcc.filter(o=>!nd.aperto||o.da<nd.a),post=kOcc.filter(o=>!nd.aperto||o.a>nd.b);
  const tA=pre.length?Math.min(...pre.map(o=>o.da)):nd.a,tC=post.length?Math.max(...post.map(o=>o.a)):nd.b;
  const outA=!nd.aperto||tA<nd.a,outC=!nd.aperto||tC>nd.b;
  const actAt=(t,first)=>kOcc.filter(o=>first?o.da===t:o.a===t);
  const holders=(flag,t,first,outside)=>base.filter(n=>D.turni_db[n][flag]&&free(n,first?t:t-1)&&(!outside||actAt(t,first).some(o=>R.enabledFor(o.def,n,h))));
  if(tA!==undefined&&tA>=0){const ka=holders('chiavi_apertura',tA,true,outA).length,kc=holders('chiavi_chiusura',tC,false,outC).length;d.chiavi_apertura=ka;d.chiavi_chiusura=kc;
   const lab=(t,L)=>L.length?` alle ${hh(t)} (${L.map(o=>o.nome).join(', ')})`:'';
   if(kA.min&&ka<kA.min)issues.push({date,tipo:'chiavi',livello:kA.severity,msg:`${dl}: chiavi per l'apertura${lab(tA,outA?actAt(tA,true):[])} ${ka} su ${kA.min}${kA.mode==='soft'?' (regola preferenziale)':''}`});
   if(kC.min&&kc<kC.min)issues.push({date,tipo:'chiavi',livello:kC.severity,msg:`${dl}: chiavi per la chiusura${lab(tC,outC?actAt(tC,false):[])} ${kc} su ${kC.min}${kC.mode==='soft'?' (regola preferenziale)':''}`});}
  if(nd.aperto){
   // presidio minimo FASCIA PER FASCIA (CR-01): un permesso a ore toglie la persona solo nella sua fascia
   if(presM!=='off'){oreMin+=nd.ore_min;let worst=null;
    for(const [sl] of slotsOf(nd.a,nd.b)){const nn=nd.need(sl);if(!nn)continue;const c=av.filter(n=>free(n,sl)).length;if(c<nn&&(!worst||c-nn<worst.c-worst.n))worst={sl,c,n:nn};}
    const cap=av.reduce((t,n)=>t+Math.min(maxDay*60,X.freeMinutes(D,n,date,nd.a,nd.b,o0)),0)/60;d.capacita=Math.round(cap*100)/100;
    if(worst)issues.push({date,tipo:'persone',livello:sev(presM),msg:worst.c===av.length?`${dl}: ${av.length} ${PL(av.length,'persona disponibile','persone disponibili')}, ne servono almeno ${worst.n} insieme`
     :`${dl}: ${worst.c} ${PL(worst.c,'persona disponibile','persone disponibili')} alle ${hh(worst.sl)}, ne servono almeno ${worst.n} insieme`});
    else if(cap<nd.ore_min)issues.push({date,tipo:'ore_giorno',livello:sev(presM),msg:`${dl}: ${Math.round(cap)} ore possibili contro ${Math.round(nd.ore_min)} di presidio minimo`});}
   // cassa minima contro chi può stare in cassa, fascia per fascia
   if(cashM!=='off')for(const cg of cashG){const mn=Math.max(0,Math.round(num(cg.min_persone??cg.min,1))),gn=up(cg.nome);if(!mn)continue;
    const cc=av.filter(x=>canCash(D.turni_db[x],gn));let c=cc.length;for(const [sl] of slotsOf(nd.a,nd.b))c=Math.min(c,cc.filter(n=>free(n,sl)).length);
    if(c<mn)issues.push({date,tipo:'cassa',livello:sev(cashM),msg:`${dl}: cassa ${c} persone abilitate, minimo ${mn}`});}}
  // attività obbligatorie del giorno: tutta la durata (CR-02), anche fuori orario e a negozio chiuso (CR-03)
  for(const o of dOcc){const cand=base.filter(n=>R.enabledFor(o.def,n,h));if(nd.aperto)o._open={a:nd.a,b:nd.b};issues.push(...activityIssues(D,o,date,dl,cand,o0,R,h,'errore'));}
  days.push(d);}
 // attività con monte settimanale: capacità sui giorni consentiti
 for(const o of occ.filter(o=>!o.giorno)){const pmax=Math.max(1,o.persone_max||1);let cap=0;
  for(let i=0;i<7;i++){const g=DAYS[i],date=add(week,i),nd=needs[i];if(o.giorni&&!o.giorni.includes(g))continue;
   const W=o.finestre?(o.finestre[g]||[]):(nd.aperto?[{a:nd.a,b:nd.b}]:[]);if(!W.length)continue;
   const cand=ALL.filter(n=>activeOn(D,n,date)&&!fullAbsent(D,n,date,o0)&&!(D.turni_db[n].off_days_fissi||[]).includes(g)&&R.enabledFor(o.def,n,h));
   cap+=W.reduce((t,f)=>t+slotsOf(f.a,f.b).reduce((z,[sl,st])=>z+Math.min(pmax,cand.filter(n=>X.freeAt(D,n,date,sl,o0)).length)*st,0),0);}
  if(cap<o.ore_persona_min)issues.push({date:week,tipo:'attivita',livello:'errore',msg:`Settimana: ${o.nome} ${Math.round(o.ore_persona_min/0.6)/100} ore-persona richieste, possibili ${Math.round(cap/0.6)/100} con le persone abilitate libere`});}
 // ore della settimana (CR-01): quota contratto per giorno lavorabile (FTE / giorni di contratto), al massimo l'FTE, solo nei
 // giorni di contratto valido (AU-03). Si scalano: assenza a giornata = quota del giorno; permesso a ore = minuti riconosciuti
 // (fasce unite, regola del motore e del controllo finale); formazione = ore indicate; indisponibilità = nulla. Giorni
 // chiusi e giorni liberi fissi: nessun effetto (li governa la chiusura / il riposo).
 let ore=0;for(const n of P){const p=D.turni_db[n],fte=num(p.fte,40),gc=Math.max(1,num(p.giorni_lav_contratto,5)),daily=fte/gc;let lost=0,work=0;
  for(const d of days){if(!d.aperto)continue;if((p.off_days_fissi||[]).includes(d.g)||!activeOn(D,n,d.date))continue;work++;
   const k=X.dayInfo(D,n,d.date,o0);if(!k.attivo)continue;
   if(k.riduce==='quota')lost+=daily;else if(k.riduce==='ore')lost+=k.parziale?X.permitMinutes(k.evento)/60:Math.max(0,num(k.evento?.ore,daily));}
  ore+=Math.max(0,Math.min(fte,fte*Math.min(work,gc)/gc)-lost);}
 const att=R&&R.hasActivities(D)?R.operativeMin(D,week)/60:0,need=oreMin+att,margin=ore-need;
 if(margin<0)issues.push({date:week,tipo:'ore_settimana',livello:'errore',msg:`Settimana: ${Math.round(ore)} ore contrattuali disponibili contro ${Math.round(need)} minime (presidio${att?' + attività':''})`});
 for(const p of issues)if(!p.livello)p.livello='errore';
 const hardI=issues.filter(p=>p.livello==='errore');
 const esito=hardI.length?'rosso':issues.length||(need>0&&margin<need*0.1)?'giallo':'verde';
 return {week,stima:true,days,ore_disponibili:Math.round(ore*100)/100,ore_minime:Math.round(need*100)/100,ore_attivita:Math.round(att*100)/100,margine:Math.round(margin*100)/100,esito,problemi:issues};}
/** Giorni della richiesta: aperti al pubblico (lavorativi) e chiusi con attività obbligatorie a cui la persona è abilitata
 *  (operativi, CR-03). Giorni liberi fissi esclusi in entrambi. */
function datesOf(dal,al,D,nome){const out=new Set(),op=new Set(),R=RS(),h={dbFor:n=>D.turni_db?.[n]||{}},occW={};
 for(let d=dal;d<=al;d=add(d,1)){const g=dow(d);if((D.turni_db?.[nome]?.off_days_fissi||[]).includes(g))continue;if(dayNeed(D,d).aperto){out.add(d);continue;}
  if(!(R&&R.hasActivities(D)))continue;const w=monday(d);
  const L=occW[w]||(occW[w]=R.occurrences(D,w,x=>{const nd=dayNeed(D,add(w,DAYS.indexOf(x)));return nd.aperto?{a:nd.a,b:nd.b}:null;}));
  if(L.some(o=>o.giorno===g&&o.obbligatoria!==false&&R.enabledFor(o.def,nome,h)))op.add(d);}
 out.operativi=op;return out;}
const RANK={verde:0,giallo:1,rosso:2};
/** Simula una richiesta {nome, dal, al}: settimane toccate prima e dopo, esito complessivo, periodi alternativi. */
function simulate(D,req,{alternative=3,raggio=6}={}){const nome=req.nome,dal=req.dal,al=req.al||req.dal;
 // la richiesta diventa un evento come quelli registrati (stesso modello: tipo, fasce), applicato a tutti i giorni del periodo
 const fasce=Array.isArray(req.fasce_orarie)&&req.fasce_orarie.length?req.fasce_orarie:(pt(req.fascia_dal)>=0&&pt(req.fascia_al)>pt(req.fascia_dal)?[{dal:req.fascia_dal,al:req.fascia_al}]:null);
 const tipo=String(req.tipo||(fasce?'permesso_ore':'ferie')).toLowerCase(),evento={tipo,stato:'approvato',...(fasce?{fasce_orarie:fasce}:{}),...(req.ore!=null?{ore:req.ore}:{})};
 const all=d0=>{const s=new Set();for(let d=d0[0];d<=d0[1];d=add(d,1))s.add(d);return s;};
 const dates=datesOf(dal,al,D,nome),ops=dates.operativi,touched=[...dates,...ops];
 const weeks=[...new Set(touched.map(monday))].sort();if(!weeks.length)weeks.push(monday(dal));
 const over={nome,date:all([dal,al]),evento};
 const rows=weeks.map(w=>({week:w,prima:weekCheck(D,w,null),dopo:weekCheck(D,w,over)}));
 const peggiore=rows.reduce((z,r)=>RANK[r.dopo.esito]>RANK[z]?r.dopo.esito:z,'verde');
 const nuovi=rows.flatMap(r=>r.dopo.problemi.filter(p=>!r.prima.problemi.some(q=>q.msg===p.msg)));
 const alt=[];if(alternative&&(peggiore!=='verde')){const len=Math.round((new Date(al+'T12:00:00')-new Date(dal+'T12:00:00'))/864e5);
  for(let k=1;k<=raggio;k++)for(const s of [k,-k]){const d0=add(dal,7*s),d1=add(d0,len),ds=datesOf(d0,d1,D,nome),tt=[...ds,...ds.operativi];if(!tt.length)continue;
   const ws=[...new Set(tt.map(monday))];const ch=ws.map(w=>weekCheck(D,w,{nome,date:all([d0,d1]),evento}));const worst=ch.reduce((z,c)=>RANK[c.esito]>RANK[z]?c.esito:z,'verde');
   if(RANK[worst]<RANK[peggiore])alt.push({dal:d0,al:d1,esito:worst,margine:Math.min(...ch.map(c=>c.margine)),spostamento_settimane:s});}
  alt.sort((p,q)=>RANK[p.esito]-RANK[q.esito]||Math.abs(p.spostamento_settimane)-Math.abs(q.spostamento_settimane)||q.margine-p.margine);}
 // settimana con orario in griglia: minuti della richiesta che cadono nei turni (dato dell'orario, non stima)
 const turno=[];if(D.week_start&&weeks.includes(D.week_start)){const X=DS();for(let i=0;i<7;i++){const date=add(D.week_start,i);if(!over.date.has(date))continue;
   const r=(D.entries?.[DAYS[i]]||[]).find(x=>x?.dipendente===nome);if(!r)continue;const segs=[1,2,3,4].map(j=>({a:pt(r['e'+j]),b:pt(r['u'+j])})).filter(x=>x.a>=0&&x.b>x.a);
   const k=X.classify(evento);turno.push({data:date,turno_min:segs.reduce((t,s)=>t+s.b-s.a,0),nel_turno_min:k.giornata?segs.reduce((t,s)=>t+s.b-s.a,0):X.overlap(k.ranges,X.merge(segs))});}}
 // stima preliminare: la verifica completa della fattibilità è «Prepara la settimana» (controllo preventivo) e il controllo finale
 return {stima:true,nome,dal,al,tipo,fasce:fasce||null,giorni_lavorativi:dates.size,giorni_operativi:ops.size,settimane:rows,esito:peggiore,nuovi_problemi:nuovi,alternative:alt.slice(0,alternative),turno_in_griglia:turno};}
/** Calendario di sostenibilità: n settimane da `from` (lunedì), senza nessuna richiesta aggiunta. */
function sustainability(D,from,n=8){const w0=monday(from);return Array.from({length:n},(_,i)=>weekCheck(D,add(w0,7*i),null));}
/** Giorni consecutivi in attesa della stessa persona attorno a una data: la «richiesta» da simulare. */
function pendingRequest(D,nome,date){const get=d=>D.ferie_annuali?.[d.slice(0,4)]?.[nome]?.[d],pend=d=>{const e=get(d);return !!(e&&typeof e==='object'&&norm(e)==='da_approvare');};
 if(!pend(date))return null;let a=date,b=date;for(let i=0;i<40&&pend(add(a,-1));i++)a=add(a,-1);for(let i=0;i<40&&pend(add(b,1));i++)b=add(b,1);
 // CR-01: la richiesta porta il suo tipo e le sue fasce (un permesso a ore in attesa non si simula come giornata intera)
 const e=get(date),out={nome,dal:a,al:b};if(e.tipo)out.tipo=String(e.tipo).toLowerCase();const R=DS().rangesOf(e);if(R.length)out.fasce_orarie=R.map(r=>({dal:hh(r.a),al:hh(r.b)}));else if(e.ore!=null&&out.tipo!=='ferie')out.ore=e.ore;return out;}
return {simulate,sustainability,weekCheck,dayNeed,pendingRequest,absentOn,monday};
});
