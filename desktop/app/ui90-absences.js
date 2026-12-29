/* Ferie e assenze (UI 90): calendario mensile persone × giorni, inserimento rapido, approvazioni.
 * Fonte dei dati: D.ferie_annuali (calendario annuale). Il salvataggio usa la funzione esistente v73SaveCalendarEvent
 * (stesse regole: permessi a ore, indisponibilità, normalizzazione, sicurezza pianificazione).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt}=U;
let ctx=null;
const TYPES=[['ferie','Ferie','F'],['permesso','Permesso (giornata)','P'],['permesso_ore','Permesso a ore','Ph'],['ferie_ore','Ferie a ore','Fh'],['malattia','Malattia','M'],['formazione','Formazione','Fo'],['congedo','Congedo','C'],['maternita','Maternità','Ma'],['assenza','Assenza non retribuita','A'],['aspettativa','Aspettativa','As'],['festivita','Festività','Fe'],['indisp_giornata','Non disponibile (giornata)','ND'],['indisp_oraria','Non disponibile (fascia oraria)','Nh'],['vincolo_pianif','Vincolo di pianificazione','V'],['evita_giornata','Da evitare se possibile (giornata)','Ev'],['evita_oraria','Da evitare se possibile (fascia oraria)','Ev']];
// D-408: «da evitare» non è un'assenza: sta in turni_db[nome].da_evitare (indisp390.js), qui si inserisce e si vede.
const EVITA=t=>/^evita_/.test(String(t||'')),IFX=()=>root.GOPVIndispFisse;
const PARTIAL=new Set(['permesso_ore','ferie_ore','permesso_parziale','indisp_oraria','vincolo_pianif','evita_oraria']);
const label=t=>TYPES.find(x=>x[0]===String(t).toLowerCase())?.[1]||String(t||'');
const code=t=>TYPES.find(x=>x[0]===String(t).toLowerCase())?.[2]||String(t||'?').slice(0,2);
// D-391: maternità = evento «congedo» con sottotipo (stesse regole di ore e di calcolo, nome, sigla e codice Zucchetti propri)
const tk=e=>e?.sottotipo==='ferie'?'ferie_ore':String(e?.sottotipo||e?.tipo||'');// D-437: ferie a ore = permesso_ore con sottotipo
const SOTTO={maternita:['congedo','maternita'],ferie_ore:['permesso_ore','ferie']};
const cls=t=>String(t||'').toLowerCase().replace(/[^a-z_]/g,'');
const pad=n=>String(n).padStart(2,'0');
const key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const status=e=>root.GOPVWeekAudit?.normalizePermitStatus?root.GOPVWeekAudit.normalizePermitStatus(e?.stato||'approvato'):String(e?.stato||'approvato');
const names=D=>{const s=new Set(),o=[];for(const n of [...(D._dipOrdine||[]),...Object.keys(D.turni_db||{})])if(D.turni_db?.[n]&&!s.has(n)){s.add(n);o.push(n);}return o;};
const ev=(D,n,k)=>D.ferie_annuali?.[k.slice(0,4)]?.[n]?.[k]||null;

function month(c,D){if(!c.month){const d=D.week_start?new Date(D.week_start+'T12:00:00'):new Date();c.month=d.getFullYear()+'-'+pad(d.getMonth()+1);}
 const [y,m]=c.month.split('-').map(Number);const days=new Date(y,m,0).getDate();return {y,m,days:Array.from({length:days},(_,i)=>new Date(y,m-1,i+1,12))};}
function weekKeys(D){if(!D.week_start)return new Set();const s=new Date(D.week_start+'T12:00:00');return new Set(Array.from({length:7},(_,i)=>{const d=new Date(s);d.setDate(d.getDate()+i);return key(d);}));}
function pending(D){const out=[];for(const [y,byName] of Object.entries(D.ferie_annuali||{}))for(const [n,days] of Object.entries(byName||{}))for(const [k,e] of Object.entries(days||{}))if(e&&typeof e==='object'&&status(e)==='da_approvare'&&D.turni_db?.[n])out.push({n,k,e});return out.sort((a,b)=>a.k.localeCompare(b.k));}

function form(D,c){const f=c.form||{};const n=names(D);const t=f.tipo||'ferie',part=PARTIAL.has(t);
 return `<div class="u-card" data-key="form"><h2>${f.edit?'Modifica assenza':'Nuova assenza'}</h2>
 <div class="u-form">
  <label class="u-field"><span>Persona</span><select data-ff="dipendente">${n.map(x=>`<option ${x===f.dipendente?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
  <label class="u-field"><span>Tipo</span><select data-ff="tipo">${TYPES.map(([k,l])=>`<option value="${k}" ${k===t?'selected':''}>${l}</option>`).join('')}</select></label>
  <label class="u-field"><span>Dal</span><input type="date" data-ff="data_dal" value="${esc(f.data_dal||'')}"></label>
  <label class="u-field"><span>Al</span><input type="date" data-ff="data_al" value="${esc(f.data_al||f.data_dal||'')}"></label>
  ${part?`<label class="u-field"><span>Dalle</span><input type="text" data-ff="dalle" placeholder="09:00" value="${esc(f.dalle||'')}"></label><label class="u-field"><span>Alle</span><input type="text" data-ff="alle" placeholder="13:00" value="${esc(f.alle||'')}"></label>`:''}
  ${EVITA(t)?'':`<label class="u-field"><span>Stato</span><select data-ff="stato"><option value="approvato" ${f.stato!=='da_approvare'?'selected':''}>Approvata</option><option value="da_approvare" ${f.stato==='da_approvare'?'selected':''}>In attesa di approvazione</option></select></label>`}
  <label class="u-field" style="grid-column:1/-1"><span>Note</span><input type="text" data-ff="note" value="${esc(f.note||'')}"></label></div>
 <div class="u-err" id="u-abs-err" role="alert">${esc(c.err||'')}</div>
 <div class="u-chips" style="justify-content:flex-end"><button class="ds-btn sec" data-u="cancel">Annulla</button>${root.GOPVFerie&&SIMT.has(t)?'<button class="ds-btn sec" data-u="simula" title="Che cosa succede alle settimane toccate, senza salvare">Simula prima di salvare</button>':''}<button class="ds-btn" data-u="save">Salva assenza</button></div>
 ${c.sim?simHtml(c.sim):''}
 <p class="u-note">Ferie, permessi e malattie riducono le ore dovute e bloccano la persona nel calcolo Colab. Indisponibilità e vincoli bloccano solo la fascia o la giornata. «Da evitare se possibile» non blocca: Colab la rispetta se la copertura lo permette.</p></div>`;}

// EV-19: ferie predittive (ferie100.js). Solo lettura: nessuna modifica ai dati, nessuna approvazione automatica.
const SIMT=new Set(['ferie','permesso','malattia','formazione','congedo','maternita','assenza','aspettativa']);
const ESC={verde:['ok','sostenibile'],giallo:['warn','al limite'],rosso:['bad','non sostenibile']};
const wl=w=>{const d=new Date(w+'T12:00:00');return d.toLocaleDateString('it-IT',{day:'numeric',month:'short'});};
function simHtml(sim){if(!sim)return '';const [c,l]=ESC[sim.esito];
 return `<div class="u-sim" data-key="sim"><h3>Se la approvi <span class="u-chip ${c}">${l}</span></h3>
 <table class="u-tab"><tr><th>Settimana</th><th>Prima</th><th>Dopo</th><th title="ore contrattuali disponibili / ore minime">Ore disp. / min.</th></tr>${sim.settimane.map(r=>`<tr><td>dal ${esc(wl(r.week))}</td><td><span class="u-chip ${ESC[r.prima.esito][0]}">${ESC[r.prima.esito][1]}</span></td><td><span class="u-chip ${ESC[r.dopo.esito][0]}">${ESC[r.dopo.esito][1]}</span></td><td>${U.ore(r.dopo.ore_disponibili)} / ${U.ore(r.dopo.ore_minime)}${r.dopo.ore_attivita?` <small>(di cui attività ${fmt(r.dopo.ore_attivita,0)})</small>`:''}</td></tr>`).join('')}</table>
 ${sim.nuovi_problemi.length?`<ul class="u-list">${sim.nuovi_problemi.slice(0,6).map(p=>`<li>${p.variazione==='aggravato'?'<b>Peggiora:</b> ':p.variazione==='nuovo'?'<b>Nuovo:</b> ':''}${esc(p.msg)}${p.livello==='avviso'?' <small>(rischio: regola preferenziale o controllo incompleto)</small>':''}</li>`).join('')}</ul>`:'<p class="u-note">Nessun problema nuovo rispetto a oggi.</p>'}
 ${sim.alternative.length?`<p class="u-note"><b>Periodi alternativi</b> con lo stesso numero di giorni: ${sim.alternative.map(x=>`${esc(wl(x.dal))}–${esc(wl(x.al))} <span class="u-chip ${ESC[x.esito][0]}">${ESC[x.esito][1]}</span>`).join(' · ')}</p>`:''}
 ${(sim.turno_in_griglia||[]).length?`<p class="u-note">Orario in griglia: ${sim.turno_in_griglia.map(t=>`${esc(wl(t.data))} ${U.ore(t.nel_turno_min/60)} h dentro il turno di ${U.ore(t.turno_min/60)} h`).join(' · ')}.</p>`:''}
 <p class="u-note">Stima preliminare su persone in servizio quel giorno (contratto valido), presidio minimo fascia per fascia, chiavi (anche al primo ingresso per le attività), cassa, attività obbligatorie su tutta la loro durata (anche nei giorni chiusi al pubblico), regole disattivate escluse e ore della settimana (un permesso a ore scala solo le sue ore), anche senza orario. Non è la verifica completa dell'orario: quella la fanno «Prepara la settimana» e il controllo finale. La decisione resta tua: niente viene approvato o cambiato da solo.</p></div>`;}
// D-448: il calendario si apre subito; le 8 settimane si calcolano una alla volta dopo il disegno e solo se i dati sono cambiati.
let sus={sig:null,L:null,run:0};
function sustainHtml(D){const F=root.GOPVFerie;if(!F)return '';const from=D.week_start||key(new Date()),w0=F.monday(from),wk=i=>{const d=new Date(w0+'T12:00:00');d.setDate(d.getDate()+7*i);return key(d);};
 const s=(root.GOPV94Prepare?.dataSig?.(D)||JSON.stringify(D))+from;if(sus.sig===s&&sus.L)return susBox(sus.L);
 if(sus.sig!==s){const run=sus.run+1,L=[];sus={sig:s,L:null,run};
  const step=()=>{if(sus.run!==run)return;try{L.push(F.weekCheck(D,wk(L.length),null));}catch(_){L.length=0;sus.L=[];}
   if(sus.L===null&&L.length<8)return setTimeout(step,0);if(L.length)sus.L=L;
   const el=document.querySelector('.ui90 .u-sus');if(el)el.outerHTML=susBox(sus.L);};
  setTimeout(step,30);}
 return `<div class="u-sus" data-key="sus" data-attesa="1"><b>Prossime 8 settimane</b> ${Array.from({length:8},(_,i)=>`<span class="u-chip">${esc(wl(wk(i)))}</span>`).join(' ')} <small class="u-muted">verifica in corso…</small></div>`;}
function susBox(L){if(!L.length)return '';
 return `<div class="u-sus" data-key="sus" aria-label="Sostenibilità delle prossime 8 settimane"><b>Prossime 8 settimane</b> ${L.map(w=>`<span class="u-chip ${ESC[w.esito][0]}" title="${esc(w.problemi.map(p=>p.msg).join('\n')||`${U.ore(w.ore_disponibili)} ore disponibili contro ${U.ore(w.ore_minime)} minime`)}">${esc(wl(w.week))}</span>`).join(' ')}</div>`;}

function evitaDetail(D,s){const x=IFX()?.evitaOn(D,s.n,s.k);if(!x)return '';
 return `<div class="u-card" data-key="det" data-ux408="evita"><h2>${esc(s.n)} · ${new Date(s.k+'T12:00:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})}</h2>
 <div class="u-kv"><span>Tipo</span><b><span class="ev evita" style="padding:0 6px;border-radius:3px">Da evitare se possibile</span></b><span>Quando</span><b>${x.giornata?'tutto il giorno':esc(x.fasce.map(f=>f.dal+'–'+f.al).join(', '))}</b>${x.note?`<span>Note</span><b>${esc(x.note)}</b>`:''}</div>
 <p class="u-note">Non è un’assenza: non toglie ore e non blocca. Colab evita di metterla in turno se la copertura lo permette, altrimenti Verifica lo segnala come avviso.</p>
 <div class="u-chips" style="margin-top:10px">${x.data?`<button class="ds-btn sec" data-u="rmevita" data-k="${esc(s.n+'|'+s.k)}">Togli questo giorno</button>`:'<span class="u-muted">Regola fissa della scheda dipendente (Disponibilità): si toglie da lì.</span>'}<button class="ds-btn link" data-u="new">Inserisci un’assenza in questo giorno</button></div></div>`;}
function detail(D,c){const s=c.cell;if(!s)return '';const e=ev(D,s.n,s.k);if(!e)return evitaDetail(D,s);const st=status(e);
 return `<div class="u-card" data-key="det"><h2>${esc(s.n)} · ${new Date(s.k+'T12:00:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'})}</h2>
 <div class="u-kv"><span>Tipo</span><b><span class="ev ${cls(tk(e))}" style="padding:0 6px;border-radius:3px">${esc(label(tk(e)))}</span></b><span>Ore</span><b data-abs-vale>${esc(vale(D,s.n,s.k)||'0 h')}${(e.fasce_orarie||[]).length?' · '+esc(e.fasce_orarie.map(f=>f.dal+'–'+f.al).join(', ')):e.fascia_dal?` · ${esc(e.fascia_dal)}–${esc(e.fascia_al)}`:''}</b><span>Stato</span><b class="${st==='da_approvare'?'warn':st==='respinto'?'bad':'ok'}">${st==='da_approvare'?'in attesa':st}</b>${e.note?`<span>Note</span><b>${esc(e.note)}</b>`:''}</div>
 ${st==='da_approvare'&&root.GOPVFerie?(()=>{try{const r=root.GOPVFerie.pendingRequest(D,s.n,s.k);return r?`<p class="u-note">Richiesta dal ${esc(r.dal)} al ${esc(r.al)}.</p>`+simHtml(root.GOPVFerie.simulate(D,r)):'';}catch(e){return '';}})():''}
 ${e.source===root.GOPVIndispFisse?.SRC?`<p class="u-note">Indisponibilità fissa della scheda dipendente (Disponibilità). Eliminandola togli solo questo giorno.</p>`:''}
 ${e.source===root.GOPVFissi?.SRC?'<p class="u-note">Messe dal programma: il negozio quel giorno ha un orario diverso e il turno fisso è più corto. Se le elimini il turno resta adattato e le ore vanno recuperate a mano.</p>':''}
 <div class="u-chips" style="margin-top:10px">${st==='da_approvare'?`<button class="ds-btn" data-u="approve" data-k="${esc(s.n+'|'+s.k)}">Approva</button><button class="ds-btn sec" data-u="reject" data-k="${esc(s.n+'|'+s.k)}">Respingi</button>`:''}<button class="ds-btn sec" data-u="remove" data-k="${esc(s.n+'|'+s.k)}">Elimina questo giorno</button></div></div>`;}

function render(c,D){ctx=c;const mo=month(c,D),wk=weekKeys(D),ns=names(D),pend=pending(D);
 // Pannello laterale solo con un modulo o un dettaglio aperto: altrimenti il mese occupa tutta la larghezza.
 const side=c.form?form(D,c):detail(D,c)||'';
 const cache=new Map();
 const mname=new Date(mo.y,mo.m-1,1).toLocaleDateString('it-IT',{month:'long',year:'numeric'});
 let tot={};for(const n of ns)for(const d of mo.days){const e=ev(D,n,key(d));if(e)tot[cls(tk(e))]=(tot[cls(tk(e))]||0)+1;}
 const weekAbs=ns.reduce((a,n)=>a+[...wk].filter(k=>ev(D,n,k)).length,0);
 const swaps=(D.richieste_cambio_turno_v69||[]).filter(r=>r.week_start===D.week_start&&r.status==='da_approvare').length;
 const reqs=(D.richieste_ferie||[]).filter(r=>status(r)==='da_approvare').length;
 const sel=c.cell;
 return `<div class="u-page">${U.head({title:'Ferie e assenze',sub:`${esc(D.nome_pv||'Negozio')} · in questa settimana ${weekAbs} giorni di assenza`,
  actions:`<button class="ds-btn" data-u="new">Nuova assenza</button>${U.moreActions('Richieste e strumenti',`<button type="button" class="ds-btn link" role="menuitem" ${U.go('apriArchivioRichieste')}>Archivio richieste${reqs?` <span class="u-chip warn">${reqs}</span>`:''}<small>richieste di ferie e permessi</small></button><button type="button" class="ds-btn link" role="menuitem" ${U.go('v69OpenSwap')}>Cambi turno${swaps?` <span class="u-chip warn">${swaps}</span>`:''}<small>scambi tra colleghi da approvare</small></button>${tools()}`,reqs+swaps)}<button class="ds-btn" ${U.go('gopvShowWeek')} title="Passo successivo: turni della settimana">Griglia dei turni <span aria-hidden="true">→</span></button>`})}
 ${sustainHtml(D)}
 ${pend.length?`<div class="u-alert warn"><b>${pend.length} ${pend.length===1?'assenza in attesa':'assenze in attesa'} di approvazione.</b> Finché non sono approvate o respinte bloccano il calcolo della settimana interessata. ${pend.slice(0,4).map(p=>`<button class="ds-btn link" data-u="pick" data-k="${esc(p.n+'|'+p.k)}">${esc(p.n)} ${p.k.slice(8)}/${p.k.slice(5,7)}</button>`).join(' ')}</div>`:''}
 <div class="${side?'u-master':'u-full'}"><div class="u-card" style="padding:10px 0 0">
  <div class="u-search" style="padding:0 12px"><button class="ds-btn sec icon" data-u="prev" aria-label="Mese precedente">◀</button><b style="min-width:150px;text-align:center;text-transform:capitalize">${esc(mname)}</b><button class="ds-btn sec icon" data-u="next" aria-label="Mese successivo">▶</button><button class="ds-btn link" data-u="today">mese della settimana</button>
   <span class="u-legend" style="margin-left:auto">${Object.entries(tot).map(([t,n])=>`<span class="ev ${t}">${esc(code(t))}</span> ${esc(label(t))} ${n}`).join(' · ')||'nessuna assenza nel mese'}</span></div>
  <div class="u-scroll"><table class="u-cal" id="u-cal"><thead><tr><th class="nm">Persona</th>${mo.days.map(d=>{const k=key(d),we=d.getDay()===0||d.getDay()===6;return `<th class="${we?'we':''} ${wk.has(k)?'wk':''}" title="${wk.has(k)?'settimana in pianificazione':''}">${d.getDate()}<small>${'DLMMGVS'[d.getDay()]}</small></th>`;}).join('')}<th class="n" title="Giornate intere di assenza nel mese">Gg</th><th class="n" title="Ore di ferie nel mese, comprese le ferie a ore">Ferie<small>mese</small></th><th class="n" title="Ore di permesso nel mese, a giornata e a ore">Perm.<small>mese</small></th><th class="n" title="Tutte le ore di assenza nel mese: ferie, permessi, malattia e altre assenze">Tot.<small>mese</small></th><th class="n" title="Tutte le ore di assenza nell’anno">Tot.<small>anno</small></th></tr></thead><tbody>
  ${ns.map(n=>{const T=sums(D,n,mo,cache);return `<tr data-key="${esc('c|'+n)}"><th class="nm" scope="row">${esc(n)}</th>${mo.days.map(d=>{const k=key(d),e=ev(D,n,k),we=d.getDay()===0||d.getDay()===6,ex=e?null:IFX()?.evitaOn(D,n,k);const isSel=sel&&sel.n===n&&sel.k===k;
   return `<td class="d ${we?'we':''} ${isSel?'sel':''}" data-cal="${esc(n+'|'+k)}" title="${e?esc(label(tk(e))+' · '+vale(D,n,k,cache)+(e.note?' · '+e.note:'')):ex?'Da evitare se possibile: '+esc(ex.giornata?'tutto il giorno':ex.fasce.map(f=>f.dal+'–'+f.al).join(', ')):'Clicca per inserire un’assenza'}">${e?`<span class="ev ${cls(tk(e))} ${status(e)==='da_approvare'?'attesa':''}">${esc(code(tk(e)))}</span>`:ex?'<span class="ev evita">Ev</span>':''}</td>`;}).join('')}<td class="n" data-abs-gg>${T.m.giorni||''}</td><td class="n" data-abs-ferie>${hv(T.m.ferie)}</td><td class="n" data-abs-perm>${hv(T.m.permesso)}</td><td class="n" data-abs-mese title="${esc(dett(T.m))}">${hv(T.m.ore)}</td><td class="n" data-abs-anno title="${esc(dett(T.a))}">${hv(T.a.ore)}</td></tr>`;}).join('')||`<tr><td class="u-empty" colspan="${mo.days.length+6}">Nessun dipendente.</td></tr>`}
  </tbody></table></div><p class="u-hint" style="margin:8px 12px">Clicca un giorno per inserire ferie, permessi, malattie o indisponibilità, oppure usa «Nuova assenza» per un periodo. Le assenze della settimana in pianificazione compaiono anche nella griglia dei turni.<br>Un giorno intero vale le ore di contratto divise per i giorni di lavoro, al massimo per i giorni di lavoro della settimana; permessi e ferie a ore valgono la fascia scritta. Giorni chiusi, richieste in attesa e indisponibilità non contano. Sono le stesse ore che si tolgono dalle ore dovute.</p></div>
 ${side?`<div>${side}</div>`:''}</div></div>`;}

/** D-437: ore dalla regola unica GOPVAssenze (la stessa delle ore dovute): mese e anno di una persona. */
function sums(D,n,mo,cache){const A=root.GOPVAssenze,k=mo.days.map(key),y=k[0].slice(0,4);return {m:A.totali(D,n,k[0],k[k.length-1],cache),a:A.totali(D,n,y+'-01-01',y+'-12-31',cache)};}
const hv=v=>v>0?U.ore(v):'';
const VOCI=[['ferie','ferie'],['permesso','permessi'],['malattia','malattia'],['altro','altre assenze']];
const dett=t=>VOCI.filter(([k])=>t[k]>0).map(([k,l])=>`${l} ${U.ore(t[k])} h`).join(', ')||'nessuna ora';
/** Che cosa vale un giorno: «6 h» oppure il motivo per cui vale 0. */
function vale(D,n,k,cache){const x=root.GOPVAssenze.giorno(D,n,k,cache);return !x?'':x.ore>0?U.ore(x.ore)+' h':'0 h'+(x.motivo?' ('+x.motivo+')':'');}
const TOOLS=[['_v62CheckCalendario',[true],'Controlla il calendario','cerca assenze incoerenti con i turni'],['_v62SyncCalendario',[],'Allinea calendario e turni','riporta nella griglia le assenze del calendario e viceversa'],['_v62BackupCalendario',[],'Scarica copia del calendario','file JSON di sicurezza'],['_v62ExportRotazioni',[],'Esporta le rotazioni','weekend, aperture e chiusure per persona']];
function tools(){return TOOLS.filter(([f])=>typeof root[f]==='function').map(([f,a,l,h])=>`<button type="button" class="ds-btn link" role="menuitem" ${U.go(f,a)}>${esc(l)}<small>${esc(h)}</small></button>`).join('');}
function readForm(box){const f={...(ctx.form||{})};box.querySelectorAll('[data-ff]').forEach(i=>{f[i.dataset.ff]=i.value;});return f;}
function save(box){const f=readForm(box);ctx.form=f;
 if(!f.dipendente||!f.data_dal){ctx.err='Indica persona e data di inizio.';U.rerender();return;}
 if((f.data_al||f.data_dal)<f.data_dal){ctx.err='La data di fine è prima della data di inizio.';U.rerender();return;}
 if(EVITA(f.tipo)){let fs=[];if(f.tipo==='evita_oraria'){const a=root.GOPVWeek?.clock(f.dalle||''),b=root.GOPVWeek?.clock(f.alle||'',true);if(!a||!b||a>=b){ctx.err='Indica una fascia oraria valida (es. 09:00 – 13:00).';U.rerender();return;}fs=[{dal:a,al:b}];}
  try{let k=0;ctx.form=null;ctx.err='';ctx.sim=null;ctx.cell={n:f.dipendente,k:f.data_dal};U.commit(D=>{k=IFX().setEvita(D,f.dipendente,f.data_dal,f.data_al||f.data_dal,fs,f.note);});root.notify?.(`Salvato: ${k} ${k===1?'giorno':'giorni'} da evitare se possibile.`);}
  catch(e){ctx.err=e.message;U.rerender();}return;}
 const input={dipendente:f.dipendente,tipo:SOTTO[f.tipo]?.[0]||f.tipo||'ferie',...(SOTTO[f.tipo]?{sottotipo:SOTTO[f.tipo][1]}:{}),data_dal:f.data_dal,data_al:f.data_al||f.data_dal,stato:f.stato||'approvato',note:f.note||'',source:'ui90'};
 if(PARTIAL.has(input.tipo)){const a=root.GOPVWeek?.clock(f.dalle||''),b=root.GOPVWeek?.clock(f.alle||'',true);if(!a||!b||a>=b){ctx.err='Indica una fascia oraria valida (es. 09:00 – 13:00).';U.rerender();return;}input.fasce_orarie=[{dal:a,al:b}];}
 try{const r=root.v73SaveCalendarEvent(input);ctx.form=null;ctx.err='';ctx.sim=null;ctx.cell={n:input.dipendente,k:input.data_dal};
  root.notify?.(`Assenza salvata: ${r?.count||1} ${r?.count===1?'giorno':'giorni'}.`);U.rerender();}
 catch(e){ctx.err=e.message;U.rerender();}}
function setState(n,k,st){U.commit(D=>{const e=ev(D,n,k);if(e){e.stato=st;e.updated_at=new Date().toISOString();}try{root.v63NormalizeCalendar?.(true);}catch(_){}});}
function action(a,b){const D=U.state();const [n,k]=(b.dataset.k||'').split('|');
 if(a==='new'){ctx.sim=null;const wk=D.week_start||key(new Date());ctx.form={dipendente:ctx.cell?.n||names(D)[0],data_dal:ctx.cell?.k||wk,data_al:ctx.cell?.k||wk,tipo:'ferie',stato:'approvato'};ctx.err='';U.rerender();return;}
 if(a==='cancel'){ctx.form=null;ctx.err='';ctx.sim=null;U.rerender();return;}
 if(a==='simula'){const f=readForm(b.closest('.ui90'));ctx.form=f;if(!f.dipendente||!f.data_dal){ctx.err='Indica persona e data di inizio.';U.rerender();return;}
  try{const rq={nome:f.dipendente,dal:f.data_dal,al:f.data_al||f.data_dal,tipo:f.tipo==='ferie_ore'?'permesso_ore':f.tipo||'ferie'};// audit 14/12 (CR-01): tipo e fascia della richiesta, non sempre giornata intera
   if(PARTIAL.has(f.tipo)){const x=root.GOPVWeek?.clock(f.dalle||''),y=root.GOPVWeek?.clock(f.alle||'',true);if(!x||!y||x>=y){ctx.err='Indica una fascia oraria valida (es. 09:00 – 13:00).';U.rerender();return;}rq.fascia_dal=x;rq.fascia_al=y;}
   ctx.sim=root.GOPVFerie.simulate(D,rq);ctx.err='';}catch(e){ctx.err=e.message;}U.rerender();return;}
 if(a==='save'){save(b.closest('.ui90'));return;}
 if(a==='prev'||a==='next'){const [y,m]=ctx.month.split('-').map(Number);const d=new Date(y,m-1+(a==='next'?1:-1),1);ctx.month=d.getFullYear()+'-'+pad(d.getMonth()+1);U.rerender();return;}
 if(a==='today'){ctx.month=null;U.rerender();return;}
 if(a==='pick'){ctx.cell={n,k};ctx.form=null;ctx.sim=null;ctx.month=k.slice(0,7);U.rerender();return;}
 if(a==='rmevita'){U.commit(D=>{IFX()?.rmEvita(D,n,k);});ctx.cell=null;U.rerender();return;}
 if(a==='approve')return setState(n,k,'approvato');
 if(a==='reject')return setState(n,k,'respinto');
 if(a==='remove'){root.GOPVDialog.ask(`Eliminare l’assenza di ${n} del ${k.split('-').reverse().join('/')}?`,{ok:'Elimina',danger:true}).then(si=>{if(!si)return;ctx.cell=null;U.commit(D=>{const y=D.ferie_annuali?.[k.slice(0,4)]?.[n],I=root.GOPVIndispFisse;// D-391: indisponibilità fissa tolta solo in quella data; tolta un’assenza a mano, la fissa (se c’è) torna
  if(y?.[k]?.source===I?.SRC)I.skipDate(D,n,k);if(y)delete y[k];try{I?.sync(D);}catch(_){}try{root.v63NormalizeCalendar?.(true);}catch(_){}});});return;}}
function bind(box){if(box.__u90abs)return;box.__u90abs=true;
 box.addEventListener('click',e=>{const td=e.target.closest('[data-cal]');if(!td)return;const [n,k]=td.dataset.cal.split('|');const D=U.state();
  ctx.cell={n,k};ctx.err='';ctx.form=ev(D,n,k)||IFX()?.evitaOn(D,n,k)?null:{dipendente:n,data_dal:k,data_al:k,tipo:ctx.form?.tipo||'ferie',stato:'approvato'};U.rerender();});
 box.addEventListener('input',e=>{const f=e.target.dataset?.ff;if(f&&ctx.form)ctx.form[f]=e.target.value;});
 box.addEventListener('change',e=>{if(e.target.matches('[data-ff="tipo"]')){ctx.form=readForm(box);U.rerender();}});}

U.screen({id:'absences',title:'Ferie e assenze',panels:['ferie'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.ferie_annuali,D.week_status_by_week,D.produttivita?.annual86,D.scheduler_cfg,D.calendario_v330,D.turni_db&&Object.entries(D.turni_db).map(([n,p])=>[n,p?.da_evitare,p?.indisp_fisse]),D._dipOrdine,D.week_start,D.richieste_ferie?.length,D.richieste_cambio_turno_v69?.length,c.month,c.cell,c.form,c.err])});
})(typeof window!=='undefined'?window:globalThis);
