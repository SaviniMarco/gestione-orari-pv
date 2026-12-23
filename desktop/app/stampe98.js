/* Stampe (collaudo 11/12, T-270): una sola finestra «Stampa e PDF», chiara e coerente con l'interfaccia.
 * Prima: due pulsanti colorati per ogni voce (Stampa + PDF), con 9 colori diversi. Il pulsante PDF apriva comunque
 * la stessa anteprima di stampa (si sceglie «Salva come PDF»), quindi era un doppione.
 * Ora c'è una riga per ogni documento con un solo pulsante «Apri anteprima». Dall'anteprima si stampa o si salva il PDF.
 * Le funzioni che preparano i documenti restano quelle di sempre (index.html: stampa*, apriStampaCalendarioAvanzata,
 * apriReportPresenze). Elenco completo delle stampe del programma: docs/STAMPE.md. */
(function(root){
'use strict';
if(typeof document==='undefined')return;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=()=>typeof D!=='undefined'?D:root.D;
const call=(fn,...a)=>{const f=root[fn];if(typeof f!=='function'){root.alert?.('Stampa non disponibile in questa finestra.');return;}return f(...a);};
// [id, gruppo, titolo, descrizione, controllo, azione(valore)]
const ITEMS=[
 ['chi','Orario della settimana','Chi fa cosa nel giorno','Una riga per persona: in quale reparto e in quale attività, da che ora a che ora (un foglio per giorno).','day-all',v=>stampaChiFaCosa(v)],
 ['settimana','Orario della settimana','Tutti i giorni','Un foglio per giorno, in un unico documento (A4 orizzontale).',null,()=>call('stampaSettimana')],
 ['giorno','Orario della settimana','Un giorno','Foglio del giorno scelto, con turni, note e orari.','day',v=>call('stampaSingoloGiorno',v)],
 ['riepilogo','Orario della settimana','Riepilogo della settimana','Ore per persona e per giorno, totali e differenze dalle ore dovute.',null,()=>call('stampaRiepilogo')],
 ['attivita','Orario della settimana','Organizzazione delle attività','Per giorno: attività operative, chi le fa e in che orario (EV-29).',null,()=>stampaAttivita()],
 ['copertura','Orario della settimana','Copertura per fascia','Per giorno e ora: minimo, presenti in vendita, in attività, obiettivo e reparti sotto il minimo (EV-29).',null,()=>stampaCopertura()],
 ['persona','Orario della settimana','Foglio per dipendente','La settimana di ogni persona: orari, reparto fascia per fascia, attività e ore (un foglio a testa).','person-all',v=>stampaPersona(v)],
 ['reparto','Orario della settimana','Presenze per reparto','Per giorno: persone in ogni reparto ora per ora rispetto al minimo, chi c\u2019è e da quale reparto arriva.','day-all',v=>stampaReparti(v)],
 ['note','Orario della settimana','Note dei turni','Le note scritte nei turni della settimana.',null,()=>call('stampaNoteTab')],
 ['prod','Orario della settimana','Produttività','Budget, ore, produttività €/h e presidio della settimana.',null,()=>call('stampaProd')],
 ['cal','Persone','Calendario ferie e assenze','Periodo a scelta, tutto il negozio o una persona, tipi di assenza da includere.',null,()=>call('apriStampaCalendarioAvanzata')],
 ['caldip','Persone','Riepilogo assenze di una persona','Tutte le assenze dell’anno della persona scelta.','person',v=>call('stampaCalendarioDipendente',v)],
 ['presenze','Persone','Presenze e festività','Report presenze, festività lavorate e domeniche.',null,()=>call('apriReportPresenze')],
 ['db','Persone','Anagrafica dipendenti','Elenco con contratto, reparto e impostazioni di ogni persona.',null,()=>call('stampaDB')]];
function control(kind){const S=st()||{};
 if(kind==='day'){const wd=new Date().getDay(),i=wd===0?6:wd-1;return `<select data-p98v aria-label="Giorno da stampare">${DAYS.map((g,j)=>`<option value="${g}"${j===i?' selected':''}>${DAY_LONG[j]}</option>`).join('')}</select>`;}
 if(kind==='day-all'){return `<select data-p98v aria-label="Giorni da stampare"><option value="*">Tutti i giorni</option>${DAYS.map((g,j)=>`<option value="${g}">${DAY_LONG[j]}</option>`).join('')}</select>`;}
 if(kind==='person-all'){const ns=(root.GOPVWeek?.order?root.GOPVWeek.order(S):Object.keys(S.turni_db||{}));return ns.length?`<select data-p98v aria-label="Persona"><option value="*">Tutte le persone (un foglio a testa)</option>${ns.map(n=>`<option>${esc(n)}</option>`).join('')}</select>`:'<span class="u-muted">nessuna persona</span>';}
 if(kind==='person'){const ns=Object.keys(S.turni_db||{}).sort((a,b)=>a.localeCompare(b,'it'));return ns.length?`<select data-p98v aria-label="Persona">${ns.map(n=>`<option>${esc(n)}</option>`).join('')}</select>`:'<span class="u-muted">nessuna persona</span>';}
 return '';}
function open(){
 document.getElementById('p98-dialog')?.remove();
 const dlg=document.createElement('dialog');dlg.id='p98-dialog';dlg.className='p98';dlg.setAttribute('aria-labelledby','p98-title');
 const lbl=document.getElementById('wklbl')?.textContent||st()?.week_start||'';
 const groups=[...new Set(ITEMS.map(x=>x[1]))];
 dlg.innerHTML=`<div class="p98-head"><h2 id="p98-title">Stampa e PDF</h2><button type="button" class="ds-btn link" data-p98x aria-label="Chiudi">Chiudi</button></div>
 <p class="p98-sub">Settimana <b>${esc(lbl)}</b>. «Apri anteprima» mostra il documento: da lì premi <b>Stampa</b>, oppure scegli <b>Salva come PDF</b> come stampante.</p>
 ${groups.map(g=>`<h3>${esc(g)}</h3><div class="p98-list">${ITEMS.filter(x=>x[1]===g).map(([id,,t,d,k])=>`<div class="p98-row" data-p98="${id}"><div class="p98-txt"><b>${esc(t)}</b><small>${esc(d)}</small></div><div class="p98-ctl">${k?control(k):''}<button type="button" class="ds-btn" data-p98go>Apri anteprima</button></div></div>`).join('')}</div>`).join('')}
 <p class="u-note p98-foot">Altre esportazioni: Report e resoconto › Esporta (Excel e CSV), Verifica e pubblica › CSV Zucchetti, Excel unico del negozio.</p>`;
 document.body.append(dlg);
 dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-p98x]')){dlg.close();dlg.remove();return;}
  const b=e.target.closest('[data-p98go]');if(!b)return;const row=b.closest('[data-p98]'),it=ITEMS.find(x=>x[0]===row.dataset.p98),v=row.querySelector('[data-p98v]')?.value;
  dlg.close();dlg.remove();it[5](v);});
 dlg.addEventListener('close',()=>dlg.remove());
 dlg.showModal();return dlg;}
// Anagrafica: prima la stampa copiava la schermata (con pulsanti Modifica, frecce, «Nuovo dipendente»).
// Ora è una tabella pulita costruita dai dati.
function stampaAnagrafica(){const S=st()||{},db=S.turni_db||{};
 const ord=(Array.isArray(S._dipOrdine)?S._dipOrdine.filter(n=>db[n]):[]).concat(Object.keys(db).filter(n=>!(S._dipOrdine||[]).includes(n)));
 const GG=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],h=v=>v==null||v===''?'—':esc(String(v).replace('.',','));
 const rows=ord.map(n=>{const t=db[n]||{},gl=t.giorni_lav_contratto>0?t.giorni_lav_contratto:7-(t.riposi_min??2);
  const note=[root.GOPV95Presidi?.inCassa(S,t)?'cassa':'',t.chiavi_apertura?'chiavi apertura':'',t.chiavi_chiusura?'chiavi chiusura':'',(t.off_days_fissi||[]).length?'riposo fisso '+(t.off_days_fissi||[]).join(', '):'',t.wk_disponibile===false?'no weekend':''].filter(Boolean).join(' · ');
  return `<tr><td>${esc(t.matricola||'—')}</td><td><b>${esc(t.cognome||t.nome||n)}</b></td><td>${esc(t.nome_dip||'')}</td><td>${esc(t.gruppo_presidio||'da assegnare')}</td><td class="n">${h(t.fte)} h</td><td class="n">${gl}</td><td class="n">${t.riposi_min??2}</td><td>${t.fless?'flessibile':'fisso'}</td><td>${esc(note)||'—'}</td></tr>`;}).join('');
 const causali=(S.causali||[]).map(c=>{const CB=typeof CAUSALE_BEHAVIOR!=="undefined"?CAUSALE_BEHAVIOR:{};const b=CB[c]||{ore:true,presidio:true};return `<tr><td>${esc(c)}</td><td>${b.ore?'sì':'no'}</td><td>${b.presidio?'sì':'no'}</td><td>${esc(b.tipo||'—')}</td></tr>`;}).join('');
 const css='<style>.p98t{border-collapse:collapse;width:100%;font-size:11px;margin:0 0 6mm}.p98t th,.p98t td{border:1px solid #c9d6e2;padding:3px 5px;text-align:left}.p98t th{background:#eef3f8;color:#18324a;font-weight:700}.p98t .n{text-align:right}</style>';
 const body=(root._printToolbar?root._printToolbar('Anagrafica dipendenti'):'')+css
  +`<div class="ptitle">Anagrafica dipendenti <span class="psubtitle">${ord.length} persone</span></div><div style="padding:0 8mm">`
  +`<table class="p98t"><thead><tr><th>Matricola</th><th>Cognome</th><th>Nome</th><th>Reparto</th><th>Ore contratto</th><th>Giorni/sett.</th><th>Riposi min.</th><th>Orario</th><th>Note</th></tr></thead><tbody>${rows||'<tr><td colspan="9">Nessuna persona</td></tr>'}</tbody></table>`
  +(causali?`<h3 style="font-size:13px">Causali</h3><table class="p98t"><thead><tr><th>Causale</th><th>Conta ore</th><th>Conta presidio</th><th>Tipo</th></tr></thead><tbody>${causali}</tbody></table>`:'')+'</div>';
 return call('_openWin','Anagrafica dipendenti',body);}
/* EV-29: organizzazione delle attività e copertura per fascia. Solo stampa: nessun codice attività nei flussi aziendali
 * (CSV Zucchetti invariato). Dati dalla settimana aperta, stesse fonti del controllo finale. */
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const PCSS='<style>.p98t{border-collapse:collapse;width:100%;font-size:11px;margin:0 0 5mm}.p98t th,.p98t td{border:1px solid #c9d6e2;padding:3px 5px;text-align:left}.p98t th{background:#eef3f8;color:#18324a;font-weight:700}.p98t .n{text-align:right}.p98t .bad{color:#b71c1c;font-weight:600}.p98d{font-size:13px;margin:4mm 0 2mm}</style>';
function doc(title,sub,inner){return call('_openWin',title,(root._printToolbar?root._printToolbar(title):'')+PCSS+`<div class="ptitle">${esc(title)} <span class="psubtitle">${esc(sub)}</span></div><div style="padding:0 8mm">${inner}</div>`);}
function stampaAttivita(){const S=st()||{},R=root.GOPVRisorse;const wk=document.getElementById('wklbl')?.textContent||S.week_start||'';
 let html='';
 DAYS.forEach((g,i)=>{const L=[];for(const r of S.entries?.[g]||[]){if(!r?.dipendente)continue;for(const x of (R?R.rowActivities(r):(r.attivita||[]))){const d=R?.byId?.(S,x.id);
   L.push({nome:d?.nome||x.id,da:typeof x.a==='number'?hm(x.a):x.da,a:typeof x.b==='number'?hm(x.b):x.a,chi:r.dipendente,vendita:d?.presidio_vendita?'sì':'no'});}}
  if(!L.length)return;L.sort((x,y)=>x.nome.localeCompare(y.nome,'it')||String(x.da).localeCompare(String(y.da)));
  html+=`<div class="p98d"><b>${DAY_LONG[i]}</b></div><table class="p98t"><thead><tr><th>Attività</th><th>Dalle</th><th>Alle</th><th>Chi</th><th>Conta nel presidio vendita</th></tr></thead><tbody>${L.map(x=>`<tr><td>${esc(x.nome)}</td><td>${esc(x.da)}</td><td>${esc(x.a)}</td><td>${esc(x.chi)}</td><td>${x.vendita}</td></tr>`).join('')}</tbody></table>`;});
 return doc('Organizzazione delle attività','Settimana '+wk,html||'<p>Nessuna attività operativa assegnata nei turni di questa settimana.</p>');}
function stampaCopertura(){const S=st()||{},A=root.GOPVWeekAudit;const wk=document.getElementById('wklbl')?.textContent||S.week_start||'';if(!A)return;const au=A.forState(S);let html='';
 DAYS.forEach((g,i)=>{const c=au.coverage(g);if(!c){html+=`<div class="p98d"><b>${DAY_LONG[i]}</b> · chiuso</div>`;return;}const rows=[];
  for(let h=Math.floor(c.open/60)*60;h<c.close;h+=60){const sl=c.slots.filter(s=>s.t>=h&&s.t<h+60);if(!sl.length)continue;
   const mn=Math.max(...sl.map(s=>s.required)),hv=Math.min(...sl.map(s=>s.have)),act=Math.max(...sl.map(s=>s.in_attivita||0)),tg=sl.map(s=>s.target).filter(v=>v!=null);
   const deps=[...new Set(sl.flatMap(s=>Object.entries(s.groups||{}).filter(([,v])=>v.have<v.required).map(([k])=>k)))];
   rows.push(`<tr><td>${hm(Math.max(h,c.open))}–${hm(Math.min(h+60,c.close))}</td><td class="n">${mn}</td><td class="n ${hv<mn?'bad':''}">${hv}</td><td class="n">${act||''}</td><td class="n">${tg.length?Math.max(...tg):'—'}</td><td class="${deps.length?'bad':''}">${deps.length?esc(deps.join(', ')):'—'}</td></tr>`);}
  html+=`<div class="p98d"><b>${DAY_LONG[i]}</b> · apertura ${hm(c.open)}–${hm(c.close)}</div><table class="p98t"><thead><tr><th>Ora</th><th>Minimo</th><th>Presenti in vendita (min. nell'ora)</th><th>In attività</th><th>Obiettivo</th><th>Reparti sotto il minimo</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;});
 return doc('Copertura per fascia','Settimana '+wk,html);}
/* Ciclo 2 (16/12, richiesta Marco): «cosa deve fare e quando» per dipendente e per reparto. Solo stampa, nessun dato nuovo:
 * orari = GOPVWeek.model (come la griglia), reparto per fascia = GOPVWeekAudit.deptCoverage (come «Presidio per reparto»),
 * attività = GOPVRisorse.rowActivities (come il controllo finale). */
const fh=h=>(Math.round(h*10)/10).toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1});
const span=(a,b)=>hm(a)+'–'+hm(b);
// fasce contigue nello stesso reparto = una sola (il dettaglio «conta/non conta nel presidio» non serve sul foglio)
const mergeSegs=segs=>{const o=[];for(const x of segs){const l=o[o.length-1];if(l&&l.b===x.a&&l.group===x.group&&l.act===x.act)l.b=x.b;else o.push({...x});}return o;};
// giornata di una persona: fasce di reparto con le attività tolte e messe al loro posto (chi è allo scarico non è in reparto).
// Se l'attività «conta nel presidio del reparto» la persona resta anche nel reparto: si vedono entrambi, come nella copertura.
function timeline(segs,acts){const A=acts.filter(x=>x.a!=null&&x.b>x.a),out=[];
 for(const x of mergeSegs(segs.filter(y=>y.group))){let parts=[[x.a,x.b]];for(const t of A.filter(t=>!t.rep))parts=parts.flatMap(([a,b])=>t.b<=a||t.a>=b?[[a,b]]:[[a,Math.min(b,t.a)],[Math.max(a,t.b),b]].filter(([u,v])=>v>u));
  for(const [a,b] of parts)out.push({...x,a,b});}
 for(const t of A)out.push({a:t.a,b:t.b,act:t.nome,rep:!!t.rep});return mergeSegs(out.sort((u,v)=>u.a-v.a));}
function actsOf(S,row){const R=root.GOPVRisorse;if(!row)return [];return (R?R.rowActivities(row):(row.attivita||[])).map(x=>{const d=R?.byId?.(S,x.id);
 const a=typeof x.a==='number'?x.a:null,b=typeof x.b==='number'?x.b:null;return {nome:d?.nome||x.id,a,b,rep:d?.presidio_reparto===true,txt:(d?.nome||x.id)+' '+(a!=null?span(a,b):(x.da||'')+'–'+(x.a||''))};});}
const ANCHE=' <small>(conta anche nel reparto)</small>';
/* «Chi fa cosa» (Marco 22/12): elenco unico del giorno, una riga per persona con le fasce di reparto e le attività.
 * Stessa fonte per la vista Giorno › Chi fa cosa e per la stampa; nessun calcolo nuovo (Presidio per reparto + attività). */
function chiFaCosa(S,g,names){const W=root.GOPVWeek;if(!W)return null;const m=W.model(S),A=root.GOPVWeekAudit;let dc=null;try{dc=A?A.forState(S).deptCoverage(g):null;}catch(_){}
 const righe=[],assenti=[];
 for(const p of m.people){if(names&&!names.includes(p.name))continue;const c=p.days[g]||{};if(c.kind==='abs'){assenti.push({name:p.name,text:c.text||'assenza'});if(!c.hours)continue;}
  const row=c.row||{},turno=c.kind==='abs'?[]:(root.GOPVHours?.segments(row)||[]);if(!turno.length)continue;
  const acts=actsOf(S,row),segs=dc?.people?.[p.name]?.segs||turno.map(s=>({a:s.from,b:s.to,group:p.group}));
  const tl=timeline(segs.map(x=>x.group?x:{...x,group:p.group}),acts);
  righe.push({name:p.name,group:p.group||'',ore:c.hours,turno:turno.map(s=>[s.from,s.to]),reparti:tl.filter(x=>!x.act),attivita:tl.filter(x=>x.act),senzaOra:acts.filter(x=>x.a==null).map(x=>x.txt)});}
 return {righe,assenti,chiuso:!dc};}
function chiFaCosaHtml(d,cls){if(!d.righe.length)return '<p class="u-empty">Nessun turno in questo giorno.</p>';
 // un orario leggibile ha poche fasce a persona: con molte, le fasce scorrono sulla stessa riga e lo si dice (non si nasconde)
 const ln=a=>a.join(a.length>4?' · ':'<br>')||'—',cambi=r=>r.reparti.filter((x,i,L)=>i&&x.group!==L[i-1].group).length,tanti=d.righe.filter(r=>cambi(r)>4);
 const avviso=tanti.length?`<p class="chi-av" role="note"><b>${tanti.length} ${tanti.length===1?'persona cambia':'persone cambiano'} reparto più di 4 volte</b> (es. ${esc(tanti[0].name)}: ${cambi(tanti[0])} cambi). Un elenco così non è applicabile in negozio: sistema i reparti o ricalcola la settimana prima di stampare.</p>`:'';
 return `${avviso}<table class="${cls}" data-chi="1"><thead><tr><th>Persona</th><th>Turno</th><th>Reparto</th><th>Attività</th><th class="n">Ore</th></tr></thead><tbody>${d.righe.map(r=>`<tr data-key="${esc('chi|'+r.name)}"><td><b>${esc(r.name)}</b></td><td>${ln(r.turno.map(([a,b])=>span(a,b)))}</td><td>${ln(r.reparti.map(x=>`${span(x.a,x.b)} <b>${esc(x.group||'da assegnare')}</b>${x.moved?' <span class="mv" title="non è il reparto principale">↔</span>':''}`))}</td><td>${ln([...r.attivita.map(x=>`${span(x.a,x.b)} <span class="act">◆ ${esc(x.act)}</span>${x.rep?ANCHE:''}`),...r.senzaOra.map(x=>`<span class="act">◆ ${esc(x)}</span>`)])}</td><td class="n">${fh(r.ore)}</td></tr>`).join('')}</tbody></table>
 <p class="u-note" style="font-size:11px">↔ = reparto diverso dal principale. Durante un’attività la persona non è in reparto, salvo dove è scritto «conta anche nel reparto».</p>${d.assenti.length?`<p style="font-size:11px"><b>Assenti</b>: ${d.assenti.map(x=>esc(x.name)+' ('+esc(x.text)+')').join(' · ')}</p>`:''}`;}
function stampaChiFaCosa(sel){const S=st()||{};if(!root.GOPVWeek)return;const days=DAYS.map((g,i)=>[g,i]).filter(([g])=>!sel||sel==='*'||g===sel);let html='',first=true;
 for(const [g,i] of days){const d=chiFaCosa(S,g);if(d.chiuso&&!d.righe.length&&days.length>1)continue;
  html+=`<div class="p98d"${first?'':' style="page-break-before:always"'}><b style="font-size:15px">${DAY_LONG[i]}</b> · ${d.righe.length} ${d.righe.length===1?'persona':'persone'} in turno</div>${chiFaCosaHtml(d,'p98t p98c')}`;first=false;}
 return doc(days.length===1?'Chi fa cosa · '+DAY_LONG[days[0][1]]:'Chi fa cosa','Settimana '+wkLabel(S),'<style>.p98c td{vertical-align:top;font-size:11px;line-height:1.4}.p98c tr{break-inside:avoid}.p98c .mv{color:#b26a00;font-weight:700}.chi-av{font-size:11px;color:#8a4b00}.p98c .act{color:#5b2a86;font-weight:600}</style>'+(html||'<p>Nessun turno nella settimana.</p>'));}
function weekDocs(S){const A=root.GOPVWeekAudit,au=A?A.forState(S):null,dc={};for(const g of DAYS){try{dc[g]=au?au.deptCoverage(g):null;}catch(_){dc[g]=null;}}return dc;}
function wkLabel(S){return document.getElementById('wklbl')?.textContent||S.week_start||'';}
function stampaPersona(sel){const S=st()||{},W=root.GOPVWeek;if(!W)return;const m=W.model(S),dc=weekDocs(S);
 const ppl=m.people.filter(p=>!sel||sel==='*'||p.name===sel);if(!ppl.length)return;
 const sheet=(p,first)=>{const rows=DAYS.map((g,i)=>{const c=p.days[g]||{},pd=dc[g]?.people?.[p.name],acts=actsOf(S,c.row);
   let orario,dove='';
   if(c.kind==='abs')orario=`<i>${esc(c.text||'assenza')}</i>`;
   else if(!c.hours&&!(pd&&pd.segs.length))orario=c.row&&c.row.riposo_esplicito?'riposo':'—';
   else{orario=esc(c.text||'');
    const tl=timeline(pd?.segs||[],acts);
    dove=tl.length?tl.map(x=>x.act?`${span(x.a,x.b)} <span class="act">◆ ${esc(x.act)}</span>${x.rep?ANCHE:''}`:`${span(x.a,x.b)} <b>${esc(x.group)}</b>${x.moved?' <span class="mv" title="non è il reparto principale">↔</span>':''}`).join('<br>'):esc(p.group||'');
    const lost=acts.filter(x=>x.a==null);if(lost.length)dove+=(dove?'<br>':'')+lost.map(x=>'<span class="act">◆ '+esc(x.txt)+'</span>').join('<br>');}
   return `<tr><td><b>${DAY_LONG[i]}</b></td><td>${orario}</td><td>${dove}</td><td class="n">${c.hours?fh(c.hours):''}</td></tr>`;}).join('');
  return `<div class="${first?'':'pg'}" style="${first?'':'page-break-before:always'}"><div class="p98d"><b style="font-size:16px">${esc(p.name)}</b> · reparto principale ${esc(p.group||'—')} · contratto ${fh(p.contract)} h · settimana ${esc(wkLabel(S))}</div>
  <table class="p98t p98p"><thead><tr><th style="width:13%">Giorno</th><th style="width:22%">Orario</th><th>Cosa fa e dove, fascia per fascia (reparto o ◆ attività)</th><th class="n" style="width:8%">Ore</th></tr></thead><tbody>${rows}</tbody>
  <tfoot><tr><th colspan="3">Totale settimana<span style="font-weight:400;float:right">↔ = reparto diverso dal principale</span>${Math.abs(p.planned-p.due)>.05?` (dovute ${fh(p.due)} h)`:''}</th><th class="n">${fh(p.planned)}</th></tr></tfoot></table></div>`;};
 const title=ppl.length===1?'Orario di '+ppl[0].name:'Foglio per dipendente';
 return doc(title,'Settimana '+wkLabel(S),'<style>.p98p td{vertical-align:top;font-size:12px;padding:5px 6px}.p98p .mv{color:#b26a00;font-weight:700}.p98p .act{color:#5b2a86;font-weight:600}</style>'+ppl.map((p,i)=>sheet(p,i===0)).join(''));}
function stampaReparti(sel){const S=st()||{},dc=weekDocs(S);const days=DAYS.map((g,i)=>[g,i]).filter(([g])=>!sel||sel==='*'||g===sel);let html='',first=true;
 for(const [g,i] of days){const c=dc[g];const brk=first?'':' style="page-break-before:always"';first=false;
  if(!c){html+=`<div class="p98d"${brk}><b>${DAY_LONG[i]}</b> · chiuso</div>`;continue;}
  const hours=[];for(let h=Math.floor(c.open/60)*60;h<c.close;h+=60)hours.push(h);
  const grid=c.groups.filter(gr=>gr.kind!=='escluso').map(gr=>{const cells=hours.map(h=>{const sl=gr.slots.filter(x=>x.t>=h&&x.t<h+60);if(!sl.length)return '<td></td>';
    const hv=Math.min(...sl.map(x=>x.have)),mn=Math.max(...sl.map(x=>x.min));return `<td class="n ${mn&&hv<mn?'bad':''}">${hv}${mn?`<small>/${mn}</small>`:''}</td>`;}).join('');
   return `<tr><th>${esc(gr.label||gr.name)}</th>${cells}</tr>`;}).join('');
  const tot=hours.map(h=>{const sl=(c.total||[]).filter(x=>x.t>=h&&x.t<h+60);return `<td class="n"><b>${sl.length?Math.min(...sl.map(x=>x.have)):''}</b></td>`;}).join('');
  const lists=c.groups.filter(gr=>gr.kind!=='escluso').map(gr=>{const L=Object.entries(c.people).map(([n,pp])=>({n,segs:timeline(pp.segs,actsOf(S,(S.entries?.[g]||[]).find(r=>r?.dipendente===n))).filter(x=>!x.act&&x.group===gr.name),pp})).filter(x=>x.segs.length)
    .sort((x,y)=>x.segs[0].a-y.segs[0].a||x.n.localeCompare(y.n,'it'));
   return `<tr><th>${esc(gr.label||gr.name)}</th><td>${L.length?L.map(x=>`${esc(x.n)} <span class="t">${x.segs.map(s2=>span(s2.a,s2.b)).join(', ')}</span>${x.pp.native&&x.pp.native!==gr.name?` <small>(da ${esc(x.pp.native)})</small>`:''}`).join(' · '):'<small>nessuno</small>'}</td></tr>`;}).join('');
  const acts=[];for(const r of S.entries?.[g]||[]){if(!r?.dipendente)continue;for(const x of actsOf(S,r))acts.push(`${esc(r.dipendente)}: ${esc(x.txt)}${x.rep?ANCHE:''}`);}
  html+=`<div class="p98d"${brk}><b>${DAY_LONG[i]}</b> · apertura ${span(c.open,c.close)} · ogni cella = persone presenti nel reparto per tutta l’ora / minimo richiesto</div>
  <table class="p98t p98r"><thead><tr><th>Reparto</th>${hours.map(h=>`<th class="n">${hm(Math.max(h,c.open)).slice(0,2)}</th>`).join('')}</tr></thead><tbody>${grid}<tr class="tot"><th>Totale negozio</th>${tot}</tr></tbody></table>
  <table class="p98t p98l"><thead><tr><th style="width:14%">Reparto</th><th>Chi c’è e quando</th></tr></thead><tbody>${lists}</tbody></table>
  ${acts.length?`<p style="font-size:11px;margin:0 0 4mm"><b>In attività</b>: ${acts.join(' · ')}</p>`:''}`;}
 return doc(days.length===1?'Presenze per reparto · '+DAY_LONG[days[0][1]]:'Presenze per reparto','Settimana '+wkLabel(S),
  '<style>.p98r td small{color:#55697d;font-size:9px}.p98r tr.tot th,.p98r tr.tot td{background:#eef3f8}.p98l td{font-size:11px;line-height:1.5}.p98l .t{color:#1f4e8c;font-weight:600}.p98l small{color:#7a4a00}</style>'+html);}
root.stampaChiFaCosa98=stampaChiFaCosa;root.stampaPersona98=stampaPersona;root.stampaReparti98=stampaReparti;
root.stampaAttivita98=stampaAttivita;root.stampaCopertura98=stampaCopertura;
root.stampaDB=stampaAnagrafica;
root.apriMenuStampa=open;
root.GOPVStampe={open,chiFaCosa,chiFaCosaHtml,ITEMS:ITEMS.map(x=>({id:x[0],gruppo:x[1],titolo:x[2]}))};
if(!document.getElementById('p98-css')){const s=document.createElement('style');s.id='p98-css';s.textContent=`
dialog.p98{width:min(760px,94vw);max-height:88vh;overflow:auto;border:1px solid #c9d6e2;border-radius:12px;padding:18px 20px;color:#18324a;font:inherit}
dialog.p98::backdrop{background:rgba(20,35,50,.45)}
.p98-head{display:flex;align-items:center;justify-content:space-between}.p98-head h2{margin:0;font-size:1.25em}
.p98-sub{margin:6px 0 4px;color:#3d566e}.p98 h3{margin:14px 0 6px;font-size:.85em;text-transform:uppercase;letter-spacing:.04em;color:#56708a}
.p98-list{border:1px solid #dbe4ec;border-radius:10px;overflow:hidden}
.p98-row{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border-top:1px solid #e8eef3}.p98-row:first-child{border-top:0}
.p98-row:hover{background:#f5f9fc}.p98-txt{display:flex;flex-direction:column;min-width:0}.p98-txt small{color:#56708a}
.p98-ctl{display:flex;gap:8px;align-items:center;flex:none}.p98-ctl select{padding:5px 8px;border:1px solid #c9d6e2;border-radius:6px;max-width:220px}
.p98-foot{margin-top:12px}
/* finestra «Report calendario ferie» (index.html): stessi colori del programma */
#cal-print-overlay>div>div:first-child{background:#20364d!important}
#cal-print-overlay input[type=radio],#cal-print-overlay input[type=checkbox]{accent-color:#1f5fbf!important}`;document.head.appendChild(s);}
})(typeof window!=='undefined'?window:globalThis);
