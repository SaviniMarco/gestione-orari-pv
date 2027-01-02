/* Resoconto settimane (collaudo 11/12, T-271): preventivo pubblicato, consuntivo e differenze.
 * Richiesta di Marco: dopo la pubblicazione l'orario si modifica ancora (malattie, richieste dell'ultimo momento).
 * Il programma deve conservare la versione pubblicata, sapere qual è l'orario reale e mostrare quali settimane sono
 * da fare, preventivate (pubblicate) o consuntivate.
 *
 * Dati: D.versioni_settimana_v271[lunedì] = {
 *   preventivo:{at,ore,entries}        prima pubblicazione: non cambia più (si aggiorna solo «ultima_pubblicazione»)
 *   ultima_pubblicazione:{at,ore,entries}  ultima volta che è stata pubblicata (se ripubblicata dopo modifiche)
 *   consuntivo:{at,ore,entries}        orario reale confermato a fine settimana («Conferma consuntivo»)
 * }
 * Per le settimane pubblicate prima di questa versione il preventivo si ricostruisce dall'archivio (se la settimana
 * è ancora pubblicata) e viene indicato come «ricostruito».
 * L'orario attuale resta quello di sempre: D.entries per la settimana aperta, week_archive per le altre.
 * Lo storico turni (storico_turni) segue già l'orario attuale; la conferma del consuntivo consolida anche rotazioni e
 * produttività (stesse funzioni di Valida/Pubblica, senza cambiare lo stato della settimana). */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const KEY='versioni_settimana_v271';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=()=>typeof D!=='undefined'?D:root.D;
const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
const RX=/^\d{4}-\d{2}-\d{2}$/;
const toMin=t=>{const m=/^(\d{1,2})[:.](\d{2})$/.exec(String(t||'').trim());return m?+m[1]*60+ +m[2]:null;};
function rowMinutes(r){if(root.GOPVHours?.rowMinutes){try{return root.GOPVHours.rowMinutes(r);}catch(_){}}
 let m=0;for(const k of [1,2,3,4]){const a=toMin(r?.['e'+k]),b=toMin(r?.['u'+k]);if(a!=null&&b!=null){let d=b-a;if(d<0)d+=1440;m+=d;}}return m;}
// RC-03: durate e differenze in MINUTI INTERI; le ore si ottengono solo per mostrarle (min/60, nessun arrotondamento
// intermedio). Prima ogni valore era arrotondato a 0,1 h: 15 minuti diventavano 0,2 h nel totale e 0,3 h nel dettaglio.
const r1=n=>n;
const fmtH=n=>Number(n).toLocaleString('it-IT',{maximumFractionDigits:2});
const sgnH=n=>(n>0?'+':n<0?'−':'')+fmtH(Math.abs(n));

// ---------- logica pura ----------
/** Turno di una persona in un giorno, in forma leggibile: «09:00–13:00 14:00–18:00», «FERIE», «—». */
function shiftText(rows){const parts=[];for(const r of rows||[]){const seg=[1,2,3,4].map(k=>r?.['e'+k]&&r?.['u'+k]?`${r['e'+k]}–${r['u'+k]}`:'').filter(Boolean);
  if(r?.causale)parts.push(String(r.causale)+(seg.length?' '+seg.join(' '):''));else if(seg.length)parts.push(seg.join(' '));}
 return parts.join(' · ')||'—';}
/** RS-06: parte organizzativa del turno (reparto, fasce in altri reparti, attività), separata da orari e ore.
 * I campi tecnici di impaginazione (_slot, ordine delle righe) non contano. */
const up=v=>String(v??'').trim().toUpperCase();
const hm=(a,b)=>a||b?`${a||''}–${b||''}`:'';
function orgText(rows){const parts=[];for(const r of rows||[]){if(r?.causale&&!r.e1)continue;const dep=up(r?.dept||r?._grp);
  const fas=(r?.reparti_assegnati||[]).filter(x=>x&&x.gruppo).map(x=>`${up(x.gruppo)} ${hm(x.da,x.a)}`.trim()).sort();
  const att=(r?.attivita||[]).filter(x=>x&&(x.id||x.nome)).map(x=>`${x.nome||x.id} ${hm(x.da,x.a)}`.trim()).sort();
  const cas=r?.cassa||r?.in_cassa?['cassa']:[];
  const t=[dep&&`reparto ${dep}`,fas.length&&`in ${fas.join(', ')}`,att.length&&`attività ${att.join(', ')}`,...cas].filter(Boolean).join(' · ');if(t)parts.push(t);}
 return parts.join(' | ');}
/** {persona:{LUN:{txt,org,min},…}} */
function byPerson(entries){const out={};for(const g of DAYS)for(const r of entries?.[g]||[]){const n=r?.dipendente;if(!n)continue;
  ((out[n]??={})[g]??={rows:[]}).rows.push(r);}
 for(const p of Object.values(out))for(const g of Object.keys(p)){const c=p[g];c.txt=shiftText(c.rows);c.org=orgText(c.rows);c.min=c.rows.reduce((a,r)=>a+(r.causale?0:rowMinutes(r)),0);delete c.rows;}
 return out;}
function minutes(entries){let m=0;for(const g of DAYS)for(const r of entries?.[g]||[])if(r?.dipendente&&!r.causale)m+=rowMinutes(r);return m;}
function hours(entries){return minutes(entries)/60;}
function hasShifts(entries){return DAYS.some(g=>(entries?.[g]||[]).some(r=>r?.dipendente&&(r.causale||rowMinutes(r)>0)));}
/** Differenze tra due versioni: elenco per persona e giorno, ore per persona.
 * RS-06: ogni giorno diverso ha tipo «quantitativa» (orari, ore, causali/assenze) o «organizzativa» (stesso orario, ma
 * reparto, fascia in altro reparto, attività o cassa diversi). Totali separati: quantitative / organizzative. */
function diff(a,b){const A=byPerson(a),B=byPerson(b),names=[...new Set([...Object.keys(A),...Object.keys(B)])].sort((x,y)=>x.localeCompare(y,'it'));
 const rows=[];let cells=0,qn=0,on=0;
 for(const n of names){const days=[];let dm=0;
  for(const g of DAYS){const x=A[n]?.[g],y=B[n]?.[g],tx=x?.txt||'—',ty=y?.txt||'—',ox=x?.org||'',oy=y?.org||'';
   if(tx===ty&&ox===oy)continue;const dmin=(y?.min||0)-(x?.min||0);const tipo=tx===ty?'organizzativa':'quantitativa';
   const lab=(t,o)=>o&&ox!==oy?`${t} (${o})`:t;
   days.push({g,tipo,prima:lab(tx,ox),dopo:lab(ty,oy),min:dmin,ore:dmin/60});dm+=dmin;if(tipo==='organizzativa')on++;else qn++;}
  if(days.length){rows.push({nome:n,giorni:days,min:dm,ore:dm/60});cells+=days.length;}}
 const tot=minutes(b)-minutes(a);
 return {persone:rows.length,giorni:cells,quantitative:qn,organizzative:on,min:tot,ore:tot/60,rows};}
const same=(a,b)=>diff(a,b).giorni===0;
const statusOf=(S,w)=>String(S?.week_status_by_week?.[w]||(S?.week_start===w?S.week_status:'')||S?.week_archive?.[w]?.status||'bozza').toLowerCase();
function current(S,w){return S?.week_start===w?S.entries:S?.week_archive?.[w]?.entries;}
function versions(S,w){const v=S?.[KEY]?.[w]||{};let prev=v.preventivo||null;
 // settimane pubblicate prima di questa versione: preventivo ricostruito dall'archivio
 if(!prev){const pub=(S?.status_history||[]).filter(x=>x?.week_start===w&&x?.status==='pubblicata').pop();const a=S?.week_archive?.[w];
  if(pub&&a?.entries&&String(a.status)==='pubblicata'&&hasShifts(a.entries))prev={at:pub.at||a.saved_at||'',ore:hours(a.entries),entries:a.entries,ricostruito:true};}
 return {preventivo:prev,ultima:v.ultima_pubblicazione||null,consuntivo:v.consuntivo||null};}
const STATES={
 dafare:{label:'Da fare',tone:'',text:'Nessun turno inserito.'},
 prep:{label:'In preparazione',tone:'acc',text:'Ci sono turni ma la settimana non è ancora pubblicata.'},
 prev:{label:'Preventivo pubblicato',tone:'ok',text:'Pubblicata e non più modificata.'},
 mod:{label:'Modificata dopo la pubblicazione',tone:'warn',text:'L’orario attuale è diverso da quello pubblicato. A fine settimana conferma il consuntivo.'},
 cons:{label:'Consuntivata',tone:'ok',text:'Orario reale confermato.'}};
/** Data di oggi a Roma (RC-04): il consuntivo dipende dal giorno di calendario italiano, non dal fuso del PC. */
function romeToday(now=new Date()){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}catch(_){const d=now;return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}}
function today(){const t=root.__GOPV_TODAY__;return t&&RX.test(t)?t:romeToday();}
/** RC-04: il consuntivo definitivo si conferma solo a settimana conclusa (dal lunedì successivo) e solo se pubblicata. */
function canConfirm(S,w,t=today()){if(!w)return {ok:false,msg:'Apri prima la settimana.'};
 if(!(addDays(w,6)<t))return {ok:false,msg:`Il consuntivo si conferma a settimana conclusa: dal ${addDays(w,7).split('-').reverse().join('/')}. Durante la settimana registra pure malattie, ferie, permessi e cambi turno: la versione pubblicata resta conservata.`};
 if(!versions(S,w).preventivo)return {ok:false,msg:'La settimana non è mai stata pubblicata: prima pubblicala (versione preventivo), poi a fine settimana conferma il consuntivo.'};
 return {ok:true};}
const addDays=(w,n)=>{const [y,m,d]=w.split('-').map(Number),x=new Date(y,m-1,d+n,12);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');};
/** Riga del resoconto per una settimana. */
// RS-08: una settimana pubblicata e poi cancellata (archivio tolto da «Cancella settimana») non torna «Preventivo
// pubblicato»: lo stato operativo è la griglia vuota (modificata dopo la pubblicazione); il preventivo resta conservato.
const EMPTY=Object.freeze(Object.fromEntries(DAYS.map(g=>[g,[]])));
function week(S,w,t=today()){const v=versions(S,w),raw=current(S,w),cancellata=!raw&&!!v.preventivo,cur=cancellata?EMPTY:raw,status=statusOf(S,w),has=hasShifts(cur);
 let code='dafare';
 if(v.consuntivo&&cur&&same(v.consuntivo.entries,cur))code='cons';
 else if(v.preventivo){code=cur&&!same(v.preventivo.entries,cur)?'mod':'prev';}
 else if(has)code='prep';
 const ref=v.preventivo?.entries,d=ref&&cur?diff(ref,cur):null;
 return {w,code,label:STATES[code].label,tone:STATES[code].tone,status,validata:status==='validata',
  // sempre ricalcolato dai turni salvati (le versioni salvate prima di RC-03 avevano «ore» arrotondate a 0,1)
  min_preventivo:v.preventivo?minutes(v.preventivo.entries):null,ore_preventivo:v.preventivo?minutes(v.preventivo.entries)/60:null,min_attuali:has?minutes(cur):0,ore_attuali:has?hours(cur):0,diff:d,
  pubblicata_il:v.preventivo?.at||'',ricostruito:!!v.preventivo?.ricostruito,ripubblicata_il:v.ultima?.at&&v.ultima.at!==v.preventivo?.at?v.ultima.at:'',
  consuntivo_il:v.consuntivo?.at||'',consuntivo_superato:!!(v.consuntivo&&code!=='cons'),
  finita:addDays(w,6)<t,aperta:S?.week_start===w,iniziata:w<=t,cancellata};}
function yearWeeks(y){const W=root.GOPVWeeks;if(W?.fromIso&&W?.weeksInYear){const n=W.weeksInYear(y),out=[];for(let i=1;i<=n;i++)out.push(W.fromIso(y,i));return out;}
 const out=[];let d=new Date(y,0,4,12);d.setDate(d.getDate()-((d.getDay()+6)%7));while(true){const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const th=new Date(d);th.setDate(th.getDate()+3);if(th.getFullYear()!==y)break;out.push(k);d.setDate(d.getDate()+7);}return out;}
function summary(S,y,t=today()){const rows=yearWeeks(y).map(w=>week(S,w,t));const n={dafare:0,prep:0,prev:0,mod:0,cons:0};rows.forEach(r=>n[r.code]++);
 const withPrev=rows.filter(r=>r.ore_preventivo!=null);
 const mp=withPrev.reduce((a,r)=>a+r.min_preventivo,0),ma=withPrev.reduce((a,r)=>a+r.min_attuali,0);
 return {y,rows,n,min_preventivo:mp,min_attuali:ma,ore_preventivo:mp/60,ore_attuali:ma/60,
  da_consuntivare:rows.filter(r=>r.finita&&(r.code==='prev'||r.code==='mod')).length};}

// ---------- registrazione (pubblicazione e consuntivo) ----------
function snap(S){const m=minutes(S.entries);return {at:new Date().toISOString(),min:m,ore:m/60,entries:clone(S.entries)};}
/** Chiamata dopo ogni pubblicazione riuscita della settimana aperta. */
function recordPublication(S=st()){if(!S?.week_start||statusOf(S,S.week_start)!=='pubblicata')return null;const box=(S[KEY]??={})[S.week_start]??={};const s=snap(S);
 if(!box.preventivo)box.preventivo=s;box.ultima_pubblicazione=s;return box;}
/** Conferma dell'orario reale della settimana aperta. Non cambia lo stato (bozza/validata/pubblicata). */
function confirmActual(S=st()){const w=S?.week_start;if(!w)return {ok:false,msg:'Apri prima la settimana.'};
 if(!hasShifts(S.entries))return {ok:false,msg:'La settimana non ha turni.'};
 const can=canConfirm(S,w);if(!can.ok)return can;
 const box=(S[KEY]??={})[w]??={};
 const v=versions(S,w);if(!box.preventivo&&v.preventivo)box.preventivo=clone({...v.preventivo,ricostruito:true});
 box.consuntivo=snap(S);
 try{root._aggiornaStoricoTurni?.();}catch(_){}try{root._v62ProdSnapshot?.(true,true);}catch(_){}
 return {ok:true,box};}

// ---------- interfaccia ----------
const dt=s=>{if(!s)return '';const d=new Date(s);return isNaN(d)?esc(s):d.toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit',hour12:false});};
const wl=w=>root.GOPVWeeks?.label?.(w)||w,wn=w=>root.GOPVWeeks?.isoWeek?.(w)?.week||'';
const FILTERS=[['tutte','Tutte'],['dafare','Da fare'],['prep','In preparazione'],['prev','Preventivate'],['mod','Modificate dopo la pubblicazione'],['cons','Consuntivate'],['dacons','Da consuntivare']];
function diffHtml(r){const d=r.diff;if(!d||!d.giorni)return '<p class="u-note">Nessuna differenza tra la versione pubblicata e l’orario attuale.</p>';
 return `${r.cancellata?'<p class="u-alert warn" data-rs08>I turni di questa settimana sono stati cancellati dopo la pubblicazione: la versione pubblicata resta conservata qui sotto.</p>':''}<p class="u-note" data-rs06>${d.quantitative} ${d.quantitative===1?'differenza':'differenze'} di orario o assenza · ${d.organizzative} ${d.organizzative===1?'differenza organizzativa':'differenze organizzative'} (stesso orario, reparto o attività diversi)</p><table class="u-tab r99-diff"><thead><tr><th>Persona</th><th>Giorno</th><th>Pubblicato (preventivo)</th><th>${r.code==='cons'?'Consuntivo':'Attuale'}</th><th class="n">Ore</th></tr></thead><tbody>${d.rows.map(p=>p.giorni.map((x,i)=>`<tr>${i?'':`<td rowspan="${p.giorni.length}"><b>${esc(p.nome)}</b><br><small>${sgnH(p.ore)} h</small></td>`}<td>${DAY_LONG[DAYS.indexOf(x.g)]}</td><td>${esc(x.prima)}</td><td>${esc(x.dopo)}</td><td class="n">${x.ore?sgnH(x.ore):x.tipo==='organizzativa'?'<small>organizzativa</small>':''}</td></tr>`).join('')).join('')}</tbody></table>`;}
function panelHtml(c,S){const y=c.y||(+String(S.week_start||'').slice(0,4)||new Date().getFullYear()),f=c.f||'tutte',sum=summary(S,y);
 const pick=r=>f==='tutte'||(f==='dacons'?r.finita&&(r.code==='prev'||r.code==='mod'):r.code===f);
 const first=sum.rows.find(r=>r.code!=='dafare')?.w||'9999',hide=r=>f==='tutte'&&r.code==='dafare'&&r.finita&&r.w<first;
 const hidden=sum.rows.filter(hide).length,rows=sum.rows.filter(r=>pick(r)&&!hide(r));const U=root.GOPVUI;
 const kpi=(l,v,d,t)=>U?.kpi?U.kpi(l,v,d,t):`<div class="u-kpi ${t||''}"><div class="l">${l}</div><div class="v">${v}</div><div class="d">${d||''}</div></div>`;
 const years=[y-1,y,y+1];
 const head=U?.head?U.head({title:'Resoconto settimane',sub:'Settimane da fare, preventivate (pubblicate) e consuntivate, con le differenze tra orario pubblicato e orario reale.',
  actions:`<label class="r99-y">Anno <select data-r99y>${years.map(x=>`<option${x===y?' selected':''}>${x}</option>`).join('')}</select></label>`}):`<h1>Resoconto settimane</h1>`;
 const open=c.open||'';
 return `<div class="u-page r99" data-r99>${head}${root.GOPVReportTabs?root.GOPVReportTabs('res99'):''}
 <div class="u-kpis">${kpi('Da fare',sum.n.dafare,'settimane senza turni')}${kpi('In preparazione',sum.n.prep,'non ancora pubblicate')}${kpi('Preventivate',sum.n.prev+sum.n.mod,sum.n.mod?`${sum.n.mod} modificate dopo la pubblicazione`:'pubblicate',sum.n.mod?'warn':'')}${kpi('Consuntivate',sum.n.cons,sum.da_consuntivare?`${sum.da_consuntivare} finite da consuntivare`:'orario reale confermato',sum.da_consuntivare?'warn':'ok')}${kpi('Ore pubblicate → attuali',`${fmtH(sum.ore_preventivo)} → ${fmtH(sum.ore_attuali)}`,`differenza ${sgnH((sum.min_attuali-sum.min_preventivo)/60)} h (settimane pubblicate)`)}</div>
 <div class="u-card"><div class="r99-f" role="group" aria-label="Filtra le settimane">${FILTERS.map(([k,l])=>`<button type="button" class="ds-btn ${k===f?'':'sec'}" data-r99f="${k}" aria-pressed="${k===f}">${esc(l)}</button>`).join('')}</div>
 <p class="u-note">Pubblicando, il programma conserva la versione pubblicata (preventivo). Dopo puoi modificare e salvare l’orario come sempre (malattie, cambi dell’ultimo momento): la versione pubblicata resta e qui vedi le differenze. A settimana finita apri la settimana e premi <b>Conferma consuntivo</b>: è l’orario reale che il programma usa per lo storico.</p>
 ${hidden?`<p class="u-note" data-r99hidden>${hidden} settimane passate senza turni (prima della prima settimana usata) non sono elencate: le vedi con il filtro «Da fare».</p>`:''}
 <div class="u-scroll" style="max-height:none"><table class="u-tab r99-t"><thead><tr><th>Sett.</th><th>Periodo</th><th>Stato</th><th class="n">Ore<br>pubblicate</th><th class="n">Ore<br>attuali</th><th class="n">Differenza</th><th>Cambi</th><th>Date</th><th></th></tr></thead><tbody>
 ${rows.map(r=>{const d=r.diff;const acts=[];
   if(r.aperta){if(r.finita&&r.ore_preventivo!=null&&r.code!=='cons')acts.push(`<button type="button" class="ds-btn" data-r99cons>Conferma consuntivo</button>`);else if(r.code==='prev'||r.code==='mod')acts.push(`<small>consuntivo dal ${esc(addDays(r.w,7).split('-').reverse().join('/'))}</small>`);}
   else acts.push(`<button type="button" class="ds-btn sec" data-r99go="${r.w}">Apri</button>`);
   if(d&&d.giorni)acts.push(`<button type="button" class="ds-btn link" data-r99d="${r.w}" aria-expanded="${open===r.w}">Differenze</button>`);
   return `<tr data-r99w="${r.w}" class="${r.aperta?'on':''}"><td>${wn(r.w)}</td><td>${esc(wl(r.w))}${r.aperta?' <span class="u-chip acc">aperta</span>':''}</td>
   <td><span class="u-chip ${r.tone}">${esc(r.label)}</span>${r.code==='prep'&&r.validata?' <small>validata</small>':''}${r.consuntivo_superato?' <small>consuntivo da riconfermare</small>':''}${r.finita&&(r.code==='prev'||r.code==='mod')?' <small>da consuntivare</small>':''}</td>
   <td class="n">${r.ore_preventivo==null?'—':fmtH(r.ore_preventivo)}</td><td class="n">${r.code==='dafare'?'—':fmtH(r.ore_attuali)}</td>
   <td class="n">${d?sgnH(d.ore):'—'}</td><td>${d&&d.giorni?`${d.persone} ${d.persone===1?'persona':'persone'}, ${d.giorni} ${d.giorni===1?'giorno':'giorni'}`:(d?'nessuno':'—')}</td>
   <td class="r99-dt">${r.pubblicata_il?`<small>pubblicata</small> ${dt(r.pubblicata_il)}${r.ricostruito?' <small title="Pubblicata prima di questa versione: versione ricostruita dall’archivio">(archivio)</small>':''}`:'—'}${r.ripubblicata_il?`<br><small>ripubblicata</small> ${dt(r.ripubblicata_il)}`:''}${r.consuntivo_il?`<br><small>consuntivo</small> ${dt(r.consuntivo_il)}`:''}</td><td class="r99-a">${acts.join(' ')}</td></tr>${open===r.w?`<tr class="r99-det"><td colspan="9">${diffHtml(r)}</td></tr>`:''}`;}).join('')||'<tr><td colspan="9">Nessuna settimana con questo filtro.</td></tr>'}
 </tbody></table></div></div></div>`;}
const api={KEY,DAYS,canConfirm,romeToday,shiftText,byPerson,minutes,hours,hasShifts,diff,versions,week,summary,yearWeeks,recordPublication,confirmActual,panelHtml,STATES};
root.GOPVResoconto=api;
if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;

// aggancio alla pubblicazione (unica via: v63SetWeekStatus)
// Agganciato il prima possibile, così le altre estensioni (salvataggio desktop) lo avvolgono e il preventivo entra
// nello stesso salvataggio della pubblicazione. Una sola volta: gli altri involucri non copiano il segno __r99.
function hook(){const f=root.v63SetWeekStatus;if(root.__r99hooked)return true;if(typeof f!=='function')return false;root.__r99hooked=true;
 const w=function(status){const r=f.apply(this,arguments);try{if(status==='pubblicata'&&r!==false)recordPublication();}catch(e){console.error(e);}return r;};
 w.__r99=true;root.v63SetWeekStatus=w;return true;}
if(!hook())root.addEventListener?.('load',hook);
setTimeout(hook,0);setTimeout(hook,6000);

const U=root.GOPVUI;
if(U){const ctx=()=>U.ctxFor(U.screens.find(x=>x.id==='res99')||{id:'res99'});
 U.screen({id:'res99',title:'Resoconto settimane',panels:['res99'],
  render:(c,S)=>panelHtml(c,S),
  bind:box=>{box.__r99=box.__r99||{};if(box.__r99on)return;box.__r99on=true;
   box.addEventListener('change',e=>{if(box.dataset.screen!=='res99')return;if(e.target.matches?.('[data-r99y]')){ctx().y=+e.target.value;ctx().open='';U.rerender();}});
   box.addEventListener('click',e=>{if(box.dataset.screen!=='res99')return;const t=e.target;
    const fb=t.closest?.('[data-r99f]');if(fb){ctx().f=fb.dataset.r99f;U.rerender();return;}
    const db=t.closest?.('[data-r99d]');if(db){const c=ctx();c.open=c.open===db.dataset.r99d?'':db.dataset.r99d;U.rerender();return;}
    const gb=t.closest?.('[data-r99go]');if(gb){root.GOPVWeeks?.go?.(gb.dataset.r99go);root.gopvShowResoconto?.();return;}
    if(t.closest?.('[data-r99cons]')){const S=st(),w=S.week_start,r=week(S,w);
     const msg=`Confermare il consuntivo della settimana ${wl(w)}?\n\nL’orario attuale (${fmtH(r.ore_attuali)} ore) diventa l’orario reale della settimana: il programma lo usa per lo storico (rotazioni, domeniche, ore lavorate).`+(r.diff&&r.diff.giorni?`\nDifferenze dalla versione pubblicata: ${r.diff.persone} ${r.diff.persone===1?'persona':'persone'}, ${r.diff.giorni} ${r.diff.giorni===1?'giorno':'giorni'}, ${sgnH(r.diff.ore)} ore.`:'')+'\n\nLa versione pubblicata resta conservata.';
     const fatto=()=>{
     // non setMod: segnerebbe «modificata» una settimana pubblicata. Salvataggio come Valida/Pubblica.
     const res=confirmActual(S);if(!res.ok){root.alert?.(res.msg);return;}try{root._autoBackupDB?.();}catch(_){}U.rerender();root.notify?.('Consuntivo confermato');};
     root.GOPVDialog.ask(msg,{ok:'Conferma il consuntivo'}).then(si=>{if(si&&st()===S&&S.week_start===w)fatto();});}});},
  action:()=>false,sig:(S,c)=>JSON.stringify([c.y,c.f,c.open,S.week_start,S.week_status,S.week_status_by_week,S.entries,S[KEY],Object.keys(S.week_archive||{}).length,(S.status_history||[]).length])});
 root.gopvShowResoconto=function(){let p=document.getElementById('p-res99');const host=document.getElementById('panels');
  if(!p){p=document.createElement('div');p.id='p-res99';p.className='panel';(host||document.body).append(p);}
  document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
  document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;};}
if(!document.getElementById('r99-css')){const s=document.createElement('style');s.id='r99-css';s.textContent=`
.r99 .r99-y select{margin-left:6px;padding:4px 8px}.r99-f{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
.r99-t td,.r99-t th{vertical-align:top}.r99-t tr.on>td{background:#f2f7fd}.r99-t small{color:#56708a}.r99-a{text-align:right}.r99-a .ds-btn{display:block;width:100%;max-width:120px;white-space:normal;margin:0 0 4px auto;line-height:1.2}.r99-t td:nth-child(2){min-width:9em}.r99-t td,.r99-t th{padding:5px 6px;white-space:normal}.r99-t td.n,.r99-t td:first-child{white-space:nowrap}.r99-t td small{display:block}.r99-dt small{display:inline!important}.r99-det td{white-space:normal}.r99-dt{white-space:nowrap}.r99-t thead th{white-space:normal;vertical-align:bottom}
.r99-det>td{background:#fafcfe}.r99-diff{margin:4px 0}`;document.head.appendChild(s);}
})(typeof window!=='undefined'?window:globalThis);
