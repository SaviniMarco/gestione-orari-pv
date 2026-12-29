/* Ferie predittive (EV-19, blocco D del piano evoluzione, mandato Marco 12/12).
 * Prima di approvare una richiesta: che cosa succede alle settimane toccate, anche future e senza orario.
 * Nessuna modifica al database: si lavora su una copia. Nessuna approvazione automatica.
 * Fonti: calendario (aperture e presidio minimo per data, GOPVCal.resolveDay), anagrafica (FTE, giorni di contratto, giorni
 * liberi fissi, chiavi), assenze già approvate (D.ferie_annuali), attività operative (GOPVRisorse.operativeMin).
 * Modello volutamente semplice e leggibile (non è il motore): per ogni giorno aperto persone disponibili contro il picco del
 * presidio minimo e contro le chiavi; per la settimana ore contrattuali disponibili contro ore minime (presidio + attività).
 */
(function(root,factory){const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
 const api=factory(()=>root.GOPVCal||req('./calendario330.js'),()=>root.GOPVRisorse||req('./risorse100.js'),()=>root.GOPVDisp||req('./disponibilita100.js'),()=>root.GOPV95Presidi||req('./presidi95.js'));
 if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVFerie=api;})(typeof window!=='undefined'?window:globalThis,function(CAL,RS,DS,P95){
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
const Z445=()=>{const r=typeof window!=='undefined'?window:globalThis;if(r.GOPVZone445)return r.GOPVZone445;try{return typeof require==='function'?require('./zone445.js'):null;}catch(_){return null;}};// D-445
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
   // il minimo della fascia è nel controllo simultaneo (simDay): qui solo continuità, responsabili e persone obbligatorie
   if(f.min>0){if(cont&&bmin>=f.b-f.a){const c=cand.filter(n=>DSx.freeOver(D,n,date,f.a,f.b,odl)).length;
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

// ---------------- controllo simultaneo del giorno (audit coerenza simultanea 14/12, 98.6.0) ----------------
/** Reparto: conta nel presidio di vendita? Stessa lettura del controllo finale (week-audit83 countsGeneral). */
function groupCurve(g){if(!g||g.escludi)return false;if('segue_curva_ingressi' in g)return g.segue_curva_ingressi!==false;if('conta_curva_ingressi' in g)return g.conta_curva_ingressi!==false;
 return !['solo_presidio','presidio','minimo'].includes(String(g.logica_copertura||'').trim().toLowerCase());}
const isCashG=g=>!!g?.solo_cassa||up(g?.nome)==='CASSA';
/** Chi può coprire il reparto: stessa regola del controllo finale (week-audit83 canCover). */
function canCoverG(p,g){const en=[p?.gruppo_presidio,...(p?.reparti_abilitati||[])].map(up);return isCashG(g)?(!!p?.indennita_cassa||en.includes(up(g.nome))):en.includes(up(g.nome));}
/** Minimo del reparto alla fascia: stessa regola del controllo finale (week-audit83 reqGroup), con il minimo modificato
 *  per la fascia (minimi_fascia_v92) solo nella settimana a cui appartiene. {min, ind (fascia sempre 100%)} */
function groupReq(D,gd,g,sl,nd,week){const r=groupReq0(D,gd,g,sl,nd,week),L=Z445()?.leggi(D.scheduler_cfg?.zone_insieme_v445,D.gruppi_presidio);if(!L?.length||!(r.min>0))return r;
 const di=k=>x=>groupReq0(D,(D.gruppi_presidio||[]).find(y=>up(y.nome)===x),g,sl,nd,week)[k]||0;return {...r,min:Z445().ridotti(L,g,sl,up(gd.nome),di('min')),obl:Z445().ridotti(L,g,sl,up(gd.nome),di('obl'))};}
function groupReq0(D,gd,g,sl,nd,week){if(!gd||gd.escludi||!nd.aperto||sl<nd.a||sl>=nd.b)return {min:0};
 const ov=((D.minimi_fascia_v92||{})[week]||[]).find(x=>x&&x.giorno===g&&x.ora===pad(Math.floor(sl/60))+':00'&&up(x.reparto)===up(gd.nome));if(ov)return {min:Math.max(0,Math.round(num(ov.minimo,0)))};
 const v=P95&&P95()?P95().reqAt(gd,g,sl,[nd.a,nd.b],week,null,D):null;if(v)return {min:v.min,ind:!!v.ind,obl:v.v2?Math.min(v.min,v.obl||0):0};
 if(gd.vincolo_min_attivo===false)return {min:0};const from=pt(gd.ore_dal),to=pt(gd.ore_al);if((from>=0&&sl<from)||(to>=0&&sl>=to))return {min:0};
 if(gd.presidio_ore_attivo===true)return {min:Math.max(0,Math.round(num(gd.presidio_ore?.[g]?.[pad(Math.floor(sl/60))+':00'],0)))};
 return {min:Math.max(0,Math.round(num(gd.min_persone??gd.min,1)))};}
/** Motivo per cui la persona non è utilizzabile nel quarto d'ora (null = utilizzabile). */
function whyOut(D,n,date,g,sl,o0,R){const p=D.turni_db?.[n]||{};if(!(R&&R.contractActive?R.contractActive(p,date):!p.cessato))return 'contratto non attivo';
 const k=DS().dayInfo(D,n,date,o0);if(k.attivo&&k.giornata)return k.tipo==='ferie'?'in ferie':k.tipo||'assente';
 if((p.off_days_fissi||[]).includes(g))return 'giorno libero fisso';if((g==='SAB'||g==='DOM')&&p.wk_disponibile===false)return 'non disponibile nel weekend';
 const r=k.ranges.find(x=>x.a<=sl&&sl<x.b);if(r)return `${k.retribuito?'permesso':'indisponibile'} ${hh(r.a)}–${hh(r.b)}`;return null;}
/** Bande con minimo delle attività del giorno (fissa e matrice a fabbisogno). Le altre modalità (fascia flessibile, monte
 *  ore) non hanno un minimo per quarto d'ora: restano nel controllo della capacità (activityIssues). */
function actBands(o){if(o.modalita==='matrice'&&o.tipo==='fabbisogno')return (o.fasce||[]).filter(f=>f.b>f.a&&f.min>0).map(f=>({a:f.a,b:f.b,min:f.min}));
 if(o.modalita==='fissa'&&o.a>o.da&&o.da>=0&&(o.persone_min||0)>0)return [{a:o.da,b:o.a,min:o.persone_min}];return [];}
const joinIt=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' e '+L[L.length-1];
const hIt=m=>{const v=Math.round(m/0.6)/100;return (v===1?'1 ora':String(v).replace('.',',')+' ore');};
/** Controllo simultaneo del giorno: ogni quarto d'ora (orario di apertura + fasce delle attività) una sola assegnazione
 *  persone -> presidio vendita, reparti, cassa, attività e chiavi. Due passate: solo regole obbligatorie (errori), poi anche
 *  le preferenziali (avvisi). Fasce consecutive con la stessa causa sono unite (persone mancanti × durata = ore-persona). */
function simDay(D,c){const {date,g,dl,nd,base,av,free,dOcc,o0,R,h,X,presM,deptM,cashM,kA,kC,tA,tC,outA,outC,week,inPres}=c;
 const db=n=>D.turni_db?.[n]||{};
 const groups=(D.gruppi_presidio||[]).filter(x=>x&&x.nome&&!x.escludi).map(gd=>({gd,id:'REP:'+up(gd.nome),nome:up(gd.nome),curve:groupCurve(gd),cash:isCashG(gd),
  mode:(P95&&P95()?P95().modeOf(gd,isCashG(gd)?cashM:deptM):(isCashG(gd)?cashM:deptM)),pct:P95&&P95()?.reducedPct?P95().reducedPct(gd,isCashG(gd)?cashM:deptM):null}));
 const gByName=Object.fromEntries(groups.map(x=>[x.nome,x]));
 const genOf=n=>{if(!av.includes(n))return false;const own=gByName[up(db(n).gruppo_presidio)];if(!own){const raw=(D.gruppi_presidio||[]).find(x=>up(x.nome)===up(db(n).gruppo_presidio));return !raw;}
  return own.curve||groups.some(x=>x.curve&&canCoverG(db(n),x.gd));};
 const acts=dOcc.map((o,k)=>({o,k,id:`ATT:${o.id}@${k}`,bands:actBands(o),vendita:o.def?.presidio_vendita===true,compat:o.def?.presidio_reparto===true||o.def?.cassa===true,
  keyOk:o.def?.apertura_chiusura!==false,ob:new Set(((o.def?.persone||{}).obbligatorie||[]).map(up))}));
 // D-448: chi può coprire un reparto o un'attività non dipende dall'ora: si calcola una volta per giorno, non per ogni quarto d'ora
 const mem=new Map(),una=(id,n,f)=>{const k=id+'\u0001'+n;let v=mem.get(k);if(v===undefined){v=!!f();mem.set(k,v);}return v;};
 const S=new Set();if(nd.aperto)for(const [sl] of slotsOf(nd.a,nd.b))S.add(sl);for(const a of acts)for(const b of a.bands)for(const [sl] of slotsOf(b.a,b.b))S.add(sl);
 const slots=[...S].sort((x,y)=>x-y);const recs=[];let ko=0;
 const keyAt=sl=>{if(nd.aperto&&!outA&&sl===tA&&kA.min)return {k:kA,flag:'chiavi_apertura',tipo:'apertura',t:tA};
  if(nd.aperto&&!outC&&sl===tC-GRAN&&kC.min)return {k:kC,flag:'chiavi_chiusura',tipo:'chiusura',t:tC};return null;};
 for(const sl of slots){const inOpen=nd.aperto&&sl>=nd.a&&sl<nd.b;const pres=base.filter(n=>free(n,sl));
  const dem=[];
  if(inOpen)for(const x of groups){const r=groupReq(D,x.gd,g,sl,nd,week);if(!(r.min>0))continue;const mode=x.pct&&!r.ind?'soft':x.mode;if(mode==='off')continue;
   // D-395: le persone obbligatorie della fascia contano come richiesta obbligatoria anche se il resto è preferibile
   dem.push({id:x.id,need:r.min,hardNeed:mode==='hard'?r.min:(r.obl||0),negozio:x.curve,mode,lab:x.cash?(x.nome==='CASSA'?'cassa':x.nome):'reparto '+x.nome,elig:n=>una(x.id,n,()=>inPres(n)&&canCoverG(db(n),x.gd))});}
  for(const a of acts){const b=a.bands.find(f=>f.a<=sl&&sl<f.b);if(!b)continue;
   dem.push({id:a.id,need:b.min,negozio:a.vendita&&inOpen,chiavi_ok:a.keyOk,prima:true,mode:'hard',compat:a.compat,lab:a.o.nome,att:a,elig:n=>una(a.id,n,()=>R.enabledFor(a.o.def,n,h))});}
  const P=inOpen&&presM!=='off'?nd.need(sl):0;const ky=keyAt(sl);
  const kHolders=ky?pres.filter(n=>db(n)[ky.flag]):[];const kOn=ky&&kHolders.length>=ky.k.min;// meno titolari che chiavi richieste: già segnalato sopra
  for(const pass of ['hard','soft']){const D2=pass==='hard'?dem.filter(x=>x.mode==='hard'||x.hardNeed>0).map(x=>x.mode==='hard'?x:{...x,need:x.hardNeed}):dem.filter(x=>x.mode!=='off');const P2=pass==='hard'?(presM==='hard'?P:0):P;
   const kk=kOn&&(pass==='hard'?ky.k.mode==='hard':true)?ky.k.min:0;
   if(pass==='soft'&&D2.length===dem.filter(x=>x.mode==='hard'||(x.hardNeed>0&&x.hardNeed>=x.need)).length&&P2===(presM==='hard'?P:0)&&kk===(kOn&&ky.k.mode==='hard'?ky.k.min:0))break;
   if(!D2.length&&!P2&&!kk)continue;
   const persone=pres.map(n=>{const ds=D2.filter(x=>x.elig(n)&&(!x.id.startsWith('REP:')||av.includes(n))).map(x=>x.id);const ob=D2.find(x=>x.att&&x.att.ob.has(up(n))&&ds.includes(x.id));
    return {id:n,gen:una('GEN',n,()=>genOf(n)),domande:ds,chiavi:!!(ky&&db(n)[ky.flag]),solo:ob?ob.id:null};});
   const r=DS().slotFlow({persone,domande:D2,negozio:P2,chiavi:kk});if(r.ok)continue;ko++;
   const lv=pass==='hard'?'errore':'avviso';
   if(r.chiavi&&r.chiavi.have<r.chiavi.need){const imp=r.chiavi.impegnate.map(n=>{const x=D2.find(y=>y.id===r.uso[n]);return {n,act:x?.lab||'',solo:persone.find(p=>p.id===n)?.solo===r.uso[n]};});
    const away=base.concat(Object.keys(D.turni_db||{}).filter(n=>!base.includes(n))).filter(n=>db(n)[ky.flag]&&!pres.includes(n)).map(n=>({n,why:whyOut(D,n,date,g,sl,o0,R)||'non in servizio'}));
    recs.push({sl,lv,kind:'chiavi',ky,have:r.chiavi.have,need:r.chiavi.need,imp,away,sig:JSON.stringify(['K',ky.tipo,r.chiavi.have,imp,away])});}
   for(const cf of r.conflitti||[]){const miss=cf.mancanti,inSet=new Set(cf.domande);
   const used=cf.persone.map(n=>({n,a:r.uso[n]&&r.uso[n]!=='NEGOZIO'?D2.find(x=>x.id===r.uso[n])?.lab:r.uso[n]==='NEGOZIO'?'vendita':null}));
   const eligAll=n=>D2.some(x=>inSet.has(x.id)&&x.elig(n))||(inSet.has('NEGOZIO')&&inPres(n));
   const away=Object.keys(D.turni_db||{}).filter(n=>!pres.includes(n)&&eligAll(n)).map(n=>({n,why:whyOut(D,n,date,g,sl,o0,R)})).filter(x=>x.why);
   const nMiss=cf.persone_mancanti;
   const short=Object.entries(miss).map(([id,m])=>{if(id==='NEGOZIO')return {id,lab:'presidio vendita',have:P2-m,need:P2};const x=D2.find(y=>y.id===id);return {id,lab:x.lab,have:x.need-m,need:x.need};});
   const labs=cf.domande.map(id=>id==='NEGOZIO'?`presidio vendita (${P2})`:(x=>`${x.lab} (${x.need})`)(D2.find(y=>y.id===id)));
   const compat=D2.some(x=>inSet.has(x.id)&&x.compat);
   recs.push({sl,lv:compat?'avviso':lv,kind:'domande',ids:cf.domande,labs,used,away,nMiss,short,sig:JSON.stringify(['D',cf.domande,labs,used.map(u=>u.n),away,short])});}}}
 // fasce consecutive con la stessa causa
 const issues=[];recs.sort((x,y)=>x.sig.localeCompare(y.sig)||x.sl-y.sl);
 for(let i=0;i<recs.length;){const r=recs[i];let j=i,end=r.sl+GRAN;while(j+1<recs.length&&recs[j+1].sig===r.sig&&recs[j+1].sl===end){j++;end+=GRAN;}i=j+1;
  const dur=end-r.sl,band=`${hh(r.sl)}–${hh(end)}`;
  if(r.kind==='chiavi'){const t=r.ky.tipo==='apertura'?hh(r.ky.t):hh(r.ky.t);
   const imp=r.imp.map(x=>`${x.n} ${x.solo?'deve fare':'serve in'} «${x.act}» (${x.solo?'persona obbligatoria, ':''}attività che non consente ${r.ky.tipo==='apertura'?'l\'apertura':'la chiusura'})`);
   const away=r.away.map(x=>`${x.n} ${x.why}`);
   issues.push({date,giorno:g,tipo:'chiavi',livello:r.lv==='errore'?r.ky.k.severity:'avviso',dal:hh(r.sl),al:hh(end),chiavi:{have:r.have,need:r.need},simultaneo:true,
    msg:`${dl}: chiavi per ${r.ky.tipo==='apertura'?'l\'apertura':'la chiusura'} alle ${t}: ${r.have} su ${r.need} utilizzabili. ${imp.join('; ')}${away.length?'; '+away.join('; '):''}. `+
     `Possibili interventi: chiavi a un'altra persona presente a quell'ora, ${r.ky.tipo==='apertura'?'far iniziare':'far finire'} l'attività ${r.ky.tipo==='apertura'?'dopo l\'apertura':'prima della chiusura'} o affidarla a chi non ha le chiavi, oppure spostare l'assenza.`});continue;}
  const usable=r.used.length,need=usable+r.nMiss,ph=r.nMiss*dur;
  const who=usable?`${usable===1?'utilizzabile soltanto':'utilizzabili'} ${joinIt(r.used.map(u=>u.n+(u.a&&r.ids.length>1?` (${u.a})`:'')))}`:'nessuna persona utilizzabile';
  const away=r.away.length?' '+r.away.slice(0,6).map(x=>`${x.n} ${x.why}`).join('; ')+(r.away.length>6?` e altre ${r.away.length-6}`:'')+'.':'';
  const acts=r.ids.filter(id=>id.startsWith('ATT:')),deps=r.ids.filter(id=>id.startsWith('REP:')),store=r.ids.includes('NEGOZIO');
  const iv=[];if(acts.length)iv.push(acts.length>1?'abilitare un\'altra persona a una delle attività':'abilitare un\'altra persona all\'attività','spostare un\'attività in un\'altra fascia o in un altro giorno');
  if(deps.length)iv.push('abilitare un\'altra persona al reparto («Può coprire anche»)');if(store&&acts.length)iv.push('spostare l\'attività fuori da questa fascia');
  iv.push('spostare o rivedere l\'assenza');
  const tipoOf=id=>id==='NEGOZIO'?'persone':id.startsWith('ATT:')?'attivita':/^(cassa|CASSA)/.test(r.labs[r.ids.indexOf(id)]||'')||id==='REP:CASSA'?'cassa':'reparto';
  const tipi=[...new Set(r.ids.concat(r.short.map(x=>x.id)).map(tipoOf))],tipo=r.ids.length>1||tipi.length>1?'simultaneo':tipi[0];
  issues.push({date,giorno:g,tipo,tipi,livello:r.lv,dal:hh(r.sl),al:hh(end),domande:r.ids,mancanti:r.short.map(s=>({richiesta:s.lab,have:s.have,need:s.need})),
   persone_mancanti:r.nMiss,ore_persona:Math.round(ph/0.6)/100,utilizzabili:r.used.map(u=>u.n),non_disponibili:r.away,simultaneo:true,
   msg:`${dl} ${band}: ${joinIt(r.labs)}. ${need===1?'Serve 1 persona':`Servono ${need} persone contemporaneamente`}; ${who}.${away} `+
    `Manca ${r.nMiss} ${PL(r.nMiss,'persona','persone')} per ${hIt(dur)} (${hIt(ph).replace('ore','ore-persona').replace('ora','ora-persona')}; scoperto: ${r.short.map(s=>`${s.lab} ${s.have}/${s.need}`).join(', ')}). `+
    `Possibili interventi: ${iv.join(', ')}.`});}
 issues.sort((x,y)=>x.dal.localeCompare(y.dal));
 return {issues,stat:{fasce:slots.length,fasce_con_mancanza:ko}};}
/** Una settimana (lunedì ISO), con o senza la richiesta extra (overlay {nome,date:Set,evento}). Nessuna scrittura su D. */
function weekCheck(D,week,extra){const P=people(D),ALL=planned(D),lim=D.scheduler_cfg?.rules_v61?.limiti||{},cfg=D.scheduler_cfg||{},R=RS(),X=DS(),o0=ov(extra);
 const maxDay=num(lim.max_ore_giorno,num(cfg.max_turno_h,8));
 const kA=X.ruleNeed(D,'chiavi_apertura'),kC=X.ruleNeed(D,'chiavi_chiusura'),presM=X.ruleMode(D,'presidio_min_generale'),cashM=X.ruleMode(D,'cassa_min'),deptM=X.ruleMode(D,'presidio_min_reparto');
 const sev=m=>m==='hard'?'errore':'avviso';
 const needs=DAYS.map((g,i)=>dayNeed(D,add(week,i)));
 const occ=R&&R.hasActivities(D)?R.occurrences(D,week,g=>{const nd=needs[DAYS.indexOf(g)];return nd.aperto?{a:nd.a,b:nd.b}:null;}).filter(o=>o.obbligatoria!==false&&!(R.needsPeople&&R.needsPeople(o.def))):[];// D-386: attività senza persone = ferma
 const h={dbFor:n=>D.turni_db?.[n]||{}};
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
  // CS (audit coerenza simultanea 14/12): presidio, reparti (tutti, non solo la cassa), attività a fasce e chiavi sono
  // controllati INSIEME, quarto d'ora per quarto d'ora, con il flusso massimo del modello condiviso (GOPVDisp.slotFlow):
  // una persona fa una sola cosa per volta. Prima ogni richiesta era confrontata da sola con tutte le persone libere.
  if(presM!=='off'&&nd.aperto){oreMin+=nd.ore_min;const cap=av.reduce((t,n)=>t+Math.min(maxDay*60,X.freeMinutes(D,n,date,nd.a,nd.b,o0)),0)/60;d.capacita=Math.round(cap*100)/100;}
  const sim=simDay(D,{date,g,dl,nd,base,av,free,dOcc,o0,R,h,X,presM,deptM,cashM,kA,kC,tA,tC,outA,outC,week,inPres:n=>P.includes(n)});
  issues.push(...sim.issues);d.simultaneo=sim.stat;
  if(presM!=='off'&&nd.aperto&&!sim.issues.some(p=>p.domande?.includes('NEGOZIO'))&&d.capacita<nd.ore_min)
   issues.push({date,tipo:'ore_giorno',livello:sev(presM),msg:`${dl}: ${Math.round(d.capacita)} ore possibili contro ${Math.round(nd.ore_min)} di presidio minimo`});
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
 // CS §7: prima/dopo per ogni problema. «esistente» = c'era già uguale; «aggravato» = stessa richiesta (giorno, richieste in
 // conflitto o tipo) con più persone/ore mancanti; «nuovo» = non c'era. Certezza: errore di fascia = mancanza certa;
 // avviso = rischio (regola preferenziale o controllo incompleto); ore della settimana/giorno = stima.
 const pkey=p=>[p.date,p.tipo==='chiavi'?'chiavi':(p.domande||[]).slice().sort().join('+')||p.tipo].join('|');
 for(const r of rows)for(const p of r.dopo.problemi){const same=r.prima.problemi.find(q=>q.msg===p.msg);
  const was=same||r.prima.problemi.filter(q=>pkey(q)===pkey(p)).sort((x,y)=>(y.ore_persona||0)-(x.ore_persona||0))[0];
  p.variazione=same?'esistente':was?'aggravato':'nuovo';if(was&&!same)p.prima={msg:was.msg,ore_persona:was.ore_persona??null};
  p.certezza=p.livello==='avviso'?'rischio':p.simultaneo?'certa':'stima';}
 const nuovi=rows.flatMap(r=>r.dopo.problemi.filter(p=>p.variazione!=='esistente'));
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
