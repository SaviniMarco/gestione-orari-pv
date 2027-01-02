/* Fase 9 — Controllo fattibilità prima di Colab.
 * Lavora sullo STESSO file che il programma manda a Colab (payload di esportazione) e segnala solo le impossibilità
 * certe: richieste che nessun orario può rispettare con le persone, le ore e le assenze della settimana.
 * Le ore e le persone abilitate a più reparti sono CONDIVISE (non contate due volte): per ogni fascia, ogni giorno e
 * per la settimana si calcola un flusso massimo persone -> reparti. Se Rossi (40 h, Calzature + Tessile) deve dare
 * 20 h alle Calzature, al Tessile restano al massimo 20 h; se alle 17 serve in Calzature, non copre il Tessile.
 * Le assegnazioni di copertura decise dal direttore (coperture_forzate_v92) contano come presenze fisse.
 * Nessuna dipendenza: usato dal programma (window.GOPV92Feasibility) e dai test con Node.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DSP=()=>root.GOPVDisp||(typeof require==='function'?(()=>{try{return require('./disponibilita100.js');}catch(_){return null;}})():null);
const ABS=new Set(['MALATTIA','FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA']);
const WORK=new Set(['FORMAZIONE']);
const PLANNED=new Set(['FERIE','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA']);
const PAID=new Set(['FERIE','MALATTIA','PERMESSO','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA','FESTIVITA']);
const P_PERSONE='Dipendenti',P_REGOLE='Regole',P_FERIE='Ferie e assenze',P_GRIGLIA='Pianificazione turni';
const up=v=>String(v??'').trim().toUpperCase();
// v95: fasce per reparto (fonte unica presidi95.js); nel programma è caricato come window.GOPV95Presidi
const LIM=()=>root.GOPVLimiti||(typeof require==='function'?(()=>{try{return require('./limiti408.js');}catch(_){return null;}})():null);// D-408
const Z445=()=>root.GOPVZone445||(typeof require==='function'?(()=>{try{return require('./zone445.js');}catch(_){return null;}})():null);// D-445
const P95=()=>root.GOPV95Presidi||(typeof require==='function'?(()=>{try{return require('./presidi95.js');}catch(_){return null;}})():null);
const num=(v,d=0)=>{const n=Number(v);return Number.isFinite(n)?n:d;};
const int=(v,d=0)=>{const n=parseInt(v,10);return Number.isFinite(n)?n:d;};
function tm(s){if(s==null||s==='')return null;const m=String(s).match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const h1=v=>(root.GOPVHours||(typeof require==='function'?require('./hours.js'):null)).ore(v); // ore:minuti (99.2.0)
function segments(row){const out=[];for(const [a,b] of [['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']]){const s=tm(row?.[a]),e=tm(row?.[b]);if(s!=null&&e!=null&&e>s)out.push([s,e]);}return out.sort((x,y)=>x[0]-y[0]);}
const rowMinutes=row=>segments(row).reduce((t,[a,b])=>t+b-a,0);
const names=(xs,n=6)=>{xs=[...xs];return xs.slice(0,n).join(', ')+(xs.length>n?` e altri ${xs.length-n}`:'');};

// ---------- flusso massimo (Dinic) su interi ----------
// CS (98.6.0): stesso algoritmo del modello condiviso (GOPVDisp.Flow); la copia resta solo se il modulo manca
function Flow(n){const X=DSP();if(X&&X.Flow)return X.Flow(n);const g=Array.from({length:n},()=>[]);return{g,add(u,v,c){const a={v,c,r:null},b={v:u,c:0,r:a};a.r=b;g[u].push(a);g[v].push(b);return a;},
 max(s,t){let f=0;for(;;){const lvl=new Array(n).fill(-1);lvl[s]=0;const q=[s];for(let i=0;i<q.length;i++)for(const e of g[q[i]])if(e.c>0&&lvl[e.v]<0){lvl[e.v]=lvl[q[i]]+1;q.push(e.v);}
  if(lvl[t]<0)return f;const it=new Array(n).fill(0);const dfs=(u,p)=>{if(u===t)return p;for(;it[u]<g[u].length;it[u]++){const e=g[u][it[u]];if(e.c>0&&lvl[e.v]===lvl[u]+1){const d=dfs(e.v,Math.min(p,e.c));if(d>0){e.c-=d;e.r.c+=d;return d;}}}return 0;};
  for(let p;(p=dfs(s,Infinity))>0;)f+=p;}}};}

/** Assegna persone (con capacità) a reparti con domanda minima; i reparti «curva» contano anche nel minimo di negozio.
 * people: [{id, cap, groups:[g], cash?:cap}] · need: {g: n} · storeExtra: n (oltre i minimi dei reparti curva)
 * Restituisce {ok, mancanti:{g:n, NEGOZIO:n}, uso:{id:{g:n}}}. */
function allocate(people,groups,curve,need,storeExtra,generalIds,first){
 const G=groups.length,P=people.length,S=0,T=1,gi=i=>2+i,GEN=2+G,pi=i=>3+G+i;
 const fl=Flow(3+G+P),gEdge={},pEdges=[];
 groups.forEach((g,i)=>{gEdge[g]=fl.add(gi(i),T,Math.max(0,need[g]||0));if(curve.has(g))fl.add(gi(i),GEN,1e12);});
 const genEdge=fl.add(GEN,T,Math.max(0,storeExtra||0));
 people.forEach((p,k)=>{fl.add(S,pi(k),p.cap);const es={};for(const g of p.groups){const i=groups.indexOf(g);if(i<0)continue;
  const cap=g==='CASSA'&&p.cash!=null?Math.min(p.cash,p.cap):p.cap;es[g]=fl.add(pi(k),gi(i),cap);}
  if(generalIds?.has(p.id))es._GEN=fl.add(pi(k),GEN,p.cap);pEdges.push(es);});
 const req=groups.reduce((t,g)=>t+Math.max(0,need[g]||0),0)+Math.max(0,storeExtra||0);
 // EV-14: «first» = domande servite per prime (attività obbligatorie). Prima il flusso solo verso di loro, poi verso
 // tutto il resto: continuando ad aumentare il flusso, quello già arrivato al pozzo dalle prime non diminuisce.
 let got=0;
 if(first&&first.size){const keep=[];for(const g of groups)if(!first.has(g)){keep.push([gEdge[g],gEdge[g].c]);gEdge[g].c=0;}keep.push([genEdge,genEdge.c]);genEdge.c=0;
  got=fl.max(S,T);for(const [e,c] of keep)e.c=c;}
 got+=fl.max(S,T);const mancanti={};
 for(const g of groups){const left=gEdge[g].c;if(left>0)mancanti[g]=left;}
 if(genEdge.c>0)mancanti.NEGOZIO=genEdge.c;
 const uso={};people.forEach((p,k)=>{const u={};for(const [g,e] of Object.entries(pEdges[k])){const used=e.r.c;if(used>0)u[g]=used;}uso[p.id]=u;});
 return{ok:got>=req,mancanti,uso};
}

// ---------- lettura del payload (stesse regole del motore v91) ----------
function model(payload){
 const cfg=payload.config||{},rules=cfg.rules_v61||{},vinc=rules.vincoli||{},lim=rules.limiti||{};
 const gran=int(cfg.gran_slot,15)||15;
 const emps=(payload.dipendenti||[]).filter(e=>e&&e.nome);
 const gdefs={};for(const g of payload.gruppi_presidio||[])if(g&&g.nome&&!g.escludi)gdefs[up(g.nome)]=g;
 const curve=new Set(Object.keys(gdefs).filter(n=>gdefs[n].segue_curva_ingressi!==false));
 const open={};for(const d of DAYS){if((cfg.chiuso_gg||{})[d]){open[d]=null;continue;}
  const o=(cfg.apertura_min_gg||{})[d]??cfg.apertura_min,c=(cfg.chiusura_min_gg||{})[d]??cfg.chiusura_min;
  open[d]=(o==null||c==null||o<0||c<=o)?null:[int(o),int(c)];}
 const ev=cfg.vincoli||{};// CR-04 (audit 14/12): stato delle regole da GOPVDisp.ruleMode (rules_v61 autorevole come nel motore, poi config.vincoli)
 const mode=(k,alt,def)=>{const X=DSP();return X?X.ruleMode(cfg,alt||k,def):String(vinc[alt||k]??ev[k]??def??'hard').trim().toLowerCase();};
 const minAll=cfg.presidio_min_fasce||payload.presidio_min||{},defMin=int(cfg.presidio_min_default,3);
 const storeMin=(d,sl)=>{const raw=minAll[d]||{},tgt=(payload.presidio||{})[d]||{};const dd=int(raw._min_default??tgt._min_default??defMin,defMin);return Math.max(0,int(raw[hm(Math.floor(sl/60)*60)]??dd,dd));};
 const ZL=Z445()?.leggi(payload.zone_insieme_v445,payload.gruppi_presidio)||[];// D-445: reparti seguiti dalla stessa persona = una richiesta sola
 const groupMin0=(g,d,sl)=>{const gd=gdefs[g];if(!gd||!open[d])return 0;const v95=P95()?.reqAt(gd,d,sl,open[d]);if(v95)return v95.min;if(gd.vincolo_min_attivo===false)return 0;const a=tm(gd.ore_dal)??open[d][0],b=tm(gd.ore_al)??open[d][1];if(!(a<=sl&&sl<b))return 0;
  const grid=gd.presidio_ore||{},active=('presidio_ore_attivo' in gd)?!!gd.presidio_ore_attivo:(grid&&typeof grid==='object'&&Object.keys(grid).length>0);
  if(active)return Math.max(0,int(((grid[d]||{})[hm(Math.floor(sl/60)*60)])||0));return Math.max(0,int(gd.min??gd.target??0));};
 // D-395: persone obbligatorie della fascia (reparto v2: obbligatorio per fascia, il resto preferibile)
 const groupMin=ZL.length?(g,d,sl)=>Z445().ridotti(ZL,d,sl,g,x=>groupMin0(x,d,sl)):groupMin0;
 // D-449: «vorrei» della fascia e ore-persona che la regola (fisso o %) pretende comunque
 const groupReg=(g,d,sl)=>{const gd=gdefs[g];if(!gd||!open[d])return null;return P95()?.reqAt(gd,d,sl,open[d])||null;};
 const groupDes=(g,d,sl)=>{const f=x=>{const v=groupReg(x,d,sl);return v?Math.max(v.min,v.des||0):groupMin0(x,d,sl);};return ZL.length?Z445().ridotti(ZL,d,sl,g,f):f(g);};
 const groupObl0=(g,d,sl)=>{const gd=gdefs[g];if(!gd||!open[d])return 0;const v=P95()?.reqAt(gd,d,sl,open[d]);return v&&v.v2?Math.min(v.min,v.obl||0):0;};
 const groupObl=ZL.length?(g,d,sl)=>Z445().ridotti(ZL,d,sl,g,x=>groupObl0(x,d,sl)):groupObl0;
 // turni esistenti / bloccati: causali e turni fissati
 const blocked={},worked={},fixed={};// fixed[nome][d] = [{a,b,group}]
 const mark=(n,d,r)=>{(blocked[n]=blocked[n]||{})[d]=r;};
 const emap=Object.fromEntries(emps.map(e=>[e.nome,e]));
 for(const d of DAYS)for(const row of ((payload.turni_esistenti||{})[d]||[])){const n=row?.nome;if(!n)continue;const c=up(row.causale);const m=rowMinutes(row);
  if(ABS.has(c)){mark(n,d,c);continue;}if(WORK.has(c)){mark(n,d,c);continue;}
  const e=emap[n];if(cfg.fissi_rigidi!==false&&e?.fisso&&m>0){mark(n,d,'TURNO_FISSO_RIGIDO');worked[n]=(worked[n]||0)+m;(fixed[n]=fixed[n]||{})[d]=row;}}
 for(const d of DAYS)for(const row of ((payload.turni_manual_locked||{})[d]||[])){const n=row?.nome;if(!n)continue;const c=up(row.causale),m=rowMinutes(row);
  if(ABS.has(c)){mark(n,d,c);continue;}if(WORK.has(c)){mark(n,d,c);worked[n]=(worked[n]||0)+m;continue;}
  if(m>0){mark(n,d,'TURNO_MANUALE_BLOCCATO');worked[n]=(worked[n]||0)+m;(fixed[n]=fixed[n]||{})[d]=row;}else if(row.tipo==='causale')mark(n,d,'CAUSALE_MANUALE_BLOCCATA');
  else if(row.riposo_esplicito)mark(n,d,'RIPOSO DECISO');}
 const aMano=e=>['manuale','non_disponibile','non_pianificare'].includes(String(e.pianificazione||'').trim().toLowerCase());
 const excluded=e=>!!(e.escluso_presidio||e.escluso_pianificazione||up(e.gruppo_presidio)==='REGIA');
 const memo=f=>{const m=new Map();return e=>{let v=m.get(e);if(v===undefined){v=f(e);m.set(e,v);}return v;};};// D-448: per persona, una volta sola
 const skills=memo(e=>{const s=new Set([e.gruppo_presidio,...(e.reparti_abilitati||[])].map(up).filter(Boolean));if(e.indennita_cassa)s.add('CASSA');return s;});
 const canCover=(e,g)=>{const gd=gdefs[g];if(!gd)return false;const sk=skills(e);if(gd.solo_cassa||g==='CASSA')return !!e.indennita_cassa||sk.has(g);
  if(gd.consenti_fallback_reparti===false)return up(e.gruppo_presidio)===g;return sk.has(g);};
 const reasonMap=e=>{const out={};for(const it of e.dettaglio_indisponibilita||[]){const d=up(it.giorno);if(DAYS.includes(d))out[d]=up(it.motivo||'INDISPONIBILE');}
  for(const d of e.indisponibile_settimana||[])if(DAYS.includes(up(d))&&!out[up(d)])out[up(d)]='INDISPONIBILE';
  for(const [d,h] of Object.entries(e.ore_lavorate_fuori_pv||{}))if(DAYS.includes(up(d))&&num(h)>0)out[up(d)]='FORMAZIONE';
  for(const [d,c] of Object.entries(blocked[e.nome]||{}))out[d]=up(c||'INDISPONIBILE');return out;};
 const baseDays=e=>{const x=int(e.giorni_lav_contratto,0);if(x>0)return Math.max(1,Math.min(7,x));const r=int(e.riposi_min,2);return Math.max(1,Math.min(7,7-Math.max(0,Math.min(6,r))));};
 const closurePolicy=d=>{const v=String(((cfg.chiusura_policy_gg||cfg.closure_policy_gg||{})[d])||'').trim();return v&&v!=='default'?v:String(cfg.chiusura_policy||cfg.closure_policy||'riposo_flag_scala_ore').trim();};
 const closureRest=(e,d)=>{let v=String((e.chiusura_policy_giorni||e.closure_policy_days||{})[d]||'').trim().toLowerCase();
  if(!v||v==='default'){const mx=(cfg.chiusura_dip_policy_gg||cfg.closure_employee_policy_by_day||{})[d]||{};v=String(mx[e.nome]||'').trim().toLowerCase();}
  if(['riposo','rest','giorno_riposo'].includes(v))return true;if(['scala','scala_ore','scale','scale_hours'].includes(v))return false;
  const p=closurePolicy(d);if(p==='riposo_tutti')return true;if(p==='scala_tutti')return false;return !!(e.chiusura_come_riposo||e.closure_as_rest);};
 const patternMin=p=>segments(p).reduce((t,[a,b])=>t+b-a,0);
 /** Ore nette ancora da pianificare (come _diag_employee_theoretical del motore, senza giorni congelati). */
 const netHours=e=>{const ch=num(e.fte),bd=baseDays(e),daily=ch/Math.max(1,bd),rm=reasonMap(e);const closed=new Set(DAYS.filter(d=>(cfg.chiuso_gg||{})[d]));
  const fb=DAYS.filter(d=>rm[d]&&!closed.has(d));const planned=Math.min(bd,fb.filter(d=>PLANNED.has(rm[d])).length);const sick=Math.min(Math.max(0,bd-planned),fb.filter(d=>rm[d]==='MALATTIA').length);
  let clos=0;for(const d of DAYS){if(!closed.has(d)||rm[d])continue;if(closureRest(e,d))continue;if(e.fisso){const vals=Object.values(((e.db||{})[d])||{}).map(patternMin).filter(m=>m>0);const m=vals.length?Math.round(vals.reduce((a,b)=>a+b,0)/vals.length):Math.round(daily*60);clos+=m/60;}else clos+=daily;}
  const outside=Object.entries(e.ore_lavorate_fuori_pv||{}).reduce((t,[d,h])=>t+(DAYS.includes(up(d))&&num(h)>0?num(h):0),0);
  const partial=Object.entries(e.ore_assenza_parziale||{}).reduce((t,[d,h])=>t+(DAYS.includes(d)&&!closed.has(d)?Math.max(0,num(h)):0),0);
  let absH=(planned+sick)*daily;const raw=e.ore_assenza_per_giorno;if(raw&&typeof raw==='object'){let rem=Math.max(0,ch);absH=0;for(const d of DAYS){if(closed.has(d))continue;if(!PAID.has(up(rm[d])))continue;const h=Math.min(Math.max(0,num(raw[d])),rem);absH+=h;rem-=h;}}
  return Math.max(0,ch-(worked[e.nome]||0)/60-outside-partial-absH-clos);};
 /** Fase 11: dipendente fisso senza turno già fissato nel giorno = può lavorare solo con uno dei suoi modelli (A/B/C)
  *  validi quel giorno (come il motore: durata > 0, dentro l'orario di apertura). B e C vuoti non sono richiesti. */
 const tplOf=(e,d)=>{if(!e.fisso||!open[d])return null;const out=[];for(const [k,p] of Object.entries(((e.db||{})[d])||{})){const sg=segments(p);if(!sg.length)continue;
  if(sg[0][0]<open[d][0]||sg[sg.length-1][1]>open[d][1])continue;out.push({k,sg,min:sg.reduce((t,[a,b])=>t+b-a,0)});}return out;};
 const hasTpl=e=>!!e.fisso&&DAYS.some(d=>Object.values(((e.db||{})[d])||{}).some(p=>segments(p).length));
 /** Motivo per cui la persona non può lavorare al giorno/fascia (null = può). */
 // D-451: chi è pianificato a mano non riceve turni dal motore: conta solo nei giorni in cui un turno c'è già
 const absence=(e,d,sl)=>{if(aMano(e)&&!fixed[e.nome]?.[d])return 'orario fatto a mano';if(e.in_ferie_settimana)return reasonMap(e)[d]||'FERIE';const rm=reasonMap(e);
  if(rm[d]&&rm[d]!=='TURNO_MANUALE_BLOCCATO'&&rm[d]!=='TURNO_FISSO_RIGIDO')return rm[d].toLowerCase();
  if(hasTpl(e)&&!rm[d]){const t=tplOf(e,d);if(!t||!t.length)return 'nessun turno fisso valido';if(sl!=null&&!t.some(x=>x.sg.some(([a,b])=>a<=sl&&sl<b)))return 'fuori dal turno fisso';}
  if((e.off_days_fissi||[]).includes(d))return 'giorno libero fisso';if((d==='SAB'||d==='DOM')&&e.wk_disponibile===false)return 'non disponibile nel weekend';
  if(sl!=null)for(const it of ((e.fasce_orarie_indisp||{})[d]||[])){const a=tm(it.dal),b=tm(it.al);if(a!=null&&b!=null&&a<=sl&&sl<b)return `indisponibile ${it.dal}-${it.al}`;}return null;};
 const maxDay=Math.round(num(lim.max_ore_giorno,8)*60)||480;
 /** Giorni lavorabili e ore massime raggiungibili (come il motore: riposi contratto/regola FT-PT, assenze, chiusure,
  *  giorni con turno fissato gia' contati, massimo ore al giorno, indisponibilita' orarie). */
 const ftH=num(cfg.ore_full_time,40)||40;
 const restBudget=e=>{const base=7-baseDays(e);if(mode('riposi_minimi','riposi_minimi')==='off')return 0;const k=num(e.fte)>=ftH-1e-6?'min_riposi_ft':'min_riposi_pt';
  const rule=(k in lim)?Math.max(0,Math.min(6,int(lim[k],0))):0;return Math.max(base,rule);};
 const reach=(e,fixedDay,forcedDay)=>{const rm=reasonMap(e),closed=DAYS.filter(d=>(cfg.chiuso_gg||{})[d]);
  const planned=DAYS.filter(d=>PLANNED.has(rm[d])&&!closed.includes(d)).length,sick=DAYS.filter(d=>rm[d]==='MALATTIA'&&!closed.includes(d)).length;
  const closRest=closed.filter(d=>!rm[d]&&closureRest(e,d)).length,outside=DAYS.filter(d=>rm[d]==='FORMAZIONE').length;
  const rest=restBudget(e),preserved=DAYS.filter(d=>fixedDay(d)).length;
  const k=Math.max(0,Math.min(7-planned-sick-closRest-outside-Math.max(0,rest-closRest),7-rest-preserved-outside));
  const caps=[];for(const d of DAYS){if(!open[d]||fixedDay(d)||forcedDay(d)||absence(e,d,null))continue;let m=0;for(let sl=open[d][0];sl<open[d][1];sl+=gran)if(!absence(e,d,sl))m+=gran;if(m>0)caps.push(Math.min(m,maxDay));}
  caps.sort((a,b)=>b-a);const kk=mode('riposi_minimi','riposi_minimi')==='hard'?k:caps.length;let minuti=caps.slice(0,kk).reduce((a,b)=>a+b,0);
  if(hasTpl(e)){// un solo modello per tutta la settimana (regola del motore): il migliore tra quelli validi
   let best=0;for(const L of ['A','B','C']){const m=[];for(const d of DAYS){if(!open[d]||fixedDay(d)||forcedDay(d)||absence(e,d,null))continue;const t=(tplOf(e,d)||[]).find(x=>x.k===L);if(t)m.push(Math.min(t.min,maxDay));}
    m.sort((a,b)=>b-a);best=Math.max(best,m.slice(0,kk).reduce((a,b)=>a+b,0));}minuti=Math.min(minuti,best);}
  return{giorni:kk,minuti};};
 const cashCap=e=>{const own=num(e.ore_cassa_max_sett,0);if(own>0)return Math.round(own*60);const gen=num(lim.max_ore_cassa_sett_default,0);return gen>0?Math.round(gen*60):null;};
 return{cfg,gran,emps,gdefs,curve,open,mode,storeMin,groupMin,groupObl,groupDes,groupReg,fixed,excluded,canCover,netHours,absence,aMano,maxDay,cashCap,rules,lim,reach,tplOf,hasTpl};
}

/** Righe fissate (turni bloccati, fissi rigidi, coperture forzate) che contano nel presidio alla fascia. */
function fixedAt(M,payload,d,sl){
 const out=[];// {nome, group|null, general:bool}
 for(const e of M.emps){const row=M.fixed[e.nome]?.[d];if(!row||!segments(row).some(([a,b])=>a<=sl&&sl<b))continue;if(M.excluded(e)&&!(row.reparti_assegnati||[]).some(r=>r&&r.forzata&&tm(r.da)<=sl&&sl<tm(r.a)))continue;
  let g=up(row.gruppo||e.gruppo_presidio),forz=false;for(const r of row.reparti_assegnati||[]){const a=tm(r.da),b=tm(r.a);if(a!=null&&b!=null&&a<=sl&&sl<b&&r.gruppo){g=up(r.gruppo);forz=!!r.forzata;break;}}
  out.push({nome:e.nome,group:M.gdefs[g]&&(forz||M.canCover(e,g))?g:null,general:M.curve.has(g)||!M.gdefs[g],forzata:forz});}
 for(const f of payload.coperture_forzate_v92||[]){if(up(f.giorno)!==d)continue;const a=tm(f.dal),b=tm(f.al);if(!(a<=sl&&sl<b))continue;const g=up(f.reparto);
  if(out.some(x=>x.nome===f.nome))continue;out.push({nome:f.nome,group:M.gdefs[g]?g:null,general:M.curve.has(g)||!M.gdefs[g],forzata:true});}
 return out;
}

/** Fase 10 (D-54): turni inseriti a mano (lucchetto) o fissi rigidi che violano una regola che il motore applica ai
 * turni bloccati (stessi controlli di _diag_manual_locked_rest_conflicts e _v46_segment_issues): con uno solo di
 * questi Colab non calcola nulla. Restituisce [{persona, giorno, fascia, regola, tipo}]. */
function manualConflicts(payload){
 const cfg=payload.config||{},rules=cfg.rules_v61||{},lim=rules.limiti||{},modes=rules.vincoli||{},vin=cfg.vincoli||{};
 const lm=(k,minKey,def)=>k in lim?Math.round(num(lim[k])*60):int(cfg[minKey],def);
 const off=k=>{const X=DSP();return X?X.ruleMode(cfg,k)==='off':String(modes[k]??'').toLowerCase()==='off';};
 const minTurno=lm('min_ore_turno','min_turno_min',180),maxTurno=Math.max(60,Math.min(1440,lm('max_ore_giorno','max_turno_min',480)));
 const ccnl=Math.max(0,'pausa_ccnl_min' in lim?int(lim.pausa_ccnl_min,30):int(cfg.pausa_ccnl_min,30));
 const pausaMin=Math.max(ccnl,'min_pausa_spezzato_h' in lim?Math.round(num(lim.min_pausa_spezzato_h)*60):int(cfg.min_pausa_spezzato_min,ccnl));
 let minPart=lm('min_parte_spezzato_h','min_parte_spezzato_min',minTurno);if(!('min_parte_spezzato_h' in lim)&&cfg.min_parte_spezzato_min==null)minPart=minTurno;if(off('min_parte_spezzato'))minPart=Math.max(15,int(cfg.gran_slot,15));
 let maxPausa=lm('max_pausa_spezzato_h','max_pausa_spezzato_min',180);if(off('max_pausa_spezzato'))maxPausa=1440;
 // D-408: riposo, ore di fila e «si spezza oltre» come in Regole. Solo se obbligatori: altrimenti Colab può calcolare comunque.
 const L8=LIM().of(cfg),rest=L8.riposoModo==='hard'?('riposo_tra_turni_h' in lim?L8.riposo:int(cfg.riposo_tra_turni_min,660)):0,cont=L8.continueModo==='hard'?L8.continue_:1440,contH=LIM().h(L8.continue_),spDa=L8.spezzatoDa;
 const no6=String(vin.no_spezzato_sotto_6h??modes.no_spezzato_sotto_6h??'hard').toLowerCase()==='hard';
 // v97 (D-310/D-311): pausa fino a pausa_breve_max_min = «turno con pausa», non spezzato; turno a mano = decisione del direttore.
 const shortMax=String(vin.parti_turno_con_pausa??modes.parti_turno_con_pausa??'soft').toLowerCase()==='off'?0:'pausa_breve_max_min' in lim?int(lim.pausa_breve_max_min,60):int(cfg.pausa_breve_max_min,60),partsHard=String(vin.parti_turno_con_pausa??modes.parti_turno_con_pausa??'soft').toLowerCase()==='hard';
 const emap=Object.fromEntries((payload.dipendenti||[]).filter(e=>e?.nome).map(e=>[e.nome,e]));
 const rows={},manual={};// nome -> giorno -> riga; manual[nome|giorno] = turno inserito a mano
 for(const d of DAYS)for(const r of ((payload.turni_manual_locked||{})[d]||[]))if(r?.nome&&!String(r.causale||'').trim()&&rowMinutes(r)>0){((rows[r.nome]=rows[r.nome]||{})[d]=r);manual[r.nome+'|'+d]=true;}
 if(cfg.fissi_rigidi!==false)for(const d of DAYS)for(const r of ((payload.turni_esistenti||{})[d]||[]))if(r?.nome&&emap[r.nome]?.fisso&&!String(r.causale||'').trim()&&rowMinutes(r)>0&&!rows[r.nome]?.[d])((rows[r.nome]=rows[r.nome]||{})[d]=r);
 const out=[],h=m=>h1(m/60)+' h',fascia=r=>segments(r).map(([a,b])=>hm(a)+'-'+hm(b)).join(' / ');
 // legge=true: ore di fila e riposo tra turni (se obbligatori in Regole): bloccano anche sui turni a mano. Le altre regole su un turno
 // inserito a mano sono solo avvisi (avviso=true): il motore lo accetta e distribuisce le ore restanti.
 const LEGGE=new Set(['BLOCCO_OLTRE_6H','PAUSA_MANCANTE','RIPOSO_TRA_TURNI']);
 const add=(n,d,r,regola,tipo)=>out.push({persona:n,giorno:d,fascia:r?fascia(r):'',regola,tipo,legge:LEGGE.has(tipo),avviso:!LEGGE.has(tipo)&&!!manual[n+'|'+d]});
 for(const [n,per] of Object.entries(rows)){
  for(const [d,r] of Object.entries(per)){const s=segments(r),tot=rowMinutes(r);
   if(tot<minTurno)add(n,d,r,`turno di ${h(tot)}: più corto della durata minima (${h(minTurno)})`,'TURNO_SOTTO_MINIMO');
   if(tot>maxTurno)add(n,d,r,`turno di ${h(tot)}: più lungo del massimo al giorno (${h(maxTurno)})`,'TURNO_SOPRA_MASSIMO');
   const long=s.find(([a,b])=>b-a>cont);
   if(long)add(n,d,r,`fascia continua ${hm(long[0])}-${hm(long[1])} oltre ${contH}: serve una pausa`,'BLOCCO_OLTRE_6H');
   else if(s.length<2&&tot>cont)add(n,d,r,`oltre ${contH} senza pausa`,'PAUSA_MANCANTE');
   if(s.length>=2){const gap=s[1][0]-s[0][1],shortPause=gap<=shortMax;
    if(no6&&tot<=spDa&&!shortPause)add(n,d,r,`spezzato con totale ${h(tot)}: un turno si può spezzare solo oltre ${LIM().h(spDa)} (turno continuo, oppure totale più lungo)`,'SPEZZATO_SOTTO_6H');
    if(gap<pausaMin)add(n,d,r,`pausa di ${gap} minuti: minimo ${pausaMin}`,'PAUSA_CORTA');
    if(maxPausa>0&&gap>maxPausa)add(n,d,r,`pausa di ${h(gap)}: massimo ${h(maxPausa)}`,'PAUSA_LUNGA');
    if(minPart&&(partsHard||!shortPause))for(const [a,b] of s.slice(0,2))if(b-a<minPart)add(n,d,r,`parte ${hm(a)}-${hm(b)} di ${h(b-a)}: ogni parte dello spezzato deve durare almeno ${h(minPart)}`,'PARTE_CORTA');}}
  if(rest>0){const ds=DAYS.filter(d=>per[d]);for(let i=0;i+1<ds.length;i++){const a=ds[i],b=ds[i+1];if(DAYS.indexOf(b)!==DAYS.indexOf(a)+1)continue;
   const end=segments(per[a]).slice(-1)[0][1],start=segments(per[b])[0][0],gap=1440-end+start;
   if(gap<rest)out.push({persona:n,giorno:a+'-'+b,fascia:`${a} ${fascia(per[a])} · ${b} ${fascia(per[b])}`,regola:`${h(gap)} di riposo tra i due turni: minimo ${h(rest)}`,tipo:'RIPOSO_TRA_TURNI',legge:true,avviso:false});}}
 }
 return out;
}

/** EV-14: attività operative come domanda aggiuntiva nel flusso persone -> reparti (stessa capacità condivisa). */
function actModel(M,payload,groups,opt={}){
 const ACT=(payload.attivita_v100||[]).filter(a=>a&&a.gruppo&&(opt.obiettivi||opt.tutte_attivita||a.obbligatoria));
 const actG=ACT.map(a=>up(a.gruppo)),actBy=Object.fromEntries(ACT.map(a=>[up(a.gruppo),a]));
 const curveX=new Set([...M.curve,...ACT.filter(a=>a.vendita).map(a=>up(a.gruppo))]),allG=groups.concat(actG);
 const actOk=(e,g)=>(actBy[g]?.abilitati||[]).includes(e.nome);
 const gm=new Map(),grpsOf=e=>{let v=gm.get(e);if(!v){v=groups.filter(g=>M.canCover(e,g)).concat(actG.filter(g=>actOk(e,g)));gm.set(e,v);}return v.slice();};
 const actNeed=(d,sl)=>{const o={};for(const a of ACT)for(const [g,x,mn] of a.slot_min||[])if(g===d&&+x===sl&&+mn>0)o[up(a.gruppo)]=Math.max(o[up(a.gruppo)]||0,+mn);return o;};
 return {ACT,actG,actBy,curveX,allG,actOk,grpsOf,actNeed};}
/** D-413: durata minima di un pezzo di turno (come il motore: sotto le 3 h, o la regola scelta, un tratto isolato non esiste).
 *  0 = la regola non è obbligatoria, nessuna deduzione certa. */
function minPiece(M,payload){if(M.mode('min_parte_spezzato')!=='hard')return 0;const l=M.lim||{},c=payload.config||{};
 const v='min_parte_spezzato_h' in l?Math.round(num(l.min_parte_spezzato_h)*60):c.min_parte_spezzato_min!=null?int(c.min_parte_spezzato_min):'min_ore_turno' in l?Math.round(num(l.min_ore_turno)*60):int(c.min_turno_min,180);
 return M.mode('parti_turno_con_pausa',null,'soft')==='hard'?v:Math.min(v,120);}// turno con pausa breve: parti di almeno 2 h
/** D-413 (primo calcolo vero 23/12): attività fuori orario che non si può attaccare a nessun turno. Fuori dall'apertura si lavora solo
 *  in un'attività o in una pre-apertura/post-chiusura: se tra la fascia e l'apertura c'è un vuoto, resta un pezzo di turno isolato,
 *  più corto del minimo. Per ogni fascia servono almeno «min» persone abilitate che possano farla. */
function detachedActivities(M,payload,ACT){const mp=minPiece(M,payload),gran=M.gran,out=[];if(!mp)return out;const FO=payload.fuori_orario_v392||{};
 for(const d of DAYS){const op=M.open[d];if(!op)continue;const cache={};
  const slotsOf=n=>{if(cache[n])return cache[n];const S=new Set();for(let t=op[0];t<op[1];t+=gran)S.add(t);
   for(const a of payload.attivita_v100||[]){if(!(a?.abilitati||[]).includes(n))continue;for(const [g,x,,mx] of a.slot_min||[])if(g===d&&(mx==null||+mx>0))S.add(+x);for(const t of a.totali||[])for(const [g,x] of t.slots||[])if(g===d)S.add(+x);}
   for(const w of FO[d]||[])if((w.ammessi||[]).includes(n))for(const x of w.slots||[])S.add(+x);return cache[n]=S;};
  for(const a of ACT){const rows=(a.slot_min||[]).filter(([g,x,mn])=>g===d&&+mn>0&&(+x<op[0]||+x>=op[1])).map(([,x,mn])=>({x:+x,mn:+mn})).sort((p,q)=>p.x-q.x);if(!rows.length)continue;
   const elig=(a.abilitati||[]).filter(n=>{const e=M.emps.find(z=>z.nome===n);return e&&!M.fixed[n]?.[d]&&!M.absence(e,d,null);});
   const bad=rows.filter(({x,mn})=>{if(elig.length<mn)return false;// già persone insufficienti: altra causa
     return elig.filter(n=>{const S=slotsOf(n);let i=x,j=x+gran;while(S.has(i-gran))i-=gran;while(S.has(j))j+=gran;return j-i>=mp;}).length<mn;});
   for(let i=0;i<bad.length;){let j=i;while(j+1<bad.length&&bad[j+1].x===bad[j].x+gran)j++;out.push({a,d,da:bad[i].x,al:bad[j].x+gran,min:Math.max(...bad.slice(i,j+1).map(z=>z.mn)),op,mp});i=j+1;}}}
 return out;}
/** D-434: fuori dall'apertura chi è presente non può né andarsene (pezzo di turno troppo corto) né restare senza un'attività. Se
 *  prima dell'apertura le persone richieste calano (3 fino alle 8:45, poi 2 fino alle 9:00), quelle in più non hanno un turno
 *  possibile; lo stesso, al contrario, dopo la chiusura. Deduzione certa: vale solo entro la durata minima di un pezzo di turno. */
function stepActivities(M,payload,ACT){const mp=minPiece(M,payload),gran=M.gran,out=[];if(!mp)return out;const FO=payload.fuori_orario_v392||{},all=payload.attivita_v100||[];
 for(const d of DAYS){const op=M.open[d];if(!op)continue;
  const need={},cap={};for(const a of ACT)for(const [g,x,mn] of a.slot_min||[])if(g===d&&+mn>0)need[+x]=(need[+x]||0)+ +mn;
  const room=t=>cap[t]??=(FO[d]||[]).some(w=>(w.slots||[]).some(x=>+x===t))||all.some(a=>(a.totali||[]).some(z=>(z.slots||[]).some(([g,x])=>g===d&&+x===t)))?Infinity:
   all.reduce((n,a)=>n+(a.slot_min||[]).filter(([g,x])=>g===d&&+x===t).reduce((m,[,,,mx])=>m+(mx==null?Infinity:+mx),0),0);
  for(const pre of [true,false]){const T=Object.keys(need).map(Number).filter(t=>pre?t<op[0]:t>=op[1]).sort((a,b)=>pre?a-b:b-a);if(!T.length)continue;
   const s0=T[0];let hit=null;
   for(const x of T){for(let y=pre?x+gran:x-gran;(pre?y<op[0]:y>=op[1])&&Math.abs(y-s0)<mp;y+=pre?gran:-gran){const r=room(y);if(r>0&&need[x]>r&&(!hit||need[x]-r>hit.n-hit.r))hit={x,y,n:need[x],r};}}
   if(!hit)continue;let e=hit.x;if(pre)while(need[e+gran]>hit.r&&e+gran<hit.y)e+=gran;else while(need[e-gran]>hit.r&&e-gran>hit.y)e-=gran;
   hit.da=Math.min(hit.x,e);hit.al=Math.max(hit.x,e)+gran;
   const a=ACT.find(z=>(z.slot_min||[]).some(([g,t,mn])=>g===d&&+t===hit.x&&+mn>0));out.push({a,d,pre,op,mp,...hit,gran});}}
 return out;}
/** D-413: turni già fissati (fissi della scheda o bloccati) che escono dall'orario del negozio di quel giorno senza un'attività o una
 *  pre-apertura che lo giustifichi. Colab li lascia così e il controllo finale li segna come errore. Proposta: stesso turno
 *  spostato dentro l'apertura (mai applicata da sola). [{persona,giorno,turno,op:[a,b],delta,proposta}] */
function outsideShifts(payload){const M=model(payload),out=[];const acts=new Map((payload.attivita_v100||[]).map(a=>[String(a?.id),a]));
 for(const e of M.emps)for(const d of DAYS){const row=M.fixed[e.nome]?.[d],op=M.open[d];if(!row||!op)continue;const sg=segments(row);if(!sg.length)continue;
  const A=(row.attivita||[]).map(x=>[tm(x.da),tm(x.a)]).filter(([a,b])=>a!=null&&b>a),W=((payload.fuori_orario_v392||{})[d]||[]).filter(w=>(w.ammessi||[]).includes(e.nome)).map(w=>[tm(w.da),tm(w.a)]);
  let bad=false;for(const [a,b] of sg)for(let t=a;t<b&&!bad;t+=5)if((t<op[0]||t>=op[1])&&!A.concat(W).some(([x,y])=>x<=t&&t<y))bad=true;if(!bad)continue;
  const a0=sg[0][0],b1=sg[sg.length-1][1],delta=b1-a0>op[1]-op[0]?null:a0<op[0]?op[0]-a0:b1>op[1]?op[1]-b1:null;const f=L=>L.map(([a,b])=>hm(a)+'–'+hm(b)).join(' / ');
  out.push({persona:e.nome,giorno:d,turno:f(sg),op,delta,proposta:delta?f(sg.map(([a,b])=>[a+delta,b+delta])):null});}
 return out;}
function analyze(payload,opt={}){
 const M=model(payload),probs=[],gran=M.gran;
 if(opt.manuali!==false)for(const c of manualConflicts(payload).filter(c=>!c.avviso))probs.push({tipo:'Turno inserito a mano non conforme',dove:`${c.persona} · ${c.giorno} ${c.fascia}`,
  perche:c.regola+'. Con questo turno bloccato Colab non può calcolare la settimana',dove_correggere:`${P_GRIGLIA}: correggi o sblocca il turno di ${c.persona} (${c.giorno}); oppure ${P_REGOLE} -> la regola indicata`,
  gravita:'impossibile',persona:c.persona,giorno:c.giorno,fascia:c.fascia,regola:c.regola,regola_tipo:c.tipo,manuale:true});
 const add=(tipo,dove,perche,corr,extra={})=>probs.push({tipo,dove,perche,dove_correggere:corr,gravita:'impossibile',...extra});
 // CS §6: copertura assegnata dal direttore a una persona assente in quella fascia (assenza registrata dopo): non conta.
 for(const f of payload.coperture_forzate_non_valide_v98||[])add('Copertura assegnata non valida',`${f.giorno} ${f.dal}-${f.al} · ${f.reparto||'negozio'}`,
  `${f.nome} è assegnata/o a ${f.reparto||'negozio'} ma in quella fascia non è disponibile (${f.motivo}): la copertura non viene conteggiata né inviata a Colab`,
  `Crea l’orario -> decisioni: annulla la copertura o assegnala a un'altra persona; ${P_FERIE}: assenza di ${f.nome}`,{giorno:f.giorno,dal:f.dal,al:f.al,reparto:f.reparto,persona:f.nome});
 const groups=Object.keys(M.gdefs);
 // EV-14 (98.1): attività operative obbligatorie (con opt.obiettivi anche le altre) = domanda di persone abilitate che
 // condividono la stessa capacità dei reparti: chi scarica alle 10 non copre la cassa alle 10. Le attività che contano
 // nel presidio vendita valgono anche nel minimo del negozio (come i reparti «curva»).
 const {ACT,actG,actBy,curveX,allG,actOk,grpsOf,actNeed}=actModel(M,payload,groups,opt);
 const actLab=g=>'attività «'+(actBy[g]?.nome||g)+'»';
 if(opt.strutturali!==false)for(const x of detachedActivities(M,payload,ACT)){const pre=x.da<x.op[0],vuoto=pre?x.al<x.op[0]:x.da>x.op[1];
  add(`Attività «${x.a.nome}» impossibile`,`${x.d} ${hm(x.da)}-${hm(x.al)} · attività «${x.a.nome}»`,
   (vuoto?`${x.d} il negozio ${pre?`apre alle ${hm(x.op[0])} e l’attività finisce alle ${hm(x.al)}`:`chiude alle ${hm(x.op[1])} e l’attività inizia alle ${hm(x.da)}`}: in mezzo non può esserci nessuno, `:'')+`e un pezzo di turno deve durare almeno ${h1(x.mp/60)} h. Nessun turno può contenerla`,
   `Lavori ricorrenti -> ${x.a.nome} -> «Segue l’orario del negozio», così si sposta da sola; oppure «Elimina» solo per questo giorno`,
   {giorno:x.d,dal:hm(x.da),al:hm(x.al),reparto:'',attivita:x.a.id,staccata:true});}
 if(opt.strutturali!==false)for(const x of stepActivities(M,payload,ACT)){const k=x.n-x.r,chi=k===1?'una persona':k+' persone';
  add(`Attività «${x.a.nome}» impossibile`,`${x.d} ${hm(x.da)}-${hm(x.al)} · attività «${x.a.nome}»`,
   `${x.d} servono ${x.n} persone alle ${hm(x.x)} ma solo ${x.r} alle ${hm(x.y)}, ${x.pre?`prima dell’apertura delle ${hm(x.op[0])}`:`dopo la chiusura delle ${hm(x.op[1])}`}: ${chi} non ${k===1?'può':'possono'} restare senza lavoro né fare un turno sotto le ${h1(x.mp/60)} h. Resterebbe sempre scoperta`,
   `Assenze e lavori -> ${x.a.nome}: chiedi ${x.n} persone ${x.pre?'fino all’apertura':'dalla chiusura in poi'}, oppure ${x.r} per tutta la fascia`,
   {giorno:x.d,dal:hm(x.da),al:hm(x.al),reparto:'',attivita:x.a.id,gradino:true});}
 // Fase 10: con opt.obiettivi anche i minimi impostati come «preferibili» (soft) entrano nel controllo: servono solo a
 // segnalare gli OBIETTIVI non raggiungibili, separati dai minimi obbligatori (vedi analyzeLevels).
 const on=m=>opt.obiettivi?m!=='off':m==='hard';
 const hardStore=on(M.mode('presidio_min_gen','presidio_min_generale')),deptMode=M.mode('presidio_min_rep','presidio_min_reparto');
 const deptOn=g=>on(P95()?P95().modeOf(M.gdefs[g],deptMode):deptMode);// v95: obbligatoria/preferibile per singolo reparto
 const fixedNames=d=>new Set(M.emps.filter(e=>M.fixed[e.nome]?.[d]).map(e=>e.nome));
 const forcedNames=d=>new Set((payload.coperture_forzate_v92||[]).filter(f=>up(f.giorno)===d).map(f=>f.nome));
 const pool=(d,sl)=>M.emps.filter(e=>!M.excluded(e)&&!fixedNames(d).has(e.nome)&&!forcedNames(d).has(e.nome)&&!M.absence(e,d,sl));
 const general=e=>!M.gdefs[up(e.gruppo_presidio)];
 const slotRows=[],keySlots={};// per raggruppare le fasce con lo stesso problema; fasce di apertura/chiusura per le chiavi
 const dayNeed={};// d -> {g: minuti, NEGOZIO: minuti}
 const dayPeak={};// RS-17: d -> {g: persone contemporanee massime}
 for(const d of DAYS){const op=M.open[d];if(!op)continue;dayNeed[d]={};const fxN=fixedNames(d);
  for(let sl=op[0];sl<op[1];sl+=gran){
   const fx=fixedAt(M,payload,d,sl);const need={};let curveMin=0;
   for(const g of groups){const m=deptOn(g)?M.groupMin(g,d,sl):(!opt.obiettivi?M.groupObl(g,d,sl):0);const have=fx.filter(x=>x.group===g).length;need[g]=Math.max(0,m-have);if(M.curve.has(g))curveMin+=need[g];}
   const an=actNeed(d,sl);for(const g of actG){need[g]=an[g]||0;if(curveX.has(g))curveMin+=need[g];}
   const sm=hardStore?M.storeMin(d,sl):0,fxGen=fx.filter(x=>x.general).length;const extra=Math.max(0,sm-fxGen-curveMin);
   for(const g of allG){dayNeed[d][g]=(dayNeed[d][g]||0)+need[g]*gran;const pk=dayPeak[d]||(dayPeak[d]={});if(need[g]>(pk[g]||0))pk[g]=need[g];}dayNeed[d].NEGOZIO=(dayNeed[d].NEGOZIO||0)+extra*gran;
   // CS (98.6.0): persona obbligatoria in un'attività presente in questa fascia = solo quell'attività (non copre altro)
   const avail=pool(d,sl);const obAt=e=>actG.find(g=>need[g]>0&&(actBy[g].obbligatori||[]).includes(e.nome));
   const people=avail.map(e=>{const ob=obAt(e);return {id:e.nome,cap:1,groups:ob?[ob]:grpsOf(e),solo:ob||null};});
   if(sl===op[0]||sl===op[1]-gran)(keySlots[d]=keySlots[d]||{})[sl]={need:{...need},extra,sm,people};
   const res=allocate(people,allG,curveX,need,extra,new Set(avail.filter(e=>general(e)&&!obAt(e)).map(e=>e.nome)),new Set(actG));
   if(res.ok)continue;
   for(const [g,miss] of Object.entries(res.mancanti)){
    if(g==='NEGOZIO'){const away=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&M.absence(e,d,sl)).map(e=>`${e.nome} (${M.absence(e,d,sl)})`);
     slotRows.push({d,sl,g,key:`NEGOZIO|${away.join(';')}`,tipo:'Minimo negozio impossibile',mm:`${sm-miss}/${sm}`,
      perche:`minimo negozio ${sm}; persone utilizzabili ${sm-miss}`+(away.length?`; non disponibili: ${names(away)}`:''),
      corr:`${P_REGOLE} -> Presidio minimo (questa fascia), oppure «Assegna copertura per questa fascia»; ${P_FERIE}: assenze`});continue;}
    if(actBy[g]){const a=actBy[g],req=need[g],elig=M.emps.filter(e=>actOk(e,g));
     const away=elig.filter(e=>!fxN.has(e.nome)&&M.absence(e,d,sl)).map(e=>`${e.nome} (${M.absence(e,d,sl)})`);
     const busy=elig.filter(e=>{const u=res.uso[e.nome]||{};return !u[g]&&Object.keys(u).some(k=>k!==g);}).map(e=>`${e.nome} (${Object.keys(res.uso[e.nome]).filter(k=>k!=='_GEN').map(k=>actBy[k]?'attività «'+actBy[k].nome+'»':k).join('/')||'presidio vendita'})`);
     let perche=`servono ${req} ${req===1?'persona':'persone'}; utilizzabili ${req-miss}; abilitate: ${elig.length}`;
     if(away.length)perche+=`; non disponibili: ${names(away)}`;if(busy.length)perche+=`; impegnate alla stessa ora in: ${names(busy)}`;
     slotRows.push({d,sl,g,key:`${g}|${perche}`,tipo:`Attività «${a.nome}» impossibile`,mm:`${req-miss}/${req}`,perche,attivita:a.id,
      corr:`Lavori ricorrenti -> ${a.nome} -> «Chi»: abilita altre persone, oppure sposta o annulla l’attività questa settimana; ${P_FERIE}: assenze`});continue;}
    const ob=!deptOn(g),req=ob?M.groupObl(g,d,sl):M.groupMin(g,d,sl),elig=M.emps.filter(e=>!M.excluded(e)&&M.canCover(e,g));
    const away=elig.filter(e=>!fxN.has(e.nome)&&M.absence(e,d,sl)).map(e=>`${e.nome} (${M.absence(e,d,sl)})`);
    const busy=elig.filter(e=>{const u=res.uso[e.nome]||{};return !u[g]&&Object.keys(u).some(k=>k!==g);}).map(e=>`${e.nome} (${Object.keys(res.uso[e.nome]).filter(k=>k!=='_GEN').map(k=>actBy[k]?'attività «'+actBy[k].nome+'»':k).join('/')||'presidio vendita'})`);
    const fixedOther=elig.filter(e=>fxN.has(e.nome)).map(e=>`${e.nome} (turno fissato)`);
    let perche=`${ob?'obbligatorie':'minimo'} ${req}; persone utilizzabili ${req-miss}; abilitate al reparto: ${elig.length}`;
    if(away.length)perche+=`; non disponibili: ${names(away)}`;if(busy.length)perche+=`; necessarie in altri reparti alla stessa ora: ${names(busy)}`;if(fixedOther.length)perche+=`; ${names(fixedOther)}`;
    const corr=g==='CASSA'?`«Assegna copertura per questa fascia»; ${P_PERSONE} -> «Abilitato alla cassa»; ${P_REGOLE} -> Presidio minimo (cassa)`
     :`«Assegna copertura per questa fascia»; ${P_PERSONE} -> «Può coprire anche»; ${P_REGOLE} -> Reparti -> minimo ${g}`;
    slotRows.push({d,sl,g,key:`${g}|${perche}`,tipo:`Minimo ${g} impossibile`,mm:`${req-miss}/${req}`,perche,corr});}}}
 // raggruppa fasce consecutive con la stessa causa
 slotRows.sort((a,b)=>a.key.localeCompare(b.key)||DAYS.indexOf(a.d)-DAYS.indexOf(b.d)||a.sl-b.sl);
 for(let i=0;i<slotRows.length;){const r=slotRows[i];let j=i,end=r.sl+gran;while(j+1<slotRows.length&&slotRows[j+1].key===r.key&&slotRows[j+1].d===r.d&&slotRows[j+1].sl===end){j++;end+=gran;}
  add(r.tipo,`${r.d} ${hm(r.sl)}-${hm(end)} · ${r.g==='NEGOZIO'?'negozio':actBy[r.g]?actLab(r.g):r.g}`,`${r.perche} (manca ${r.mm.split('/').map(Number).reduce((a,b)=>b-a)} persona/e per ${h1((end-r.sl)/60)} h)`,r.corr,
   {giorno:r.d,dal:hm(r.sl),al:hm(end),reparto:r.g==='NEGOZIO'||actBy[r.g]?'':r.g,...(actBy[r.g]?{attivita:actBy[r.g].id}:{}),minimo:+r.mm.split('/')[1],utilizzabili:+r.mm.split('/')[0]});i=j+1;}
 const slotFail=new Set(probs.map(p=>p.giorno+'|'+p.reparto));
 // ore del giorno: ogni persona al massimo «Max ore al giorno» (fissati gia' tolti)
 for(const d of DAYS){if(!dayNeed[d])continue;const op=M.open[d],fxN=new Set([...fixedNames(d),...forcedNames(d)]);
  const avail=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&!M.absence(e,d,null));
  const people=avail.map(e=>{let m=0;for(let sl=op[0];sl<op[1];sl+=gran)if(!M.absence(e,d,sl))m+=gran;return{id:e.nome,cap:Math.min(M.maxDay,m),groups:grpsOf(e)};});
  const res=allocate(people,allG,curveX,dayNeed[d],dayNeed[d].NEGOZIO,new Set(avail.filter(general).map(e=>e.nome)),new Set(actG));
  if(res.ok)continue;
  for(const [g,miss] of Object.entries(res.mancanti)){if(slotFail.has(d+'|'+(g==='NEGOZIO'?'':g))||actBy[g]&&probs.some(p=>p.giorno===d&&p.attivita===actBy[g].id))continue;
   const need=g==='NEGOZIO'?dayNeed[d].NEGOZIO:dayNeed[d][g],lab=g==='NEGOZIO'?'negozio':actBy[g]?actLab(g):g;
   add(`Ore del giorno insufficienti · ${lab}`,`${d} · ${lab}`,
    `i minimi richiedono ${h1(need/60)} h di presenza ${g==='NEGOZIO'?'in negozio':'in '+g}; le persone disponibili quel giorno ne possono dare ${h1((need-miss)/60)} h `+
    `(massimo ${h1(M.maxDay/60)} h ciascuna, gia' tolte le ore che servono negli altri reparti)`,
    `${P_REGOLE} -> Presidio minimo / Reparti (${d}); ${P_FERIE}: assenze di ${d}; «Assegna copertura per questa fascia»`,{giorno:d,reparto:g==='NEGOZIO'?'':g,ore_richieste:Math.round(need/0.6)/100,ore_utilizzabili:Math.round((need-miss)/0.6)/100,ore_mancanti:Math.round(miss/0.6)/100});}}
 // ore della settimana: ore nette di contratto condivise tra i reparti abilitati
 const wNeed={};for(const d in dayNeed)for(const [g,m] of Object.entries(dayNeed[d]))wNeed[g]=(wNeed[g]||0)+m;
 for(const a of ACT)for(const t of a.totali||[])wNeed[up(a.gruppo)]=(wNeed[up(a.gruppo)]||0)+Math.max(0,int(t.need,0))*gran;
 const avail=M.emps.filter(e=>!M.excluded(e));
 const reachOf=e=>M.reach(e,d=>!!M.fixed[e.nome]?.[d],d=>forcedNames(d).has(e.nome));
 const ot=Math.max(0,Math.round(num(opt.straordinarioMin,0)));// Fase 11: soluzione B, straordinario autorizzato a persona
 const cap={};for(const e of avail)cap[e.nome]=Math.min(Math.round(M.netHours(e)*60)+ot,reachOf(e).minuti);
 const people=avail.map(e=>({id:e.nome,cap:cap[e.nome],cash:M.cashCap(e),groups:grpsOf(e)}));
 const wres=allocate(people,allG,curveX,wNeed,wNeed.NEGOZIO,new Set(avail.filter(general).map(e=>e.nome)),new Set(actG));
 if(!wres.ok)for(const [g,miss] of Object.entries(wres.mancanti)){
  const need=g==='NEGOZIO'?wNeed.NEGOZIO:wNeed[g];
  const elig=g==='NEGOZIO'?[]:avail.filter(e=>actBy[g]?actOk(e,g):M.canCover(e,g));const lab=g==='NEGOZIO'?'negozio':actBy[g]?actLab(g):g;
  const detail=elig.map(e=>{const u=wres.uso[e.nome]||{},other=Object.entries(u).filter(([k])=>k!==g&&k!=='_GEN');
   const own=up(e.gruppo_presidio)===g?'':` (reparto principale ${up(e.gruppo_presidio)||'-'})`;
   return `${e.nome} ${h1(cap[e.nome]/60)} h${own}`+(other.length?`, di cui ${other.map(([k,v])=>`${h1(v/60)} h in ${k==='_GEN'?'negozio':k}`).join(', ')}`:'')+(g==='CASSA'&&e.ore_cassa_max_sett?`, tetto cassa ${e.ore_cassa_max_sett} h`:'');});
  add(`Ore della settimana insufficienti · ${lab}`,`settimana · ${lab}`,
   `i minimi richiedono ${h1(need/60)} h ${g==='NEGOZIO'?'di presenza in negozio':'in '+g}; con le ore di contratto nette (gia' tolte assenze e turni fissati) e le ore che servono negli altri reparti `+
   `ne restano ${h1((need-miss)/60)} h: mancano almeno ${h1(miss/60)} h`+(detail.length?`. Persone abilitate: ${detail.slice(0,8).join('; ')}`:''),
   g==='CASSA'?`${P_PERSONE} -> «Abilitato alla cassa» / «Massimo ore in cassa a settimana»; ${P_REGOLE} -> Presidio minimo (cassa)`
    :`${P_PERSONE} -> «Ore settimanali di contratto» / «Può coprire anche»; ${P_REGOLE} -> Presidio minimo / Reparti; ${P_FERIE}: assenze`,
   {reparto:g==='NEGOZIO'?'':g,ore_richieste:Math.round(need/0.6)/100,ore_utilizzabili:Math.round((need-miss)/0.6)/100,ore_mancanti:Math.round(miss/0.6)/100,settimana:true});}
 // RS-17 (17/12): giorni di lavoro. Le ore possono bastare ma non i turni: con un massimo di X h a persona al giorno,
 // un reparto presidiato dall'apertura alla chiusura richiede ogni giorno almeno ceil(minuti/X) persone diverse (mai
 // meno del picco di persone contemporanee). Le persone abilitate lavorano al massimo i loro giorni lavorabili (riposi
 // di contratto/regola, assenze, chiusure, turni fissati: come il motore). Condizione necessaria per singolo reparto,
 // applicata solo con «Max ore al giorno» e «Riposi minimi» obbligatori.
 if(M.mode('max_ore_giorno')==='hard'&&M.mode('riposi_minimi','riposi_minimi')==='hard')for(const g of groups){// D-451: anche i minimi fissi per fascia (prima solo i reparti con la regola generale obbligatoria)
  const L={};let need=0;for(const d in dayNeed){const m=dayNeed[d][g]||0;if(m<=0)continue;L[d]=Math.max((dayPeak[d]||{})[g]||0,Math.ceil(m/M.maxDay));need+=L[d];}
  if(!need||probs.some(p=>p.reparto===g))continue;// già segnalato (fascia, giorno o settimana)
  const ds=Object.keys(L),busy=(e,d)=>!!M.fixed[e.nome]?.[d]||forcedNames(d).has(e.nome)||!!M.absence(e,d,null);
  const rows=avail.filter(e=>M.canCover(e,g)).map(e=>({e,gg:Math.min(reachOf(e).giorni,ds.filter(d=>!busy(e,d)).length)}));
  const have=rows.reduce((a,r)=>a+r.gg,0);if(have>=need)continue;
  add(`Giorni di lavoro insufficienti · ${g}`,`settimana · ${g}`,
   `per coprire il minimo${deptOn(g)?'':' fisso'} di ${g} servono almeno ${need} turni nella settimana (${ds.map(d=>`${d} ${L[d]}`).join(', ')}): con massimo ${h1(M.maxDay/60)} h a persona al giorno `+
   `una sola persona non copre tutta la fascia. Le persone abilitate possono lavorare in tutto ${have} giorni (${rows.map(r=>`${r.e.nome} ${r.gg}`).join('; ')||'nessuna'}; già tolti riposi, assenze e turni fissati): manca almeno ${need-have} turno/i`,
   `${P_PERSONE} -> «Può coprire anche» (${g}) / «Giorni lavorativi a settimana»; ${P_REGOLE} -> Reparti -> minimo ${g} (fasce); ${P_REGOLE} -> Max ore al giorno; ${P_FERIE}: assenze`,
   {reparto:g,turni_richiesti:need,giorni_utilizzabili:have,max_ore_giorno:M.maxDay/60,settimana:true});}
 // ore di contratto non pianificabili
 for(const e of avail){if(M.aMano(e))continue;const due=Math.round(M.netHours(e)*60),rc=reachOf(e);const fx=DAYS.filter(d=>M.fixed[e.nome]?.[d]);
  // D-438: orario fisso: si dice quale turno, in quale giorno, non sta nell'apertura (prima solo «N giorni lavorabili»)
  const tf=M.hasTpl(e)?DAYS.filter(d=>M.open[d]&&!M.fixed[e.nome]?.[d]&&M.absence(e,d,null)==='nessun turno fisso valido'&&Object.values(((e.db||{})[d])||{}).some(p=>segments(p).length)):[];
  if(on(M.mode('ore_contrattuali'))&&due>rc.minuti&&tf.length){const f=L=>L.map(([a,b])=>hm(a)+'–'+hm(b)).join(' / ');
   add('Ore di contratto non pianificabili',e.nome,
    `${tf.map(d=>`${d} il turno fisso (${Object.entries(e.db[d]).filter(([,p])=>segments(p).length).map(([k,p])=>`${k} ${f(segments(p))}`).join(', ')}) non sta nell’orario del negozio ${hm(M.open[d][0])}–${hm(M.open[d][1])}`).join('; ')}. Senza ${tf.length===1?'quel giorno':'quei giorni'} si possono pianificare ${h1(rc.minuti/60)} h su ${h1(due/60)}`,
    `${P_GRIGLIA}: scrivi il turno di ${tf.join(' e ')} (per esempio con l’ingresso all’apertura); oppure ${P_FERIE}: ferie o permesso a ore`,{persona:e.nome,turno_fisso:tf});}
  else if(on(M.mode('ore_contrattuali'))&&due>rc.minuti)add('Ore di contratto non pianificabili',e.nome,
   `servono ancora ${h1(due/60)} h ma al massimo se ne possono pianificare ${h1(rc.minuti/60)} h (${rc.giorni} giorni lavorabili dopo riposi`+
   (fx.length?`, turni fissati ${fx.join(' ')}`:'')+`, assenze e massimo ${h1(M.maxDay/60)} h al giorno)`,
   (fx.length?`${P_GRIGLIA}: turni fissati della persona; `:'')+`${P_PERSONE} -> «Ore settimanali di contratto» / «Giorni lavorativi a settimana»; ${P_FERIE}: assenze; ${P_REGOLE} -> Riposi`,{persona:e.nome});}
 // D-180: reparti con copertura ridotta accettata (minimo flessibile per fascia, quota obbligatoria sulla settimana)
 if(!opt.obiettivi){const pg=groups.filter(g=>(P95()?.reducedPct(M.gdefs[g],deptMode))||0);
  if(pg.length)for(const r of groupCoverage(payload,{only:pg}).reparti)if(r.perc_max<r.accettata_pct)
   add(`Copertura ridotta non raggiungibile · ${r.reparto}`,`settimana · ${r.reparto}`,
    `accettata almeno il ${r.accettata_pct}% delle ${h1(r.ore_richieste)} h-persona del minimo (${h1(Math.ceil(r.ore_richieste*r.accettata_pct)/100)} h); con le persone e le ore di questa settimana se ne possono coprire al massimo ${h1(r.ore_coperte_max)} h (${r.perc_max}%)`,
    `${P_REGOLE} -> Reparti -> ${r.reparto}: fasce di presidio o «Copertura accettata»; ${P_PERSONE} -> «Può coprire anche»; ${P_FERIE}: assenze`,
    {reparto:r.reparto,ore_richieste:r.ore_richieste,ore_utilizzabili:r.ore_coperte_max,ore_mancanti:Math.round((r.ore_richieste*r.accettata_pct/100-r.ore_coperte_max)*100)/100,settimana:true,copertura_pct:r.accettata_pct});}
 // D-449: quota per fascia sul minimo o sul «vorrei»: se nemmeno al massimo si arriva alle ore pretese, è impossibile
 if(!opt.obiettivi)for(const cosa of ['min','des']){const gq=groups.filter(g=>P95()&&P95().modeOf(M.gdefs[g],deptMode)!=='off'&&Object.values(M.gdefs[g]?.fasce_v95||{}).flat().some(f=>f&&f['pct_'+cosa]));if(!gq.length)continue;
  for(const r of groupCoverage(payload,{only:gq,vorrei:cosa==='des'}).reparti)if(r.con_quote&&r.ore_coperte_max+0.01<r.ore_regola){const n=cosa==='min'?'minimo':'«vorrei»';
   add(`Ore insufficienti per il ${n} · ${r.reparto}`,`settimana · ${r.reparto}`,`con le percentuali scelte servono almeno ${h1(r.ore_regola)} h delle ${h1(r.ore_richieste)} h del ${n}; con le persone e le ore di questa settimana se ne possono coprire al massimo ${h1(r.ore_coperte_max)} h`,
    `${P_REGOLE} -> Reparti -> ${r.reparto}: abbassa le persone o la percentuale; ${P_PERSONE} -> «Può coprire anche»; ${P_FERIE}: assenze`,
    {reparto:r.reparto,ore_richieste:r.ore_richieste,ore_utilizzabili:r.ore_coperte_max,ore_mancanti:Math.round((r.ore_regola-r.ore_coperte_max)*100)/100,settimana:true});}}
 // chiavi
 const key=(field,minKey,atOpen)=>{const need=int(payload[minKey]??M.cfg[minKey],1);if(need<=0||!on(M.mode(field)))return;
  const holders=M.emps.filter(e=>e[field]);// RC-01: nessuna persona abilitata con regola obbligatoria = impossibilità certa (prima il controllo saltava)
  for(const d of DAYS){const op=M.open[d];if(!op)continue;const sl=atOpen?op[0]:op[1]-gran;
   const ok=holders.filter(e=>{const fx=M.fixed[e.nome]?.[d];if(fx)return segments(fx).some(([a,b])=>a<=sl&&sl<b);return !M.absence(e,d,sl);});
   if(ok.length<need){const away=holders.filter(e=>!ok.includes(e)).map(e=>`${e.nome} (${M.absence(e,d,sl)||'turno fissato fuori orario'})`);
    const lab=atOpen?'Chiavi apertura':'Chiavi chiusura';
    add(`${lab} impossibili`,`${d} ${atOpen?'apertura':'chiusura'}`,`servono ${need} persone con le chiavi, disponibili ${ok.length}`+(away.length?`; non disponibili: ${names(away)}`:holders.length?'':'; nessuno ha le chiavi'),
     `${P_PERSONE} -> «${lab}» per un'altra persona; ${P_FERIE}: assenze di ${d}`,{giorno:d});}
   else{// CS (98.6.0): chiavi INSIEME alle altre richieste della fascia (GOPVDisp.slotFlow). Chi è obbligato o necessario in
    // un'attività con «apertura/chiusura» disattivata non apre e non chiude: prima contava come titolare disponibile.
    const ks=keySlots[d]?.[sl],X=DSP();
    if(ks&&X){const fxK=ok.filter(e=>M.fixed[e.nome]?.[d]).length,kneed=Math.max(0,need-fxK);
     const dem=Object.entries(ks.need).filter(([,n])=>n>0).map(([g,n])=>({id:g,need:n,negozio:curveX.has(g),prima:actG.includes(g),chiavi_ok:!(actBy[g]&&actBy[g].apertura===false)}));
     const persone=ks.people.map(p=>({id:p.id,domande:p.groups,solo:p.solo,gen:!p.solo&&general(M.emps.find(e=>e.nome===p.id)||{}),chiavi:!!(M.emps.find(e=>e.nome===p.id)||{})[field]}));
     for(const e of M.emps)if(e[field]&&M.excluded(e)&&!M.fixed[e.nome]?.[d]&&!M.absence(e,d,sl)&&!persone.some(p=>p.id===e.nome))persone.push({id:e.nome,domande:[],gen:false,chiavi:true});
     const r=kneed>0?X.slotFlow({persone,domande:dem,negozio:ks.extra+dem.filter(x=>x.negozio).reduce((t,x)=>t+x.need,0),chiavi:kneed}):null;
     if(r&&r.chiavi&&r.chiavi.have<r.chiavi.need){const lab=atOpen?'Chiavi apertura':'Chiavi chiusura';
      const imp=r.chiavi.impegnate.map(n=>{const g=r.uso[n],p=persone.find(x=>x.id===n);return `${n} (${p?.solo?'obbligatoria in':'necessaria in'} attività «${actBy[g]?.nome||g}», che non consente ${atOpen?'l\'apertura':'la chiusura'})`;});
      const away=holders.filter(e=>!ok.includes(e)).map(e=>`${e.nome} (${M.absence(e,d,sl)||'turno fissato fuori orario'})`);
      add(`${lab} impossibili`,`${d} ${atOpen?'apertura':'chiusura'} ${hm(atOpen?sl:sl+gran)}`,`servono ${need} ${need===1?'persona':'persone'} con le chiavi ${atOpen?'all\'apertura':'alla chiusura'}; titolari presenti ${ok.length}, ma ${names(imp)}`+(away.length?`; non disponibili: ${names(away)}`:'')+`: utilizzabili ${r.chiavi.have+fxK} (manca ${r.chiavi.need-r.chiavi.have})`,
       `${P_PERSONE} -> «${lab}» per un'altra persona presente; Lavori ricorrenti: orario dell'attività o persona obbligatoria; ${P_FERIE}: assenze di ${d}`,{giorno:d,chiavi_simultanee:true});}}}
   // AU-01 (audit 13/12): attività obbligatoria prima dell'apertura / dopo la chiusura con persone fissate = primo
   // ingresso / ultima uscita operativi. Fuori orario si entra solo per un'attività: chi apre deve esservi abilitato.
   const out=[];for(const a of payload.attivita_v100||[])if(a&&a.obbligatoria!==false)for(const [g,x,mn] of a.slot_min||[])if(g===d&&+mn>0&&(atOpen?+x<op[0]:+x>=op[1]))out.push({a,sl:+x});
   if(out.length){const t=atOpen?Math.min(...out.map(o=>o.sl)):Math.max(...out.map(o=>o.sl)),acts=out.filter(o=>o.sl===t&&o.a.apertura!==false).map(o=>o.a);
    const ok2=holders.filter(e=>acts.some(a=>(a.abilitati||[]).includes(e.nome))&&!M.absence(e,d,t));
    if(ok2.length<need){const lab=atOpen?'Chiavi apertura':'Chiavi chiusura',nm=out.filter(o=>o.sl===t).map(o=>o.a.nome).join(', ');
     add(`${lab} impossibili`,`${d} ${atOpen?'primo ingresso':'ultima uscita'} ${hm(atOpen?t:t+gran)}`,`${nm} ${atOpen?'inizia alle '+hm(t)+', prima dell\'apertura al pubblico':'finisce alle '+hm(t+gran)+', dopo la chiusura al pubblico'}: servono ${need} persone con le chiavi abilitate all'attività, disponibili ${ok2.length}`+(holders.length?'':'; nessuno ha le chiavi'),
      `${P_PERSONE} -> «${lab}» per una persona abilitata a ${nm}; Lavori ricorrenti -> ${nm}: persone abilitate o orario`,{giorno:d});}}}};
 key('chiavi_apertura','apertura_min_chiavi',true);key('chiavi_chiusura','chiusura_min_chiavi',false);
 // RC (Fase 7, ciclo completo): chiavi sulla SETTIMANA. Ogni giorno può avere abbastanza persone con le chiavi, ma le
 // stesse persone non bastano per tutti i giorni (giorni lavorabili dopo riposi e assenze; un turno più corto
 // dell'apertura non copre insieme apertura e chiusura). Prima: «nessuna impossibilità» e motore INFEASIBLE.
 {const need={ap:0,ch:0,both:0},minAp=on(M.mode('chiavi_apertura'))?int(payload.apertura_min_chiavi??M.cfg.apertura_min_chiavi,1):0,minCh=on(M.mode('chiavi_chiusura'))?int(payload.chiusura_min_chiavi??M.cfg.chiusura_min_chiavi,1):0;
  if(minAp>0||minCh>0){const failedDays=new Set(probs.filter(p=>/^Chiavi (apertura|chiusura) impossibili/.test(p.tipo)).map(p=>p.giorno));
   const hasF=(e,f,d,sl)=>{const fx=M.fixed[e.nome]?.[d];return !!(e[f]&&fx&&segments(fx).some(([a,b])=>a<=sl&&sl<b));};
   const days=[];
   for(const d of DAYS){const op=M.open[d];if(!op||failedDays.has(d))continue;
    const ra=Math.max(0,minAp-M.emps.filter(e=>hasF(e,'chiavi_apertura',d,op[0])).length),rc=Math.max(0,minCh-M.emps.filter(e=>hasF(e,'chiavi_chiusura',d,op[1]-gran)).length);
    const long=op[1]-op[0]>M.maxDay;need.ap+=ra;need.ch+=rc;need.both+=long?ra+rc:Math.max(ra,rc);if(ra||rc)days.push(d);}
   const daysOf=e=>{const r=reachOf(e);const free=days.filter(d=>!M.fixed[e.nome]?.[d]&&!forcedNames(d).has(e.nome)&&!M.absence(e,d,null)).length;return Math.min(r.giorni,free);};
   const cap=f=>M.emps.filter(e=>!M.excluded(e)&&(f?e[f]:(e.chiavi_apertura||e.chiavi_chiusura))).reduce((t,e)=>t+daysOf(e),0);
   const capAp=cap('chiavi_apertura'),capCh=cap('chiavi_chiusura'),capAll=cap(null);
   const who=f=>names(M.emps.filter(e=>!M.excluded(e)&&(f?e[f]:(e.chiavi_apertura||e.chiavi_chiusura))).map(e=>`${e.nome} ${daysOf(e)} gg`));
   const chk=(n,c,lab,f)=>{if(n>c)add(`Chiavi della settimana insufficienti · ${lab}`,`settimana · ${lab}`,
     `servono ${n} turni con le chiavi (${lab}) nei giorni aperti; le persone abilitate possono lavorare al massimo ${c} giorni in tutto`+
     (lab==='apertura e chiusura'?` (un turno di massimo ${h1(M.maxDay/60)} h non copre insieme apertura e chiusura)`:'')+`. Abilitate: ${who(f)||'nessuna'}`,
     `${P_PERSONE} -> «Chiavi apertura» / «Chiavi chiusura» per altre persone; ${P_REGOLE} -> Chiavi (minimo); ${P_FERIE}: assenze`,{settimana:true,turni_richiesti:n,turni_possibili:c});};
   chk(need.ap,capAp,'apertura','chiavi_apertura');chk(need.ch,capCh,'chiusura','chiavi_chiusura');if(need.ap>0&&need.ch>0)chk(need.both,capAll,'apertura e chiusura',null);}}
 // D-64/D-65: chi ha già 2 domeniche di riposo nel mese deve lavorare la domenica (vincolo del motore). Se non può,
 // il motore non trova nessun orario: lo si dice qui, con persona e causa.
 const lim=M.lim||{},minTurno='min_ore_turno' in lim?Math.round(num(lim.min_ore_turno)*60):int(M.cfg.min_turno_min,180);
 const domMax=LIM().of(M.cfg).domeniche;
 for(const e of M.emps){if(!e.domenica_lavoro_per_limite||e.domenica_limite_modo==='soft'||!M.open.DOM||M.fixed[e.nome]?.DOM||forcedNames('DOM').has(e.nome))continue;
  const rm=up(((e.dettaglio_indisponibilita||[]).find(x=>up(x.giorno)==='DOM')||{}).motivo||'');
  if(rm||(e.indisponibile_settimana||[]).includes('DOM')||(e.off_days_fissi||[]).includes('DOM')||e.wk_disponibile===false)continue;// il motore non la impone
  let why=M.absence(e,'DOM',null);
  if(!why){let m=0;for(let sl=M.open.DOM[0];sl<M.open.DOM[1];sl+=gran)if(!M.absence(e,'DOM',sl))m+=gran;if(m<Math.min(minTurno,M.open.DOM[1]-M.open.DOM[0]))why=`disponibile solo ${h1(m/60)} h la domenica, turno minimo ${h1(minTurno/60)} h`;}
  if(!why&&M.reach(e,d=>!!M.fixed[e.nome]?.[d],d=>forcedNames(d).has(e.nome)).giorni<1)why='nessun giorno lavorabile rimasto dopo riposi e turni già fissati';
  if(!why&&on(M.mode('ore_contrattuali'))&&Math.round(M.netHours(e)*60)<minTurno)why=`restano ${h1(M.netHours(e))} h di contratto, meno del turno minimo di ${h1(minTurno/60)} h`;
  if(why)add('Domenica obbligatoria non pianificabile',`${e.nome} · DOM`,`ha già ${domMax} ${domMax===1?'domenica':'domeniche'} di riposo nel mese, quindi questa domenica deve lavorare; ma ${why}`,
   `${P_GRIGLIA}: turni fissati di ${e.nome}; ${P_PERSONE} -> disponibilità e turni fissi; ${P_FERIE}: se è un'assenza, registrala come tale`,{giorno:'DOM',persona:e.nome});}
 return{ok:probs.length===0,problemi:probs,sintesi:{fasce_controllate:Object.values(M.open).filter(Boolean).reduce((t,[a,b])=>t+(b-a)/gran,0),persone:M.emps.length,reparti:groups.length}};
}

/** EV-16: incastri obbligati. Per ogni fascia: se per un'attività obbligatoria o un reparto con minimo obbligatorio le
 *  persone abilitate e disponibili sono esattamente quante ne servono, quelle persone sono «obbligate» lì; vengono tolte
 *  dalle altre richieste della stessa fascia e si ripete fino a stabilità (propagazione). Sono deduzioni certe dalle
 *  regole, mostrate al direttore: NON diventano vincoli nel file per Colab. Restituisce [{persona, giorno, dal, al,
 *  dove, tipo:'attivita'|'reparto', motivo}] con fasce consecutive unite. */
function forcedAssignments(payload){const M=model(payload),groups=Object.keys(M.gdefs),A=actModel(M,payload,groups,{}),gran=M.gran;
 const deptMode=M.mode('presidio_min_rep','presidio_min_reparto'),hardDept=g=>(P95()?P95().modeOf(M.gdefs[g],deptMode):deptMode)==='hard';
 const raw=[];
 for(const d of DAYS){const op=M.open[d];if(!op)continue;
  for(let sl=op[0];sl<op[1];sl+=gran){const fx=fixedAt(M,payload,d,sl),fxN=new Set(fx.map(x=>x.nome));
   const free=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&!M.absence(e,d,sl));
   const req=[];const an=A.actNeed(d,sl);
   for(const g of A.actG)if(an[g])req.push({k:g,n:an[g],tipo:'attivita',lab:A.actBy[g].nome,ok:e=>A.actOk(e,g)});
   for(const g of groups)if(!M.curve.has(g)){const rq=hardDept(g)?M.groupMin(g,d,sl):M.groupObl(g,d,sl);const n=Math.max(0,rq-fx.filter(x=>x.group===g).length);if(n)req.push({k:g,n,tipo:'reparto',lab:g,ok:e=>M.canCover(e,g)});}
   const taken=new Map();let changed=true;
   while(changed){changed=false;
    for(const r of req){if(r.done)continue;const pool=free.filter(e=>!taken.has(e.nome)&&r.ok(e));
     if(pool.length===r.n){for(const e of pool)taken.set(e.nome,r);r.done=true;changed=true;}}}
   for(const [n,r] of taken)raw.push({persona:n,giorno:d,sl,dove:r.lab,tipo:r.tipo,k:r.k,disp:r.n});}}
 raw.sort((x,y)=>x.persona.localeCompare(y.persona)||DAYS.indexOf(x.giorno)-DAYS.indexOf(y.giorno)||x.k.localeCompare(y.k)||x.sl-y.sl);
 const out=[];for(const r of raw){const l=out[out.length-1];
  if(l&&l.persona===r.persona&&l.giorno===r.giorno&&l._k===r.k&&l._end===r.sl){l._end+=gran;continue;}
  out.push({persona:r.persona,giorno:r.giorno,_a:r.sl,_end:r.sl+gran,_k:r.k,dove:r.dove,tipo:r.tipo,motivo:`servono ${r.disp} ${r.disp===1?'persona':'persone'} e solo ${r.disp===1?'questa è disponibile':'queste sono disponibili'}`});}
 return out.map(({_a,_end,_k,...x})=>({...x,dal:hm(_a),al:hm(_end)}));}

/** EV-14: disponibilità a una fascia (giorno d, minuto sl) con le stesse regole del controllo.
 *  teorica = persone pianificabili (non escluse); effettiva = senza assenze/indisponibilità a quell'ora;
 *  impegnata = già fissate (turni bloccati, fissi rigidi, coperture forzate) o necessarie alle attività obbligatorie;
 *  richiesta = minimo negozio + minimi netti dei reparti non curva; residua = effettiva − fissate fuori presidio − attività
 *  fuori presidio − richiesta (negativa = mancanza certa a quell'ora; 0 = nessun margine). */
function slotAvailability(payload,d,sl){const M=model(payload),groups=Object.keys(M.gdefs),A=actModel(M,payload,groups,{});
 const op=M.open[d];if(!op||sl<op[0]||sl>=op[1])return null;
 const fx=fixedAt(M,payload,d,sl),fxN=new Set(fx.map(x=>x.nome)),teo=M.emps.filter(e=>!M.excluded(e));
 const eff=teo.filter(e=>fxN.has(e.nome)||!M.absence(e,d,sl)),an=A.actNeed(d,sl);
 const actNs=Object.entries(an).filter(([g])=>!A.curveX.has(g)).reduce((t,[,n])=>t+n,0),actSale=Object.entries(an).filter(([g])=>A.curveX.has(g)).reduce((t,[,n])=>t+n,0);
 const nonCurve=groups.filter(g=>!M.curve.has(g)).reduce((t,g)=>t+Math.max(0,M.groupMin(g,d,sl)-fx.filter(x=>x.group===g).length),0);
 const req=M.storeMin(d,sl)+nonCurve;
 const absent=teo.filter(e=>!fxN.has(e.nome)&&M.absence(e,d,sl)).map(e=>({nome:e.nome,motivo:M.absence(e,d,sl)}));
 const fxNC=fx.filter(x=>!x.general).length,impegnata=fx.length+actNs+actSale,residua=eff.length-fxNC-actNs-req;
 const esito=residua<0?'rosso':residua===0?'arancione':residua===1?'giallo':'verde';
 return {giorno:d,fascia:hm(sl),teorica:teo.length,effettiva:eff.length,impegnata,fissate:fx.length,attivita:actNs+actSale,attivita_fuori_presidio:actNs,
  richiesta:req,residua,esito,assenti:absent};}

/** D-180 · Copertura dei reparti: per ogni reparto con minimo (obbligatorio, preferibile o con copertura ridotta)
 * ore-persona richieste dai minimi della settimana contro ore che le persone possono dare AL MASSIMO, con le stesse
 * regole del controllo (assenze, contratti netti, riposi, max ore al giorno, abilitazioni, ore condivise tra reparti,
 * presidio minimo del negozio se obbligatorio). Tutti i reparti contano al 100% del minimo: è la domanda «le ore
 * bastano?», indipendente da obbligatoria/preferibile. «coperte_max» è un limite superiore (fascia, giorno, settimana).
 * Restituisce {reparti:[{reparto, modalita, accettata_pct, ore_richieste, ore_coperte_max, ore_mancanti, perc_max,
 * ore_persone, persone, fasce:[{giorno,dal,al,minimo,utilizzabili}]}], gran}. */
function groupCoverage(payload,opt={}){
 const M=model(payload),gran=M.gran,groups=Object.keys(M.gdefs);
 const deptMode=M.mode('presidio_min_rep','presidio_min_reparto');
 const {ACT,actG,curveX,allG,grpsOf,actNeed}=actModel(M,payload,groups,opt);
 const modeG=g=>P95()?P95().modeOf(M.gdefs[g],deptMode):deptMode,pctG=g=>(P95()?.reducedPct(M.gdefs[g],deptMode))||100;
 const active=groups.filter(g=>modeG(g)!=='off'&&(!opt.only||opt.only.includes(g)));
 const hardStore=M.mode('presidio_min_gen','presidio_min_generale')==='hard';
 const fixedNames=d=>new Set(M.emps.filter(e=>M.fixed[e.nome]?.[d]).map(e=>e.nome));
 const forcedNames=d=>new Set((payload.coperture_forzate_v92||[]).filter(f=>up(f.giorno)===d).map(f=>f.nome));
 const general=e=>!M.gdefs[up(e.gruppo_presidio)];
 const chiede=opt.vorrei?M.groupDes:M.groupMin;const R={};for(const g of active)R[g]={need:0,regola:0,quote:false,slot:0,day:0,week:0,fasce:[]};
 const dayNeed={};
 for(const d of DAYS){const op=M.open[d];if(!op)continue;dayNeed[d]={};const fxN=fixedNames(d),frN=forcedNames(d);
  for(let sl=op[0];sl<op[1];sl+=gran){const fx=fixedAt(M,payload,d,sl),need={},req={};let curveMin=0;
   for(const g of groups){const m=active.includes(g)?chiede(g,d,sl):0;req[g]=m;if(R[g]&&m){const v=M.groupReg(g,d,sl)||{},q=opt.vorrei?v.pd:v.pm;if(q)R[g].quote=true;R[g].regola+=gran*Math.min(m,Math.max(v.obl||0,q?m*q/100:0));}const have=fx.filter(x=>x.group===g).length;need[g]=Math.max(0,m-have);if(M.curve.has(g))curveMin+=need[g];if(R[g])R[g].need+=m*gran;}
   const an=actNeed(d,sl);for(const g of actG){need[g]=an[g]||0;if(curveX.has(g))curveMin+=need[g];}
   const sm=hardStore?M.storeMin(d,sl):0,extra=Math.max(0,sm-fx.filter(x=>x.general).length-curveMin);
   for(const g of allG)dayNeed[d][g]=(dayNeed[d][g]||0)+need[g]*gran;dayNeed[d].NEGOZIO=(dayNeed[d].NEGOZIO||0)+extra*gran;
   if(!active.some(g=>need[g]>0))continue;
   const avail=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&!frN.has(e.nome)&&!M.absence(e,d,sl));
   const res=allocate(avail.map(e=>({id:e.nome,cap:1,groups:grpsOf(e)})),allG,curveX,need,extra,new Set(avail.filter(general).map(e=>e.nome)),new Set(actG));
   for(const g of active){const miss=res.mancanti[g]||0;if(!miss)continue;R[g].slot+=miss*gran;const f=R[g].fasce,last=f[f.length-1],u=req[g]-miss;
    if(last&&last.giorno===d&&last._end===sl&&last.minimo===req[g]&&last.utilizzabili===u){last._end=sl+gran;}else f.push({giorno:d,_a:sl,_end:sl+gran,minimo:req[g],utilizzabili:u});}}}
 for(const d of Object.keys(dayNeed)){const op=M.open[d],fxN=new Set([...fixedNames(d),...forcedNames(d)]);
  const avail=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&!M.absence(e,d,null));
  const people=avail.map(e=>{let m=0;for(let sl=op[0];sl<op[1];sl+=gran)if(!M.absence(e,d,sl))m+=gran;return{id:e.nome,cap:Math.min(M.maxDay,m),groups:grpsOf(e)};});
  const res=allocate(people,allG,curveX,dayNeed[d],dayNeed[d].NEGOZIO,new Set(avail.filter(general).map(e=>e.nome)),new Set(actG));
  for(const g of active)R[g].day+=res.mancanti[g]||0;}
 const wNeed={};for(const d in dayNeed)for(const [g,m] of Object.entries(dayNeed[d]))wNeed[g]=(wNeed[g]||0)+m;
 for(const a of ACT)for(const t of a.totali||[])wNeed[up(a.gruppo)]=(wNeed[up(a.gruppo)]||0)+Math.max(0,int(t.need,0))*gran;
 const avail=M.emps.filter(e=>!M.excluded(e)),cap={};
 for(const e of avail)cap[e.nome]=Math.min(Math.round(M.netHours(e)*60),M.reach(e,d=>!!M.fixed[e.nome]?.[d],d=>forcedNames(d).has(e.nome)).minuti);
 const wres=allocate(avail.map(e=>({id:e.nome,cap:cap[e.nome],cash:M.cashCap(e),groups:grpsOf(e)})),allG,curveX,wNeed,wNeed.NEGOZIO,new Set(avail.filter(general).map(e=>e.nome)),new Set(actG));
 for(const g of active)R[g].week=wres.mancanti[g]||0;
 const H=m=>Math.round(m/0.6)/100;
 const reparti=active.map(g=>{const r=R[g],miss=Math.min(r.need,Math.max(r.slot,r.day,r.week)),elig=avail.filter(e=>M.canCover(e,g));
  return{reparto:g,modalita:modeG(g),v2:!!P95()?.isV2?.(M.gdefs[g]),accettata_pct:pctG(g),ore_richieste:H(r.need),ore_regola:H(r.regola),con_quote:r.quote,ore_coperte_max:H(r.need-miss),ore_mancanti:H(miss),
   perc_max:r.need?Math.floor((r.need-miss)*100/r.need):100,limite:miss===0?'':(miss===r.week?'settimana':miss===r.day?'giorno':'fascia'),
   persone:elig.length,ore_persone:H(elig.reduce((t,e)=>t+cap[e.nome]+Object.values(M.fixed[e.nome]||{}).reduce((u,row)=>u+rowMinutes(row),0),0)),
   fasce:r.fasce.map(f=>({giorno:f.giorno,dal:hm(f._a),al:hm(f._end),minimo:f.minimo,utilizzabili:f.utilizzabili}))};}).filter(r=>r.ore_richieste>0);
 return{reparti,gran};
}

/** D-449: ore che servono per tenere insieme i minimi FISSI dei reparti e le persone della curva, contro le ore che le
 *  persone possono fare. In ogni fascia serve il più grande dei due. Se supera le ore, la differenza mancherà di sicuro. */
function minimiECurva(payload){
 const M=model(payload),gran=M.gran,dept=M.mode('presidio_min_rep','presidio_min_reparto'),off=g=>(P95()?P95().modeOf(M.gdefs[g],dept):dept)==='off';
 const gr=[...M.curve].filter(g=>!off(g));let curva=0,minimi=0,insieme=0;
 for(const d of DAYS){const op=M.open[d];if(!op)continue;const t=(payload.presidio||{})[d]||{};
  for(let sl=op[0];sl<op[1];sl+=gran){const c=Math.max(0,num(t[hm(Math.floor(sl/60)*60)],0)),m=gr.reduce((n,g)=>n+M.groupObl(g,d,sl),0);curva+=c*gran;minimi+=m*gran;insieme+=Math.max(c,m)*gran;}}
 const forz=d=>new Set((payload.coperture_forzate_v92||[]).filter(f=>up(f.giorno)===d).map(f=>f.nome));
 const vende=e=>!M.gdefs[up(e.gruppo_presidio)]||[...M.curve].some(g=>M.canCover(e,g));// chi sta solo fuori dalla vendita non conta nella curva
 let ore=0;for(const e of M.emps.filter(e=>!M.excluded(e)&&vende(e)))ore+=Math.min(Math.round(M.netHours(e)*60),M.reach(e,d=>!!M.fixed[e.nome]?.[d],d=>forz(d).has(e.nome)).minuti)+Object.values(M.fixed[e.nome]||{}).reduce((u,r)=>u+rowMinutes(r),0);
 const H=m=>Math.round(m/0.6)/100;return{curva:H(curva),minimi:H(minimi),insieme:H(insieme),ore:H(ore),mancano:H(Math.max(0,insieme-ore))};
}

/** Payload «generale»: stessa settimana senza ferie, malattie, permessi, formazione e indisponibilità (giornaliere e
 * orarie). Restano contratti, abilitazioni, giorni liberi fissi, disponibilità nel weekend, chiusure, turni con lucchetto
 * e coperture decise dal direttore: è il confronto tra regole e organico, valido per tutte le settimane. */
function generalPayload(payload){
 const p=JSON.parse(JSON.stringify(payload||{}));
 for(const e of p.dipendenti||[]){e.in_ferie_settimana=false;e.indisponibile_settimana=[];e.dettaglio_indisponibilita=[];e.fasce_orarie_indisp={};
  e.ore_lavorate_fuori_pv={};
  // D-438: dove il turno è già scritto (bloccato o fisso) resta com'è, e con lui le ore a ferie o permesso di quel giorno
  const part=e.ore_assenza_parziale||{},scritto=d=>[['turni_manual_locked',true],['turni_esistenti',!!e.fisso]].some(([k,ok])=>ok&&((p[k]||{})[d]||[]).some(r=>r?.nome===e.nome&&!String(r.causale||'').trim()&&rowMinutes(r)>0));
  delete e.ore_assenza_parziale;delete e.ore_assenza_per_giorno;const keep=Object.fromEntries(Object.entries(part).filter(([d])=>scritto(d)));if(Object.keys(keep).length)e.ore_assenza_parziale=keep;}
 const noAbs=rows=>(rows||[]).filter(r=>!r||!String(r.causale||'').trim());
 for(const k of ['turni_esistenti','turni_manual_locked'])if(p[k])for(const d of Object.keys(p[k]))p[k][d]=noAbs(p[k][d]);
 p.indisponibilita_settimana={};p.fasce_orarie_indisp={};p.ore_lavorate_fuori_pv={};
 return p;
}
/** Due livelli: «generale» (regole contro organico, tutti presenti) e «settimana» (con le assenze); nella settimana
 * restano solo i problemi in più rispetto al generale. */
/** CR-03 (audit 14/12): parti di attività obbligatorie che il motore NON pianifica (negozio chiuso al pubblico, o fuori orario
 *  per un'attività che non lo ammette): elencate prima del calcolo con le persone abilitate disponibili, fascia per fascia.
 *  Prima nessun controllo le mostrava: si scoprivano solo nel controllo finale. Nessun blocco del file per Colab. */
function unmodelledActivities(payload){const M=model(payload),out=[];
 for(const a of payload.attivita_v100||[]){if(!a||!a.obbligatoria||!(a.non_modellati||[]).length)continue;const by={};
  for(const [d,sl,mn] of a.non_modellati){const ok=M.emps.filter(e=>(a.abilitati||[]).includes(e.nome)&&!M.absence(e,d,+sl)).length;(by[d]=by[d]||[]).push({sl:+sl,mn:+mn,ok});}
  for(const [d,L] of Object.entries(by)){L.sort((x,y)=>x.sl-y.sl);const worst=L.reduce((z,x)=>x.ok-x.mn<z.ok-z.mn?x:z,L[0]);
   out.push({attivita:a.nome,giorno:d,dal:hm(L[0].sl),al:hm(L[L.length-1].sl+M.gran),chiuso:!M.open[d],richieste:Math.max(...L.map(x=>x.mn)),
    disponibili_min:Math.min(...L.map(x=>x.ok)),scoperta_alle:worst.ok<worst.mn?hm(worst.sl):null});}}
 return out;}
function analyzeLevels(payload){
 const gen=analyze(generalPayload(payload),{manuali:false,strutturali:false}),wk=analyze(payload);
 const key=p=>p.tipo+'|'+p.dove;const seen=new Set(gen.problemi.map(key));
 gen.problemi.forEach(p=>{p.livello='generale';p.perche='anche con tutte le persone presenti: '+p.perche;});
 const extra=wk.problemi.filter(p=>!seen.has(key(p)));extra.forEach(p=>{p.livello='settimana';});
 // Obiettivi: minimi «preferibili» (soft) non raggiungibili questa settimana. Non bloccano: Colab li tratta come obiettivi
 // e l'orario uscirà con quelle mancanze dichiarate. Mai mescolati con i minimi obbligatori.
 const allHard=new Set(wk.problemi.map(key));
 const obiettivi=analyze(payload,{manuali:false,obiettivi:true}).problemi.filter(p=>!allHard.has(key(p))).map(p=>({...p,livello:'obiettivo',gravita:'obiettivo',
  tipo:p.tipo.replace(/^Minimo /,'Obiettivo ').replace(/ impossibile$/,' non raggiungibile').replace(/ impossibili$/,' non raggiungibili').replace(/insufficienti/,'insufficienti per gli obiettivi'),
  perche:p.perche+' (regola impostata come preferibile: non blocca il calcolo)'}));
 const manuali=wk.problemi.filter(p=>p.manuale);
 const avvisi_manuali=manualConflicts(payload).filter(c=>c.avviso);
 let non_modellate=[];try{non_modellate=unmodelledActivities(payload);}catch(_){}
 let turni_fuori=[];try{turni_fuori=outsideShifts(payload);}catch(_){}
 return{avvisi_manuali,non_modellate,turni_fuori,ok:gen.ok&&wk.ok,generale:gen.problemi,settimana:extra,problemi:[...gen.problemi,...extra],obiettivi,manuali,sintesi:wk.sintesi};
}
function isCashGroup(payload,group){const g=up(group);return g==='CASSA'||!!(payload.gruppi_presidio||[]).find(x=>up(x.nome)===g)?.solo_cassa;}
const api={outsideShifts,detachedActivities,unmodelledActivities,forcedAssignments,slotAvailability,actModel,isCashGroup,groupCoverage,minimiECurva,analyze,analyzeLevels,generalPayload,allocate,model,fixedAt,manualConflicts,netHours:(payload,e)=>model(payload).netHours(e)};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV92Feasibility=api;
})(typeof window!=='undefined'?window:globalThis);
