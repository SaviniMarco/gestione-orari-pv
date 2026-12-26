/* Fase 9 — «Controllo fattibilità» e «Risolvi scopertura» (programma, prima di Colab).
 * 1) Controllo: crea in prova il file per Colab (senza salvarlo) e lo analizza con GOPV92Feasibility: solo
 *    impossibilità certe, con perché e dove correggere.
 * 2) Risolvi scopertura, tre azioni distinte:
 *    - Assegna copertura per questa fascia: una persona (anche direttore/vice fuori presidio) conta nel reparto solo in
 *      quel giorno e orario. Se è già in turno le ore non cambiano; se non lavora quel giorno si aggiungono le ore della
 *      fascia. Nel file per Colab diventa un turno bloccato con il reparto indicato (vincolante).
 *    - Modifica una richiesta o un turno: apre Ferie e assenze o il giorno in Pianificazione turni.
 *    - Modifica il minimo per questa fascia: vale solo per quella settimana, giorno, ora e reparto.
 * Dati: D.coperture_forzate_v92[settimana] e D.minimi_fascia_v92[settimana]. Niente viene cancellato.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const up=v=>String(v??'').trim().toUpperCase();
const tm=s=>{const m=String(s||'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const h1=v=>(root.GOPVHours||(typeof require==='function'?require('./hours.js'):null)).ore(v); // ore:minuti (99.2.0)
const S=()=>typeof D!=='undefined'?D:root.D;
const segs=r=>[['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']].map(([a,b])=>[tm(r?.[a]),tm(r?.[b])]).filter(([a,b])=>a!=null&&b!=null&&b>a);
const week=()=>S()?.week_start||'';
function store(key){const d=S();d[key]=d[key]||{};const w=week();d[key][w]=d[key][w]||[];return d[key][w];}
const forced=()=>store('coperture_forzate_v92'),minOverrides=()=>store('minimi_fascia_v92');
function saved(){try{if(typeof root.setMod==='function')root.setMod();}catch(_){}}

// ---------- file per Colab in prova (nessun salvataggio, nessuna finestra) ----------
let dry=null;
function dryRunPayload(){
 const msgs=[];let captured=null;const oldAlert=root.alert,oldSave=root.saveSolverInput81,oldConfirm=root.confirm;
 // Errore riquadri che si richiudono (20/12): la prova del file scriveva nei dati (orari di aggiornamento di rotazioni e
 // produttività). Chiamata ogni 1,5 s dalla Home, faceva «cambiare» i dati e ridisegnare le pagine. Ora la prova lascia i
 // dati come li ha trovati: si fotografano le voci di primo livello e si ripristinano quelle cambiate.
 const d0=S(),before=new Map();
 if(d0&&typeof d0==='object')for(const k of Object.keys(d0)){try{before.set(k,JSON.stringify(d0[k]));}catch(_){}}
 dry={};
 try{root.__gopv92Dry=true;root.alert=m=>msgs.push(String(m||''));root.confirm=()=>true;root.saveSolverInput81=p=>{captured=p;return p;};
  const r=root._schExportJSON?.();if(r&&typeof r.then==='function')r.catch(()=>{});}
 catch(e){msgs.push('Errore nella preparazione del file: '+e.message);}
 finally{root.__gopv92Dry=false;root.alert=oldAlert;root.saveSolverInput81=oldSave;root.confirm=oldConfirm;dry=null;
  if(d0&&typeof d0==='object'){for(const k of Object.keys(d0)){if(!before.has(k)){delete d0[k];continue;}let now;try{now=JSON.stringify(d0[k]);}catch(_){continue;}
    if(now!==before.get(k))d0[k]=before.get(k)===undefined?undefined:JSON.parse(before.get(k));}
   for(const [k,v] of before)if(!(k in d0))d0[k]=v===undefined?undefined:JSON.parse(v);}}
 return{payload:captured,blocchi:msgs.filter(m=>/⛔|bloccat|Correggi|errore/i.test(m)),avvisi:msgs.filter(m=>!/⛔|bloccat|Correggi|errore/i.test(m))};
}

// ---------- applicazione al file per Colab (chiamata dall'esportazione reale e dalla prova) ----------
function applyToPayload(payload){
 if(!payload||typeof payload!=='object')return payload;
 const w=payload.week_start||week(),d=S();
 const all=((d?.coperture_forzate_v92||{})[w]||[]).filter(f=>f&&f.nome&&DAYS.includes(f.giorno));
 // CS §6 (audit 14/12): copertura decisa dal direttore e assenza registrata DOPO (ferie, malattia, permesso nella fascia,
 // giorno libero): la persona non c'è, la copertura non può contare né diventare un turno bloccato per Colab. La decisione
 // NON si cancella (resta del direttore): si esclude dal file e si segnala come conflitto da risolvere.
 const invalid=[];let list=all;
 if(all.length&&root.GOPV92Feasibility){const M0=root.GOPV92Feasibility.model(payload);
  list=all.filter(f=>{const e=M0.emps.find(x=>x.nome===f.nome);if(!e)return true;const a=tm(f.dal),b=tm(f.al);let why=null;
   for(let sl=a;sl<b&&!why;sl+=M0.gran){const r=M0.absence(e,f.giorno,sl);if(r&&!/turno fisso/.test(r))why=r;}
   if(why){invalid.push({nome:f.nome,giorno:f.giorno,dal:f.dal,al:f.al,reparto:up(f.reparto),motivo:why});return false;}return true;});}
 payload.coperture_forzate_non_valide_v98=invalid;
 if(list.length){const F=root.GOPV92Feasibility,M=F.model(payload);
  for(const f of list){const g=up(f.reparto);if(!F.isCashGroup(payload,g))continue;
   const e=M.emps.find(x=>x.nome===f.nome);if(!e||!M.canCover(e,g))throw new Error(f.nome+' non abilitato a '+g+' ('+f.giorno+' '+f.dal+'–'+f.al+'). Annulla la copertura o correggi l’anagrafica.');}}
 const mins=((d?.minimi_fascia_v92||{})[w]||[]).filter(m=>m&&DAYS.includes(m.giorno));
 const cfg=payload.config=payload.config||{};
 for(const m of mins){
  if(!m.reparto){const all=cfg.presidio_min_fasce=cfg.presidio_min_fasce||payload.presidio_min||{};const day=all[m.giorno]=all[m.giorno]||{};day[m.ora]=m.minimo;continue;}
  const gd=(payload.gruppi_presidio||[]).find(g=>up(g.nome)===up(m.reparto));if(!gd)continue;
  if(gd.fasce_v95&&root.GOPV95Presidi){// v95: il minimo della fascia sostituisce quello del reparto solo in quell'ora
   const o=(cfg.apertura_min_gg||{})[m.giorno]??cfg.apertura_min,c=(cfg.chiusura_min_gg||{})[m.giorno]??cfg.chiusura_min;
   if(o!=null&&c!=null)root.GOPV95Presidi.overrideHour(gd,m.giorno,m.ora,m.minimo,[o,c]);continue;}
  if(!gd.presidio_ore_attivo){const base=Math.max(0,parseInt(gd.min??gd.target??0,10)||0),grid={};
   for(const g of DAYS){grid[g]={};const o=(cfg.apertura_min_gg||{})[g]??cfg.apertura_min,c=(cfg.chiusura_min_gg||{})[g]??cfg.chiusura_min;
    if(o==null||c==null||(cfg.chiuso_gg||{})[g])continue;const a=tm(gd.ore_dal)??o,b=tm(gd.ore_al)??c;for(let h=Math.floor(a/60)*60;h<b;h+=60)grid[g][hm(h)]=base;}
   gd.presidio_ore=grid;gd.presidio_ore_attivo=true;}
  gd.presidio_ore=gd.presidio_ore||{};gd.presidio_ore[m.giorno]=gd.presidio_ore[m.giorno]||{};gd.presidio_ore[m.giorno][m.ora]=m.minimo;}
 payload.minimi_fascia_v92=mins.map(m=>({...m}));
 if(!list.length){payload.coperture_forzate_v92=[];return payload;}
 const L=payload.turni_manual_locked=payload.turni_manual_locked||{},E=payload.turni_esistenti=payload.turni_esistenti||{},P=payload.turni_manual_preferred=payload.turni_manual_preferred||{};
 for(const f of list){const g=f.giorno;
  const find=arr=>(arr[g]||[]).find(r=>r.nome===f.nome&&!r.causale&&segs(r).length);
  let row=find(L)||find(E);
  const seg={da:f.dal,a:f.al,gruppo:up(f.reparto),forzata:true};
  // Fase 11: turno_nuovo = turno esteso, spostato o creato (almeno la durata minima) deciso nella preparazione.
  const nt=f.turno_nuovo&&tm(f.turno_nuovo.e1)!=null&&tm(f.turno_nuovo.u1)!=null?{e1:f.turno_nuovo.e1,u1:f.turno_nuovo.u1,e2:'',u2:'',e3:'',u3:'',e4:'',u4:''}:null;
  if(row){row={...row,...(nt||{}),solver_mode:'locked',reparti_assegnati:[...(nt?[]:(row.reparti_assegnati||[]).filter(x=>!(tm(x.da)<tm(f.al)&&tm(f.dal)<tm(x.a)))),seg]};}
  else row={nome:f.nome,e1:f.dal,u1:f.al,e2:'',u2:'',...(nt||{}),causale:'',solver_mode:'locked',reparti_assegnati:[seg],tipo:'turno'};
  row.copertura_forzata_v92=true;
  for(const arr of [L,E]){arr[g]=(arr[g]||[]).filter(r=>r.nome!==f.nome||r.causale);arr[g].push({...row});}
  if(P[g])P[g]=P[g].filter(r=>r.nome!==f.nome);}
 payload.coperture_forzate_v92=list.map(f=>({nome:f.nome,giorno:f.giorno,dal:f.dal,al:f.al,reparto:up(f.reparto),ore_aggiunte:!!f.ore_aggiunte,...(f.turno_nuovo?{turno_nuovo:{...f.turno_nuovo}}:{})}));
 return payload;
}

// ---------- persone candidate per una fascia ----------
function candidates(payload,p){
 const F=root.GOPV92Feasibility,M=F.model(payload),a=tm(p.dal),b=tm(p.al),g=p.giorno,rep=up(p.reparto);
 const rowOf=n=>((payload.turni_manual_locked||{})[g]||[]).find(r=>r.nome===n&&segs(r).length)||((payload.turni_esistenti||{})[g]||[]).find(r=>r.nome===n&&!r.causale&&segs(r).length);
 const weekH=n=>DAYS.reduce((t,d)=>t+((payload.turni_esistenti||{})[d]||[]).filter(r=>r.nome===n&&!r.causale).reduce((s,r)=>s+segs(r).reduce((x,[i,j])=>x+j-i,0),0),0)/60;
 return M.emps.map(e=>{const row=rowOf(e.nome),sg=row?segs(row):[];const inShift=sg.some(([i,j])=>i<=a&&b<=j);
  let absent=null;for(let sl=a;sl<b;sl+=M.gran){absent=M.absence(e,g,sl);if(absent)break;}
  const fuori=M.excluded(e),abil=rep?M.canCover(e,rep):true;
  let stato,ok=true;
  if(absent){stato=`non disponibile (${absent})`;ok=false;}
  else if(!abil&&F.isCashGroup(payload,rep)){stato='non abilitato a '+rep;ok=false;}
  else if(inShift)stato=`in turno ${sg.map(([i,j])=>hm(i)+'-'+hm(j)).join(' / ')}: le ore non cambiano, per ${h1((b-a)/60)} h conta in ${rep||'negozio'}`;
  else if(sg.length){stato=`in turno ${sg.map(([i,j])=>hm(i)+'-'+hm(j)).join(' / ')}, che non copre tutta la fascia: modificare prima il turno`;ok=false;}
  else stato=`non lavora ${g}: si aggiungono ${h1((b-a)/60)} h (settimana: ${h1(weekH(e.nome))} h pianificate, contratto ${h1(+e.fte||0)} h)`;
  return{nome:e.nome,ok,inShift,stato,fuori,abil,ruolo:fuori?'fuori presidio (es. direttore/vice)':(abil?'abilitato':'non abilitato al reparto: forzatura')};})
  .sort((x,y)=>(y.ok-x.ok)||(y.inShift-x.inShift)||(x.fuori-y.fuori)||x.nome.localeCompare(y.nome));
}

// ---------- finestre ----------
function dialog(html,onBind){const box=document.createElement('dialog');box.className='gopv92-dlg';box.innerHTML=html;
 box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);onBind?.(box);box.showModal();return box;}
const css=`.gopv92-dlg{margin:auto;inset:0;max-width:880px;width:94vw;max-height:92vh;border:1px solid var(--ds-line,#ccc);border-radius:10px;padding:0;font:14px/1.4 var(--ds-font,system-ui)}
.gopv92-dlg header{padding:12px 16px;border-bottom:1px solid var(--ds-line,#ddd);display:flex;gap:10px;align-items:center}.gopv92-dlg header h2{margin:0;font-size:17px;flex:1}
.gopv92-dlg .body{padding:12px 16px;max-height:68vh;overflow:auto}.gopv92-dlg footer{padding:10px 16px;border-top:1px solid var(--ds-line,#ddd);display:flex;gap:8px;justify-content:flex-end}
.gopv92-p{border:1px solid var(--ds-line,#ddd);border-left:4px solid #c62828;border-radius:8px;padding:8px 10px;margin:8px 0}.gopv92-p.ok{border-left-color:#2e7d32}.gopv92-p.warn{border-left-color:#ef6c00}
.gopv92-p b{display:block}.gopv92-p .why{margin:3px 0}.gopv92-p .fix{color:#455a64}.gopv92-p .act{margin-top:6px}.gopv92-row{display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap}
.gopv92-list label{display:block;padding:5px 6px;border-radius:6px}.gopv92-list label.no{color:#90a4ae}.gopv92-list small{display:block;color:#546e7a;margin-left:22px}`;
function ensureCss(){if(document.getElementById('gopv92-css'))return;const s=document.createElement('style');s.id='gopv92-css';s.textContent=css;document.head.append(s);}

function run(){const dr=dryRunPayload();if(!dr.payload)return{...dr,analisi:null};return{...dr,analisi:root.GOPV92Feasibility.analyzeLevels(dr.payload)};}

function problemHtml(p,i){
 const slot=p.giorno&&p.dal&&p.al;
 return `<div class="gopv92-p"><b>${esc(p.tipo)} · ${esc(p.dove)}</b><div class="why"><strong>Perché:</strong> ${esc(p.perche)}</div>
 <div class="fix"><strong>Dove correggere:</strong> ${esc(p.dove_correggere)}</div>${slot?`<div class="act"><button class="ds-btn" data-fix="${i}">Risolvi scopertura</button></div>`:''}</div>`;
}
function section(title,sub,list,all){return `<h3>${esc(title)}</h3><p class="fix">${esc(sub)}</p>`+(list.length?list.map(p=>problemHtml(p,all.indexOf(p))).join(''):`<div class="gopv92-p ok"><b>Nessuna impossibilità</b></div>`);}
function forcedHtml(){const f=forced(),m=minOverrides();if(!f.length&&!m.length)return '';
 return `<h3>Decisioni del direttore per questa settimana</h3>`+f.map((x,i)=>`<div class="gopv92-p warn"><b>Copertura assegnata: ${esc(x.nome)} · ${esc(x.giorno)} ${esc(x.dal)}-${esc(x.al)} · ${esc(x.reparto||'negozio')}</b>
 <div class="why">${x.ore_aggiunte?`Ore aggiunte: ${h1((tm(x.al)-tm(x.dal))/60)} h`:'Ore invariate (era già in turno)'} · vincolante per Colab</div><div class="act"><button class="ds-btn sec" data-unforce="${i}">Annulla</button></div></div>`).join('')
 +m.map((x,i)=>`<div class="gopv92-p warn"><b>Minimo modificato: ${esc(x.giorno)} ${esc(x.ora)} · ${esc(x.reparto||'negozio')} = ${esc(x.minimo)} (era ${esc(x.prima)})</b><div class="why">Solo questa settimana; la regola generale non cambia.</div><div class="act"><button class="ds-btn sec" data-unmin="${i}">Annulla</button></div></div>`).join('');}

function openCheck(opts={}){
 ensureCss();const r=run(),a=r.analisi;const probs=a?.problemi||[];
 const head=!r.payload?`<div class="gopv92-p"><b>Il file per Colab non si può ancora creare</b>${r.blocchi.map(m=>`<div class="why">${esc(m)}</div>`).join('')||'<div class="why">Dati mancanti: settimana o dipendenti.</div>'}</div>`
  :probs.length?`<p><b>${probs.length} impossibilità certe</b>: nessun orario può rispettarle. Correggi o decidi come risolverle prima di Colab.</p>`
  :`<div class="gopv92-p ok"><b>Nessuna impossibilità trovata</b><div class="why">Persone, ore di contratto (condivise tra i reparti abilitati), cassa e chiavi bastano per i minimi richiesti. Il calcolo su Colab resta necessario per trovare l'orario.</div></div>`;
 const box=dialog(`<header><h2>Controllo fattibilità · settimana ${esc(week())}</h2></header><div class="body">${head}
  ${r.avvisi.length?`<details><summary>Avvisi della preparazione del file (${r.avvisi.length})</summary>${r.avvisi.map(m=>`<p>${esc(m)}</p>`).join('')}</details>`:''}
  ${a?section('1. Controllo generale: regole contro organico (tutti presenti)','Contratti, abilitazioni, giorni liberi fissi e weekend: se c\'è un problema qui, si ripresenta ogni settimana.',a.generale,probs)
   +section('2. Questa settimana: ferie, malattie, permessi, formazione, indisponibilità e turni inseriti a mano','Solo i problemi in più rispetto al controllo generale.',a.settimana,probs)
   +((a.obiettivi||[]).length?`<h3>3. Obiettivi non raggiungibili (non bloccano)</h3><p class="fix">Minimi impostati come «preferibili»: Colab calcola comunque e indica le mancanze. Non sono carenze obbligatorie.</p>`+a.obiettivi.map(p=>`<div class="gopv92-p warn"><b>${esc(p.tipo)} · ${esc(p.dove)}</b><div class="why">${esc(p.perche)}</div></div>`).join(''):''):''}${forcedHtml()}</div>
  <footer>${a?.manuali?.length?`<span class="fix" data-manual-block>Correggi prima i turni inseriti a mano: con questi Colab non può calcolare la settimana.</span>`:''}${opts.onContinue&&r.payload&&!a?.manuali?.length?`<button class="ds-btn sec" data-go>Crea il file comunque</button>`:''}<button class="ds-btn sec" data-recheck>Ricontrolla</button><button class="ds-btn" data-close>Chiudi</button></footer>`,box=>{
  box.querySelector('[data-close]').onclick=()=>box.close();
  box.querySelector('[data-recheck]').onclick=()=>{box.close();openCheck(opts);};
  box.querySelector('[data-go]')?.addEventListener('click',()=>{box.close();opts.onContinue();});
  box.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{box.close();openResolve(probs[+b.dataset.fix],r.payload,opts);});
  box.querySelectorAll('[data-unforce]').forEach(b=>b.onclick=()=>{forced().splice(+b.dataset.unforce,1);saved();box.close();openCheck(opts);});
  box.querySelectorAll('[data-unmin]').forEach(b=>b.onclick=()=>{minOverrides().splice(+b.dataset.unmin,1);saved();box.close();openCheck(opts);});});
 return{box,result:r};
}

function openResolve(p,payload,opts={}){
 ensureCss();const c=candidates(payload,p),miss=(p.minimo||0)-(p.utilizzabili||0),hours=h1((tm(p.al)-tm(p.dal))/60);
 const hours0=[];for(let h=Math.floor(tm(p.dal)/60)*60;h<tm(p.al);h+=60)hours0.push(hm(h));
 dialog(`<header><h2>${esc(p.giorno)} ${esc(p.dal)}–${esc(p.al)} · ${esc(p.reparto||'Negozio')}</h2></header><div class="body">
 <p>Minimo richiesto: <b>${esc(p.minimo)}</b> · Persone utilizzabili: <b>${esc(p.utilizzabili)}</b> · Manca ${miss} persona/e per ${hours} ore.</p>
 <p class="fix">${esc(p.perche)}</p>
 <h3>1. Assegna copertura per questa fascia</h3><p>La persona conta ${p.reparto?'in '+esc(p.reparto):'nel presidio'} solo ${esc(p.giorno)} ${esc(p.dal)}–${esc(p.al)}. Il minimo resta ${esc(p.minimo)}. Colab la mantiene in questa fascia.</p>
 <div class="gopv92-list">${c.map((x,i)=>`<label class="${x.ok?'':'no'}"><input type="radio" name="who" value="${i}" ${x.ok?'':'disabled'}> <b>${esc(x.nome)}</b> — ${esc(x.ruolo)}<small>${esc(x.stato)}</small></label>`).join('')}</div>
 <div class="gopv92-row"><button class="ds-btn" data-assign disabled>Conferma assegnazione</button></div>
 <h3>2. Modifica una richiesta o un turno</h3><div class="gopv92-row"><button class="ds-btn sec" data-ferie>Apri Ferie e assenze</button><button class="ds-btn sec" data-day>Apri ${esc(p.giorno)} in Pianificazione turni</button></div>
 <h3>3. Modifica il minimo per questa fascia</h3><p>Vale solo per questa settimana, ${esc(p.giorno)} ore ${esc(hours0.join(', '))}, ${esc(p.reparto||'negozio')}. La regola generale non cambia.</p>
 <div class="gopv92-row">Nuovo minimo <input type="number" min="0" max="${Math.max(0,(p.minimo||1)-1)}" value="${Math.max(0,p.utilizzabili||0)}" data-min style="width:70px"><button class="ds-btn sec" data-setmin>Applica il nuovo minimo</button></div>
 </div><footer><button class="ds-btn sec" data-back>Torna al controllo</button></footer>`,box=>{
  const btn=box.querySelector('[data-assign]');let pick=null;
  box.querySelectorAll('input[name=who]').forEach(r=>r.onchange=()=>{pick=c[+r.value];btn.disabled=!pick;});
  btn.onclick=()=>{if(!pick)return;forced().push({nome:pick.nome,giorno:p.giorno,dal:p.dal,al:p.al,reparto:up(p.reparto),ore_aggiunte:!pick.inShift,creata:new Date().toISOString()});saved();box.close();openCheck(opts);};
  box.querySelector('[data-setmin]').onclick=()=>{const v=Math.max(0,parseInt(box.querySelector('[data-min]').value,10)||0);
   for(const ora of hours0){const L=minOverrides();const i=L.findIndex(x=>x.giorno===p.giorno&&x.ora===ora&&up(x.reparto)===up(p.reparto));const item={giorno:p.giorno,ora,reparto:up(p.reparto),minimo:v,prima:p.minimo,creata:new Date().toISOString()};if(i>=0)L[i]=item;else L.push(item);}
   saved();box.close();openCheck(opts);};
  box.querySelector('[data-ferie]').onclick=()=>{box.close();root.v68ShowPeople?.('ferie');};
  box.querySelector('[data-day]').onclick=()=>{box.close();root.v68ShowPlanning?.(p.giorno);};
  box.querySelector('[data-back]').onclick=()=>{box.close();openCheck(opts);};});
}

// ---------- aggancio: esportazione, «Verifica dati e regole», creazione del file ----------
function install(){
 if(root.__gopv92)return;root.__gopv92=true;
 const oldPrep=root._v62PrepareExportData;
 root._v62PrepareExportData=function(payload){const r=typeof oldPrep==='function'?oldPrep.apply(this,arguments):undefined;applyToPayload(payload);return r;};
 try{_v62PrepareExportData=root._v62PrepareExportData;}catch(_){}
 const oldPre=root.v66RunPrecheck;
 root.v66RunPrecheck=function(){const oldAlert=root.alert,msgs=[];root.alert=m=>msgs.push(String(m||''));
  try{oldPre?.apply(this,arguments);}finally{root.alert=oldAlert;}openCheck({});};
 const oldExp=root.v66ExportForColab;
 if(typeof oldExp==='function')root.v66ExportForColab=function(){const self=this,args=arguments;let r;try{r=run();}catch(_){return oldExp.apply(self,args);}
  if(r.payload&&r.analisi&&!r.analisi.ok){openCheck({onContinue:()=>oldExp.apply(self,args)});return;}return oldExp.apply(self,args);};
}
const api={dryRunPayload,applyToPayload,candidates,openCheck,openResolve,run,install,isDryRun:()=>!!dry};
root.GOPV92Coverage=api;
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();}
})(typeof window!=='undefined'?window:globalThis);
