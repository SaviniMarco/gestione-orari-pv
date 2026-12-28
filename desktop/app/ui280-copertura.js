/* T-280 — Pianificazione turni: «Presidio per reparto» (matrice giorno a 15 minuti, dettaglio reparto con curve,
 * fasce scoperte, persone e spostamenti) e matrice settimanale reparti × giorni; filtri della griglia.
 * Calcoli: GOPVReparti (reparti280.js) → GOPVWeekAudit.deptCoverage (fonte unica). Qui solo HTML.
 */
(function(root){
'use strict';
const U=root.GOPVUI,R=root.GOPVReparti;if(!U||!R)return;
const {DAYS,DAY_LONG,esc,fmt}=U;
const DS=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
const hh=R.hh;
const h2=v=>root.GOPVHours.ore(v);
const STATUS_TXT={bad:'Rosso',pref:'Arancione a righe',warn:'Arancione',ok:'Verde',off:'Grigio',na:'Grigio',escluso:'Grigio'};
const CRITERIO='Ogni colonna è una fascia di 15 minuti (come il motore). Il numero è quello delle persone assegnate al reparto all’inizio della fascia: con orari a multipli di 15 minuti è lo stesso per tutta la fascia. Ogni persona conta in un solo reparto per fascia, salvo le «Zone seguite insieme» scelte in Regole (asterisco).';

function legend(){return `<div class="r280-leg" aria-label="Legenda colori"><span><i class="r280-c bad"></i>minimo obbligatorio non rispettato</span><span><i class="r280-c pref"></i>minimo preferibile non rispettato</span><span><i class="r280-c warn"></i>minimo ok, desiderato non raggiunto</span><span><i class="r280-c ok"></i>copertura raggiunta</span><span><i class="r280-c ok over"></i>persone oltre il desiderato</span><span><i class="r280-c off"></i>non richiesto o regola disattivata (non controllato)</span></div>`;}
function tip(gr,s){const st=s.status;const base=`${gr.label} ${s.time}–${s.until}: assegnate ${s.names.length}${s.anche?.length?`; segue anche questa zona ${s.anche.join(', ')}`:''}`;
 if(st==='off')return `${base}. Regola disattivata: non controllata${s.ruleMin||s.ruleDes?` (configurato: minimo ${s.ruleMin}, desiderato ${s.ruleDes})`:''}.`;
 if(st==='escluso')return base+'. Reparto non pianificato.';if(st==='na')return base+'. Copertura non richiesta in questa fascia.';
 return `${base}, minimo ${s.min}${gr.kind==='hard'?' (obbligatorio)':gr.kind==='ridotta'?` (copertura ridotta ${gr.pct}%)`:s.obl>=s.min&&s.obl>0?' (obbligatorio)':s.obl>0?` (${s.obl} obbligatori)`:' (preferibile)'}, desiderato ${s.des}. ${R.LABEL[st]}${s.have>s.des?` · ${s.have-s.des} oltre il desiderato`:''}.`;}

// ---------- vista giorno: righe reparto allineate alla scala oraria ----------
function dayRows(dc,geo,ui){const sel=ui.rg;
 // Collaudo 11/12: legenda su una riga propria a tutta larghezza (prima copriva «persone assegnate per fascia di 15 min»).
 return `<div class="r280-hdr" data-key="r280-hdr"><div class="r280-ttl"><b>Presidio per reparto</b> <small>persone assegnate in ogni fascia di 15 minuti · clic su un numero per il dettaglio</small></div>${legend()}</div>`+
 dc.groups.map(gr=>`<div class="u-tl r280-row${gr.name===sel?' sel':''}" data-key="${esc('r280|'+gr.name)}"><div class="nm"><button type="button" class="u-name" data-u="rgrp" data-k="${esc(gr.name)}" title="Dettaglio di ${esc(gr.label)}">${esc(gr.label)}</button><small>${gr.kind==='hard'||gr.kind==='soft'||gr.kind==='ridotta'?`${gr.sum.pct==null?'—':fmt(gr.sum.pct,0)+'%'} · ${gr.sum.missDes>0?`<b class="${gr.sum.badH>0?'bad':'warn'}">−${h2(gr.sum.missDes)} h·p</b>`:'<span class="ok">✓</span>'}`:esc(R.kindLabel(gr))}</small></div>
  <div class="tr r280-tr">${gr.slots.map((s,i)=>`<button type="button" class="r280-s ${s.status}${s.have>s.des&&s.des>0?' over':''}${gr.name===sel&&i===ui.ri?' on':''}" style="left:${geo.pct(s.t)};width:${geo.w(s.t,s.t+dc.gran)}" data-u="rslot" data-k="${esc(gr.name+'|'+i)}" title="${esc(tip(gr,s))}" aria-label="${esc(tip(gr,s))}">${s.have}${s.anche?.length?'*':''}</button>`).join('')}</div></div>`).join('')+totalRow(dc,geo);}
// Totale negozio: persone fisiche in turno per fascia, contate una volta sola (richiesta Marco 15/12).
function totalRow(dc,geo){if(!dc.total?.length)return '';const t=s=>`Totale negozio ${s.time}–${s.until}: ${s.have} ${s.have===1?'persona':'persone'} in turno${s.inReparti!==s.have?` (nei reparti ${s.inReparti}; le altre in attività o non assegnate a un reparto)`:''}${s.names.length?': '+s.names.join(', '):''}`;
 return `<div class="u-tl r280-tot" data-key="r280-totale"><div class="nm"><b>TOTALE NEGOZIO</b><small>persone in turno</small></div>
  <div class="tr r280-tr">${dc.total.map(s=>`<span class="r280-s tot" style="left:${geo.pct(s.t)};width:${geo.w(s.t,s.t+dc.gran)}" title="${esc(t(s))}" aria-label="${esc(t(s))}">${s.have}</span>`).join('')}</div></div>`;}

// ---------- dettaglio reparto (colonna destra) ----------
function curve(gr,dc){const n=gr.slots.length;if(!n)return '';const mx=Math.max(1,...gr.slots.map(s=>Math.max(s.have,s.ruleDes,s.ruleMin)));
 const H=90,y=v=>(H-4-(v/mx)*(H-14)).toFixed(1),step=k=>gr.slots.map((s,i)=>`${i},${y(s[k])} ${i+1},${y(s[k])}`).join(' ');
 const shade=gr.slots.map((s,i)=>['bad','pref','warn'].includes(s.status)?`<rect x="${i}" y="0" width="1" height="${H}" class="${s.status}"/>`:'').join('');
 const hours=[];for(let i=0;i<n;i++)if(gr.slots[i].t%60===0&&gr.slots[i].t%120===0)hours.push(`<span style="left:${(i/n*100).toFixed(2)}%">${gr.slots[i].t/60}</span>`);
 const off=gr.kind==='off'||gr.kind==='escluso';
 return `<div class="r280-cv"><span class="r280-max">max ${mx}</span><svg class="r280-curve" viewBox="0 0 ${n} ${H}" preserveAspectRatio="none" role="img" aria-label="Curve di ${esc(gr.label)}: minimo, desiderato e pianificato">${shade}
  <polyline class="pl" points="${step('have')}"/><polyline class="mn${off?' dis':''}" points="${step('ruleMin')}"/><polyline class="ds${off?' dis':''}" points="${step('ruleDes')}"/></svg><div class="r280-hx">${hours.join('')}</div></div>
  <div class="r280-leg sm"><span><i class="ln pl"></i>pianificato</span><span><i class="ln mn"></i>minimo</span><span><i class="ln ds"></i>desiderato</span>${off?'<span class="u-muted">regola disattivata: curve solo informative</span>':''}</div>`;}

function detail(D,dc,ui,au){const gr=dc.groups.find(x=>x.name===ui.rg);
 if(!gr)return `<div class="u-card" data-key="r280-det"><h2>Dettaglio reparto</h2><p class="u-muted">Clicca il nome di un reparto o una fascia per vedere curve, fasce scoperte, persone e chi può coprire.</p><p class="u-note">${esc(CRITERIO)}</p></div>`;
 const s=gr.sum,gaps=R.gaps(gr),i=Number.isInteger(ui.ri)&&gr.slots[ui.ri]?ui.ri:(gaps[0]?.i0??null);
 const ppl=Object.entries(dc.people).map(([n,p])=>({n,p,segs:p.segs.filter(x=>x.group===gr.name)})).filter(x=>x.segs.length);
 const guests=ppl.filter(x=>x.p.native!==gr.name);
 const fmtSegs=segs=>segs.map(x=>`${hh(x.a)}–${hh(x.b)}`).join(' ');
 let slotCard='';
 if(i!=null){const sl=gr.slots[i],r=R.run(gr,i),c=R.candidates(D,dc,gr.name,r.from,r.to,au);const short=['bad','pref','warn'].includes(sl.status);
  slotCard=`<div class="r280-slot" data-key="r280-slot"><h3>${esc(gr.label)} · ${DAY_LONG[DAYS.indexOf(dc.day)]} ${sl.time}–${sl.until}</h3>
   <div class="u-kv"><span>Minimo richiesto</span><b>${gr.kind==='off'||gr.kind==='escluso'?`— <small>(regola disattivata${sl.ruleMin?`, configurato ${sl.ruleMin}`:''})</small>`:sl.min}</b><span>Desiderato</span><b>${gr.kind==='off'||gr.kind==='escluso'?'—':sl.des}</b><span>Persone assegnate</span><b>${sl.names.length}${sl.names.length?` <small>(${esc(sl.names.join(', '))})</small>`:''}</b>${sl.anche?.length?`<span>Seguono anche questa zona</span><b>${esc(sl.anche.join(', '))}</b>`:''}
   <span>Esito</span><b class="${sl.status==='bad'?'bad':['pref','warn'].includes(sl.status)?'warn':sl.status==='ok'?'ok':''}">${esc(R.LABEL[sl.status])}${sl.have>sl.des&&sl.des>0?` · ${sl.have-sl.des} oltre il desiderato`:''}</b>
   <span>Fascia contigua</span><b>${hh(r.from)}–${hh(r.to)}</b></div>
   ${short?`<h3>Chi può coprire ${hh(r.from)}–${hh(r.to)} <small class="u-muted">solo persone abilitate a ${esc(gr.label)}</small></h3>
    ${c.move.length?`<div class="r280-cand">${c.move.slice(0,8).map(m=>`<div class="r280-ci ${m.impact==='bad'?'bad':''}"><div><b>${esc(m.name)}</b>${m.full?'':` <small>(${hh(m.a)}–${hh(m.b)})</small>`} <span class="u-muted">ora in ${esc(m.fromLabel)}</span></div>
     <div>Effetto su ${esc(m.fromLabel)}: ${m.impact==='na'?'<span class="u-muted">non conta in un reparto controllato</span>':m.fromKind==='off'?'<span class="u-muted">regola disattivata</span>':m.impact==='ok'?`<span class="ok">resta coperto</span> (${m.fromHaveAfter} dopo)`:`<span class="${m.impact==='bad'?'bad':'warn'}">${m.impact==='bad'?'scende sotto il minimo obbligatorio':m.impact==='pref'?'scende sotto il minimo preferibile':'scende sotto il desiderato'}</span> (${m.fromHaveAfter} dopo)`}</div>
     ${m.fallback?`<div class="warn">Attenzione: la regola «ripiego su altro reparto» è obbligatoria e ${esc(gr.label)} ha personale suo in turno questo giorno: lo spostamento verrà segnalato come bloccante in «Verifica e pubblica» (si cambia in Regole).</div>`:''}
     <div><button type="button" class="ds-btn sec" data-u="rmove" data-k="${esc([m.name,m.a,m.b,gr.name].join('|'))}" title="${esc(m.name)} lavora in ${esc(gr.label)} dalle ${hh(m.a)} alle ${hh(m.b)} (stesse ore, cambia solo il reparto)">Sposta in ${esc(gr.label)} ${hh(m.a)}–${hh(m.b)}</button></div></div>`).join('')}</div>`:'<p class="u-muted">Nessuna persona abilitata è in turno in un altro reparto in questa fascia.</p>'}
    ${c.free.length?`<p class="u-muted">Abilitate senza turno questo giorno (servirebbe un turno in più, verifica ore e riposi): ${c.free.slice(0,8).map(f=>`<button type="button" class="ds-btn link" data-u="edit" data-k="${esc(f.name+'|'+dc.day)}">${esc(f.name)}</button>`).join(' · ')}</p>`:''}`:''}</div>`;}
 return `<div class="u-card" data-key="r280-det"><h2>${esc(gr.label)} <span class="u-chip ">${esc(R.kindLabel(gr))}${gr.kind==='ridotta'?' '+gr.pct+'%':''}</span><button type="button" class="ds-btn link" data-u="rgrp" data-k="" style="margin-left:auto">Chiudi</button></h2>
  ${curve(gr,dc)}
  <div class="u-kv"><span>Copertura del desiderato</span><b>${s.pct==null?'—':fmt(s.pct,1)+'%'}</b>
   <span>Ore-persona mancanti al minimo</span><b class="${s.missMin>0?(gr.kind==='hard'?'bad':'warn'):'ok'}">${h2(s.missMin)} h</b>
   <span>Ore-persona mancanti al desiderato</span><b class="${s.missDes>0?'warn':'ok'}">${h2(s.missDes)} h</b>
   <span>Ore-persona eccedenti</span><b>${h2(s.over)} h</b></div>
  ${gaps.length?`<h3>Fasce scoperte</h3><div class="u-chips">${gaps.map(x=>`<button type="button" class="u-chip ${x.status==='bad'?'bad':'warn'}${i!=null&&i>=x.i0&&i<=x.i1?' acc':''}" data-u="rslot" data-k="${esc(gr.name+'|'+x.i0)}" title="${esc(R.LABEL[x.status])}">${hh(x.from)}–${hh(x.to)} · −${h2(x.missing*dc.gran/60)} h·p</button>`).join('')}</div>`:gr.kind==='off'||gr.kind==='escluso'?'':'<p class="ok">Nessuna fascia scoperta.</p>'}
  ${slotCard}
  <h3>Persone assegnate (${ppl.length})</h3><div class="r280-ppl">${ppl.map(x=>`<div><b>${esc(x.n)}</b> ${fmtSegs(x.segs)}${x.p.native!==gr.name?` <span class="u-chip warn" title="Reparto principale ${esc(x.p.native||'—')}">da ${esc(x.p.native||'—')}</span>`:''}${x.segs.some(z=>!z.counted)?' <span class="u-chip bad" title="Non abilitata a questo reparto: non conta nel presidio">non conta</span>':''}${x.segs.some(z=>z.moved&&!z.forced)?` <button type="button" class="ds-btn link" data-u="rmove" data-k="${esc([x.n,Math.min(...x.segs.filter(z=>z.moved).map(z=>z.a)),Math.max(...x.segs.filter(z=>z.moved).map(z=>z.b)),x.p.native].join('|'))}" title="Riporta nel reparto principale">riporta in ${esc(x.p.native)}</button>`:''}</div>`).join('')||'<p class="u-muted">Nessuna.</p>'}</div>
  ${guests.length?`<p class="u-muted">Da altri reparti: ${guests.length} (${esc(guests.map(x=>x.n).join(', '))}).</p>`:''}
  <p class="u-note">${esc(CRITERIO)}</p></div>`;}

// ---------- matrice settimanale ----------
function weekMatrix(D,RW){const head=DAYS.map((g,i)=>{const d=U.dayDate(D,i);return `<th class="n">${DS[i]} ${d?d.getDate():''}</th>`;}).join('');
 const cell=(r,c,g)=>{if(!c)return `<td class="r280-w na" title="Negozio chiuso">chiuso</td>`;const st=c.worst;
  if(c.kind==='off'||c.kind==='escluso'||c.need===0)return `<td class="r280-w ${st}"><button type="button" data-u="rweek" data-k="${esc(r.name+'|'+g)}" title="${esc(r.label+' '+DAY_LONG[DAYS.indexOf(g)]+': '+R.KIND_LABEL[c.kind]||'')}">${c.kind==='off'?'non contr.':c.kind==='escluso'?'non pian.':'—'}</button></td>`;
  return `<td class="r280-w ${st}"><button type="button" data-u="rweek" data-k="${esc(r.name+'|'+g)}" title="${esc(`${r.label} ${DAY_LONG[DAYS.indexOf(g)]}: ${R.LABEL[st]}. Mancano ${h2(c.missDes)} h·persona al desiderato (${h2(c.missMin)} al minimo), ${h2(c.over)} eccedenti. Clicca per il dettaglio.`)}"><b>${fmt(c.pct,0)}%</b><small>${c.missDes>0?`−${h2(c.missDes)} h`:'✓'}${c.badH>0?' ⛔':st==='pref'?' !':''}</small></button></td>`;};
 const rows=RW.rows.map(r=>`<tr data-key="${esc('r280w|'+r.name)}"><th scope="row">${esc(r.label)}<small>${esc(r.kindLabel||'')}</small></th>${DAYS.map((g,i)=>cell(r,r.cells[i],g)).join('')}<td class="r280-w ${r.tot.worst}"><b>${r.tot.pct==null?'—':fmt(r.tot.pct,0)+'%'}</b><small>${r.tot.missDes>0?`−${h2(r.tot.missDes)} h`:''}</small></td></tr>`).join('');
 // EV-17: righe delle attività operative nella stessa mappa (controllo a 15', clic = giorno in Pianificazione)
 const AR=root.GOPVRisorse?.coverageWeek?.(D)||[];const ah=m=>h2(m/60);
 const acell=(r,c,g)=>!c?`<td class="r280-w na">—</td>`:`<td class="r280-w ${c.worst}"><button type="button" data-u="day" data-k="${g}" title="${esc(`${r.nome} ${DAY_LONG[DAYS.indexOf(g)]}: richieste ${ah(c.req)} h·persona, assegnate ${ah(c.have)}, mancanti ${ah(c.miss)}${c.over?', eccedenti '+ah(c.over):''}. Clicca per aprire il giorno e assegnare.`)}"><b>${fmt(c.pct,0)}%</b><small>${c.miss>0?`−${ah(c.miss)} h${c.worst==='bad'?' ⛔':' !'}`:'✓'}</small></button></td>`;
 const arows=AR.map(r=>`<tr class="r280-att" data-key="${esc('r280a|'+r.id)}"><th scope="row"><span class="att-tag" style="--c:${esc(r.colore||'#888')}">attività</span> ${esc(r.nome)}<small>${r.obbligatoria?'obbligatoria':'non obbligatoria'}</small></th>${DAYS.map((g,i)=>acell(r,r.cells[i],g)).join('')}<td class="r280-w ${r.tot.worst}"><b>${r.tot.pct==null?'—':fmt(r.tot.pct,0)+'%'}</b><small>${r.sett?`monte ${ah(r.sett.have)}/${ah(r.sett.req)} h`:r.tot.miss>0?`−${ah(r.tot.miss)} h`:''}</small></td></tr>`).join('');
 const issues=RW.rows.reduce((a,r)=>a+r.cells.filter(c=>c&&['bad','pref','warn'].includes(c.worst)).length,0)+AR.reduce((a,r)=>a+r.cells.filter(c=>c&&['bad','pref'].includes(c.worst)).length+(r.sett&&r.sett.worst!=='ok'?1:0),0);
 return `<div class="u-card r280-week" data-key="r280-week"><h2>Copertura per reparto · settimana <span class="u-chip ${issues?'warn':'ok'}">${issues?issues+' giornate da guardare':'tutto coperto'}</span></h2>
  <div class="u-gridwrap"><table class="u-tab r280-wt"><thead><tr><th>Reparto</th>${head}<th class="n">Settimana</th></tr></thead><tbody>${rows||(arows?'':`<tr><td colspan="9" class="u-empty">Nessun reparto configurato. <button class="ds-btn link" ${U.go('v68ShowDemand',['rules'])}>Reparti e regole di reparto →</button></td></tr>`)}${arows}</tbody></table></div>
  ${legend()}<p class="u-note">Percentuale = ore-persona del desiderato coperte nel giorno; «−N h» = ore-persona mancanti al desiderato; ⛔ = minimo obbligatorio non rispettato in almeno una fascia; «!» = minimo preferibile non rispettato. Clicca una cella per aprire il giorno sul reparto.${AR.length?' Righe «attività»: ore-persona richieste e assegnate nei turni, controllate fascia per fascia (15 minuti).':''}</p></div>`;}

// ---------- filtri della griglia ----------
const FK=[['all','Tutti i dipendenti'],['anag','Del reparto (anagrafica)'],['assegnati','Assegnati al reparto'],['abilitati','Abilitati al reparto'],['spostati','Spostati dal proprio reparto']];
function filterBar(D,ui){const f=ui.filt||{kind:'all',group:''};const gs=(D.gruppi_presidio||[]).map(g=>String(g.nome||'').trim()).filter(Boolean);
 const need=['anag','assegnati','abilitati'].includes(f.kind);
 return `<div class="r280-filt" data-key="r280-filt"><label>Mostra <select data-pfilt="kind" aria-label="Quali dipendenti mostrare">${FK.map(([k,l])=>`<option value="${k}" ${k===f.kind?'selected':''}>${l}</option>`).join('')}</select></label>
  ${need?`<label>Reparto <select data-pfilt="group" aria-label="Reparto del filtro">${gs.map(g=>`<option value="${esc(g)}" ${g.toUpperCase()===String(f.group||gs[0]||'').toUpperCase()?'selected':''}>${esc(g)}</option>`).join('')}</select></label>`:''}
  <span class="u-muted">${f.kind==='assegnati'?'chi lavora nel reparto in almeno una fascia (reparto effettivo, non anagrafico)':f.kind==='spostati'?'chi lavora almeno una fascia fuori dal reparto principale':''}</span></div>`;}
function effFilter(D,ui){const f=ui.filt||{kind:'all'};if(['anag','assegnati','abilitati'].includes(f.kind)&&!f.group){const g=(D.gruppi_presidio||[])[0]?.nome;return {...f,group:g||''};}return f;}
/** Tratti fuori dal reparto principale, per la cella della griglia settimanale. */
/** Testo dei tratti fuori dal reparto principale (per suggerimento e lettori di schermo). */
function movedText(p){if(!p)return '';const mv=p.segs.filter(s=>s.moved);if(!mv.length)return '';
 return 'Reparto effettivo: '+[...new Set(mv.map(s=>s.group))].map(g=>`${g} ${mv.filter(s=>s.group===g).map(s=>hh(s.a).replace(':00','')+'–'+hh(s.b).replace(':00','')).join(', ')}`).join('; ')+' (principale '+(p.native||'—')+')';}
function movedTags(p){if(!p)return '';const mv=p.segs.filter(s=>s.moved);if(!mv.length)return '';
 const txt=[...new Set(mv.map(s=>s.group))].map(g=>`→ ${g} ${mv.filter(s=>s.group===g).map(s=>hh(s.a).replace(':00','')+'–'+hh(s.b).replace(':00','')).join(', ')}`).join(' ');
 // UX 15/12: nella cella solo il reparto (una riga); fasce orarie e reparto principale nel suggerimento e nella vista giorno.
 return `<small class="r280-mv" title="${esc(txt+' · reparto principale '+(p.native||'—'))}" aria-label="${esc(txt)}">${esc([...new Set(mv.map(s=>s.group))].map(g=>'→ '+g).join(' '))}</small>`;}

root.GOPVRepartiUI={dayRows,detail,weekMatrix,filterBar,effFilter,movedTags,movedText,CRITERIO,legend};
})(typeof window!=='undefined'?window:globalThis);
