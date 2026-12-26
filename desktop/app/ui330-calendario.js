/* Calendario annuale del negozio — interfaccia (P1-6, D-335…D-339) sul modello a strati di calendario330.js (GOPVCal).
 * Una sola schermata (A · Configurazione › Calendario annuale) per aperture, budget ricavi giornaliero, Money Time e presidio
 * generale: viste Anno / Mese / Settimana, schede per argomento, provenienza di ogni valore (G generale, P periodo,
 * F festività, S eccezione settimana, D eccezione del giorno, E evento del libro annuale), settimane validate o pubblicate
 * in sola lettura (🔒, valori fotografati). Le scritture passano solo dalle funzioni di GOPVCal; ogni modifica ricalcola
 * subito tutto il programma perché controllo, Colab e produttività leggono GOPVWeekAudit.effectiveConfig → GOPVCal.patchConfig.
 * Mockup approvato: /mnt/project-files/calendario/proposta.html (periodi sovrapposti: vince il più corto).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const C=()=>root.GOPVCal;
const {esc}=U;
const MESI=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const GG=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
const TABS=[['orari','Orari di apertura'],['budget','Budget ricavi'],['mt','Ingressi e Money Time'],['presidio','Presidio generale'],['tutto','Tutto']];
const LEG={G:'generale',P:'periodo',F:'festività',S:'eccezione settimana',D:'eccezione del giorno',E:'evento del giorno',Z:'settimana validata'};
const pad=n=>String(n).padStart(2,'0');
const ds=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
const money=v=>v==null?'—':Math.round(v).toLocaleString('it-IT')+' €';
const dLabel=s=>new Date(s+'T12:00:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const short=s=>new Date(s+'T12:00:00').toLocaleDateString('it-IT',{day:'numeric',month:'short'});
// UX-13: provenienza con simboli colorati, non lettere (si confondevano con le fasi A–G della settimana).
const ICON={P:'▬',F:'★',S:'◧',D:'●',E:'◆',Z:'🔒'};
const badge=(src,title)=>src&&src!=='G'?`<span class="c330-b s-${src}" data-src="${src}" title="${esc(title||LEG[src]||'')}" aria-label="${esc(LEG[src]||'')}">${ICON[src]||'•'}</span>`:'';
const fmtO=o=>!o?'—':o.chiuso?'chiuso':`${o.a}–${o.b}`;
const shortO=o=>!o?'—':o.chiuso?'chiuso':`${o.a.replace(/:00$/,'').replace(/^0/,'')}–${o.b.replace(/:00$/,'').replace(/^0/,'')}`;

function css(){if(document.getElementById('c330-css'))return;const s=document.createElement('style');s.id='c330-css';s.textContent=`
.c330-wrap{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px;align-items:start}
.c330-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.c330-h{font-size:12px;color:#607d8b;text-align:center;padding:2px 0}
.c330-d{border:1px solid #dfe3e8;border-radius:6px;padding:4px 6px;min-height:78px;font-size:12px;background:#fff;cursor:pointer;text-align:left;font:inherit;font-size:12px;line-height:1.35}
.c330-d.out{opacity:.45}.c330-d.on{outline:2px solid #1565c0}.c330-d.sel{background:#e3f2fd}.c330-d.closed{background:repeating-linear-gradient(45deg,#fafafa,#fafafa 6px,#f0f0f0 6px,#f0f0f0 12px)}
.c330-d .n{font-weight:600}.c330-d .f{color:#6a1b9a;font-size:11px}.c330-d .r{display:flex;justify-content:space-between;gap:4px}
.c330-b{display:inline-block;font-size:11px;font-weight:700;border-radius:3px;padding:0 3px;margin-left:2px;vertical-align:1px}
.c330-b.s-P{background:#e3f2fd;color:#1565c0}.c330-b.s-F{background:#fde7e7;color:#c62828}.c330-b.s-S{background:#fff3e0;color:#e65100}.c330-b.s-D,.c330-b.s-E{background:#f3e5f5;color:#6a1b9a}.c330-b.s-Z{background:#eceff1;color:#455a64}
.c330-u{font-size:10px;border-radius:3px;padding:0 3px}.c330-u.uff{background:#ede7f6;color:#4527a0}.c330-u.sti{font-style:italic;color:#795548}
.c330-side .u-card{margin-bottom:12px}.c330-fasce{margin:2px 0 6px}.c330-fasce summary{cursor:pointer;font-size:13px;color:var(--ds-accent,#1f5fa8)}.c330-hgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:4px 6px}.c330-hgrid label{display:flex;flex-direction:column;font-size:11px;color:#5b6b7b}.c330-hgrid input{width:100%;box-sizing:border-box}.c330-row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:6px 0}
.c330-row input[type=text]{width:72px}.c330-row input.w{width:96px}.c330-note{font-size:12px;color:#607d8b;margin:2px 0 6px}
.c330-leg{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;margin:8px 0}
.c330-year{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.c330-mini{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;font-size:10px}.c330-mini span{text-align:center;padding:1px 0;border-radius:2px}
.c330-mini .P{background:#e3f2fd}.c330-mini .F{background:#fde7e7}.c330-mini .D,.c330-mini .E{background:#f3e5f5}.c330-mini .X{background:#e0e0e0;color:#9e9e9e}
.c330-per{border-top:1px solid #eceff1;padding:6px 0}.c330-per small{display:block;color:#607d8b}
.c330-err{color:#c62828;font-size:12px}.c330-ok{color:#2e7d32;font-size:12px}
@media(max-width:1100px){.c330-wrap{grid-template-columns:1fr}}`;document.head.append(s);}

// ---------- dati ----------
function event(D,date){const e=D.produttivita?.annual86?.years?.[+date.slice(0,4)]?.events?.[date];return e&&typeof e==='object'?e:null;}
/** Valori del giorno come li usa il programma: strati del calendario + evento del libro annuale per l'orario. */
function day(D,date){const G=C(),week=G.monday(date),frozen=G.frozen(D,week);let r;
 if(frozen){const w=G.resolveWeek(D,week);r=w.days.find(x=>x.date===date)||G.resolveDay(D,date);r._frozen=true;r._snap=w.snapshot;}else r=G.resolveDay(D,date);
 const ev=event(D,date);
 if(ev&&(ev.type==='Chiusura'||(ev.from&&ev.to))){const v=ev.type==='Chiusura'?{chiuso:true}:{a:ev.from,b:ev.to};r.orari={v,src:'E',label:ev.type||'evento del giorno',under:r.orari};}
 return r;}
/** D-385: trattamento ore di una data chiusa come lo usa il programma: {v,src,label,own,inh} (inh = senza la scelta della data). */
function oreOf(D,date,r){const G=C();if(!G.closureTreatment)return null;const ev=event(D,date);
 if(r&&r._frozen){const v=r._snap&&r.chiusura_ore!==undefined?r.chiusura_ore:null;return {v:v||G.generalTreatment(D.scheduler_cfg),src:v?'Z':'G',label:v?'settimana validata':'regola generale',own:null,inh:null};}
 const t=G.closureTreatment(D,date,ev),st=G.store(D);
 const i=t.src==='D'?G.closureTreatment({...D,calendario_v330:{...st,chiusure_ore:{}}},date,ev):t;
 const gen=G.generalTreatment(D.scheduler_cfg);
 return {v:t.v||gen,src:t.src,label:t.label,own:t.src==='D'?t.v:null,inh:{v:i.v||gen,label:i.v?i.label:'regola generale (Regole e presidi › Orari di apertura)'}};}
function oreRow(D,d,r,dis){const G=C(),o=oreOf(D,d,r);if(!o)return '';const L=G.ORE_LABEL;
 return `<div class="c330-row" data-ux385="ore-chiusura"><span>Ore dei dipendenti</span><span><select data-c330="ore" ${dis} aria-label="Ore dei dipendenti nel giorno chiuso">
  <option value="" ${!o.own?'selected':''}>${esc('Come '+(o.inh?o.inh.label:o.label)+': '+L[o.inh?o.inh.v:o.v].toLowerCase())}</option>
  ${Object.keys(L).map(k=>`<option value="${k}" ${o.own===k?'selected':''}>${esc(L[k])}</option>`).join('')}</select></span></div>
 <p class="c330-note">Scala: il giorno è pagato e le ore della settimana si riducono. Riposo: le ore della settimana restano intere e vanno negli altri giorni. Flag: riposo solo per chi ha «Giorno chiuso = riposo» nella scheda del dipendente.</p>`;}
function budgetCell(D,date,wbCache){const G=C(),w=G.monday(date);const wb=wbCache[w]||(wbCache[w]=G.weekBudget(D,w));const x=wb?.days.find(d=>d.date===date);return x||{v:null,tipo:null};}

// ---------- viste ----------
function cellHtml(D,date,c,inMonth,wb){const r=day(D,date),o=r.orari.v,tab=c.tab,b=budgetCell(D,date,wb),sel=c.selset?.includes(date);
 const show=k=>tab==='tutto'||tab===k;
 const lines=[];
 if(show('orari')||tab==='tutto'||tab==='budget'||tab==='presidio'||tab==='mt')lines.push(`<div class="r"><span>${esc(shortO(o))}</span>${badge(r.orari.src,r.orari.label)}</div>`);
 if(!o.chiuso){
  if(show('budget'))lines.push(`<div class="r"><span>${money(b.v)}</span>${b.tipo?`<span class="c330-u ${b.tipo==='ufficiale'?'uff':'sti'}">${b.tipo==='ufficiale'?'uff.':'stim.'}</span>`:''}</div>`);
  if(show('presidio'))lines.push(`<div class="r"><span>pres. ${r.presidio_min.v}${r.presidio_des.v!=null?' / '+r.presidio_des.v:''}</span>${badge(r.presidio_min.src!=='G'?r.presidio_min.src:r.presidio_des.src,r.presidio_min.label)}</div>`);
  if(show('mt'))lines.push(`<div class="r"><span>MT ${esc(r.mt.v.mode==='auto'?'':r.mt.v.mode+' ')}${r.mt.v.soglia}%</span>${badge(r.mt.src,r.mt.label)}</div>`);}
 const n=+date.slice(8);
 return `<button type="button" class="c330-d ${inMonth?'':'out'} ${o.chiuso?'closed':''} ${c.sel===date?'on':''} ${sel?'sel':''}" data-u="c330day" data-k="${date}" aria-pressed="${c.sel===date}" aria-label="${esc(dLabel(date))}">
 <div class="r"><span class="n">${n}${r.festa?` <span class="f">${esc(r.festa)}</span>`:''}</span>${r._frozen?'<span title="Settimana validata o pubblicata: valori fissati">🔒</span>':''}</div>${lines.join('')}</button>`;}
function monthHtml(D,c){const G=C(),y=c.y,m=c.m,first=ds(y,m,1),start=G.monday(first),wb={};const days=[];
 let d=start;do{for(let i=0;i<7;i++){days.push(d);d=G.add(d,1);}}while(d.slice(0,7)===first.slice(0,7)||+d.slice(5,7)===m);
 return `<div class="u-card"><div class="c330-row"><button class="ds-btn sec" data-u="c330nav" data-k="-1" aria-label="Mese precedente">‹</button><h2 style="margin:0">${MESI[m-1]} ${y}</h2><button class="ds-btn sec" data-u="c330nav" data-k="1" aria-label="Mese successivo">›</button></div>
 <div class="c330-grid">${GG.map(g=>`<div class="c330-h">${g}</div>`).join('')}${days.map(x=>cellHtml(D,x,c,+x.slice(5,7)===m,wb)).join('')}</div>
 <p class="c330-note">Clic su un giorno per modificarlo · Maiusc+clic per selezionare un intervallo → «Crea periodo» con quelle date.</p>
 ${c.tab==='budget'||c.tab==='tutto'?budgetTotals(D,y,m):''}</div>`;}
function budgetTotals(D,y,m){const G=C(),s=G.monthTotal(D,y,m,'solare'),k=G.monthTotal(D,y,m,'commerciale'),a=G.yearTotal(D,y);
 return `<div class="u-kv" style="margin-top:8px"><span>Mese solare ${MESI[m-1].toLowerCase()} (ufficiale)</span><b>${money(s.totale)} · ${s.giorni} giorni</b>
 ${k?`<span>Mese commerciale ${MESI[m-1].toLowerCase()}</span><b>${money(k.totale)} · ${k.giorni} giorni</b>`:''}<span>Anno ${y} (ufficiale)</span><b>${money(a.totale)} · ${a.giorni} giorni</b></div>`;}
function yearHtml(D,c){const G=C(),y=c.y;
 return `<div class="u-card"><div class="c330-row"><button class="ds-btn sec" data-u="c330ynav" data-k="-1" aria-label="Anno precedente">‹</button><h2 style="margin:0">${y}</h2><button class="ds-btn sec" data-u="c330ynav" data-k="1" aria-label="Anno successivo">›</button></div>
 <div class="c330-year">${MESI.map((nm,i)=>{const m=i+1,first=ds(y,m,1),off=(new Date(first+'T12:00:00Z').getUTCDay()+6)%7,n=new Date(Date.UTC(y,m,0)).getUTCDate();
  const cells=[...Array(off)].map(()=>'<span></span>');for(let d=1;d<=n;d++){const dt=ds(y,m,d),r=day(D,dt),o=r.orari.v;const cl=o.chiuso?'X':r.orari.src!=='G'?r.orari.src:(r.presidio_min.src!=='G'?r.presidio_min.src:r.mt.src!=='G'?r.mt.src:'');
   cells.push(`<span class="${cl}" title="${esc(dt+(r.festa?' '+r.festa:'')+' · '+fmtO(o))}">${d}</span>`);}
  return `<div><button class="ds-btn link" data-u="c330month" data-k="${m}"><b>${nm}</b></button> <small class="u-muted">${money(G.monthTotal(D,y,m,'solare').totale)}</small><div class="c330-mini">${GG.map(g=>`<span class="u-muted">${g[0]}</span>`).join('')}${cells.join('')}</div></div>`;}).join('')}</div>
 <div class="c330-leg"><span>${badge('P')} periodo</span><span>${badge('F')} festività</span><span>${badge('D')} eccezione o evento del giorno</span><span>grigio: chiuso</span></div></div>`;}
/** La settimana aperta, se cade nel mese che si sta guardando. */
function openWeek(D,c){const w=D.week_start,G=C();return w&&[w,G.add(w,6)].some(d=>+d.slice(0,4)===c.y&&+d.slice(5,7)===c.m)?w:'';}
function weekHtml(D,c){const G=C(),w=G.monday(c.sel||openWeek(D,c)||ds(c.y,c.m,1)),wb=G.weekBudget(D,w),fz=G.frozen(D,w),wv=G.store(D)?.settimane?.[w]?.valori||{};
 const rows=G.weekDates(w).map((d,i)=>{const r=day(D,d),b=wb.days[i],o=r.orari.v;
  return `<tr data-date="${d}"><td><button class="ds-btn link" data-u="c330day" data-k="${d}">${GG[i]} ${d.slice(8)}/${d.slice(5,7)}</button>${r.festa?` <small>${esc(r.festa)}</small>`:''}</td><td>${esc(fmtO(o))} ${badge(r.orari.src,r.orari.label)}</td>
  <td class="n">${o.chiuso?'—':money(b.v)}</td><td>${o.chiuso?'':b.tipo==='stimato'?'<span class="c330-u sti">stimato da settimanale</span>':b.tipo?'<span class="c330-u uff">ufficiale</span>':''}</td>
  <td class="n">${o.chiuso?'—':r.presidio_min.v} ${o.chiuso?'':badge(r.presidio_min.src,r.presidio_min.label)}</td><td class="n">${o.chiuso||r.presidio_des.v==null?'—':r.presidio_des.v}</td><td>${o.chiuso?'—':esc(r.mt.v.mode+' '+r.mt.v.soglia+'%')} ${o.chiuso?'':badge(r.mt.src,r.mt.label)}</td></tr>`;}).join('');
 return `<div class="u-card"><div class="c330-row"><button class="ds-btn sec" data-u="c330wnav" data-k="-7" aria-label="Settimana precedente">‹</button><h2 style="margin:0">Settimana ${short(w)} – ${short(G.add(w,6))}${fz?' 🔒':''}</h2><button class="ds-btn sec" data-u="c330wnav" data-k="7" aria-label="Settimana successiva">›</button></div>
 ${fz?'<p class="c330-note">Settimana validata o pubblicata: usa i valori fissati alla validazione, le modifiche al calendario non la cambiano.</p>':''}
 <table class="u-tab"><thead><tr><th>Giorno</th><th>Orario</th><th class="n">Budget ricavi</th><th>Tipo</th><th class="n">Presidio min.</th><th class="n">Desiderato</th><th>Money Time</th></tr></thead><tbody>${rows}</tbody>
 <tfoot><tr><th colspan="2">Totale settimana</th><th class="n">${money(wb.totale)}</th><td colspan="4"><small>${money(wb.ufficiale)} ufficiali${wb.settimanale!=null?` · budget settimanale ${money(wb.settimanale)}${wb.quadra===false?` · <b class="c330-err">non quadra: scarto ${money(wb.scarto)}</b>`:wb.quadra?' · quadra':wb.incoerente?` · <b class="c330-err" data-rs07="incoerente">gli ufficiali superano il settimanale di ${money(wb.ufficiale-wb.settimanale)}</b>`:wb.giorni_mancanti?` · <span data-rs07="mancanti">${wb.giorni_mancanti} ${wb.giorni_mancanti===1?'giorno aperto':'giorni aperti'} ancora stimat${wb.giorni_mancanti===1?'o':'i'}: quadratura alla fine</span>`:''}`:''}</small></td></tr></tfoot></table>
 ${weekBook(D,w,fz)}
 ${fz?'':`<h3>Eccezione solo per questa settimana</h3><div class="c330-row" data-draft="calw-${w}"><label>Presidio minimo <input type="text" inputmode="numeric" data-c330w="presidio_min" value="${esc(wv.presidio_min??'')}" placeholder="eredita"></label>
 <label>Desiderato <input type="text" inputmode="numeric" data-c330w="presidio_des" value="${esc(wv.presidio_des??'')}" placeholder="eredita"></label>
 <label>Money Time % <input type="text" inputmode="numeric" data-c330w="mt" value="${esc(wv.mt?.soglia??'')}" placeholder="eredita"></label>
 <button class="ds-btn sec" data-u="c330wsave" data-k="${w}">Applica alla settimana</button></div>`}</div>`;}

// UX-02: budget della settimana (libro annuale: ricavi, FTE, ferie, straordinari) inserito solo qui; Budget e produttività lo mostra.
function weekBook(D,w,fz){const A=root.GOPV86,P=root.GOPV86UI;if(!A||!P?.setWeekBudget)return '';let b={};try{b=A.week(A.book(D.produttivita),w)?.budget||{};}catch(_){b={};}
 const f=k=>{const v=b[k];return v==null?'':(root.GOPV85?root.GOPV85.format(v,k==='sales'?0:2).replace(/,00$/,''):String(v));};
 return `<h3>Budget della settimana</h3><div class="c330-row" data-ux02="budget-settimana">${A.fields.budget.map(k=>`<label>${esc(A.names[k])} <input type="text" inputmode="decimal" class="w" ${w===D.week_start?`data-week-field="budget.${k}"`:`data-c330wb="${k}"`} data-week="${w}" value="${esc(f(k))}" ${fz?'disabled':''} aria-label="${esc(A.names[k])} budget settimana"></label>`).join('')}</div>
 <p class="c330-note">FTE, ferie e straordinari danno le ore disponibili della Produttività. I ricavi della settimana si ripartiscono sui giorni senza budget giornaliero (valore «stimato»).</p>`;}
// ---------- pannello del giorno ----------
/** D-387 (Marco 19/12 11:52): variazione degli ingressi solo per alcune fasce orarie della data (sostituisce quella del giorno). */
function hourTrafficHtml(D,d,o,dis){const G=C();if(!G.hourTraffic||!o?.a||!o?.b)return '';const F=G.hourTraffic(D,d),m=t=>{const [h,mi]=String(t).split(':').map(Number);return h*60+(mi||0);};
 const hs=[];for(let h=Math.floor(m(o.a)/60);h<Math.ceil(m(o.b)/60);h++)hs.push(String(h).padStart(2,'0')+':00');
 const n=Object.keys(F).length;
 return `<details class="c330-fasce" data-ux101="ingressi-fasce" ${n?'open':''}><summary>Solo alcune fasce orarie${n?` (${n} impostate)`:''}</summary>
  <p class="c330-note">Scrivi la variazione solo nelle ore che pesano di più (es. 17:00 +100). Nelle fasce compilate vale questa, nelle altre quella del giorno.</p>
  <div class="c330-hgrid">${hs.map(k=>`<label><span>${k}</span><input type="text" inputmode="decimal" data-c330fh="${k}" value="${F[k]?esc((F[k]>0?'+':'')+F[k]):''}" placeholder="—" ${dis}></label>`).join('')}</div></details>`;}
function under(f){return f.under?`Senza: ${f.under.src==='G'?'regola generale':esc(f.under.label)}`:'';}
function dayPanel(D,c){const d=c.sel;if(!d)return `<p class="c330-note" data-ux13="nessun-giorno">Fai clic su un giorno per vederne e modificarne i valori.</p>`;
 const G=C(),r=day(D,d),o=r.orari.v,ro=r._frozen,b=G.budgetOf(D,d),bw=budgetCell(D,d,{}),dv=G.store(D)?.giorni?.[d]?.valori||{};
 const wk=root.GOPV86?.weeks?(()=>{try{const w=root.GOPV86.weeks(+d.slice(0,4)).find(x=>x.start<=d&&d<=x.end);return w?`settimana ${w.n} · mese commerciale ${MESI[w.month-1].toLowerCase()}`:'';}catch(_){return '';}})():'';
 const dis=ro?'disabled':'';
 return `<div class="u-card" data-c330-day="${d}" data-draft="cal-${d}"><h2 style="text-transform:capitalize">${esc(dLabel(d))}</h2><p class="c330-note">${esc([r.festa,wk].filter(Boolean).join(' · '))}${ro?' · 🔒 settimana validata o pubblicata: sola lettura':''}</p>
 <div class="c330-row"><span>Apertura ${badge(r.orari.src,r.orari.label)}</span><span><label class="u-switch"><input type="checkbox" data-c330="chiuso" ${o.chiuso?'checked':''} ${dis}> chiuso</label>
  <input type="text" data-c330="a" value="${esc(o.a||'')}" aria-label="Apertura" ${dis}> – <input type="text" data-c330="b" value="${esc(o.b||'')}" aria-label="Chiusura" ${dis}></span></div>
 <p class="c330-note">${r.orari.src==='G'?'Regola generale (Regole e presidi › Negozio).':esc((LEG[r.orari.src]||'')+' «'+r.orari.label+'». ')+under(r.orari)+(r.orari.under?' '+esc(fmtO(r.orari.under.v)):'')}</p>
 ${o.chiuso?oreRow(D,d,r,dis):''}
 <div class="c330-row"><span>Budget ricavi</span><span><input type="text" class="w" inputmode="decimal" data-c330="budget" value="${esc(b!=null?String(b).replace('.',','):'')}" placeholder="${bw.tipo==='stimato'?esc(Math.round(bw.v)+' stimato'):'—'}" ${dis}> € ${b!=null?'<span class="c330-u uff">ufficiale</span>':bw.tipo==='stimato'?'<span class="c330-u sti">stimato</span>':''}</span></div>
 ${G.setDayTraffic?`<div class="c330-row" data-ux101="ingressi"><span>Ingressi rispetto al solito</span><span><input type="text" inputmode="decimal" data-c330="pct" value="${G.dayTraffic(D,d)?esc((G.dayTraffic(D,d)>0?'+':'')+G.dayTraffic(D,d)):''}" placeholder="0" style="width:64px" ${dis}> %</span></div>
 ${o.chiuso?'':hourTrafficHtml(D,d,o,dis)}
 <p class="c330-note">Per un giorno o per alcune ore con molti più (o meno) clienti del solito: es. +200% = ingressi tripli. La curva degli ingressi cresce lì e gli obiettivi per fascia ci mettono più persone, togliendo ore dai momenti più tranquilli (le ore della settimana restano quelle dei contratti). Per un numero preciso di persone usa il presidio desiderato qui sotto.</p>`:''}
 <div class="c330-row"><span>Presidio minimo ${badge(r.presidio_min.src,r.presidio_min.label)}</span><span><input type="text" inputmode="numeric" data-c330="presidio_min" value="${esc(dv.presidio_min??'')}" placeholder="${esc(r.presidio_min.v)}" ${dis}> pers.</span></div>
 <div class="c330-row"><span>Obiettivo / desiderato ${badge(r.presidio_des.src,r.presidio_des.label)}</span><span><input type="text" inputmode="numeric" data-c330="presidio_des" value="${esc(dv.presidio_des??'')}" placeholder="${esc(r.presidio_des.v??'—')}" ${dis}> pers.</span></div>
 <div class="c330-row"><span>Money Time ${badge(r.mt.src,r.mt.label)}</span><span><select data-c330="mt_mode" ${dis}>${['','auto','manuale','misto'].map(k=>`<option value="${k}" ${(dv.mt?.mode||'')===k?'selected':''}>${k?k:'eredita ('+r.mt.v.mode+')'}</option>`).join('')}</select>
  <input type="text" inputmode="numeric" data-c330="mt_soglia" value="${esc(dv.mt?.soglia??'')}" placeholder="${esc(r.mt.v.soglia)}" style="width:48px" ${dis}>%</span></div>
 ${!o.chiuso&&root.GOPVFuori?(()=>{const F=root.GOPVFuori,fd=F.forDate(D,d),gen=k=>F.general(D.scheduler_cfg,C().dow(d),k),ov=k=>F.dateOverride(D,d,k);
  const T=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;},H=m=>pad(Math.floor(m/60))+':'+pad(m%60);
  const say=(k,v)=>{const m=F.incompleta(v);if(m)return `<b>${m}: così non vale</b>`;if(!F.on(v)||!o.a||!o.b)return 'nessuno';return `dalle ${k==='pre'?H(Math.max(0,T(o.a)-v.minuti))+' alle '+o.a:o.b+' alle '+H(Math.min(1440,T(o.b)+v.minuti))}: ${esc(F.testo(v))}`;};
  return F.KINDS.map(k=>{const v=ov(k),g0=gen(k);return `<div class="c330-row c330-fo" data-ux392="${k}"><span>${F.LABEL[k]} ${fd[k].src==='D'?badge('D','eccezione del giorno'):''}<br><small class="u-muted">${say(k,fd[k])}</small></span><span>${[['minuti','minuti'],['min','persone'],['resp','responsabili'],['chiavi','con le chiavi']].map(([f,l])=>`<label><input type="text" inputmode="numeric" data-c330="fo_${k}_${f}" value="${v!==undefined?esc(v[f]??0):''}" placeholder="${esc(g0?.[f]??0)}" aria-label="${F.LABEL[k]}: ${l}" ${dis}><small>${l}</small></label>`).join('')}</span></div>`;}).join('')+
  `<p class="c330-note">Persone presenti a negozio chiuso, anche senza attività. Quello che lasci vuoto resta come la regola di tutte le settimane (Regole e presidi › Orari); 0 minuti = nessuno quel giorno.</p>`;})():''}
 <p class="c330-note">Campo vuoto = valore ereditato (mostrato in grigio). Profilo ingressi: quello di ${MESI[+d.slice(5,7)-1].toLowerCase()} (Budget e produttività › Ingressi).</p>
 ${ro?'':`<div class="c330-row"><button class="ds-btn sec" data-u="c330reset" data-k="${d}">Ripristina ereditato</button><button class="ds-btn" data-u="c330apply" data-k="${d}">Applica</button></div>`}
 ${c.err?`<p class="c330-err" role="alert">${esc(c.err)}</p>`:''}${c.ok?`<p class="c330-ok" role="status">${esc(c.ok)}</p>`:''}
 <p class="c330-note">Dopo «Applica» si ricalcolano subito ore di apertura, fabbisogno, Money Time, «le ore bastano?» e il file per Colab.</p></div>`;}

// ---------- periodi, festività, budget ----------
function perSummary(p){const v=p.valori||{},t=[];if(v.orari)t.push(Object.entries(v.orari).map(([g,o])=>`${g[0]+g.slice(1).toLowerCase()} ${shortO(o)}`).join(' · '));
 if(v.presidio_min!=null)t.push('presidio '+v.presidio_min+(v.presidio_des!=null?', desiderato '+v.presidio_des:''));if(v.mt)t.push('MT '+(v.mt.mode||'')+(v.mt.soglia?' '+v.mt.soglia+'%':''));return t.join(' · ')||'nessun valore: eredita tutto';}
function periodsHtml(D,c){const G=C(),st=G.store(D),y=c.y,list=(st?.periodi||[]).filter(p=>p.dal.slice(0,4)<=String(y)&&String(y)<=p.al.slice(0,4));
 const ed=c.per?(c.per==='new'?{id:'',nome:'',dal:c.selset?.[0]||ds(y,c.m,1),al:c.selset?.at(-1)||ds(y,c.m,new Date(Date.UTC(y,c.m,0)).getUTCDate()),valori:{}}:(st?.periodi||[]).find(p=>p.id===c.per)):null;
 return `<div class="u-card"><h2>Periodi ${y}</h2><div class="c330-per"><b>Generale</b><small>Regole e presidi › Negozio: vale dove non c'è un periodo.</small></div>
 ${list.map(p=>`<div class="c330-per" data-per="${esc(p.id)}"><b>${esc(p.nome)}</b> <small>${esc(short(p.dal))} – ${esc(short(p.al))}${p.attivo===false?' · spento':''} · ${esc(perSummary(p))}</small>
  <button class="ds-btn link" data-u="c330per" data-k="${esc(p.id)}">Modifica</button><button class="ds-btn link" data-u="c330pmove" data-k="${esc(p.id)}|-1" title="Più in alto">↑</button><button class="ds-btn link" data-u="c330pmove" data-k="${esc(p.id)}|1" title="Più in basso">↓</button><button class="ds-btn link bad" data-u="c330pdel" data-k="${esc(p.id)}">Elimina</button></div>`).join('')||'<p class="c330-note">Nessun periodo in questo anno.</p>'}
 <button class="ds-btn sec" data-u="c330per" data-k="new">+ Nuovo periodo${c.selset?.length>1?' dalle date selezionate':''}</button>
 <p class="c330-note">Periodi sovrapposti: <select data-c330p="precedenza"><option value="corto" ${st?.precedenza!=='ordine'?'selected':''}>vince il più corto</option><option value="ordine" ${st?.precedenza==='ordine'?'selected':''}>vince quello più in alto</option></select></p>
 ${ed?periodForm(ed,c):''}</div>`;}
function periodForm(p,c){const v=p.valori||{},o=v.orari||{};
 return `<div class="u-card" style="background:#f8fafc" data-c330-form="${esc(p.id||'new')}" data-draft="cal-per"><h3>${p.id?'Modifica periodo':'Nuovo periodo'}</h3>
 <div class="c330-row"><label>Nome <input type="text" class="w" data-c330f="nome" value="${esc(p.nome)}" style="width:150px"></label></div>
 <div class="c330-row"><label>Dal <input type="date" data-c330f="dal" value="${esc(p.dal)}"></label><label>al <input type="date" data-c330f="al" value="${esc(p.al)}"></label></div>
 <p class="c330-note">Compila solo ciò che cambia; il resto eredita dalla regola generale.</p>
 <table class="u-tab"><thead><tr><th>Giorno</th><th>Apertura</th><th>Chiusura</th><th>Chiuso</th></tr></thead><tbody>${root.GOPVCal.DAYS.map(g=>`<tr><td>${g}</td><td><input type="text" data-c330o="${g}|a" value="${esc(o[g]?.a||'')}" placeholder="eredita" style="width:60px"></td><td><input type="text" data-c330o="${g}|b" value="${esc(o[g]?.b||'')}" placeholder="eredita" style="width:60px"></td><td><input type="checkbox" data-c330o="${g}|chiuso" ${o[g]?.chiuso?'checked':''}></td></tr>`).join('')}</tbody></table>
 <div class="c330-row"><label>Presidio minimo <input type="text" data-c330f="presidio_min" value="${esc(v.presidio_min??'')}" placeholder="eredita"></label><label>Desiderato <input type="text" data-c330f="presidio_des" value="${esc(v.presidio_des??'')}" placeholder="eredita"></label></div>
 <div class="c330-row"><label>Money Time <select data-c330f="mt_mode">${['','auto','manuale','misto'].map(k=>`<option value="${k}" ${(v.mt?.mode||'')===k?'selected':''}>${k||'eredita'}</option>`).join('')}</select></label><label>soglia % <input type="text" data-c330f="mt_soglia" value="${esc(v.mt?.soglia??'')}" placeholder="eredita" style="width:48px"></label></div>
 <label class="u-switch"><input type="checkbox" data-c330f="attivo" ${p.attivo!==false?'checked':''}> Attivo</label>
 <div class="c330-row"><button class="ds-btn link" data-u="c330per" data-k="">Annulla</button><button class="ds-btn" data-u="c330psave" data-k="${esc(p.id||'')}">Salva periodo</button></div>
 ${c.perr?`<p class="c330-err" role="alert">${esc(c.perr)}</p>`:''}</div>`;}
function holidaysHtml(D,c){const F=root.GOPVFestivi,G=C();if(!F)return '';const y=c.y,map=F.anno(y,D.patrono_data,D.patrono_nome),rules=G.store(D)?.festivita||{};
 const names=[...new Set(Object.values(map))];
 return `<div class="u-card"><h2>Festività</h2><p class="c330-note">Regola per nome: vale ogni anno alla data giusta (Pasqua e Pasquetta comprese). Festività chiusa: scegli come contano le ore dei dipendenti; si può cambiare anche per la singola data dal pannello del giorno.</p>
 ${names.map(n=>{const r=rules[n],d=Object.keys(map).find(k=>map[k]===n);const v=r?(r.chiuso?'chiuso':'orario'):'';
  return `<div class="c330-row" data-fest="${esc(n)}"><span>${esc(n)} <small class="u-muted">${esc(short(d))}</small></span><span><select data-c330h="${esc(n)}"><option value="" ${!v?'selected':''}>orario del giorno</option><option value="chiuso" ${v==='chiuso'?'selected':''}>chiuso</option><option value="orario" ${v==='orario'?'selected':''}>orario speciale</option></select>
  ${v==='orario'?`<input type="text" data-c330ha="${esc(n)}|a" value="${esc(r.a)}" style="width:52px">–<input type="text" data-c330ha="${esc(n)}|b" value="${esc(r.b)}" style="width:52px">`:''}
  ${v==='chiuso'&&G.ORE_LABEL?`<select data-c330ho="${esc(n)}" aria-label="Ore dei dipendenti a ${esc(n)}" title="Come contano le ore dei dipendenti">${Object.keys(G.ORE_LABEL).map(k=>`<option value="${k}" ${(r.ore||G.FEST_DEFAULT)===k?'selected':''}>${esc(G.ORE_LABEL[k])}${!r.ore&&k===G.FEST_DEFAULT?' (predefinito)':''}</option>`).join('')}</select>`:''}</span></div>`;}).join('')}
 ${c.herr?`<p class="c330-err" role="alert">${esc(c.herr)}</p>`:''}</div>`;}
function pasteHtml(c){return `<div class="u-card" data-draft="cal-paste"><h2>Incolla budget da Excel</h2><p class="c330-note">Due colonne «data · valore» (es. 24/12/2026 14200) oppure una sola colonna di valori a partire dalla data indicata. Valore vuoto = toglie il budget del giorno.</p>
 <div class="c330-row"><label>Dal <input type="date" data-c330paste="start" value="${esc(c.pasteStart||c.sel||'')}"></label></div>
 <textarea data-c330paste="text" rows="5" style="width:100%">${esc(c.pasteText||'')}</textarea>
 <div class="c330-row"><button class="ds-btn sec" data-u="c330csv">Esporta budget (CSV)</button><button class="ds-btn" data-u="c330paste">Incolla</button></div>
 ${c.pmsg?`<p class="${c.pmsg.err?'c330-err':'c330-ok'}" role="status">${esc(c.pmsg.text)}</p>`:''}</div>`;}

function render(c,D){css();const G=C();if(!G)return '<div class="u-page"><p class="u-alert bad">Calendario non disponibile in questa versione.</p></div>';
 const today=(D.week_start||new Date().toISOString().slice(0,10));c.y=c.y||+today.slice(0,4);c.m=c.m||+today.slice(5,7);c.view=c.view||'mese';c.tab=c.tab||'orari';
 const views=U.seg([['anno','Anno'],['mese','Mese'],['settimana','Settimana']],c.view,'data-u="c330view"');
 const tabs=U.seg(TABS,c.tab,'data-u="c330tab"');
 const main=c.view==='anno'?yearHtml(D,c):c.view==='settimana'?weekHtml(D,c):monthHtml(D,c);
 return `<div class="u-page">${U.head({title:'Calendario annuale',sub:'Imposti una volta: ogni settimana riprende da qui aperture, budget, Money Time e presidio. Le settimane validate o pubblicate non cambiano.',
  actions:`${views}<button class="ds-btn sec" data-u="c330copy">Copia sul ${c.y+1}…</button>`,tabs})}
 <div class="c330-leg"><span>senza simbolo: regola generale</span>${Object.entries(LEG).filter(([k])=>k!=='Z'&&k!=='G').map(([k,l])=>`<span>${badge(k)} ${esc(l)}</span>`).join('')}<span>🔒 settimana validata o pubblicata: non cambia più</span></div>
 ${root.GOPVMaster?root.GOPVMaster.linkHtml('orari, budget e dati dell’anno'):root.GOPVAnnuale?root.GOPVAnnuale.panelHtml(c.xly||c.y):''}${c.copy?copyHtml(D,c):''}
 <div class="c330-wrap"><div>${main}${c.tab==='budget'?pasteHtml(c):''}</div><div class="c330-side">${dayPanel(D,c)}${periodsHtml(D,c)}${c.tab==='orari'||c.tab==='tutto'?holidaysHtml(D,c):''}</div></div></div>`;}

function copyHtml(D,c){const p=c.copy;return `<div class="u-card" data-c330-copy><h2>Copia sul ${p.to}</h2>
 <p>${p.periodi.length} periodi copiati sulle stesse date${p.periodi.some(x=>x.esiste)?` (${p.periodi.filter(x=>x.esiste).length} già presenti: non copiati)`:''}. Le festività seguono le date del ${p.to}.</p>
 ${p.giorni.length?`<p>Eccezioni del giorno da confermare una per una:</p>${p.giorni.map(g=>`<label class="u-switch" style="display:block"><input type="checkbox" data-c330copy="${g.da}" ${g.esiste?'disabled':'checked'}> ${esc(g.da)} → ${esc(g.a)}${g.cambia?` <b>(cade di ${esc(g.giorno_a)} invece che di ${esc(g.giorno_da)})</b>`:''}${g.esiste?' · già presente':''}</label>`).join('')}`:'<p class="c330-note">Nessuna eccezione del giorno da copiare.</p>'}
 <div class="c330-row"><button class="ds-btn link" data-u="c330copyno">Annulla</button><button class="ds-btn" data-u="c330copyok">Copia</button></div></div>`;}

// ---------- azioni ----------
const val=(box,sel)=>box.querySelector(sel)?.value?.trim()??'';
function readDay(box){const q=k=>box.querySelector(`[data-c330="${k}"]`);return {chiuso:q('chiuso')?.checked,a:q('a')?.value.trim(),b:q('b')?.value.trim(),budget:q('budget')?.value.trim(),
 pmin:q('presidio_min')?.value.trim(),pdes:q('presidio_des')?.value.trim(),mtm:q('mt_mode')?.value,mts:q('mt_soglia')?.value.trim(),ore:q('ore')?q('ore').value:undefined,pct:q('pct')?q('pct').value.trim():undefined,
 fo:Object.fromEntries(['pre','post'].map(k=>[k,Object.fromEntries(['minuti','min','resp','chiavi'].map(f=>[f,q('fo_'+k+'_'+f)?.value.trim()]))])),
 fasce:box.querySelector('[data-c330fh]')?Object.fromEntries([...box.querySelectorAll('[data-c330fh]')].map(i=>[i.dataset.c330fh,i.value.trim()]).filter(([,v])=>v!=='')):undefined};}
function applyDay(D,d,f){const G=C(),r=day(D,d);
 // D-387: valori degli ingressi controllati prima di scrivere qualsiasi cosa
 for(const [k,x] of [['giorno',f.pct],...Object.entries(f.fasce||{})]){if(x==null||x==='')continue;const n=Number(String(x).replace(',','.').replace('+','').replace('%',''));
  if(!Number.isFinite(n)||n<=-100||n>500)throw new Error(`Ingressi ${k==='giorno'?'del giorno':'delle '+k}: scrivi una variazione tra −99% e +500% (es. +50).`);}
 // orario: evento del giorno solo se diverso dal valore ereditato
 const inh=r.orari.src==='E'?r.orari.under.v:r.orari.v,want=f.chiuso?{chiuso:true}:{a:f.a,b:f.b};
 const same=(x,y)=>!!x.chiuso===!!y.chiuso&&(x.chiuso||(x.a===y.a&&x.b===y.b));
 if(!want.chiuso&&(!want.a||!want.b))throw new Error('Scrivi apertura e chiusura (es. 09:00 e 21:00) oppure spunta «chiuso».');
 if(same(want,inh)){if(r.orari.src==='E')G.setDayOpening(D,d,null);}else if(!same(want,r.orari.v)||r.orari.src!=='E')G.setDayOpening(D,d,want);
 // D-385: trattamento ore della data chiusa (solo se il giorno resta chiuso; riaperto = si toglie la scelta)
 if(G.setClosureTreatment){if(!want.chiuso)G.setClosureTreatment(D,d,null);else if(f.ore!==undefined)G.setClosureTreatment(D,d,f.ore||null);}
 const v={};if(f.pmin!=='')v.presidio_min=f.pmin;if(f.pdes!=='')v.presidio_des=f.pdes;if(f.mtm||f.mts!=='')v.mt={...(f.mtm?{mode:f.mtm}:{}),...(f.mts!==''?{soglia:f.mts}:{})};
 G.setDay(D,d,v,G.store(D)?.giorni?.[d]?.nota);
 // D-392: pre-apertura / post-chiusura della data (vuoto = regola del giorno della settimana)
 if(root.GOPVFuori&&!want.chiuso&&f.fo&&f.fo.pre.minuti!==undefined){const F=root.GOPVFuori,x={};
  // D-405: un campo vuoto eredita quello della settimana; 0 minuti (o 0 persone) = nessuno quel giorno
  for(const k of F.KINDS){const a=f.fo[k],L=['minuti','min','resp','chiavi'];if(L.every(q=>!a[q]))continue;const g0=F.general(D.scheduler_cfg,G.dow(d),k)||{},v=Object.fromEntries(L.map(q=>[q,a[q]===''||a[q]==null?g0[q]??'':a[q]]));
   x[k]=a.minuti==='0'||(a.min==='0'&&!+a.resp&&!+a.chiavi)?{minuti:0,min:0}:v;}
  F.setDate(D,d,x);}
 G.setBudget(D,d,f.budget===''?null:f.budget);
 const num=x=>Number(String(x||0).replace(',','.').replace('+','').replace('%',''))||0;
 const fasceChanged=f.fasce!==undefined&&G.hourTraffic&&(()=>{const a=G.hourTraffic(D,d),b=Object.fromEntries(Object.entries(f.fasce).map(([k,v])=>[k,num(v)]).filter(([,v])=>v));
  return JSON.stringify(Object.entries(a).sort())!==JSON.stringify(Object.entries(b).sort());})();
 if(f.pct!==undefined&&G.setDayTraffic&&(num(f.pct)!==G.dayTraffic(D,d)||fasceChanged)){G.setDayTraffic(D,d,f.pct,fasceChanged?f.fasce:undefined);if(G.monday(d)===D.week_start)try{root.GOPV86UI?.applyWeek?.({});}catch(_){}}}
function action(a,b,e,c,box){if(!a.startsWith('c330'))return;const G=C(),k=b.dataset.k;c.err='';c.ok='';
 const safe=fn=>{try{fn();return true;}catch(x){return x;}};
 if(a==='c330view'){c.view=k;U.rerender();return;}
 if(a==='c330tab'){c.tab=k;U.rerender();return;}
 if(a==='c330nav'){c.m+=+k;if(c.m<1){c.m=12;c.y--;}if(c.m>12){c.m=1;c.y++;}U.rerender();return;}
 if(a==='c330ynav'){c.y+=+k;U.rerender();return;}
 if(a==='c330month'){c.m=+k;c.view='mese';U.rerender();return;}
 if(a==='c330wnav'){c.sel=G.add(G.monday(c.sel||openWeek(U.state(),c)||ds(c.y,c.m,1)),+k);c.y=+c.sel.slice(0,4);c.m=+c.sel.slice(5,7);U.rerender();return;}
 if(a==='c330day'){if(e?.shiftKey&&c.sel){const [x,y]=[c.sel,k].sort();const L=[];for(let d=x;d<=y;d=G.add(d,1))L.push(d);c.selset=L;}else{c.sel=k;c.selset=null;}
  if(c.view==='anno'){c.view='mese';}c.y=+k.slice(0,4);c.m=+k.slice(5,7);U.rerender();return;}
 if(a==='c330apply'){const f=readDay(box);const r=safe(()=>U.commit(D=>{applyDay(D,k,f);U.draftDone('cal-'+k);}));if(r!==true){c.err=r.message;U.rerender();}else{c.ok='Salvato.';U.rerender();}return;}
 if(a==='c330reset'){U.draftDone('cal-'+k);const r=safe(()=>U.commit(D=>{G.setDay(D,k,{});G.setBudget(D,k,null);root.GOPVFuori?.setDate(D,k,{});if(event(D,k)&&(event(D,k).from||event(D,k).type==='Chiusura'))G.setDayOpening(D,k,null);}));if(r!==true)c.err=r.message;else c.ok='Tornato ai valori ereditati.';U.rerender();return;}
 if(a==='c330wsave'){const q=s=>val(box,`[data-c330w="${s}"]`);const old=G.store(U.state())?.settimane?.[k]?.valori||{};
  const v={...old};for(const f of ['presidio_min','presidio_des']){const x=q(f);if(x==='')delete v[f];else v[f]=x;}const m=q('mt');if(m==='')delete v.mt;else v.mt={...(old.mt||{}),soglia:m};
  const r=safe(()=>U.commit(D=>{G.setWeek(D,k,v);U.draftDone('calw-'+k);}));if(r!==true){c.err=r.message;root.alert?.(r.message);}U.rerender();return;}
 if(a==='c330per'){U.draftDone('cal-per');c.per=k||null;c.perr='';U.rerender();return;}
 if(a==='c330psave'){const f=box.querySelector('[data-c330-form]');const q=s=>f.querySelector(`[data-c330f="${s}"]`);
  const orari={};for(const g of G.DAYS){const ch=f.querySelector(`[data-c330o="${g}|chiuso"]`).checked,x=f.querySelector(`[data-c330o="${g}|a"]`).value.trim(),y=f.querySelector(`[data-c330o="${g}|b"]`).value.trim();if(ch)orari[g]={chiuso:true};else if(x||y)orari[g]={a:x,b:y};}
  const valori={};if(Object.keys(orari).length)valori.orari=orari;if(q('presidio_min').value.trim())valori.presidio_min=q('presidio_min').value.trim();if(q('presidio_des').value.trim())valori.presidio_des=q('presidio_des').value.trim();
  if(q('mt_mode').value||q('mt_soglia').value.trim())valori.mt={...(q('mt_mode').value?{mode:q('mt_mode').value}:{}),...(q('mt_soglia').value.trim()?{soglia:q('mt_soglia').value.trim()}:{})};
  const old=k?G.store(U.state())?.periodi?.find(p=>p.id===k):null;
  const r=safe(()=>U.commit(D=>{G.savePeriod(D,{...(old||{}),id:k||undefined,nome:q('nome').value,dal:q('dal').value,al:q('al').value,valori,attivo:q('attivo').checked});U.draftDone('cal-per');}));
  if(r!==true){c.perr=r.message;}else{c.per=null;c.perr='';c.selset=null;}U.rerender();return;}
 if(a==='c330pdel'){const p=G.store(U.state())?.periodi?.find(x=>x.id===k);if(p)root.GOPVDialog.ask(`Eliminare il periodo «${p.nome}»?\n\nI giorni tornano ai valori generali. Le settimane validate non cambiano.`,{ok:'Elimina',danger:true}).then(si=>{if(si)U.commit(D=>G.removePeriod(D,k));});return;}
 if(a==='c330pmove'){const [id,dl]=k.split('|');U.commit(D=>G.movePeriod(D,id,+dl));return;}
 if(a==='c330paste'){const text=val(box,'[data-c330paste="text"]'),start=val(box,'[data-c330paste="start"]');c.pasteText=text;c.pasteStart=start;const p=G.parsePaste(text,start);
  if(p.errors.length){c.pmsg={err:true,text:p.errors.slice(0,3).join(' ')+(p.errors.length>3?` e altri ${p.errors.length-3}.`:'')+' Nessun valore salvato.'};U.rerender();return;}
  if(!p.rows.length){c.pmsg={err:true,text:'Niente da incollare.'};U.rerender();return;}
  const fz=p.rows.filter(r=>G.frozen(U.state(),G.monday(r.date)));if(fz.length){c.pmsg={err:true,text:`${fz.length} date sono in settimane validate o pubblicate (es. ${fz[0].date}): nessun valore salvato. Togli quelle righe o riporta la settimana in bozza.`};U.rerender();return;}
  const r=safe(()=>U.commit(D=>{G.applyPaste(D,p.rows);U.draftDone('cal-paste');}));c.pmsg=r===true?{text:`Budget salvato su ${p.rows.length} giorni (${short(p.rows[0].date)} – ${short(p.rows.at(-1).date)}), valori ufficiali.`}:{err:true,text:r.message};if(r===true)c.pasteText='';U.rerender();return;}
 if(a==='c330csv'){const bud=G.store(U.state())?.budget||{},rows=Object.keys(bud).filter(d=>d.startsWith(c.y+'-')).sort().map(d=>`${d.slice(8)}/${d.slice(5,7)}/${d.slice(0,4)};${String(bud[d].v).replace('.',',')}`);
  const txt='data;budget_ricavi\n'+rows.join('\n')+'\n',name=`budget_${c.y}.csv`;
  if(root.GOPVDesktop?.saveText)root.GOPVDesktop.saveText(name,txt,'export').then(p=>{c.pmsg={text:'Salvato: '+p};U.rerender();}).catch(x=>{c.pmsg={err:true,text:x.message};U.rerender();});
  else{const aEl=document.createElement('a');aEl.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));aEl.download=name;aEl.click();}return;}
 if(a==='c330copy'){c.copy=G.copyYearPreview(U.state(),c.y,c.y+1);U.rerender();return;}
 if(a==='c330copyno'){c.copy=null;U.rerender();return;}
 if(a==='c330copyok'){const giorni=[...box.querySelectorAll('[data-c330copy]:checked')].map(x=>x.dataset.c330copy);const p=c.copy;let res;
  const r=safe(()=>{res=U.commit(D=>G.copyYearApply(D,p,{giorni}));});c.copy=null;if(r===true){c.y=p.to;c.ok=`Copiati ${res.periodi} periodi e ${res.giorni} eccezioni sul ${p.to}.`;}else c.err=r.message;U.rerender();return;}}
function onChange(e,box,c){const t=e.target,G=C();
 if(t.dataset.weekField){setTimeout(U.rerender,0);return true;}// settimana aperta: salvataggio dal gestore comune (productivity-ui86 manual())
 if(t.dataset.c330wb){const {week,c330wb:key}=t.dataset,raw=t.value,salva=()=>{let attesa=false;c.err=c.ok='';
   try{U.commit(()=>root.GOPV86UI.setWeekBudget(week,key,raw,m=>{const si=root.GOPVDialog.gate(m,{ok:'Conferma il valore',no:'Correggo'},salva,U.rerender);attesa=!si;return si;}));if(!attesa)c.ok='Budget della settimana salvato.';}catch(x){c.err=x.message;t.setAttribute('aria-invalid','true');}
   if(!attesa)U.rerender();};salva();return true;}
 if(t.dataset.c330p==='precedenza'){U.commit(D=>{G.ensure(D).precedenza=t.value;});return true;}
 if(t.dataset.c330h){const n=t.dataset.c330h;c.herr='';const r=(()=>{try{U.commit(D=>G.setHoliday(D,n,t.value===''?null:t.value==='chiuso'?{chiuso:true}:{a:'10:00',b:'20:00'}));return true;}catch(x){return x;}})();if(r!==true){c.herr=r.message;U.rerender();}return true;}
 if(t.dataset.c330ho){const n=t.dataset.c330ho,old=G.store(U.state())?.festivita?.[n]||{chiuso:true};c.herr='';
  try{U.commit(D=>G.setHoliday(D,n,{...old,chiuso:true,ore:t.value}));}catch(x){c.herr=x.message;U.rerender();}return true;}
 if(t.dataset.c330ha){const [n,f]=t.dataset.c330ha.split('|'),old=G.store(U.state())?.festivita?.[n]||{};c.herr='';
  try{U.commit(D=>G.setHoliday(D,n,{...old,[f]:t.value.trim()}));}catch(x){c.herr=x.message;U.rerender();}return true;}
 return false;}
function bind(box,c){root.GOPVMaster?.delegate(box,()=>new Date().getFullYear(),()=>{});root.GOPVAnnuale?.delegate(box,()=>{const s=U.screens.find(x=>x.id==='cal330'),k=U.ctxFor(s);return k.xly||k.y;},y=>{const s=U.screens.find(x=>x.id==='cal330');U.ctxFor(s).xly=y;U.rerender();});if(box.__c330)return;box.__c330=true;box.addEventListener('change',e=>{const s=U.screens.find(x=>x.id===box.dataset.screen);if(s?.id==='cal330')onChange(e,box,U.ctxFor(s));});}

U.screen({id:'cal330',title:'Calendario annuale',panels:['cal330'],render,action,bind,
 sig:(D,c)=>JSON.stringify([D.calendario_v330,D.produttivita?.annual86?.years,D.scheduler_cfg,D.week_status_by_week,D.week_status,D.week_start,c.y,c.m,c.view,c.tab,c.sel,c.selset,c.per,c.err,c.ok,c.perr,c.herr,c.pmsg,!!c.copy,c.xly])});

/** Apre la schermata (pannello creato al primo uso, come «Prepara la settimana»). */
function show(){let p=document.getElementById('p-cal330');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-cal330';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;}
root.gopvShowCalendar=show;
// UX-02: apertura diretta (da Budget e produttività, Regole › Orari, Home): gopvOpenCalendar({view:'settimana',tab:'budget',date}).
root.gopvOpenCalendar=function(o={}){const s=U.screens?.find(x=>x.id==='cal330'),c=s?U.ctxFor(s):U.ctxFor({id:'cal330'});const d=o.date||U.state()?.week_start;
 if(o.view)c.view=o.view;if(o.tab)c.tab=o.tab;if(o.xly)c.xly=o.xly;if(d){c.sel=d;c.y=+d.slice(0,4);c.m=+d.slice(5,7);c.selset=null;}show();U.rerender();};
root.GOPV330CalUI={show,render,applyDay};
})(typeof window!=='undefined'?window:globalThis);
