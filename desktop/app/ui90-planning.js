/* Pianificazione turni (UI 90): griglia settimanale (concept A) + vista giorno con presidi e copertura (concept B).
 * Modifica rapida da tastiera: una cella = persona × giorno; si scrive «9-13 15-20», «ferie», «mal», «R», «A».
 * Invio conferma e scende, Tab passa al giorno dopo, Esc annulla, frecce per muoversi, Canc svuota.
 * Tutte le modifiche passano da GOPVUI.commit (annulla/ripeti, salvataggio, stato settimana «modificata»).
 */
(function(root){
'use strict';
const U=root.GOPVUI,W=root.GOPVWeek;if(!U||!W)return;
const {DAYS,DAY_LONG,esc,fmt,sgn}=U;
const DS=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
let ctx=null; // contesto della schermata (modalità, giorno, cella in modifica, errore)
const ui=()=>ctx.ui=ctx.ui||{mode:'week',day:'LUN'};
const toMin=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):null;};
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

function stdFor(D,name,g){const t=D.turni_db?.[name]?.turni||{};const out={};for(const k of Object.keys(t))if(t[k]?.[g]?.e1)out[k]=t[k][g];return out;}
function prodInfo(D,m){const pr=D.produttivita||{},sales=(pr.giorni||[]).reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0);return {sales,prod:m.planned&&sales?sales/m.planned:0,target:U.num(pr.prod_bdg)};}

function header(D,m,mode){const st=U.status(D),blocking=root.GOPVHome?root.GOPVHome.current(D).blocking:m.audit.errors.length,p=prodInfo(D,m);
 const d=m.planned-m.due;
 return U.head({title:'Pianificazione turni',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · ${U.pill(st)}`,
  actions:`${U.seg([['week','Settimana'],['day','Giorno']],mode,'data-u="mode"')}
   <span class="u-sep"></span><button class="ds-btn sec icon" data-u="undo" title="Annulla (Ctrl+Z)" aria-label="Annulla">↶</button><button class="ds-btn sec icon" data-u="redo" title="Ripeti (Ctrl+Y)" aria-label="Ripeti">↷</button>
   <button class="ds-btn sec" ${U.go('v68ShowFinal',['colab'])}>Genera con Colab</button><button class="ds-btn" ${U.go('v68ShowFinal',['controls'])}>Verifica e pubblica <span aria-hidden="true">→</span></button>`})+
 `<div class="u-kpis">${U.kpi('Ore pianificate',fmt(m.planned,1)+' h',`dovute ${fmt(m.due,1)} h · <b class="${Math.abs(d)>.25?(d>0?'warn':'bad'):'ok'}">${sgn(d)} h</b>`)}
  ${U.kpi('Produttività pianificata',p.prod?fmt(p.prod,1)+' €/h':'—',p.target?`target ${fmt(p.target,1)} €/h`+(p.prod&&p.prod<p.target?' · <b class="bad">sotto</b>':''):'target non impostato',p.prod?'':'na')}
  ${U.kpi('Presidio minimo',m.presidioH>0?`<span class="bad">${fmt(m.presidioH,1)} h scoperte</span>`:'<span class="ok">coperto</span>',m.dayTotals.filter(x=>x.presidioH>0).map(x=>x.g).join(' · ')||'in tutti i giorni aperti')}
  ${U.kpi('Persone in turno',`${m.people.filter(p=>p.planned>0).length} / ${m.people.length}`,`${m.people.reduce((a,p)=>a+p.absDays,0)} giorni di assenza`)}
  ${U.kpi('Criticità bloccanti',blocking?`<span class="bad">${blocking}</span>`:'<span class="ok">0</span>',blocking?`<button class="ds-btn link" ${U.go('v68ShowFinal',['controls'])}>vedi elenco →</button>`:'pronta per la verifica')}</div>`;}

// ---------- Vista settimana ----------
function cellHtml(D,p,g,i,edit){const c=p.days[g],key=p.name+'|'+g;
 if(edit&&edit.name===p.name&&edit.g===g)return `<td class="c ed" data-key="${esc(key)}"><input class="u-cell-in" data-key="ed" aria-label="Turno di ${esc(p.name)} ${DAY_LONG[i]}" value="${esc(edit.value??W.editText(c.row))}" autocomplete="off" spellcheck="false">${ctx.err?`<div class="u-cell-err" role="alert" id="u-err">${esc(ctx.err)}</div>`:''}</td>`;
 const iss=p.issues.filter(x=>String(x.key||'').includes('|'+g));
 return `<td class="c k-${c.kind}${iss.length?' iss':''}" tabindex="-1" data-cell="${esc(key)}" data-key="${esc(key)}" title="${esc(iss.map(x=>x.message).join('\n')||'Clicca o premi Invio per modificare')}">${c.kind==='off'?'<span class="off">riposo</span>':c.kind==='abs'?`<span class="abs">${esc(c.text)}</span>`:esc(c.text)}${iss.length?'<i class="dot" aria-label="criticità">!</i>':''}</td>`;}
function weekView(D,m){const edit=ctx.edit;const tot=m.dayTotals;
 const rows=m.groups.map(gr=>{const ps=m.people.filter(p=>p.group===gr);
  return `<tr class="grp"><th colspan="10">${esc(gr)} <small>${ps.length} ${ps.length===1?'persona':'persone'} · ${fmt(ps.reduce((a,p)=>a+p.planned,0),1)} h</small></th></tr>`+
  ps.map(p=>`<tr data-person="${esc(p.name)}" data-key="${esc('r|'+p.name)}"><th class="nm" scope="row"><button class="u-name" ${U.go('gopvOpenPerson',[p.name])} title="Apri la scheda di ${esc(p.name)}">${esc(p.name)}</button><small>${fmt(p.contract,Number.isInteger(p.contract)?0:2)} h contratto${p.matricola?'':' · <b class="bad">senza matricola</b>'}</small></th>
   ${DAYS.map((g,i)=>cellHtml(D,p,g,i,edit)).join('')}<td class="n">${fmt(p.planned,1)}</td><td class="n ${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}" title="Ore pianificate meno ore dovute (${fmt(p.due,1)} h, al netto di assenze)">${sgn(p.delta)}</td></tr>`).join('');}).join('');
 return `<div class="u-card u-gridwrap"><table class="u-grid" id="u-week"><colgroup><col class="nm">${DAYS.map(()=>"<col>").join("")}<col class="t"><col class="d"></colgroup><thead><tr><th class="nm">Persona</th>${DAYS.map((g,i)=>{const d=U.dayDate(D,i),t=tot[i];
   return `<th class="${t.closed?'closed':''}"><button class="u-dayh" data-u="day" data-k="${g}" title="Apri la vista giorno di ${DAY_LONG[i]}: presidi e copertura per fascia">${DS[i]} ${d?d.getDate():''}</button><small>${t.closed?'chiuso':`${t.open}–${t.close}`}</small>${t.closed?'':`<span class="tot">${fmt(t.hours,0)} h · ${t.people} p. ${t.presidioH>0?`<button class="u-flag" data-u="day" data-k="${g}" title="Ore sotto il presidio minimo: apri il giorno">⚠ ${fmt(t.presidioH,1)} h</button>`:'<span class="ok" title="Presidio minimo coperto">✓</span>'}</span>`}</th>`;}).join('')}<th class="n">Ore</th><th class="n" title="Ore pianificate meno ore dovute">Δ</th></tr></thead>
  <tbody>${rows||'<tr><td colspan="10" class="u-empty">Nessun dipendente. <button class="ds-btn link" '+U.go('v68ShowPeople',['db'])+'>Inserisci i dipendenti →</button></td></tr>'}</tbody>
  <tfoot><tr><th class="nm">Totale settimana</th>${tot.map(t=>`<td class="n">${fmt(t.hours,1)}${t.abs?` <small title="assenze">· ${t.abs} ass.</small>`:''}</td>`).join('')}<td class="n"><b>${fmt(m.planned,1)}</b></td><td class="n">${sgn(m.planned-m.due)}</td></tr></tfoot></table></div>
 <p class="u-hint">Clicca una cella (o Invio) e scrivi <kbd>9-13 15-20</kbd>, <kbd>ferie</kbd>, <kbd>mal</kbd>, <kbd>perm</kbd>, <kbd>R</kbd> per riposo o il codice turno <kbd>A</kbd>/<kbd>B</kbd>/<kbd>C</kbd>. Invio conferma, Tab passa al giorno dopo, Esc annulla, Canc svuota.</p>`;}

// ---------- Vista giorno ----------
function dayView(D,m,g){const i=DAYS.indexOf(g),t=m.dayTotals[i],cov=W.dayCoverage(D,g,W.demand(D));
 const chips=`<div class="u-days" role="tablist">${DAYS.map((x,j)=>{const tt=m.dayTotals[j];return `<button role="tab" aria-selected="${x===g}" class="${x===g?'on':''}" data-u="day" data-k="${x}"><b>${DS[j]} ${U.dayDate(D,j)?.getDate?.()||''}</b><small>${tt.closed?'chiuso':fmt(tt.hours,1)+' h'}</small>${tt.presidioH>0?'<i class="bad" aria-label="presidio scoperto">⚠</i>':tt.closed?'':'<i class="ok" aria-label="coperto">✓</i>'}</button>`;}).join('')}</div>`;
 if(!cov)return chips+`<div class="u-card"><p class="u-empty">${DAY_LONG[i]}: negozio chiuso. <button class="ds-btn link" ${U.go('v68ShowDemand',['rules'])}>Orari di apertura →</button></p></div>`;
 const a=Math.min(cov.open,...m.people.flatMap(p=>GOPVHours.segments(p.days[g].row||{}).map(s=>s.from))),b=Math.max(cov.close,...m.people.flatMap(p=>GOPVHours.segments(p.days[g].row||{}).map(s=>s.to)));
 const span=Math.max(60,b-a),pct=x=>((x-a)/span*100).toFixed(3)+'%',w=(x,y)=>((y-x)/span*100).toFixed(3)+'%';
 const hours=[];for(let h=Math.ceil(a/60)*60;h<=b;h+=60)hours.push(h);
 const axis=`<div class="u-axis">${hours.map(h=>`<span style="left:${pct(h)}">${h/60}</span>`).join('')}</div>`;
 const openBand=`<div class="u-openband" style="left:${pct(cov.open)};width:${w(cov.open,cov.close)}"></div>`;
 const edit=ctx.edit;
 const working=m.people.filter(p=>p.days[g].kind!=='off'||(edit&&edit.name===p.name&&edit.g===g));
 const resting=m.people.filter(p=>!working.includes(p));
 const row=p=>{const c=p.days[g],segs=GOPVHours.segments(c.row||{}),ed=edit&&edit.name===p.name&&edit.g===g;
  const nt=String(c.row?.note||'').trim(),dp=c.row&&c.row.dept&&c.row.dept!==p.group?c.row.dept:'';
  return `<div class="u-tl" data-key="${esc('tl|'+p.name)}"><div class="nm"><b>${esc(p.name)}</b><small title="${esc(p.group)}">${fmt(c.hours,1)} h${dp?` · <span class="warn" title="Reparto del giorno diverso dal principale">${esc(dp)}</span>`:''}${nt?` · <span title="${esc(nt)}">nota</span>`:''}</small>${c.row?`<button type="button" class="ds-btn link u-info" data-u="info" data-k="${esc(p.name+'|'+g)}" title="Nota e reparto del giorno di ${esc(p.name)}" aria-label="Nota e reparto del giorno di ${esc(p.name)}">✎</button>`:''}</div>
  <div class="tr" data-cell="${esc(p.name+'|'+g)}" tabindex="-1" title="Clicca per modificare">${openBand}${hours.map(h=>`<i class="tick" style="left:${pct(h)}"></i>`).join('')}
  ${ed?`<div class="u-tl-ed" data-key="ed-wrap"><input class="u-cell-in" data-key="ed" aria-label="Turno di ${esc(p.name)} ${DAY_LONG[i]}" value="${esc(edit.value??W.editText(c.row))}" autocomplete="off" spellcheck="false">${ctx.err?`<span class="u-cell-err" role="alert" id="u-err">${esc(ctx.err)}</span>`:''}</div>`:
   c.kind==='abs'?`<span class="u-absbar">${esc(c.text)}</span>`:segs.map(s=>`<span class="u-bar" style="left:${pct(s.from)};width:${w(s.from,s.to)}">${hhmm(s.from)}–${hhmm(s.to)}</span>`).join('')}</div></div>`;};
 const maxV=Math.max(1,...cov.slots.map(s=>Math.max(s.have,s.required,s.need||0,s.target||0)));
 const bars=cov.slots.map(s=>{const hgt=v=>(v/maxV*100).toFixed(1)+'%';const cls=s.short?'bad':s.shortage>.05?'warn':'ok';
  return `<div class="u-cs ${cls}" style="left:${pct(s.t)};width:${w(s.t,s.t+cov.gran)}" title="${s.time}–${s.until}: presenti ${s.have}, minimo ${s.required}${s.need!=null?', obiettivo '+fmt(s.need,1):''}${s.target!=null?', target '+s.target:''}"><span class="hv" style="height:${hgt(s.have)}"></span><span class="rq" style="bottom:${hgt(s.required)}"></span>${s.need!=null?`<span class="nd" style="bottom:${hgt(s.need)}"></span>`:''}</div>`;}).join('');
 const byHour=[];for(let h=Math.floor(cov.open/60)*60;h<cov.close;h+=60){const ss=cov.slots.filter(s=>s.t>=h&&s.t<h+60);if(!ss.length)continue;
  byHour.push({h,have:Math.min(...ss.map(s=>s.have)),present:Math.max(...ss.map(s=>s.present)),req:Math.max(...ss.map(s=>s.required)),need:ss[0].need,est:ss[0].est,short:ss.some(s=>s.short)});}
 const issues=(m.issues||[]).filter(x=>x.day===g||String(x.key||'').includes('|'+g));
 const short=cov.slots.filter(s=>s.short).length;
 return chips+`<div class="u-day">
 <div class="u-card u-gantt"><div class="u-gh"><h2>${DAY_LONG[i]} ${U.dayDate(D,i)?.toLocaleDateString('it-IT',{day:'numeric',month:'long'})||''}</h2><span class="u-muted">apertura ${hhmm(cov.open)}–${hhmm(cov.close)} · ${working.filter(p=>p.days[g].hours>0).length} persone · ${fmt(t.hours,1)} h</span><span class="u-actions"><button class="ds-btn sec" ${U.go('apriNuovaRichiesta',[null,null,null,'vincolo_pianif',null,true])} title="Indisponibilità o vincolo di una persona per la pianificazione">+ Vincolo</button><button class="ds-btn sec" ${U.go('stampaSingoloGiorno',[g])} title="Stampa o salva in PDF il ${DAY_LONG[i]}">Stampa giorno</button></span></div>
  <div class="u-tl head"><div class="nm"></div>${axis}</div>
  <div class="u-tl cov" data-key="cov"><div class="nm"><b>Presidio</b><small><span class="lg hv"></span>presenti <span class="lg rq"></span>minimo <span class="lg nd"></span>obiettivo</small></div><div class="tr cv">${bars}</div></div>
  ${working.map(row).join('')||'<p class="u-empty">Nessun turno in questo giorno.</p>'}
  ${resting.length?`<details class="u-rest"><summary>Senza turno: ${resting.length} ${resting.length===1?'persona':'persone'} (clicca un nome per assegnare un turno)</summary><div class="u-chips">${resting.map(p=>`<button class="ds-btn sec" data-u="edit" data-k="${esc(p.name+'|'+g)}">${esc(p.name)}</button>`).join('')}</div></details>`:''}
 </div>
 <div class="u-side">${infoCard(D,m,g)}
  <div class="u-card"><h2>Copertura del giorno</h2>
   <div class="u-kv"><span>Fasce sotto il minimo</span><b class="${short?'bad':'ok'}">${short?fmt(short*cov.gran/60,2)+' h':'nessuna'}</b>
   <span>Picco di presenti</span><b>${cov.peak}</b>
   <span>Obiettivo non coperto</span><b class="${cov.shortHours>.05?'warn':'ok'}">${cov.shortHours>.05?fmt(cov.shortHours,1)+' h·persona':'nessuno'}</b></div>
   <p class="u-note">Il presidio pianificato conta solo le persone presenti in turno, quindi non supera mai i presenti. L’obiettivo per fascia (lo stesso della pagina Produttività e del calcolo Colab) può superarli: la differenza è segnalata come mancanza, non nascosta.</p></div>
  <div class="u-card"><h2>Fasce orarie</h2><table class="u-tab"><thead><tr><th>Ora</th><th class="n" title="Presenti che contano nel presidio (minimo nell’ora)">Pres.</th><th class="n">Min.</th><th class="n" title="Obiettivo per fascia: stesso valore della pagina Produttività e del calcolo Colab">Obiettivo</th><th class="n" title="Obiettivo meno presenti">Manca</th></tr></thead>
   <tbody>${byHour.map(r=>`<tr class="${r.short?'bad':''}"><td>${String(r.h/60).padStart(2,'0')}</td><td class="n">${r.have}</td><td class="n">${r.req}</td><td class="n">${r.need==null?'—':fmt(r.need,1)}</td><td class="n ${r.need!=null&&r.need-r.have>.05?'warn':''}">${r.need==null?'—':r.need-r.have>.05?fmt(r.need-r.have,1):'0'}</td></tr>`).join('')}</tbody></table></div>
  <div class="u-card"><h2>Criticità del giorno <span class="ds-pill ${issues.length?'bozza':'validata'}">${issues.length}</span></h2>${issues.slice(0,8).map(x=>`<div class="u-issue"><span class="sev ${x.sev}">${x.sev==='blocca'?'Blocca':'Avviso'}</span><span>${esc(x.message)}</span></div>`).join('')||'<p class="ok">Nessuna criticità.</p>'}${issues.length>8?`<p class="u-muted">… altre ${issues.length-8}</p>`:''}</div>
 </div></div>
 <p class="u-hint">Clicca la barra di una persona per modificare il turno (stesso formato della griglia: <kbd>9-13 15-20</kbd>, <kbd>ferie</kbd>, <kbd>R</kbd>). La barra «Presidio» mostra ogni fascia: verde coperta, rossa sotto il minimo, arancio sotto l’obiettivo.</p>`;}

/** T-160: nota e reparto del giorno di una riga (prima solo nella griglia classica: colonne NOTE e reparto della riga). */
function infoCard(D,m,g){const k=ctx.info;if(!k)return '';const [n,day]=k.split('|');if(day!==g)return '';const p=m.people.find(x=>x.name===n),row=W.rowFor(D,g,n);
 if(!p||!row)return '';const gs=(D.gruppi_presidio||[]).map(x=>x.nome),cur=row.dept||row._grp||p.group||'';
 return `<div class="u-card" data-key="info"><h2>${esc(n)} · ${DAY_LONG[DAYS.indexOf(g)]} <button type="button" class="ds-btn link" data-u="info" data-k="" style="margin-left:auto" aria-label="Chiudi">Chiudi</button></h2>
  <label class="u-field"><span>Reparto del giorno</span><select data-pinfo="dept" aria-label="Reparto del giorno">${(gs.includes(cur)?gs:[cur,...gs]).map(x=>`<option value="${esc(x)}" ${x===cur?'selected':''}>${esc(x)}${x===p.group?' (principale)':''}</option>`).join('')}</select><small>Solo per questo giorno. Il reparto principale si cambia nella scheda della persona.</small></label>
  <label class="u-field"><span>Nota del turno</span><input type="text" data-pinfo="note" value="${esc(row.note||'')}" maxlength="120" autocomplete="off" aria-label="Nota del turno"><small>Visibile in stampa e nel riepilogo.</small></label></div>`;}

function render(c,D){ctx=c;const u=ui();const m=W.model(D);
 if(c.panel&&DAYS.includes(c.panel)&&u.mode==='day')u.day=c.panel;
 return `<div class="u-page u-plan">${header(D,m,u.mode)}${u.mode==='day'?dayView(D,m,u.day):weekView(D,m)}</div>`;}

// ---------- Modifica ----------
function startEdit(name,g,value){ctx.edit={name,g,value};ctx.err='';U.rerender();}
function cancelEdit(){const e=ctx.edit;ctx.edit=null;ctx.err='';U.rerender();focusCell(e?.name,e?.g);}
function save(input,move){const e=ctx.edit;if(!e)return;const D=U.state();
 const parsed=W.parse(input.value,{standard:stdFor(D,e.name,e.g),causali:D.causali});
 if(parsed.error){ctx.err=parsed.error;e.value=input.value;U.rerender();input.setAttribute('aria-invalid','true');return false;}
 ctx.edit=null;ctx.err='';
 const old=W.rowFor(D,e.g,e.name);const before=old?JSON.stringify([W.editText(old),old.causale||'']):'';
 U.commit(D=>{const row=W.writeCell(D,e.name,e.g,parsed);if(row&&parsed.kind==='abs')root._syncEntryToCalendario?.(e.name,e.g,row);});
 void before;
 const next=move&&neighbour(e.name,e.g,move);focusCell(next?.[0]??e.name,next?.[1]??e.g);return true;}
function neighbour(name,g,dir){const D=U.state(),names=W.model(D).people.map(p=>p.name);let r=names.indexOf(name),c=DAYS.indexOf(g);
 if(dir==='right')c=Math.min(6,c+1);else if(dir==='left')c=Math.max(0,c-1);else if(dir==='down')r=Math.min(names.length-1,r+1);else if(dir==='up')r=Math.max(0,r-1);
 if(ui().mode==='day'&&(dir==='right'||dir==='left'))return [name,g];return [names[r],DAYS[c]];}
function focusCell(name,g){if(!name)return;requestAnimationFrame(()=>{const el=document.querySelector(`.ui90 [data-cell="${CSS.escape(name+'|'+g)}"]`);if(el){el.tabIndex=0;el.focus();}});}

function action(a,b){const u=ui();
 if(a==='mode'){u.mode=b.dataset.k;if(u.mode==='day'&&root.v68ShowPlanning&&!DAYS.includes(U.activeId()))root.v68ShowPlanning(u.day);U.rerender();return;}
 if(a==='day'){u.mode='day';u.day=b.dataset.k;ctx.edit=null;if(U.activeId()!==u.day)open(u.day);else U.rerender();return;}
 if(a==='edit'){const [n,g]=b.dataset.k.split('|');startEdit(n,g);return;}
 if(a==='info'){ctx.info=b.dataset.k||'';U.rerender();}}
let internal=false;
function open(g){internal=true;try{root.v68ShowPlanning(g);}finally{internal=false;}}

function bind(box){
 const inp=box.querySelector('input.u-cell-in');if(inp&&document.activeElement!==inp){inp.focus();const v=inp.value;if(ctx.edit&&ctx.edit.value===undefined)inp.select();else inp.setSelectionRange(v.length,v.length);}
 if(box.__u90plan)return;box.__u90plan=true;
 box.addEventListener('change',e=>{const t=e.target;if(box.dataset.screen!=='planning'||!t.dataset?.pinfo||!ctx.info)return;const [n,g]=ctx.info.split('|'),f=t.dataset.pinfo,v=String(t.value||'').trim();
  U.commit(D=>{const r=W.rowFor(D,g,n);if(!r)return;if(f==='note')r.note=v;else if(f==='dept')r.dept=v;});});
 box.addEventListener('click',e=>{if(e.target.closest('input,button,a,summary,select,label'))return;const c=e.target.closest('[data-cell]');if(!c)return;const [n,g]=c.dataset.cell.split('|');startEdit(n,g);});
 box.addEventListener('keydown',e=>{
  if(e.target.matches('input.u-cell-in')){
   if(e.key==='Enter'){e.preventDefault();save(e.target,ui().mode==='day'?'down':'down');}
   else if(e.key==='Tab'){e.preventDefault();save(e.target,e.shiftKey?'left':'right');}
   else if(e.key==='Escape'){e.preventDefault();cancelEdit();}
   return;}
  const c=e.target.closest?.('[data-cell]');if(!c)return;const [n,g]=c.dataset.cell.split('|');
  const mv={ArrowRight:'right',ArrowLeft:'left',ArrowDown:'down',ArrowUp:'up'}[e.key];
  if(mv){e.preventDefault();const x=neighbour(n,g,mv);c.tabIndex=-1;focusCell(x[0],x[1]);return;}
  if(e.key==='Enter'||e.key==='F2'){e.preventDefault();startEdit(n,g);return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();ctx.edit={name:n,g};const f={value:''};save(f,null);return;}
  if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();startEdit(n,g,e.key);}
 });
 // Un aggiornamento esterno non deve chiudere l'editor; uscire con il mouse dalla cella conferma solo se il valore è valido.
 box.addEventListener('focusout',e=>{if(!e.target.matches('input.u-cell-in'))return;setTimeout(()=>{const a=document.activeElement;if(!ctx.edit||a===e.target||box.contains(a)&&a.matches('input.u-cell-in'))return;if(!document.body.contains(e.target))return;
  const D=U.state();const p=W.parse(e.target.value,{standard:stdFor(D,ctx.edit.name,ctx.edit.g),causali:D.causali});if(p.error){ctx.err=p.error;ctx.edit.value=e.target.value;U.rerender();return;}save(e.target,null);},0);});
}

U.screen({id:'planning',title:'Pianificazione turni',panels:DAYS,render,bind,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D._dipOrdine,D.scheduler_cfg,D.gruppi_presidio,D.produttivita,D.ferie_annuali,c.edit,c.err,c.info])});

// Navigazione: dal menu si apre la settimana; da una criticità, dalla Home o da Ctrl+K con un giorno si apre la vista giorno.
function wrap(){const orig=root.v68ShowPlanning;if(typeof orig!=='function'||orig.__u90){if(typeof orig!=='function')setTimeout(wrap,150);return;}
 const f=function(g){const c=U.ctxFor({id:'planning'});c.ui=c.ui||{mode:'week',day:'LUN'};// Riaprire il giorno già attivo (annulla/ripeti, ricostruzione delle schede) non cambia vista.
  if(!internal&&g&&DAYS.includes(g)&&U.activeId()!==g){c.ui.mode=f.__week?'week':'day';c.ui.day=g;}c.edit=null;c.err='';return orig.apply(this,arguments);};
 f.__u90=true;root.v68ShowPlanning=f;
 // buildTabs ricostruisce le schede e riapre quella attiva (anche dopo annulla/ripeti): non è una navigazione dell'utente.
 const bt=root.buildTabs;if(typeof bt==='function'&&!bt.__u90){const w=function(){const was=internal;internal=true;try{return bt.apply(this,arguments);}finally{internal=was;}};w.__u90=true;root.buildTabs=w;}}
root.gopvShowWeek=function(){const c=U.ctxFor({id:'planning'});c.ui={...(c.ui||{}),mode:'week'};c.edit=null;const g=U.activeId();internal=true;try{root.v68ShowPlanning(DAYS.includes(g)?g:(c.ui.day||'LUN'));}finally{internal=false;}U.rerender();};
root.gopvShowDay=function(g){const c=U.ctxFor({id:'planning'});c.ui={...(c.ui||{}),mode:'day',day:g};c.edit=null;open(g);U.rerender();};
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wrap);else wrap();}
root.GOPVPlanning={startEdit,save,model:()=>W.model(U.state())};
})(typeof window!=='undefined'?window:globalThis);
