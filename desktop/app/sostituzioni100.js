/* EV-23 — Sostituzione di un'assenza (malattia, permesso, ferie inserite all'ultimo momento).
 * Dal turno perso calcola cosa resta scoperto (presidio di negozio, reparti, attività operative) e propone le sostituzioni
 * possibili, ordinate: A/B/C = estendere il turno di chi lavora già quel giorno oppure chiamare chi è libero (cella vuota).
 * Mai chi ha «R» (riposo deciso, vincolante) o un'assenza. Ogni proposta è SIMULATA su una copia della settimana con le
 * stesse regole del controllo finale (GOPVWeekAudit: ore massime, riposo tra giorni, contratto, presidio): una proposta che
 * aggiunge un errore bloccante alla persona non viene proposta. Nessuna scrittura senza conferma del direttore: applica()
 * scrive solo la riga scelta, dentro GOPVUI.commit (Annulla/Ripeti). Nessun algoritmo nuovo di copertura: si riusano
 * coverage() e auditSchedule() del controllo finale.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const H=()=>root.GOPVHours||(typeof require==='function'?require('./hours.js'):null);
const A=()=>root.GOPVWeekAudit||(typeof require==='function'?require('./week-audit83.js'):null);
const RS=()=>root.GOPVRisorse||(typeof require==='function'?(()=>{try{return require('./risorse100.js');}catch(_){return null;}})():null);
const pad=n=>String(n).padStart(2,'0');
const hh=m=>pad(Math.floor(m/60))+':'+pad(m%60);
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i;
const rowFor=(D,g,n)=>(D.entries?.[g]||[]).find(r=>r?.dipendente===n)||null;
const segsOf=row=>row?H().segments(row).map(s=>({a:s.from,b:s.to})):[];
const isAbs=row=>!!row&&(ABS.test(String(row.causale||''))||ABS.test(String(row.turno||'')));

/** Turno perso: le fasce e le attività della riga PRIMA dell'assenza. */
function lostShift(row){if(!row)return null;const segs=segsOf(row);if(!segs.length)return null;
 return {segs,attivita:(row.attivita||[]).map(x=>({...x})),reparto:row.dept||row._grp||''};}

/** Copia della settimana su cui simulare: solo le righe sono copiate in profondità (il resto è in sola lettura). */
function clone(D){return {...D,entries:JSON.parse(JSON.stringify(D.entries||{}))};}

/** Minuti-persona sotto il minimo (negozio + reparti) in una giornata, dal controllo finale. */
function shortage(D,g){const c=A().forState(D).coverage(g);if(!c)return {tot:0,store:0,dept:0,slots:[]};let store=0,dept=0;const slots=[];
 for(const s of c.slots){const st=Math.max(0,s.required-s.have);let dp=0;for(const v of Object.values(s.groups||{}))dp+=Math.max(0,v.required-v.have);
  store+=st*c.gran;dept+=dp*c.gran;if(st||dp)slots.push({t:s.t,store:st,dept:dp});}
 return {tot:store+dept,store,dept,slots,gran:c.gran};}

function personIssues(D,n,r){r=r||A().forState(D).auditSchedule();const mine=x=>x.employee===n||String(x.key||'').split('|').includes(n);
 return {errors:r.errors.filter(mine),warnings:r.warnings.filter(mine)};}

/** Attività del turno perso che la persona può fare (abilitata) e che stanno dentro le sue nuove fasce. */
function actsFor(D,n,lost,segs){const R=RS();if(!R||!lost?.attivita?.length)return [];
 return lost.attivita.filter(x=>{const d=R.byId(D,x.id);if(!d)return false;const a=R.pt?R.pt(x.da):null,b=R.pt?R.pt(x.a):null;
  const ok=a==null||b==null||segs.some(s=>s.a<=a&&b<=s.b);return ok&&R.enabledFor(d,n,{people:Object.keys(D.turni_db||{})});});}

/** Fasce nuove per chi lavora già: unisce il turno attuale con la parte del turno perso che lo tocca o gli è vicina
 * (al massimo `gap` minuti). Ritorna null se non c'è nulla da aggiungere. */
function extendSegs(cur,lost,gap=0){const out=cur.map(s=>({...s}));let added=0;
 for(const l of lost){let best=null;
  for(const s of out){const d=l.b<s.a?s.a-l.b:l.a>s.b?l.a-s.b:0;if(d<=gap&&(!best||d<best.d))best={s,d};}
  if(!best)continue;const s=best.s,na=Math.min(s.a,l.a),nb=Math.max(s.b,l.b);added+=(nb-na)-(s.b-s.a);s.a=na;s.b=nb;}
 if(!added)return null;
 out.sort((x,y)=>x.a-y.a);const m=[];for(const s of out){const p=m[m.length-1];if(p&&s.a<=p.b)p.b=Math.max(p.b,s.b);else m.push({...s});}
 return {segs:m,added};}

/** Varianti di estensione per chi lavora già: copre tutto il turno perso vicino, poi parti più corte (passi di 60'). */
function variants(cur,lost,gap){const full=extendSegs(cur,lost,gap);if(!full)return [];const out=[{segs:full.segs,aggiunti:full.added}];
 for(const l of lost)for(const s of cur){const after=l.a>=s.b-0&&l.a-s.b<=gap,before=l.b<=s.a&&s.a-l.b<=gap;if(!after&&!before)continue;
  const len=l.b-l.a;for(let L=Math.floor((len-1)/60)*60;L>=60;L-=60){const part=after?{a:l.a,b:l.a+L}:{a:l.b-L,b:l.b};const e=extendSegs(cur,[part],gap);if(e)out.push({segs:e.segs,aggiunti:e.added,parziale:true});}
  return out;}
 return out;}
function writeSegs(row,segs){for(const i of [1,2,3,4]){row['e'+i]='';row['u'+i]='';}
 segs.slice(0,4).forEach((s,i)=>{row['e'+(i+1)]=hh(s.a);row['u'+(i+1)]=hh(s.b);});row.generated_by_solver=false;row.manuale_v97=true;row.turno='';row.causale='';delete row.riposo_esplicito;row.solver_mode='auto';}
function ensureRow(D,g,n){D.entries[g]=D.entries[g]||[];let row=rowFor(D,g,n);
 if(!row){const grp=String(D.turni_db?.[n]?.gruppo_presidio||'').trim();row={_grp:grp,_slot:D.entries[g].filter(r=>r._grp===grp).length,dipendente:n,turno:'',dept:grp,note:'',pda:'',causale:'',solver_mode:'auto',e1:'',u1:'',e2:'',u2:'',e3:'',u3:'',e4:'',u4:''};D.entries[g].push(row);}
 return row;}

/** Applica una proposta a uno stato (copia o stato vero). */
function applyTo(D,p){const row=ensureRow(D,p.giorno,p.nome);writeSegs(row,p.segs);
 if(p.riposo?.giorno){const r2=rowFor(D,p.riposo.giorno,p.nome);if(r2){writeSegs(r2,[]);delete r2.attivita;r2.note=String(r2.note?r2.note+' · ':'')+`riposo spostato da ${p.giorno}`;}}// MO-2: scambio del riposo
 if(p.attivita?.length){row.attivita=[...(row.attivita||[]).filter(x=>!p.attivita.some(y=>y.id===x.id&&y.da===x.da)),...p.attivita.map(x=>({...x}))];}
 if(p.nota)row.note=String(row.note?row.note+' · ':'')+p.nota;return row;}

/** Proposte di sostituzione per l'assenza di `assente` il giorno g. lost = turno perso (lostShift della riga prima
 * dell'assenza); se manca, si usano le fasce scoperte del giorno. D = stato DOPO l'inserimento dell'assenza. */
function propose(D,assente,g,lost,opt={}){
 const before=shortage(D,g);
 const window=lost?.segs?.length?lost.segs:mergeSlots(before.slots,before.gran||15);
 const out={assente,giorno:g,turno_perso:lost||null,finestra:window,scoperto:before,proposte:[],scartate:[]};
 if(!window.length)return out;
 const names=Object.keys(D.turni_db||{}).filter(n=>n!==assente&&(!opt.names||opt.names.includes(n)));
 const cands=[],baseAudit=A().forState(D).auditSchedule();
 const iso=D.week_start?new Date(Date.parse(D.week_start+'T00:00:00Z')+['LUN','MAR','MER','GIO','VEN','SAB','DOM'].indexOf(g)*864e5).toISOString().slice(0,10):'';
 for(const n of names){const db=D.turni_db[n]||{};if(db.escluso_pianificazione||db.attivo===false)continue;
  // AU-06: regola condivisa del contratto valido nel giorno (assunzione, fine contratto, cessazione)
  if(RS()?.contractActive?!RS().contractActive(db,iso):db.cessato){out.scartate.push({nome:n,motivo:'fuori dal periodo di contratto'});continue;}
  const row=rowFor(D,g,n);
  if(row&&row.riposo_esplicito&&!H().rowMinutes(row)){out.scartate.push({nome:n,motivo:'riposo deciso («R»)'});continue;}
  if(isAbs(row)){out.scartate.push({nome:n,motivo:'assente'});continue;}
  const cur=segsOf(row);
  if(cur.length){const vs=variants(cur,window,opt.gap??60);if(vs.length)cands.push({nome:n,tipo:'estendi',varianti:vs});}
  else{const all={segs:window.map(s=>({...s})),aggiunti:window.reduce((a,s)=>a+s.b-s.a,0)};
   const one=window.length>1?[...window].sort((x,y)=>(y.b-y.a)-(x.b-x.a)).map(s=>({segs:[{...s}],aggiunti:s.b-s.a,parziale:true})):[];
   cands.push({nome:n,tipo:'chiama',varianti:[all,...one]});}}
 for(const c0 of cands){
  const base=personIssues(D,c0.nome,baseAudit);let c=c0,sim,p,after,iss,auSim,why='';
  // estensione: dalla più lunga alla più corta, la prima che non aggiunge errori bloccanti alla persona
  for(const v of (c0.varianti||[c0])){c={...c0,...v};delete c.varianti;sim=clone(D);p={...c,giorno:g,attivita:actsFor(D,c.nome,lost,c.segs)};applyTo(sim,p);
   after=shortage(sim,g);auSim=A().forState(sim).auditSchedule();iss=personIssues(sim,c.nome,auSim);
   const bad=iss.errors.filter(x=>!(x.code==='ORE_CONTRATTUALI'||x.code==='ORE_CONTRATTUALI_GRANULARITA')&&!base.errors.some(y=>y.code===x.code&&y.key===x.key));
   if(!bad.length)break;why=why||bad.map(x=>x.message||x.code).join('; ');}
  // MO-2 (17/12): chi è libero quel giorno ma non può aggiungere un giorno di lavoro (riposi, giorni di fila, ore): si prova
  // a SPOSTARE il suo riposo, cioè lavora il giorno scoperto e riposa in uno dei suoi giorni di lavoro successivi, solo se
  // togliere quel turno non apre nessuna scopertura (controllo finale). Cambiano 2 celle, il resto della settimana no.
  if(c0.tipo==='chiama'&&opt.scambi!==false){const sw0=iss.errors.filter(x=>!(x.code==='ORE_CONTRATTUALI'||x.code==='ORE_CONTRATTUALI_GRANULARITA')&&!base.errors.some(y=>y.code===x.code&&y.key===x.key));
   if(sw0.length){const sw=swapFor(D,c0,g,lost,base,baseAudit,opt);if(sw){({c,p,sim,after,auSim,iss}=sw);}}}
  // Ore oltre il contratto: conseguenza attesa di una sostituzione (ore aggiuntive), non un motivo per scartarla.
  // La regola non cambia: finché restano, il controllo finale le segnala e il direttore le compensa in un altro giorno.
  const isHours=x=>x.code==='ORE_CONTRATTUALI'&&x.direction==='eccedenti',isOC=x=>x.code==='ORE_CONTRATTUALI'||x.code==='ORE_CONTRATTUALI_GRANULARITA';
  const newErr=iss.errors.filter(x=>!isOC(x)&&!base.errors.some(y=>y.code===x.code&&y.key===x.key));
  const hoursErr=iss.errors.some(isHours)||iss.warnings.some(isHours);
  const newWarn=iss.warnings.filter(x=>!isOC(x)&&!base.warnings.some(y=>y.code===x.code&&y.key===x.key));
  const recovered=before.tot-after.tot;
  if(newErr.length){out.scartate.push({nome:c.nome,motivo:why||newErr.map(x=>x.message||x.code).join('; ')});continue;}
  if(recovered<=0&&!p.attivita.length){out.scartate.push({nome:c.nome,motivo:'non migliora la copertura'});continue;}
  // CS (audit coerenza simultanea 14/12): conseguenze ALTROVE. Chi copre un buco può lasciarne un altro (Luca va in cassa ma
  // è l'unico in Calzature; un'attività resta senza persona; le chiavi). Le scoperture nuove del controllo finale si mostrano.
  const nuove=newGaps(baseAudit,auSim,D);
  const due=dueOf(D,c.nome,baseAudit),planned=plannedOf(sim,c.nome);
  out.proposte.push({...p,recuperati:recovered,scoperto_dopo:after.tot,ore_aggiuntive:Math.round((c.aggiunti-(p.riposo?p.riposo.segs.reduce((z,x)=>z+x.b-x.a,0):0))/0.6)/100,
   oltre_contratto:Math.max(0,Math.round((planned-due)*100)/100),avvisi:newWarn.map(x=>x.message||x.code),
   attivita_coperte:p.attivita.length,blocca_ore:hoursErr&&iss.errors.some(isHours),attivita_perse:(lost?.attivita?.length||0)-p.attivita.length,nuove_scoperture:nuove});}
 out.proposte.sort((x,y)=>(x.nuove_scoperture.length-y.nuove_scoperture.length)||(y.recuperati-x.recuperati)||(y.attivita_coperte-x.attivita_coperte)||(x.avvisi.length-y.avvisi.length)||(x.oltre_contratto-y.oltre_contratto)||(x.ore_aggiuntive-y.ore_aggiuntive)||x.nome.localeCompare(y.nome));
 out.proposte.forEach((p,i)=>{p.lettera=i<26?String.fromCharCode(65+i):String(i+1);p.conseguenze=consequences(p,before);});
 return out;}

const GAP=new Set(['PRESIDIO_MINIMO','REPARTO_MINIMO','CASSA_MINIMA','ATTIVITA_PERSONE_MANCANTI','CHIAVI_APERTURA','CHIAVI_CHIUSURA','TARGET_REPARTO_HARD']);
/** Scoperture del controllo finale presenti dopo la proposta e non prima (stessa chiave), raggruppate per tipo, giorno e
 *  reparto/attività con le fasce consecutive unite: [{codice, giorno, dove, dal, al, testo}]. */
function newGaps(b,a,D){const had=new Set([...(b.errors||[]),...(b.warnings||[])].map(x=>x.key));
 const L=[...(a.errors||[]),...(a.warnings||[])].filter(x=>GAP.has(x.code)&&!had.has(x.key));const G=new Map();
 for(const x of L){const dove=x.group||(x.attivita?'attività «'+((D&&RS()?.byId?.(D,x.attivita)?.nome)||x.attivita)+'»':'')||(x.code.startsWith('CHIAVI')?'chiavi':x.code==='PRESIDIO_MINIMO'?'presidio vendita':'');
  const day=x.day||x.giorno||'',tm=x.time||x.ora;const k=[x.code,day,dove].join('|');const t=tm?(()=>{const m=String(tm).match(/(\d\d):(\d\d)/);return m?+m[1]*60+ +m[2]:null;})():null;
  const e=G.get(k)||{codice:x.code,giorno:day,dove,fasce:[],testi:[]};if(t!=null)e.fasce.push(t);e.testi.push(x.message||x.code);G.set(k,e);}
 return [...G.values()].map(e=>{const f=[...new Set(e.fasce)].sort((p,q)=>p-q),r=[];for(const t of f){const l=r[r.length-1];if(l&&l.b===t)l.b=t+15;else r.push({a:t,b:t+15});}
  const band=r.map(x=>hh(x.a)+'–'+hh(x.b)).join(', ');
  return {codice:e.codice,giorno:e.giorno,dove:e.dove,fasce:band,testo:`nuova scopertura ${e.dove?e.dove+' ':''}${e.giorno}${band?' '+band:''}`+(r.length?'':`: ${e.testi[0]}`)};});}
function mergeSlots(slots,gran){const r=[];for(const s of slots){const p=r[r.length-1];if(p&&p.b===s.t)p.b=s.t+gran;else r.push({a:s.t,b:s.t+gran});}return r;}
function dueOf(D,n,r){try{const d=(r||A().forState(D).auditSchedule()).due?.[n];if(d&&Number.isFinite(+d.target))return +d.target;}catch(_){}const db=D.turni_db?.[n]||{};return Number(root.GOPV86?.contractHours?root.GOPV86.contractHours(db):db.fte)||0;}
function plannedOf(D,n){let h=0;for(const g of DAYS){const r=rowFor(D,g,n);if(r&&!isAbs(r))h+=H().rowHours(r);}return h;}
const fmtMin=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return !h?`${r} min`:r?`${h} h ${pad(r)}`:`${h} h`;};
function consequences(p,before){const c=[];
 c.push(p.tipo==='scambia'?`${p.nome} lavora ${p.giorno} (${fmtMin(p.aggiunti)}) e riposa ${p.riposo.giorno} al posto del turno ${p.riposo.segs.map(x=>hh(x.a)+'–'+hh(x.b)).join(' ')}: cambiano solo queste 2 giornate`:p.tipo==='estendi'?`${p.nome} allunga il turno di ${fmtMin(p.aggiunti)}${p.parziale?' (copertura parziale: oltre non lo permettono le regole)':''}`:`${p.nome} viene chiamata/o nel giorno libero (${fmtMin(p.aggiunti)}${p.parziale?', solo una parte':''})`);
 c.push(p.scoperto_dopo?`presidio mancante: da ${fmtMin(before.tot)} a ${fmtMin(p.scoperto_dopo)}`:'presidio minimo coperto');
 if(p.oltre_contratto>0)c.push(`settimana ${String(p.oltre_contratto).replace('.',',')} h oltre il contratto`+(p.blocca_ore?': per validare togli le stesse ore in un altro giorno della persona':''));
 if(p.attivita_perse>0)c.push(`${p.attivita_perse} attività del turno perso restano da riassegnare`);
 for(const x of p.nuove_scoperture||[])c.push(x.testo);
 return c.concat(p.avvisi);}

/** Applica la proposta scelta allo stato vero (da chiamare dentro GOPVUI.commit). */
function apply(D,p){if(!p||!p.nome||!p.giorno||!p.segs?.length)throw Error('Proposta non valida');return applyTo(D,{...p,nota:p.nota??'sostituzione'});}

/** EV-24 — Ottimizza una selezione (giorno, fascia dalle/alle, persone): pochi cambiamenti, solo dentro la selezione.
 * Passi successivi sulla copia: a ogni passo la proposta migliore per le fasce ancora scoperte DENTRO la selezione
 * (estensioni senza tolleranza: nessun minuto aggiunto fuori dalla fascia scelta). Si ferma quando non migliora.
 * Per default solo cambiamenti che non aggiungono avvisi (turni regolari); il resto si segnala (resto_con_avvisi).
 * Il risultato è accettato solo se riduce la mancanza; altrimenti lo stato attuale resta il migliore (nessuna modifica).
 * Se non c'è soluzione: motivi (persone scartate) e ampliamento minimo suggerito (tutta la giornata, poi tutti). */
function optimize(D,g,sel={},opt={}){
 const a0=sel.a??0,b0=sel.b??1440,sim=clone(D),steps=[],max=opt.maxSteps??6;
 const inSel=s=>({a:Math.max(a0,s.a),b:Math.min(b0,s.b)});
 const start=shortage(D,g),startIn=inside(start,a0,b0);let last=null,conAvvisi=false;
 for(let k=0;k<max;k++){const cur=shortage(sim,g);const win=mergeSlots(cur.slots.filter(x=>x.t>=a0&&x.t<b0),cur.gran||15).map(inSel).filter(s=>s.b>s.a);
  if(!win.length)break;
  const r=propose(sim,null,g,{segs:win,attivita:[]},{gap:0,names:sel.names,scambi:false});last=r;
  // prima i cambiamenti senza avvisi (turni regolari), poi gli altri: meno copertura per passo ma orari puliti
  const best=r.proposte.find(p=>p.recuperati>0&&!p.avvisi.length)||(opt.soloPuliti===false?r.proposte.find(p=>p.recuperati>0):null);
  if(!best&&r.proposte.some(p=>p.recuperati>0))conAvvisi=true;
  if(!best)break;applyTo(sim,{...best,nota:'ottimizzazione'});steps.push({nome:best.nome,tipo:best.tipo,segs:best.segs,ore_aggiuntive:best.ore_aggiuntive,avvisi:best.avvisi,conseguenze:best.conseguenze});}
 const end=shortage(sim,g),endIn=inside(end,a0,b0);
 const better=steps.length>0&&endIn<startIn;
 const out={giorno:g,selezione:{a:a0,b:b0,names:sel.names||null},prima:startIn,dopo:better?endIn:startIn,passi:better?steps:[],migliorato:better,
  resto_con_avvisi:conAvvisi,fuori_prima:start.tot-startIn,fuori_dopo:better?end.tot-endIn:start.tot-startIn,scartate:last?.scartate||[]};
 if(!better)out.ampliamento=startIn===0?null:(a0>0||b0<1440)?'tutta la giornata':sel.names?'tutte le persone':null;
 if(better)out.stato=sim;
 return out;}
function inside(sh,a,b){return sh.slots.filter(x=>x.t>=a&&x.t<b).reduce((z,x)=>z+(x.store+x.dept)*(sh.gran||15),0);}
/** Applica gli stessi passi allo stato vero (dentro GOPVUI.commit): solo le righe cambiate. */
function applyOptimize(D,res){for(const p of res.passi||[])applyTo(D,{...p,giorno:res.giorno,attivita:[],nota:'ottimizzazione'});}

/** MO-2: variante «sposta il riposo» per chi viene chiamato nel giorno libero. Prova i suoi giorni di lavoro futuri (mai giorni
 *  passati, mai turni bloccati «🔒», mai il giorno dell'assenza): toglie quel turno e tiene la prima combinazione senza nuovi
 *  errori bloccanti per la persona e senza nuove scoperture altrove; a parità, la più vicina alle ore di contratto. */
function swapFor(D,c0,g,lost,base,baseAudit,opt){const n=c0.nome,today=opt.oggi||localToday(),best=[];
 for(const h of DAYS){if(h===g)continue;const r=rowFor(D,h,n);if(!r||isAbs(r)||!H().rowMinutes(r)||String(r.solver_mode||'')==='locked'||r.riposo_esplicito)continue;
  const iso=D.week_start?new Date(Date.parse(D.week_start+'T00:00:00Z')+DAYS.indexOf(h)*864e5).toISOString().slice(0,10):'';if(iso&&iso<=today)continue;
  const prima=segsOf(r),hBefore=shortage(D,h).tot;
  for(const v of (c0.varianti||[c0])){const c={...c0,...v};delete c.varianti;const sim=clone(D);
   const p={...c,giorno:g,tipo:'scambia',attivita:actsFor(D,n,lost,c.segs),riposo:{giorno:h,segs:prima}};applyTo(sim,p);
   const auSim=A().forState(sim).auditSchedule(),iss=personIssues(sim,n,auSim);
   const bad=iss.errors.filter(x=>!(x.code==='ORE_CONTRATTUALI'||x.code==='ORE_CONTRATTUALI_GRANULARITA')&&!base.errors.some(y=>y.code===x.code&&y.key===x.key));
   if(bad.length)continue;if(newGaps(baseAudit,auSim,D).length||shortage(sim,h).tot>hBefore)continue;
   const after=shortage(sim,g);const diff=Math.abs(plannedOf(sim,n)-dueOf(D,n,baseAudit));best.push({c,p,sim,after,auSim,iss,diff,k:DAYS.indexOf(h)});break;}}
 best.sort((x,y)=>x.after.tot-y.after.tot||x.diff-y.diff||x.k-y.k);return best[0]||null;}
function localToday(){const t=new Date();return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`;}
const api={swapFor,newGaps,lostShift,propose,apply,shortage,extendSegs,mergeSlots,optimize,applyOptimize};
root.GOPVSostituzioni=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
