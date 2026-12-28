/* T-280 — Copertura per reparto in Pianificazione turni (secondo collaudo Ravenna, punti 2–6).
 * Fonte unica dei conteggi: GOPVWeekAudit.forState(D).deptCoverage(g) (stesse regole di «Verifica e pubblica»).
 * Qui solo: esito di ogni fascia (colori), riepiloghi giorno/settimana in ore-persona, intervalli contigui,
 * persone che possono coprire una fascia con l'impatto sul reparto di provenienza, spostamento di reparto per una fascia,
 * filtri della griglia. Puro (nessun DOM): testato in Node.
 *
 * Esito di una fascia (reparto × 15 minuti):
 *  bad   = minimo OBBLIGATORIO non rispettato (rosso);
 *  pref  = minimo preferibile (o copertura ridotta accettata) non rispettato: scopertura preferenziale (arancione, «!»);
 *  warn  = minimo rispettato, desiderato non raggiunto (arancione);
 *  ok    = desiderato raggiunto (verde); over = persone oltre il desiderato (eccedenza, segnalata a parte);
 *  off   = regola disattivata: non controllata, mai verde (grigio); na = copertura non richiesta (grigio);
 *  escluso = reparto non pianificato (grigio).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const A=()=>root.GOPVWeekAudit||(typeof require==='function'?require('./week-audit83.js'):null);
const up=v=>String(v??'').trim().toUpperCase();
const pt=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||'').trim());return m?(+m[1])*60+(+m[2]):-1;};
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

function status(s,kind){
 if(kind==='escluso')return 'escluso';
 if(kind==='off')return 'off';
 if(!(s.min>0)&&!(s.des>0))return 'na';
 if(s.have<(s.obl||0))return 'bad';// D-423: persone «obbligatorie» della fascia (stessa regola di Verifica)
 if(s.have<s.min)return kind==='hard'?'bad':'pref';
 if(s.have<s.des)return 'warn';
 return 'ok';}
const RANK={bad:5,pref:4,warn:3,ok:2,off:1,na:0,escluso:0};
const LABEL={bad:'minimo obbligatorio non rispettato',pref:'minimo preferibile non rispettato',warn:'minimo rispettato, desiderato non raggiunto',ok:'copertura raggiunta',off:'regola disattivata: non controllata',na:'copertura non richiesta',escluso:'reparto non pianificato'};
const KIND_LABEL={hard:'minimo obbligatorio',soft:'minimo preferibile',ridotta:'copertura ridotta accettata',off:'regola disattivata',escluso:'non pianificato'};

/** Etichetta della regola del reparto, coerente con le persone obbligatorie/preferibili scritte nelle fasce. */
function kindLabel(gr){if(gr?.kind!=='soft')return KIND_LABEL[gr?.kind]||'';const on=(gr.slots||[]).filter(s=>s.min>0),ob=on.filter(s=>s.obl>0);
 return !ob.length?KIND_LABEL.soft:ob.length===on.length&&ob.every(s=>s.obl>=s.min)?KIND_LABEL.hard:'parte obbligatorio, parte preferibile';}

/** Riepilogo di un reparto in un giorno (ore-persona). pct = parte del desiderato coperta. */
function summarize(gr,gran){const h=gran/60;let need=0,got=0,missMin=0,missDes=0,over=0,worst='na',bad=0;
 for(const s of gr.slots){const st=status(s,gr.kind);s.status=st;if(RANK[st]>RANK[worst])worst=st;
  if(st==='off'||st==='escluso'||st==='na')continue;
  need+=s.des*h;got+=Math.min(s.have,s.des)*h;missMin+=Math.max(0,s.min-s.have)*h;missDes+=Math.max(0,s.des-s.have)*h;over+=Math.max(0,s.have-s.des)*h;if(st==='bad')bad+=h;}
 if(gr.kind==='off'||gr.kind==='escluso')worst=gr.kind==='off'?'off':'escluso';
 return {need,got,missMin,missDes,over,badH:bad,pct:need>0?got/need*100:null,worst};}

/** Copertura per reparto di un giorno con esiti e riepiloghi. */
function day(D,g,audit){const au=audit||A().forState(D);const dc=au.deptCoverage(g);if(!dc)return null;
 for(const gr of dc.groups)gr.sum=summarize(gr,dc.gran);return dc;}
/** Matrice settimanale: per reparto e giorno il riepilogo; null = giorno chiuso. */
function week(D){const au=A().forState(D);const days={};for(const g of DAYS)days[g]=day(D,g,au);
 const names=[];for(const g of DAYS)for(const gr of days[g]?.groups||[])if(!names.includes(gr.name))names.push(gr.name);
 const rows=names.map(n=>{const cells=DAYS.map(g=>{const dc=days[g];if(!dc)return null;const gr=dc.groups.find(x=>x.name===n);return gr?{g,kind:gr.kind,...gr.sum}:null;});
  const tot=cells.filter(Boolean).reduce((a,c)=>({need:a.need+c.need,got:a.got+c.got,missMin:a.missMin+c.missMin,missDes:a.missDes+c.missDes,over:a.over+c.over,badH:a.badH+c.badH,worst:RANK[c.worst]>RANK[a.worst]?c.worst:a.worst}),{need:0,got:0,missMin:0,missDes:0,over:0,badH:0,worst:'na'});
  tot.pct=tot.need>0?tot.got/tot.need*100:null;
  const any=days[DAYS.find(g=>days[g])]?.groups.find(x=>x.name===n);
  return {name:n,label:any?.label||n,kind:any?.kind,kindLabel:kindLabel(DAYS.map(g=>days[g]?.groups.find(x=>x.name===n)).find(x=>x&&x.slots.some(s=>s.obl>0))||any),cells,tot};});
 return {days,rows,audit:au};}

/** Intervallo contiguo attorno alla fascia i con lo stesso esito (per «seleziona una fascia scoperta»). */
function run(gr,i){const st=gr.slots[i]?.status;if(st==null)return null;let a=i,b=i;
 while(a>0&&gr.slots[a-1].status===st)a--;while(b<gr.slots.length-1&&gr.slots[b+1].status===st)b++;
 return {i0:a,i1:b,from:gr.slots[a].t,to:gr.slots[b].t+(gr.slots[b+1]?gr.slots[b+1].t-gr.slots[b].t:pt(gr.slots[b].until)-gr.slots[b].t),status:st};}
/** Intervalli scoperti del reparto (esiti bad / pref / warn contigui). */
function gaps(gr){const out=[];for(let i=0;i<gr.slots.length;i++){const st=gr.slots[i].status;if(!['bad','pref','warn'].includes(st))continue;const r=run(gr,i);out.push({...r,missing:gr.slots.slice(r.i0,r.i1+1).reduce((a,s)=>a+Math.max(0,s.des-s.have),0)});i=r.i1;}return out;}

function absentOn(D,name,g){const i=DAYS.indexOf(g);if(!D.week_start||i<0)return '';const d=new Date(D.week_start+'T00:00:00');d.setDate(d.getDate()+i);
 const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const ev=D.ferie_annuali?.[String(d.getFullYear())]?.[name]?.[k];if(!ev||/respint|rifiut|annull|attesa|approvare|pending/i.test(ev.stato||''))return '';
 if(ev.fascia_dal||ev.fasce_orarie?.length)return '';return String(ev.tipo||'assenza');}

/** Persone che possono coprire [from,to) nel reparto: solo abilitate (competenze). Per chi è in turno in un altro reparto
 *  l'impatto sul reparto di provenienza fascia per fascia; chi non lavora quel giorno servirebbe un turno in più. */
function candidates(D,dc,group,from,to,audit){const au=audit||A().forState(D);const G=up(group),gr=dc.groups.find(x=>x.name===G);if(!gr)return {move:[],free:[]};
 const gran=dc.gran,move=[],free=[];
 for(const n of Object.keys(D.turni_db||{})){if(!au.canCover(n,G))continue;const p=dc.people[n];
  if(p){// in turno: i tratti nella fascia in un altro reparto
   const parts=p.segs.filter(s=>s.a<to&&from<s.b&&s.group!==G).map(s=>({a:Math.max(s.a,from),b:Math.min(s.b,to),group:s.group,counted:s.counted}));
   if(!parts.length)continue;const a=Math.min(...parts.map(x=>x.a)),b=Math.max(...parts.map(x=>x.b));
   const contiguous=parts.reduce((t,x)=>t+x.b-x.a,0)===b-a&&new Set(parts.map(x=>x.group)).size===1;if(!contiguous)continue;
   const src=parts[0].group,sg=dc.groups.find(x=>x.name===src);let worst='ok',minAfter=null;
   if(sg&&parts[0].counted)for(const s of sg.slots){if(s.t<a||s.t>=b)continue;const after={...s,have:s.have-1},st=status(after,sg.kind);if(RANK[st]>RANK[worst]&&['bad','pref','warn'].includes(st))worst=st;minAfter=minAfter==null?after.have:Math.min(minAfter,after.have);}
   // D-445: se da qui segue anche un'altra zona, spostandola quella può restare scoperta
   for(const o of dc.groups){if(o.name===G||o===sg)continue;for(const s of o.slots)if(s.t>=a&&s.t<b&&s.anche?.includes(n)){const st=status({...s,have:s.have-1},o.kind);if(['bad','pref','warn'].includes(st)&&RANK[st]>RANK[worst])worst=st;}}
   let fixed=0;for(const s of gr.slots)if(s.t>=a&&s.t<b&&s.have<s.des)fixed+=gran/60;
   move.push({name:n,native:p.native,from:src,fallback:!!au.fallbackBlocks?.(n,dc.day,G),a,b,full:a===from&&b===to,impact:sg&&parts[0].counted?worst:'na',fromKind:sg?.kind||null,fromHaveAfter:minAfter,fromLabel:sg?.label||src||'—',gain:fixed});}
  else{const row=(D.entries?.[dc.day]||[]).find(r=>r?.dipendente===n);if(row&&(String(row.causale||'').trim()||row.riposo_esplicito))continue;if(absentOn(D,n,dc.day))continue;
   free.push({name:n,native:au.nativeGroup(n)});}}
 const order={ok:0,na:0,warn:1,pref:2,bad:3};
 move.sort((x,y)=>(x.fallback-y.fallback)||(order[x.impact]-order[y.impact])||(y.gain-x.gain)||x.name.localeCompare(y.name));
 return {move,free};}

/** Sposta una persona in un reparto per [from,to) del giorno g (solo dentro il suo turno). Scrive row.reparti_assegnati
 *  con i soli tratti diversi dal reparto principale (manuale:true); le note di reparto del calcolo vengono riallineate.
 *  group = reparto principale → la persona torna nel suo reparto in quella fascia. Ritorna la riga o null. */
function moveSlot(D,g,name,from,to,group,audit){const au=audit||A().forState(D);const row=(D.entries?.[g]||[]).find(r=>r?.dipendente===name);if(!row)return null;
 const dc=au.deptCoverage(g),p=dc?.people?.[name];if(!p)return null;const G=up(group),nat=p.native,gran=dc.gran;
 // stato per fascia: reparto effettivo attuale (incl. tratti forzati), poi la nuova fascia
 const at=[];for(const s of p.segs)for(let sl=s.a;sl<s.b;sl+=gran)at.push({a:sl,b:Math.min(sl+gran,s.b),group:sl>=from&&sl<to?G:s.group,forced:sl>=from&&sl<to?false:s.forced});
 const segs=[];for(const x of at){if(x.group===nat&&!x.forced)continue;const l=segs[segs.length-1];if(l&&l.b===x.a&&l.group===x.group&&l.forced===x.forced)l.b=x.b;else segs.push({...x});}
 const old=Array.isArray(row.reparti_assegnati)?row.reparti_assegnati:[];
 row.reparti_assegnati=segs.map(s=>{const keep=s.forced&&old.find(o=>o&&o.forzata&&up(o.gruppo)===s.group&&pt(o.da)<=s.a&&s.b<=pt(o.a));return keep?{...keep}:{gruppo:s.group,da:hh(s.a),a:hh(s.b),manuale:true};});
 // le note di reparto del calcolo descrivono la situazione precedente: la pagina Note le ricostruisce da reparti_assegnati
 delete row.nota_reparto_solver;if(/\d{2}:\d{2}\s*[-–]\s*\d{2}:\d{2}\s+\S/.test(String(row.nota_reparto||'')))delete row.nota_reparto;
 return row;}
/** Reparto del giorno per tutto il turno (scheda ✎): stessa scrittura di moveSlot su tutte le fasce del turno. */
function moveDay(D,g,name,group,audit){const au=audit||A().forState(D);const dc=au.deptCoverage(g),p=dc?.people?.[name];if(!p||!p.segs.length)return null;
 return moveSlot(D,g,name,Math.min(...p.segs.map(s=>s.a)),Math.max(...p.segs.map(s=>s.b)),group,au);}

/** Filtro delle persone della griglia. f={kind:'all'|'anag'|'assegnati'|'abilitati'|'spostati',group}; dcs = {g:deptCoverage}. */
function filterPeople(names,f,dcs,au,D,days){const k=f?.kind||'all',G=up(f?.group);if(k==='all')return names;
 const ds=days||DAYS;
 return names.filter(n=>{
  if(k==='anag')return up(D.turni_db?.[n]?.gruppo_presidio)===G;
  if(k==='abilitati')return au.canCover(n,G);
  const segs=ds.flatMap(g=>dcs[g]?.people?.[n]?.segs||[]);
  if(k==='assegnati')return segs.some(s=>s.group===G);
  if(k==='spostati')return segs.some(s=>s.moved);
  return true;});}

const api={DAYS,status,summarize,day,week,run,gaps,candidates,moveSlot,moveDay,filterPeople,LABEL,KIND_LABEL,kindLabel,RANK,hh};
root.GOPVReparti=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
