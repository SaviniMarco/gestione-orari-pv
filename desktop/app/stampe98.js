/* Stampe (collaudo 11/12, T-270): una sola finestra «Stampa e PDF», chiara e coerente con l'interfaccia.
 * Prima: due pulsanti colorati per ogni voce (Stampa + PDF), con 9 colori diversi. Il pulsante PDF apriva comunque
 * la stessa anteprima di stampa (si sceglie «Salva come PDF»), quindi era un doppione.
 * Ora c'è una riga per ogni documento con un solo pulsante «Apri anteprima». Dall'anteprima si stampa o si salva il PDF.
 * 99.2.0 (D-422): tutti i fogli sono costruiti dai dati, mai copiando una schermata; aspetto unico (_printCSS in index.html).
 * Calendario ferie e presenze: stampe-persone.js. Elenco completo: docs/STAMPE.md. */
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
 ['settimana','Orario della settimana','Tutti i giorni','Un foglio per giorno, in un unico documento.',null,()=>stampaGiorni('*')],
 ['giorno','Orario della settimana','Un giorno','Chi lavora, da che ora a che ora, con la barra della giornata; assenti e riposi in fondo.','day',v=>stampaGiorni(v)],
 ['riepilogo','Orario della settimana','Riepilogo della settimana','Tutta la settimana in una tabella: orario di ogni persona giorno per giorno, ore, ore dovute e riposi.',null,()=>stampaRiepilogo()],
 ['attivita','Orario della settimana','Organizzazione delle attività','Per giorno: attività operative, chi le fa e in che orario.',null,()=>stampaAttivita()],
 ['copertura','Orario della settimana','Copertura per fascia','Per giorno e ora: minimo, presenti in vendita, in attività, obiettivo e reparti sotto il minimo.',null,()=>stampaCopertura()],
 ['persona','Orario della settimana','Foglio per dipendente','La settimana di ogni persona: orari, reparto fascia per fascia, attività e ore (un foglio a testa).','person-all',v=>stampaPersona(v)],
 ['reparto','Orario della settimana','Presenze per reparto','Per giorno: persone in ogni reparto ora per ora rispetto al minimo, chi c\u2019è e da quale reparto arriva.','day-all',v=>stampaReparti(v)],
 ['note','Orario della settimana','Note dei turni','Le note scritte nei turni della settimana.',null,()=>stampaNote()],
 ['prod','Orario della settimana','Produttività','Budget, ore e produttività €/h, giorno per giorno.',null,()=>stampaProduttivita()],
 ['cal','Persone','Calendario ferie e assenze','Periodo a scelta, tutto il negozio o una persona, tipi di assenza da includere.',null,()=>call('apriStampaCalendarioAvanzata')],
 ['caldip','Persone','Riepilogo assenze di una persona','Tutte le assenze dell’anno della persona scelta.','person',v=>stampaAssenzePersona(v)],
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
 return doc('Anagrafica dipendenti',ord.length+(ord.length===1?' persona':' persone'),
  `<table class="p98t"><thead><tr><th>Matricola</th><th>Cognome</th><th>Nome</th><th>Reparto</th><th class="n">Ore contratto</th><th class="n">Giorni/sett.</th><th class="n">Riposi min.</th><th>Orario</th><th>Note</th></tr></thead><tbody>${rows||'<tr><td colspan="9">Nessuna persona</td></tr>'}</tbody></table>`
  +(causali?`<div class="p98d"><b>Causali</b></div><table class="p98t"><thead><tr><th>Causale</th><th>Conta ore</th><th>Conta presidio</th><th>Tipo</th></tr></thead><tbody>${causali}</tbody></table>`:''));}
/* EV-29: organizzazione delle attività e copertura per fascia. Solo stampa: nessun codice attività nei flussi aziendali
 * (CSV Zucchetti invariato). Dati dalla settimana aperta, stesse fonti del controllo finale. */
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const PCSS='<style>.p98t th,.p98t td{border:1px solid #c3ccd6;padding:3px 5px}.p98t .n{text-align:right;font-variant-numeric:tabular-nums}.p98t .bad{color:#a3161b;font-weight:700}.p98t tfoot th,.p98t tfoot td{background:#f1f4f7;font-weight:700}.p98t tfoot{display:table-row-group}.p98d{font-size:13px;margin:3mm 0 2mm}</style>';
function doc(title,sub,inner){const S=st()||{},pv=String(S.nome_pv||'').trim();
 return call('_openWin',title,root._printToolbar(title)+PCSS+`<div class="ptitle">${esc(title)} <span class="psubtitle">${esc(sub)}</span>${pv?`<span class="pv">${esc(pv)}</span>`:''}</div>${inner}`);}
// Il motore scrive le chiavi nella nota con i simboli («🔐 CHIUSURA | 🔑 APERTURA»): sul foglio si legge «chiavi: chiusura, apertura».
const notaPulita=t=>{const k=[];const r=String(t||'').replace(/(?:🔐|🔑)\s*(CHIUSURA|APERTURA)/gu,(_,x)=>{k.push(x.toLowerCase());return '';}).split('|').map(x=>x.replace(/[\p{Extended_Pictographic}\uFE0F]/gu,'').trim()).filter(Boolean);return [k.length?'chiavi: '+k.reverse().join(', '):'',...r].filter(Boolean).join(' · ');};
const ore=h=>h?root.GOPVHours.hm(h):'';
const dataDi=(S,i)=>{const d=root.GOPVUI?.dayDate(S,i);return d?d.toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'';};
/* Un giorno / Tutti i giorni (99.2.0): una riga per persona in turno con la barra della giornata, una pagina per giorno.
 * Chi è assente o a riposo sta in fondo: prima ogni persona occupava una riga e chi era in ferie risultava «sotto» di 16 ore. */
function foglioGiorno(S,m,g,i,first){const tot=m.dayTotals[i],brk=first?'':' pg',tit=`<div class="p98d${brk}"><b style="font-size:16px">${DAY_LONG[i]}</b> ${esc(dataDi(S,i))}`;
 const L=m.people.map(p=>({p,c:p.days[g],s:root.GOPVHours.segments(p.days[g].row)})),on=L.filter(x=>x.s.length&&x.c.kind!=='abs');
 const ass=L.filter(x=>x.c.kind==='abs'),off=L.filter(x=>x.c.kind==='off');
 if(!on.length)return `${tit}${tot.closed?' · chiuso':''}</div><p>${tot.closed?'Negozio chiuso.':'Nessun turno in questo giorno.'}</p>`;
 const grp=[...new Set(m.people.map(p=>p.group))];on.sort((x,y)=>grp.indexOf(x.p.group)-grp.indexOf(y.p.group)||x.s[0].from-y.s[0].from||x.p.name.localeCompare(y.p.name,'it'));
 const da=Math.floor(Math.min(...on.map(x=>x.s[0].from))/60)*60,a=Math.ceil(Math.max(...on.map(x=>x.s.at(-1).to))/60)*60,pc=t=>((t-da)/(a-da)*100).toFixed(2);
 const hs=[];for(let t=da;t<a;t+=60)hs.push(t);const grid=`background-size:${(100/hs.length).toFixed(4)}% 100%`;
 const fit=on.length>33?'z3':on.length>22?'z2':on.length>16?'z1':'';
 const nota=x=>{const r=x.c.row||{},A=actsOf(S,r).map(t=>'◆ '+t.txt);return [x.c.kind==='mix'?String(r.causale||''):'',...A,notaPulita(r.note)].filter(Boolean).map(esc).join(' · ');};
 return `${tit} · ${tot.closed?'negozio chiuso':'apertura '+esc(tot.open)+'–'+esc(tot.close)} · ${on.length} in turno · ${ore(tot.hours)} ore</div>
 <table class="p98t p98g ${fit}"><thead><tr><th style="width:16%">Persona</th><th style="width:10%">Reparto</th><th style="width:15%">Orario</th><th class="n" style="width:5%">Ore</th><th class="b"><div class="hh">${hs.map(t=>`<span>${t/60}</span>`).join('')}</div></th><th style="width:23%">Attività e note</th></tr></thead><tbody>
 ${on.map((x,k)=>`<tr${k&&on[k-1].p.group!==x.p.group?' class="cg"':''}><td><b>${esc(x.p.name)}</b></td><td>${esc(x.p.group)}</td><td>${x.s.map(q=>span(q.from,q.to)).join(' &nbsp; ')}</td><td class="n">${ore(x.c.hours)}</td><td class="b"><div class="bar" style="${grid}">${x.s.map(q=>`<i style="left:${pc(q.from)}%;width:${((q.to-q.from)/(a-da)*100).toFixed(2)}%"></i>`).join('')}</div></td><td>${nota(x)}</td></tr>`).join('')}</tbody></table>
 ${ass.length?`<p class="p98f"><b>Assenti (${ass.length})</b>: ${ass.map(x=>`${esc(x.p.name)} (${esc(String(x.c.text||'assenza').toLowerCase())})`).join(' · ')}</p>`:''}${off.length?`<p class="p98f"><b>Senza turno (${off.length})</b>: ${off.map(x=>esc(x.p.name)).join(' · ')}</p>`:''}`;}
const GCSS='<style>.p98g td{vertical-align:middle}.p98g tr.cg td{border-top:1.5px solid #16202b}.p98g .b{padding:0}.p98g .hh{display:flex}.p98g .hh span{flex:1;padding-left:2px;font-weight:400;border-left:1px solid #c3ccd6}.p98g .bar{position:relative;height:15px;background-image:linear-gradient(90deg,#dbe1e7 1px,transparent 1px)}.p98g .bar i{position:absolute;top:3px;bottom:3px;background:#3c4f63;border-radius:2px}.p98g.z1{font-size:10.5px}.p98g.z2{font-size:10px}.p98g.z2 td,.p98g.z3 td{padding-top:1.5px;padding-bottom:1.5px}.p98g.z3{font-size:9px;line-height:1.2}.p98g.z3 .bar{height:11px}.p98f{margin:0 0 1.5mm}</style>';
function stampaGiorni(sel){const S=st()||{},W=root.GOPVWeek;if(!W)return;const m=W.model(S),L=DAYS.map((g,i)=>[g,i]).filter(([g])=>!sel||sel==='*'||g===sel);
 return doc(L.length===1?'Orario di '+DAY_LONG[L[0][1]].toLowerCase():'Orario giorno per giorno','Settimana '+wkLabel(S),GCSS+L.map(([g,i],k)=>foglioGiorno(S,m,g,i,k===0)).join(''));}
/* Riepilogo (99.2.0): prima copiava una vecchia schermata e segnava «meno di 2 riposi» a tutti, anche a chi ne aveva 2. */
function stampaRiepilogo(){const S=st()||{},W=root.GOPVWeek;if(!W)return;const m=W.model(S),grp=[...new Set(m.people.map(p=>p.group))],P=grp.flatMap(g=>m.people.filter(p=>p.group===g));
 const rip=p=>DAYS.filter(g=>p.days[g].kind==='off').length,min=p=>Number(S.turni_db?.[p.name]?.riposi_min??2);
 const cella=c=>c.kind==='off'?`<td class="r">${c.row?.riposo_esplicito?'riposo':'—'}</td>`:c.kind==='abs'?`<td class="a">${esc(String(c.text||'assenza').toLowerCase())}</td>`:`<td>${esc(c.text).replace(/ (?=\d)/g,'<br>')}</td>`;
 const T=m.dayTotals,html=`<table class="p98t p98s"><thead><tr><th style="width:15%">Persona</th>${DAYS.map((g,i)=>{const d=root.GOPVUI?.dayDate(S,i);return `<th>${g[0]+g.slice(1).toLowerCase()}${d?' '+d.getDate():''}</th>`;}).join('')}<th class="n">Ore</th><th class="n">Dovute</th><th class="n">Diff.</th><th class="n">Riposi</th></tr></thead><tbody>
 ${P.map((p,k)=>{const d=p.delta,r=rip(p),bad=p.planned>0&&r<min(p);return `${!k||P[k-1].group!==p.group?`<tr class="grp-hdr"><td colspan="12">${esc(p.group)}</td></tr>`:''}<tr><td><b>${esc(p.name)}</b></td>${DAYS.map(g=>cella(p.days[g])).join('')}<td class="n"><b>${ore(p.planned)||'0:00'}</b></td><td class="n">${ore(p.due)||'0:00'}</td><td class="n ${Math.abs(d)>.05?'bad':''}">${Math.abs(d)>.05?root.GOPVHours.hmSgn(d):''}</td><td class="n ${bad?'bad':''}">${r}${bad?` (min. ${min(p)})`:''}</td></tr>`;}).join('')}</tbody>
 <tfoot><tr><th>In turno</th>${T.map(t=>`<td>${t.closed?'chiuso':t.people}</td>`).join('')}<td colspan="4"></td></tr><tr><th>Ore</th>${T.map(t=>`<td>${ore(t.hours)||'—'}</td>`).join('')}<td class="n">${ore(m.planned)||'0:00'}</td><td class="n">${ore(m.due)||'0:00'}</td><td class="n">${Math.abs(m.planned-m.due)>.05?root.GOPVHours.hmSgn(m.planned-m.due):''}</td><td></td></tr></tfoot></table>`;
 return doc('Riepilogo della settimana','Settimana '+wkLabel(S),'<style>.p98s{font-size:10px;line-height:1.2}.p98s td{padding:2px 5px;vertical-align:middle}.p98s .r{color:#8794a0}.p98s .a{font-style:italic;color:#55636f}.p98s tr.grp-hdr{break-after:avoid}</style>'+html);}
function stampaNote(){const S=st()||{},W=root.GOPVWeek;if(!W)return;const m=W.model(S);
 const R=DAYS.flatMap((g,i)=>m.people.map(p=>({i,g,p,n:notaPulita(p.days[g].row?.note)})).filter(x=>x.n));
 return doc('Note dei turni','Settimana '+wkLabel(S),R.length?`<table class="p98t"><thead><tr><th style="width:18%">Giorno</th><th style="width:20%">Persona</th><th style="width:18%">Orario</th><th>Nota</th></tr></thead><tbody>${R.map((x,k)=>`<tr${k&&R[k-1].i!==x.i?' style="border-top:1.5px solid #16202b"':''}><td>${k&&R[k-1].i===x.i?'':`<b>${DAY_LONG[x.i]}</b> ${root.GOPVUI?.dayDate(S,x.i)?.getDate()||''}`}</td><td>${esc(x.p.name)}</td><td>${esc(x.p.days[x.g].text||'—')}</td><td>${esc(x.n)}</td></tr>`).join('')}</tbody></table>`:'<p>Nessuna nota scritta nei turni di questa settimana.</p>');}
function stampaProduttivita(){const S=st()||{},W=root.GOPVWeek,F=root.GOPVProduttivita;if(!W||!F)return;const m=W.model(S),f=F.weekFigures(S,m),H=root.GOPVHours.hm,U=root.GOPVUI;
 const e=v=>v?U.fmt(v)+' €':'—',r=v=>v?U.fmt(v,1):'—',ob=f.obT>0,inc=m.due-m.planned>.25;
 const kp=[['Ricavi a budget',e(f.sales)],['Ore disponibili a budget',f.avail?H(f.avail):'—'],['Ore pianificate',H(m.planned)],['Ore dovute',H(m.due)],['€/h a budget',r(f.target)],['€/h pianificati',r(f.plan)]].concat(f.cons?[['Ricavi consuntivi',e(f.cons)],['€/h consuntivi',r(f.prodC)]]:[]);
 const html=`<div class="p98k">${kp.map(([l,v])=>`<div><small>${l}</small><b>${v}</b></div>`).join('')}</div>${inc?`<p><b>Orario incompleto</b>: mancano ${H(m.due-m.planned)} ore alle dovute, i €/h pianificati sono provvisori.</p>`:''}
 <table class="p98t"><thead><tr><th>Giorno</th><th class="n">Persone</th><th class="n">Ricavi budget</th><th class="n">Ricavi consuntivi</th><th class="n">Ore budget</th><th class="n">Ore pianificate</th><th class="n">Differenza</th><th class="n">€/h budget</th><th class="n">€/h pianificati</th><th class="n">€/h consuntivi</th><th class="n">Ferie e permessi</th><th class="n">Malattia e altre assenze</th></tr></thead><tbody>
 ${f.rows.map(x=>`<tr><td><b>${DAY_LONG[x.i]}</b>${x.t.closed?' (chiuso)':''}</td><td class="n">${x.t.people||'—'}</td><td class="n">${e(x.rs)}</td><td class="n">${e(x.rc)}</td><td class="n">${ob?H(x.ob):'—'}</td><td class="n">${H(x.t.hours)}</td><td class="n">${ob?root.GOPVHours.hmSgn(x.t.hours-x.ob):'—'}</td><td class="n">${r(x.pb)}</td><td class="n">${r(x.pp)}</td><td class="n">${r(x.pc)}</td><td class="n">${ore(x.ab.fp)||'—'}</td><td class="n">${ore(x.ab.nr)||'—'}</td></tr>`).join('')}</tbody>
 <tfoot><tr><th>Settimana</th><td></td><td class="n">${e(f.sales)}</td><td class="n">${e(f.cons)}</td><td class="n">${ob?H(f.obT):'—'}</td><td class="n">${H(m.planned)}</td><td class="n">${ob?root.GOPVHours.hmSgn(m.planned-f.obT):'—'}</td><td class="n">${r(f.target)}</td><td class="n">${r(f.plan)}</td><td class="n">${r(f.prodC)}</td><td class="n">${ore(f.tot.fp)||'—'}</td><td class="n">${ore(f.tot.nr)||'—'}</td></tr></tfoot></table>
 <p class="p98d" style="font-size:11px">€/h = ricavi ÷ ore. A budget: ricavi budget ÷ ore budget. Pianificati: ricavi budget ÷ ore in griglia. Consuntivi: ricavi consuntivi ÷ ore in griglia dei giorni con consuntivo.</p>`;
 return doc('Produttività','Settimana '+wkLabel(S),'<style>.p98k{display:flex;flex-wrap:wrap;gap:0;border:1px solid #c3ccd6;margin:0 0 5mm}.p98k div{flex:1 1 120px;padding:7px 10px;border-right:1px solid #c3ccd6}.p98k div:last-child{border-right:0}.p98k small{display:block;color:#55636f;font-size:10px}.p98k b{font-size:17px}</style>'+html);}
/** Assenze dell'anno di una persona, mese per mese (dal calendario annuale delle ferie). */
function stampaAssenzePersona(nome){const S=st()||{},t=S.turni_db?.[nome];if(!t)return;const q=typeof root._calOreGiorno==='function'?root._calOreGiorno(nome):8,MESI=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
 const anni=Object.keys(S.ferie_annuali||{}).filter(a=>Object.values(S.ferie_annuali[a]?.[nome]||{}).some(x=>x?.tipo)).sort().reverse();
 const html=anni.map(anno=>{const cache=new Map(),M=MESI.map((_,i)=>{const mm=anno+'-'+String(i+1).padStart(2,'0'),t=root.GOPVAssenze.totali(S,nome,mm+'-01',mm+'-31',cache);return {n:t.giorni,h:t.ore,ferie:t.ferie,perm:t.permesso,mal:t.malattia,altro:t.altro};});// D-437
  const tot=M.reduce((a,r)=>{for(const k in r)a[k]=(a[k]||0)+r[k];return a;},{}),K=['h','ferie','perm','mal','altro'],cel=r=>`<td class="n">${r.n}</td>${K.map(k=>`<td class="n">${ore(r[k])||'—'}</td>`).join('')}`;
  return `<div class="p98d"><b>${esc(anno)}</b></div><table class="p98t"><thead><tr><th>Mese</th><th class="n">Giorni interi</th><th class="n">Ore totali</th><th class="n">Ferie</th><th class="n">Permessi</th><th class="n">Malattia</th><th class="n">Altre assenze</th></tr></thead><tbody>${M.map((r,i)=>r.n||r.h?`<tr><td>${MESI[i]}</td>${cel(r)}</tr>`:'').join('')}</tbody><tfoot><tr><th>Totale</th>${cel(tot)}</tr></tfoot></table>`;}).join('');
 return doc('Assenze di '+nome,`contratto ${root.GOPVHours.hm(Number(t.fte)||0)} ore a settimana · un giorno di assenza = ${root.GOPVHours.hm(q)} ore`,html||'<p>Nessuna assenza registrata nel calendario.</p>');}
function stampaAttivita(){const S=st()||{},R=root.GOPVRisorse;const wk=document.getElementById('wklbl')?.textContent||S.week_start||'';
 let html='';
 DAYS.forEach((g,i)=>{const L=[];for(const r of S.entries?.[g]||[]){if(!r?.dipendente)continue;for(const x of (R?R.rowActivities(r):(r.attivita||[]))){const d=R?.byId?.(S,x.id);
   L.push({nome:d?.nome||x.id,da:typeof x.a==='number'?hm(x.a):x.da,a:typeof x.b==='number'?hm(x.b):x.a,chi:r.dipendente,vendita:d?.presidio_vendita?'sì':'no'});}}
  if(!L.length)return;L.sort((x,y)=>x.nome.localeCompare(y.nome,'it')||String(x.da).localeCompare(String(y.da)));
  html+=`<div class="p98d"><b>${DAY_LONG[i]}</b></div><table class="p98t"><thead><tr><th>Attività</th><th>Dalle</th><th>Alle</th><th>Chi</th><th>Conta nel presidio vendita</th></tr></thead><tbody>${L.map(x=>`<tr><td>${esc(x.nome)}</td><td>${esc(x.da)}</td><td>${esc(x.a)}</td><td>${esc(x.chi)}</td><td>${x.vendita}</td></tr>`).join('')}</tbody></table>`;});
 return doc('Organizzazione delle attività','Settimana '+wk,html||'<p>Nessuna attività operativa assegnata nei turni di questa settimana.</p>');}
// Una sola tabella ore × giorni (99.2.0; prima sette tabelle su quattro pagine).
function stampaCopertura(){const S=st()||{},A=root.GOPVWeekAudit;if(!A)return;const au=A.forState(S),C=DAYS.map(g=>{try{return au.coverage(g);}catch(_){return null;}}),on=C.filter(Boolean);
 if(!on.length)return doc('Copertura per fascia','Settimana '+wkLabel(S),'<p>Negozio chiuso tutta la settimana.</p>');
 const hs=[];for(let h=Math.floor(Math.min(...on.map(c=>c.open))/60)*60;h<Math.max(...on.map(c=>c.close));h+=60)hs.push(h);let conOb=false,conAt=false;
 const cella=(c,h)=>{const sl=c?c.slots.filter(s=>s.t>=h&&s.t<h+60):[];if(!sl.length)return '<td class="x"></td>';
  const mn=Math.max(...sl.map(s=>s.required)),hv=Math.min(...sl.map(s=>s.have)),act=Math.max(...sl.map(s=>s.in_attivita||0)),tg=sl.map(s=>s.target).filter(v=>v!=null);
  const deps=[...new Set(sl.flatMap(s=>Object.entries(s.groups||{}).filter(([,v])=>v.have<v.required).map(([k])=>k)))];if(tg.length)conOb=true;if(act)conAt=true;
  return `<td><span class="${hv<mn?'bad':''}"><b>${hv}</b> / ${mn}</span>${tg.length?` <small>ob. ${Math.max(...tg)}</small>`:''}${act?` <small>◆ ${act}</small>`:''}${deps.length?`<div class="bad">${esc(deps.join(', '))}</div>`:''}</td>`;};
 const body=hs.map(h=>`<tr><th>${hm(h)}–${hm(h+60)}</th>${C.map(c=>cella(c,h)).join('')}</tr>`).join('');
 return doc('Copertura per fascia','Settimana '+wkLabel(S),`<style>.p98v td{width:12.5%}.p98v .x{background:#f1f4f7}.p98v small{color:#55636f}</style><table class="p98t p98v"><thead><tr><th>Ora</th>${DAYS.map((g,i)=>`<th>${DAY_LONG[i]}<br><span style="font-weight:400">${C[i]?hm(C[i].open)+'–'+hm(C[i].close):'chiuso'}</span></th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
 <p>Ogni cella: <b>presenti in vendita / minimo del negozio</b>, nel momento più scoperto dell’ora.${conOb?' «ob.» = obiettivo della fascia.':''}${conAt?' «◆» = persone in quel momento in un’attività.':''} In rosso i valori sotto il minimo e i <b>reparti sotto il minimo</b>.</p>`);}
/* Ciclo 2 (16/12, richiesta Marco): «cosa deve fare e quando» per dipendente e per reparto. Solo stampa, nessun dato nuovo:
 * orari = GOPVWeek.model (come la griglia), reparto per fascia = GOPVWeekAudit.deptCoverage (come «Presidio per reparto»),
 * attività = GOPVRisorse.rowActivities (come il controllo finale). */
const fh=h=>root.GOPVHours.hm(h);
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
 return {righe,assenti,chiuso:!dc,dc};}
/** D-445: chi è in ogni reparto, con i nomi, una riga per ogni cambio. */
function chiCeHtml(d,cls){const h=d?.dc?root.GOPVZone445?.chiCeHtml(d.dc,cls):'';return h?`<h3 class="z445h">Chi è in ogni reparto</h3>${h}`:'';}
function chiFaCosaHtml(d,cls){if(!d.righe.length)return '<p class="u-empty">Nessun turno in questo giorno.</p>';
 // un orario leggibile ha poche fasce a persona: con molte, le fasce scorrono sulla stessa riga e lo si dice (non si nasconde)
 const ln=a=>a.join(a.length>4?' · ':'<br>')||'—',cambi=r=>r.reparti.filter((x,i,L)=>i&&x.group!==L[i-1].group).length,tanti=d.righe.filter(r=>cambi(r)>4);
 const avviso=tanti.length?`<p class="chi-av" role="note"><b>${tanti.length} ${tanti.length===1?'persona cambia':'persone cambiano'} reparto più di 4 volte</b> (es. ${esc(tanti[0].name)}: ${cambi(tanti[0])} cambi). Un elenco così non è applicabile in negozio: sistema i reparti o ricalcola la settimana prima di stampare.</p>`:'';
 return `${avviso}<table class="${cls}" data-chi="1"><thead><tr><th>Persona</th><th>Turno</th><th>Reparto</th><th>Attività</th><th class="n">Ore</th></tr></thead><tbody>${d.righe.map(r=>`<tr data-key="${esc('chi|'+r.name)}"><td><b>${esc(r.name)}</b></td><td>${ln(r.turno.map(([a,b])=>span(a,b)))}</td><td>${ln(r.reparti.map(x=>`${span(x.a,x.b)} <b>${esc(x.group||'da assegnare')}</b>${x.moved?' <span class="mv" title="non è il reparto principale">↔</span>':''}`))}</td><td>${ln([...r.attivita.map(x=>`${span(x.a,x.b)} <span class="act">◆ ${esc(x.act)}</span>${x.rep?ANCHE:''}`),...r.senzaOra.map(x=>`<span class="act">◆ ${esc(x)}</span>`)])}</td><td class="n">${fh(r.ore)}</td></tr>`).join('')}</tbody></table>
 <p class="u-note" style="font-size:11px">↔ = reparto diverso dal principale. Durante un’attività la persona non è in reparto, salvo dove è scritto «conta anche nel reparto».</p>${d.assenti.length?`<p style="font-size:11px"><b>Assenti</b>: ${d.assenti.map(x=>esc(x.name)+' ('+esc(x.text)+')').join(' · ')}</p>`:''}`;}
function stampaChiFaCosa(sel){const S=st()||{};if(!root.GOPVWeek)return;const days=DAYS.map((g,i)=>[g,i]).filter(([g])=>!sel||sel==='*'||g===sel);let html='',first=true;
 for(const [g,i] of days){const d=chiFaCosa(S,g);if(d.chiuso&&!d.righe.length&&days.length>1)continue;
  html+=`<div class="p98d"${first?'':' style="page-break-before:always"'}><b style="font-size:15px">${DAY_LONG[i]}</b> · ${d.righe.length} ${d.righe.length===1?'persona':'persone'} in turno</div>${chiFaCosaHtml(d,'p98t p98c')}${chiCeHtml(d,'p98t p98c')}`;first=false;}
 return doc(days.length===1?'Chi fa cosa · '+DAY_LONG[days[0][1]]:'Chi fa cosa','Settimana '+wkLabel(S),'<style>.p98c td{font-size:10.5px;line-height:1.3;padding:2px 5px}.p98c td:nth-child(-n+2){white-space:nowrap}.p98c tr{break-inside:avoid}.p98c .mv{color:#b26a00;font-weight:700}.chi-av{font-size:11px;color:#8a4b00}.p98c .act{color:#5b2a86;font-weight:600}</style>'+(html||'<p>Nessun turno nella settimana.</p>'));}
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
root.stampaDB=stampaAnagrafica;root.stampaSingoloGiorno=stampaGiorni;root.stampaSettimana=()=>stampaGiorni('*');root.stampaRiepilogo=stampaRiepilogo;root.stampaNoteTab=stampaNote;root.stampaProd=stampaProduttivita;root.stampaCalendarioDipendente=stampaAssenzePersona;
root.apriMenuStampa=open;
root.GOPVStampe={open,doc,chiFaCosa,chiFaCosaHtml,chiCeHtml,ITEMS:ITEMS.map(x=>({id:x[0],gruppo:x[1],titolo:x[2]}))};
if(!document.getElementById('p98-css')){const s=document.createElement('style');s.id='p98-css';s.textContent=`
dialog.p98{margin:auto;width:min(760px,94vw);max-height:88vh;overflow:auto;border:1px solid #c9d6e2;border-radius:12px;padding:18px 20px;color:#18324a;font:inherit}
dialog.p98::backdrop{background:rgba(20,35,50,.45)}
.p98-head{display:flex;align-items:center;justify-content:space-between}.p98-head h2{margin:0;font-size:1.25em}
.p98-sub{margin:6px 0 4px;color:#3d566e}.p98 h3{margin:14px 0 6px;font-size:.85em;text-transform:uppercase;letter-spacing:.04em;color:#56708a}
.p98-list{border:1px solid #dbe4ec;border-radius:10px;overflow:hidden}
.p98-row{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border-top:1px solid #e8eef3}.p98-row:first-child{border-top:0}
.p98-row:hover{background:#f5f9fc}.p98-txt{display:flex;flex-direction:column;min-width:0}.p98-txt small{color:#56708a}
.p98-ctl{display:flex;gap:8px;align-items:center;flex:none}.p98-ctl select{padding:5px 8px;border:1px solid #c9d6e2;border-radius:6px;max-width:220px}
.p98-foot{margin-top:12px}
.p98f{width:min(560px,94vw)!important}.p98f .p98-g{display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:10px;margin:12px 0}.p98f .p98-g label{display:flex;flex-direction:column;gap:4px;font-size:.9em;color:#3d566e}
.p98f input[type=date],.p98f select{padding:7px 8px;border:1px solid #c9d6e2;border-radius:6px;font:inherit;color:#18324a;min-width:0}
.p98f fieldset{border:1px solid #dbe4ec;border-radius:10px;padding:8px 12px 10px;margin:0 0 10px;display:flex;flex-wrap:wrap;gap:6px 16px}.p98f legend{font-size:.85em;color:#56708a;padding:0 4px}
.p98f .p98-c{display:inline-flex;gap:6px;align-items:center}.p98f input[type=checkbox]{accent-color:#1f5fbf}.p98-err{color:#a3161b;min-height:1.2em;margin:4px 0}.p98-act{display:flex;justify-content:flex-end}`;document.head.appendChild(s);}
})(typeof window!=='undefined'?window:globalThis);
