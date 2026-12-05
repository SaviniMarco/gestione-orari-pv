/* Budget e produttività (UI 90). Tre schede: Settimana (budget, pianificato, consuntivo per giorno),
 * Ingressi e fabbisogno (curva oraria, fabbisogno teorico vs presenti pianificati), Archivio annuale ed Excel.
 * Scritture: stessi percorsi della pagina 86 (fonte unica, nessuna formula duplicata):
 *  - budget/consuntivo settimanali → campi data-week-field (libro annuale GOPV86, gestiti da productivity-ui86.js);
 *  - ricavi per giorno e ingressi orari → _prod85Input (stesse validazioni, conferma dei valori fuori scala).
 * Calcoli: ore disponibili = calcOreDispo(); ore budget del giorno = _prod85 (distribuzione sugli ingressi);
 * ore pianificate = GOPVHours; fabbisogno orario = GOPVWeek.demand().
 */
(function(root){
'use strict';
const U=root.GOPVUI,W=root.GOPVWeek;if(!U||!W)return;
const {DAYS,DAY_LONG,esc,fmt,sgn}=U;
let ctx=null;
const safe=(f,d=0)=>{try{const v=f();return Number.isFinite(v)?v:d;}catch(_){return d;}};
const A=()=>root.GOPV86;

function weekBook(D){try{return A().week(A().book(D.produttivita),D.week_start)||{};}catch(_){return {};}}
function numInput(attrs,val,label,w=96,kind='decimal'){return `<input type="text" inputmode="decimal" class="num" ${attrs} value="${val==null||val===''?'':esc(root.GOPV85?root.GOPV85.format(val,kind==='money'?0:2).replace(/,00$/,''):val)}" aria-label="${esc(label)}" style="width:${w}px">`;}

function tabWeek(D,m){const pr=D.produttivita||{},g=pr.giorni||[],r=weekBook(D),legacy=r.budget?null:{fte:pr.fte_bdg,vacation:pr.ferie_ore_sett,sales:g.reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0)||null,overtime:pr.strao_bdg},b=r.budget||legacy||{},act=r.actual||{},s=D.week_start,ft=A()?.fullTimeHours?A().fullTimeHours(D):40;
 const avail=safe(()=>root.calcOreDispo());const sales=g.reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0),cons=g.reduce((a,x)=>a+U.num(x?.ricavi_cons,'itMoney'),0);
 const rows=DAYS.map((d,i)=>{const t=m.dayTotals[i],ob=U.num(g[i]?.ore_bdg),rs=U.num(g[i]?.ricavi_bdg,'itMoney'),rc=U.num(g[i]?.ricavi_cons,'itMoney');
  return {d,i,t,ob,rs,rc,pp:t.hours?rs/t.hours:0,pb:ob?rs/ob:0};});
 const target=avail?sales/avail:0,plan=m.planned?sales/m.planned:0,maxP=Math.max(1,...rows.map(x=>Math.max(x.pp,x.pb)),target);
 const field=(sect,k,lab,unit)=>`<label class="u-field"><span>${lab}</span><span class="u-switch">${numInput(`data-week-field="${sect}.${k}" data-week="${esc(s)}"`,(sect==='budget'?b:act)[k],lab,110,k==='sales'?'money':'decimal')}<span class="u-muted">${unit}</span></span><small>${esc(r.source?.[sect]?.[k]?.source||((sect==='budget'?b:act)[k]!=null?(sect==='budget'&&legacy?'dalla settimana (non ancora nel libro annuale)':'memorizzato'):'da compilare'))}</small></label>`;
 return `<div class="u-kpis">
  ${U.kpi('Ricavi budget',sales?fmt(sales)+' €':'—',cons?`consuntivo ${fmt(cons)} € (${sgn((cons/sales-1)*100,1)}%)`:'consuntivo non inserito',sales?'':'na')}
  ${U.kpi('Ore disponibili',fmt(avail,1)+' h',`${fmt(U.num(b.fte??pr.fte_bdg),2)} FTE × ${fmt(ft)} h − ferie + straord.`)}
  ${U.kpi('Ore pianificate',fmt(m.planned,1)+' h',avail?`${sgn(m.planned-avail)} h rispetto alle disponibili`:'')}
  ${U.kpi('Produttività budget',target?fmt(target,1)+' €/h':'—','ricavi ÷ ore disponibili',target?'':'na')}
  ${U.kpi('Produttività pianificata',plan?fmt(plan,1)+' €/h':'—',plan&&target?`<b class="${plan>=target?'ok':'bad'}">${sgn(plan-target,1)} €/h</b> rispetto al budget`:'ricavi ÷ ore pianificate',plan?'':'na')}
 </div>
 <div class="u-cols"><div class="u-card"><h2>Per giorno</h2><div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-prod-days"><thead><tr><th>Giorno</th><th class="n">Ricavi budget €</th><th class="n" title="Ore budget distribuite sugli ingressi">Ore budget</th><th class="n">Ore pianificate</th><th class="n">Δ ore</th><th class="n">€/h budget</th><th class="n">€/h pianificata</th><th class="n">Ricavi consuntivo €</th></tr></thead><tbody>
  ${rows.map(x=>`<tr data-key="${'d|'+x.d}"><td>${DAY_LONG[x.i]}${x.t.closed?' <small class="u-muted">chiuso</small>':''}</td><td class="n">${numInput(`data-prod-field="ricavi_bdg" data-prod-day="${x.i}"`,x.rs||'',`Ricavi budget ${DAY_LONG[x.i]}`,100,'money')}</td><td class="n">${fmt(x.ob,1)}</td><td class="n">${fmt(x.t.hours,1)}</td><td class="n ${Math.abs(x.t.hours-x.ob)>.5?(x.t.hours>x.ob?'warn':'bad'):''}">${sgn(x.t.hours-x.ob)}</td><td class="n">${x.pb?fmt(x.pb,1):'—'}</td><td class="n ${x.pp&&x.pb&&x.pp<x.pb?'bad':''}">${x.pp?fmt(x.pp,1):'—'}</td><td class="n">${numInput(`data-prod-field="ricavi_cons" data-prod-day="${x.i}"`,x.rc||'',`Ricavi consuntivo ${DAY_LONG[x.i]}`,100,'money')}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th>Settimana</th><td class="n"><b>${fmt(sales)}</b></td><td class="n">${fmt(rows.reduce((a,x)=>a+x.ob,0),1)}</td><td class="n">${fmt(m.planned,1)}</td><td class="n">${sgn(m.planned-rows.reduce((a,x)=>a+x.ob,0))}</td><td class="n">${target?fmt(target,1):'—'}</td><td class="n">${plan?fmt(plan,1):'—'}</td><td class="n">${cons?fmt(cons):'—'}</td></tr></tfoot></table></div>
  <h3>Produttività pianificata per giorno</h3><div class="u-bars" aria-hidden="true">${rows.map(x=>`<div class="b"><span>${x.pp?fmt(x.pp,0):'—'}</span><i class="${x.pp&&x.pb&&x.pp<x.pb?'low':''}" style="height:${(x.pp/maxP*100).toFixed(1)}%"></i>${x.d}</div>`).join('')}</div>
  <p class="u-note">Barre arancioni: giorni con produttività pianificata sotto quella di budget (troppe ore rispetto ai ricavi). I ricavi per giorno si distribuiscono sugli ingressi quando il budget settimanale è nel libro annuale.</p></div>
 <div><div class="u-card"><h2>Budget della settimana</h2><div class="u-form">${A()?A().fields.budget.map(k=>field('budget',k,A().names[k],k==='sales'?'€':k==='fte'?'FTE':'h')).join(''):''}</div>
  <div class="u-rule"><div><b>Presidio minimo per la stima</b><small>Persone minime per fascia usate per distribuire le ore budget.</small></div><div class="ctl">${numInput('data-prod-field="presidio_min"',pr.presidio_min,'Presidio minimo per la stima',64)}</div></div></div>
 <div class="u-card"><h2>Consuntivo ufficiale</h2><div class="u-form">${A()?A().fields.actual.map(k=>field('actual',k,A().names[k],k==='sales'?'€':k==='fte'?'FTE':'h')).join(''):''}</div>
  <p class="u-note">Produttività ufficiale: <b>${act.sales!=null&&act.hours>0?fmt(act.sales/act.hours,1)+' €/h':'—'}</b>. Le ore dell’orario non alimentano il consuntivo ufficiale.</p></div></div></div>`;}

function tabTraffic(D,m){const pr=D.produttivita||{},dem=W.demand(D);const cfg=root.GOPVWeekAudit?.effectiveConfig?root.GOPVWeekAudit.effectiveConfig(D):D.scheduler_cfg||{};
 const open=DAYS.map(g=>{try{return root.GOPV86UI?.open?root.GOPV86UI.open(g):null;}catch(_){return null;}});
 const hours=[];for(let h=0;h<24;h++){const k=String(h).padStart(2,'0')+':00';if(open.some(o=>o&&o[0]<(h+1)*60&&o[1]>h*60))hours.push([h,k]);}
 const cov=DAYS.map(g=>{try{return root.GOPVWeekAudit.forState(D).coverage(g);}catch(_){return null;}});
 const have=(i,h)=>{const c=cov[i];if(!c)return null;const ss=c.slots.filter(s=>s.t>=h*60&&s.t<(h+1)*60);return ss.length?Math.min(...ss.map(s=>s.have)):null;};
 const v=ctx.view||'ingressi';
 const cell=(g,i,h,k)=>{const o=open[i];if(!o||!(o[0]<(h+1)*60&&o[1]>h*60))return '<td class="n u-muted">—</td>';
  if(v==='ingressi'){const raw=pr.curva_ingressi?.[g]?.[k];return `<td class="n">${numInput(`data-g="${g}" data-ora="${k}"`,raw??'',`Ingressi ${g} ${k}`,58)}</td>`;}
  const need=dem?.theoretical?.[g+'|'+k],hv=have(i,h);const short=need!=null&&hv!=null&&need-hv>.05;
  return `<td class="n ${short?'warn':''}" title="Presenti ${hv??'—'} · fabbisogno teorico ${need==null?'—':fmt(need,1)} · stimato copribile ${dem?.estimated?.[g+'|'+k]==null?'—':fmt(dem.estimated[g+'|'+k],1)}">${hv??'—'} / ${need==null?'—':fmt(need,1)}</td>`;};
 return `<div class="u-card"><h2>Ingressi e fabbisogno orario <span class="u-actions">${U.seg([['ingressi','Ingressi (modificabili)'],['fabbisogno','Presenti / fabbisogno']],v,'data-u="view"')}</span></h2>
 <div class="u-chips" style="margin-bottom:8px">${DAYS.map((g,i)=>`<button class="ds-btn sec" data-u="event" data-k="${g}" title="Chiusura, apertura straordinaria o variazione degli ingressi per questa data">${g}${open[i]?'':' · chiuso'}</button>`).join('')}<button class="ds-btn link" data-u="restore">Ripristina profilo ingressi</button></div>
 <div class="u-scroll" style="max-height:calc(100vh - 330px)"><table class="u-tab" id="u-traffic"><thead><tr><th>Ora</th>${DAYS.map((g,i)=>`<th class="n">${g}${open[i]?`<br><small class="u-muted">${String(Math.floor(open[i][0]/60)).padStart(2,'0')}–${String(Math.floor(open[i][1]/60)).padStart(2,'0')}</small>`:''}</th>`).join('')}</tr></thead><tbody>
 ${hours.map(([h,k])=>`<tr data-key="${'h|'+k}"><td>${k.slice(0,2)}</td>${DAYS.map((g,i)=>cell(g,i,h,k)).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="u-note">${v==='ingressi'?'Ingressi orari della settimana (dal profilo mensile; le modifiche valgono solo per questa settimana). Servono a distribuire le ore budget e il fabbisogno.':'Ogni cella: presenti pianificati che contano nel presidio / fabbisogno teorico (ore budget distribuite sugli ingressi, senza limite di persone). In arancio le ore con fabbisogno superiore ai presenti: è una mancanza, il presidio pianificato non viene mai gonfiato oltre i presenti.'}</p></div>`;}

function render(c,D){ctx=c;const tab=c.tab||'week';const m=W.model(D);
 return `<div class="u-page">${U.head({title:'Budget e produttività',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · tempo pieno ${fmt(A()?.fullTimeHours?A().fullTimeHours(D):40)} h`,
  actions:`<button class="ds-btn sec" ${U.go('v68ShowDemand',['rules'])}>Minimi di presidio e reparti</button><button class="ds-btn" ${U.go('v68ShowPeople',['ferie'])} title="Passo successivo: ferie, permessi e richieste della settimana">Assenze e richieste <span aria-hidden="true">→</span></button>${U.classicLink()}`})}
 <div class="u-tabs" role="tablist">${[['week','Settimana'],['traffic','Ingressi e fabbisogno'],['archive','Archivio annuale ed Excel']].map(([k,l])=>`<button role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-u="tab" data-k="${k}">${l}</button>`).join('')}</div>
 <div class="u-err" id="u-prod-msg" role="status"></div>
 ${tab==='week'?tabWeek(D,m):tab==='traffic'?tabTraffic(D,m):'<p class="u-note">Riepilogo annuale, calendario commerciale, importazione ed esportazione Excel (stessi dati del libro annuale).</p>'}</div>`;}

// La scheda Archivio mostra sotto l'intestazione la sezione annuale esistente (#prod85-content, vista «archive»), con lo stile del design system.
function layout(box){const p=box.parentElement;if(!p)return;const legacy=(ctx.tab||'week')==='archive';
 if(p.classList.contains('ui90-legacy')!==legacy)p.classList.toggle('ui90-legacy',legacy);
 if(legacy&&p.dataset.view87!=='archive'){if(root.GOPV86UI?.setView)root.GOPV86UI.setView('archive');else p.dataset.view87='archive';}}
function bind(box){layout(box);if(box.__u90prod)return;box.__u90prod=true;
 const send=(el,commit)=>{if(typeof root._prod85Input!=='function')return;root._prod85Input(el,true,commit);const msg=document.getElementById('u-prod-msg');if(msg)msg.textContent=el.getAttribute('aria-invalid')==='true'?(el.title||'Valore non valido: ultimo valore valido conservato.'):'';};
 box.addEventListener('input',e=>{const t=e.target;if(t.dataset.prodField||t.dataset.ora)send(t,false);});
 box.addEventListener('change',e=>{const t=e.target;if(t.dataset.prodField||t.dataset.ora){send(t,true);U.rerender();}else if(t.dataset.weekField)setTimeout(U.rerender,0);});}
function action(a,b){if(a==='tab'){ctx.tab=b.dataset.k;U.rerender();layout(document.querySelector('#p-prod>.ui90'));return;}
 if(a==='view'){ctx.view=b.dataset.k;U.rerender();return;}
 if(a==='event'){root.GOPV86UI?.editEvent?.(b.dataset.k);return;}
 if(a==='restore'){root.GOPV86UI?.restoreProfile?.();U.rerender();}}
U.screen({id:'productivity',title:'Budget e produttività',panels:['prod'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.produttivita,D.entries,D.turni_db,D.scheduler_cfg,D.ore_full_time,c.tab,c.view])});
// Uscendo dalla schermata con la vista classica o tornando alla nuova, la classe di supporto viene tolta.
})(typeof window!=='undefined'?window:globalThis);
