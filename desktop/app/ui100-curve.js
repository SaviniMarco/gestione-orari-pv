/* Curve degli ingressi e dei presidi (v96, punti 4, 5 e 6 del collaudo v95).
 * - Grafico in quattro modalità: settimana completa (predefinita), media settimanale per fascia, singolo giorno, confronto tra i giorni.
 *   Scale separate: barre = ingressi (asse destro), linee = persone (asse sinistro). Serie attivabili una per una.
 *   La media considera solo le fasce aperte con ingressi inseriti: un giorno chiuso o un dato mancante non vale zero.
 * - Confronto prima/dopo il calcolo: fotografia degli obiettivi salvata alla creazione del file (GOPV100Curve.snapshot),
 *   presidio generato da Colab registrato all'importazione, presidio attuale dai turni.
 * - Money Time in Regole e presidi: modalità automatica / manuale / mista, soglia, criterio, eccezioni della settimana.
 * Dati e regole: solo GOPV100Curve (curva100.js). Questo modulo disegna e scrive tramite GOPVUI.commit.
 */
(function(root){
'use strict';
const C=()=>root.GOPV100Curve, U=()=>root.GOPVUI;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,d=0)=>v==null||!Number.isFinite(+v)?'—':(+v).toLocaleString('it-IT',{minimumFractionDigits:0,maximumFractionDigits:d});
const pctS=v=>v==null?'<span class="u-muted" title="Non calcolabile">non disponibile</span>':fmt(v,1)+'%';

// Serie: chiave, etichetta, colore, tratteggio, predefinita
const SERIES=[['ingress','Ingressi stimati','#C9D7E6','',1],['mt','Money Time','#F2B544','',1],['minimum','Presidio minimo','#C0392B','5 4',1],
 ['theory','Fabbisogno teorico','#7F8C8D','2 3',0],['budget','Presidio a budget','#2E86C1','6 3',0],['estimate','Presidio stimato','#8E44AD','',0],
 ['sent','Obiettivo inviato a Colab','#3F245D','',1],['planned','Presidio pianificato','#1E8449','',1]];
const CMP=[['ingress','Ingressi stimati','#C9D7E6','',1],['mt','Money Time','#F2B544','',1],['minimum','Presidio minimo','#C0392B','5 4',1],
 ['target','Obiettivo originale','#3F245D','',1],['estimate','Stimato originale','#8E44AD','2 3',1],['generated','Generato da Colab','#17A589','6 3',1],['current','Attuale (dopo modifiche)','#1E8449','',1]];
const MODES=[['settimana','Settimana completa'],['media','Media settimanale'],['giorno','Singolo giorno'],['confronto','Confronto tra i giorni']];
const DAY_COLORS=['#1F77B4','#FF7F0E','#2CA02C','#D62728','#9467BD','#8C564B','#E377C2'];

function st(c){c.c100=c.c100||{mode:'settimana',on:{},cmpOn:{},metric:'ingress'};return c.c100;}
const isOn=(s,key,list)=>s[key]??(list.find(x=>x[0]===key)?.[4]??1);

/** Punti del grafico per modalità: [{label, sep?, ingress, mt, values:{serie:v}}]. */
function points(rows,mode,day,keys){
 if(mode==='giorno')return rows.filter(r=>r.day===day).map(r=>({label:r.from.slice(0,2),title:`${r.day} ${r.from}–${r.to}`,ingress:r.ingress,mt:r.moneyTime,values:Object.fromEntries(keys.map(k=>[k,r[k]]))}));
 if(mode==='settimana')return rows.map((r,i)=>({label:r.from.slice(0,2),title:`${r.day} ${r.from}–${r.to}`,sep:i===0||rows[i-1].day!==r.day?r.day:null,ingress:r.ingress,mt:r.moneyTime,values:Object.fromEntries(keys.map(k=>[k,r[k]]))}));
 // media: per ora, solo giorni aperti; ingressi solo dove inseriti
 const hours=[...new Set(rows.map(r=>r.hour))].sort();
 return hours.map(h=>{const xs=rows.filter(r=>r.hour===h),inn=xs.filter(r=>r.ingress!=null);
  const avg=(arr,f)=>arr.length?arr.reduce((a,r)=>a+(+f(r)||0),0)/arr.length:null;
  return {label:h.slice(0,2),title:`${h} · media su ${xs.length} giorni aperti${inn.length<xs.length?` (ingressi inseriti in ${inn.length})`:''}`,ingress:avg(inn,r=>r.ingress),mt:xs.filter(r=>r.moneyTime).length*2>=xs.length,
   values:Object.fromEntries(keys.map(k=>[k,avg(xs.filter(r=>r[k]!=null),r=>r[k])]))};});}

function svg(pts,series,on,{title,lines}={}){
 if(!pts.length)return '<p class="u-empty">Nessuna fascia aperta.</p>';
 const W=1000,H=250,L=34,R=46,T=12,B=30,bw=(W-L-R)/pts.length;
 const showIn=on('ingress'),showMt=on('mt');
 const keys=series.filter(s=>!['ingress','mt'].includes(s[0])&&on(s[0])).map(s=>s[0]);
 const maxI=Math.max(1,...pts.map(p=>p.ingress||0)),maxP=Math.max(1,...pts.flatMap(p=>keys.map(k=>+p.values[k]||0)),...(lines||[]).flatMap(l=>l.vals.map(v=>+v||0)));
 const step=maxP>20?5:maxP>8?2:1,top=Math.ceil(maxP/step)*step;
 const x=i=>L+bw*i+bw/2,yP=v=>T+(H-T-B)*(1-Math.min(v,top)/top),yI=v=>T+(H-T-B)*(1-v/maxI);
 let g='';
 for(let v=0;v<=top;v+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${yP(v).toFixed(1)}" y2="${yP(v).toFixed(1)}" stroke="#EEF1F4"/><text x="${L-5}" y="${(yP(v)+3).toFixed(1)}" font-size="10" text-anchor="end" fill="#5B6B7C">${v}</text>`;
 if(showIn)for(const f of [0,.5,1])g+=`<text x="${W-R+5}" y="${(yI(maxI*f)+3).toFixed(1)}" font-size="10" fill="#7A8794">${fmt(maxI*f)}</text>`;
 pts.forEach((p,i)=>{
  if(showMt&&p.mt)g+=`<rect x="${(L+bw*i).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H-T-B}" fill="#FDF1D8"/>`;
  if(p.sep)g+=`<line x1="${(L+bw*i).toFixed(1)}" x2="${(L+bw*i).toFixed(1)}" y1="${T}" y2="${H-B+14}" stroke="#AEB8C2"/><text x="${(L+bw*i+3).toFixed(1)}" y="${H-3}" font-size="10" font-weight="700" fill="#33414F">${p.sep}</text>`;
  if(showIn&&p.ingress!=null){const h=(H-T-B)*(p.ingress/maxI);g+=`<rect x="${(L+bw*i+bw*.15).toFixed(1)}" y="${(H-B-h).toFixed(1)}" width="${(bw*.7).toFixed(1)}" height="${h.toFixed(1)}" fill="${showMt&&p.mt?'#F2B544':'#C9D7E6'}"><title>${esc(p.title)}: ${fmt(p.ingress)} ingressi</title></rect>`;}
  else if(showIn&&p.ingress==null)g+=`<text x="${x(i).toFixed(1)}" y="${H-B-3}" font-size="9" text-anchor="middle" fill="#B03A2E"><title>Ingressi non inseriti</title>?</text>`;
  if(!p.sep||pts.length<40)g+=`<text x="${x(i).toFixed(1)}" y="${H-B+12}" font-size="9" text-anchor="middle" fill="#7A8794">${esc(p.label)}</text>`;});
 const poly=(vals,color,dash,label,w=2)=>{let d='',pen=false;vals.forEach((v,i)=>{if(v==null||!Number.isFinite(+v)){pen=false;return;}d+=(pen?' L':' M')+x(i).toFixed(1)+','+yP(+v).toFixed(1);pen=true;});
  return d?`<path d="${d.trim()}" fill="none" stroke="${color}" stroke-width="${w}" ${dash?`stroke-dasharray="${dash}"`:''}><title>${esc(label)}</title></path>`:'';};
 for(const k of keys){const s=series.find(z=>z[0]===k);g+=poly(pts.map(p=>p.values[k]),s[2],s[3],s[1],k==='planned'||k==='current'?2.6:2);}
 for(const l of lines||[])g+=poly(l.vals,l.color,'',l.label,2);
 return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title||'Curva ingressi e presidi')}" style="width:100%;height:auto">${g}</svg>`;}

function legend(series,on,attr){return `<div class="u-c100-legend">${series.map(([k,l,c,d])=>`<label class="u-c100-lg"><input type="checkbox" ${attr}="${k}" ${on(k)?'checked':''} aria-label="Mostra ${esc(l)}"><i style="background:${c};${d?'background:repeating-linear-gradient(90deg,'+c+' 0 4px,transparent 4px 7px)':''}"></i>${esc(l)}</label>`).join('')}</div>`;}

/** Scheda grafico per la pagina Produttività › Ingressi e obiettivi. */
function chartCard(D,c){const s=st(c),m=C().compute(D),day=c.day&&c.day!=='*'?c.day:(s.day||'SAB');
 const mode=c.day&&c.day!=='*'?'giorno':s.mode,on=k=>!!isOn(s.on,k,SERIES);
 let body;
 if(mode==='confronto'){const metric=s.metric||'ingress',hours=[...new Set(m.rows.map(r=>r.hour))].sort();
  const lines=DAYS.map((g,i)=>({label:DAY_LONG[i],color:DAY_COLORS[i],vals:hours.map(h=>{const r=m.rows.find(x=>x.day===g&&x.hour===h);return r?(metric==='ingress'?r.ingress:r[metric]):null;})}));
  // ingressi su scala propria: si normalizza al massimo per mostrarli come persone equivalenti solo nel confronto ingressi
  const mx=Math.max(1,...lines.flatMap(l=>l.vals.map(v=>+v||0)));
  const pts=hours.map(h=>({label:h.slice(0,2),values:{}}));
  body=svg(pts,[],()=>false,{title:'Confronto tra i giorni',lines:metric==='ingress'?lines.map(l=>({...l,vals:l.vals.map(v=>v==null?null:v/mx*10)})):lines})
   +`<div class="u-c100-legend">${lines.map(l=>`<span class="u-c100-lg"><i style="background:${l.color}"></i>${l.label}</span>`).join('')}</div>`
   +`<p class="u-note">${U().seg([['ingress','Ingressi'],['sent','Obiettivo'],['planned','Pianificato'],['estimate','Stimato']],metric,'data-u="c100metric"')} ${metric==='ingress'?'Ingressi in scala relativa (10 = fascia più alta della settimana).':'Persone per fascia.'} I giorni chiusi non compaiono.</p>`;}
 else {const keys=SERIES.map(x=>x[0]).filter(k=>!['ingress','mt'].includes(k));body=svg(points(m.rows,mode,day,keys),SERIES,on,{title:'Ingressi e presidi'})+legend(SERIES,on,'data-c100s');}
 const tot=m.summary.per_giorno,inT=DAYS.reduce((a,g)=>a+(tot[g].ingressi||0),0),hT=DAYS.reduce((a,g)=>a+(tot[g].obiettivo||0),0);
 const share=`<table class="u-tab u-c100-share"><thead><tr><th></th>${DAYS.map(g=>`<th class="n">${g}</th>`).join('')}<th class="n">Weekend</th></tr></thead><tbody>
  <tr><td>Quota ingressi</td>${DAYS.map(g=>`<td class="n">${tot[g].aperto&&inT?fmt(tot[g].ingressi/inT*100,1)+'%':'—'}</td>`).join('')}<td class="n"><b>${inT?fmt((tot.SAB.ingressi+tot.DOM.ingressi)/inT*100,1)+'%':'—'}</b></td></tr>
  <tr><td>Quota ore obiettivo</td>${DAYS.map(g=>`<td class="n">${tot[g].aperto&&hT?fmt(tot[g].obiettivo/hT*100,1)+'%':'—'}</td>`).join('')}<td class="n"><b>${hT?fmt((tot.SAB.obiettivo+tot.DOM.obiettivo)/hT*100,1)+'%':'—'}</b></td></tr>
  <tr><td>Ore obiettivo</td>${DAYS.map(g=>`<td class="n">${tot[g].aperto?fmt(tot[g].obiettivo,1):'chiuso'}</td>`).join('')}<td class="n">${fmt(tot.SAB.obiettivo+tot.DOM.obiettivo,1)}</td></tr>
  <tr data-c100max title="Persone presenti in ogni fascia e ore massime al giorno di ciascuno: oltre questo valore l’obiettivo non è ottenibile (riposi e preferenze esclusi)"><td>Ore massime ottenibili</td>${DAYS.map(g=>`<td class="n ${tot[g].aperto&&tot[g].obiettivo>(tot[g].ottenibili??Infinity)+0.5?'warn':''}">${tot[g].aperto&&tot[g].ottenibili!=null?fmt(tot[g].ottenibili,1):'—'}</td>`).join('')}<td class="n">${fmt((tot.SAB.ottenibili||0)+(tot.DOM.ottenibili||0),1)}</td></tr></tbody></table>${decTable(m.summary.scostamento)}`;
 return `<div class="u-card u-c100" id="u-c100-chart"><h2>Curva degli ingressi e dei presidi ${c.day&&c.day!=='*'?`<small class="u-muted">${esc(DAY_LONG[DAYS.indexOf(day)])}</small>`:`<span class="u-actions">${U().seg(MODES,mode,'data-u="c100mode"')}</span>`}</h2>
  ${mode==='giorno'&&!(c.day&&c.day!=='*')?`<div class="u-card-tools">${U().seg(DAYS.map(g=>[g,g]),day,'data-u="c100day"')}</div>`:''}
  ${body}${mode==='confronto'?'':share}
  ${mode==='confronto'?'':`<p class="u-note">Barre: ingressi (scala a destra; «?» = ingressi non inseriti). Linee: persone presenti (scala a sinistra). Fondo giallo: Money Time. L’obiettivo inviato a Colab segue gli ingressi entro le ore realmente disponibili e le persone presenti in ogni fascia; non scende mai sotto il minimo.</p>`}</div>`+compareCard(D,c);}

/** P2-1 (D-346): perché le ore non seguono gli ingressi — scomposizione per causa, in punti percentuali di quota. */
function decTable(sc){if(!sc)return '';const gs=DAYS.filter(g=>sc[g]);if(!gs.length)return '';
 const pp=v=>v==null?'—':(Math.abs(v)<0.05?'0':(v>0?'+':'')+fmt(v,1)),cls=v=>v!=null&&Math.abs(v)>=3?'warn':'';
 const row=(k,l,t)=>`<tr data-c100dec="${k}"><td title="${esc(t)}">${l}</td>${gs.map(g=>`<td class="n ${k==='obiettivo'||k==='finale'?cls(sc[g][k]):''}">${pp(sc[g][k])}</td>`).join('')}</tr>`;
 return `<details class="u-c100-dec" open><summary>Perché le ore non seguono gli ingressi (punti di quota per causa)</summary><table class="u-tab"><thead><tr><th></th>${gs.map(g=>`<th class="n">${g}</th>`).join('')}</tr></thead><tbody>
  ${row('minimi','Minimi di presidio','Ore in più (o in meno) per rispettare i minimi rispetto alla sola curva')}
  ${row('persone','Persone e ore disponibili','Persone presenti, ore di contratto e massimo ore al giorno')}
  ${row('manuali','Obiettivi a mano e arrotondamento','Valori scritti a mano, presidio desiderato del calendario, arrotondamento a persone')}
  ${row('obiettivo','= Scostamento dell’obiettivo','Quota ore obiettivo − quota ingressi')}
  ${row('calcolo','Calcolo Colab / turni','Quota ore pianificate − quota ore obiettivo')}
  ${row('finale','= Scostamento dell’orario','Quota ore pianificate − quota ingressi')}</tbody></table>
  <p class="u-note">Esempio: SAB −4 nei minimi significa che, per coprire i minimi negli altri giorni, il sabato riceve 4 punti di quota in meno di quanto direbbero gli ingressi (1 punto ≈ ${fmt(sc[gs[0]].ore_per_punto,1)} h).</p></details>`;}

/** Confronto prima/dopo la generazione (fotografia del calcolo). */
function compareCard(D,c){const s=st(c),snaps=Object.values(D.curve_snapshots_v100||{}).filter(x=>x.week===D.week_start).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 if(!snaps.length)return `<div class="u-card"><h2>Prima e dopo il calcolo</h2><p class="u-empty">Il confronto compare dopo aver creato il file per Colab: il programma conserva gli obiettivi usati per quel calcolo e, all’importazione, il presidio generato.</p></div>`;
 const snap=snaps.find(x=>x.id===s.snap)||snaps[0],cmp=C().compare(D,snap),on=k=>!!isOn(s.cmpOn,k,CMP);
 const mode=c.day&&c.day!=='*'?'giorno':(s.mode==='confronto'?'settimana':s.mode),day=c.day&&c.day!=='*'?c.day:(s.day||'SAB');
 const rows=cmp.rows.map(r=>({...r,moneyTime:r.mt,hour:r.from.slice(0,3)+'00'}));
 const pts=points(rows,mode,day,['minimum','target','estimate','generated','current']);
 const ind=x=>x?`<td class="n">${pctS(x.copertura_obiettivo)}</td><td class="n">${pctS(x.copertura_mt)}</td><td class="n">${x.sotto_minimo}</td><td class="n">${x.sotto_obiettivo}</td><td class="n">${root.GOPVHours.ore(x.mancanti)} h${x.non_soddisfabili!=null?`<div class="u-muted" style="font-size:11px">migliorabili ${root.GOPVHours.ore(x.migliorabili)} h · non ottenibili ${root.GOPVHours.ore(x.non_soddisfabili)} h</div>`:''}</td><td class="n">${root.GOPVHours.ore(x.eccedenti)} h</td><td class="n">${root.GOPVHours.ore(x.scarto_stimato)} h</td>`:'<td class="n" colspan="7"><span class="u-muted">non ancora importato</span></td>';
 const g=cmp.generated,cur=cmp.current;
 const days=DAYS.filter(d=>cur.byDay[d]).map(d=>{const a=cur.byDay[d],b=g?.byDay[d];return `<tr><td>${d}</td><td class="n">${a.quota_ingressi==null?'—':fmt(a.quota_ingressi,1)+'%'}</td><td class="n">${b?.quota_ore==null?'—':fmt(b.quota_ore,1)+'%'}</td><td class="n">${a.quota_ore==null?'—':fmt(a.quota_ore,1)+'%'}</td><td class="n ${Math.abs(a.scarto_pp||0)>3?'warn':''}">${a.scarto_pp==null?'—':(a.scarto_pp>0?'+':'')+fmt(a.scarto_pp,1)}</td><td class="n">${pctS(a.copertura)}</td><td class="n">${fmt(a.mancanti,1)}</td><td class="n">${fmt(a.eccedenti,1)}</td></tr>`;}).join('');
 return `<div class="u-card u-c100" id="u-c100-compare"><h2>Prima e dopo il calcolo <span class="u-actions">${snaps.length>1?`<select data-c100snap aria-label="Calcolo da confrontare">${snaps.map(x=>`<option value="${esc(x.id)}" ${x.id===snap.id?'selected':''}>File del ${esc(new Date(x.at).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))}${x.generated?' · importato':''}</option>`).join('')}</select>`:''}</span></h2>
  <p class="u-muted">Riferimento: file per Colab del ${esc(new Date(snap.at).toLocaleString('it-IT'))}${snap.generated?` · risultato importato il ${esc(new Date(snap.imported_at).toLocaleString('it-IT'))}`:' · risultato non ancora importato'}. Il riferimento non cambia con l’importazione né con le modifiche successive.</p>
  ${svg(pts,CMP,on,{title:'Prima e dopo il calcolo'})}${legend(CMP,on,'data-c100c')}
  <table class="u-tab"><thead><tr><th>Presidio</th><th class="n" title="Somma su ogni fascia di min(presenti, obiettivo) ÷ somma degli obiettivi (persone × ore)">Copertura obiettivo</th><th class="n">Copertura Money Time</th><th class="n">Fasce sotto il minimo</th><th class="n">Fasce sotto l’obiettivo</th><th class="n" title="Persone-ora mancanti rispetto all’obiettivo, fascia per fascia (un’eccedenza non compensa una mancanza)">Ore-persona mancanti</th><th class="n">Ore-persona eccedenti</th><th class="n" title="Somma degli scarti in valore assoluto dal presidio stimato">Scarto dallo stimato</th></tr></thead>
   <tbody><tr><td>Generato da Colab</td>${ind(g)}</tr><tr><td>Attuale</td>${ind(cur)}</tr></tbody></table>
  <table class="u-tab"><thead><tr><th>Giorno</th><th class="n">Quota ingressi</th><th class="n">Quota ore generate</th><th class="n">Quota ore attuali</th><th class="n" title="Quota ore attuali − quota ingressi, in punti percentuali">Scarto (punti)</th><th class="n">Copertura obiettivo</th><th class="n">Mancanti h</th><th class="n">Eccedenti h</th></tr></thead><tbody>${days}</tbody></table>
  <p class="u-note">Presidio = persone del presidio commerciale presenti nella fascia secondo i turni dell’orario (pause escluse). Non è presenza lavorata: mancano le timbrature.${cur.obiettivo_significativo?'':' <b class="warn">In questo calcolo l’obiettivo coincideva con il minimo: la copertura commerciale non è misurabile.</b>'}</p></div>`;}

// ── Tabella del giorno: obiettivo modificabile con origine ──
function sourceLabel(r){if(!r.manual)return `<span class="u-chip" title="Calcolato da ingressi e ore disponibili: si aggiorna da solo">auto</span>`;
 const k=r.manual.kind;return `<span class="u-chip ${k==='storico'||r.stale?'warn':''}" title="${esc(C().MANUAL_KIND[k]||'')}${r.stale?` · impostato quando l’automatico era ${r.manual.auto}, oggi ${r.auto}`:''}">${esc({direttore:'direttore',evento:'evento',settimana:'settimana',giornaliero:'obiettivi giorn.',storico:'da verificare'}[k]||k)}</span>`;}
function targetInput(r){return `<input type="text" inputmode="numeric" class="num" data-c100t="${esc(r.key)}" value="${r.manual?esc(r.manual.value):''}" placeholder="${esc(r.auto)}" aria-label="Obiettivo ${esc(r.key)} (vuoto = automatico ${esc(r.auto)})" title="Vuoto = automatico (${esc(r.auto)} persone)" style="width:46px">`;}

function onChange(e){const t=e.target;
 if(t.dataset.c100s!=null||t.dataset.c100c!=null){const c=U().ctxFor({id:'productivity'}),s=st(c);if(t.dataset.c100s!=null)s.on[t.dataset.c100s]=t.checked;else s.cmpOn[t.dataset.c100c]=t.checked;U().rerender();return true;}
 if(t.dataset.c100snap!=null){st(U().ctxFor({id:'productivity'})).snap=t.value;U().rerender();return true;}
 if(t.dataset.c100t){const key=t.dataset.c100t,raw=t.value.trim(),v=raw===''?null:Number(raw.replace(',','.'));
  if(raw!==''&&(!Number.isInteger(v)||v<0||v>60)){t.setAttribute('aria-invalid','true');t.title='Persone intere tra 0 e 60';return true;}
  t.removeAttribute('aria-invalid');const r=C().compute(U().state()).rows.find(x=>x.key===key);
  U().commit(D=>{C().setManual(D,key,v,'direttore',r?.auto);C()._reset();});return true;}
 return false;}
function action(a,b,c){if(a==='c100mode'){st(c).mode=b.dataset.k;U().rerender();return true;}
 if(a==='c100day'){st(c).day=b.dataset.k;U().rerender();return true;}
 if(a==='c100metric'){st(c).metric=b.dataset.k;U().rerender();return true;}
 return false;}

// ── Money Time in Regole e presidi ──
function mtSummary(D){const m=C().mtConfig(D);let n=0;try{n=C().compute(D).summary.fasce_mt;}catch(_){}
 return esc(`${({auto:'automatico',manuale:'manuale',misto:'misto'})[m.mode]} · soglia ${m.soglia}%${m.soglia_weekend!==m.soglia?' (weekend '+m.soglia_weekend+'%)':''} del picco ${m.criterio==='settimana'?'della settimana':'del giorno'} · ${n} fasce questa settimana`);}
function mtEditor(D){const m=C().mtConfig(D),cm=C().compute(D),rows=cm.rows,wk=D.week_start;
 const hours=[...new Set(rows.map(r=>r.hour))].sort(),byKey=Object.fromEntries(rows.map(r=>[r.key,r]));
 const cell=(g,h)=>{const r=byKey[g+'|'+h];if(!r)return '<td class="n u-muted">—</td>';const src=r.mt?.src;
  return `<td class="n"><button type="button" class="u-mt ${r.moneyTime?'on':''} ${src!=='auto'?'man':''}" data-u="mtcell" data-k="${esc(r.key)}" title="${esc(r.mt?.why||'')}" aria-pressed="${r.moneyTime}">${r.moneyTime?'MT':'·'}</button></td>`;};
 const radio=(name,val,cur,lab,hint)=>`<label class="u-field" style="display:block"><input type="radio" name="${name}" data-mt="${name}" value="${val}" ${cur===val?'checked':''}> <b>${lab}</b> <small class="u-muted">${hint}</small></label>`;
 const changes=Object.values(m.manuale||{}).reduce((a,x)=>a+Object.keys(x||{}).length,0),exc=Object.values(m.settimane?.[wk]||{}).reduce((a,x)=>a+Object.keys(x||{}).length,0);
 return `<div class="u-form">
  ${radio('mode','auto',m.mode,'Automatica','il programma sceglie le fasce dagli ingressi')}
  ${radio('mode','misto',m.mode,'Mista','il programma propone, tu aggiungi o togli fasce (le tue scelte valgono ogni settimana)')}
  ${radio('mode','manuale',m.mode,'Manuale','scegli tu le fasce prioritarie')}
  <label class="u-field"><span>Soglia feriali (% del picco)</span><input type="text" inputmode="numeric" class="num" data-mtn="soglia" value="${m.soglia}" aria-label="Soglia Money Time feriali" style="width:60px"></label>
  <label class="u-field"><span>Soglia sabato e domenica</span><input type="text" inputmode="numeric" class="num" data-mtn="soglia_weekend" value="${m.soglia_weekend}" aria-label="Soglia Money Time weekend" style="width:60px"></label>
  <label class="u-field"><span>Picco di riferimento</span><select data-mtsel="criterio" aria-label="Picco di riferimento"><option value="giorno" ${m.criterio==='giorno'?'selected':''}>del giorno (ogni giorno ha le sue fasce)</option><option value="settimana" ${m.criterio==='settimana'?'selected':''}>della settimana (i giorni forti pesano di più)</option></select></label></div>
  <p class="u-note">Clic su una fascia: ${m.mode==='auto'?'passa alla modalità mista e aggiunge/toglie la fascia':'aggiunge o toglie la fascia'}. Con <b>Maiusc+clic</b> la modifica vale solo per la settimana corrente (evento, promozione). Passa il mouse su una fascia per il motivo.</p>
  <div class="u-scroll" style="max-height:none"><table class="u-tab u-mt-grid"><thead><tr><th>Ora</th>${DAYS.map(g=>`<th class="n">${g}</th>`).join('')}</tr></thead><tbody>${hours.map(h=>`<tr><td>${h.slice(0,2)}</td>${DAYS.map(g=>cell(g,h)).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="u-note">${cm.summary.fasce_mt} fasce Money Time in questa settimana · ${changes} scelte del direttore · ${exc} eccezioni della settimana.
   <button type="button" class="ds-btn sec" data-u="mtreset" ${changes||exc||m.mode!=='auto'?'':'disabled'}>Ripristina il calcolo automatico</button></p>
  <p class="u-note">Le stesse fasce sono mostrate nei grafici, inviate a Colab (config.money_time) e lette dal motore, che dà più peso alla copertura dell’obiettivo in queste fasce.</p>`;}
function mtChange(e){const t=e.target;if(!(t.dataset.mt||t.dataset.mtn||t.dataset.mtsel))return false;const u=U();
 if(t.dataset.mtn){const v=Number(String(t.value).replace(',','.'));if(!Number.isFinite(v)||v<30||v>100){t.setAttribute('aria-invalid','true');t.title='Valore tra 30 e 100';return true;}t.removeAttribute('aria-invalid');}
 u.commit(D=>{const c=D.scheduler_cfg.money_time_v100=D.scheduler_cfg.money_time_v100||{};
  if(t.dataset.mt)c.mode=t.value;else if(t.dataset.mtn)c[t.dataset.mtn]=Number(String(t.value).replace(',','.'));else c[t.dataset.mtsel]=t.value;C()._reset();});return true;}
function mtAction(a,b,ev){if(a==='mtreset'){U().commit(D=>{D.scheduler_cfg.money_time_v100={soglia:80};C()._reset();});return true;}
 if(a!=='mtcell')return false;const key=b.dataset.k,[g,h]=key.split('|'),week=ev?.shiftKey;
 U().commit(D=>{const c=D.scheduler_cfg.money_time_v100=D.scheduler_cfg.money_time_v100||{};const r=C().compute(D).rows.find(x=>x.key===key);if(!r)return;const want=!r.moneyTime;
  if(week){const w=((c.settimane=c.settimane||{})[D.week_start]=c.settimane[D.week_start]||{});(w[g]=w[g]||{})[h]=want;}
  else{if(!c.mode||c.mode==='auto')c.mode='misto';const man=(c.manuale=c.manuale||{});(man[g]=man[g]||{});
   if(c.mode==='misto'&&want===r.mt.auto)delete man[g][h];else man[g][h]=want;
   const w=c.settimane?.[D.week_start]?.[g];if(w)delete w[h];}
  C()._reset();});return true;}

root.GOPV100UI={chartCard,compareCard,sourceLabel,targetInput,onChange,action,mtSummary,mtEditor,mtChange,mtAction,points};
if(typeof module==='object'&&module.exports)module.exports={points};
})(typeof window!=='undefined'?window:globalThis);
