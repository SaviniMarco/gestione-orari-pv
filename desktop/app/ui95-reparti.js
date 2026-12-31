/* Fase 12 — Regole › Reparti: elenco dei reparti + pannello del reparto scelto + settimana grafica.
 * Sostituisce la tabella a 10 colonne (Fase 7). Dati: D.gruppi_presidio[i].presidio_v95 (presidi95.js, fonte unica);
 * nome, eliminazione e «Aggiungi reparto» restano quelli di ui90-rules.js (stessi data-g / data-u).
 * Le persone abilitate si cambiano anche da qui: D.turni_db[nome].reparti_abilitati (come nella scheda persona).
 * BUG-180: «Elimina reparto» era disattivato quando il reparto aveva persone (solo un suggerimento al passaggio del mouse):
 * ora chiede dove spostare le persone e spiega cosa succede a fasce, abilitazioni e turni.
 * D-180/T-180: copertura ridotta accettata per reparto (presidio_v95.copertura_pct) e verifica «le ore bastano?» per
 * reparto e per fascia (GOPV92Feasibility.groupCoverage sullo stesso file per Colab).
 */
(function(root){
'use strict';
const U=root.GOPVUI,P=root.GOPV95Presidi;if(!U||!P)return;
const {DAYS,esc}=U;
const LAB={LUN:'Lun',MAR:'Mar',MER:'Mer',GIO:'Gio',VEN:'Ven',SAB:'Sab',DOM:'Dom'};
const TABS=[['FERIALI','Feriali (Lun–Ven)'],['SAB','Sabato'],['DOM','Domenica'],['FESTIVI','Festivi']];
const H0=6,H1=23;
const CSS=`.r393-tab tr[data-u]{cursor:pointer}.r393-tab tr.on>*{background:var(--ds-acc-bg)}.r393-tab tr.on>th{box-shadow:inset 3px 0 0 var(--ds-acc)}.r393-tab tr[data-u]:hover{background:var(--ds-surface-2)}
.r95.r393{display:block}.r393-h{margin:14px 0 6px}.r393-h h3{margin:0}h3.r393-h{margin:16px 0 6px}.r393-ppl{display:grid;gap:8px;margin-bottom:6px}.r393-ppl select{margin-top:4px;max-width:280px}
.r393-x{border:0;background:none;color:inherit;cursor:pointer;font:inherit;padding:0 0 0 4px}.r393-colab{margin-top:14px}.r393-colab>summary{cursor:pointer}.r393-more{margin-top:6px}
.r95{display:grid;grid-template-columns:220px minmax(0,1fr);border:1px solid var(--ds-line);border-radius:var(--ds-radius-lg);overflow:hidden;background:var(--ds-surface);margin-top:10px}
.r95-list{background:var(--ds-surface-2);border-right:1px solid var(--ds-line);padding:8px}
.r95-rep{display:block;width:100%;text-align:left;border:1px solid transparent;background:none;font:inherit;color:inherit;padding:7px 9px;border-radius:var(--ds-radius);cursor:pointer;margin-bottom:3px}
.r95-rep b{display:block}.r95-rep span{font-size:var(--ds-fs-xs);color:var(--ds-muted)}
.r95-rep.on{background:var(--ds-acc-bg);border-color:var(--ds-acc);box-shadow:inset 3px 0 0 var(--ds-acc)}.r95-rep.off b{color:var(--ds-muted);text-decoration:line-through}
.r95-pane{padding:12px 14px;min-width:0}.r95-row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:8px}
.r95-opt{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin:4px 0 10px}
.r95-box{border:1px solid var(--ds-line);border-radius:var(--ds-radius);padding:8px 10px;background:var(--ds-surface-2)}.r95-box b{display:block;margin-bottom:4px}.r95-box small{display:block;color:var(--ds-muted);margin-top:4px}
.r95-chips{display:flex;flex-wrap:wrap;gap:5px}.r95-chip{border:1px solid var(--ds-line);border-radius:12px;padding:1px 9px;background:var(--ds-surface);font:var(--ds-fs-sm) var(--ds-font);color:var(--ds-ink);cursor:pointer}
.r95-chip.nat{background:var(--ds-acc-bg);border-color:var(--ds-acc);color:var(--ds-acc);cursor:default}.r95-chip.ab{background:var(--ds-ok-bg);border-color:var(--ds-ok);color:var(--ds-ok)}
.r95-tabs{display:flex;flex-wrap:wrap;gap:3px;border-bottom:1px solid var(--ds-line);margin-top:4px}
.r95-tabs button{border:1px solid transparent;border-bottom:0;background:none;color:var(--ds-muted);font:inherit;padding:6px 11px;cursor:pointer;border-radius:6px 6px 0 0}
.r95-tabs button.on{background:var(--ds-surface);border-color:var(--ds-line);color:var(--ds-ink);font-weight:600;margin-bottom:-1px}
.r95 .u-mode button.on{background:var(--ds-acc-bg);color:var(--ds-acc)}.r95 .u-mode button.on.hard{background:var(--ds-bad-bg);color:var(--ds-bad)}.r95 .u-mode button.on.soft{background:var(--ds-warn-bg);color:var(--ds-warn)}.r95 .u-mode{flex-wrap:wrap}
.r449-c{white-space:nowrap}.r449-c select{margin-left:4px}.r449-c input.k{width:44px;text-align:right}.r95 input.t{width:84px}.r95 input.k{width:44px;text-align:right}
.r95-pop{border:1px solid var(--ds-line);border-radius:var(--ds-radius);padding:8px 10px;margin:6px 0;background:var(--ds-surface-2)}
.r95-say{background:var(--ds-acc-bg);border-radius:var(--ds-radius);padding:7px 10px;margin:8px 0;font-size:var(--ds-fs-sm)}
.r95-wk{margin-top:10px}.r95-wr,.r95-wh{display:grid;grid-template-columns:62px minmax(0,1fr);align-items:center}.r95-wr{height:26px;border-bottom:1px dashed var(--ds-line)}
.r95-wr>span{font-size:var(--ds-fs-xs);color:var(--ds-muted)}
.r95-tr{position:relative;height:22px;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(100%/${H1-H0} - 1px),var(--ds-line) calc(100%/${H1-H0} - 1px),var(--ds-line) calc(100%/${H1-H0}))}
.r95-cl{position:absolute;top:0;bottom:0;background:#eef1f5}.r95-b{position:absolute;bottom:0;border-radius:3px 3px 0 0;border-left:1px solid #fff}.r95-b.m{background:var(--ds-acc)}.r95-b.d{background:#9cbcec}
.r95-l{position:absolute;top:0;bottom:0;display:flex;align-items:center;justify-content:center}.r95-l b{font-size:var(--ds-fs-xs);line-height:15px;padding:0 5px;border-radius:8px;background:#fff;border:1px solid var(--ds-line);white-space:nowrap}
.r95-hrs{display:flex;justify-content:space-between;font-size:var(--ds-fs-xs);color:var(--ds-muted)}
.r95-leg{display:flex;gap:12px;flex-wrap:wrap;font-size:var(--ds-fs-xs);color:var(--ds-muted);margin-top:4px}.r95-leg i{display:inline-block;width:12px;height:9px;border-radius:2px;margin-right:4px;vertical-align:middle}
@media(max-width:900px){.r95{grid-template-columns:1fr}.r95-list{border-right:0;border-bottom:1px solid var(--ds-line);display:flex;overflow-x:auto;gap:4px}.r95-rep{min-width:140px}}`;
function css(){if(typeof document==='undefined'||document.getElementById('r95-css'))return;const s=document.createElement('style');s.id='r95-css';s.textContent=CSS;document.head.append(s);}

const MODES={hard:'obbligatoria',soft:'preferibile',off:'disattivata'};
const gmode=D=>String(D.scheduler_cfg?.rules_v61?.vincoli?.presidio_min_reparto||'hard').toLowerCase();
const people=D=>Object.entries(D.turni_db||{}).filter(([,p])=>p&&!p.cessato);
function summary(g){const p=g.presidio_v95;if(!p)return'';if(!p.pianificato)return'non pianificato da Colab';if(!p.attivo)return'regola spenta';
 const all=[...Object.values(p.fasce).filter(Array.isArray).flat(),...Object.values(p.giorni||{}).flat()];if(!all.length)return'nessuna fascia';
 return`${(p.fasce.FERIALI||[]).length} fasce feriali · minimo fino a ${Math.max(...all.map(x=>x.min))}, vorrei fino a ${Math.max(...all.map(x=>x.des))}`;}
function seg(i,field,val,opts,label){return`<div class="u-mode" role="group" aria-label="${esc(label)}">${opts.map(([k,l,c])=>`<button type="button" data-u="r95set" data-k="${esc(i+'|'+field+'|'+k)}" class="${String(val)===String(k)?'on '+(c||''):''}" aria-pressed="${String(val)===String(k)}">${esc(l)}</button>`).join('')}</div>`;}
/** D-449: c.r95wk = si guarda e si cambia solo la settimana aperta (presidio_v95.settimane), la base non si tocca. */
const leggi=(D,p,c)=>c.r95wk?P.perSettimana(p,D.week_start):p,scrivi=(D,p,c)=>c.r95wk?P.rivedi(p,D.week_start):p;
/** Fasce mostrate/modificate nella scheda corrente (null = festivi che rimandano ad altro). */
function shown(p,c){if(c.r95tab==='FERIALI')return c.r95day?(p.giorni[c.r95day]||p.fasce.FERIALI):p.fasce.FERIALI;
 if(c.r95tab==='FESTIVI')return Array.isArray(p.fasce.FESTIVI)?p.fasce.FESTIVI:null;return p.fasce[c.r95tab]||[];}
/** Elenco da modificare (in una copia di D dentro commit): crea le fasce proprie del giorno al primo cambio. */
function target(p,c){if(c.r95tab==='FERIALI'&&c.r95day){if(!p.giorni[c.r95day])p.giorni[c.r95day]=P.clone(p.fasce.FERIALI);return p.giorni[c.r95day];}
 if(c.r95tab==='FESTIVI'){if(!Array.isArray(p.fasce.FESTIVI))p.fasce.FESTIVI=[];return p.fasce.FESTIVI;}return p.fasce[c.r95tab]=p.fasce[c.r95tab]||[];}
const tabLabel=c=>c.r95tab==='FERIALI'&&c.r95day?({LUN:'Lunedì',MAR:'Martedì',MER:'Mercoledì',GIO:'Giovedì',VEN:'Venerdì'})[c.r95day]:TABS.find(t=>t[0]===c.r95tab)[1];

/** D-395: orari della tendina (ogni 30 minuti nell'apertura del tipo di giorno; il valore salvato resta anche se fuori passo). */
function openOf(D,c){if(c.r95wk&&D.week_start&&c.r95tab!=='FESTIVI'&&root.GOPVOpening?.effective){// settimana: gli orari veri di quei giorni (dal primo che apre all'ultimo che chiude)
  let a=null,b=null;for(const d of c.r95tab==='FERIALI'?(c.r95day?[c.r95day]:DAYS.slice(0,5)):[c.r95tab]){let o=null;try{o=root.GOPVOpening.effective(D,d);}catch(_){}if(!o)continue;const x=P.tm(o.a),y=o.b==='24:00'?1440:P.tm(o.b);if(x==null||y==null)continue;a=a==null?x:Math.min(a,x);b=b==null?y:Math.max(b,y);}
  if(a!=null)return[a,b];}
 const d=c.r95tab==='FERIALI'?(c.r95day||'LUN'):c.r95tab==='FESTIVI'?'DOM':c.r95tab;const o=root.GOPVOpening?.base?.(D,d);
 const a=o?P.tm(o.a):9*60,b=o?(o.b==='24:00'?1440:P.tm(o.b)):21*60;return[a??540,b??1260];}
function timeSel(i,k,f,val,open,nome){const opts=[];for(let m=Math.ceil(open[0]/30)*30;m<=open[1];m+=30)opts.push(hm(m));if(val&&!opts.includes(val)){opts.push(val);opts.sort();}
 const first=f==='dal'?'apertura':'chiusura';
 return`<select class="t" data-r95f="${i}|${k}|${f}" aria-label="${f==='dal'?'Dalle':'Alle'}, ${nome?esc(nome)+', ':''}fascia ${k+1}"><option value=""${val?'':' selected'}>${first}</option>${opts.map(o=>`<option value="${o}"${o===val?' selected':''}>${o}</option>`).join('')}</select>`;}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const REG=[[100,'fisso'],...P.PCTS.filter(v=>v<100).map(v=>[v,`può scendere al ${v}%`]),[0,'se possibile']];
/** D-449: numero di persone + regola, uguale per minimo e vorrei. Usata dalla scheda del reparto e dalla settimana. */
function cella(i,k,x,cosa,nome){const v=cosa==='min'?x.min:x.des,vuoto=!(+v>0)||(cosa==='des'&&+x.des<=+x.min),q=cosa==='min'?P.regolaMin(x):P.regolaDes(x);
 const parte=cosa==='min'&&!q&&x.obl>0&&x.obl<x.min,lab=cosa==='min'?'Minimo':'Vorrei';
 return`<td class="r449-c"><input type="text" inputmode="numeric" class="k num" data-r95f="${i}|${k}|${cosa}" value="${cosa==='des'&&vuoto?'':esc(v)}"${cosa==='des'?' placeholder="—"':''} aria-label="${lab}, ${esc(nome)}">
 <select data-r95f="${i}|${k}|${cosa==='min'?'rmin':'rdes'}" aria-label="Regola del ${lab.toLowerCase()}, ${esc(nome)}"${vuoto?' disabled':''}>${vuoto?'<option>—</option>':(parte?`<option value="p" selected>almeno ${x.obl} sempre</option>`:'')+REG.map(([n,l])=>`<option value="${n}"${!parte&&n===q?' selected':''}>${l}</option>`).join('')}</select></td>`;}
const AIUTO=`<b>Minimo</b>: le persone che servono sempre. <b>Vorrei</b>: quante ne vorresti quando le ore bastano; vuoto = nessuna richiesta, il reparto prende la sua parte come gli altri. Per ognuno scegli la regola: <b>fisso</b> = non si scende mai; <b>può scendere al 90%, 80%…</b> = nella settimana almeno quella parte delle ore di quella fascia è coperta; <b>se possibile</b> = si prova, senza togliere persone alle ore di punta. Il calcolo copre prima i minimi, poi la curva degli ingressi, e divide le persone tra i reparti seguendo i «vorrei».`;
function table(D,i,p,c){const fs=shown(p,c),open=openOf(D,c);
 const fest=c.r95tab==='FESTIVI'?`<div class="r95-row" style="margin-top:8px"><span class="u-muted">Nei giorni festivi della settimana il reparto usa</span>${seg(i,'festivi',Array.isArray(p.fasce.FESTIVI)?'PROPRIE':p.fasce.FESTIVI,[['DOM','le fasce della domenica'],['GIORNO','le fasce del giorno'],['chiuso','nessuna fascia'],['PROPRIE','fasce proprie']],'Festivi')}</div>`:'';
 if(!fs)return fest;
 const same=c.r95tab==='FERIALI'&&c.r95day&&!p.giorni[c.r95day];
 return fest+`${same?`<p class="u-note">${esc(tabLabel(c))} è uguale agli altri feriali: se cambi qualcosa avrà fasce proprie.</p>`:''}
 <table class="u-tab r395-f" style="margin-top:6px"><thead><tr><th>Dalle</th><th>Alle</th><th>Minimo</th><th>Vorrei</th><th></th></tr></thead><tbody>
 ${fs.map((x,k)=>`<tr data-key="${'f|'+k}"><td>${timeSel(i,k,'dal',x.dal,open)}</td><td>${timeSel(i,k,'al',x.al,open)}</td>
  ${cella(i,k,x,'min','fascia '+(k+1))}${cella(i,k,x,'des','fascia '+(k+1))}
  <td class="n"><button type="button" class="ds-btn link" data-u="r95delf" data-k="${i}|${k}" aria-label="Elimina fascia ${k+1}">Elimina</button></td></tr>`).join('')||'<tr><td colspan="5" class="u-empty">Nessuna fascia: in questi giorni il reparto non è richiesto.</td></tr>'}
 </tbody></table>
 <div class="u-err" data-err="r95" role="alert"></div>
 <div class="u-chips" style="margin-top:6px"><button type="button" class="ds-btn sec" data-u="r95addf" data-k="${i}">Aggiungi fascia</button>
  <button type="button" class="ds-btn link" data-u="r95pop" data-k="days">Copia su altri giorni…</button>
  ${c.r95tab==='FERIALI'&&c.r95day&&p.giorni[c.r95day]?`<button type="button" class="ds-btn link" data-u="r95reset" data-k="${i}">Torna uguale ai feriali</button>`:''}</div>
 <p class="u-note" data-r395-help>${AIUTO} «Aggiungi fascia» parte da dove finisce l’ultima (se arriva alla chiusura, la divide). Fuori dalle fasce il reparto non è richiesto.</p>`;}
function popup(D,i,c){const gs=D.gruppi_presidio;
 if(c.r95pop==='days')return`<div class="r95-pop"><b>Copia le fasce di ${esc(tabLabel(c))} su:</b><div class="r95-chips" style="margin:6px 0">${[...DAYS,'FESTIVI'].map(d=>`<label class="r95-chip"><input type="checkbox" data-r95cp="${d}"> ${d==='FESTIVI'?'Festivi':LAB[d]}</label>`).join('')}</div>
  <button type="button" class="ds-btn" data-u="r95cpdays" data-k="${i}">Copia</button> <button type="button" class="ds-btn link" data-u="r95pop" data-k="">Annulla</button><p class="u-note">Copiare su un feriale gli dà fasce proprie; copiare su Lun–Ven insieme cambia tutti i feriali.</p></div>`;
 if(c.r95pop==='rep')return`<div class="r95-pop"><b>Copia tutte le fasce (ogni tipo di giorno) da</b> <select id="r95cprep" aria-label="Reparto da cui copiare">${gs.map((g,j)=>j===i?'':`<option value="${j}">${esc(g.nome)}</option>`).join('')}</select>
  <button type="button" class="ds-btn" data-u="r95cprep" data-k="${i}">Copia</button> <button type="button" class="ds-btn link" data-u="r95pop" data-k="">Annulla</button><p class="u-note">Sostituisce le fasce di ${esc(gs[i].nome)}. Persone e opzioni non cambiano.</p></div>`;return'';}
function week(D,g){const p=P.perSettimana(g.presidio_v95,D.week_start),F=root.GOPVFestivi,ws=D.week_start;const pct=m=>(Math.max(0,Math.min(1,(m-H0*60)/((H1-H0)*60)))*100).toFixed(2)+'%';
 let MX=2;const rows=DAYS.map((d,i)=>{const ds=P.dateOf(ws,i),fe=ds&&F?F.nome(ds,D):null,o=root.GOPVOpening?.base(D,d);
  const open=o?[P.tm(o.a),o.b==='24:00'?1440:P.tm(o.b)]:null;const fs=open&&p.attivo&&p.pianificato?P.dayFasce(p,d,!!fe):[];
  const segs=fs.map(x=>{const a=x.dal===''?open[0]:P.tm(x.dal),b=x.al===''?open[1]:P.tm(x.al);if(a==null||b==null||b<=a)return null;MX=Math.max(MX,x.des,x.min);return{a:Math.max(a,open[0]),b:Math.min(b,open[1]),x};}).filter(s=>s&&s.b>s.a);
  return{d,fe,open,segs};});
 const h=v=>Math.round(Math.min(v,MX)/MX*100)+'%';
 const lines=rows.map(r=>`<div class="r95-wr"><span title="${esc(r.fe||'')}">${LAB[r.d]}${r.fe?' ★':''}</span><div class="r95-tr">${r.open?`<div class="r95-cl" style="left:0;width:${pct(r.open[0])}"></div><div class="r95-cl" style="left:${pct(r.open[1])};right:0"></div>`:'<div class="r95-cl" style="left:0;right:0"></div>'}
  ${r.segs.map(({a,b,x})=>{const w=`left:${pct(a)};width:calc(${pct(b)} - ${pct(a)})`;return`<div class="r95-b d" style="${w};height:${h(x.des)}"></div><div class="r95-b m" style="${w};height:${h(x.min)}"></div><div class="r95-l" style="${w}" title="${esc((x.dal||'apertura')+'–'+(x.al||'chiusura')+': minimo '+x.min+', vorrei '+x.des)}"><b>${x.min}${x.des>x.min?'·'+x.des:''}</b></div>`;}).join('')}</div></div>`).join('');
 const hrs=[];for(let k=H0;k<=H1;k+=2)hrs.push(`<span>${k}</span>`);
 return`<div class="r95-wk"><h3 style="margin:6px 0">${esc(g.nome)} nella settimana ${esc(U.weekLabel?U.weekLabel(D):ws||'')}</h3>${lines}<div class="r95-wh"><span></span><div class="r95-hrs">${hrs.join('')}</div></div>
 <div class="r95-leg"><span><i style="background:var(--ds-acc)"></i>minimo</span><span><i style="background:#9cbcec"></i>vorrei (altezza = persone)</span><span>numeri: minimo · vorrei</span><span><i style="background:#eef1f5;border:1px solid var(--ds-line)"></i>negozio chiuso</span>${rows.some(r=>r.fe)?'<span>★ festivo</span>':''}</div></div>`;}
function say(D,g){const p=g.presidio_v95;if(!p.pianificato)return`Colab non mette in orario il reparto ${esc(g.nome)} né le persone che vi appartengono.`;
 if(!p.attivo)return`Regola spenta: Colab non chiede presenze per ${esc(g.nome)}. Le fasce restano salvate.`;
 const reg=n=>n===100?'fisso':n?'può scendere al '+n+'%':'se possibile';
 const fe=(p.fasce.FERIALI||[]).map(x=>`${x.dal||'apertura'}–${x.al||'chiusura'} minimo ${x.min}${x.min?` (${!P.regolaMin(x)&&x.obl?'almeno '+x.obl+' sempre':reg(P.regolaMin(x))})`:''}${x.des>x.min?`, vorrei ${x.des} (${reg(P.regolaDes(x))})`:''}`).join('; ');
 const off=P.modeOf(g,gmode(D))==='off',r=P.reducedPct(g,gmode(D));
 if(off)return`Minimi dei reparti spenti nella regola generale: Colab non chiede presenze per ${esc(g.nome)}. Le fasce restano salvate.`;
 return`Nei feriali ${esc(g.nome)}: ${esc(fe||'nessuna fascia')}.${r?` In tutto il reparto, dei minimi non fissi accetti almeno il <b>${r}%</b> delle ore nella settimana.`:''} ${p.conta_commerciale?'Chi è nel reparto conta anche nel presidio commerciale.':'Chi è nel reparto <b>non</b> conta nel presidio commerciale.'}`;}

// ---------- Elimina reparto (BUG-180) ----------
const upn=s=>String(s||'').trim().toUpperCase();
function delPop(D,i,nat,arch){const gs=D.gruppi_presidio,g=gs[i],G=upn(g.nome);
 const ab=people(D).filter(([,x])=>(x.reparti_abilitati||[]).map(upn).includes(G)).length;
 const rows=DAYS.reduce((t,d)=>t+(D.entries?.[d]||[]).filter(r=>upn(r._grp||r.dept)===G&&r.dipendente).length,0);
 const opts=gs.map((x,j)=>j===i?'':`<option value="${esc(x.nome)}">${esc(x.nome)}</option>`).join('');
 if(arch)return`<div class="r95-pop" role="dialog" aria-label="Archivia reparto"><b>Archiviare il reparto ${esc(g.nome)}?</b>
 <p style="margin:4px 0">Il reparto esce da regole, presidio e file per Colab, ma resta salvato con fasce, opzioni e abilitazioni: puoi ripristinarlo quando vuoi da «Reparti archiviati». Le settimane passate e i report non cambiano.</p>
 <ul style="margin:6px 0 6px 18px;padding:0">
  ${nat.length?`<li>${nat.length} ${nat.length===1?'persona ha':'persone hanno'} ${esc(g.nome)} come reparto principale (${esc(nat.slice(0,4).join(', '))}${nat.length>4?'…':''}). Spostale in:
   <select id="r95delto" aria-label="Nuovo reparto delle persone">${opts}<option value="">nessun reparto (da completare nella scheda)</option></select></li>`:'<li>Nessuna persona ha questo reparto come principale.</li>'}
  ${ab?`<li>${ab} ${ab===1?'abilitazione viene sospesa':'abilitazioni vengono sospese'} e ${ab===1?'torna':'tornano'} con il ripristino.</li>`:''}
  ${rows?`<li>${rows} turni di questa settimana restano alle persone e passano al nuovo reparto.</li>`:''}</ul>
 <button type="button" class="ds-btn" data-u="r95arch" data-k="${i}">Archivia ${esc(g.nome)}</button> <button type="button" class="ds-btn link" data-u="r95pop" data-k="">Annulla</button></div>`;
 return`<div class="r95-pop" role="dialog" aria-label="Elimina reparto"><b>Eliminare il reparto ${esc(g.nome)}?</b>
 <p style="margin:4px 0">Se pensi di riusarlo (reparto stagionale, chiusura temporanea) scegli <button type="button" class="ds-btn link" data-u="r95pop" data-k="arch">Archivia</button>: non perdi le impostazioni.</p>
 <ul style="margin:6px 0 6px 18px;padding:0">
  ${nat.length?`<li>${nat.length} ${nat.length===1?'persona ha':'persone hanno'} ${esc(g.nome)} come reparto principale (${esc(nat.slice(0,4).join(', '))}${nat.length>4?'…':''}). Spostale in:
   <select id="r95delto" aria-label="Nuovo reparto delle persone">${opts}<option value="">nessun reparto (da completare nella scheda)</option></select></li>`:'<li>Nessuna persona ha questo reparto come principale.</li>'}
  ${ab?`<li>${ab} ${ab===1?'persona è abilitata':'persone sono abilitate'} a coprirlo: l’abilitazione viene tolta.</li>`:''}
  <li>Le fasce di presidio di ${esc(g.nome)} vengono cancellate (restano nei backup).</li>
  <li>Turni già scritti: ${rows?`${rows} turni restano alle persone e passano al nuovo reparto; `:''}le righe vuote del reparto vengono tolte.</li></ul>
 <button type="button" class="ds-btn" style="background:var(--ds-bad);border-color:var(--ds-bad);color:#fff" data-u="r95del" data-k="${i}">Elimina ${esc(g.nome)}</button> <button type="button" class="ds-btn link" data-u="r95pop" data-k="">Annulla</button></div>`;}
/** P1-5 (D-321): archivia = come elimina per la settimana corrente, ma il reparto resta in D.reparti_archiviati
 *  con la sua configurazione, chi lo aveva come principale e chi era abilitato, per poterlo ripristinare. */
function archiveGroup(i,to){U.commit(D=>{const g=D.gruppi_presidio[i];if(!g)return;const G=upn(g.nome);
 const ps=Object.entries(D.turni_db||{}).filter(([,p])=>p);
 const rec={reparto:P.clone(g),archiviato_il:new Date().toISOString(),settimana:D.week_start||'',
  principali:ps.filter(([,p])=>upn(p.gruppo_presidio)===G).map(([n])=>n),
  abilitati:ps.filter(([,p])=>(p.reparti_abilitati||[]).map(upn).includes(G)).map(([n])=>n),spostati_in:String(to||'').trim()};
 (D.reparti_archiviati=Array.isArray(D.reparti_archiviati)?D.reparti_archiviati:[]).push(rec);
 detach(D,i,to);});}
function restoreGroup(k){let msg='';U.commit(D=>{const a=D.reparti_archiviati||[],rec=a[k];if(!rec)return;const g=P.clone(rec.reparto),G=upn(g.nome);
 if((D.gruppi_presidio||[]).some(x=>upn(x.nome)===G)){msg=`Esiste già un reparto ${g.nome}: rinominalo prima di ripristinare quello archiviato.`;return;}
 (D.gruppi_presidio=D.gruppi_presidio||[]).push(g);
 for(const n of rec.abilitati||[]){const p=D.turni_db?.[n];if(!p)continue;const s=Array.isArray(p.reparti_abilitati)?p.reparti_abilitati:[];if(!s.map(upn).includes(G))s.push(g.nome);p.reparti_abilitati=s;}
 a.splice(k,1);});return msg;}
function deleteGroup(i,to){U.commit(D=>detach(D,i,to));}
function detach(D,i,to){{const g=D.gruppi_presidio[i];if(!g)return;const G=upn(g.nome),T=String(to||'').trim();
 for(const p of Object.values(D.turni_db||{})){if(!p)continue;if(upn(p.gruppo_presidio)===G)p.gruppo_presidio=T;
  if(Array.isArray(p.reparti_abilitati))p.reparti_abilitati=p.reparti_abilitati.filter(x=>upn(x)!==G&&(!T||upn(x)!==upn(T)||upn(p.gruppo_presidio)!==upn(T)));}
 for(const d of DAYS){D.entries[d]=(D.entries?.[d]||[]).filter(r=>!(upn(r._grp||r.dept)===G&&!r.dipendente&&!(root.GOPVHours?.rowMinutes?.(r))&&!r.causale));
  for(const r of D.entries[d]){if(upn(r._grp)===G)r._grp=T;if(upn(r.dept)===G)r.dept=T;
   if(Array.isArray(r.reparti_assegnati))r.reparti_assegnati=r.reparti_assegnati.filter(x=>upn(x?.gruppo)!==G);}}
 D.gruppi_presidio.splice(i,1);}}
function archived(D,c){const a=Array.isArray(D.reparti_archiviati)?D.reparti_archiviati:[];if(!a.length)return'';
 const pd=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('it-IT');};
 return`<details class="r95-adv" data-key="arch"${c.r95archOpen?' open':''}><summary>Reparti archiviati (${a.length})</summary>
 <ul style="margin:6px 0 0 18px;padding:0">${a.map((r,k)=>`<li style="margin:3px 0"><b>${esc(r.reparto?.nome||'?')}</b> <span class="u-muted">archiviato il ${esc(pd(r.archiviato_il))}${r.principali?.length?`, ${r.principali.length} persone spostate${r.spostati_in?' in '+esc(r.spostati_in):''}`:''}${r.abilitati?.length?`, ${r.abilitati.length} abilitazioni sospese`:''}</span>
  <button type="button" class="ds-btn link" data-u="r95restore" data-k="${k}">Ripristina</button></li>`).join('')}</ul>
 <p class="u-note">Il ripristino riporta fasce, opzioni e abilitazioni. Il reparto principale delle persone spostate si cambia nella loro scheda.</p></details>`;}

// ---------- Le ore bastano? (D-180) ----------
function covNote(D,g){if(!P.isV2(g)){const m=P.modeOf(g,gmode(D));if(m!=='hard')return'Vale solo con minimo obbligatorio: ora il minimo è '+(MODES[m]||m)+'.';}
 return P.pctOf(g)<100?`Dei minimi non fissi accetti almeno il ${P.pctOf(g)}% delle ore nella settimana: Colab e «Verifica e pubblica» garantiscono la quota. I minimi fissi valgono sempre al 100%.`
  :'Nessuna quota sull’intero reparto: valgono le regole scritte fascia per fascia.';}
function runCheck(c){const C=root.GOPV92Coverage,F=root.GOPV92Feasibility,S=U.state();if(!C||!F?.groupCoverage){c.r95cov={err:'Controllo non disponibile in questa versione.'};return;}
 let dr;try{dr=C.dryRunPayload();}catch(e){c.r95cov={err:'Errore nella preparazione dei dati: '+e.message};return;}
 if(!dr?.payload){c.r95cov={week:S.week_start,err:'Il file per Colab non si può ancora creare'+(dr?.blocchi?.[0]?': '+String(dr.blocchi[0]).replace(/⛔\s*/g,'').slice(0,240):'')+'. Apri «Crea l’orario» per vedere cosa completare.'};return;}
 try{c.r95cov={week:S.week_start,at:new Date(),rows:F.groupCoverage(dr.payload).reparti};}catch(e){c.r95cov={err:'Controllo non riuscito: '+e.message};}}
const fh=v=>root.GOPVHours.ore(v);
const LIM={settimana:'le ore di contratto della settimana (tolte assenze e riposi) non bastano',giorno:'in alcuni giorni le persone presenti non bastano (massimo ore al giorno)',fascia:'in alcune fasce non ci sono abbastanza persone presenti e abilitate'};
function coverage(D,c,i){const g=D.gruppi_presidio[i],cv=c.r95cov&&c.r95cov.week===D.week_start?c.r95cov:(c.r95cov?.err&&!c.r95cov.week?c.r95cov:null);
 const head=`<div class="r95-row" style="margin:14px 0 4px"><h3 style="margin:0">Le ore bastano per i minimi?</h3><button type="button" class="ds-btn sec" data-u="r95check" data-k="${i}">${cv?.rows?'Ricalcola':'Verifica con le ore di questa settimana'}</button></div>
 <p class="u-note" style="margin-top:0">Confronta le ore-persona richieste dai minimi di ogni reparto con quelle che le persone possono dare al massimo (contratti, ferie e assenze, riposi, abilitazioni, ore condivise tra reparti). È lo stesso controllo che il programma fa prima di Colab.</p>`;
 if(!cv)return head;if(cv.err)return head+`<p class="u-err" role="status">${esc(cv.err)}</p>`;
 const G=upn(g.nome),rows=cv.rows||[];const r=rows.find(x=>x.reparto===G);
 const esito=x=>x.ore_mancanti<=0?'<span class="ok">✓ copribile</span>':x.perc_max>=x.accettata_pct||(x.con_quote&&x.ore_coperte_max>=x.ore_regola)?`<span class="ok">✓ copribile al ${x.perc_max}%</span>`:`<span class="bad">✗ mancano ${fh(x.ore_mancanti)} h</span>`;
 const tab=`<div class="u-scroll" style="max-height:none"><table class="u-tab"><thead><tr><th>Reparto</th><th class="n">Richieste</th><th class="n" title="Ore-persona che le persone possono coprire al massimo">Coperte max</th><th class="n">Mancano</th><th class="n">Copribile</th><th class="n">Accettata</th><th>Esito</th></tr></thead><tbody>
 ${rows.map(x=>`<tr${x.reparto===G?' class="on" style="font-weight:600"':''}><td>${esc(x.reparto)}</td><td class="n">${fh(x.ore_richieste)} h</td><td class="n">${fh(x.ore_coperte_max)} h</td><td class="n">${x.ore_mancanti>0?fh(x.ore_mancanti)+' h':'—'}</td><td class="n">${x.perc_max}%</td><td class="n">${x.modalita==='hard'||x.v2||x.accettata_pct<100?x.accettata_pct+'%':'<span class="u-muted">'+esc(MODES[x.modalita]||x.modalita)+'</span>'}</td><td>${esito(x)}</td></tr>`).join('')||'<tr><td colspan="7" class="u-empty">Nessun reparto con minimi in questa settimana.</td></tr>'}</tbody></table></div>
 <p class="u-note">Calcolato alle ${cv.at.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})} per la settimana ${esc(U.weekLabel?U.weekLabel(D):D.week_start)}. Dopo una modifica a fasce, persone o assenze premi «Ricalcola». «Coperte al massimo» è un limite superiore: Colab potrebbe coprirne meno.</p>`;
 if(!r)return head+tab;
 if(r.ore_mancanti<=0)return head+tab+`<div class="r95-say">${esc(g.nome)}: i minimi si possono coprire per intero con le ore di questa settimana.</div>`;
 const sug=P.PCTS.filter(v=>v<100&&v<=r.perc_max)[0];
 const fl=r.fasce.slice(0,10).map(f=>`<li>${LAB[f.giorno]} ${esc(f.dal)}–${esc(f.al)}: minimo ${f.minimo}, al massimo ${f.utilizzabili} ${f.utilizzabili===1?'persona disponibile':'persone disponibili'}</li>`).join('');
 return head+tab+`<div class="r95-pop"><b>${esc(g.nome)}: richieste ${fh(r.ore_richieste)} h, coperte al massimo ${fh(r.ore_coperte_max)} h (${r.perc_max}%), mancano ${fh(r.ore_mancanti)} h.</b>
  <p style="margin:4px 0">Motivo: ${esc(LIM[r.limite]||'ore insufficienti')}. Persone abilitate: ${r.persone}, con ${fh(r.ore_persone)} h di contratto nette in tutto (tolte le assenze, compresi i turni già fissati, condivise con gli altri reparti).</p>
  ${fl?`<p style="margin:4px 0">Fasce in cui il minimo non si può coprire:</p><ul style="margin:0 0 6px 18px;padding:0">${fl}${r.fasce.length>10?`<li>e altre ${r.fasce.length-10}</li>`:''}</ul>`:''}
  <p style="margin:6px 0 4px"><b>Due strade:</b></p>
  <p style="margin:0 0 4px">a) Cambia le fasce di presidio di ${esc(g.nome)} qui sopra (meno persone, o fasce più corte), poi «Ricalcola».</p>
  <p style="margin:0">b) ${r.perc_max>=r.accettata_pct&&(r.accettata_pct<100||(r.con_quote&&r.ore_coperte_max>=r.ore_regola))?`Con le percentuali scelte servono almeno ${fh(r.con_quote?r.ore_regola:r.ore_richieste*r.accettata_pct/100)} h: le ore bastano.`:sug?`Lascia scendere il minimo di tutte le fasce: <button type="button" class="ds-btn sec" data-u="r95accept" data-k="${i}|${sug}">Può scendere al ${sug}%</button> (massimo raggiungibile ${r.perc_max}%).`:'Anche al 50% le ore non bastano: riduci i minimi o abilita altre persone al reparto (Dipendenti › «Può coprire anche»).'}</p></div>`;}

// D-393 (Marco 21/12): pagina propria nel menu Persone. In alto il quadro di tutti i reparti (clic = apri); la scheda
// segue l'ordine del lavoro: 1) quando e quante persone, 2) chi ci lavora, 3) come la tratta Colab (chiusa), poi «le ore bastano?».
// D-396 (Marco 21/12): peso % sulla curva ingressi oltre obbligatorie e preferibili. Automatico = quota del «vorrei».
const PESI=[5,10,15,20,25,30,40,50];
function pesoOn(D){return D?.presidio_peso_v396!==false;}
function pesiOf(D){const op=d=>{const o=root.GOPVOpening?.base?.(D,d);if(o===null)return null;const a=o?P.tm(o.a):540,b=o?(o.b==='24:00'?1440:P.tm(o.b)):1260;return[a??540,b??1260];};return P.autoPesi?P.autoPesi(D,op):{};}
function pesoTxt(D,g,auto){const v=g.presidio_v95?.peso;if(!pesoOn(D)||!g.presidio_v95?.conta_commerciale)return'—';if(v!=null&&v!=='')return v+'%';const a=auto[g.nome];return a!=null?'<span class="u-muted" title="Prima i minimi, poi i «vorrei», poi il resto in parti uguali">automatico</span>':'—';}
function pesoBox(D,i,g){const p=g.presidio_v95,auto=pesiOf(D)[g.nome],v=p.peso;
 if(!pesoOn(D))return`<div class="r95-box" data-r396><b>Peso sulla curva ingressi</b><small>Spento per tutti i reparti.</small></div>`;
 if(!p.conta_commerciale)return`<div class="r95-box" data-r396><b>Peso sulla curva ingressi</b><small>Non vale: il reparto non conta nel presidio di sala.</small></div>`;
 const cur=v==null||v===''?'auto':String(v);
 return`<div class="r95-box" data-r396><b>Peso sulla curva ingressi, oltre i minimi</b>${seg(i,'peso',cur,[['auto','Automatico'],...PESI.map(n=>[String(n),n+'%'])],'Peso del reparto sulla curva ingressi')}<small>Automatico: ora per ora le persone previste si dividono tra i reparti, prima i minimi, poi i «vorrei», poi il resto in parti uguali. Con una percentuale scritta il reparto chiede sempre quella parte: con il 20% e 10 persone previste ne chiede 2.</small></div>`;}
function maxMin(L){const a=(Array.isArray(L)?L:[]).map(x=>+x.min||0);return a.length?Math.max(...a):null;}
function maxDes(L){const a=(Array.isArray(L)?L:[]).map(x=>+x.des||0);return a.length?Math.max(...a):null;}
/** Regole dei minimi del reparto in due parole. */
function regole(p){const L=[...Object.values(p.fasce).filter(Array.isArray).flat(),...Object.values(p.giorni||{}).flat()].filter(x=>x.min>0);if(!L.length)return'—';
 const s=[...new Set(L.map(P.regolaMin))].sort((a,b)=>b-a);return s.map(n=>n===100?'fisso':n?n+'%':'se possibile').join(', ');}
function overview(D,c,gs){const gm=gmode(D),ps=people(D),up=s=>String(s||'').trim().toUpperCase();
 const auto=pesiOf(D);const rows=gs.map((g,i)=>{const p=g.presidio_v95,G=up(g.nome),nat=ps.filter(([,x])=>up(x.gruppo_presidio)===G).length,ab=ps.filter(([,x])=>up(x.gruppo_presidio)!==G&&(x.reparti_abilitati||[]).map(up).includes(G)).length;
  const ferL=[p.fasce.FERIALI,...Object.values(p.giorni||{})],mx=(f,Ls)=>{const v=Ls.map(f).filter(x=>x!=null);return v.length?Math.max(...v):null;};
  const cell=Ls=>{const m=mx(maxMin,Ls),o=mx(maxDes,Ls);return m==null?'<span class="u-muted">—</span>':!m&&!o?'0':`${m} · ${o||0}`;};
  const st=!p.pianificato?'<span class="u-chip">fuori dal calcolo</span>':!p.attivo?'<span class="u-chip warn">minimo spento</span>':'';
  return `<tr class="${i===c.r95sel?'on':''}" data-u="r95sel" data-k="${i}" tabindex="0" aria-current="${i===c.r95sel}"><th scope="row">${esc(g.nome)} ${st}</th><td class="n">${nat}${ab?` <span class="u-muted">+${ab}</span>`:''}</td>
   <td class="n">${cell(ferL)}</td><td class="n">${cell([p.fasce.SAB])}</td><td class="n">${cell([p.fasce.DOM])}</td><td>${P.modeOf(g,gm)==='off'?'spenti':regole(p)}${P.pctOf(g)<100?` · almeno il ${P.pctOf(g)}%`:''}</td><td class="n">${pesoTxt(D,g,auto)}</td><td>${g.presidio_v95.conta_commerciale===false?'No':'Sì'}</td></tr>`;}).join('');
 return `<div class="r393-ov"><table class="u-tab r393-tab"><thead><tr><th>Reparto</th><th class="n" title="Assegnati + chi può coprirlo">Persone</th><th class="n">Feriali</th><th class="n">Sabato</th><th class="n">Domenica</th><th title="Regola del minimo nelle fasce">Regola</th><th class="n" title="Peso sulla curva ingressi oltre i minimi">Peso</th><th>Conta in sala</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="r95-row" style="margin:6px 0 0"><button type="button" class="ds-btn sec" data-u="addgrp">Aggiungi reparto</button><span class="u-muted">Persone: assegnate (+ altre che possono coprirlo). Feriali/Sabato/Domenica: minimo · vorrei nella fascia più richiesta.</span></div>${archived(D,c)}</div>`;}
function peopleHtml(D,i,g,nat,oth){const up=s=>String(s||'').trim().toUpperCase(),G=up(g.nome),on=oth.filter(([,x])=>(x.reparti_abilitati||[]).map(up).includes(G)),off=oth.filter(([,x])=>!(x.reparti_abilitati||[]).map(up).includes(G));
 return `<div class="r393-ppl"><div><b>Assegnate</b> <span class="u-muted">(reparto principale: si cambia nella scheda della persona)</span><div class="r95-chips">${nat.map(n=>`<span class="r95-chip nat">${esc(n)}</span>`).join('')||'<span class="u-muted">nessuna</span>'}</div></div>
  <div><b>Possono coprirlo</b> <span class="u-muted">(prestiti da altri reparti)</span><div class="r95-chips">${on.map(([n])=>`<span class="r95-chip ab">${esc(n)} <button type="button" class="r393-x" data-u="r95ab" data-k="${esc(i+'|'+n)}" aria-label="Togli ${esc(n)}" title="Togli">×</button></span>`).join('')||'<span class="u-muted">nessuna</span>'}
   ${off.length?`<select data-r393add="${i}" aria-label="Aggiungi chi può coprirlo"><option value="">+ Aggiungi una persona…</option>${off.map(([n,x])=>`<option value="${esc(n)}">${esc(n)}${x.gruppo_presidio?' · '+esc(x.gruppo_presidio):''}</option>`).join('')}</select>`:''}</div></div>
  <label class="u-switch"><input type="checkbox" data-r95cassa="${i}" ${g.solo_cassa?'checked':''}> Reparto cassa: lo copre solo chi ha questo reparto o è abilitato a coprirlo</label></div>`;}
function render(D,c,modeHtml){css();P.ensureAll(D);const gs=D.gruppi_presidio||[];
 if(c.r95sel==null||c.r95sel>=gs.length)c.r95sel=0;c.r95tab=c.r95tab||'FERIALI';c.r95day=c.r95day||'';
 if(!gs.length)return`<p class="u-empty">Nessun reparto.</p><button class="ds-btn sec" data-u="addgrp">Aggiungi reparto</button>${archived(D,c)}`;
 const i=c.r95sel,g=gs[i],p=g.presidio_v95,ps=people(D),up=s=>String(s||'').trim().toUpperCase(),G=up(g.nome);
 const nat=ps.filter(([,x])=>up(x.gruppo_presidio)===G).map(([n])=>n),oth=ps.filter(([,x])=>up(x.gruppo_presidio)!==G);
 const gm=MODES[gmode(D)]||gmode(D);
 // Marco 29/12 («è sparita la selezione dei reparti»): si sceglie anche da qui, senza tornare alla tabella in alto
 const scelta=`<div class="r95-tabs r95-scelta" role="tablist" aria-label="Scegli il reparto">${gs.map((x,k)=>`<button type="button" role="tab" data-u="r95sel" data-k="${k}" class="${k===i?'on':''}" aria-selected="${k===i}">${esc(x.nome)}</button>`).join('')}</div>`;
 const pane=`${scelta}<div class="r95-row" style="margin-top:10px"><label class="u-muted">Nome <input type="text" data-g="${i}|nome" value="${esc(g.nome)}" style="width:200px;font-weight:600" aria-label="Nome reparto"></label>
   ${p.attivo?'':'<span class="u-chip warn" title="Il minimo del reparto è spento: si riattiva in «Come la tratta Colab»">minimo spento</span>'}${p.pianificato?'':'<span class="u-chip" title="Reparto escluso dal calcolo Colab: si cambia in «Come la tratta Colab»">fuori dal calcolo</span>'}
   <button type="button" class="ds-btn link" data-u="r95pop" data-k="arch" style="margin-left:auto">Archivia…</button><button type="button" class="ds-btn link bad" data-u="r95pop" data-k="del">Elimina reparto…</button></div>
  ${c.r95pop==='del'||c.r95pop==='arch'?delPop(D,i,nat,c.r95pop==='arch'):''}
  <div class="u-err" data-err="grp" role="status"></div>
  <div class="r95-row r393-h"><h3>1. Quando servono e quante persone</h3>${D.gruppi_presidio.length>1?'<button type="button" class="ds-btn link" data-u="r95pop" data-k="rep">Copia da un altro reparto…</button>':''}</div>
  ${D.week_start?`<div class="r95-row" style="margin:0 0 6px"><span class="u-muted">Queste persone valgono:</span><div class="u-mode" role="group" aria-label="Validità">${[['','sempre (base)'],['1','solo '+(U.weekLabel?U.weekLabel(D):D.week_start)+(p.settimane?.[D.week_start]?' •':'')]].map(([k,l])=>`<button type="button" data-u="r95wk" data-k="${k}" class="${(c.r95wk?'1':'')===k?'on':''}" aria-pressed="${(c.r95wk?'1':'')===k}">${esc(l)}</button>`).join('')}</div>
   ${p.settimane?.[D.week_start]?`<span class="u-chip warn">questa settimana ha valori propri</span><button type="button" class="ds-btn link" data-u="r95base" data-k="${i}">Torna ai valori di base</button>`:''}</div>`:''}
  <div class="r95-tabs" role="tablist">${TABS.map(([k,l])=>`<button type="button" role="tab" data-u="r95tab" data-k="${k}" class="${c.r95tab===k?'on':''}" aria-selected="${c.r95tab===k}">${l}</button>`).join('')}</div>
  ${c.r95tab==='FERIALI'?`<div class="r95-row" style="margin:8px 0 0"><span class="u-muted">Vale per:</span><div class="u-mode" role="group" aria-label="Giorno feriale">${[['','Tutti i feriali'],...DAYS.slice(0,5).map(d=>[d,LAB[d]+(leggi(D,p,c).giorni[d]?' •':'')])].map(([k,l])=>`<button type="button" data-u="r95day" data-k="${k}" class="${c.r95day===k?'on':''}" aria-pressed="${c.r95day===k}">${l}</button>`).join('')}</div><span class="u-muted">scegli un giorno solo se è diverso dagli altri</span></div>${!c.r95day&&Object.keys(p.giorni).length?`<p class="u-note">• = giorno con fasce proprie (${Object.keys(p.giorni).map(d=>LAB[d]).join(', ')}).</p>`:''}`:''}
  ${table(D,i,leggi(D,p,c),c)}${popup(D,i,c)}<div class="r95-say">${say(D,g)}</div>${week(D,g)}${pesoBox(D,i,g)}
  <h3 class="r393-h">2. Chi ci lavora</h3>${peopleHtml(D,i,g,nat,oth)}
  <details class="r95-adv r393-colab" data-key="colab|${i}"><summary><b>3. Come la tratta Colab</b> <span class="u-muted">${P.pctOf(g)<100?'minimi almeno al '+P.pctOf(g)+'% nella settimana, ':''}${p.conta_commerciale===false?'non conta':'conta'} in sala</span></summary>
   <div class="r95-opt" data-ux12="domande" style="margin-top:8px">
    ${P.pctOf(g)>=100?'':`<div class="r95-box"><b>Quota sull’intero reparto nella settimana</b>${seg(i,'copertura_pct',P.pctOf(g),P.PCTS.map(v=>[v,v===100?'Nessuna quota':v+'%']),'Quota sull’intero reparto')}<small>${covNote(D,g)}</small></div>`}
    <div class="r95-box"><b>Conta nel presidio di sala?</b>${seg(i,'conta_commerciale',p.conta_commerciale,[[true,'Sì'],[false,'No']],'Conta nel presidio di sala')}<small>No per reparti di servizio (magazzino, direzione): chi è qui non copre la sala.</small></div>
   </div>${advanced(g,i,p,true)}</details>
  ${coverage(D,c,i)}`;
 return`<div class="u-rule"><div><b>Minimi dei reparti</b><small>Accesi: valgono il minimo e il «vorrei» scritti nelle fasce di ogni reparto. Spenti: Colab non chiede presenze ai reparti (le fasce restano salvate).</small></div><div class="ctl" style="grid-column:1/-1">${modeHtml||''}</div></div>
 ${overview(D,c,gs)}
 <section class="r95 r393" aria-label="${esc(g.nome)}"><div class="r95-pane">${pane}</div></section>
 ${root.GOPVZone445?.html(D)||''}`;}

/** T-160: opzioni del reparto che prima erano solo nella tabella classica (continuità, prestiti, priorità). Stessi campi letti dal file per Colab. */
const ADV_B=[['preferisci_gruppo_nativo','Preferisci le persone del reparto','Prima chi ha questo reparto come principale, poi gli abilitati.'],
 ['consenti_fallback_reparti','Consenti prestiti da altri reparti','Se mancano persone, Colab può usare gli abilitati di altri reparti.'],
 ['compact_reparto_attivo','Preferisci pochi turni lunghi','Evita coperture spezzate su troppe persone.'],
 ['priorita_reparto_prima_curva','Prima il reparto, poi la curva ingressi','Spento: equilibrio tra reparto e curva degli ingressi.']];
const ADV_N=[['priorita','Priorità (1–10)',1,10,5,1],['min_blocco_reparto_min','Blocco minimo (h)',1,8,5,60],['max_persone_preferite_giorno','Persone ideali al giorno',1,12,2,1],['max_persone_tollerate_giorno','Persone tollerate al giorno',1,12,3,1]];
// UX-12: le scelte meno frequenti (minimo spento, reparto fuori dal calcolo, preferenze per Colab) in «Avanzate».
function advanced(g,i,p,inline){const v=(k,d)=>g[k]==null?d:g[k];
 return`${inline?'<div class="r393-more"><b>Altre scelte</b>':`<details class="r95-adv" data-key="adv|${i}"><summary>Avanzate</summary>`}
 ${p?`<div class="r95-opt" style="margin-top:6px"><div class="r95-box"><b>Minimo del reparto</b>${seg(i,'attivo',p.attivo,[[true,'Attivo'],[false,'Spento per ora']],'Minimo del reparto')}<small>Spento: il reparto non ha minimi finché non lo riattivi.</small></div>
 <div class="r95-box"><b>Pianificato da Colab</b>${seg(i,'pianificato',p.pianificato,[[true,'Sì'],[false,'No']],'Pianificato da Colab')}<small>No = reparto e sue persone fuori dal calcolo.</small></div></div>`:''}
 <div class="u-form" style="margin-top:6px">${ADV_B.map(([k,l,h])=>`<label class="u-switch" title="${esc(h)}"><input type="checkbox" data-r95adv="${i}|${k}" ${v(k,true)!==false?'checked':''}> ${esc(l)}</label>`).join('')}</div>
 <div class="u-form" style="margin-top:6px">${ADV_N.map(([k,l,a,b,d,div])=>`<label class="u-field"><span>${esc(l)}</span><input type="text" inputmode="decimal" class="num" style="width:64px" data-r95advn="${i}|${k}|${a}|${b}|${div}" value="${esc(String(Number(v(k,d*div))/div).replace('.',','))}" aria-label="${esc(l)}"></label>`).join('')}</div>
 <p class="u-note">Preferenze per Colab, non vincoli obbligatori. Valori abituali: priorità 5, blocco 5 h, 2 persone ideali, 3 tollerate.</p>${inline?'</div>':'</details>'}`;}
function err(box,m){const e=box.querySelector('[data-err="r95"]');if(e)e.textContent=m||'';}
/** Modifica di un campo di fascia: valida l'elenco risultante; se non è valido non salva e spiega perché. */
function onChange(e,box,c){const t=e.target;if(root.GOPVZone445?.onChange(t))return true;
 if(t.dataset.r95adv){const [i,k]=t.dataset.r95adv.split('|');U.commit(D=>{D.gruppi_presidio[+i][k]=!!t.checked;});return true;}
 if(t.dataset.r95advn){const [i,k,a,b,div]=t.dataset.r95advn.split('|'),v=U.parse(t.value);
  if(!Number.isFinite(v)||v<+a||v>+b||(+div===1&&!Number.isInteger(v))){t.setAttribute('aria-invalid','true');err(box,`Valore tra ${a} e ${b}.`);return true;}
  t.removeAttribute('aria-invalid');err(box,'');U.commit(D=>{D.gruppi_presidio[+i][k]=Math.round(v*(+div));});return true;}
 if(t.dataset.r393add!=null){const i=+t.dataset.r393add,name=t.value;if(!name)return true;U.commit(D=>{const p=D.turni_db[name],G=String(D.gruppi_presidio[i].nome).trim().toUpperCase();if(!p)return;const s=(p.reparti_abilitati||[]).filter(x=>String(x).trim().toUpperCase()!==G);s.push(D.gruppi_presidio[i].nome);p.reparti_abilitati=s;});return true;}
 if(t.dataset.r95cassa!=null){const i=+t.dataset.r95cassa;U.commit(D=>{D.gruppi_presidio[i].solo_cassa=!!t.checked;});return true;}
 if(!t.dataset.r95f)return false;const [i,k,f]=t.dataset.r95f.split('|'),D0=U.state(),p0=P.clone(D0.gruppi_presidio[+i].presidio_v95);
 const L=target(scrivi(D0,p0,c),c),x=L[+k];if(!x)return true;const raw=t.value.trim();
 if(f==='rmin'||f==='rdes'){if(raw==='p')return true;P.setRegola(x,f==='rmin'?'min':'des',raw);}
 else if(f==='dal'||f==='al'){if(raw===''){x[f]='';}else{const v=P.clock(raw);if(!v){t.setAttribute('aria-invalid','true');err(box,'Orario non valido: scrivi ad esempio 09:30 (vuoto = '+(f==='dal'?'apertura':'chiusura')+').');return true;}x[f]=v;}}
 else{const v=f==='des'&&(raw===''||raw==='—')?x.min:/^\d{1,2}$/.test(raw)?Number(raw):NaN;if(!Number.isInteger(v)||v<0||v>30){t.setAttribute('aria-invalid','true');err(box,'Scrivi un numero intero di persone tra 0 e 30.');return true;}P.setPersone(x,f,v);if(f==='des'&&x.min>v)P.setPersone(x,'min',v);// vorrei più basso del minimo: il minimo si adegua
 }
 const errs=P.validate(L);if(errs.length){t.setAttribute('aria-invalid','true');err(box,errs[0]);return true;}
 t.removeAttribute('aria-invalid');err(box,'');U.commit(D=>{D.gruppi_presidio[+i].presidio_v95=p0;});return true;}
function action(a,b,c){const D0=U.state();if(!a.startsWith('r95'))return false;if(root.GOPVZone445?.action(a,b))return true;const [i,rest]=String(b.dataset.k||'').split(/\|(.*)/s);
 const edit=fn=>U.commit(D=>{const g=D.gruppi_presidio[+i];P.ensure(g);fn(g.presidio_v95,g,D);P.syncLegacy(g);});
 const editF=fn=>edit((p,g,D)=>fn(scrivi(D,p,c)));
 if(a==='r95wk'){c.r95wk=!!b.dataset.k;c.r95pop='';U.rerender();return true;}
 if(a==='r95base'){edit(p=>P.tornaBase(p,D0.week_start));return true;}
 if(a==='r95sel'){c.r95sel=+b.dataset.k;c.r95day='';c.r95pop='';U.rerender();
  // clic nella tabella: se la scheda è fuori dallo schermo la si porta in vista, altrimenti sembra che non succeda niente
  setTimeout(()=>{const s=[...document.querySelectorAll('.r95-scelta')].find(x=>x.offsetParent),q=s?.getBoundingClientRect();if(q&&(q.top<60||q.bottom+160>root.innerHeight))s.scrollIntoView({block:'center'});},0);return true;}
 if(a==='r95tab'){c.r95tab=b.dataset.k;c.r95day='';c.r95pop='';U.rerender();return true;}
 if(a==='r95day'){c.r95day=b.dataset.k;c.r95pop='';U.rerender();return true;}
 if(a==='r95pop'){c.r95pop=b.dataset.k;U.rerender();return true;}
 if(a==='r95set'){const [f,v]=rest.split('|');const val=v==='true'?true:v==='false'?false:v;
  if(f==='festivi')editF(p=>{p.fasce.FESTIVI=v==='PROPRIE'?(Array.isArray(p.fasce.FESTIVI)?p.fasce.FESTIVI:P.clone(p.fasce.DOM||[])):v;});
  else if(f==='copertura_pct')edit(p=>{const n=+v;if(n>=100)delete p.copertura_pct;else p.copertura_pct=n;});
  else if(f==='peso')edit(p=>{if(v==='auto')delete p.peso;else p.peso=Math.max(0,Math.min(100,+v||0));});
  else edit(p=>{p[f]=val;});return true;}
 if(a==='r95ab'){const name=rest;U.commit(D=>{const G=String(D.gruppi_presidio[+i].nome).trim().toUpperCase(),p=D.turni_db[name];if(!p)return;
  const s=(p.reparti_abilitati||[]).filter(x=>String(x).trim().toUpperCase()!==G);if(s.length===(p.reparti_abilitati||[]).length)s.push(D.gruppi_presidio[+i].nome);p.reparti_abilitati=s;});return true;}
 if(a==='r95addf'){const p0=leggi(D0,D0.gruppi_presidio[+i].presidio_v95,c),cur=shown(p0,c)||[];const last=P.sortF(cur).at(-1);
  // D-395: la nuova fascia parte da dove finisce l'ultima, dura un'ora (o fino alla chiusura) e copia i suoi numeri.
  // Se l'ultima arriva già alla chiusura, la divide: l'ultima finisce un'ora dopo il suo inizio, la nuova va fino alla chiusura.
  const open=openOf(D0,c);
  if(last&&(last.al===''||P.tm(last.al)>=open[1])){const s0=last.dal===''?open[0]:P.tm(last.dal);if(s0==null||s0+60>=open[1]){err(b.closest('.ui90')||document,'L’ultima fascia è già di un’ora o meno: non si può dividere.');return true;}
   const cut=hm(s0+60),fine=last.al;editF(p=>{const L=target(p,c),k=L.findIndex(x=>x.dal===last.dal&&x.al===fine);if(k<0)return;L[k].al=cut;L.push({...P.clone(last),dal:cut,al:fine});});return true;}
  const st=last?P.tm(last.al):open[0],en=st!=null&&st+60<open[1]?hm(st+60):'';
  editF(p=>{target(p,c).push(last?{...P.clone(last),dal:last.al,al:en}:P.fascia('',en,1,1,1));});return true;}
 if(a==='r95delf'){const k=+rest;editF(p=>{target(p,c).splice(k,1);});return true;}
 if(a==='r95reset'){editF(p=>{delete p.giorni[c.r95day];});c.r95day='';return true;}
 if(a==='r95cpdays'){const box=b.closest('.ui90')||document,src=P.clone(shown(leggi(D0,D0.gruppi_presidio[+i].presidio_v95,c),c)||[]);
  const sel=[...box.querySelectorAll('[data-r95cp]:checked')].map(x=>x.dataset.r95cp);if(!sel.length){err(box,'Scegli almeno un giorno.');return true;}
  editF(p=>{const fer=DAYS.slice(0,5);if(fer.every(d=>sel.includes(d))){p.fasce.FERIALI=P.clone(src);p.giorni={};}else sel.filter(d=>fer.includes(d)).forEach(d=>p.giorni[d]=P.clone(src));
   if(sel.includes('SAB'))p.fasce.SAB=P.clone(src);if(sel.includes('DOM'))p.fasce.DOM=P.clone(src);if(sel.includes('FESTIVI'))p.fasce.FESTIVI=P.clone(src);});
  c.r95pop='';return true;}
 if(a==='r95del'){const box=b.closest('.ui90')||document,to=box.querySelector('#r95delto')?.value??'';deleteGroup(+i,to);c.r95pop='';c.r95sel=0;c.r95cov=null;return true;}
 if(a==='r95arch'){const box=b.closest('.ui90')||document,to=box.querySelector('#r95delto')?.value??'';archiveGroup(+i,to);c.r95pop='';c.r95sel=0;c.r95cov=null;c.r95archOpen=true;return true;}
 if(a==='r95restore'){const m=restoreGroup(+b.dataset.k);c.r95archOpen=true;if(m){root.alert?.(m);}else{c.r95sel=(U.state().gruppi_presidio||[]).length-1;c.r95cov=null;}U.rerender();return true;}
 if(a==='r95check'){runCheck(c);U.rerender();return true;}
 if(a==='r95accept'){const n=+rest;edit(p=>{delete p.copertura_pct;for(const L of [...Object.values(p.fasce).filter(Array.isArray),...Object.values(p.giorni||{})])for(const f of L)if(f.min>0)P.setRegola(f,'min',n);});return true;}
 if(a==='r95cprep'){const j=+(document.getElementById('r95cprep')?.value);const src=D0.gruppi_presidio[j]?.presidio_v95&&leggi(D0,D0.gruppi_presidio[j].presidio_v95,c);if(!src)return true;
  editF(p=>{p.fasce=P.clone(src.fasce);p.giorni=P.clone(src.giorni||{});});c.r95pop='';return true;}
 return false;}
function topicSummary(D){P.ensureAll(D);const gs=D.gruppi_presidio||[],on=gs.filter(g=>g.presidio_v95.attivo&&g.presidio_v95.pianificato);
 return`${gs.length} reparti · ${on.length} con presidio attivo${gs.length?': '+esc(gs.slice(0,4).map(g=>g.nome).join(', '))+(gs.length>4?'…':''):''} (minimi ${gmode(D)==='off'?'spenti':'accesi'})`;}
root.GOPV95RepartiUI={css,cella,timeSel,openOf,AIUTO,render,onChange,action,topicSummary};
})(typeof window!=='undefined'?window:globalThis);
