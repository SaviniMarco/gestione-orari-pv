/* Budget e produttività (UI 90, completata in Fase 7). Quattro schede:
 *  - Settimana: KPI, budget (libro annuale), stima della settimana (FTE da contratti o manuale), consuntivo ufficiale,
 *    tabella per giorno con presenti, ore, ricavi, produttività e assenze (tutte le colonne della vista classica);
 *  - Ingressi e obiettivi: confronto per fascia di un giorno (fonte unica GOPV86UI.slotTable, la stessa della vista giorno
 *    e del calcolo Colab), grafico, ingressi modificabili con incolla da Excel, eventi per data;
 *  - Obiettivi giornalieri: scenario vendite/traffico (calcolo v69 esistente, window.v69Calc) e applicazione agli obiettivi per fascia;
 *  - Archivio annuale ed Excel: sezione annuale esistente.
 * Scritture: stessi percorsi della pagina 86 e della vista classica (nessuna formula duplicata):
 *  budget/consuntivo → data-week-field (libro annuale); ricavi per giorno, ingressi, FTE stimato → _prod85Input;
 *  incolla → _curvaPaste; obiettivi giornalieri → v69WfmSet / v69WfmGlobalSet / v69ApplyTarget / v69ApplyAllTargets.
 * Presidio minimo: uno solo, in Regole e presidi (D-21).
 */
(function(root){
'use strict';
const U=root.GOPVUI,W=root.GOPVWeek;if(!U||!W)return;
const {DAYS,DAY_LONG,esc,fmt,sgn}=U;
let ctx=null;
const safe=(f,d=0)=>{try{const v=f();return Number.isFinite(v)?v:d;}catch(_){return d;}};
const A=()=>root.GOPV86;
const with85=f=>typeof root._prod85With==='function'?root._prod85With(f):f();
const hh=m=>String(Math.floor(m/60)).padStart(2,'0');

function weekBook(D){try{return A().week(A().book(D.produttivita),D.week_start)||{};}catch(_){return {};}}
function numInput(attrs,val,label,w=96,kind='decimal'){return `<input type="text" inputmode="decimal" class="num" ${attrs} value="${val==null||val===''?'':esc(root.GOPV85?root.GOPV85.format(val,kind==='money'?0:2).replace(/,00$/,''):val)}" aria-label="${esc(label)}" style="width:${w}px">`;}
const minStore=()=>typeof root._prod85Min==='function'?root._prod85Min():3;

/** Ore per tipo dalla griglia, stesse funzioni della vista classica (oreGG/tipoOre). */
function absences(D){const t=typeof root.tipoOre==='function'?root.tipoOre:null,h=typeof root.oreGG==='function'?root.oreGG:null;
 return DAYS.map(g=>{const out={nr:0,fp:0,fest:0};if(!t||!h)return out;for(const e of D.entries?.[g]||[]){const k=t(e),v=safe(()=>h(e));
  if(k==='malattia'||k==='assenza')out.nr+=v;else if(k==='ferie'||k==='permesso')out.fp+=v;else if(k==='festivita')out.fest+=v;}return out;});}

/** Riassume i controlli chiavi ("LUN apertura 0/1") per giorno: «LUN–DOM apertura e chiusura: 0 su 1 richieste». */
function keysText(list){const by={};for(const t of list){const [g,k,n]=t.split(' ');(by[n+'|'+k]??=[]).push(g);}
 const parts=Object.entries(by).map(([key,days])=>{const [n,k]=key.split('|'),[have,need]=n.split('/');return {days,k,have,need};});
 const merged={};for(const p of parts){const id=p.days.join(',')+'|'+p.have+'/'+p.need;(merged[id]??={...p,ks:[]}).ks.push(p.k);}
 return Object.values(merged).map(p=>`${p.days.length===7?'tutti i giorni':p.days.join(', ')}, ${p.ks.join(' e ')}: ${p.have} persone con le chiavi su ${p.need} richieste`).join(' · ');}

/** Cifre della settimana (budget, ore, €/h per giorno): fonte unica per la pagina e per la stampa «Produttività». */
function weekFigures(D,m){const g=D.produttivita?.giorni||[];
 const avail=safe(()=>root.calcOreDispo()),estH=safe(()=>root.calcOreDispoConsuntivo());const sales=g.reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0),cons=g.reduce((a,x)=>a+U.num(x?.ricavi_cons,'itMoney'),0);
 const ab=absences(D),tot=ab.reduce((a,x)=>({nr:a.nr+x.nr,fp:a.fp+x.fp,fest:a.fest+x.fest}),{nr:0,fp:0,fest:0});
 const obd=with85(()=>DAYS.map((_,i)=>safe(()=>root.calcOreBdgGiorno(i),U.num(g[i]?.ore_bdg))));
 const rows=DAYS.map((d,i)=>{const t=m.dayTotals[i],ob=obd[i],rs=U.num(g[i]?.ricavi_bdg,'itMoney'),rc=U.num(g[i]?.ricavi_cons,'itMoney');
  return {d,i,t,ob,rs,rc,ab:ab[i],pp:t.hours?rs/t.hours:0,pb:ob?rs/ob:0,pc:t.hours&&rc?rc/t.hours:0};});
 // Consuntivo confrontato con i soli giorni in cui è inserito (un consuntivo parziale non è un calo dei ricavi).
 const cd=rows.filter(x=>x.rc>0),consB=cd.reduce((a,x)=>a+x.rs,0),consH=cd.reduce((a,x)=>a+x.t.hours,0);
 const obT=rows.reduce((a,x)=>a+x.ob,0),target=avail?sales/avail:0,plan=m.planned?sales/m.planned:0,prodC=consH&&cons?cons/consH:0,maxP=Math.max(1,...rows.map(x=>Math.max(x.pp,x.pb)),target);
 return {avail,estH,sales,cons,tot,rows,cd,consB,consH,obT,target,plan,prodC,maxP};}

function tabWeek(D,m){const pr=D.produttivita||{},g=pr.giorni||[],r=weekBook(D),legacy=r.budget?null:{fte:pr.fte_bdg,vacation:pr.ferie_ore_sett,sales:g.reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0)||null,overtime:pr.strao_bdg},b=r.budget||legacy||{},act=r.actual||{},s=D.week_start,ft=A()?.fullTimeHours?A().fullTimeHours(D):40;
 const {avail,estH,sales,cons,tot,rows,cd,consB,obT,target,plan,prodC,maxP}=weekFigures(D,m);
 const field=(sect,k,lab,unit)=>`<label class="u-field"><span>${lab}</span><span class="u-switch">${numInput(`data-week-field="${sect}.${k}" data-week="${esc(s)}"`,(sect==='budget'?b:act)[k],lab,110,k==='sales'?'money':'decimal')}<span class="u-muted">${unit}</span></span><small>${esc(r.source?.[sect]?.[k]?.source||((sect==='budget'?b:act)[k]!=null?(sect==='budget'&&legacy?'dalla settimana (non ancora nel libro annuale)':'memorizzato'):'da compilare'))}</small></label>`;
 const auto=pr._fteConsMode85==='db'||pr.fte_cons==null||pr._fteConsMode85==null&&pr.fte_cons===0,fteEst=safe(()=>root._prod86FteEstimate(pr)),fteDb=safe(()=>root._fteConsPresidioAttivo());
 const risk=with85(()=>{try{return root.GOPV86UI?.riskSummary?root.GOPV86UI.riskSummary():null;}catch(_){return null;}});
 // UX ciclo 2 (16/12, come 3.3): senza FTE a budget le «ore budget» non esistono: «—», non 0,0 con Δ = tutte le ore.
 const noOb=!(U.num(b.fte??pr.fte_bdg)>0)&&!(obT>0);
 const fb=with85(()=>{try{return typeof root._prod85Feedback==='function'?root._prod85Feedback():'';}catch(_){return '';}});
 return `<div class="u-kpis">
  ${U.kpi('Ricavi budget',sales?fmt(sales)+' €':'—',cons?`consuntivo ${fmt(cons)} €${cd.length<7?` su ${cd.length} giorni`:''}${consB?` (<b class="${cons>=consB?'ok':'bad'}">${sgn((cons/consB-1)*100,1)}%</b> vs budget ${cd.length<7?'degli stessi giorni':''})`:''}`:'consuntivo non inserito',sales?'':'na')}
  ${U.num(b.fte??pr.fte_bdg)>0?U.kpi('Ore disponibili',U.ore(avail)+' h',`${fmt(U.num(b.fte??pr.fte_bdg),2)} FTE budget × ${U.ore(ft)} h − ferie + straordinari`):U.kpi('Ore disponibili','—',`Inserisci gli FTE a budget per calcolare la copertura prevista · <button class="ds-btn link" ${U.go('gopvOpenCalendar',[{view:'settimana',tab:'budget'}])}>inseriscili nel Calendario annuale</button>`,'na')}
  ${U.kpi('Ore pianificate',U.ore(m.planned)+' h',obT?`${U.oreSgn(m.planned-obT)} h rispetto al budget dei giorni`:'')}
  ${U.kpi('Produttività budget',target?fmt(target,1)+' €/h':'—','ricavi budget ÷ ore disponibili',target?'':'na')}
  ${(()=>{const pv=U.provisional(m.planned,m.due,sales);return U.kpi('Produttività pianificata'+(pv.incomplete&&plan?' <small>(a orario completo, provvisoria)</small>':''),plan?pv.value:'—',(plan&&target&&!pv.incomplete?`<b class="${plan>=target?'ok':'bad'}">${sgn(plan-target,1)} €/h</b> rispetto al budget`:pv.incomplete&&plan?'ricavi budget ÷ ore dovute':'ricavi budget ÷ ore pianificate')+(plan&&pv.incomplete?'<br>'+pv.note:''),plan&&!pv.incomplete?'':'na');})()}
  ${U.kpi('Produttività consuntiva',prodC?fmt(prodC,1)+' €/h':'—',prodC&&target?`<b class="${prodC>=target?'ok':'bad'}">${sgn(prodC-target,1)} €/h</b> rispetto al budget`:`ricavi consuntivo ÷ ore pianificate${cd.length&&cd.length<7?` (${cd.length} giorni)`:''}`,prodC?'':'na')}
 </div>
 ${fb||risk?.keyRisk?.length?`<div class="u-alert warn" role="status" id="u-prod-warn">${risk?.keyRisk?.length?`<b>Chiavi:</b> ${esc(keysText(risk.keyRisk))}. `:''}${esc(fb||'')}</div>`:''}
 <div class="u-card"><h2>Per giorno</h2><div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-prod-days"><thead><tr><th>Giorno</th><th class="n" title="Persone con un turno di lavoro">Persone</th><th class="n" title="Ore budget distribuite sugli ingressi">Ore budget</th><th class="n">Ore pian.</th><th class="n">Δ ore</th><th class="n">Ricavi budget €</th><th class="n">Ricavi consuntivo €</th><th class="n">€/h budget</th><th class="n">€/h pian.</th><th class="n" title="Ricavi consuntivo ÷ ore pianificate">€/h cons.</th><th class="n" title="Malattia e assenze non retribuite">Ass. NR h</th><th class="n">Ferie+perm. h</th></tr></thead><tbody>
  ${rows.map(x=>`<tr data-key="${'d|'+x.d}"><td>${DAY_LONG[x.i]}${x.t.closed?' <small class="u-muted">chiuso</small>':''}${x.ab.fest?` <small class="u-muted" title="Festività pagate">fest. ${U.ore(x.ab.fest)} h</small>`:''}</td><td class="n">${x.t.people||''}</td><td class="n">${noOb?'<span class="u-muted" title="FTE a budget non inseriti">—</span>':U.hm(x.ob)}</td><td class="n">${U.hm(x.t.hours)}</td><td class="n ${!noOb&&Math.abs(x.t.hours-x.ob)>.5?(x.t.hours>x.ob?'warn':'bad'):''}">${noOb?'—':U.hmSgn(x.t.hours-x.ob)}</td><td class="n" title="Budget dal Calendario annuale">${x.rs?fmt(x.rs):'—'}</td><td class="n">${numInput(`data-prod-field="ricavi_cons" data-prod-day="${x.i}"`,x.rc||'',`Ricavi consuntivo ${DAY_LONG[x.i]}`,100,'money')}</td><td class="n">${x.pb?fmt(x.pb,1):'—'}</td><td class="n ${x.pp&&x.pb&&x.pp<x.pb?'bad':''}">${x.pp?fmt(x.pp,1):'—'}</td><td class="n ${x.pc&&x.pb&&x.pc<x.pb?'bad':''}">${x.pc?fmt(x.pc,1):'—'}</td><td class="n">${x.ab.nr?U.hm(x.ab.nr):''}</td><td class="n">${x.ab.fp?U.hm(x.ab.fp):''}</td></tr>`).join('')}</tbody>
  <tfoot><tr><th>Settimana</th><td class="n"></td><td class="n">${noOb?'—':U.hm(obT)}</td><td class="n">${U.hm(m.planned)}</td><td class="n">${noOb?'—':U.hmSgn(m.planned-obT)}</td><td class="n"><b>${fmt(sales)}</b></td><td class="n">${cons?fmt(cons):'—'}</td><td class="n">${target?fmt(target,1):'—'}</td>${(()=>{const pv=U.provisional(m.planned,m.due,sales);return `<td class="n"${plan&&pv.incomplete?' title="A orario completo: ricavi budget ÷ ore dovute"':''}>${plan?(pv.incomplete&&pv.est?'≈ '+fmt(pv.est,1):fmt(plan,1)):'—'}</td>`;})()}<td class="n" title="Sui giorni con consuntivo">${prodC?fmt(prodC,1):'—'}</td><td class="n">${U.hm(tot.nr)}</td><td class="n">${U.hm(tot.fp)}</td></tr></tfoot></table></div>
  ${tot.fest?`<p class="u-note">Festività pagate nella settimana: <b>${U.ore(tot.fest)} h</b>.</p>`:''}
  <h3>Produttività pianificata per giorno</h3><div class="u-bars" aria-hidden="true">${rows.map(x=>`<div class="b"><span>${x.pp?fmt(x.pp,0):'—'}</span><i class="${x.pp&&x.pb&&x.pp<x.pb?'low':''}" style="height:${(x.pp/maxP*100).toFixed(1)}%"></i>${x.d}</div>`).join('')}</div>
  <p class="u-note">Barre arancioni: giorni con produttività pianificata sotto quella di budget (troppe ore rispetto ai ricavi). I ricavi per giorno si distribuiscono sugli ingressi quando il budget settimanale è nel libro annuale.</p></div>
 <div class="u-cols3"><div class="u-card" data-ux02="budget"><h2>Budget della settimana</h2><dl class="u-dl">${A()?A().fields.budget.map(k=>`<dt>${esc(A().names[k])}</dt><dd>${b[k]==null?'<span class="u-muted">non inserito</span>':fmt(b[k],k==='sales'?0:2)}</dd>`).join(''):''}</dl>
  <p class="u-note"><button class="ds-btn sec" ${U.go('gopvOpenCalendar',[{view:'settimana',tab:'budget'}])}>Modifica nel Calendario annuale</button></p>
  <p class="u-note">Ore disponibili <b>${U.ore(avail)} h</b> · minimo di presidio <b>${fmt(minStore())}</b> persone per fascia · <button class="ds-btn link" ${U.go('gopvOpenRules',['presidio'])}>modifica in Regole e presidi</button></p></div>
 <div class="u-card" id="u-prod-est"><h2>Stima della settimana</h2>
  <div class="u-rule"><div><b>FTE stimato</b><small>${act.fte!=null?'Il consuntivo ufficiale ha un FTE: la stima usa quello.':auto?`Automatico dai contratti delle persone di presidio attive (${fmt(fteDb,2)} FTE).`:`Valore manuale. Dai contratti: ${fmt(fteDb,2)} FTE.`}</small></div><div class="ctl">${numInput('data-prod-field="fte_cons"',auto?fteDb:fteEst,'FTE stimato',70)}<button class="ds-btn sec" data-u="fteauto" ${auto?'disabled':''} title="Calcola dai contratti delle persone di presidio attive">Da contratti</button></div></div>
  <div class="u-rule"><div><b>Ore effettive stimate</b><small>FTE × ${U.ore(ft)} h − ferie, permessi e assenze della settimana</small></div><div class="ctl"><b id="u-prod-esth">${U.ore(estH)} h</b></div></div>
  <p class="u-note">La stima alimenta la colonna «Stima» del confronto per fascia. Non modifica il budget.</p></div>
 <div class="u-card"><h2>Consuntivo ufficiale</h2><div class="u-form">${A()?A().fields.actual.map(k=>field('actual',k,A().names[k],k==='sales'?'€':k==='fte'?'FTE':'h')).join(''):''}</div>
  <p class="u-note">Produttività ufficiale: <b>${act.sales!=null&&act.hours>0?fmt(act.sales/act.hours,1)+' €/h':'—'}</b>. Le ore dell’orario non alimentano il consuntivo ufficiale.</p></div></div>`;}

/** Grafico SVG della giornata: barre ingressi, linee obiettivo, minimo e pianificati. */
function chart(rows){if(!rows.length)return '';const W0=1000,H=180,pad=26,bw=(W0-pad*2)/rows.length;
 const maxI=Math.max(1,...rows.map(r=>r.ingress||0)),maxP=Math.max(1,...rows.map(r=>Math.max(r.goal,r.planned,r.minimum)));
 const y=v=>H-pad-(Math.min(v,maxP)/maxP)*(H-pad*2),x=i=>pad+bw*i+bw/2,line=(k,c,dash='')=>`<polyline fill="none" stroke="${c}" stroke-width="2" ${dash?`stroke-dasharray="${dash}"`:''} points="${rows.map((r,i)=>`${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(' ')}"/>`;
 return `<figure class="u-chart" id="u-prod-chart"><svg viewBox="0 0 ${W0} ${H}" role="img" aria-label="Ingressi, obiettivo, minimo e pianificati per fascia">
  ${rows.map((r,i)=>{const hI=((r.ingress||0)/maxI)*(H-pad*2);return `<rect x="${(pad+bw*i+3).toFixed(1)}" y="${(H-pad-hI).toFixed(1)}" width="${(bw-6).toFixed(1)}" height="${hI.toFixed(1)}" fill="${r.moneyTime?'#F6C76B':'#D6E1EC'}"><title>${r.from}: ${fmt(r.ingress)} ingressi</title></rect><text x="${x(i).toFixed(1)}" y="${H-8}" font-size="10" text-anchor="middle" fill="#5B6B7C">${r.from.slice(0,2)}</text>`;}).join('')}
  ${line('minimum','#C0392B','4 3')}${line('goal','#3F245D')}${line('planned','#1E8449')}</svg>
  <figcaption><span class="lg" style="background:#D6E1EC"></span>ingressi <span class="lg" style="background:#F6C76B"></span>Money Time <span class="lg" style="background:#3F245D"></span>obiettivo <span class="lg" style="background:#1E8449"></span>pianificati <span class="lg" style="background:#C0392B"></span>minimo</figcaption></figure>`;}

function tabTraffic(D){const pr=D.produttivita||{},day=ctx.day||'*';
 const open=DAYS.map(g=>{try{return root.GOPV86UI?.open?root.GOPV86UI.open(g):null;}catch(_){return null;}});
 const segs=[['*','Settimana'],...DAYS.map(g=>[g,g])];
 const head=`<div class="u-card-tools">${U.seg(segs,day,'data-u="day"')}<span class="u-actions">${day!=='*'?`<button class="ds-btn sec" data-u="event" data-k="${day}" title="Aumento o calo degli ingressi in questa data (promozioni, eventi)">Variazione ingressi del ${day}…</button><button class="ds-btn sec" data-u="calday" data-k="${day}" title="Orario, chiusura e budget di questa data">Orario e budget nel calendario</button><button class="ds-btn sec" ${U.go('gopvShowDay',[day])}>Vedi il ${day} nella pianificazione</button>`:''}<button class="ds-btn link" data-u="restore" title="Elimina le modifiche agli ingressi di questa settimana e torna al profilo mensile">Ripristina profilo ingressi</button></span></div>`;
 if(day!=='*'){const i=DAYS.indexOf(day);if(!open[i])return `<div class="u-card"><h2>Ingressi e obiettivi · ${DAY_LONG[i]}</h2>${head}<p class="u-empty">Negozio chiuso (orari in Regole e presidi o evento di chiusura).</p></div>`;
  let rows=[];try{rows=root.GOPV86UI?.slotTable?root.GOPV86UI.slotTable(day):[];}catch(e){rows=[];}
  const short=rows.filter(r=>r.gap<-.01&&!r.belowMin).length,below=rows.filter(r=>r.belowMin).length;
  return `<div class="u-card"><h2>Ingressi e obiettivi · ${DAY_LONG[i]} <small class="u-muted">${hh(open[i][0])}–${hh(open[i][1])}</small></h2>${head}
  ${root.GOPV100UI?root.GOPV100UI.chartCard(D,ctx):chart(rows)}
  <div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-slots"><thead><tr><th>Fascia</th><th class="n">Ingressi</th><th class="n" title="Minimo di presidio (Regole e presidi)">Minimo</th><th class="n" title="Ore realmente disponibili distribuite sugli ingressi con il limite delle persone presenti">Stimato</th><th class="n" title="Persone inviate a Colab. Vuoto = automatico (stimato arrotondato, mai sotto il minimo); scrivi un numero per fissarlo solo per questa settimana.">Obiettivo</th><th title="auto = si aggiorna da solo; direttore/evento = scritto a mano">Origine</th><th class="n" title="Ore budget distribuite con il limite delle persone disponibili (solo riferimento)">Budget</th><th class="n" title="Presenti pianificati in media nella fascia">Pianificati</th><th class="n" title="Persone disponibili (tetto)">Max</th><th class="n">Scarto</th></tr></thead><tbody>
  ${rows.map(r=>`<tr data-key="${esc(r.key)}" class="${r.belowMin?'bad':r.gap<-.01?'warn':''}"><td>${r.from}–${r.to}${r.moneyTime?` <span class="u-chip warn" title="${esc(r.mt?.why||'Money Time')}">Money Time</span>`:''}</td><td class="n">${numInput(`data-g="${day}" data-ora="${esc(r.hour)}"`,pr.curva_ingressi?.[day]?.[r.hour]??'',`Ingressi ${day} ${r.hour}`,58)}</td><td class="n">${fmt(r.minimum)}</td><td class="n">${fmt(r.estimate,1)}</td><td class="n">${root.GOPV100UI?root.GOPV100UI.targetInput(r):fmt(r.goal)}</td><td>${root.GOPV100UI?root.GOPV100UI.sourceLabel(r):''}</td><td class="n">${r.budget?fmt(r.budget,1):'—'}</td><td class="n">${fmt(r.planned,1)}</td><td class="n">${r.cap}</td><td class="n ${r.gap<-.01?'bad':r.gap>.01?'ok':''}">${r.gap>0?'+':''}${fmt(r.gap,1)}${r.goal>r.cap?` <small title="Obiettivo oltre le persone disponibili">limite ${fmt(r.goal-r.cap,1)}</small>`:''}</td></tr>`).join('')}</tbody></table></div>
  <p class="u-note">${below?`<b class="bad">${below} fasce sotto il minimo.</b> `:''}${short?`${short} fasce sotto l’obiettivo. `:''}L’obiettivo di ogni fascia è lo stesso della vista giorno della pianificazione e del file per Colab. Nella colonna Ingressi si può incollare un blocco copiato da Excel (Ctrl+V). ${rows.some(r=>r.manual)?`<button type="button" class="ds-btn sec" ${U.go('gopv100RestoreAuto',[day])}>Ripristina il calcolo automatico del ${day}</button>`:''}</p></div>`;}
 const hours=[];for(let h=0;h<24;h++){const k=String(h).padStart(2,'0')+':00';if(open.some(o=>o&&o[0]<(h+1)*60&&o[1]>h*60))hours.push([h,k]);}
 const v=ctx.view||'ingressi';let goals={};
 if(v!=='ingressi')try{for(const r of root.GOPV86UI.slotTable('*'))goals[r.key]=r;}catch(_){goals={};}
 const cell=(g,i,h,k)=>{const o=open[i];if(!o||!(o[0]<(h+1)*60&&o[1]>h*60))return '<td class="n u-muted">—</td>';
  if(v==='ingressi'){const raw=pr.curva_ingressi?.[g]?.[k];return `<td class="n">${numInput(`data-g="${g}" data-ora="${k}"`,raw??'',`Ingressi ${g} ${k}`,58)}</td>`;}
  const r=goals[g+'|'+k];if(!r)return '<td class="n u-muted">—</td>';
  return `<td class="n ${r.belowMin?'bad':r.gap<-.05?'warn':''}" title="Pianificati ${fmt(r.planned,1)} · obiettivo ${fmt(r.goal)} · minimo ${fmt(r.minimum)}">${fmt(r.planned,1)} / ${fmt(r.goal)}</td>`;};
 return `${root.GOPV100UI?root.GOPV100UI.chartCard(D,ctx):''}<div class="u-card"><h2>Ingressi e obiettivi <span class="u-actions">${U.seg([['ingressi','Ingressi (modificabili)'],['obiettivo','Pianificati / obiettivo']],v,'data-u="view"')}</span></h2>${head}
 <div class="u-scroll" style="max-height:calc(100vh - 360px)"><table class="u-tab" id="u-traffic"><thead><tr><th>Ora</th>${DAYS.map((g,i)=>`<th class="n">${g}${open[i]?`<br><small class="u-muted">${hh(open[i][0])}–${hh(open[i][1])}</small>`:'<br><small class="u-muted">chiuso</small>'}</th>`).join('')}</tr></thead><tbody>
 ${hours.map(([h,k])=>`<tr data-key="${'h|'+k}"><td>${k.slice(0,2)}</td>${DAYS.map((g,i)=>cell(g,i,h,k)).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="u-note">${v==='ingressi'?'Ingressi orari della settimana (dal profilo mensile; le modifiche valgono solo per questa settimana). Si può incollare un blocco copiato da Excel partendo da qualsiasi cella (Ctrl+V). Servono a distribuire le ore budget e gli obiettivi.':'Ogni cella: presenti pianificati / obiettivo della fascia. Rosso: sotto il minimo; arancio: sotto l’obiettivo. Scegli un giorno in alto per il confronto completo.'}</p></div>`;}

function tabTargets(D){if(typeof root.v69Calc!=='function')return '<p class="u-empty">Calcolo degli obiettivi non disponibile.</p>';
 const calc=root.v69Calc(),c=root.v69Config?root.v69Config():{},cal=D.wfm_v69?.calibration||{},pr=D.produttivita||{},cost=U.num(c.avg_hour_cost),marg=U.num(c.gross_margin_pct);
 const inp=(g,k,v,lab,w=64)=>`<input type="text" inputmode="decimal" class="num" data-v69="${g}" data-k="${k}" value="${v?esc(fmt(v,0)):''}" aria-label="${esc(lab)}" style="width:${w}px">`;
 const glob=(k,lab,ph)=>`<label class="u-field"><span>${lab}</span><input type="text" inputmode="decimal" class="num" data-v69g="${k}" value="${U.num(c[k])?esc(fmt(U.num(c[k]),0)):''}" placeholder="${esc(ph)}" aria-label="${esc(lab)}" style="width:110px"></label>`;
 const lab={promo_pct:'Promo %',traffic_pct:'Traffico %',tourism_pct:'Turismo %',event_pct:'Evento %'};
 return `<div class="u-card" id="u-targets"><h2>Obiettivi giornalieri</h2>
 <p class="u-note">Ore raccomandate = vendite della fonte scelta ÷ produttività target, corrette da promozioni, traffico, turismo ed eventi. È un confronto: gli obiettivi per fascia li decide la curva degli ingressi (decisione 19/12). Per un giorno con più clienti del solito (es. 24 dicembre) usa il Calendario annuale › giorno: «Ingressi rispetto al solito» o il presidio desiderato.</p>
 <div class="u-form u-form3">${glob('target_productivity','Produttività target €/h',U.num(pr.prod_bdg)?fmt(U.num(pr.prod_bdg),0)+' (budget)':'da compilare')}${glob('avg_hour_cost','Costo medio lavoro €/h','facoltativo')}${glob('gross_margin_pct','Margine lordo %','facoltativo')}</div>
 <div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-targets-days"><thead><tr><th>Giorno</th><th>Fonte vendite</th><th class="n">Previsione €</th><th title="Variazioni percentuali sullo scenario di vendita (da −80 a +200)">Correzioni % <small class="u-muted">promo · traffico · turismo · evento</small></th><th class="n">Vendite scenario €</th><th class="n">Ore raccomandate</th><th class="n" title="Ore pianificate e scarto rispetto alle raccomandate">Pianificate</th>${cost?'<th class="n">Costo lavoro €</th>':''}${cost&&marg?'<th class="n">Contributo €</th>':''}<th></th></tr></thead><tbody>
 ${DAYS.map((g,i)=>{const x=calc[g],d=x.cfg||{};return `<tr data-key="${'t|'+g}"><td>${DAY_LONG[i]}${cal[g]?` <small class="u-muted" title="${esc(cal[g].at)}">applicato</small>`:''}</td>
  <td><select data-v69="${g}" data-k="source" aria-label="Fonte vendite ${DAY_LONG[i]}">${[['budget','Budget'],['storico','Storico 8 sett.'],['manuale','Manuale']].map(([k,l])=>`<option value="${k}" ${(d.source||'budget')===k?'selected':''}>${l}</option>`).join('')}</select><br><small class="u-muted" title="Media dei ricavi consuntivi delle ultime 8 settimane">budget ${x.budget?fmt(x.budget):'—'} · storico ${x.historical?fmt(x.historical):'—'}${x.source===({budget:'Budget',storico:'Storico 8 settimane',manuale:'Forecast manuale'})[d.source||'budget']?'':`<br><b class="warn">usata: ${esc(x.source)}</b>`}</small></td>
  <td class="n">${inp(g,'sales_forecast',U.num(d.sales_forecast),'Previsione manuale '+DAY_LONG[i],76)}</td>
  <td class="u-nowrap">${Object.keys(lab).map(k=>inp(g,k,U.num(d[k]),lab[k]+' '+DAY_LONG[i],40)).join(' ')}</td>
  <td class="n">${fmt(x.scenario)}<br><small class="u-muted">${fmt(x.factor*100)}%</small></td><td class="n"><b>${U.ore(x.recommended)} h</b><br><small class="u-muted">min ${U.ore(x.hard)} h</small></td><td class="n">${U.ore(x.planned)} h<br><small class="${x.delta<-2?'bad':x.delta<-.25?'warn':'ok'}">${U.oreSgn(x.delta)} h</small></td>
  ${cost?`<td class="n">${fmt(x.labour)}</td>`:''}${cost&&marg?`<td class="n">${x.contribution==null?'—':fmt(x.contribution)}</td>`:''}
  <td class="u-nowrap"><button class="ds-btn link" data-u="day" data-tab="traffic" data-k="${g}" title="Confronto per fascia del ${DAY_LONG[i]}">Fasce</button></td></tr>`;}).join('')}</tbody></table></div></div>`;}

function render(c,D){ctx=c;const tab=c.tab||'week';const m=W.model(D);
 const tabs=[['week','Settimana'],['traffic','Ingressi e obiettivi'],['targets','Obiettivi giornalieri'],['archive','Archivio annuale ed Excel']];
 return `<div class="u-page">${U.head({title:'Budget e produttività',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · tempo pieno ${fmt(A()?.fullTimeHours?A().fullTimeHours(D):40)} h`,
  actions:''})}
 <div class="u-tabs" role="tablist">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-u="tab" data-k="${k}">${l}</button>`).join('')}</div>
 <div class="u-err" id="u-prod-msg" role="status"></div>
 ${tab==='week'?tabWeek(D,m):tab==='traffic'?tabTraffic(D):tab==='targets'?tabTargets(D):(root.GOPVMaster?root.GOPVMaster.linkHtml('budget, ingressi e produttività'):root.GOPVAnnuale?root.GOPVAnnuale.panelHtml(ctx.xly||+String(D.week_start||new Date().toISOString()).slice(0,4)):'')+'<p class="u-note">Sotto: riepilogo annuale, calendario commerciale e il vecchio modello Excel della sola produttività (resta per i file già compilati).</p>'}</div>`;}

// La scheda Archivio mostra sotto l'intestazione la sezione annuale esistente (#prod85-content, vista «archive»), con lo stile del design system.
function layout(box){const p=box?.parentElement;if(!p)return;const legacy=(ctx.tab||'week')==='archive';
 if(p.classList.contains('ui90-legacy')!==legacy)p.classList.toggle('ui90-legacy',legacy);
 if(legacy&&p.dataset.view87!=='archive'){if(root.GOPV86UI?.setView)root.GOPV86UI.setView('archive');else p.dataset.view87='archive';}}
function bind(box){layout(box);root.GOPVMaster?.delegate(box,()=>new Date().getFullYear(),()=>{});root.GOPVAnnuale?.delegate(box,()=>ctx.xly||+String(U.state().week_start||new Date().toISOString()).slice(0,4),y=>{ctx.xly=y;U.rerender();});if(box.__u90prod)return;box.__u90prod=true;
 const msg=t=>{const m=document.getElementById('u-prod-msg');if(m)m.textContent=t||'';};
 const send=(el,commit)=>{if(typeof root._prod85Input!=='function')return;root._prod85Input(el,true,commit);msg(el.getAttribute('aria-invalid')==='true'?(el.title||'Valore non valido: ultimo valore valido conservato.'):'');};
 const n=(v,kind)=>{const t=String(v??'').trim();if(t==='')return null;return root.GOPV86?.numeric?root.GOPV86.numeric(t,kind):Number(t);};
 box.addEventListener('input',e=>{const t=e.target;if(t.dataset.prodField||t.dataset.ora)send(t,false);});
 // Incolla da Excel: stesso percorso della vista classica (_curvaPaste: tutto o niente, valori controllati).
 box.addEventListener('paste',e=>{const t=e.target;if(t.dataset?.ora&&t.dataset.g&&typeof root._curvaPaste==='function'){root._curvaPaste(e,t.dataset.g,t.dataset.ora);setTimeout(U.rerender,0);}});
 box.addEventListener('change',e=>{const t=e.target;
  if(root.GOPV100UI?.onChange(e))return;
  if(t.dataset.prodField||t.dataset.ora){send(t,true);U.rerender();}
  else if(t.dataset.weekField)setTimeout(U.rerender,0);
  else if(t.dataset.v69){const k=t.dataset.k,v=k==='source'?t.value:n(t.value,k==='sales_forecast'?'itMoney':'decimal');
   if(k!=='source'&&v!==null&&!Number.isFinite(v)){t.setAttribute('aria-invalid','true');msg('Numero non valido: valore non salvato.');return;}
   if(k!=='source'&&(k==='sales_forecast'?v<0:(v<-80||v>200))){t.setAttribute('aria-invalid','true');msg(k==='sales_forecast'?'La previsione non può essere negativa.':'Le variazioni vanno da −80% a +200%.');return;}
   t.removeAttribute('aria-invalid');msg('');root.v69WfmSet(t.dataset.v69,k,v??0);U.rerender();}
  else if(t.dataset.v69g){const v=n(t.value,'decimal');
   if(v!==null&&(!Number.isFinite(v)||v<0)){t.setAttribute('aria-invalid','true');msg('Numero non valido: valore non salvato.');return;}
   t.removeAttribute('aria-invalid');msg('');root.v69WfmGlobalSet(t.dataset.v69g,v??0);U.rerender();}});}
function action(a,b){if(root.GOPV100UI?.action(a,b,ctx))return;if(a==='tab'){ctx.tab=b.dataset.k;U.rerender();layout(document.querySelector('#p-prod>.ui90'));return;}
 if(a==='view'){ctx.view=b.dataset.k;U.rerender();return;}
 if(a==='day'){ctx.day=b.dataset.k;if(b.dataset.tab)ctx.tab=b.dataset.tab;U.rerender();return;}
 if(a==='calday'){const s=U.state().week_start,i=DAYS.indexOf(b.dataset.k);if(s&&i>=0&&root.GOPVCal)root.gopvOpenCalendar?.({view:'mese',date:root.GOPVCal.add(s,i)});return;}
 if(a==='event'){root.GOPV86UI?.editEvent?.(b.dataset.k);return;}
 if(a==='restore'){root.GOPV86UI?.restoreProfile?.();U.rerender();return;}
 if(a==='fteauto'){U.commit(D=>{D.produttivita._fteConsMode85='db';D.produttivita.fte_cons=root._fteConsPresidioAttivo();});return;}
 // D-387 (Marco 19/12): niente più «Applica» (produttività → obiettivi per fascia): gli obiettivi li decide la curva degli ingressi.
 }
// Apertura diretta di una scheda (da Regole e presidi, palette, Home): gopvOpenProd('traffic','SAB').
root.GOPVProduttivita={weekFigures};
root.gopvOpenProd=function(tab,day){const c=U.ctxFor({id:'productivity'});if(tab)c.tab=tab;if(day)c.day=day;root.v68ShowDemand?.('prod');U.rerender();layout(document.querySelector('#p-prod>.ui90'));};
// Eccezioni per data (chiusure, aperture straordinarie): si impostano dal giorno, nella scheda Ingressi e obiettivi.
// UX-02: chiusure e aperture straordinarie di una data si impostano nel Calendario annuale.
root.gopvOpenProdEvents=function(day){const s=U.state()?.week_start,i=DAYS.indexOf(day);root.gopvOpenCalendar?root.gopvOpenCalendar({view:'mese',date:s&&i>=0&&root.GOPVCal?root.GOPVCal.add(s,i):s}):root.gopvOpenProd('traffic',DAYS.includes(day)?day:DAYS[0]);};
U.screen({id:'productivity',title:'Budget e produttività',panels:['prod'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.produttivita,D.entries,D.turni_db,D.scheduler_cfg,D.ore_full_time,D.wfm_v69,c.tab,c.view,c.day,c.c100,D.curve_snapshots_v100,c.xly])});
})(typeof window!=='undefined'?window:globalThis);
