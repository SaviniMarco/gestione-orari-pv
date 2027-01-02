/* Modello della settimana per la nuova griglia e la vista giorno (UI 90). Puro dove possibile, testato in Node.
 * Fonti uniche: ore = GOPVHours; criticità, ore dovute e copertura per fascia = GOPVWeekAudit;
 * fabbisogno orario = allocazione della pagina Produttività (_prod85Slots/_prod85Allocation, calcOreDispo).
 * Scrittura di una cella: una sola funzione (writeCell), che rispetta il modello righe/gruppi esistente.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const ABS_WORDS=[['FERIE',/^fer/i],['MALATTIA',/^mal/i],['PERMESSO',/^perm/i],['FORMAZIONE',/^form/i],['CONGEDO',/^cong/i],['FESTIVITA',/^fest/i],['ASPETTATIVA',/^aspet/i]];
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i;
const H=()=>root.GOPVHours||(typeof require==='function'?require('./hours.js'):null);
const pad=n=>String(n).padStart(2,'0');

/** "9" "9:30" "9.30" "0930" → "09:30"; fine giornata "24" → "24:00". null se non valido. */
function clock(t,end){t=String(t).trim();let m=/^(\d{1,2})(?:[:.,](\d{2}))?$/.exec(t)||/^(\d{2})(\d{2})$/.exec(t);if(!m)return null;
 const h=+m[1],n=+(m[2]||0);if(n>59)return null;if(end&&h===24&&n===0)return '24:00';if(h>23)return null;return pad(h)+':'+pad(n);}

/** Testo rapido di una cella → {kind:'shift',segs:[[e,u]…]} | {kind:'abs',causale} | {kind:'rest'} | {kind:'clear'} | {error}.
 *  Esempi: "9-13 15-20", "9:30-14", "ferie", "mal", "R" (riposo deciso: Colab lo rispetta), "-" o cella vuota
 *  (giorno libero da pianificare: Colab può assegnare un turno), "A" (turno standard A della persona).
 *  Fase 10 (D-51): prima «R» svuotava la cella e Colab poteva farci lavorare la persona. */
function parse(text,opt={}){
 const raw=String(text??'').trim();
 if(/^(r|riposo)$/i.test(raw))return {kind:'rest'};
 if(!raw||/^(-|—|x)$/i.test(raw))return {kind:'clear'};
 for(const [c,re] of ABS_WORDS)if(re.test(raw)&&!/\d/.test(raw))return {kind:'abs',causale:c};
 const extra=(opt.causali||[]).find(c=>c&&raw.length>=3&&String(c).toUpperCase().startsWith(raw.toUpperCase()));
 if(extra&&!/\d/.test(raw))return {kind:'abs',causale:String(extra).toUpperCase()};
 if(/^[A-Za-z]$/.test(raw)){const st=opt.standard?.[raw.toUpperCase()];if(st&&st.e1)return {kind:'shift',segs:[[st.e1,st.u1],...(st.e2?[[st.e2,st.u2]]:[])],code:raw.toUpperCase()};
  return {error:`Il turno «${raw.toUpperCase()}» non è configurato per questa persona in questo giorno.`};}
 const parts=raw.replace(/\s*[-–—]\s*/g,'-').split(/[\s,;/+]+/).filter(Boolean);
 if(parts.length>4)return {error:'Al massimo 4 fasce per giorno.'};
 const segs=[];
 for(const p of parts){const m=/^([^-]+)-([^-]+)$/.exec(p);if(!m)return {error:`«${p}» non è una fascia: scrivi ad esempio 9-13 15-20.`};
  const e=clock(m[1]),u=clock(m[2],true);if(!e||!u)return {error:`Orario non valido in «${p}».`};
  if(H().slotMinutes(e,u)<=0)return {error:`Fascia non valida «${p}»: la fine deve essere dopo l’inizio (niente turni oltre la mezzanotte).`};
  segs.push([e,u]);}
 segs.sort((a,b)=>H().startMin(a[0])-H().startMin(b[0]));
 for(let i=1;i<segs.length;i++)if(H().startMin(segs[i][0])<H().endMin(segs[i-1][1]))return {error:'Le fasce si sovrappongono.'};
 return {kind:'shift',segs};}

/** Testo breve di una riga: "9–13 15–20", la causale, oppure "" (riposo). */
const short=t=>{const [h,m]=String(t).split(':');return m==='00'?String(+h):(+h)+':'+m;};
function text(row,sep='–'){if(!row)return '';const c=row.causale_sotto==='MATERNITA'&&/CONGEDO/i.test(row.causale||'')?'MATERNITÀ':String(row.causale||'').trim();// D-391
 const segs=H().segments(row);if(segs.length)return segs.map(s=>short(clockOf(s.from))+sep+short(clockOf(s.to))).join(' ')+(c&&!ABS.test(c)?'':c?' · '+c:'');
 if(c)return c;const t=String(row.turno||'').trim();return t&&ABS.test(t)?t:'';}
const clockOf=m=>pad(Math.floor(m/60))+':'+pad(m%60);
/** Testo per modificare la cella (forma lunga, ripristinabile con parse). */
function editText(row){if(!row)return '';if(row.riposo_esplicito&&!H().rowMinutes(row)&&!String(row.causale||'').trim())return 'R';const segs=H().segments(row);if(segs.length)return segs.map(s=>short(clockOf(s.from))+'-'+short(clockOf(s.to))).join(' ');return String(row.causale||'').trim();}
function kindOf(row){if(!row)return 'off';if(H().rowMinutes(row)>0)return ABS.test(String(row.causale||''))?'mix':'work';
 if(ABS.test(String(row.causale||''))||ABS.test(String(row.turno||'')))return 'abs';if(row.e1||row.u1)return 'bad';return 'off';}

function order(D){const seen=new Set(),out=[];for(const n of [...(D._dipOrdine||[]),...Object.keys(D.turni_db||{})])if(D.turni_db?.[n]&&!seen.has(n)){seen.add(n);out.push(n);}return out;}
function groupOf(D,n){return String(D.turni_db?.[n]?.gruppo_presidio||'').trim()||'Senza reparto';}
function rowFor(D,g,n){return (D.entries?.[g]||[]).find(r=>r?.dipendente===n)||null;}

/** Scrive una cella (persona × giorno). Non cancella mai righe: svuota i campi orari/causale. */
function writeCell(D,name,g,parsed){
 if(!parsed||parsed.error)throw new Error(parsed?.error||'Valore non valido');
 root.GOPVFissi?.touched(D,name,g);// D-438: da qui decide la persona, non più l'adattamento automatico
 D.entries=D.entries||{};const list=D.entries[g]=Array.isArray(D.entries[g])?D.entries[g]:[];
 let row=list.find(r=>r?.dipendente===name);
 if(!row&&parsed.kind==='clear')return null;
 const grp=String(D.turni_db?.[name]?.gruppo_presidio||'').trim();
 if(!row){row=list.find(r=>!r.dipendente&&!r.causale&&!r.turno&&(r._grp||'')===grp&&!H().rowMinutes(r));
  if(row)row.dipendente=name;
  else{const slot=list.filter(r=>r._grp===grp).length;row={_grp:grp,_slot:slot,dipendente:name,turno:'',dept:grp,note:'',pda:'',causale:'',solver_mode:'auto',e1:'',u1:'',e2:'',u2:'',e3:'',u3:'',e4:'',u4:''};list.push(row);}}
 for(const i of [1,2,3,4]){row['e'+i]='';row['u'+i]='';}
 if(parsed.kind==='shift'){parsed.segs.forEach(([e,u],i)=>{row['e'+(i+1)]=e;row['u'+(i+1)]=u;});row.generated_by_solver=false;row.manuale_v97=true;if(ABS.test(String(row.causale||'')))row.causale='';row.turno=parsed.code||'';}
 else if(parsed.kind==='abs'){row.causale=parsed.causale;row.turno='';}
 else if(parsed.kind==='rest'){row.causale='';row.turno='';row.solver_mode='locked';row.riposo_esplicito=true;}
 else{row.causale='';row.turno='';row.solver_mode='auto';}
 if(parsed.kind!=='rest')delete row.riposo_esplicito;
 return row;}

/** Modello settimana: persone (ore per giorno, dovute, Δ), totali per giorno, criticità. */
function model(D){
 const names=order(D);let audit={errors:[],warnings:[],due:{}},grouped=null;
 // Un solo controllo per stato dei dati: quello già calcolato (e messo in cache) dalla Home, se disponibile.
 const home=root.GOPVHome?.current?(()=>{try{return root.GOPVHome.current(D);}catch(_){return null;}})():null;
 if(home?.audit){audit=home.audit;grouped=home.issues;}
 else try{if(root.GOPVWeekAudit)audit=root.GOPVWeekAudit.forState(D).auditSchedule();}catch(e){audit={errors:[{code:'CONTROLLO',message:e.message}],warnings:[],due:{}};}
 const byPerson={};for(const x of [...audit.errors,...audit.warnings]){const n=x.employee||String(x.key||'').split('|')[1];if(n&&D.turni_db?.[n])(byPerson[n]=byPerson[n]||[]).push(x);}
 const people=names.map(n=>{const db=D.turni_db[n]||{};let planned=0,absDays=0,workDays=0;const days={};
  DAYS.forEach(g=>{const row=rowFor(D,g,n),h=row?H().rowHours(row):0,k=kindOf(row);planned+=h;if(h>0)workDays++;if(k==='abs'||k==='mix')absDays++;days[g]={row,hours:h,kind:k,text:text(row)};});
  const contract=Number(root.GOPV86?.contractHours?root.GOPV86.contractHours(db):db.fte)||0;
  // revisione 22/12: chi NON riceve un orario da Colab (escluso dalla pianificazione, gruppo REGIA, «temporaneamente non
  // disponibile»: stessa regola di equita96 «Chi la pianifica») non ha ore dovute. Chi è solo «escluso dal presidio» (es. il
  // direttore) riceve l'orario: le sue ore restano dovute (contratto), anche se il controllo finale non le verifica.
  const gn=String(db.gruppo_presidio||'').trim().toUpperCase();
  const excl=!!db.escluso_pianificazione||gn==='REGIA'||db.pianificazione==='non_disponibile';
  const due=H().dueOf(db,audit.due?.[n],planned);
  return {name:n,group:groupOf(D,n),matricola:db.matricola||'',contract,due,excl,planned,delta:planned-due,workDays,absDays,days,issues:byPerson[n]||[]};});
 const groups=[...new Set(people.map(p=>p.group))];
 const cfg=root.GOPVWeekAudit?.effectiveConfig?root.GOPVWeekAudit.effectiveConfig(D):(D.scheduler_cfg||{});
 const dayTotals=DAYS.map(g=>{let hours=0,ppl=0,abs=0;for(const p of people){hours+=p.days[g].hours;if(p.days[g].hours>0)ppl++;if(p.days[g].kind==='abs')abs++;}
  const issues=[...audit.errors,...audit.warnings].filter(x=>x.day===g||String(x.key||'').includes('|'+g)||String(x.key||'').startsWith(String(x.code)+'|'+g+'|'));
  return {g,hours,people:ppl,abs,closed:!!cfg.chiuso_gg?.[g],open:cfg.apertura_gg?.[g]||cfg.apertura||'09:00',close:cfg.chiusura_gg?.[g]||cfg.chiusura||'21:00',
   presidio:issues.filter(x=>x.code==='PRESIDIO_MINIMO').length,presidioH:presHours(grouped,g),cover:root.GOPVHome?.cover?root.GOPVHome.cover(grouped||issues,g):null,blocking:audit.errors.filter(x=>issues.includes(x)).length};});
 return {people,groups,dayTotals,audit,issues:grouped,cover:root.GOPVHome?.cover?root.GOPVHome.cover(grouped||[...audit.errors.map(x=>({...x,sev:'blocca'})),...audit.warnings.map(x=>({...x,sev:'avviso'}))]):null,presidioH:dayTotals.reduce((a,t)=>a+t.presidioH,0),planned:people.reduce((a,p)=>a+p.planned,0),due:people.reduce((a,p)=>a+p.due,0)};}

const mins=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):0;};
/** Ore sotto il presidio minimo in un giorno, dagli intervalli raggruppati della Home (stessa misura del KPI Home). */
function presHours(issues,g){return (issues||[]).filter(x=>x.code==='PRESIDIO_MINIMO'&&x.day===g).reduce((a,x)=>a+Math.max(0,mins(x.until)-mins(x.time))/60,0);}
/** Fabbisogno orario (persone) dalla pagina Produttività, fonte unica GOPV86UI.slotTable (Fase 7):
 *  theoretical = obiettivo per fascia (max tra minimo del negozio e obiettivo Colab presidio_bdg o, se assente, ore budget
 *  distribuite sugli ingressi senza limite di persone); estimated = ore stimate distribuite sulle persone disponibili.
 *  Chiavi "LUN|09:00". null se la pagina non è caricata o mancano le ore budget. */
function demand(D){
 if(!root.GOPV86UI?.slotTable||typeof root.calcOreDispo!=='function')return null;
 const run=f=>typeof root._prod85With==='function'?root._prod85With(f):f();
 return run(()=>{const hours=root.calcOreDispo();const theoretical={},estimated={};
  for(const r of root.GOPV86UI.slotTable('*')){theoretical[r.key]=r.goal;estimated[r.key]=r.estimate;}
  return {theoretical,estimated,hours};});}

/** Copertura del giorno per la vista giorno: fasce dal controllo + fabbisogno orario. shortage = teorico − presenti (≥0). */
function dayCoverage(D,g,dem){
 const cov=root.GOPVWeekAudit?root.GOPVWeekAudit.forState(D).coverage(g):null;if(!cov)return null;
 for(const s of cov.slots){const k=g+'|'+pad(Math.floor(s.t/60))+':00';
  s.need=dem?.theoretical?.[k]??null;s.est=dem?.estimated?.[k]??null;
  s.shortage=s.need==null?0:Math.max(0,s.need-s.have);
  s.short=s.have<s.required;}
 cov.uncovered=cov.slots.filter(s=>s.short).length*cov.gran/60;
 cov.shortHours=cov.slots.reduce((a,s)=>a+s.shortage*cov.gran/60,0);
 cov.peak=cov.slots.reduce((a,s)=>Math.max(a,s.have),0);
 return cov;}

const api={DAYS,parse,text,editText,kindOf,writeCell,model,order,rowFor,demand,dayCoverage,clock};
root.GOPVWeek=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
