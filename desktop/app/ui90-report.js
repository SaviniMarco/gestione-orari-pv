/* Report e storico (UI 90, UX-19 del 10/12/2026): grafica come le altre schermate, UN filtro unico (periodo e persona)
 * per «Equità e rotazioni» e «Storico turni per persona», formato italiano (date gg/mm/aaaa, ore 24 h, virgola decimale),
 * esportazioni in un solo menu. Il calcolo dello storico resta quello esistente (_repAnalyze in index.html), così come
 * stampa, PDF e CSV (_repPrint, _repPdf, _repCsv), che leggono #rep-dip, #rep-dal, #rep-al, #rep-apertura… e #report-printable.
 * Le note della settimana e il riepilogo stampabile restano nelle loro schede.
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt}=U;
const TABS=[['report','Equità e storico turni'],['note','Note della settimana'],['riep','Riepilogo stampabile']];
// UX ciclo 2 (16/12, D-371): «Resoconto settimane» è una scheda di questa pagina (prima voce di menu a parte).
const TABS_ALL=[...TABS,['res99','Resoconto settimane']];
function tabsHtml(cur){return `<div class="u-tabs" role="tablist" style="margin-bottom:0">${TABS_ALL.filter(([k])=>k!=='res99'||typeof root.gopvShowResoconto==='function').map(([k,l])=>`<button role="tab" aria-selected="${k===cur}" class="${k===cur?'on':''}" ${k==='res99'?U.go('gopvShowResoconto',[]):U.go('v68ShowFinal',[k])}>${l}</button>`).join('')}</div>`;}
root.GOPVReportTabs=tabsHtml;
const PER=[['settimana','Settimana aperta'],['mese','Mese'],['trimestre','Trimestre'],['anno','Anno'],['tutto','Tutto lo storico'],['personalizzato','Periodo a scelta']];
// Funzioni e stato dello storico definiti in index.html (script classici: visibili per nome anche se non sono su window).
const FN={_repAnalyze:()=>typeof _repAnalyze==='function'?_repAnalyze:null,_repRangeAuto:()=>typeof _repRangeAuto==='function'?_repRangeAuto:null,
 _repPrint:()=>typeof _repPrint==='function'?_repPrint:null,_repPdf:()=>typeof _repPdf==='function'?_repPdf:null,_repCsv:()=>typeof _repCsv==='function'?_repCsv:null};
const G=n=>{try{return FN[n]?.()||null;}catch(_){return null;}};
const RS=()=>{try{return typeof _reportTurniState!=='undefined'?_reportTurniState:null;}catch(_){return null;}};
const it=d=>d&&/^\d{4}-\d{2}-\d{2}$/.test(d)?`${d.slice(8)}/${d.slice(5,7)}/${d.slice(0,4)}`:'—';
const addDays=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
const DOW={LUN:'lunedì',MAR:'martedì',MER:'mercoledì',GIO:'giovedì',VEN:'venerdì',SAB:'sabato',DOM:'domenica'};
const LAB={APERTURA:'apertura',MATTINA:'mattina',POMERIGGIO:'pomeriggio',CHIUSURA:'chiusura'};

/** Periodo risolto per lo storico: stesse regole dell'equità (GOPV96Equita.periodOf), «settimana» = lunedì–domenica. */
function range(c,D){const kind=c.eq96p||'anno',E=root.GOPV96Equita;
 if(kind==='tutto'||!E){const r=G('_repRangeAuto')?.();return r||{dal:D.week_start,al:D.week_start?addDays(D.week_start,6):''};}
 const p=E.periodOf(kind,D.week_start,{dal:c.eq96dal,al:c.eq96al});
 if(kind==='settimana'&&p.dal)return{dal:p.dal,al:addDays(p.dal,6)};
 if(!p.dal||!p.al){const r=G('_repRangeAuto')?.()||{};return{dal:p.dal||r.dal,al:p.al||r.al};}
 return p;}
function storico(c,D,people){const an=G('_repAnalyze'),st=RS()||{};if(!an)return '<p class="u-empty">Storico non disponibile in questa versione.</p>';
 const dip=c.dip&&people.includes(c.dip)?c.dip:people[0]||'',r=range(c,D),ap=st.apertura||'10:00',ch=st.chiusura||'19:00',pa=st.pausa||'2';
 Object.assign(st,{dip,dal:r.dal,al:r.al,apertura:ap,chiusura:ch,pausa:pa});
 const hidden=`<input type="hidden" id="rep-dal" value="${esc(r.dal||'')}"><input type="hidden" id="rep-al" value="${esc(r.al||'')}">`;
 if(!dip)return hidden+'<p class="u-empty">Nessuna persona in anagrafica.</p>';
 const a=an(dip,r.dal,r.al,ap,ch,pa),s=a.summary||{},rows=a.rows||[],pc=v=>s.giorni?` · ${Math.round(v/s.giorni*100)}%`:'';
 if(a.error)return hidden+`<p class="u-alert bad">${esc(a.error==='Range date non valido'?'Periodo non valido: controlla le date.':a.error)}</p>`;
 return `${hidden}<div id="report-printable" data-ux19="storico"><h2>Storico turni · ${esc(dip)} <small class="u-muted">${esc(it(r.dal))} – ${esc(it(r.al))}</small></h2>
 <div class="u-kpis">${U.kpi('Giorni lavorati',fmt(s.giorni||0),`su ${fmt(s.range_giorni||0)} giorni del periodo`)}${U.kpi('Ore lavorate',fmt(s.ore||0,1)+' h','dai turni salvati')}
  ${U.kpi('Aperture',fmt(s.aperture||0),`inizio entro le ${esc(ap)}${pc(s.aperture)}`)}${U.kpi('Chiusure',fmt(s.chiusure||0),`fine dalle ${esc(ch)}${pc(s.chiusure)}`)}
  ${U.kpi('Mattine / pomeriggi',`${fmt(s.mattine||0)} / ${fmt(s.pomeriggi||0)}`,'inizio prima / dopo le 12:00')}${U.kpi('Spezzati lunghi',fmt(s.spezzati2h||0),`pausa di almeno ${esc(String(pa).replace('.',','))} h${pc(s.spezzati2h)}`)}
  ${U.kpi('Weekend',fmt(s.weekend||0),`${fmt(s.sabati||0)} ${(s.sabati||0)===1?'sabato':'sabati'} · ${fmt(s.domeniche||0)} ${(s.domeniche||0)===1?'domenica':'domeniche'}`)}</div>
 <div class="u-scroll" style="max-height:none"><table class="u-tab"><thead><tr><th>Data</th><th>Giorno</th><th>Orario</th><th class="n">Ore</th><th class="n">Pausa più lunga</th><th>Tipo di turno</th></tr></thead><tbody>
 ${rows.length?rows.map(x=>`<tr><td>${esc(it(x.data))}</td><td>${esc(DOW[x.giorno]||x.giorno)}</td><td>${esc(x.orario)}</td><td class="n">${fmt(Number(x.ore),2)}</td><td class="n">${x.maxPausa>0?fmt(x.maxPausa/60,2)+' h':''}</td>
  <td>${(x.labels||[]).map(l=>`<span class="u-chip">${esc(LAB[l]||l.toLowerCase().replace('spezzato ≥','spezzato, pausa ≥ ').replace(/(\d)\.(\d)/,'$1,$2'))}</span>`).join(' ')}</td></tr>`).join(''):'<tr><td colspan="6" class="u-empty">Nessun turno lavorato nel periodo.</td></tr>'}</tbody></table></div>
 <p class="u-note">Conta la settimana aperta e lo storico dei turni salvati; le assenze non sono turni lavorati. Lo spezzato conta solo se la pausa più lunga tra due parti del turno raggiunge la soglia.</p></div>`;}
function render(c,D){const cur=c.panel==='pda'?'report':c.panel,people=Object.keys(D.turni_db||{}).sort((a,b)=>a.localeCompare(b,'it'));const kind=c.eq96p||'anno',st=RS()||{};
 const filt=cur==='report'?`<div class="u-card" data-ux19="filtro"><div class="u-form u-form3" style="align-items:end">
  <label class="u-field"><span>Periodo</span><select data-eq96-p aria-label="Periodo">${PER.map(([k,l])=>`<option value="${k}" ${k===kind?'selected':''}>${l}</option>`).join('')}</select></label>
  ${kind==='personalizzato'?`<label class="u-field"><span>Dal</span><input type="date" data-eq96-dal value="${esc(c.eq96dal||'')}"></label><label class="u-field"><span>Al</span><input type="date" data-eq96-al value="${esc(c.eq96al||'')}"></label>`:''}
  <label class="u-field"><span>Persona (storico turni)</span><select id="rep-dip" data-u19="dip" aria-label="Persona">${people.map(n=>`<option value="${esc(n)}" ${n===(c.dip||people[0])?'selected':''}>${esc(n)}</option>`).join('')}</select></label></div>
  <details class="u-adv" style="margin-top:6px"><summary>Soglie del conteggio <span class="u-muted">· apertura entro ${esc(st.apertura||'10:00')}, chiusura dalle ${esc(st.chiusura||'19:00')}, spezzato da ${esc(String(st.pausa||'2').replace('.',','))} h</span></summary>
  <div class="u-form u-form3" style="margin-top:6px"><label class="u-field"><span>Apertura se inizia entro</span><input id="rep-apertura" data-u19="apertura" type="time" value="${esc(st.apertura||'10:00')}"></label>
  <label class="u-field"><span>Chiusura se finisce dalle</span><input id="rep-chiusura" data-u19="chiusura" type="time" value="${esc(st.chiusura||'19:00')}"></label>
  <label class="u-field"><span>Spezzato se la pausa è almeno (h)</span><input id="rep-pausa" data-u19="pausa" type="text" inputmode="decimal" value="${esc(String(st.pausa||'2').replace('.',','))}"></label></div></details></div>`:'';
 const exp=`<details class="u-tools" data-ux19="esporta"><summary class="ds-btn sec">Esporta ▾</summary><div class="u-tools-m">${cur==='report'?`<button class="ds-btn link" data-u="r19" data-k="print">Stampa lo storico</button><button class="ds-btn link" data-u="r19" data-k="pdf">PDF dello storico</button><button class="ds-btn link" data-u="r19" data-k="csv">CSV dello storico (Excel)</button>`:''}<button class="ds-btn link" ${U.go('apriMenuStampa')}>Stampa o PDF della settimana…</button></div></details>`;
 return `<div class="u-page">${U.head({title:'Report e resoconto',sub:`${esc(D.nome_pv||'Negozio')} · ${esc(U.weekLabel(D))}`,actions:exp})}
 ${tabsHtml(cur)}
 ${filt}${cur==='report'&&root.GOPV96Equita?root.GOPV96Equita.reportHtml(D,{...c,noFilter:true}):''}
 ${cur==='report'?`<div class="u-card" id="report-out">${storico(c,D,people)}</div>`:''}</div>`;}
function bind(box,c){root.GOPV96Equita?.bindReport?.(box,c,()=>U.rerender());if(box.__u19)return;box.__u19=true;
 box.addEventListener('change',e=>{const t=e.target,k=t.dataset?.u19;if(!k)return;const st=RS()||{};
  if(k==='dip')c.dip=t.value;else if(k==='pausa'){const v=U.parse(t.value);if(!(v>=0&&v<=12)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');st.pausa=String(v);}
  else if(k==='apertura'||k==='chiusura'){if(!/^\d\d:\d\d$/.test(t.value)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');st[k]=t.value;}
  c.u19=(c.u19||0)+1;U.rerender();});}
function action(a,b){if(a!=='r19')return;const k=b.dataset.k;b.closest('details')?.removeAttribute('open');
 if(k==='print')G('_repPrint')?.();else if(k==='pdf')G('_repPdf')?.();else if(k==='csv')G('_repCsv')?.();}
// La vecchia barra dello storico (filtri, pulsanti Analizza/Settimana/Tutto storico) non si disegna più: tutto è nella schermata.
root.renderReport=function(){const p=document.getElementById('p-report');if(!p)return;[...p.children].forEach(x=>{if(!x.classList.contains('ui90'))x.remove();});};
U.screen({id:'report',title:'Report e resoconto',panels:['report','note','riep','pda'],wrap:true,render,bind,action,
 sig:(D,c)=>JSON.stringify([D.week_start,D.nome_pv,c.panel,c.eq96p,c.eq96dal,c.eq96al,c.dip,c.u19,Object.keys(D.rotazioni_history||{}).length,D.turni_db&&Object.keys(D.turni_db).length,D.entries,Object.keys(D.storico_turni||{}).length])});
})(typeof window!=='undefined'?window:globalThis);
