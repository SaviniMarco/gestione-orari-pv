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
const RU=()=>root.GOPVRepartiUI,RP=()=>root.GOPVReparti,RS=()=>root.GOPVRisorse;
// EV-13: modalità «Organizzazione» — attività operative nella stessa griglia (tag nella cella, barre nella vista giorno)
function actTags(D,row){const R=RS();if(!R||!row?.attivita?.length)return '';return R.rowActivities(row).map(x=>{const d=R.byId(D,x.id);
 return `<span class="att-tag" style="--c:${esc(d?.colore||'#888')}" title="${esc((d?.nome||x.id)+' '+R.hh(x.a)+'–'+R.hh(x.b)+(d&&d.presidio_vendita!==true?' · non conta nel presidio vendita':''))}">${esc(d?.nome||x.id)} ${R.hh(x.a)}–${R.hh(x.b)}</span>`;}).join('');}
// EV-13: «Organizzazione» = la giornata scomposta per impiego (attività o reparto), «Copertura» = come conta nel presidio.
function rowSegs(row){const out=[];for(let i=1;i<=4;i++){const a=toMin(row?.['e'+i]),b=toMin(row?.['u'+i]);if(a!=null&&b!=null&&b>a)out.push({a,b});}return out;}
function orgParts(D,row,name,g){const R=RS(),segs=rowSegs(row);if(!segs.length)return [];const ps=RW?.days?.[g]?.people?.[name]?.segs||[],nat=String(row?.reparto||row?.gruppo||D.turni_db?.[name]?.gruppo_presidio||'').toUpperCase();
 const out=[];for(const s of segs)for(let sl=s.a;sl<s.b;sl+=15){const ro=R?R.slotRole(D,row,sl):{attivita:null};const gp=ps.find(x=>x.a<=sl&&sl<x.b);
  const lab=ro.attivita?ro.nome:(gp?.group||nat||'vendita'),kind=ro.attivita?(ro.vendita?'actv':'act'):'rep',end=Math.min(sl+15,s.b),last=out[out.length-1];
  if(last&&last.b===sl&&last.lab===lab)last.b=end;else out.push({a:sl,b:end,lab,kind,id:ro.attivita});}
 return out;}
function orgHtml(D,row,name,g){const R=RS();return orgParts(D,row,name,g).map(x=>{const d=x.id&&R?R.byId(D,x.id):null;
 return `<span class="org-p org-${x.kind}"${d?` style="--c:${esc(d.colore||'#888')}"`:''}>${hhmm(x.a).replace(':00','')}–${hhmm(x.b).replace(':00','')} ${esc(String(x.lab).toLowerCase().replace(/^./,c=>c.toUpperCase()))}</span>`;}).join('');}
function copHtml(D,row){const R=RS(),segs=rowSegs(row);if(!segs.length)return '';const pd=R?R.personDay(D,row,segs,15):{lavorate:segs.reduce((t,s)=>t+s.b-s.a,0),operative:0,vendita:0};
 if(!R)pd.vendita=pd.lavorate;const h=m=>U.ore(m/60);
 return `<span class="cop-p" title="Ore che contano nel presidio vendita e ore in attività operative">vendita ${h(pd.vendita)} h${pd.operative?` · attività ${h(pd.operative)} h`:''}</span>`;}
let RW=null; // T-280: copertura per reparto della settimana (ricalcolata a ogni disegno: dati, minimi, obiettivi, settimana)
const toMin=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):null;};
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

function stdFor(D,name,g){const t=D.turni_db?.[name]?.turni||{};const out={};for(const k of Object.keys(t))if(t[k]?.[g]?.e1)out[k]=t[k][g];return out;}
function prodInfo(D,m){const pr=D.produttivita||{},sales=(pr.giorni||[]).reduce((a,x)=>a+U.num(x?.ricavi_bdg,'itMoney'),0);return {sales,prod:m.planned&&sales?sales/m.planned:0,target:U.num(pr.prod_bdg)};}

// UX-16: nelle fasi A–C (settimana non generata) i controlli dei turni sono «in attesa», come nel badge del menu e in Home.
let early=null;
function phaseInfo(D){try{const hm=root.GOPVHome?.current?.(D),ph=hm&&root.GOPVWeeks?.phase?.(D,hm);if(ph)return {early:!!ph.early,blocking:ph.early?ph.blockingShown:hm.blocking,codes:new Set((ph.shown||[]).map(x=>x.code))};if(hm)return {early:false,blocking:hm.blocking,codes:null};}catch(_){}return null;}
// Revisione UX/UI 15/12 (blocco B, D-363): intestazione compatta. Riga 1 = 4 fasi; riga 2 = titolo, negozio/settimana/stato
// e le DUE azioni del passo (16/12, D-370: Schermo intero = icona in fondo alla barra comandi, etichette accorciate) (Genera con Colab secondaria, Verifica e pubblica principale); riga 3 = viste e filtri; riga 4 =
// indicatori su una sola riga (dettaglio nel suggerimento). Tutto lo spazio restante va alla griglia (fitGrid).
function kpiT(label,value,detail,tone='',tip){return `<div class="u-kpi t ${tone}" title="${esc(String(tip??detail??'').replace(/<[^>]+>/g,''))}"><span class="l">${label}</span> <span class="v">${value}</span>${detail?` <span class="d">${detail}</span>`:''}</div>`;}
function header(D,m,mode){const st=U.status(D),pi=phaseInfo(D);early=pi&&pi.early?pi.codes:null;const blocking=pi?pi.blocking:m.audit.errors.length,p=prodInfo(D,m);
 const d=m.planned-m.due,u=ui(),pv=U.provisional(m.planned,m.due,p.sales);
 return (root.GOPVFlusso?root.GOPVFlusso.bar(D,'correggi'):'')+U.head({title:'Pianificazione turni',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))} · ${U.phasePill(D)}`,
  actions:`${root.gopvCancellaOrario&&!['validata','pubblicata'].includes(st)&&(m.planned>0||m.people.some(p=>p.absDays>0))?`<button type="button" class="ds-btn sec" data-ux406 ${U.go('gopvCancellaOrario')} title="Togli l’orario di Colab, solo i turni calcolati o tutta la settimana: prima vedi cosa succede, poi puoi annullare">Cancella orario…</button>`:''}<button class="ds-btn sec" ${U.go('v68ShowFinal',['colab'])}>Crea l’orario</button><button class="ds-btn" ${U.go('v68ShowFinal',['controls'])}>Verifica e pubblica <span aria-hidden="true">→</span></button>`})+
 `<div class="u-plan-bar">${U.seg([['week','Settimana'],['day','Giorno']],mode,'data-u="mode"')}${mode==='week'?U.seg([['ora','Orario'],['org','Reparti e attività'],['cop','Copertura']],u.lay||'ora','data-u="lay"'):''}${RU()?'<span class="u-bl">Presidio</span>'+U.seg([['gen','Generale'],['rep','Per reparto']],u.cov==='rep'?'rep':'gen','data-u="cov" aria-label="Presidio"'):''}
  ${RU()?RU().filterBar(D,u):''}${mode==='week'?`${root.GOPVCopia&&!ctx.cp?'<button class="ds-btn sec" data-u="cp-open" title="Copia gli orari da un\'altra settimana nelle celle vuote, con anteprima">Copia…</button>':''}`:''}
  <span class="u-bar-sp"></span><button type="button" class="ds-btn sec u-full-btn sm" data-u="full" aria-pressed="${!!u.full}" aria-label="${u.full?'Esci da schermo intero':'Schermo intero'}" title="${u.full?'Esci da schermo intero (Esc)':'Schermo intero: nasconde menu, fasi e indicatori per vedere più persone (Esc per tornare)'}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${u.full?'<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>':'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'}</svg></button>
</div>`+(root.GOPVRegoleCalcolo?.html(D,true)||'')+
 `<div class="u-kpis t">${kpiT('Ore',U.ore(m.planned)+' h',`di ${U.ore(m.due)} · <b class="${Math.abs(d)>.25?(d>0?'warn':'bad'):'ok'}">${U.oreSgn(d)}</b>`,'',`dovute ${U.ore(m.due)} h · differenza ${U.oreSgn(d)} h`)}
  ${kpiT('In turno',`${m.people.filter(p=>p.planned>0).length} / ${m.people.length}`,`${m.people.reduce((a,p)=>a+p.absDays,0)} gg ass.`,'',`${m.people.reduce((a,p)=>a+p.absDays,0)} giorni di assenza`)}
  ${kpiT('Presidio',m.cover.stato==='ok'?'<span class="ok">✓ coperto</span>':`<span class="${m.cover.stato}">⚠ ${esc(m.cover.parti.length>2?m.cover.breve:m.cover.parti.join(' · '))}</span>`,'','',m.cover.testo)}
  ${kpiT(p.prod&&pv.incomplete?'Produttività a orario completo':'Produttività pianificata',p.prod?pv.value:'—',(p.target?`target ${fmt(p.target,1)} €/h`+(p.prod&&p.prod<p.target&&!pv.incomplete?' · <b class="bad">sotto</b>':''):'')+(p.prod&&pv.incomplete?` <span class="u-prov" data-u-prov="1">${pv.short}</span>`:''),p.prod&&!pv.incomplete?'':'na',p.prod&&pv.incomplete?pv.note:undefined)}
  ${kpiT('Criticità bloccanti',blocking?`<button class="ds-btn link bad" ${U.go('v68ShowFinal',['controls'])}>${blocking} · vedi elenco →</button>`:'<span class="ok">0</span>','')}</div>`;}
/** Altezza della griglia = spazio visibile restante (niente doppia barra di scorrimento della pagina). */
function fitGrid(box){const w=box.querySelector('.u-gridwrap');if(!w)return;const top=w.getBoundingClientRect().top,cmp=box.querySelector('.u-cmp');const h=Math.max(260,Math.floor(innerHeight-top-8-(cmp?cmp.offsetHeight+parseFloat(getComputedStyle(w).marginBottom||0):0)));if(w.style.maxHeight!==h+'px')w.style.maxHeight=h+'px';}

// ---------- Vista settimana ----------
function cellHtml(D,p,g,i,edit){const c=p.days[g],key=p.name+'|'+g;
 if(edit&&edit.name===p.name&&edit.g===g)return `<td class="c ed" data-key="${esc(key)}"><input class="u-cell-in" data-key="ed" aria-label="Turno di ${esc(p.name)} ${DAY_LONG[i]}" value="${esc(edit.value??W.editText(c.row))}" autocomplete="off" spellcheck="false">${ctx.err?`<div class="u-cell-err" role="alert" id="u-err">${esc(ctx.err)}</div>`:''}</td>`;
 const iss=p.issues.filter(x=>String(x.key||'').includes('|'+g)&&(!early||early.has(x.code)));
 // UX ciclo 2 (16/12): nella cella solo l'orario (una riga per fascia). Reparto diverso dal principale = ↔, attività = una riga
 // compatta troncata (es. «◆ Scarico merce 09:00–10:00»),
 // criticità = !; il dettaglio è nel suggerimento della cella (e nella vista giorno / scheda della persona).
 const pp=RW?.days?.[g]?.people?.[p.name],mvT=RW&&RU()?.movedText?RU().movedText(pp):'',acts=actList(D,c.row);
 const lay=ui().lay||'ora',work=c.kind!=='off'&&c.kind!=='abs';
 const tip=[work?p.name+' · '+DAY_LONG[i]+': '+c.text:'',mvT,acts.length?'Attività: '+acts.join(', '):'',...iss.map(x=>'⚠ '+x.message)].filter(Boolean).join('\n')||'Clicca o premi Invio per modificare';
 // D-424: troppi cambi di reparto = lo stesso segno ↔, in rosso; il «!» resta per le altre criticità
 const many=iss.some(x=>x.code==='CAMBI_REPARTO'),bad=iss.some(x=>x.code!=='CAMBI_REPARTO')||(many&&!mvT);
 const mk=lay==='ora'&&work?`${mvT?`<i class="mk mv${many?' molti':''}" aria-hidden="true">↔</i>`:''}`:'';
 return `<td class="c k-${c.kind}${bad?' iss':''}${mvT?' mvd':''}${mk||bad?' segni':''}" tabindex="-1" data-cell="${esc(key)}" data-key="${esc(key)}" title="${esc(tip)}"${mvT||acts.length?` aria-description="${esc([mvT,acts.length?'Attività: '+acts.join(', '):''].filter(Boolean).join('. '))}"`:''}>${c.kind==='off'?(c.row&&c.row.riposo_esplicito?'<span class="off">riposo</span>':'<span class="off" title="Nessun turno e nessun riposo deciso: lo decide Colab o la griglia (R = riposo)">—</span>'):c.kind==='abs'?`<span class="abs">${esc(c.text)}</span>`:segHtml(c.text,'')}${lay==='ora'?(work&&acts.length?`<div class="u-acts">${actTags(D,c.row)}</div>`:''):cellExtra(D,p,g,c)}${mk||bad?`<span class="mks">${mk}${bad?'<i class="dot" aria-label="criticità">!</i>':''}</span>`:''}</td>`;}
function actList(D,row){const R=RS();if(!R||!row?.attivita?.length)return [];return R.rowActivities(row).map(x=>{const d=R.byId(D,x.id);return (d?.nome||x.id)+' '+R.hh(x.a)+'–'+R.hh(x.b);});}
/** UX 15/12: turno spezzato su due righe (una per fascia), il reparto effettivo diverso accanto alla prima fascia.
 *  Il testo della cella (textContent) resta «9–13 15–20» come prima: tra le righe c'è uno spazio vero. */
function segHtml(t,mv){const [main,...rest]=String(t||'').split(' · ');const tok=main.split(' ').filter(Boolean);
 if(tok.length<2&&!mv)return esc(t);const tail=rest.length?' · '+rest.join(' · '):'';
 const at=tok.reduce((b,x,i)=>x.length<tok[b].length?i:b,0);// il reparto va sulla fascia più corta (meno troncamenti)
 return tok.map((x,i)=>`<span class="sg">${esc(x)}${i===at?mv:''}${i===tok.length-1?esc(tail):''}</span>`).join(' ')||esc(t)+mv;}
function cellExtra(D,p,g,c){const l=ui().lay||'ora';if(c.kind==='off'||c.kind==='abs')return '';
 if(l==='org')return `<span class="org">${orgHtml(D,c.row,p.name,g)}</span>`;if(l==='cop')return copHtml(D,c.row);return actTags(D,c.row);}
function shown(D,m,days){const u=ui();if(!RW||!RU())return m.people;const f=RU().effFilter(D,u);if(!f.kind||f.kind==='all')return m.people;
 const keep=new Set(RP().filterPeople(m.people.map(p=>p.name),f,RW.days,RW.audit,D,days));return m.people.filter(p=>keep.has(p.name));}
function weekView(D,m){const edit=ctx.edit;const tot=m.dayTotals;const vis=shown(D,m);
 const rows=m.groups.map(gr=>{const ps=vis.filter(p=>p.group===gr);if(!ps.length&&vis!==m.people)return '';
  return `<tr class="grp"><th colspan="10">${esc(gr)} <small>${ps.length} ${ps.length===1?'persona':'persone'} · ${U.ore(ps.reduce((a,p)=>a+p.planned,0))} h</small></th></tr>`+
  ps.map(p=>`<tr data-person="${esc(p.name)}" data-key="${esc('r|'+p.name)}"><th class="nm" scope="row"><button class="u-name" ${U.go('gopvOpenPerson',[p.name])} title="Apri la scheda di ${esc(p.name)} · ${U.ore(p.contract)} h di contratto">${esc(p.name)}</button><small class="ct">${U.ore(p.contract)} h${p.matricola?'':' · <b class="bad">senza matricola</b>'}</small></th>
   ${DAYS.map((g,i)=>cellHtml(D,p,g,i,edit)).join('')}<td class="n">${U.hm(p.planned)}</td>${p.excl?`<td class="n u-muted" title="Non pianificato da Colab (escluso dalla pianificazione o non disponibile): nessuna ora dovuta">—</td>`:`<td class="n ${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}" title="Ore pianificate meno ore dovute (${U.ore(p.due)} h, al netto di assenze)">${U.hmSgn(p.delta)}</td>`}</tr>`).join('');}).join('');
 return `${ui().cov==='rep'&&RW&&RU()?RU().weekMatrix(D,RW):''}<div class="u-card u-gridwrap"><table class="u-grid" id="u-week"><colgroup><col class="nm" style="width:${nmW(m)}px">${DAYS.map(()=>"<col>").join("")}<col class="t"><col class="d"></colgroup><thead><tr><th class="nm">Persona</th>${DAYS.map((g,i)=>{const d=U.dayDate(D,i),t=tot[i];
   return `<th class="${t.closed?'closed':''}"><button class="u-dayh" data-u="day" data-k="${g}" title="Apri la vista giorno di ${DAY_LONG[i]}: presidi e copertura per fascia${t.closed?'':` · apertura ${t.open}–${t.close}`}">${DS[i]} ${d?d.getDate():''}</button>${t.closed?'<small>chiuso</small>':''}${t.closed?'':`<span class="tot"><span title="${U.ore(t.hours)} h pianificate, ${t.people} persone">${Math.round(t.hours)} h · ${t.people} p.</span> ${t.cover.stato!=='ok'?`<button class="u-flag ${t.cover.stato}" data-u="day" data-k="${g}" title="${esc(t.cover.dettaglio)}" aria-label="${esc(t.cover.testo)}: apri il giorno">⚠${t.cover.n}</button>`:`<span class="ok" title="${esc(t.cover.testo)}">✓</span>`}</span>`}</th>`;}).join('')}<th class="n">Ore</th><th class="n" title="Ore pianificate meno ore dovute">Δ</th></tr></thead>
  <tbody>${rows||(m.people.length?'<tr><td colspan="10" class="u-empty">Nessun dipendente con questo filtro.</td></tr>':'')||'<tr><td colspan="10" class="u-empty">Nessun dipendente. <button class="ds-btn link" '+U.go('v68ShowPeople',['db'])+'>Inserisci i dipendenti →</button></td></tr>'}</tbody>
  <tfoot><tr><th class="nm">Totale settimana</th>${tot.map(t=>`<td class="n">${U.hm(t.hours)}${t.abs?` <small title="assenze">· ${t.abs} ass.</small>`:''}</td>`).join('')}<td class="n"><b>${U.hm(m.planned)}</b></td><td class="n">${U.hmSgn(m.planned-m.due)}</td></tr></tfoot></table></div>${cmpCard(D,m)}
 <p class="u-hint">Clicca una cella (o Invio) e scrivi <kbd>9-13 15-20</kbd>, <kbd>ferie</kbd>, <kbd>mal</kbd>, <kbd>perm</kbd>, <kbd>R</kbd> per riposo o il codice turno <kbd>A</kbd>/<kbd>B</kbd>/<kbd>C</kbd>. Invio conferma, Tab passa al giorno dopo, Esc annulla, Canc svuota.</p>`;}

// ---------- Vista giorno ----------
function dayView(D,m,g){const i=DAYS.indexOf(g),t=m.dayTotals[i],cov=W.dayCoverage(D,g,W.demand(D)),u=ui(),rep=u.cov==='rep'&&RW&&RU(),dc=RW?.days?.[g]||null,vis=shown(D,m,[g]);
 const chips=`<div class="u-days" role="tablist">${DAYS.map((x,j)=>{const tt=m.dayTotals[j];return `<button role="tab" aria-selected="${x===g}" class="${x===g?'on':''}" data-u="day" data-k="${x}"><b>${DS[j]} ${U.dayDate(D,j)?.getDate?.()||''}</b><small>${tt.closed?'chiuso':U.ore(tt.hours)+' h'}</small>${tt.cover.stato!=='ok'&&!tt.closed?`<i class="${tt.cover.stato}" title="${esc(tt.cover.dettaglio)}" aria-label="${esc(tt.cover.testo)}">⚠</i>`:tt.closed?'':'<i class="ok" aria-label="coperto">✓</i>'}</button>`;}).join('')}</div>`;
 if(!cov)return chips+`<div class="u-card"><p class="u-empty">${DAY_LONG[i]}: negozio chiuso. <button class="ds-btn link" ${U.go('v68ShowDemand',['rules'])}>Orari di apertura →</button></p></div>`;
 const a=Math.min(cov.open,...m.people.flatMap(p=>GOPVHours.segments(p.days[g].row||{}).map(s=>s.from))),b=Math.max(cov.close,...m.people.flatMap(p=>GOPVHours.segments(p.days[g].row||{}).map(s=>s.to)));
 const span=Math.max(60,b-a),pct=x=>((x-a)/span*100).toFixed(3)+'%',w=(x,y)=>((y-x)/span*100).toFixed(3)+'%';
 const hours=[];for(let h=Math.ceil(a/60)*60;h<=b;h+=60)hours.push(h);
 const axis=`<div class="u-axis">${hours.map(h=>`<span style="left:${pct(h)}">${h/60}</span>`).join('')}</div>`;
 const openBand=`<div class="u-openband" style="left:${pct(cov.open)};width:${w(cov.open,cov.close)}"></div>`;
 const edit=ctx.edit;
 const working=vis.filter(p=>p.days[g].kind!=='off'||(edit&&edit.name===p.name&&edit.g===g));
 const resting=vis.filter(p=>!working.includes(p));
 // «Chi fa cosa» (Marco 22/12): stesso giorno come elenco leggibile e stampabile; se si modifica un turno torna il grafico
 const SP=root.GOPVStampe,lista=u.dv==='lista'&&!!SP?.chiFaCosa&&!(edit&&edit.g===g);
 const row=p=>{const c=p.days[g],segs=GOPVHours.segments(c.row||{}),ed=edit&&edit.name===p.name&&edit.g===g;
  const nt=String(c.row?.note||'').trim(),pd=dc?.people?.[p.name],mvs=pd?pd.segs.filter(x=>x.moved):[],dp=mvs.length?[...new Set(mvs.map(x=>x.group))].join(', '):'';
  return `<div class="u-tl" data-key="${esc('tl|'+p.name)}"><div class="nm"><b>${esc(p.name)}</b><small title="${esc(p.group)}">${U.ore(c.hours)} h${dp?` · <span class="warn" title="Reparto effettivo diverso dal principale in una parte del turno">→ ${esc(dp)}</span>`:''}${nt?` · <span title="${esc(nt)}">nota</span>`:''}</small>${c.row?`<button type="button" class="ds-btn link u-info" data-u="info" data-k="${esc(p.name+'|'+g)}" title="Nota e reparto del giorno di ${esc(p.name)}" aria-label="Nota e reparto del giorno di ${esc(p.name)}">✎</button>`:''}</div>
  <div class="tr" data-cell="${esc(p.name+'|'+g)}" tabindex="-1" title="Clicca per modificare">${openBand}${hours.map(h=>`<i class="tick" style="left:${pct(h)}"></i>`).join('')}
  ${ed?`<div class="u-tl-ed" data-key="ed-wrap"><input class="u-cell-in" data-key="ed" aria-label="Turno di ${esc(p.name)} ${DAY_LONG[i]}" value="${esc(edit.value??W.editText(c.row))}" autocomplete="off" spellcheck="false">${ctx.err?`<span class="u-cell-err" role="alert" id="u-err">${esc(ctx.err)}</span>`:''}</div>`:
   c.kind==='abs'?`<span class="u-absbar">${esc(c.text)}</span>`:segs.map(s=>`<span class="u-bar" style="left:${pct(s.from)};width:${w(s.from,s.to)}">${hhmm(s.from)}–${hhmm(s.to)}</span>`).join('')+mvs.map(x=>`<span class="u-bar r280-mvbar" style="left:${pct(x.a)};width:${w(x.a,x.b)}" title="${esc(p.name)} ${hhmm(x.a)}–${hhmm(x.b)} in ${esc(x.group)} (reparto principale ${esc(pd.native||'—')})" role="img" aria-label="${esc(p.name)} in ${esc(x.group)} ${hhmm(x.a)}–${hhmm(x.b)}"></span>`).join('')+(RS()?RS().rowActivities(c.row).map(x=>{const d=RS().byId(D,x.id);return `<span class="u-bar att-bar" style="left:${pct(x.a)};width:${w(x.a,x.b)};--c:${esc(d?.colore||'#888')}" title="${esc((d?.nome||x.id)+' '+hhmm(x.a)+'–'+hhmm(x.b)+(d&&d.presidio_vendita!==true?': non conta nel presidio vendita':''))}">${esc(d?.nome||x.id)}</span>`;}).join(''):'')}</div></div>`;};
 const maxV=Math.max(1,...cov.slots.map(s=>Math.max(s.have,s.required,s.need||0,s.target||0)));
 const bars=cov.slots.map(s=>{const hgt=v=>(v/maxV*100).toFixed(1)+'%';const cls=s.short?'bad':s.shortage>.05?'warn':'ok';
  return `<div class="u-cs ${cls}" style="left:${pct(s.t)};width:${w(s.t,s.t+cov.gran)}" title="${s.time}–${s.until}: presenti ${s.have}, minimo ${s.required}${s.need!=null?', obiettivo '+fmt(s.need,1):''}${s.target!=null?', target '+s.target:''}"><span class="hv" style="height:${hgt(s.have)}"></span><span class="rq" style="bottom:${hgt(s.required)}"></span>${s.need!=null?`<span class="nd" style="bottom:${hgt(s.need)}"></span>`:''}</div>`;}).join('');
 // T-280 (punto 6): criterio dichiarato. Presenti = minimo delle fasce di 15 min dell'ora (il momento peggiore);
 // «Manca» = ore-persona mancanti all'obiettivo sommate fascia per fascia: il totale della colonna è quello del riquadro.
 const byHour=[];for(let h=Math.floor(cov.open/60)*60;h<cov.close;h+=60){const ss=cov.slots.filter(s=>s.t>=h&&s.t<h+60);if(!ss.length)continue;
  byHour.push({h,have:Math.min(...ss.map(s=>s.have)),haveMax:Math.max(...ss.map(s=>s.have)),present:Math.max(...ss.map(s=>s.present)),req:Math.max(...ss.map(s=>s.required)),need:ss[0].need,est:ss[0].est,short:ss.some(s=>s.short),miss:ss.reduce((a,s)=>a+s.shortage*cov.gran/60,0)});}
 const issues=(m.issues||[]).filter(x=>x.day===g||String(x.key||'').includes('|'+g));
 const short=cov.slots.filter(s=>s.short).length;
 return chips+`<div class="u-day${rep&&dc?' r280-big':''}" style="--nm-w:${nmW(m)}px">
 <div class="u-card u-gantt"><div class="u-gh"><h2>${DAY_LONG[i]} ${U.dayDate(D,i)?.toLocaleDateString('it-IT',{day:'numeric',month:'long'})||''}</h2><span class="u-muted">apertura ${hhmm(cov.open)}–${hhmm(cov.close)} · ${working.filter(p=>p.days[g].hours>0).length} persone · ${U.ore(t.hours)} h</span><span class="u-actions">${SP?.chiFaCosa?U.seg([['graf','Grafico'],['lista','Chi fa cosa']],lista?'lista':'graf','data-u="dv"'):''}${lista?`<button class="ds-btn" ${U.go('stampaChiFaCosa98',[g])} title="Stampa o salva in PDF l’elenco di ${DAY_LONG[i]}">Stampa elenco</button>`:''}${SB()?`<button class="ds-btn sec" data-u="opt-open" data-k="${g}|${cov.open}|${cov.close}" title="Copre le fasce sotto il minimo con pochi cambiamenti, solo nella fascia scelta">Migliora la copertura</button>`:''}${U.moreActions('Altro',`<button class="ds-btn sec" ${U.go('apriNuovaRichiesta',[null,null,null,'vincolo_pianif',null,true])} title="Indisponibilità o vincolo di una persona per la pianificazione">+ Vincolo</button><button class="ds-btn sec" ${U.go('stampaSingoloGiorno',[g])} title="Stampa o salva in PDF il ${DAY_LONG[i]}">Stampa giorno</button>`)}</span></div>
  ${lista?`<div class="u-chi" data-key="chi">${(x=>SP.chiFaCosaHtml(x,'u-tab')+SP.chiCeHtml(x,'u-tab'))(SP.chiFaCosa(D,g,vis.map(p=>p.name)))}</div>`:`<div class="u-tl head"><div class="nm"></div>${axis}</div>
  ${rep&&dc?RU().dayRows(dc,{pct,w},u)+`<details class="z445d" data-key="z445d"><summary>Nomi di chi è in ogni reparto</summary>${root.GOPVZone445?.chiCeHtml(dc,'u-tab')||''}</details>`:`<div class="u-tl cov" data-key="cov"><div class="nm"><b>Presidio</b><small><span class="lg hv"></span>presenti <span class="lg rq"></span>minimo <span class="lg nd"></span>obiettivo</small></div><div class="tr cv">${bars}</div></div>`}
  ${''/* UX ciclo 2 (16/12): il filtro «Mostra» sta nella barra comandi anche nella vista giorno (prima una riga in più sopra le persone) */}
  ${working.map(row).join('')||'<p class="u-empty">Nessun turno in questo giorno.</p>'}
  ${resting.length?`<details class="u-rest"><summary>Senza turno: ${resting.length} ${resting.length===1?'persona':'persone'} (clicca un nome per assegnare un turno)</summary><div class="u-chips">${resting.map(p=>`<button class="ds-btn sec" data-u="edit" data-k="${esc(p.name+'|'+g)}">${esc(p.name)}</button>`).join('')}</div></details>`:''}`}
 </div>
 <div class="u-side">${infoCard(D,m,g)}${rep&&dc?RU().detail(D,dc,u,RW.audit):''}
  <div class="u-card"><h2>Copertura del giorno</h2>
   <div class="u-kv"><span>Fasce sotto il minimo</span><b class="${short?'bad':'ok'}">${short?fmt(short*cov.gran/60,2)+' h':'nessuna'}</b>
   <span>Picco di presenti</span><b>${cov.peak}</b>
   <span>Obiettivo non coperto</span><b class="${cov.shortHours>.05?'warn':'ok'}">${cov.shortHours>.05?fmt(cov.shortHours,2)+' h·persona':'nessuno'}</b></div>
   <p class="u-note">Il presidio pianificato conta solo le persone presenti in turno, quindi non supera mai i presenti. L’obiettivo per fascia (lo stesso della pagina Produttività e del calcolo Colab) può superarli: la differenza è segnalata come mancanza, non nascosta.</p></div>
  <div class="u-card"><h2>Fasce orarie</h2><div style="overflow-x:auto"><table class="u-tab"><thead><tr><th>Ora</th><th class="n" title="Persone che contano nel presidio: il minimo tra le 4 fasce di 15 minuti dell’ora (il momento peggiore). Tra parentesi il massimo, se diverso.">Pres. (min)</th><th class="n">Min.</th><th class="n" title="Obiettivo per fascia: stesso valore della pagina Produttività e del calcolo Colab">Obiettivo</th><th class="n" title="Ore-persona mancanti all’obiettivo, sommate sulle fasce di 15 minuti dell’ora">Manca h·p</th></tr></thead>
   <tbody>${byHour.map(r=>`<tr class="${r.short?'bad':''}"><td>${String(r.h/60).padStart(2,'0')}</td><td class="n">${r.have}${r.haveMax!==r.have?` <small>(${r.haveMax})</small>`:''}</td><td class="n">${r.req}</td><td class="n">${r.need==null?'—':fmt(r.need,1)}</td><td class="n ${r.miss>.005?'warn':''}">${r.need==null?'—':r.miss>.005?fmt(r.miss,2):'0'}</td></tr>`).join('')}</tbody>
   <tfoot><tr><th colspan="4">Totale giorno</th><td class="n"><b>${fmt(byHour.reduce((a,r)=>a+r.miss,0),2)}</b></td></tr></tfoot></table></div>
   <p class="u-note">Il presidio è calcolato per fasce di ${cov.gran} minuti, come il motore. «Pres. (min)» è il minimo dell’ora; il grafico mostra ogni fascia. «Manca» somma le fasce: il totale coincide con «Obiettivo non coperto».</p></div>
  <div class="u-card"><h2>Criticità del giorno <span class="ds-pill ${issues.length?'bozza':'validata'}">${issues.length}</span></h2>${issues.slice(0,8).map(x=>`<div class="u-issue"><span class="sev ${x.sev}">${x.sev==='blocca'?'Bloccante':'Avviso'}</span><span>${esc(x.message)}</span></div>`).join('')||'<p class="ok">Nessuna criticità.</p>'}${issues.length>8?`<p class="u-muted">… altre ${issues.length-8}</p>`:''}</div>
 </div></div>
 ${lista?'<p class="u-hint">Per modificare un turno torna a «Grafico».</p>':`<p class="u-hint">Clicca la barra di una persona per modificare il turno (stesso formato della griglia: <kbd>9-13 15-20</kbd>, <kbd>ferie</kbd>, <kbd>R</kbd>). La barra «Presidio» mostra ogni fascia: verde coperta, rossa sotto il minimo, arancio sotto l’obiettivo.</p>`}`;}

/** T-160: nota e reparto del giorno di una riga (prima solo nella griglia classica: colonne NOTE e reparto della riga). */
function infoCard(D,m,g){const k=ctx.info;if(!k)return '';const [n,day]=k.split('|');if(day!==g)return '';const p=m.people.find(x=>x.name===n),row=W.rowFor(D,g,n);
 if(!p||!row)return '';const gs=(D.gruppi_presidio||[]).map(x=>x.nome),segs=RW?.days?.[g]?.people?.[n]?.segs||[],eff=[...new Set(segs.map(x=>x.group))],cur=eff.length===1?eff[0]:(row.dept||row._grp||p.group||'');
 return `<div class="u-card" data-key="info"><h2>${esc(n)} · ${DAY_LONG[DAYS.indexOf(g)]} <button type="button" class="ds-btn link" data-u="info" data-k="" style="margin-left:auto" aria-label="Chiudi">Chiudi</button></h2>
  ${p.days[g].kind==='abs'&&SB()?`<p><button type="button" class="ds-btn sec" data-u="sub-open" data-k="${esc(n+'|'+g)}">Cerca un sostituto</button></p>`:''}
  <label class="u-field"><span>Reparto del giorno</span><select data-pinfo="dept" aria-label="Reparto del giorno">${(gs.includes(cur)?gs:[cur,...gs]).map(x=>`<option value="${esc(x)}" ${x===cur?'selected':''}>${esc(x)}${x===p.group?' (principale)':''}</option>`).join('')}</select><small>Solo per questo giorno, per tutto il turno: conta nel presidio di quel reparto. Per una sola fascia usa «Presidio per reparto». Il reparto principale si cambia nella scheda della persona.</small></label>
  <label class="u-field"><span>Nota del turno</span><input type="text" data-pinfo="note" value="${esc(row.note||'')}" maxlength="120" autocomplete="off" aria-label="Nota del turno"><small>Visibile in stampa e nel riepilogo.</small></label>${actEditor(D,row,g)}</div>`;}
function actEditor(D,row,g){const R=RS();if(!R||!R.hasActivities(D))return '';const occ=D.week_start?R.occurrences(D,D.week_start,R.openFromCfg(D)).filter(o=>o.giorno===g||!o.giorno):[];
 const cur=R.rowActivities(row),cat=R.catalog(D).filter(a=>a.stato==='attiva');const segs=GOPVHours.segments(row||{});const s0=segs[0]?.from??540;
 // orario proposto: attività fissa = il suo orario; matrice «fabbisogno» = la prima fascia del giorno che tocca il turno
 const tOf=o=>{if(!o)return null;if(o.modalita==='fissa')return [o.da,o.a];if(o.modalita==='matrice'&&o.fasce){const f=o.fasce.find(f=>segs.some(s=>s.from<f.b&&f.a<s.to))||o.fasce[0];return f?[f.a,f.b]:null;}return null;};
 const opt=cat.map(a=>{const o=occ.find(x=>x.id===a.id),t=tOf(o);const da=t?hhmm(t[0]):hhmm(s0),aa=t?hhmm(t[1]):hhmm(Math.min(s0+120,segs[segs.length-1]?.to??s0+120));
  return `<option value="${esc(a.id)}" data-da="${da}" data-a="${aa}">${esc(a.nome)}${o?' · prevista oggi':''}</option>`;}).join('');
 const first=cat[0]&&occ.find(x=>x.id===cat[0].id),t0=tOf(first),d0=t0?hhmm(t0[0]):hhmm(s0),a0=t0?hhmm(t0[1]):hhmm(Math.min(s0+120,segs[segs.length-1]?.to??s0+120));
 return `<div class="u-field att-ed"><span>Attività operative del giorno</span>${cur.length?cur.map((x,i)=>{const d=R.byId(D,x.id);return `<div class="att-cur"><span class="att-tag" style="--c:${esc(d?.colore||'#888')}">${esc(d?.nome||x.id)}</span> ${hhmm(x.a)}–${hhmm(x.b)} <button type="button" class="ds-btn link" data-u="att-rm" data-i="${i}">togli</button></div>`;}).join(''):'<small>nessuna: tutto il turno è vendita</small>'}
  ${segs.length?`<div class="att-add"><select data-pact="id" aria-label="Attività">${opt}</select><input type="time" data-pact="da" value="${d0}" aria-label="dalle"><input type="time" data-pact="a" value="${a0}" aria-label="alle"><button type="button" class="ds-btn sec" data-u="att-add">Aggiungi</button></div>
  <small>In quel tempo la persona lavora ma non conta nel presidio vendita (salvo attività configurate «in vendita»). Le ore del turno non cambiano.</small>`:'<small>Serve un turno per assegnare un’attività.</small>'}</div>`;}

function render(c,D){ctx=c;const u=ui();const m=W.model(D);
 try{RW=RP()?RP().week(D):null;}catch(e){console.error('T-280 copertura reparti',e);RW=null;}
 if(c.panel&&DAYS.includes(c.panel)&&u.mode==='day')u.day=c.panel;
 return `<div class="u-page u-plan">${header(D,m,u.mode)}${cpCard(D)}${subCard(D)}${optCard(D)}${u.mode==='day'?dayView(D,m,u.day):weekView(D,m)}${u.mode==='day'?cmpCard(D,m):''}</div>`;}

/** EV-23: sostituzione di un'assenza. Si apre da sola quando nella griglia un turno diventa malattia/ferie/permesso,
 * oppure dalla scheda del giorno di una persona assente («Cerca un sostituto»). Proposte simulate (GOPVSostituzioni,
 * stesse regole del controllo finale); nulla cambia finché il direttore non sceglie «Applica»; Annulla con Ctrl+Z. */
// D-404: colonna dei nomi larga quanto serve al nome più lungo (prima fissa a 208 px: oltre 18 lettere il nome era tagliato).
function nmW(m){const k=Math.max(0,...(m?.people||[]).map(r=>String(r?.name||'').length));return Math.min(290,Math.max(208,Math.ceil(k*8.9)+60));}
const SB=()=>root.GOPVSostituzioni;
const fmtH=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return !h?`${r} min`:r?`${h} h ${String(r).padStart(2,'0')}`:`${h} h`;};
/** EV-27: copia intelligente da un'altra settimana (solo orari, rivalutati sulla settimana aperta), con anteprima. */
const CP=()=>root.GOPVCopia;
function cpCard(D){const c=ctx.cp;if(!c||!CP())return '';let src;try{src=CP().sources(D);}catch(e){src={settimane:[]};}
 const lab=w=>w?`${w.slice(8)}/${w.slice(5,7)}/${w.slice(0,4)}`:'';
 const opts=[src.precedente&&['prec',src.precedente,'Settimana precedente ('+lab(src.precedente)+')'],src.anno_prima&&['anno',src.anno_prima,'Stessa settimana dell\'anno prima ('+lab(src.anno_prima)+')'],...src.settimane.map(w=>['w',w,'Settimana del '+lab(w)])].filter(Boolean);
 const head=`<h2>Copia orari da un'altra settimana <button type="button" class="ds-btn link" data-u="cp-close" style="margin-left:auto">Chiudi</button></h2>`;
 if(!opts.length)return `<div class="u-card u-sub" data-key="cp">${head}<p>Nessuna settimana salvata con turni da copiare.</p></div>`;
 if(!c.from)c.from=opts[0][1];
 if(c.done)return `<div class="u-card u-sub" data-key="cp">${head}<p class="u-ok" data-cp-done>${esc(c.done)}</p><p class="u-hint">Per tornare indietro: <kbd>Ctrl</kbd>+<kbd>Z</kbd>.</p></div>`;
 let pl=null,err='';try{pl=CP().plan(D,c.from,{sostituisci:!!c.sost});}catch(e){err=e.message;}
 const why={};for(const x of pl?.righe||[])if(x.azione!=='copia')why[x.motivo.replace(/:.*/,'')]=(why[x.motivo.replace(/:.*/,'')]||0)+1;
 return `<div class="u-card u-sub" data-key="cp">${head}
  <div class="u-opt-f"><label>Da <select data-cp="from">${[...new Map(opts.map(o=>[o[1],o])).values()].map(([k,w,l])=>`<option value="${w}" ${w===c.from?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
  <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-cp="sost" ${c.sost?'checked':''}> sostituisci anche i turni già scritti</label></div>
  ${err?`<p class="u-err">${esc(err)}</p>`:`<p data-cp-prev>Si copiano <b>${pl.copie}</b> turni (${(Math.round(pl.ore*100)/100).toLocaleString('it-IT')} h) nelle celle ${c.sost?'senza assenze né «R»':'vuote'}; <b>${pl.saltate}</b> non si copiano${Object.keys(why).length?': '+Object.entries(why).map(([k,v])=>`${v} ${esc(k)}`).join(', '):''}.</p>
  <p class="u-note" data-cp-cat>Copiabili ${pl.copie} · incompatibili ${pl.incompatibili} · da rivalutare a mano ${pl.da_rivalutare} · celle già decise ${pl.gia_decise}</p>
  <p class="u-hint">Solo gli orari: mai malattie, ferie, «R», deroghe, note o stato della settimana. Assenze, chiusure e persone non più in organico sono rivalutate su questa settimana.</p>
  ${pl.saltate?`<details><summary>Non copiati (${pl.saltate})</summary><ul>${pl.righe.filter(x=>x.azione!=='copia').slice(0,40).map(x=>`<li>${esc(x.persona)} · ${esc(x.giorno)} ${esc(x.testo)}: ${esc(x.motivo)}</li>`).join('')}</ul></details>`:''}
  <p><button type="button" class="ds-btn" data-u="cp-apply" ${pl.copie?'':'disabled'}>Copia ${pl.copie} turni</button></p>`}</div>`;}
function optCard(D){const o=ctx.opt;if(!o||!SB())return '';if(o.week!=null&&o.week!==(D.week_start||'')){ctx.opt=null;return '';}// audit 13/12 scenario S: cambio settimana = simulazione scartata
 const i=DAYS.indexOf(o.g);
 const reps=[...new Set(Object.values(D.turni_db||{}).map(x=>String(x.gruppo_presidio||'').trim()).filter(Boolean))];
 const head=`<h2>Migliora la copertura · ${DAY_LONG[i]} <button type="button" class="ds-btn link" data-u="opt-close" style="margin-left:auto">Chiudi</button></h2>${o.note?`<p class="u-warn" data-opt-note>${esc(o.note)}</p>`:''}
  <div class="u-opt-f"><label>Dalle <input type="time" data-opt="a" value="${hhmm(o.a)}"></label><label>Alle <input type="time" data-opt="b" value="${hhmm(o.b)}"></label>
  <label>Persone <select data-opt="rep"><option value="">tutte</option>${reps.map(x=>`<option value="${esc(x)}" ${x===o.rep?'selected':''}>solo ${esc(x)}</option>`).join('')}</select></label>
  <button type="button" class="ds-btn" data-u="opt-run">Calcola</button></div>`;
 if(o.done)return `<div class="u-card u-sub" data-key="opt">${head}<p class="u-ok" data-opt-done>${esc(o.done)}</p><p class="u-hint">Per tornare indietro: <kbd>Ctrl</kbd>+<kbd>Z</kbd>.</p></div>`;
 const r=o.res;if(!r)return `<div class="u-card u-sub" data-key="opt">${head}<p class="u-hint">Scegli la fascia e le persone, poi «Calcola». Fuori dalla selezione nulla cambia; nulla si applica senza conferma.</p></div>`;
 const body=r.migliorato?`<p data-opt-res>Presidio mancante nella fascia: <b>${fmtH(r.prima)}</b> → <b>${r.dopo?fmtH(r.dopo):'nessuno'}</b> con ${r.passi.length} ${r.passi.length===1?'cambiamento':'cambiamenti'}.</p>
  <ol>${r.passi.map(p=>`<li><b>${esc(p.nome)}</b>: ${p.segs.map(x=>hhmm(x.a)+'–'+hhmm(x.b)).join(' ')} (+${String(p.ore_aggiuntive).replace('.',',')} h)${p.avvisi.length?` <small>· ${p.avvisi.map(esc).join(' · ')}</small>`:''}</li>`).join('')}</ol>
  ${r.dopo&&r.resto_con_avvisi?'<p class="u-hint" data-opt-rest>Per coprire il resto servirebbero turni irregolari (oltre le ore massime, spezzati o pause lunghe): se vuoi, scrivili a mano.</p>':''}
  <p><button type="button" class="ds-btn" data-u="opt-apply">Applica ${r.passi.length===1?'il cambiamento':'i cambiamenti'}</button></p>`
  :`<p data-opt-res>${r.prima?`Nessun miglioramento possibile nella selezione con turni regolari: resta l'orario attuale (presidio mancante ${fmtH(r.prima)}).`:'Nella selezione il presidio minimo è già coperto.'}</p>
  ${r.ampliamento?`<p><button type="button" class="ds-btn sec" data-u="opt-widen">Allarga a ${esc(r.ampliamento)}</button></p>`:''}
  ${r.scartate.length?`<details><summary>Motivi (${r.scartate.length})</summary><ul>${r.scartate.slice(0,20).map(x=>`<li>${esc(x.nome)}: ${esc(x.motivo)}</li>`).join('')}</ul></details>`:''}`;
 return `<div class="u-card u-sub" data-key="opt">${head}${body}</div>`;}
function runOpt(D){const o=ctx.opt;const names=o.rep?Object.keys(D.turni_db||{}).filter(n=>String(D.turni_db[n].gruppo_presidio||'').trim()===o.rep):undefined;
 o.sig=JSON.stringify([D.week_start||'',D.entries?.[o.g]||[]]);try{o.res=SB().optimize(D,o.g,{a:o.a,b:o.b,names});delete o.res.stato;}catch(e){o.res={migliorato:false,prima:0,passi:[],scartate:[{nome:'',motivo:e.message}]};}}
function subCard(D){const s=ctx.sub;if(!s||!SB())return '';if(s.week!=null&&s.week!==(D.week_start||'')){ctx.sub=null;return '';}// audit 13/12 scenario S
 const g=s.g,i=DAYS.indexOf(g);
 const sig=JSON.stringify([D.week_start||'',s.name,g,D.entries||{},D.scheduler_cfg?.rules_v61||null]);// MO-2: lo scambio del riposo tocca un altro giorno
 if(!s.res||s.sig!==sig){try{s.res=SB().propose(D,s.name,g,s.lost);s.err='';}catch(e){s.res=null;s.err=e.message;}s.sig=sig;}
 const r=s.res,pub=/pubblicata|validata/i.test(String(D.week_status||''));
 const head=`<h2>Sostituzione · ${esc(s.name)} · ${DAY_LONG[i]} <button type="button" class="ds-btn link" data-u="sub-close" style="margin-left:auto">Chiudi</button></h2>`;
 if(s.done)return `<div class="u-card u-sub" data-key="sub">${head}<p class="u-ok" data-sub-done>${esc(s.done)}</p><p class="u-hint">Per tornare indietro: <kbd>Ctrl</kbd>+<kbd>Z</kbd> (Annulla).${pub?' La settimana era pubblicata: dopo la modifica va validata e ripubblicata.':''}</p></div>`;
 if(!r)return `<div class="u-card u-sub" data-key="sub">${head}<p class="u-err">Proposte non disponibili: ${esc(s.err||'')}</p></div>`;
 const lostTxt=r.turno_perso?r.turno_perso.segs.map(x=>hhmm(x.a)+'–'+hhmm(x.b)).join(' '):'non noto: considero le fasce scoperte del giorno';
 // le prime 6, più sempre la migliore con un'attività da spostare e la migliore con la direzione in copertura (D-402)
 const att=r.proposte.findIndex(p=>p.tipo==='attivita'),dir=r.proposte.findIndex(p=>p.dir),vis=[...new Set([0,1,2,3,4,5,att,dir])].filter(k=>r.proposte[k]);
 const rows=vis.map(k=>[r.proposte[k],k]).map(([p,k])=>`<tr data-sub="${esc(p.nome)}"><td><button type="button" class="ds-btn sec" data-u="sub-apply" data-k="${k}">Applica ${esc(p.lettera)}</button></td><td>${esc(p.nome)}</td><td>${p.tipo==='attivita'?`${p.att.verso?'sposta':'salta'} «${esc(p.att.nome)}»${p.att.verso?` ${p.att.verso.giorno===p.giorno?'alle':esc(p.att.verso.giorno)} ${esc(p.att.verso.da)}–${esc(p.att.verso.a)}`:' (facoltativa)'}`:p.tipo==='copertura'?`copre ${esc(p.reparto_nome)} nel suo turno`:p.dir?`in copertura ${esc(p.reparto_nome)}${p.tipo==='estendi'?', allunga il turno':', giorno libero'}`:p.tipo==='estendi'?'allunga il turno':p.tipo==='scambia'?`lavora qui e riposa ${esc(p.riposo.giorno)} (tolto ${p.riposo.segs.map(x=>hhmm(x.a)+'–'+hhmm(x.b)).join(' ')})`:'chiamata nel giorno libero'}</td><td>${p.segs.map(x=>hhmm(x.a)+'–'+hhmm(x.b)).join(' ')}</td><td>${p.ore_aggiuntive>=0?'+':''}${String(p.ore_aggiuntive).replace('.',',')} h</td><td>${p.scoperto_dopo?fmtH(p.scoperto_dopo):'nessuno'}</td><td class="u-sub-c"><small>${p.conseguenze.slice(1).map(esc).join('<br>')}</small></td></tr>`).join('');
 return `<div class="u-card u-sub" data-key="sub">${head}${s.note?`<p class="u-warn" data-sub-note>${esc(s.note)}</p>`:''}
  <p>Turno perso: <b>${esc(lostTxt)}</b>${r.turno_perso?.attivita?.length?` · attività: ${r.turno_perso.attivita.map(x=>esc((RS()?.byId(D,x.id)||{}).nome||x.id)).join(', ')}`:''}. Presidio minimo mancante nel giorno: <b data-sub-before>${r.scoperto.tot?fmtH(r.scoperto.tot):'nessuno'}</b> (ore × persone).</p>
  ${r.proposte.length?`<table class="u-tab u-sub-t"><thead><tr><th></th><th>Chi</th><th>Come</th><th>Nuovo turno</th><th>Ore in più</th><th>Presidio mancante dopo</th><th>Conseguenze</th></tr></thead><tbody>${rows}</tbody></table>`
   :`<p data-sub-none>Nessuna sostituzione possibile senza violare una regola obbligatoria. Puoi lasciare la mancanza (resta segnalata nel controllo finale) o scrivere un turno a mano.</p>`}
  <p class="u-hint">Simulate con le regole del controllo finale: «R» e assenti esclusi; nessuna modifica finché non scegli «Applica».${pub?' <b>Settimana pubblicata</b>: applicando, torna da validare e ripubblicare.':''}</p>
  ${r.scartate.length?`<details><summary>Non proposte (${r.scartate.length})</summary><ul>${r.scartate.slice(0,20).map(x=>`<li>${esc(x.nome)}: ${esc(x.motivo)}</li>`).join('')}</ul></details>`:''}</div>`;}


// ---------- D-402: confronto prima/dopo di una modifica a mano ----------
const CF=()=>root.GOPVConfronto;
/** Solo ciò che si vede nell'orario: i campi di servizio completati dopo il salvataggio non contano come nuova modifica. */
const sigE=D=>JSON.stringify([D.week_start||'',DAYS.map(g=>(D.entries?.[g]||[]).filter(r=>r?.dipendente).map(r=>[r.dipendente,r.e1,r.u1,r.e2,r.u2,r.e3,r.u3,r.e4,r.u4,r.causale,r.riposo_esplicito,r.reparti_assegnati,r.attivita].map(x=>x||'')).filter(x=>x.slice(1).some(Boolean)).sort((x,y)=>String(x[0]).localeCompare(String(y[0]))))]);
/** Modifica a mano di una giornata di una persona: misura prima, applica, e la riga di confronto compare sotto la griglia. */
function change(name,g,mut){const D=U.state();let b=null;try{b=CF()?.measure(D,name,g,root.GOPVHome?.current?.(D)?.audit);}catch(_){b=null;}
 ctx.cmp=b?{name,g,b,week:D.week_start||'',sig:null}:null;return U.commit(mut);}
function cmpCard(D,m){const c=ctx.cmp;if(!c||!CF())return '';const s=sigE(D);
 if(c.sig==null){c.sig=s;try{c.d=CF().diff(c.b,CF().measure(D,c.name,c.g,m.audit),early);}catch(_){c.d=null;}}
 // un'altra modifica (o Annulla) dopo questa: il confronto non vale più
 if(c.sig!==s||!c.d?.cambiato){ctx.cmp=null;return '';}
 const d=c.d,day=DAY_LONG[DAYS.indexOf(c.g)],n1=x=>U.ore(x),h=x=>x?fmtH(x):'0';
 const cov=(l,p,q)=>`<span class="${q<p?'ok':'bad'}">${esc(l)}: ${p?'mancano '+h(p):'coperto'} → <b>${q?'mancano '+h(q):'coperto'}</b></span>`;
 const list=(L,k,one,many)=>L.length?`<span class="${k}" title="${esc(L.join('\n'))}">${L.length===1?one:L.length+' '+many}: ${esc(L[0])}${L.length>1?'…':''}</span>`:'';
 const same=d.negozio[0]===d.negozio[1]&&!d.reparti.length&&!d.chiuso?`<span class="u-muted">Presidio di ${day} invariato${d.negozio[1]?` (mancano ${h(d.negozio[1])})`:' (coperto)'}</span>`:'';
 return `<div class="u-cmp" data-key="cmp" role="status"><span class="who"><b>${esc(c.name)}</b> · ${day}: ${esc(d.cella[0])}${d.cella[0]!==d.cella[1]?` → <b>${esc(d.cella[1])}</b>`:''}</span>
  <span class="${d.ore[1]-d.dovute>.25?'warn':''}">Settimana: ${n1(d.ore[0])} h${d.ore[0]!==d.ore[1]?` → <b>${n1(d.ore[1])} h</b>`:''} di ${n1(d.dovute)}</span>
  ${d.negozio[0]!==d.negozio[1]?cov('Presidio negozio',...d.negozio):''}${d.reparti.slice(0,4).map(x=>cov(x.reparto,x.prima,x.dopo)).join('')}${same}
  ${list(d.nuove,'bad','Nuova criticità','nuove criticità')}${list(d.avvisi,'warn','Avviso','avvisi')}${list(d.risolte,'ok','Risolta','risolte')}
  <span class="btns"><button type="button" class="ds-btn sec sm" data-u="cmp-undo">Annulla</button><button type="button" class="ds-btn link sm" data-u="cmp-close" aria-label="Chiudi il confronto">Chiudi</button></span></div>`;}

// ---------- Modifica ----------
function startEdit(name,g,value){ctx.edit={name,g,value};ctx.err='';U.rerender();}
function cancelEdit(){const e=ctx.edit;ctx.edit=null;ctx.err='';U.rerender();focusCell(e?.name,e?.g);}
function save(input,move){const e=ctx.edit;if(!e)return;const D=U.state();
 const parsed=W.parse(input.value,{standard:stdFor(D,e.name,e.g),causali:D.causali});
 if(parsed.error){ctx.err=parsed.error;e.value=input.value;U.rerender();input.setAttribute('aria-invalid','true');return false;}
 ctx.edit=null;ctx.err='';
 const old=W.rowFor(D,e.g,e.name);
 const lost=parsed.kind==='abs'&&old&&SB()?SB().lostShift(JSON.parse(JSON.stringify(old))):null;
 if(lost)ctx.sub={name:e.name,g:e.g,lost,week:D.week_start||''};
 const mut=D=>{const row=W.writeCell(D,e.name,e.g,parsed);if(row&&parsed.kind==='abs')root._syncEntryToCalendario?.(e.name,e.g,row);};
 // con un turno perso si apre la Sostituzione, che mostra già prima e dopo
 if(lost)U.commit(mut);else change(e.name,e.g,mut);
 const next=move&&neighbour(e.name,e.g,move);focusCell(next?.[0]??e.name,next?.[1]??e.g);return true;}
function neighbour(name,g,dir){const D=U.state(),names=W.model(D).people.map(p=>p.name);let r=names.indexOf(name),c=DAYS.indexOf(g);
 if(dir==='right')c=Math.min(6,c+1);else if(dir==='left')c=Math.max(0,c-1);else if(dir==='down')r=Math.min(names.length-1,r+1);else if(dir==='up')r=Math.max(0,r-1);
 if(ui().mode==='day'&&(dir==='right'||dir==='left'))return [name,g];return [names[r],DAYS[c]];}
function focusCell(name,g){if(!name)return;requestAnimationFrame(()=>{const el=document.querySelector(`.ui90 [data-cell="${CSS.escape(name+'|'+g)}"]`);if(el){el.tabIndex=0;el.focus();}});}

function action(a,b){const u=ui();
 if(a==='full'){u.full=!u.full;fullScreen(u.full);U.rerender();return;}
 if(a==='mode'){u.mode=b.dataset.k;if(u.mode==='day'&&root.v68ShowPlanning&&!DAYS.includes(U.activeId()))root.v68ShowPlanning(u.day);U.rerender();return;}
 if(a==='day'){u.mode='day';u.day=b.dataset.k;ctx.edit=null;if(U.activeId()!==u.day)open(u.day);else U.rerender();return;}
 if(a==='dv'){u.dv=b.dataset.k;ctx.edit=null;U.rerender();return;}
 if(a==='edit'){const [n,g]=b.dataset.k.split('|');startEdit(n,g);return;}
 if(a==='info'){ctx.info=b.dataset.k||'';U.rerender();return;}
 if(a==='cmp-close'){ctx.cmp=null;U.rerender();return;}
 if(a==='cmp-undo'){const c=ctx.cmp;ctx.cmp=null;root.undo?.();U.rerender();if(c)focusCell(c.name,c.g);return;}
 if(a==='sub-close'){ctx.sub=null;U.rerender();return;}
 if(a==='opt-open'){const [g,o1,c1]=String(b.dataset.k||'').split('|');ctx.opt={g,a:+o1,b:+c1,rep:'',week:U.state().week_start||''};U.rerender();return;}
 if(a==='opt-close'){ctx.opt=null;U.rerender();return;}
 if(a==='cp-open'){ctx.cp={from:'',sost:false};U.rerender();return;}
 if(a==='cp-close'){ctx.cp=null;U.rerender();return;}
 if(a==='cp-apply'){const c=ctx.cp;if(!c)return;const D0=U.state();let pl;try{pl=CP().plan(D0,c.from,{sostituisci:!!c.sost});}catch(e){root.alert?.(e.message);return;}
  const audit=d=>{try{return root.GOPVWeekAudit.forState(d).auditSchedule().errors.length;}catch(_){return null;}};const e0=audit(D0);
  const n=U.commit(D=>CP().apply(D,pl));const e1=audit(U.state());
  c.done=`Copiati ${n} turni dalla settimana del ${c.from.slice(8)}/${c.from.slice(5,7)}.`+(pl.ricontrollo?.length?` ${pl.ricontrollo.length} non scritti perché nel frattempo sono cambiate le condizioni (${pl.ricontrollo.slice(0,3).map(x=>x.persona+' '+x.giorno+': '+x.motivo).join('; ')}).`:'')+(e0!=null&&e1!=null?` Controllo finale: criticità bloccanti da ${e0} a ${e1}.`:'');U.rerender();return;}
 if(a==='opt-run'||a==='opt-widen'){const o=ctx.opt;if(!o)return;const card=b.closest('[data-key="opt"]'),tm=v=>{const m=/^(\d{2}):(\d{2})/.exec(v||'');return m?+m[1]*60+ +m[2]:null;};
  if(a==='opt-run'){const x=tm(card?.querySelector('[data-opt="a"]')?.value),y=tm(card?.querySelector('[data-opt="b"]')?.value);if(x!=null&&y!=null&&y>x){o.a=x;o.b=y;}o.rep=card?.querySelector('[data-opt="rep"]')?.value||'';}
  else if(o.res?.ampliamento==='tutta la giornata'){const c=W.dayCoverage(U.state(),o.g,null);o.a=c?.open??0;o.b=c?.close??1440;}else o.rep='';
  o.done='';runOpt(U.state());U.rerender();return;}
 if(a==='opt-apply'){const o=ctx.opt;if(o&&o.week!=null&&o.week!==(U.state().week_start||'')){ctx.opt=null;U.rerender();return;}if(o&&o.sig!==JSON.stringify([U.state().week_start||'',U.state().entries?.[o.g]||[]])){runOpt(U.state());o.note='I turni del giorno sono cambiati: risultato ricalcolato, controlla e conferma di nuovo.';U.rerender();return;}if(o)o.note='';const r=o?.res;if(!r?.migliorato)return;U.commit(D=>SB().applyOptimize(D,r));o.done=`${r.passi.length===1?'Applicato 1 cambiamento':'Applicati '+r.passi.length+' cambiamenti'}: presidio mancante nella fascia da ${fmtH(r.prima)} a ${r.dopo?fmtH(r.dopo):'nessuno'}.`;o.res=null;U.rerender();return;}
 if(a==='sub-open'){const [n,g]=String(b.dataset.k||'').split('|');ctx.sub={name:n,g,lost:null,week:U.state().week_start||''};U.rerender();return;}
 if(a==='sub-apply'){const s=ctx.sub;let p=s?.res?.proposte?.[+b.dataset.k];if(!p)return;
  {const D0=U.state();if(s.week!=null&&s.week!==(D0.week_start||'')){ctx.sub=null;U.rerender();return;}// settimana cambiata: proposta scartata
   // dati cambiati dopo il calcolo delle proposte: si ricalcola e si applica la STESSA proposta solo se è ancora valida;
   // altrimenti si dice perché (audit 14/12: prima il clic veniva scartato in silenzio, CircleCI test_ev_sostituzioni_ui)
   const sig=JSON.stringify([D0.week_start||'',s.name,s.g,D0.entries||{},D0.scheduler_cfg?.rules_v61||null]);
   if(s.sig!==sig){let res=null;try{res=SB().propose(D0,s.name,s.g,s.lost);}catch(_){res=null;}s.res=res;s.sig=sig;
    const same=x=>x&&x.nome===p.nome&&x.tipo===p.tipo&&JSON.stringify([x.segs,x.att])===JSON.stringify([p.segs,p.att]);const q=(res?.proposte||[]).find(same);
    if(!q){s.note='I dati del giorno sono cambiati: proposte ricalcolate, scegli di nuovo.';U.rerender();return;}p=q;}}
  s.note='';U.commit(D=>{SB().apply(D,p);});s.done=p.tipo==='attivita'||p.tipo==='copertura'?`Applicata la proposta ${p.lettera}: ${p.conseguenze[0]}.`:`Applicata la proposta ${p.lettera}: ${p.nome} ${p.segs.map(x=>hhmm(x.a)+'–'+hhmm(x.b)).join(' ')} (${p.ore_aggiuntive>=0?'+':''}${String(p.ore_aggiuntive).replace('.',',')} h)${p.riposo?`, riposo spostato a ${p.riposo.giorno}`:''}.`;U.rerender();return;}
 // EV-13: assegna / togli un'attività operativa nella riga della persona (stesse ore, cambia solo l'impiego)
 if(a==='att-add'||a==='att-rm'){if(!ctx.info)return;const [n,g]=ctx.info.split('|'),card=b.closest('[data-key="info"]');
  if(a==='att-rm'){const i=+b.dataset.i;U.commit(D=>{const r=W.rowFor(D,g,n);if(r?.attivita){r.attivita.splice(i,1);if(!r.attivita.length)delete r.attivita;}});return;}
  const id=card?.querySelector('[data-pact="id"]')?.value,da=card?.querySelector('[data-pact="da"]')?.value,al=card?.querySelector('[data-pact="a"]')?.value;
  if(!id||!da||!al||al<=da){root.alert?.('Scegli l’attività e un orario valido (dalle … alle …).');return;}
  U.commit(D=>{const r=W.rowFor(D,g,n);if(!r)return;(r.attivita=r.attivita||[]).push({id,da,a:al});r.attivita.sort((x,y)=>x.da.localeCompare(y.da));});return;}
 // T-280: presidio per reparto
 if(a==='cov'){u.cov=b.dataset.k;U.rerender();return;}
 if(a==='lay'){u.lay=b.dataset.k;if(u.lay==='cop'&&RU())u.cov='rep';ctx.edit=null;U.rerender();return;}
 // Collaudo 11/12: con la griglia grande il dettaglio sta sotto la giornata; dopo il clic lo si porta in vista.
 const showDet=()=>setTimeout(()=>{const el=document.querySelector('#panels>.panel.on [data-key="r280-det"]');if(el&&el.closest('.u-day.r280-big')){const r=el.getBoundingClientRect();if(r.top>innerHeight-80||r.bottom<0)el.scrollIntoView({block:'nearest',behavior:'smooth'});}},60);
 if(a==='rgrp'){u.rg=b.dataset.k||'';u.ri=null;U.rerender();if(u.rg)showDet();return;}
 if(a==='rslot'){const k=b.dataset.k,j=k.lastIndexOf('|');u.rg=k.slice(0,j);u.ri=+k.slice(j+1);U.rerender();showDet();return;}
 if(a==='rweek'){const [gr,g]=b.dataset.k.split('|');u.cov='rep';u.rg=gr;u.ri=null;u.mode='day';u.day=g;ctx.edit=null;if(U.activeId()!==g)open(g);else U.rerender();return;}
 if(a==='rmove'){const [n,f,t,gr]=b.dataset.k.split('|');change(n,u.day,D=>RP().moveSlot(D,u.day,n,+f,+t,gr));}}
let internal=false;
function open(g){internal=true;try{root.v68ShowPlanning(g);}finally{internal=false;}}

function fullScreen(on){document.body.classList.toggle('u-full',!!on);}
function bind(box){
 fullScreen(box.dataset.screen==='planning'&&!!ui().full);requestAnimationFrame(()=>fitGrid(box));
 if(!root.__u90fit){root.__u90fit=true;root.addEventListener('resize',()=>{const b=document.querySelector('#panels>.panel.on .ui90');if(b)fitGrid(b);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('u-full')&&!e.target.matches?.('input,select,textarea')){const c=U.ctxFor({id:'planning'});if(c.ui)c.ui.full=false;fullScreen(false);U.rerender();}});}
 const inp=box.querySelector('input.u-cell-in');if(inp&&document.activeElement!==inp){inp.focus();const v=inp.value;if(ctx.edit&&ctx.edit.value===undefined)inp.select();else inp.setSelectionRange(v.length,v.length);}
 if(box.__u90plan)return;box.__u90plan=true;
 box.addEventListener('change',e=>{const t=e.target;if(box.dataset.screen!=='planning'||!t.dataset?.pinfo||!ctx.info)return;const [n,g]=ctx.info.split('|'),f=t.dataset.pinfo,v=String(t.value||'').trim();
  const mut=D=>{const r=W.rowFor(D,g,n);if(!r)return;if(f==='note')r.note=v;else if(f==='dept'){r.dept=v;RP()?.moveDay(D,g,n,v);}};if(f==='dept')change(n,g,mut);else U.commit(mut);});
 box.addEventListener('change',e=>{const t=e.target;if(t.dataset?.pact!=='id')return;const o=t.selectedOptions?.[0],card=t.closest('[data-key="info"]');if(!o||!card)return;
  const a=card.querySelector('[data-pact="da"]'),b=card.querySelector('[data-pact="a"]');if(a&&o.dataset.da)a.value=o.dataset.da;if(b&&o.dataset.a)b.value=o.dataset.a;});
 box.addEventListener('change',e=>{const t=e.target;if(box.dataset.screen!=='planning'||!t.dataset?.cp||!ctx.cp)return;if(t.dataset.cp==='from')ctx.cp.from=t.value;else if(t.dataset.cp==='sost')ctx.cp.sost=t.checked;ctx.cp.done='';U.rerender();});
 // T-280: filtri della griglia
 box.addEventListener('change',e=>{const t=e.target;if(box.dataset.screen!=='planning'||!t.dataset?.pfilt)return;const u=ui();u.filt={...(u.filt||{kind:'all'}),[t.dataset.pfilt]:t.value};if(t.dataset.pfilt==='kind'&&!u.filt.group)u.filt.group=(U.state().gruppi_presidio||[])[0]?.nome||'';U.rerender();});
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
 sig:(D,c)=>JSON.stringify([D.week_start,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D._dipOrdine,D.scheduler_cfg,D.gruppi_presidio,D.produttivita,D.ferie_annuali,D.minimi_fascia_v92?.[D.week_start],D.coperture_forzate_v92?.[D.week_start],D.produttivita?.annual86,c.edit,c.err,c.info])});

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
