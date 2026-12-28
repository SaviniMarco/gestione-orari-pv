/* Revisione delle schede (Marco 19/12, proposta approvata «ok»): la settimana in ordine di lavoro.
 *
 * 1) «Prepara la settimana» (pagina p-prepara94 di prepare94.js, ora nel menu): in cima il riepilogo di quello che cambia
 *    questa settimana rispetto al solito — giorni speciali (chiusure, festività, aperture diverse) con il trattamento delle
 *    ore deciso data per data (D-385), ore da pianificare, assenze, budget della settimana e lavori da completare. Sotto
 *    resta il controllo prima del calcolo di prepare94 (invariato).
 * 2) «Lavori della settimana» (p-lav101): le attività della settimana su una griglia giorni × attività, con chi le fa,
 *    annulla/ripristina della singola occorrenza, un lavoro solo per questa settimana e il bilancio delle ore. Il
 *    catalogo (cosa sono, ricorrenza, chi è abilitato) resta in «Catalogo attività» (ui100-attivita.js).
 * Nessuna regola nuova: dati e calcoli sono quelli di calendario330 (GOPVCal), risorse100 (GOPVRisorse), week-audit83
 * e ui90-week-model (GOPVWeek). Ogni modifica passa da GOPVUI.commit (storico, Annulla, salvataggio).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt}=U;const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DL={LUN:'Lun',MAR:'Mar',MER:'Mer',GIO:'Gio',VEN:'Ven',SAB:'Sab',DOM:'Dom'};
const R=()=>root.GOPVRisorse,C=()=>root.GOPVCal,WA=()=>root.GOPVWeekAudit;
const st=()=>U.state();
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const dm=s=>s?s.slice(8)+'/'+s.slice(5,7):'';
const hh=m=>{m=Math.round(m||0);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const H1=v=>root.GOPVHours.ore(v),hp=m=>H1((m||0)/60)+' h';
const finalWeek=D=>['validata','pubblicata'].includes(D?.week_status_by_week?.[D?.week_start]||D?.week_status);

// ───────────────────────── Prepara: riepilogo della settimana ─────────────────────────
function eventOf(D,date){const e=D?.produttivita?.annual86?.years?.[+date.slice(0,4)]?.events?.[date];return e&&typeof e==='object'?e:null;}
/** Giorni speciali della settimana: chiusi, festività, orario diverso dalla regola generale. */
function specialDays(D){const G=C(),w=D?.week_start;if(!G||!w)return [];const eff=WA()?.effectiveConfig?WA().effectiveConfig(D):(D.scheduler_cfg||{}),gen=D.scheduler_cfg||{};
 const F=root.GOPVFestivi;const out=[];
 DAYS.forEach((g,i)=>{const date=add(w,i),festa=F?.nome?F.nome(date,D):null,closed=!!eff.chiuso_gg?.[g],genClosed=!!gen.chiuso_gg?.[g];
  const a=eff.apertura_gg?.[g]||eff.apertura||'09:00',b=eff.chiusura_gg?.[g]||eff.chiusura||'21:00';
  const ga=gen.apertura_gg?.[g]||gen.apertura||'09:00',gb=gen.chiusura_gg?.[g]||gen.chiusura||'21:00';
  const changed=closed!==genClosed||(!closed&&(a!==ga||b!==gb));
  const pct=G.dayTraffic?G.dayTraffic(D,date):0,hp=G.hourTraffic?G.hourTraffic(D,date):{};let pres=null;try{const r=G.resolveDay(D,date);const mn=r.presidio_min,ds=r.presidio_des;
   if(['D','F'].includes(mn.src)||(ds.v!=null&&['D','F'].includes(ds.src)))pres={min:['D','F'].includes(mn.src)?mn.v:null,des:ds.v!=null&&['D','F'].includes(ds.src)?ds.v:null};}catch(_){}
  if(!festa&&!changed&&!pct&&!Object.keys(hp).length&&!pres)return;
  let ore=null;if(closed&&G.closureTreatment){const t=G.closureTreatment(D,date,eventOf(D,date)),pol=String(eff.chiusura_policy_gg?.[g]||'default');
   const P={scala_tutti:'scala',riposo_tutti:'riposo',riposo_flag_scala_ore:'flag'};
   ore={v:P[pol]||t.v||G.generalTreatment(gen),own:t.src==='D'?t.v:null,src:t.src,label:t.label};}
  out.push({g,date,festa,closed,a,b,ga,gb,genClosed,changed,ore,pct,hp,pres});});
 return out;}
function extra(x,sep){if(x.closed)return '';const t=[];if(x.pct)t.push(`ingressi ${x.pct>0?'+':''}${x.pct}% rispetto al solito`);
 const hk=Object.entries(x.hp||{}).sort();if(hk.length)t.push('ingressi per fascia '+hk.map(([k,v])=>`${k} ${v>0?'+':''}${v}%`).join(', '));
 if(x.pres?.min!=null)t.push(`presidio minimo ${x.pres.min}`);if(x.pres?.des!=null)t.push(`presidio desiderato ${x.pres.des}`);
 return t.length?(sep?' · ':'')+esc(t.join(' · ')):'';}
function oreSelect(D,x,dis){const G=C(),L=G.ORE_LABEL;
 return `<select data-s101-ore="${x.date}" ${dis} aria-label="Ore dei dipendenti ${esc(dm(x.date))}">${Object.keys(L).map(k=>`<option value="${k}" ${x.ore.v===k?'selected':''}>${esc(L[k])}${!x.ore.own&&x.ore.v===k&&x.ore.src==='F'?' (predefinito festività)':''}${!x.ore.own&&x.ore.v===k&&x.ore.src==='G'?' (regola generale)':''}</option>`).join('')}</select>`;}
/** D-439 (Marco 28/12: «gli orari di apertura del pv devono essere visibili nella preparazione della settimana così da impostare
 *  eventuali cambi»): i 7 giorni con apertura e chiusura, modificabili qui. È lo stesso dato del Calendario annuale (GOPVCal). */
function openHtml(D,sd,dis){const G=C(),eff=WA()?.effectiveConfig?WA().effectiveConfig(D):(D.scheduler_cfg||{}),by=Object.fromEntries(sd.map(x=>[x.g,x]));
 const pre={};try{for(const w of root.GOPVFuori?.windows(D)||[])(pre[w.g]=pre[w.g]||{})[w.tipo]=w;}catch(_){}
 const rows=DAYS.map((g,i)=>{const date=add(D.week_start,i),x=by[g],ch=!!eff.chiuso_gg?.[g],a=eff.apertura_gg?.[g]||eff.apertura||'09:00',b=eff.chiusura_gg?.[g]||eff.chiusura||'21:00';const own=isEv(eventOf(D,date));
  const what=x?`${esc(x.festa||'')}${x.festa&&x.changed?' · ':''}${x.changed?(x.closed?(x.festa?'negozio chiuso':'chiusura straordinaria'):x.genClosed?'aperto (di solito chiuso)':'orario diverso dal solito'):''}${extra(x,x.festa||x.changed)}${!x.closed&&x.changed&&!x.genClosed?` <small class="u-muted">(di solito ${esc(x.ga+'–'+x.gb)})</small>`:''}`:'';
  const fo=['pre','post'].map(k=>pre[g]?.[k]).filter(Boolean).map(w=>`${w.tipo==='pre'?'pre-apertura':'post-chiusura'} ${w.da}–${w.a}: ${root.GOPVFuori.testo(w)}${w.src==='D'?' (data)':''}`).join(' · ');
  const inp=(k,v,l)=>`<input type="text" class="s101-ora" data-s101-ora="${k}" data-d="${date}" value="${ch?'':esc(v)}" placeholder="${ch?'chiuso':''}" ${dis} aria-label="${l} ${DL[g]} ${esc(dm(date))}">`;
  return `<tr ${x?`data-s101-day="${date}"`:''} data-s101-open="${date}" class="${x?.changed?'diff':''}"><td><b>${DL[g]}</b> ${esc(dm(date))}</td><td>${inp('a',a,'Apertura')}</td><td>${inp('b',b,'Chiusura')}</td>
   <td><label class="s101-ch"><input type="checkbox" data-s101-chiuso data-d="${date}" ${ch?'checked':''} ${dis}> chiuso</label></td>
   <td>${what}${fo&&!ch?`${what?'<br>':''}<small class="u-muted">${esc(fo)}</small>`:''}</td>
   <td>${x?.ore?oreSelect(D,x,dis):''}${own&&!dis?`<button type="button" class="ds-btn link" data-s101-solito="${date}">Torna al solito</button>`:''}</td></tr>`;}).join('');
 return `<table class="u-tab s101-days s101-opens"><thead><tr><th>Giorno</th><th>Apre</th><th>Chiude</th><th></th><th>Che cosa cambia</th><th>Ore dei dipendenti</th></tr></thead><tbody>${rows}</tbody></table><p class="u-err" data-s101-operr role="alert"></p>`;}
const isEv=e=>!!e&&(e.type==='Chiusura'||!!(e.from&&e.to));
/** Scrive l'orario di una data come fa il Calendario annuale: uguale a quello ereditato = nessuna eccezione. */
function setOpening(D,date,f){const G=C(),inh=G.resolveDay(D,date).orari.v,ev=eventOf(D,date),ck=(t,e)=>root.GOPVWeek?.clock?root.GOPVWeek.clock(String(t||''),e):t;
 let want=null;if(f.chiuso)want={chiuso:true};else if(!f.solito){const a=ck(f.a),b=ck(f.b,true);if(!a||!b||a>=b)throw new Error('Scrivi apertura e chiusura, per esempio 10:00 e 21:00.');want={a,b};}
 const eq=want&&!!want.chiuso===!!inh?.chiuso&&(want.chiuso||want.a===inh?.a&&want.b===inh?.b);
 const old=D.produttivita?.annual86?.overrides?.[G.monday(date)]?.events;if(old)delete old[G.dow(date)];// eccezione vecchia della settimana: varrebbe più di quella scritta ora
 if(!want||eq){if(isEv(ev))G.setDayOpening(D,date,null);}else G.setDayOpening(D,date,want);
 if(G.setClosureTreatment&&!(want||inh)?.chiuso)G.setClosureTreatment(D,date,null);}
/** D-438: turni fissi adattati (o da decidere) nei giorni con orario diverso. */
function fissiHtml(D,dis){const X=root.GOPVFissi;if(!X)return '';let L=[];try{L=X.plan(D).items;}catch(_){return '';}if(!L.length)return '';
 const h=m=>root.GOPVHours.hm(m/60),fl=L=>L.reduce((t,[a,b])=>t+b-a,0),n=L.filter(x=>x.stato==='segnala').length;
 const btn=(k,x,t,c='sec')=>dis?'':`<button type="button" class="ds-btn ${c}" data-s101-fisso="${k}" data-n="${esc(x.n)}" data-g="${x.g}">${t}</button>`;
 return `<div class="s101-card" data-s101="fissi"><h2>Turni fissi nei giorni con orario diverso${n?` <span class="u-chip warn">${n} da decidere</span>`:''}</h2>
  <p class="u-note">Il turno della scheda non cambia: vale solo per la data indicata.</p>
  <table class="u-tab s101-days"><thead><tr><th>Persona</th><th>Giorno</th><th>Turno fisso</th><th>In quel giorno</th><th>Ore</th><th></th></tr></thead><tbody>${L.map(x=>{const fe=fl(x.ferie||[]),perso=fl(x.prima)-fl(x.dopo);
   const now=x.stato==='mano'?(x.cur?.length?`<b>${esc(X.txt(x.cur))}</b> <small class="u-muted">deciso a mano</small>`:'<span class="u-chip warn">da scrivere a mano</span>'):x.stato==='auto'?`<b>${esc(X.txt(x.dopo))}</b>`:'<span class="u-chip warn">da decidere</span>';
   const ore=x.stato==='auto'?(x.senza_ferie?'ferie tolte a mano':fe?`${h(fe)} a ferie`:'nessuna ora persa'):x.stato==='segnala'?`${esc(x.motivo)}`:'';
   const act=x.stato==='auto'?btn('mano',x,'Gestisco a mano'):x.stato==='mano'?`${btn('cella',x,'Apri il giorno')} ${btn('auto',x,`Adatta a ${esc(X.txt(x.dopo))}`)}`:`${x.corto||x.occupato?'':btn('auto',x,`Adatta a ${esc(X.txt(x.dopo))}${perso?`, ${h(perso)} a ferie`:''}`)} ${btn('mano',x,'Gestisco a mano')}`;
   return `<tr data-s101-f="${esc(x.n+'|'+x.g)}" data-stato="${x.stato}"><td><b>${esc(x.n)}</b></td><td>${DL[x.g]} ${esc(dm(x.date))}</td><td>${esc(x.k+' '+X.txt(x.prima))}</td><td>${now}</td><td>${ore}</td><td>${act}</td></tr>`;}).join('')}</tbody></table></div>`;}
function prepHtml(D){try{D=D||st();if(!D?.week_start)return '';const dis=finalWeek(D)?'disabled':'';
 const sd=specialDays(D);let M=null;try{M=root.GOPVWeek?.model?root.GOPVWeek.model(D):null;}catch(_){}
 // revisione 22/12: solo chi riceve un orario (p.excl = non pianificato da Colab, ui90-week-model), stesso totale della Pianificazione.
 const inP=p=>!p.excl;
 const contract=M?M.people.filter(inP).reduce((t,p)=>t+(p.contract||0),0):0,due=M?M.people.filter(inP).reduce((t,p)=>t+(p.due||0),0):0;
 const days=openHtml(D,sd,dis);
 const hours=M&&contract?`<p class="u-note" data-s101-ore-sett>Ore da pianificare: <b>${H1(due)} h</b>${Math.abs(contract-due)>0.01?` (contratti ${H1(contract)} h; la differenza sono assenze e giorni chiusi che scalano le ore)`:''}.</p>`:'';
 const abs=M?M.people.filter(p=>p.absDays>0):[];
 const absH=abs.length?`<ul class="s101-list">${abs.slice(0,12).map(p=>`<li><b>${esc(p.name)}</b> ${DAYS.filter(g=>p.days[g].kind==='abs'||p.days[g].kind==='mix').map(g=>`${DL[g]} ${esc(String(p.days[g].text||'').toLowerCase())}`).join(' · ')}</li>`).join('')}${abs.length>12?`<li>e altre ${abs.length-12} persone</li>`:''}</ul>`:'<p class="u-note">Nessuna assenza registrata.</p>';
 let bud='';try{const b=C()?.weekBudget?C().weekBudget(D):null;if(b){const miss=b.days.filter(d=>!d.chiuso&&d.v==null).length;
  bud=`<p>${b.totale>0?`<b>${fmt(b.totale)} €</b> nella settimana`:'Nessun budget ricavi'}${b.totale>0?(b.ufficiale?' (ufficiale)':' (stimato dal budget della settimana)'):''}${miss?` · <span class="u-chip warn">${miss} ${miss===1?'giorno aperto senza budget':'giorni aperti senza budget'}</span>`:''}</p>`;}}catch(_){}
 let lav='';try{const Rs=R();if(Rs?.hasActivities?.(D)){const occ=Rs.occurrences(D,D.week_start,Rs.openFromCfg(D)),todo=Rs.toComplete?Rs.toComplete(D):[];
  const n=new Set(occ.map(o=>o.id)).size,m=occ.reduce((t,o)=>t+(o.ore_persona_min||0),0);
  lav=`<p>${n} ${n===1?'attività':'attività'} · ${hp(m)} di lavoro${todo.length?` · <span class="u-chip bad">da completare: ${esc(todo.map(x=>x.nome).join(', '))}</span>`:''}</p>`;}else lav='<p class="u-note">Nessuna attività operativa.</p>';}catch(_){}
 const link=(fn,args,t)=>`<button type="button" class="ds-btn link" data-s101-go="${esc(JSON.stringify([fn,args||[]]))}">${t}</button>`;
 return `<section class="s101-prep" data-s101="prep" aria-label="Riepilogo della settimana">
  <div class="s101-card" data-s101="apertura"><h2>Orari del negozio questa settimana</h2>${days}${hours}<p class="u-note">Quello che cambi qui vale solo per quella data ed è lo stesso del Calendario annuale. Le giornate con più ingressi del solito (es. la vigilia) si impostano nel ${link('gopvOpenCalendar',[{view:'mese',tab:'orari'}],'Calendario annuale →')}, cliccando sul giorno.</p></div>
  ${fissiHtml(D,dis)}
  ${ripHtml(D,dis)}
  <div class="s101-grid">
   <div class="s101-card"><h2>Assenze</h2>${absH}${link('v68ShowPeople',['ferie'],'Ferie e assenze →')}</div>
   <div class="s101-card"><h2>Budget e produttività</h2>${bud||'<p class="u-note">—</p>'}${prodHtml(D,M)}${link('v68ShowDemand',['prod'],'Budget e produttività →')}</div>
   <div class="s101-card"><h2>Lavori della settimana</h2>${lav}${link('gopvShowLavori',[],'Lavori della settimana →')}</div>
  </div></section>`;}catch(e){console.warn('Riepilogo settimana',e);return '';}}

// ───────────────────────── Controllo di produttività della settimana (indicatore, non guida il motore) ─────────────────────────
/** {sales, due, planned, target, targetSrc, attesa, pianificata, oreBudget, diff}: ore della settimana confrontate con quelle che
 *  il budget ricavi permette all'obiettivo di produttività (Il negozio › Regole e presidi › Negozio; senza obiettivo: la
 *  produttività a budget della settimana, ricavi ÷ ore disponibili da FTE a budget). */
function prodCheck(D,M){D=D||st();const num=v=>{const n=root.GOPV86?.numeric?root.GOPV86.numeric(v,'itMoney'):Number(v);return Number.isFinite(n)?n:0;};
 const pr=D.produttivita||{},sales=(pr.giorni||[]).reduce((a,x)=>a+num(x?.ricavi_bdg),0);
 if(!M){try{M=root.GOPVWeek?.model?root.GOPVWeek.model(D):null;}catch(_){M=null;}}
 const due=M?M.due:0,planned=M?M.planned:0,t1=Number(D.wfm_v69?.config?.target_productivity)||0,t2=Number(pr.prod_bdg)||0;
 const target=t1||t2,targetSrc=t1?'obiettivo del negozio':t2?'produttività a budget della settimana':'';
 const oreBudget=target>0&&sales>0?sales/target:0;
 return {sales,due,planned,target,targetSrc,attesa:due>0&&sales>0?sales/due:0,pianificata:planned>0&&sales>0?sales/planned:0,oreBudget,diff:oreBudget?due-oreBudget:0};}
/** D-394 (Marco 21/12 16:56): totale delle percentuali scritte a mano, aggiornato mentre si scrive (verde a 100%). */
function pctNum(v){const n=Number(String(v??'').trim().replace(',','.'));return Number.isFinite(n)&&n>0?n:0;}
function pctTotHtml(t,dirty){const r=Math.round(t*10)/10,d=Math.round((100-r)*10)/10,ok=Math.abs(d)<0.05,f=v=>fmt(v,v%1?1:0);
 const chip=ok?'<span class="u-chip ok">a posto</span>':r<=0?'<span class="u-chip bad">scrivi le percentuali</span>':`<span class="u-chip bad">${d>0?'mancano '+f(d)+'%':'avanzano '+f(-d)+'%'}</span>`;
 return `<div class="s101-tot ${ok?'ok':'bad'}" data-s101-pct-tot><b>Totale: ${f(r)}%</b> ${chip}${dirty?' <span class="u-muted">· non ancora applicato: premi «Applica le percentuali»</span>':''}</div>
 <p class="u-note" data-s101-pct-help>Il totale deve fare 100%: ogni giorno riceve quella quota delle ore che restano dopo le regole. Se non fa 100%, le quote vengono riportate in proporzione (es. totale 110%: ogni giorno × 100/110) e la colonna «Ore obiettivo» mostra il risultato. Un giorno vuoto o a 0 riceve solo le ore dei minimi.</p>`;}
/** D-388: scelta immediata di come dividere tra i giorni le ore che restano dopo le regole. */
function ripHtml(D,dis){const K=root.GOPV100Curve;if(!K?.ripWeek)return '';let m=null;try{m=K.compute(D);}catch(_){return '';}
 const r=K.ripWeek(D),S=m.summary,rp=S.ripartizione||{},pg=S.per_giorno||{},open=DAYS.filter(g=>pg[g]?.aperto);if(!open.length)return '';
 const inTot=open.reduce((t,g)=>t+(pg[g].ingressi||0),0),obTot=open.reduce((t,g)=>t+(pg[g].obiettivo||0),0);
 const pct=x=>fmt(x*100,0)+'%';
 const opts=K.RIP.map(k=>`<label class="s101-seg ${r.mode===k?'on':''}"><input type="radio" name="s101rip" value="${k}" data-s101-rip ${r.mode===k?'checked':''} ${dis}> ${esc(K.RIP_LABEL[k])}</label>`).join('');
 const man=r.mode==='manuale';
 const crit=g=>man?`<input type="text" inputmode="decimal" data-s101-pct="${g}" value="${r.pct?.[g]!=null?esc(String(r.pct[g]).replace('.',',')):''}" ${dis} style="width:52px">%`
  :rp.share?pct(rp.share[g]||0):'—';
 const head=r.mode==='ricavi'?'Quota ricavi':r.mode==='manuale'?'Quota scelta':'';
 const note=rp.fallback?`<p class="u-chip warn" data-s101-rip-fallback>${r.mode==='ricavi'?'Mancano i ricavi a budget della settimana: per ora le ore seguono gli ingressi. Inseriscili nel Calendario annuale › Budget ricavi.':'Scrivi le percentuali dei giorni e premi Applica: finché mancano, le ore seguono gli ingressi.'}</p>`
  :r.mode==='ricavi'&&rp.src==='calendario_stimato'?'<p class="u-note">Alcuni giorni non hanno il ricavo ufficiale: la loro quota è stimata dal budget della settimana.</p>':'';
 return `<div class="s101-card" data-s101="rip"><h2>Come dividere le ore tra i giorni</h2>
  <p class="u-note">${r.mode==='ricavi'?'Previsione: ogni giorno riceve ore in proporzione al suo budget, poi dentro il giorno seguono la curva degli ingressi. Il presidio minimo è la soglia sotto cui non si scende.':'Prima si coprono le regole (presidio minimo, reparti, attività nella loro fascia, chiavi e cassa). Le ore che restano si dividono tra i giorni così, poi dentro il giorno seguono la curva degli ingressi.'}</p>
  <div class="s101-segs" role="radiogroup" aria-label="Criterio">${opts}</div>${r.own?'<p class="u-note">Scelta solo per questa settimana · predefinito in Regole e presidi: '+esc(K.RIP_LABEL[K.ripGeneral(D)])+'.</p>':''}${note}
  ${inTot>0||man||(r.mode==='ricavi'&&!rp.fallback)?'':'<p class="u-chip warn" data-s101-noin>Ingressi della settimana non inseriti: le ore si dividono in parti uguali tra i giorni aperti. Inseriscili in Budget e produttività (curva ingressi) o con l’Excel dell’anno.</p>'}
  <table class="u-tab s101-rip"><thead><tr><th>Giorno</th><th class="n">Quota ingressi</th>${head?`<th class="n">${head}</th>`:''}<th class="n">Ore obiettivo</th><th class="n" title="Minimo di presidio del negozio per le ore di apertura. I minimi dei reparti si controllano più sotto.">di cui minimo del negozio</th></tr></thead><tbody>
  ${open.map(g=>`<tr><td>${DL[g]}</td><td class="n">${inTot>0?pct((pg[g].ingressi||0)/inTot):'—'}</td>${head?`<td class="n">${crit(g)}</td>`:''}<td class="n"><b>${H1(pg[g].obiettivo||0)} h</b>${obTot>0?` <small class="u-muted">(${pct((pg[g].obiettivo||0)/obTot)})</small>`:''}</td><td class="n">${H1(pg[g].minimo||0)} h</td></tr>`).join('')}
  </tbody></table>${obTot>0?`<p class="u-note" data-s101-obtot>Totale ${H1(obTot)} h di vendita da distribuire: solo chi conta in sala, senza le ore delle attività e di chi non è in sala (es. magazzino).</p>`:''}${man?pctTotHtml(open.reduce((a,g)=>a+(Number(r.pct?.[g])||0),0),false):''}${man&&!dis?'<button type="button" class="ds-btn" data-s101-ripapply>Applica le percentuali</button>':''}</div>`;}
function prodHtml(D,M,o={}){const x=prodCheck(D,M);if(!x.sales)return '<p class="u-note">Senza budget ricavi non si può controllare la produttività.</p>';
 const f1=H1,
  // D-404: con l'orario incompleto ricavi ÷ ore già scritte dà un numero senza senso (57.664 €/h con 4 ore): come Home e
  // Pianificazione, finché mancano ore si mostra la produttività a orario completo.
  inc=!!o.pianificata&&x.planned>0&&!!root.GOPVUI?.provisional?.(x.planned,x.due,x.sales)?.incomplete,pl=!!o.pianificata&&x.planned>0&&!inc,H=pl?x.planned:x.due,P=pl?x.pianificata:x.attesa;
 let s=`<p data-s101-prod>${pl?'Produttività dell’orario pianificato':'Produttività attesa a orario completo'}: <b>${fmt(P,1)} €/h</b> (${fmt(x.sales)} € ÷ ${f1(Math.round(H*10)/10)} h ${pl?'pianificate':'da pianificare'})`;
 if(x.target){const d=Math.round((H-x.oreBudget)*10)/10;s+=` · ${esc(x.targetSrc)} ${fmt(x.target,1)} €/h: il budget permette ${f1(Math.round(x.oreBudget*10)/10)} h${Math.abs(d)>=0.5?`, <span class="u-chip ${d>0?'warn':'ok'}">${d>0?f1(d)+' h in più':f1(-d)+' h in meno'}</span>`:' <span class="u-chip ok">in linea</span>'}`;}
 else s+=` · <span class="u-muted">imposta l’obiettivo di produttività in Regole e presidi › Negozio</span>`;
 return s+'.</p>'+(inc?`<p class="u-note" data-r2312="prod-incompleto">Orario incompleto: ${f1(Math.round(x.planned*10)/10)} h scritte su ${f1(Math.round(x.due*10)/10)}. La produttività dell’orario si vede quando le ore ci sono tutte.</p>`:'');}

// ───────────────────────── Lavori della settimana ─────────────────────────
function weekDays(D){return DAYS.map((g,i)=>({g,date:add(D.week_start,i)}));}
function occLabel(o){if(o.modalita==='fissa')return hh(o.da)+'–'+hh(o.a);if(o.modalita==='matrice'&&o.fasce?.length)return o.fasce.map(f=>hh(f.a)+'–'+hh(f.b)).join('\n');
 if(o.modalita==='fascia')return `${hp(o.durata_min)} tra ${hh(o.da)} e ${hh(o.a)}`;return hp(o.durata_min||o.ore_persona_min);}
function renderLav(ctx,D){const Rs=R();if(!Rs||!D?.week_start)return '<div class="u-page"><p class="u-note">Scegli una settimana.</p></div>';
 const wd=weekDays(D),occ=Rs.occurrences(D,D.week_start,Rs.openFromCfg(D)),cat=Rs.catalog(D).filter(a=>a&&a.stato!=='archiviata');
 const lock=finalWeek(D),ids=[...new Set(occ.map(o=>o.id))],weekly=occ.filter(o=>!o.giorno);
 const ex=a=>(a.eccezioni||[]).filter(e=>e.data>=D.week_start&&e.data<=add(D.week_start,6));
 const assigned=(id,g)=>(D.entries?.[g]||[]).filter(r=>(r?.attivita||[]).some(x=>x.id===id)).map(r=>r.dipendente);
 const rows=cat.filter(a=>ids.includes(a.id)||ex(a).length).map(a=>{const todo=Rs.needsPeople?Rs.needsPeople(a):false,named=Rs.namedPeople?Rs.namedPeople(a):[];
  const cells=wd.map(({g,date})=>{const o=occ.find(x=>x.id===a.id&&x.giorno===g),e=ex(a).find(x=>x.data===date);
   if(o){const who=assigned(a.id,g);return `<td class="s101-c on"><b>${esc(occLabel(o))}</b><small>${esc(hp(o.ore_persona_min))}${o.persone_min>1?` · ${o.persone_min} pers.`:''}</small>${who.length?`<small class="u-muted">${esc(who.join(', '))}</small>`:''}
     ${lock||!o.data?'':`<button type="button" class="ds-btn link" data-u="lav-skip" data-id="${esc(a.id)}" data-d="${o.data}" title="Elimina solo in questa data" aria-label="Elimina solo in questa data">elimina</button>`}</td>`;}
   if(e)return `<td class="s101-c off"><small>${e.tipo==='annulla'?'eliminata':e.tipo==='sposta'?'spostata al '+esc(dm(e.nuova_data)):'modificata'}</small>${lock?'':`<button type="button" class="ds-btn link" data-u="lav-unex" data-id="${esc(a.id)}" data-d="${e.data}">ripristina</button>`}</td>`;
   return '<td class="s101-c"></td>';}).join('');
  const w=weekly.filter(o=>o.id===a.id);
  return `<tr data-s101-att="${esc(a.id)}"><th scope="row"><span class="dot" style="background:${esc(a.colore||'#888')}"></span>${esc(a.nome)}
   <small>${todo?'<span class="u-chip bad">da completare: nessuna persona indicata</span>':(a.persone?.tutti?`tutti${(a.persone.escluse||[]).length?' tranne '+a.persone.escluse.length:''}`:`${named.length} ${named.length===1?'persona indicata':'persone indicate'}`)}${a.obbligatoria===false?' · facoltativa':''}</small>
   ${w.length?`<small>${esc(w.map(o=>occLabel(o)+' nella settimana').join(' · '))}</small>`:''}
   <button type="button" class="ds-btn link" data-u="lav-open" data-id="${esc(a.id)}">${todo?'Scegli chi lo fa →':'Dettagli →'}</button>${lock?'':` <button type="button" class="ds-btn link" data-u="lav-del" data-id="${esc(a.id)}">Elimina…</button>`}</th>${cells}</tr>`;}).join('');
 const tpl=R().ESEMPI||[];
 const form=lock?'':`<details class="s101-card s101-new" ${ctx.newOpen?'open':''}><summary data-u="lav-newtoggle">+ Lavoro solo per questa settimana</summary>
  <div class="u-form s101-form" data-draft="lav-nuovo"><label class="u-field"><span>Che cosa</span><input type="text" data-lav="nome" list="s101-tpl" value="${esc(ctx.nf?.nome||'')}" placeholder="es. Inventario calzature"><datalist id="s101-tpl">${tpl.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
   <label class="u-field"><span>Giorno</span><select data-lav="data">${wd.map(({g,date})=>`<option value="${date}" ${(ctx.nf?.data||D.week_start)===date?'selected':''}>${DL[g]} ${esc(dm(date))}</option>`).join('')}</select></label>
   <label class="u-field"><span>Dalle</span><input type="text" data-lav="da" value="${esc(ctx.nf?.da||'09:00')}" style="width:72px"></label>
   <label class="u-field"><span>Alle</span><input type="text" data-lav="a" value="${esc(ctx.nf?.a||'11:00')}" style="width:72px"></label>
   <label class="u-field"><span>Persone</span><input type="number" data-lav="n" min="1" max="20" value="${esc(ctx.nf?.n||1)}" style="width:64px"></label>
   <label class="u-field"><span>Chi lo può fare</span><select data-lav="chi"><option value="tutti" ${(ctx.nf?.chi||'tutti')==='tutti'?'selected':''}>Tutti</option><option value="dopo" ${ctx.nf?.chi==='dopo'?'selected':''}>Scelgo dopo</option></select></label>
   <button type="button" class="ds-btn" data-u="lav-add">Aggiungi</button></div>
  ${ctx.err?`<p class="u-err" role="alert">${esc(ctx.err)}</p>`:''}<p class="u-note">Vale solo per la data scelta. «Tutti» = chiunque in servizio, anche chi verrà assunto; con «Scelgo dopo» resta «da completare» finché non indichi le persone.</p></details>
  <p class="s101-rec"><button type="button" class="ds-btn sec" data-u="lav-newrec">+ Nuova attività ricorrente</button> <small class="u-note">si ripete da sola nelle settimane (es. scarico ogni lunedì): si imposta una volta nel catalogo</small></p>`;
 let bal='';try{bal=root.GOPV100Att?.balanceHtml?root.GOPV100Att.balanceHtml(D,occ):'';}catch(_){}
 return '<div class="u-page lav101">'+U.head({title:'Lavori della settimana',sub:`${esc(U.weekLabel?U.weekLabel(D):D.week_start)} · chi è in un lavoro non conta nel presidio vendita, salvo diversa scelta.${lock?' <b>Settimana validata o pubblicata: sola lettura.</b>':''}`,
  actions:`<button type="button" class="ds-btn sec" ${U.go('gopvShowAttivita',[])}>Catalogo attività →</button>`})+
  (rows?`<div class="s101-scroll"><table class="u-tab s101-lav"><thead><tr><th>Lavoro</th>${wd.map(({g,date})=>`<th>${DL[g]} ${esc(dm(date))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
   :`<p class="u-note">Nessun lavoro in programma questa settimana. Le attività ricorrenti si creano una volta nel catalogo e compaiono qui da sole.</p>`)+form+bal+'</div>';}
function readForm(box){const q=k=>box.querySelector(`[data-lav="${k}"]`)?.value?.trim()??'';return {nome:q('nome'),data:q('data'),da:q('da'),a:q('a'),n:q('n'),chi:q('chi')||'tutti'};}
const tm=t=>{const m=/^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(String(t||'').trim());return m?(+m[1])*60+ +m[2]:null;};
function actionLav(act,b,e,ctx,box){const Rs=R(),D=st();ctx.err='';
 if(act==='lav-newtoggle'){ctx.newOpen=!ctx.newOpen;return;}
 if(act==='lav-newrec')return void (async()=>{const nome=String(await root.GOPVDialog.prompt('Nome dell’attività ricorrente\nPer esempio: Scarico merce',{ok:'Crea'})||'').trim();if(!nome)return;
  const g='LUN';let res=null;
  U.commit(D=>{const x=Rs.blank({nome,modalita:'fissa',ora_da:'07:00',ora_a:'09:00',ricorrenza:{tipo:'giorni',giorni:[g],ogni_n:2,inizio:'',date:[],giorno_mese:1}});
   if(/riassort/i.test(nome))x.presidio_vendita=true;res=Rs.upsert(D,x);Rs.ensure?.(D);});
  if(!res?.ok){ctx.err=(res?.errors||['Attività non salvata.']).join(' ');U.rerender();return;}
  root.gopvOpenAttivita?.(res.id);})();
 if(act==='lav-open'){root.gopvOpenAttivita?.(b.dataset.id);return;}
 if(act==='lav-del'){root.GOPV100Att?.askRemove(b.dataset.id);return;}
 if(act==='lav-skip'){if(root.GOPV100Att?.doRemove){root.GOPV100Att.doRemove(b.dataset.id,'giorno',b.dataset.d);return;}U.commit(D=>{Rs.setException(D,b.dataset.id,{data:b.dataset.d,tipo:'annulla'});Rs.ensure?.(D);});return;}
 if(act==='lav-unex'){U.commit(D=>{Rs.clearException(D,b.dataset.id,b.dataset.d);Rs.ensure?.(D);});return;}
 if(act==='lav-add'){const f=readForm(box);ctx.nf=f;const a=tm(f.da),z=tm(f.a),n=Math.max(1,Math.min(20,Math.round(Number(f.n)||1)));
  if(!f.nome){ctx.err='Scrivi che lavoro è (es. Inventario calzature).';U.rerender();return;}
  if(a==null||z==null||z<=a){ctx.err='Orario non valido: «alle» deve essere dopo «dalle» (formato 09:00).';U.rerender();return;}
  let res=null;U.commit(D=>{const x=Rs.blank({nome:f.nome,modalita:'fissa',ora_da:hh(a),ora_a:hh(z),persone_min:n,persone_desiderate:n,persone_max:n,ricorrenza:{tipo:'una_tantum',date:[f.data],giorni:[]}});if(f.chi!=='dopo')x.persone=Object.assign({},x.persone,{tutti:true});
   if(/riassort/i.test(f.nome))x.presidio_vendita=true;res=Rs.upsert(D,x);Rs.ensure?.(D);});
  if(!res?.ok){ctx.err=(res?.errors||['Lavoro non salvato.']).join(' ');U.rerender();return;}
  ctx.nf=null;ctx.newOpen=false;U.draftDone('lav-nuovo');U.rerender();return;}}
U.screen({id:'lav101',title:'Lavori della settimana',panels:['lav101'],render:renderLav,action:actionLav,
 sig:(D,c)=>JSON.stringify([D.week_start,D.week_status_by_week?.[D.week_start],D.attivita_v100,Object.keys(D.turni_db||{}),D.scheduler_cfg?.chiuso_gg,c.err,c.newOpen,
  Object.values(D.entries||{}).map(L=>(L||[]).map(r=>[r?.dipendente,r?.attivita,r?.causale,r?.e1,r?.u1]))])});
function showPanel(id){let p=document.getElementById('p-'+id);const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-'+id;p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;}
root.gopvShowLavori=()=>showPanel('lav101');
if(typeof root.switchTab==='function'&&!root.switchTab.__lav101){const prev=root.switchTab;
 root.switchTab=function(id){if(id==='lav101')return root.gopvShowLavori();return prev.apply(this,arguments);};root.switchTab.__lav101=true;}

// ───────────────────────── Eventi del riepilogo in Prepara (pagina disegnata da prepare94) ─────────────────────────
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{const t=e.target;if(!t?.dataset?.s101Ore)return;const date=t.dataset.s101Ore,v=t.value;
  try{U.commit(D=>{const G=C(),gen=G.generalTreatment(D.scheduler_cfg),inh=(()=>{const st0=G.store(D)||{};const x=G.closureTreatment({...D,calendario_v330:{...st0,chiusure_ore:{}}},date,eventOf(D,date));return x.v||gen;})();
   G.setClosureTreatment(D,date,v===inh?null:v);});}catch(x){console.warn(x);}
  try{root.GOPV94Prepare?.render?.(true);}catch(_){}});
 // D-439: orari del negozio della settimana; D-438: turni fissi adattati
 const redraw=()=>{try{root.GOPV94Prepare?.render?.(true);}catch(_){}};
 document.addEventListener('change',e=>{const t=e.target;if(!t?.dataset||!(t.dataset.s101Ora||t.hasAttribute('data-s101-chiuso')))return;const tr=t.closest('tr'),q=k=>tr.querySelector(`[data-s101-ora="${k}"]`).value.trim(),ch=tr.querySelector('[data-s101-chiuso]').checked,date=t.dataset.d;
  const f={chiuso:ch,a:q('a'),b:q('b')};if(!ch&&t.hasAttribute('data-s101-chiuso')&&!f.a&&!f.b){const v=[C().resolveDay(st(),date).orari.v].find(x=>x&&!x.chiuso);f.a=v?.a||st().scheduler_cfg?.apertura||'09:00';f.b=v?.b||st().scheduler_cfg?.chiusura||'21:00';}
  try{const c={...st(),produttivita:JSON.parse(JSON.stringify(st().produttivita||{})),calendario_v330:JSON.parse(JSON.stringify(st().calendario_v330||null))};setOpening(c,date,f);}
  catch(x){const er=t.closest('.s101-card')?.querySelector('[data-s101-operr]');if(er)er.textContent=x.message;return;}
  U.commit(D=>setOpening(D,date,f));redraw();});
 document.addEventListener('click',e=>{const s=e.target.closest?.('[data-s101-solito]'),b=e.target.closest?.('[data-s101-fisso]');
  if(s){U.commit(D=>setOpening(D,s.dataset.s101Solito,{solito:true}));redraw();return;}
  if(!b)return;const {n,g}=b.dataset,k=b.dataset.s101Fisso,X=root.GOPVFissi;if(k==='cella'){root.v68ShowPlanning?.(g);return;}
  U.commit(D=>k==='mano'?X.manual(D,n,g):X.adapt(D,n,g));try{root.renderDay?.(g);}catch(_){}redraw();});
 // D-388: criterio di ripartizione tra i giorni (subito, senza passare dalle Regole)
 const ripErr=x=>{try{root.notify?.(x.message||String(x));}catch(_){}};
 document.addEventListener('change',e=>{const t=e.target;if(!t?.hasAttribute?.('data-s101-rip'))return;const K=root.GOPV100Curve;
  try{U.commit(D=>{let pct;if(t.value==='manuale'&&!K.ripWeek(D).pct){const m=K.compute(D).summary.per_giorno,tot=DAYS.reduce((a,g)=>a+(m[g]?.aperto?m[g].ingressi||0:0),0);
    if(tot>0)pct=Object.fromEntries(DAYS.filter(g=>m[g]?.aperto).map(g=>[g,Math.round((m[g].ingressi||0)/tot*1000)/10]));}
   K.setRipWeek(D,D.week_start,t.value,pct);});}catch(x){ripErr(x);}
  try{root.GOPV94Prepare?.render?.(true);}catch(_){}});
 // D-394: totale in diretta mentre si scrivono le percentuali
 document.addEventListener('input',e=>{const t=e.target;if(!t?.dataset?.s101Pct)return;const box=t.closest('[data-s101="rip"]'),el=box?.querySelector('[data-s101-pct-tot]');if(!el)return;
  const tot=[...box.querySelectorAll('[data-s101-pct]')].reduce((a,i)=>a+pctNum(i.value),0);
  const w=document.createElement('div');w.innerHTML=pctTotHtml(tot,true);el.replaceWith(w.firstElementChild);});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-s101-ripapply]');if(!b)return;e.preventDefault();const K=root.GOPV100Curve,box=b.closest('[data-s101="rip"]');
  const pct=Object.fromEntries([...box.querySelectorAll('[data-s101-pct]')].map(i=>[i.dataset.s101Pct,i.value.trim()]));
  try{U.commit(D=>K.setRipWeek(D,D.week_start,'manuale',pct));root.notify?.('Percentuali dei giorni applicate.');}catch(x){ripErr(x);}
  try{root.GOPV94Prepare?.render?.(true);}catch(_){}});
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-s101-go]');if(!b)return;e.preventDefault();try{const [fn,args]=JSON.parse(b.dataset.s101Go);U.run(fn,args);}catch(_){}});
 const css=document.createElement('style');css.textContent=`.s101-prep{margin:6px 0 14px}.s101-card{background:#fff;border:1px solid #dfe6ec;border-radius:10px;padding:10px 14px;margin:0 0 10px}
.s101-card h2{font-size:15px;margin:0 0 6px}.s101-segs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.s101-seg{border:1px solid #c9d5e0;border-radius:18px;padding:5px 12px;cursor:pointer;font-size:13px;background:#f7f9fb}.s101-seg.on{border-color:#1f5fa8;background:#e8f0fa;font-weight:600}.s101-seg input{margin:0 4px 0 0}.s101-rip{max-width:760px}.s101-tot{margin:8px 0 4px;padding:6px 10px;border-radius:6px;font-size:14px}.s101-tot.ok{background:#e8f5e9;border:1px solid #66bb6a}.s101-tot.bad{background:#fdecea;border:1px solid #e57373}.s101-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.s101-grid .s101-card{margin:0}
.s101-days td,.s101-days th{padding:4px 8px;vertical-align:middle}.s101-days select{max-width:100%}.s101-list{margin:0 0 6px;padding-left:18px;font-size:13px}
.s101-opens{max-width:980px}.s101-ora{width:64px}.s101-opens tr.diff td{background:#fff8e6}.s101-ch{white-space:nowrap;font-size:13px}
.s101-scroll{overflow-x:auto;margin-bottom:12px}.s101-lav{min-width:860px;table-layout:fixed;border-collapse:collapse}.s101-lav th:first-child{width:220px}
.u-tab.s101-lav th,.u-tab.s101-lav td{white-space:normal;border:1px solid #e3e9ef;padding:6px;vertical-align:top;font-size:12.5px;overflow-wrap:anywhere}.s101-c b{white-space:pre-line}
.lav101 .att-bal{width:100%;max-width:860px}.lav101 .att-bal td{text-align:left}.lav101 .att-bal td.n{text-align:right;white-space:nowrap}.s101-lav th small,.s101-c small{display:block;margin-top:2px}
.s101-lav .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}.s101-c.on{background:#f3f7fb}.s101-c.off{background:repeating-linear-gradient(135deg,#fafafa 0 4px,#f0f0f0 4px 8px);color:#78909c}
.s101-form{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end}.s101-new summary{cursor:pointer;font-weight:600}
@media(max-width:1100px){.s101-grid{grid-template-columns:1fr}}`;document.head.append(css);}

const api={setOpening,openHtml,fissiHtml,prepHtml,specialDays,renderLav,prodCheck,prodHtml};
root.GOPVSettimana101=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
