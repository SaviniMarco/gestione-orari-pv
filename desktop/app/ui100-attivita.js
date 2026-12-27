/* Configurazione › Attività operative (EV-05…EV-11, mandato Marco 12/12).
 * Elenco a sinistra (una riga per attività con frequenza e ore-persona della settimana aperta), dettaglio a destra.
 * Fonte unica dei dati e dei calcoli: risorse100.js (GOPVRisorse). Qui solo interfaccia: nessuna regola nuova.
 * In fondo: occorrenze della settimana aperta (annulla / sposta la singola, cambia da questa settimana in poi) e
 * bilancio delle ore (contrattuali → lavorabili → attività → disponibili per la vendita).
 */
(function(root){
'use strict';
const U=root.GOPVUI,R=root.GOPVRisorse,X=root.GOPVMatrice;if(!U||!R)return;
const {esc}=U;const DAYS=R.DAYS;
const DL={LUN:'lun',MAR:'mar',MER:'mer',GIO:'gio',VEN:'ven',SAB:'sab',DOM:'dom'};
const MOD={fissa:'Orario fisso',fascia:'Fascia flessibile',monte_giorno:'Monte ore al giorno',monte_settimana:'Monte ore nella settimana',matrice:'Matrice per fasce (giorno × intervallo)'};
const RIC={una_tantum:'Una volta',giornaliera:'Ogni giorno',giorni:'Giorni scelti',settimanale:'Ogni settimana',ogni_n_settimane:'Ogni N settimane',mensile:'Ogni mese',date:'Date specifiche',periodo:'Periodo'};
const ROLES=[['','—'],['abilitate','abilitata'],['preferenziali','preferenziale'],['obbligatorie','obbligatoria'],['escluse','esclusa']];
const st=()=>U.state();
const h=m=>{m=Math.round(m||0);const H=Math.floor(m/60),r=m%60;return r?`${H} h ${String(r).padStart(2,'0')}`:`${H} h`;};
const op=m=>root.GOPVHours.ore((m||0)/60)+' ore-persona';
const hm=v=>{const m=R.pt(v);return m<0?'':R.hh(m);};
const people=D=>Object.keys(D.turni_db||{}).filter(n=>!D.turni_db[n]?.cessato).sort((a,b)=>a.localeCompare(b,'it'));

const isR=a=>R.isRel(a.ora_da)||R.isRel(a.ora_a);
/** D-411: orario abituale del negozio nel primo giorno dell'attività (non quello della settimana aperta: una data speciale sposterebbe il riferimento). */
function baseOpen(D,a){const B=root.GOPVOpening?.base,L=(a.ricorrenza?.giorni||[]).length?a.ricorrenza.giorni:(a.ricorrenza?.date||[]).map(R.dayCode),m=t=>R.pt(t);
 for(const g of [...L,...DAYS]){const o=B?B(D,g):null;if(o)return {a:m(o.a),b:m(o.b)};}return R.typicalOpen(R.openFromCfg(D));}
/** Dalle/alle legati al negozio: minuti + «prima/dopo dell'apertura/chiusura». */
const REFS=[['A-','prima dell’apertura'],['A+','dopo l’apertura'],['C-','prima della chiusura'],['C+','dopo la chiusura']];
function relField(k,v,label){const m=String(v||'A').toUpperCase().replace(/\s+/g,'').match(/^([AC])([+-])?(\d{1,3})?$/)||[null,'A','-','0'],n=+(m[3]||0),ref=m[1]+(m[2]||'-');
 return `<label class="att-f"><span>${label}</span><span class="att-rel"><input type="number" data-rel="${k}" data-part="n" min="0" max="600" step="15" value="${n}" aria-label="${label}: minuti"> min <select data-rel="${k}" data-part="ref" aria-label="${label}: rispetto a">${REFS.map(([x,l])=>`<option value="${x}" ${x===ref?'selected':''}>${l}</option>`).join('')}</select></span></label>`;}
function whenHtml(D,a){const rel=isR(a),fissa=a.modalita==='fissa';if(!fissa&&a.modalita!=='fascia')return '';
 return (rel?relField('ora_da',a.ora_da,fissa?'Inizia':'Fascia dalle')+relField('ora_a',a.ora_a,fissa?'Finisce':'alle')
  :field(fissa?'Dalle':'Fascia dalle',inp('ora_da',a.ora_da,'time'))+field('alle',inp('ora_a',a.ora_a,'time')))
  +`<label class="att-c att-follow"><input type="checkbox" data-att-follow ${rel?'checked':''}> <span>Segue l’orario del negozio<small>${rel?'si sposta da sola nei giorni con apertura o chiusura diversa':'spunta se deve spostarsi quando il negozio apre o chiude a un’altra ora'}</small></span></label>`;}
function freq(a){const r=a.ricorrenza||{},g=(r.giorni||[]).map(x=>DL[x]||x).join(' ');
 const base={una_tantum:'il '+(r.date||[])[0],date:(r.date||[]).length+' date',giornaliera:'ogni giorno',giorni:g,settimanale:'ogni '+g,ogni_n_settimane:`ogni ${r.ogni_n||1} settimane (${g})`,mensile:'il giorno '+(r.giorno_mese||1)+' del mese',periodo:'periodo'+(g?' · '+g:'')}[r.tipo]||'';
 const when=a.modalita==='fissa'?(isR(a)?`da ${R.relText(a.ora_da)} a ${R.relText(a.ora_a)}`:`${a.ora_da}–${a.ora_a}`):a.modalita==='fascia'?`${h(a.durata_min)} tra ${R.relText(a.ora_da)} e ${R.relText(a.ora_a)}`:a.modalita==='monte_giorno'?`${h(a.monte_min)} al giorno`:a.modalita==='matrice'?mxWhen(a):`${h(a.monte_min)} a settimana`;
 return `${when} · ${base}`;}
function weekOcc(D){return D.week_start?R.occurrences(D,D.week_start,R.openFromCfg(D)):[];}

function render(ctx,D){const L=R.catalog(D).filter(a=>ctx.arch||a.stato!=='archiviata'),occ=weekOcc(D);
 const sel=R.byId(D,ctx.sel)||L[0]||null;if(sel)ctx.sel=sel.id;
 const hp=id=>occ.filter(o=>o.id===id).reduce((z,o)=>z+o.ore_persona_min,0);
 const list=L.length?L.map(a=>`<button type="button" class="att-row ${a.id===ctx.sel?'on':''}" data-u="att-sel" data-id="${esc(a.id)}"><span class="dot" style="background:${esc(a.colore)}"></span><b>${esc(a.nome)}</b>
   <small>${esc(freq(a))}</small><small>${a.stato!=='attiva'?`<span class="u-chip warn">${esc(a.stato)}</span> `:''}${a.obbligatoria?'obbligatoria':'facoltativa'} · questa settimana ${op(hp(a.id))}</small></button>`).join('')
  :`<p class="u-note">Nessuna attività. Il programma funziona come prima: le attività servono a togliere dal presidio vendita il tempo dedicato a scarico, visual, inventario…</p>`;
 const tpl=`<select data-u-tpl aria-label="Modello"><option value="">Nuova attività…</option>${R.ESEMPI.map(x=>`<option>${esc(x)}</option>`).join('')}<option value="__vuota">Vuota (nome libero)</option></select>`;
 // UX ciclo 2 (16/12): pagina dentro .u-page come le altre (margini, campi e titoli del design system).
 return '<div class="u-page att100">'+U.head({title:'Catalogo attività',sub:'Si imposta una volta: che cosa sono (scarico, visual, inventario, web…), quando si ripetono, chi le può fare e come contano nel presidio. Le ricorrenze valgono per tutte le settimane senza copiarle.',actions:tpl})+
 `<div class="att-wrap"><div class="att-list u-card">${list}<label class="u-note"><input type="checkbox" data-u-arch ${ctx.arch?'checked':''}> mostra archiviate</label></div>
  <div class="att-det">${sel?detail(D,sel,ctx):''}<p class="u-note" data-s101-cat>Il programma della settimana (giorno per giorno, chi lo fa, annulla, lavori solo per questa settimana) e il bilancio delle ore sono in <button type="button" class="ds-btn link" ${U.go('gopvShowLavori',[])}>Lavori della settimana →</button></p></div></div></div>`;}

function field(label,inner,help){return `<label class="att-f"><span>${label}</span>${inner}${help?`<small>${help}</small>`:''}</label>`;}
function inp(k,v,type='text',extra=''){return `<input type="${type}" data-f="${k}" value="${esc(v??'')}" ${extra}>`;}
function chk(k,v,label){return `<label class="att-c"><input type="checkbox" data-f="${k}" ${v?'checked':''}> ${label}</label>`;}
function detail(D,a,ctx){const r=a.ricorrenza||{},P=a.persone||{},o=R.occurrences({attivita_v100:{catalogo:[a]}},D.week_start||R.mondayOf(new Date().toISOString().slice(0,10)),isR(a)?()=>baseOpen(D,a):()=>({a:0,b:1440}))[0];
 const errs=R.validate(a,R.openFromCfg(D)),roleOf=n=>{for(const [k] of ROLES.slice(1))if((P[k]||[]).includes(n))return k;return '';};
 const dur=o?(a.modalita==='monte_settimana'?`${h(a.monte_min)} di lavoro nella settimana${a.monte_per==='persona'?' per ciascuna persona':' in totale'}`:`durata ${h(o.durata_min)} × ${o.persone_min} ${o.persone_min===1?'persona':'persone'} = <b>${op(o.ore_persona_min)}</b>`):'';
 const groups=(D.gruppi_presidio||[]).map(g=>g.nome).filter(Boolean),all=people(D);
 // Revisione 20/12 (Marco: compilazione troppo lunga): in vista solo l'essenziale; il resto in «Opzioni avanzate» con i valori
 // standard già impostati, la tabella persona per persona in «Dettaglio per persona». Stessi campi e stesse regole di prima.
 const mx=a.modalita==='matrice';
 const qty=mx&&a.matrice?.tipo!=='finestre'?'':mx?field('Persone al massimo nello stesso intervallo',inp('persone_max',a.persone_max,'number','min="1"')):field('Quante persone servono',inp('persone_min',a.persone_min,'number','min="1" style="width:90px"'));
 const cw=ctx.whoId===a.id?ctx.who:null,who=cw==='reparto'?'reparto':P.tutti?'tutti':(cw==='scelti'||R.namedPeople?.(a)?.length)?'scelti':'';
 const seg=[['tutti','Tutti','anche chi verrà assunto, tranne gli esclusi'],['reparto','Un reparto','sceglie le persone di un reparto'],['scelti','Scelgo io','solo le persone che indichi']]
  .map(([k,l,t])=>`<button type="button" class="att-seg ${who===k?'on':''}" data-u="att-who" data-w="${k}" title="${esc(t)}" aria-pressed="${who===k}">${l}</button>`).join('');
 const chips=(k,lbl)=>`<div class="att-chips" data-att-role="${k}">${(P[k]||[]).map(n=>`<span class="att-chip">${esc(n)}<button type="button" data-u="att-rm" data-k="${k}" data-n="${esc(n)}" aria-label="Togli ${esc(n)}">×</button></span>`).join('')}
  <select data-att-add="${k}" aria-label="${esc(lbl)}"><option value="">${esc(lbl)}</option>${all.filter(n=>!(P[k]||[]).includes(n)).map(n=>`<option>${esc(n)}</option>`).join('')}</select></div>`;
 const whoBody=who==='tutti'?`<p class="u-note">La può fare chiunque, anche chi verrà assunto. Per togliere qualcuno:</p>${chips('escluse','+ escludi una persona…')}`
  :who==='reparto'?`<div class="att-chips"><select data-att-rep aria-label="Reparto"><option value="">Scegli il reparto…</option>${groups.map(g=>`<option>${esc(g)}</option>`).join('')}</select><small class="u-note">indica le persone che oggi sono in quel reparto; poi puoi aggiungerne o toglierne</small></div>`
  :who==='scelti'?chips('abilitate','+ aggiungi una persona…')
  :`<p class="u-chip warn" data-att-todo>Nessuno indicato: l’attività resta «da completare» e Colab non la pianifica. Scegli «Tutti» o indica le persone.</p>`;
 const advOpen=ctx.adv?'open':'',ppOpen=ctx.pp?'open':'';
 return `<div class="u-card att-card"><div class="att-acts"><button class="ds-btn sec" data-u="att-dup">Duplica</button>${a.stato==='attiva'?'<button class="ds-btn sec" data-u="att-state" data-s="sospesa">Sospendi</button>':'<button class="ds-btn sec" data-u="att-state" data-s="attiva">Riattiva</button>'}
  ${a.stato!=='archiviata'?'<button class="ds-btn sec" data-u="att-state" data-s="archiviata">Archivia</button>':''}<button class="ds-btn sec" data-u="att-del">Elimina…</button></div>
  ${errs.length?`<div class="u-alert bad">${errs.map(esc).join('<br>')}</div>`:''}
  <h3>Cosa</h3><div class="att-grid">${field('Nome',inp('nome',a.nome))}${qty}${chk('obbligatoria',a.obbligatoria!==false,'Obbligatoria (se manca, la settimana non si valida)')}</div>
  <h3>Quando</h3><div class="att-grid">${field('Tipo di orario',`<select data-f="modalita">${Object.entries(MOD).map(([k,l])=>`<option value="${k}" ${k===a.modalita?'selected':''}>${l}</option>`).join('')}</select>`)}
   ${whenHtml(D,a)}
   ${a.modalita==='fascia'?field('Durata da collocare (minuti)',inp('durata_min',a.durata_min,'number','min="15" step="15"'),'il programma sceglie il momento migliore nella fascia'):''}
   ${mx?mxTipoHtml(a):''}
   ${a.modalita.startsWith('monte')?field('Monte ore (minuti)',inp('monte_min',a.monte_min,'number','min="15" step="15"'))+field('Il monte ore è',`<select data-f="monte_per"><option value="complessive" ${a.monte_per!=='persona'?'selected':''}>ore di lavoro complessive</option><option value="persona" ${a.monte_per==='persona'?'selected':''}>per ciascuna persona</option></select>`):''}
   ${field('Quando si ripete',`<select data-f="ricorrenza.tipo">${Object.entries(RIC).map(([k,l])=>`<option value="${k}" ${k===r.tipo?'selected':''}>${l}</option>`).join('')}</select>`)}
   ${mx?field('Giorni','<small>quelli in cui la matrice ha celle</small>'):['giorni','settimanale','ogni_n_settimane','periodo'].includes(r.tipo)?field('Giorni',`<span class="att-days">${DAYS.map(g=>`<label><input type="checkbox" data-day="${g}" ${(r.giorni||[]).includes(g)?'checked':''}>${DL[g]}</label>`).join('')}</span>`):''}
   ${r.tipo==='ogni_n_settimane'?field('Ogni quante settimane',inp('ricorrenza.ogni_n',r.ogni_n||2,'number','min="2" max="8"'))+field('A partire dal',inp('ricorrenza.inizio',r.inizio,'date')):''}
   ${r.tipo==='mensile'?field('Giorno del mese',inp('ricorrenza.giorno_mese',r.giorno_mese||1,'number','min="1" max="31"')):''}
   ${r.tipo==='una_tantum'||r.tipo==='date'?field('Date (separate da virgola)',inp('ricorrenza.date',(r.date||[]).join(', ')),'formato AAAA-MM-GG'):''}</div>
  ${mx?mxHtml(D,a,ctx):`<p class="u-note">${dur}</p>`}
  <h3>Chi la può fare</h3><div class="att-segs" role="group" aria-label="Chi la può fare">${seg}</div>${whoBody}
  <div class="att-sub"><b>Chi deve farla per forza</b> <small class="u-note">(facoltativo: se è assente il programma segnala e propone, non sostituisce da solo)</small>${chips('obbligatorie','+ aggiungi chi deve farla…')}</div>
  <details class="att-more" data-att-det="adv" ${advOpen}><summary>Opzioni avanzate <small class="u-note">già impostate con valori standard</small></summary>
   <div class="att-grid">${field('Colore',inp('colore',a.colore,'color'))}
   ${field('Reparto di riferimento',`<select data-f="reparto"><option value="">nessuno</option>${groups.map(g=>`<option ${g===a.reparto?'selected':''}>${esc(g)}</option>`).join('')}</select>`)}
   ${field('Priorità',`<select data-f="priorita">${[1,2,3,4,5].map(p=>`<option value="${p}" ${+a.priorita===p?'selected':''}>${p}${p===1?' (alta)':p===5?' (bassa)':''}</option>`).join('')}</select>`)}
   ${field('Descrizione',inp('descrizione',a.descrizione))}
   ${field('Valida dal',inp('dal',a.dal,'date'))}${field('al',inp('al',a.al,'date'))}
   ${chk('fuori_orario',a.fuori_orario!==false,'Ammessa prima dell’apertura o dopo la chiusura')}${chk('giorno_chiuso',!!a.giorno_chiuso,'Ammessa nei giorni di chiusura')}</div>
   <div class="att-grid">${mx?'':field('Persone desiderate',inp('persone_desiderate',a.persone_desiderate,'number','min="1"'))+field('Persone massime',inp('persone_max',a.persone_max,'number','min="1"'))}
   ${field('Responsabili necessari',inp('responsabili_min',a.responsabili_min,'number','min="0"'),'almeno N persone segnate «responsabile» nel dettaglio per persona')}
   ${chk('sostituibile',a.sostituibile!==false,'Il programma può proporre sostituti')}
   ${field('Continuità',`<select data-f="continuita">${[['preferita','preferita: meglio un blocco unico per persona'],['obbligatoria','obbligatoria: un solo blocco per persona in ogni fascia'],['nessuna','nessuna: si può dividere liberamente']].map(([k,l])=>`<option value="${k}" ${(a.continuita==='obbligatoria'?'obbligatoria':a.continuita===false||a.continuita==='nessuna'?'nessuna':'preferita')===k?'selected':''}>${l}</option>`).join('')}</select>`)}
   ${field('Blocco minimo per persona (minuti)',inp('blocco_min_min',a.blocco_min_min||0,'number','min="0" step="15"'),'0 = nessun minimo')}${field('Blocco massimo per persona (minuti)',inp('blocco_max_min',a.blocco_max_min||0,'number','min="0" step="15"'),'0 = nessun massimo; oltre, il programma dà il cambio')}</div>
   <p class="u-note"><b>Come conta nel presidio</b></p><div class="att-grid">${chk('presenza_fisica',a.presenza_fisica!==false,'Presente in negozio')}${chk('presidio_vendita',!!a.presidio_vendita,'Conta nel presidio vendita')}${chk('presidio_reparto',!!a.presidio_reparto,'Conta nel presidio del suo reparto')}${chk('cassa',!!a.cassa,'Può stare in cassa nello stesso momento')}${chk('apertura_chiusura',a.apertura_chiusura!==false,'Può aprire o chiudere il negozio')}</div></details>
  <details class="att-more" data-att-det="pp" ${ppOpen}><summary>Dettaglio per persona <small class="u-note">ruolo, preferenze e responsabili uno per uno</small></summary>
  <table class="u-table att-people"><thead><tr><th>Persona</th><th>Ruolo nell’attività</th><th>Responsabile</th></tr></thead><tbody>${all.map(n=>`<tr><td>${esc(n)}</td><td><select data-role="${esc(n)}">${ROLES.map(([k,l])=>`<option value="${k}" ${roleOf(n)===k?'selected':''}>${k===''&&P.tutti?'— (tutti)':l}</option>`).join('')}</select></td><td><input type="checkbox" data-resp="${esc(n)}" ${(P.responsabili||[]).includes(n)?'checked':''} aria-label="Responsabile ${esc(n)}"></td></tr>`).join('')}</tbody></table></details>
  ${weekOccHtml(D,a)}</div>`;}
function weekOccHtml(D,a){if(!D.week_start)return '';const L=R.occurrences(D,D.week_start,R.openFromCfg(D)).filter(o=>o.id===a.id);
 const ex=(a.eccezioni||[]).filter(e=>e.data>=D.week_start&&e.data<=R.addDays(D.week_start,6));
 return `<h3>Questa settimana</h3>${L.length?`<table class="u-table"><tbody>${L.map(o=>`<tr><td>${o.giorno?DL[o.giorno]+' '+o.data.slice(8)+'/'+o.data.slice(5,7):'settimana'}</td><td>${o.modalita==='fissa'?R.hh(o.da)+'–'+R.hh(o.a):h(o.durata_min)}</td><td>${op(o.ore_persona_min)}</td>
  <td>${o.data?`<button class="ds-btn sec" data-u="att-skip" data-d="${o.data}">Elimina solo questo giorno</button> <button class="ds-btn sec" data-u="att-move" data-d="${o.data}">Sposta…</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="u-note">Nessuna occorrenza in questa settimana.</p>'}
  ${ex.length?`<p class="u-note">Eccezioni: ${ex.map(e=>`${e.data} ${e.tipo==='annulla'?'annullata':'spostata al '+e.nuova_data} <button class="ds-btn sec" data-u="att-unex" data-d="${e.data}">ripristina</button>`).join(' · ')}</p>`:''}
  <p class="u-riga"><button class="ds-btn sec" data-u="att-series">Cambia da questa settimana in poi…</button> <small class="u-note">le settimane precedenti (anche consuntivate) restano come erano</small></p>`;}
const f0=v=>(Math.round((Number(v)||0)*10)/10).toLocaleString('it-IT');
function balanceHtml(D,occ){const A=root.GOPVWeekAudit;if(!A||!D.week_start)return '';let due={};try{due=A.forState(D).auditSchedule().due||{};}catch(_){}
 // revisione 22/12: chi ha un orario ma non conta nel presidio (es. il direttore) non entra in questo bilancio della vendita: lo diciamo
 let fuori=[];try{const w=A.forState(D);fuori=Object.entries(D.turni_db||{}).filter(([n,x])=>w.isExcluded?.(n)&&!x.escluso_pianificazione&&String(x.gruppo_presidio||'').trim().toUpperCase()!=='REGIA'&&x.pianificazione!=='non_disponibile').map(([n,x])=>n+' '+f0(x.fte)+' h');}catch(_){}
 // AU-02: riconciliazione per attività e giorno (risorse100.balance); una sola fonte per richieste, assegnate e mancanti
 const b=R.balance(D,{due,occ}),f=v=>v==null?'—':U.ore(v);// ore e minuti come nel resto del programma
 const short=b.per_attivita.filter(x=>!x.vendita&&(x.mancanti>0||x.eccedenti>0));
 return `<div class="u-card"><h3>Bilancio ore della settimana</h3><table class="u-table att-bal"><tbody>
  <tr><td>Ore contrattuali di chi conta nel presidio</td><td class="n">${f(b.contrattuali)}</td></tr><tr><td>− ferie e assenze</td><td class="n">${f(b.assenze)}</td></tr><tr><td>− permessi a ore</td><td class="n">${f(b.permessi)}</td></tr>
  ${b.formazione_registrata?`<tr><td>− formazione registrata come assenza</td><td class="n">${f(b.formazione_registrata)}</td></tr>`:''}${b.chiusure?`<tr><td>− chiusure</td><td class="n">${f(b.chiusure)}</td></tr>`:''}
  <tr class="tot"><td>= Ore lavorabili</td><td class="n">${f(b.lavorabili)}</td></tr>${fuori.length?`<tr><td colspan="2" class="u-note" data-r2212="fuori-presidio">Hanno un orario ma non contano nel presidio, quindi non sono in questo bilancio: ${esc(fuori.join(', '))}.</td></tr>`:''}
  <tr><td>− attività operative previste (già nei turni + ancora da garantire, fascia per fascia)</td><td class="n">${f(b.operative)}</td></tr>
  <tr class="tot"><td>= Ore disponibili per la vendita (previste)</td><td class="n">${f(b.commerciali)}</td></tr>
  <tr><td colspan="2" class="u-note">Attività richieste ${f(b.operative_richieste)} h (obbligatorie ${f(b.operative_obbligatorie)}, facoltative ${f(b.operative_facoltative)}) · assegnate nei turni ${f(b.operative_assegnate)} h (utili al minimo ${f(b.operative_utili)} h) · ancora da assegnare ${f(b.operative_mancanti)} h${b.operative_eccedenti?` · oltre il minimo ${f(b.operative_eccedenti)} h`:''}${b.operative_oltre_massimo?` · <b>oltre il massimo ${f(b.operative_oltre_massimo)} h</b>`:''}${b.operative_fuori_fascia?` · fuori dalle fasce richieste ${f(b.operative_fuori_fascia)} h`:''}</td></tr>
  <tr><td>Ore lavorabili meno le sole attività già assegnate</td><td class="n">${f(b.residue_dopo_assegnazioni)}</td></tr>
  <tr><td>Ore già nei turni · di cui in vendita</td><td class="n">${f(b.ore_pianificate)} · ${f(b.commerciali_pianificate)}</td></tr>
  ${(b.operative_in_apertura_pianificate||b.esclusi_presidio_pianificate||b.fuori_apertura_pianificate)?`<tr data-au07="riconcilia"><td colspan="2" class="u-note">Il resto delle ore nei turni: attività in orario di apertura ${f(b.operative_in_apertura_pianificate)} h · persone escluse dal presidio ${f(b.esclusi_presidio_pianificate)} h · fuori dall'orario di apertura ${f(b.fuori_apertura_pianificate)} h.</td></tr>`:''}
  <tr><td>Ore lavorabili non ancora nei turni</td><td class="n">${f(b.lavorabili_non_pianificate)}</td></tr></tbody></table>
  ${short.length?`<p class="u-note" data-au02="scarti">${short.map(x=>`${esc(x.nome)}: richieste ${f(x.richieste)} h, assegnate ${f(x.assegnate)} h${x.mancanti?`, <b>mancano ${f(x.mancanti)} h</b>`:''}${x.eccedenti?`, ${f(x.eccedenti)} h oltre il minimo`:''}${x.giorni.some(z=>z.fasce?.some(q=>q.mancanti>0))?` (scoperte: ${x.giorni.flatMap(z=>(z.fasce||[]).filter(q=>q.mancanti>0).map(q=>`${z.giorno} ${R.hh(q.da)}–${R.hh(q.a)}`)).join(', ')})`:''}`).join(' · ')}. Le ore in più di un'attività o di una fascia non coprono quelle mancanti di un'altra.</p>`:''}
  <p class="u-note">Ogni ora si toglie una volta sola. Le attività che contano nel presidio vendita non si tolgono. La produttività aziendale (ricavi / ore lavorate) non cambia.</p></div>`;}

// ---------- EV-34: matrice per fasce, editor stile Excel (logica in matrice100.js, dato unico a.matrice) ----------
const MXT={fabbisogno:'Persone per fascia (fabbisogno fisso)',finestre:'Monte ore nelle celle consentite'};
function mxWhen(a){const G=a.matrice?.giorni||{},d=DAYS.filter(g=>(G[g]||[]).length),n=d.reduce((t,g)=>t+G[g].length,0);
 return a.matrice?.tipo==='finestre'?`${h(a.matrice?.monte_min)} ${a.matrice?.monte_per==='giorno'?'al giorno':'a settimana'} in ${n} ${n===1?'fascia':'fasce'}`:`matrice: ${n} ${n===1?'fascia':'fasce'}`;}
function mxTipoHtml(a){const M=a.matrice||{};return field('Tipo di matrice',`<select data-f="matrice.tipo">${Object.entries(MXT).map(([k,l])=>`<option value="${k}" ${k===(M.tipo||'fabbisogno')?'selected':''}>${l}</option>`).join('')}</select>`)
 +(M.tipo==='finestre'?field('Monte ore (minuti)',inp('matrice.monte_min',M.monte_min,'number','min="15" step="15"'))+field('Il monte ore vale',`<select data-f="matrice.monte_per"><option value="settimana" ${M.monte_per!=='giorno'?'selected':''}>per la settimana</option><option value="giorno" ${M.monte_per==='giorno'?'selected':''}>per ciascun giorno con celle</option></select>`):'');}
function mxCtx(ctx,a){if(!ctx.mx||ctx.mx.id!==a.id)ctx.mx={id:a.id,rects:[],anchor:null,scroll:0};return ctx.mx;}
function mxGeo(D,a){const open=R.openFromCfg(D),gran=X.granOf(D);return {open,gran,slots:X.rows(a,open,gran)};}
function mxSel(m,slots){const out=[],seen=new Set();for(const r of m.rects){const D0=DAYS.indexOf(r.g0),D1=DAYS.indexOf(r.g1),S0=slots.indexOf(r.s0),S1=slots.indexOf(r.s1);if(D0<0||D1<0||S0<0||S1<0)continue;
 for(let i=Math.min(D0,D1);i<=Math.max(D0,D1);i++)for(let j=Math.min(S0,S1);j<=Math.max(S0,S1);j++){const k=DAYS[i]+'|'+slots[j];if(!seen.has(k)){seen.add(k);out.push([DAYS[i],slots[j]]);}}}return out;}
function mxHtml(D,a,ctx){if(!X)return '';const M=a.matrice||R.blankMatrix(),tipo=M.tipo||'fabbisogno',{open,gran,slots}=mxGeo(D,a),{cells}=X.cellsOf(a,open,gran),m=mxCtx(ctx,a);
 const T=X.totals(a,open,gran,people(D)),sel=new Set(mxSel(m,slots).map(([g,sl])=>g+'|'+sl)),bad=new Set(T.incompatibili.filter(x=>x.sl>=0).map(x=>x.g+'|'+x.sl));
 const dd=i=>{if(!D.week_start)return '';const d=U.dayDate(D,i);return d?' '+String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0'):'';};
 const head=DAYS.map((g,i)=>{const op=open(g);return `<th data-mxg="${g}">${DL[g]}${dd(i)}<small>${op?R.hh(op.a)+'–'+R.hh(op.b):'chiuso'}</small></th>`;}).join('');
 const body=slots.map(sl=>`<tr><th class="mx-t ${sl%60?'':'hr'}">${R.hh(sl)}</th>${DAYS.map(g=>{const op=open(g),v=(cells[g]||{})[sl],k=g+'|'+sl,out=!op||sl<op.a||sl>=op.b;
  return `<td class="mx-c${out?' out':''}${!op?' cl':''}${v?' v':''}${sel.has(k)?' on':''}${bad.has(k)?' bad':''}" data-g="${g}" data-s="${sl}"${v?` style="--c:${esc(a.colore||'#6a8caf')}"`:''}>${esc(X.fmtVal(v,tipo))}</td>`;}).join('')}</tr>`).join('');
 const f1=k=>DAYS.map(g=>`<td>${T.days[g][k]?op(T.days[g][k]).replace(' ore-persona',''):''}</td>`).join('');
 const foot=tipo==='fabbisogno'?`<tr><th>ore-persona</th>${f1('min')}</tr><tr><th>persone max</th>${DAYS.map(g=>`<td>${T.days[g].picco||''}</td>`).join('')}</tr><tr><th>tolte alla vendita</th>${f1('vendita')}</tr><tr><th>fuori orario</th>${f1('fuori')}</tr>`
  :`<tr><th>celle consentite</th>${DAYS.map(g=>`<td>${T.days[g].celle?h(T.days[g].celle*gran):''}</td>`).join('')}</tr>`;
 const W=T.week,sum=tipo==='fabbisogno'?`Settimana: <b>${op(W.min)}</b> al minimo${W.des>W.min?`, ${op(W.des)} al desiderato`:''} · fino a ${W.picco} ${W.picco===1?'persona':'persone'} insieme · ${a.presidio_vendita===true?'conta nel presidio vendita: non toglie ore alla vendita':`tolte alla vendita ${op(W.vendita)}`}${W.fuori?` · prima dell’apertura o dopo la chiusura ${op(W.fuori)}`:''} · possono farla ${T.abilitati} ${T.abilitati===1?'persona':'persone'}`
  :`Monte da collocare: <b>${op(W.monte||0)}</b> · spazio nelle celle consentite: ${op(W.capienza||0)} · possono farla ${T.abilitati} ${T.abilitati===1?'persona':'persone'}`;
 const legend=tipo==='fabbisogno'?'Ogni cella dice <b>quante persone servono insieme</b> in quell’intervallo: <b>2</b> = 2 persone; <b>1-3</b> = almeno 1, fino a 3; <b>1/2/3</b> = minimo / desiderato / massimo. Cella vuota = in quell’intervallo l’attività non si fa: il programma non la sposta e non riempie i buchi.'
  :'Ogni cella con <b>✓</b> è un intervallo in cui il programma <b>può</b> collocare il monte ore: non è un obbligo cella per cella. Fuori dalle celle l’attività non si fa.';
 const G=M.giorni||{},list=DAYS.filter(g=>(G[g]||[]).length).map(g=>`<div><b>${DL[g]}</b> ${(G[g]||[]).map((f,i)=>`<span class="mx-band${R.isRel(f.da)||R.isRel(f.a)?' rel':''}">${esc(f.da)}–${esc(f.a)}${tipo==='fabbisogno'?' · '+esc(X.fmtVal([+f.min||0,+(f.des??f.min)||0,+(f.max??f.des??f.min)||0],tipo)):''}<button type="button" data-u="mx-delband" data-g="${g}" data-i="${i}" title="Togli questa fascia" aria-label="Togli la fascia ${esc(f.da)}–${esc(f.a)}">×</button></span>`).join(' ')}</div>`).join('');
 const others=R.catalog(D).filter(x=>x.id!==a.id&&x.modalita==='matrice'&&Object.keys(x.matrice?.giorni||{}).length);
 return `<div class="mx-box"><p class="u-note mx-leg">${legend}</p>
  <div class="mx-bar"><label>Valore <input data-mx="val" size="9" placeholder="${tipo==='fabbisogno'?'2 · 1-3 · 1/2/3':'✓ o 1'}" aria-label="Valore da scrivere nelle celle"></label>
   <button type="button" class="ds-btn" data-u="mx-set">Scrivi nelle celle selezionate</button><button type="button" class="ds-btn sec" data-u="mx-clear">Cancella (Canc)</button>
   <button type="button" class="ds-btn sec" data-u="mx-down" title="Ctrl+D">Riempi in basso</button><button type="button" class="ds-btn sec" data-u="mx-right" title="Ctrl+R">Riempi a destra</button>
   <button type="button" class="ds-btn sec" data-u="undo" title="Ctrl+Z">Annulla</button><button type="button" class="ds-btn sec" data-u="redo" title="Ctrl+Y">Ripeti</button></div>
  <div class="mx-bar"><label>Copia <select data-mx="src">${DAYS.map(g=>`<option value="${g}">${DL[g]}</option>`).join('')}</select> su</label><span class="att-days">${DAYS.map(g=>`<label><input type="checkbox" data-mxt="${g}">${DL[g]}</label>`).join('')}</span><button type="button" class="ds-btn sec" data-u="mx-copyday">Copia il giorno</button>
   <button type="button" class="ds-btn sec" data-u="mx-copyweek" title="Copia tutta la settimana negli appunti (si incolla in Excel o in un’altra matrice)">Copia la settimana</button>
   ${others.length?`<select data-mx="from" aria-label="Copia la matrice da un’altra attività"><option value="">Copia la matrice da…</option>${others.map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select>`:''}</div>
  <p class="u-note mx-sel" aria-live="polite">${sel.size?`Selezionate ${sel.size} celle`:'Clic su una cella; trascina per un rettangolo; Ctrl+clic aggiunge; Maiusc+clic allarga. Scrivi un numero e Invio, Canc cancella, Ctrl+C / Ctrl+V anche da Excel.'}</p>
  <div class="mx-wrap"><table class="mx" tabindex="0" aria-label="Matrice dell'attività: righe = orari, colonne = giorni"><thead><tr><th class="mx-t"></th>${head}</tr></thead><tbody>${body}</tbody></table></div>
  <table class="mx-tot" aria-label="Totali per giorno"><tbody>${foot}</tbody></table>
  <p class="u-note">${sum}</p>
  ${T.incompatibili.length?`<div class="u-alert warn">${T.incompatibili.slice(0,8).map(x=>esc(x.msg)).join('<br>')}${T.incompatibili.length>8?`<br>… e altre ${T.incompatibili.length-8}`:''}</div>`:''}
  ${Object.keys(T.hidden).length?`<p class="u-note">${Object.keys(T.hidden).map(g=>DL[g]).join(', ')}: negozio chiuso, le fasce con orario relativo all’apertura non si applicano.</p>`:''}
  <details class="mx-rel"${list?' open':''}><summary>Fasce salvate e orari relativi all’apertura</summary>${list||'<p class="u-note">Nessuna fascia.</p>'}
   <div class="mx-bar"><select data-mx="rg" aria-label="Giorno">${DAYS.map(g=>`<option value="${g}">${DL[g]}</option>`).join('')}</select><label>dalle <input data-mx="rda" size="6" placeholder="A-60"></label><label>alle <input data-mx="ra" size="6" placeholder="A"></label>${tipo==='fabbisogno'?'<label>persone <input data-mx="rv" size="6" placeholder="2 · 1-3"></label>':''}<button type="button" class="ds-btn sec" data-u="mx-addrel">Aggiungi la fascia</button></div>
   <p class="u-note">Orari fissi (07:00) o relativi: <b>A</b> = apertura, <b>C</b> = chiusura; <b>A-60</b> = un’ora prima dell’apertura, <b>C+30</b> = mezz’ora dopo la chiusura. I relativi seguono da soli le aperture speciali e le domeniche.</p></details></div>`;}
function mxCommit(ctx,box,changes){if(!changes||!Object.keys(changes).length)return;mutate(D=>{const a=R.byId(D,ctx.sel);if(!a)return;const {open,gran}=mxGeo(D,a);X.write(a,X.apply(a,open,gran,changes));});}
function mxPaint(box,ctx){const D=st(),a=R.byId(D,ctx.sel);if(!a)return;const m=mxCtx(ctx,a),{slots,gran}=mxGeo(D,a),S=mxSel(m,slots),k=new Set(S.map(([g,sl])=>g+'|'+sl));
 box.querySelectorAll('.mx-c').forEach(td=>td.classList.toggle('on',k.has(td.dataset.g+'|'+td.dataset.s)));
 const n=box.querySelector('.mx-sel');if(n&&S.length)n.textContent=`Selezionate ${S.length} celle (${h(S.length*gran)} per persona)`;}
function mxLast(m){return m.rects[m.rects.length-1];}
function mxBounding(m){const r=mxLast(m);return r?{g0:r.g0,g1:r.g1,s0:r.s0,s1:r.s1}:null;}
function mxTopLeft(m,slots){const r=mxLast(m);if(!r)return null;return {g:DAYS[Math.min(DAYS.indexOf(r.g0),DAYS.indexOf(r.g1))],sl:slots[Math.min(slots.indexOf(r.s0),slots.indexOf(r.s1))]};}
function mxAction(act,b,ctx,box){const D=st(),a=R.byId(D,ctx.sel);if(!a)return;const m=mxCtx(ctx,a),{open,gran,slots}=mxGeo(D,a),{cells}=X.cellsOf(a,open,gran),tipo=a.matrice?.tipo||'fabbisogno';
 if(act==='mx-set'){const raw=box.querySelector('[data-mx="val"]')?.value||'',v=X.parseVal(raw,tipo);if(v===undefined){root.alert?.(`«${raw}» non è un valore valido. Esempi: 2 · 1-3 · 1/2/3.`);return;}
  const S=mxSel(m,slots);if(!S.length){root.alert?.('Seleziona prima le celle.');return;}return mxCommit(ctx,box,X.fill(S,v));}
 if(act==='mx-clear')return mxCommit(ctx,box,X.fill(mxSel(m,slots),null));
 if(act==='mx-down'||act==='mx-right'){const r=mxBounding(m);if(!r)return;return mxCommit(ctx,box,X.fillFrom(cells,DAYS,slots,r,act==='mx-right'?'destra':'basso'));}
 if(act==='mx-copyday'){const src=box.querySelector('[data-mx="src"]')?.value,T=[...box.querySelectorAll('[data-mxt]:checked')].map(x=>x.dataset.mxt);if(!T.length){root.alert?.('Spunta i giorni su cui copiare.');return;}
  return mutate(D=>{const x=R.byId(D,ctx.sel);if(x)X.write(x,X.copyDay(x,open,src,T));});}
 if(act==='mx-copyweek'){const t=X.toTSV(cells,DAYS,slots,{g0:'LUN',g1:'DOM',s0:slots[0],s1:slots[slots.length-1]},tipo);ctx.mxClip=t;try{root.navigator?.clipboard?.writeText?.(t);}catch(_){}
  const n=box.querySelector('.mx-sel');if(n)n.textContent='Settimana copiata: incollala in Excel o, selezionata la prima cella in alto a sinistra di un’altra matrice, con Ctrl+V.';return;}
 if(act==='mx-delband'){const g=b.dataset.g,i=+b.dataset.i;return mutate(D=>{const x=R.byId(D,ctx.sel),L=x?.matrice?.giorni?.[g];if(!L)return;L.splice(i,1);if(!L.length)delete x.matrice.giorni[g];});}
 if(act==='mx-addrel'){const q=s=>box.querySelector(`[data-mx="${s}"]`)?.value||'',g=q('rg'),da=q('rda').trim().toUpperCase(),al=q('ra').trim().toUpperCase(),v=tipo==='fabbisogno'?X.parseVal(q('rv'),tipo):[1,1,1];
  if(!v){root.alert?.('Indica quante persone servono (es. 2 oppure 1-3).');return;}
  const band=tipo==='fabbisogno'?{da,a:al,min:v[0],des:v[1],max:v[2]}:{da,a:al},test=JSON.parse(JSON.stringify(a));test.matrice=test.matrice||R.blankMatrix();(test.matrice.giorni[g]=test.matrice.giorni[g]||[]).push(band);
  const errs=R.validate(test,open).filter(e=>e.startsWith(g+':')||e.startsWith(g+' '));if(errs.length){root.alert?.(errs.join('\n'));return;}
  return mutate(D=>{const x=R.byId(D,ctx.sel);x.matrice=x.matrice||R.blankMatrix();(x.matrice.giorni[g]=x.matrice.giorni[g]||[]).push(band);});}}
function mxRestore(box,ctx){const w=box.querySelector('.mx-wrap');if(w&&ctx.mx?.scroll)w.scrollTop=ctx.mx.scroll;if(ctx.mxFocus){const t=box.querySelector('.mx');if(t&&document.activeElement!==t)t.focus({preventScroll:true});}}
function mxBind(box,ctx){let drag=false;const cellOf=e=>{const td=e.target.closest?.('.mx-c');return td&&box.contains(td)?{g:td.dataset.g,sl:+td.dataset.s}:null;};
 const geo=()=>{const D=st(),a=R.byId(D,ctx.sel);return a?{D,a,m:mxCtx(ctx,a),...mxGeo(D,a)}:null;};
 box.addEventListener('mousedown',e=>{const c=cellOf(e);if(!c)return;const G=geo();if(!G)return;e.preventDefault();box.querySelector('.mx')?.focus({preventScroll:true});ctx.mxFocus=true;const m=G.m;
  if((e.ctrlKey||e.metaKey))m.rects.push({g0:c.g,s0:c.sl,g1:c.g,s1:c.sl});else if(e.shiftKey&&m.anchor)m.rects=[{g0:m.anchor.g,s0:m.anchor.sl,g1:c.g,s1:c.sl}];else m.rects=[{g0:c.g,s0:c.sl,g1:c.g,s1:c.sl}];
  if(!e.shiftKey)m.anchor=c;drag=true;mxPaint(box,ctx);});
 box.addEventListener('mouseover',e=>{if(!drag)return;const c=cellOf(e);if(!c)return;const G=geo();const r=G&&mxLast(G.m);if(!r)return;r.g1=c.g;r.s1=c.sl;mxPaint(box,ctx);});
 document.addEventListener('mouseup',()=>{drag=false;});
 box.addEventListener('dblclick',e=>{if(cellOf(e))box.querySelector('[data-mx="val"]')?.focus();});
 box.addEventListener('scroll',e=>{if(e.target.classList?.contains('mx-wrap')&&ctx.mx)ctx.mx.scroll=e.target.scrollTop;},true);
 box.addEventListener('focusout',e=>{if(e.target.classList?.contains('mx')&&!box.contains(e.relatedTarget))ctx.mxFocus=false;});
 box.addEventListener('keydown',e=>{const t=e.target;
  if(t.matches?.('[data-mx="val"]')&&e.key==='Enter'){e.preventDefault();ctx.mxFocus=true;mxAction('mx-set',t,ctx,box);return;}
  if(!t.classList?.contains('mx'))return;const G=geo();if(!G)return;const {m,slots,open,gran}=G,k=e.key,ctrl=e.ctrlKey||e.metaKey;
  if(k==='Delete'||k==='Backspace'){e.preventDefault();ctx.mxFocus=true;mxAction('mx-clear',t,ctx,box);return;}
  if(ctrl&&(k==='d'||k==='D'||k==='r'||k==='R')){e.preventDefault();ctx.mxFocus=true;mxAction(k.toLowerCase()==='d'?'mx-down':'mx-right',t,ctx,box);return;}
  if(ctrl&&(k==='a'||k==='A')){e.preventDefault();m.rects=[{g0:'LUN',s0:slots[0],g1:'DOM',s1:slots[slots.length-1]}];m.anchor={g:'LUN',sl:slots[0]};mxPaint(box,ctx);return;}
  if(ctrl&&/^[zy]$/i.test(k)){setTimeout(()=>{ctx.mxFocus=true;U.rerender();},0);return;}
  if(k.startsWith('Arrow')){e.preventDefault();const r=mxLast(m)||{g0:'LUN',s0:slots[0],g1:'LUN',s1:slots[0]},cur=e.shiftKey?{g:r.g1,sl:r.s1}:(m.anchor||{g:r.g0,sl:r.s0});
   let i=DAYS.indexOf(cur.g),j=slots.indexOf(cur.sl);if(k==='ArrowLeft')i=Math.max(0,i-1);if(k==='ArrowRight')i=Math.min(6,i+1);if(k==='ArrowUp')j=Math.max(0,j-1);if(k==='ArrowDown')j=Math.min(slots.length-1,j+1);
   const c={g:DAYS[i],sl:slots[j]};if(e.shiftKey){r.g1=c.g;r.s1=c.sl;m.rects=[r];}else{m.anchor=c;m.rects=[{g0:c.g,s0:c.sl,g1:c.g,s1:c.sl}];}mxPaint(box,ctx);
   box.querySelector(`.mx-c[data-g="${c.g}"][data-s="${c.sl}"]`)?.scrollIntoView?.({block:'nearest'});return;}
  if(k==='Enter'){e.preventDefault();box.querySelector('[data-mx="val"]')?.focus();return;}
  if(!ctrl&&!e.altKey&&k.length===1&&/[0-9xX✓\-\/]/.test(k)){e.preventDefault();const v=box.querySelector('[data-mx="val"]');if(v){v.value=k;v.focus();}}});
 box.addEventListener('copy',e=>{if(!e.target.classList?.contains('mx'))return;const G=geo();if(!G)return;const r=mxBounding(G.m);if(!r)return;const {cells}=X.cellsOf(G.a,G.open,G.gran);
  const txt=X.toTSV(cells,DAYS,G.slots,r,G.a.matrice?.tipo||'fabbisogno');ctx.mxClip=txt;e.clipboardData?.setData('text/plain',txt);e.preventDefault();});
 box.addEventListener('paste',e=>{if(!e.target.classList?.contains('mx'))return;const G=geo();if(!G)return;e.preventDefault();const at=mxTopLeft(G.m,G.slots);if(!at){root.alert?.('Seleziona la cella da cui incollare.');return;}
  const txt=e.clipboardData?.getData('text/plain')||ctx.mxClip||'',r=X.pasteTSV(txt,DAYS,G.slots,at,G.a.matrice?.tipo||'fabbisogno');
  if(r.errors.length){root.alert?.(r.errors.slice(0,6).join('\n')+(r.errors.length>6?`\n… e altri ${r.errors.length-6}`:'')+'\nNiente incollato: correggi i valori e riprova.');return;}
  ctx.mxFocus=true;mxCommit(ctx,box,r.changes);if(r.skipped){const n=box.querySelector('.mx-sel');if(n)n.textContent=`${r.skipped} valori fuori dalla matrice non incollati.`;}});
 box.addEventListener('change',e=>{const t=e.target;if(!t.matches?.('[data-mx="from"]'))return;const id=t.value;t.value='';if(!id)return;
  mutate(D=>{const x=R.byId(D,ctx.sel),src=R.byId(D,id);if(x&&src){x.matrice=x.matrice||R.blankMatrix();x.matrice.giorni=JSON.parse(JSON.stringify(src.matrice?.giorni||{}));}});});}

function mutate(fn){U.commit(D=>{fn(D);R.ensure(D);});}
function setField(a,k,v){const p=k.split('.');let o=a;for(let i=0;i<p.length-1;i++){o[p[i]]=o[p[i]]||{};o=o[p[i]];}o[p[p.length-1]]=v;}
/** D-412: «Elimina» toglie davvero, per un giorno, per la settimana aperta o per sempre; un clic su «Annulla» rimette tutto. */
function doRemove(id,dove,data){const a=R.byId(st(),id);if(!a)return;const nome=a.nome,w=st().week_start;let res=null;
 {const t=JSON.parse(JSON.stringify({attivita_v100:st().attivita_v100,entries:st().entries,week_archive:st().week_archive,week_start:w,week_status:st().week_status,week_status_by_week:st().week_status_by_week}));const p=R.removeScope(t,id,dove,data);
  if(!p.ok){root.alert?.(p.msg);return;}}
 mutate(D=>{res=R.removeScope(D,id,dove,data);});if(!res?.ok)return;
 try{DAYS.forEach(g=>root.renderDay?.(g));}catch(_){}
 const D=st(),open=R.openFromCfg(D),out=new Set();
 for(const t of res.turni){const r=(D.entries?.[t.g]||[]).find(x=>x?.dipendente===t.nome),o=open(t.g);if(!r||!o)continue;
  for(const i of [1,2,3,4]){const x=R.pt(r['e'+i]),y=R.pt(r['u'+i]);if(x<0||y<=x||(x>=o.a&&y<=o.b))continue;if(!R.outsideCovered(D,r,{a:x,b:y},o)&&!root.GOPVFuori?.allowed?.(D,null,t.g,t.nome,x,y,o))out.add(t.g+' '+t.nome);}}
 const dg=data?DL[R.dayCode(data)]+' '+data.slice(8)+'/'+data.slice(5,7):'';
 const txt=`«${nome}» ${dove==='giorno'?'eliminata '+dg:dove==='settimana'?'eliminata da questa settimana':res.archiviata?'eliminata; resta leggibile solo nelle settimane già validate o pubblicate':'eliminata per sempre'}.`
  +(res.turni.length?` Tolta da ${res.turni.length} ${res.turni.length===1?'turno':'turni'}, gli orari non cambiano.`:'')
  +(out.size?` Ora ${out.size===1?'un turno è':out.size+' turni sono'} fuori dall’orario di apertura: ${[...out].slice(0,4).join(', ')}${out.size>4?'…':''}.`:'');
 if(root.GOPVCancella?.undoToast)root.GOPVCancella.undoToast(txt);else root.notify?.(txt);return res;}
function askRemove(id,pre){const D=st(),a=R.byId(D,id);if(!a||document.getElementById('att-rem'))return;const w=D.week_start,fin=!!root.GOPVCancella?.isFinal?.(D);
 const occ=w?weekOcc(D).filter(o=>o.id===id):[],days=occ.filter(o=>o.data),dl=iso=>DL[R.dayCode(iso)]+' '+iso.slice(8)+'/'+iso.slice(5,7);
 const opt=(k,t,d,ok)=>`<label class="c406-o${ok?'':' off'}"><input type="radio" name="attrem" value="${k}" ${ok?'':'disabled'}><span><b>${t}</b><small>${d}</small></span></label>`;
 const no=fin?'La settimana aperta è già validata o pubblicata.':'Non è in programma questa settimana.';
 const box=document.createElement('dialog');box.id='att-rem';box.className='gopv82-dialog c406';box.setAttribute('aria-labelledby','att-rem-t');
 box.innerHTML=`<h2 id="att-rem-t">Elimina «${esc(a.nome)}»</h2><p>Da dove la togli?</p>
 ${opt('giorno',`Solo un giorno ${days.length&&!fin?`<select data-att-rem-day aria-label="Giorno">${days.map(o=>`<option value="${o.data}" ${o.data===pre?'selected':''}>${esc(dl(o.data))}</option>`).join('')}</select>`:''}`,days.length&&!fin?'Gli altri giorni e le altre settimane non cambiano.':no,days.length>0&&!fin)}
 ${opt('settimana','Tutta questa settimana','Dalla prossima settimana torna come prima.'+(occ.length&&!fin?'':' '+no),occ.length>0&&!fin)}
 ${opt('sempre','Per sempre','Sparisce dal catalogo e da tutte le settimane non ancora pubblicate. Quelle validate o pubblicate restano come sono.',true)}
 <p class="u-note">Viene tolta anche dai turni già scritti; gli orari dei turni non cambiano. Dopo puoi tornare indietro con «Annulla».</p>
 <div class="gopv82-actions"><button type="button" class="ds-btn sec" data-c="no">Chiudi</button><button type="button" class="ds-btn danger" data-c="si" disabled>Elimina</button></div>`;
 document.body.append(box);const go=box.querySelector('[data-c="si"]'),sel=box.querySelector('[data-att-rem-day]');
 box.addEventListener('change',e=>{if(e.target===sel)box.querySelector('input[value="giorno"]').checked=true;go.disabled=!box.querySelector('input:checked');});
 box.addEventListener('close',()=>box.remove());box.querySelector('[data-c="no"]').onclick=()=>box.close();
 go.onclick=()=>{const k=box.querySelector('input:checked')?.value,d=sel?.value;if(!k)return;box.close();if(st().week_start!==w)return;doRemove(id,k,k==='giorno'?d:undefined);};
 box.showModal();}
function action(act,b,e,ctx,box){const D=st(),a=R.byId(D,ctx.sel);
 if(act==='att-sel'){ctx.sel=b.dataset.id;U.rerender();return;}
 if(!a)return;
 if(act.startsWith('mx-'))return mxAction(act,b,ctx,box||b.closest("[data-screen]"));
 if(act==='att-who'){const w=b.dataset.w;ctx.whoId=a.id;if(w==='reparto'){ctx.who='reparto';U.rerender();return;}
  return mutate(()=>{const P=a.persone=a.persone||{};ctx.who=w==='scelti'?'scelti':null;P.tutti=w==='tutti';});}
 if(act==='att-rm'){const k=b.dataset.k,n=b.dataset.n;return mutate(()=>{const P=a.persone=a.persone||{};P[k]=(P[k]||[]).filter(x=>x!==n);});}
 if(act==='att-dup')return mutate(D=>{const r=R.duplicate(D,a.id);if(r.ok)ctx.sel=r.id;});
 if(act==='att-state')return mutate(D=>R.setState(D,a.id,b.dataset.s));
 if(act==='att-del')return askRemove(a.id);
 if(act==='att-skip')return doRemove(a.id,'giorno',b.dataset.d);
 if(act==='att-unex')return mutate(D=>R.clearException(D,a.id,b.dataset.d));
 if(act==='att-move')return void (async()=>{const d0=b.dataset.d,ask=root.GOPVDialog,v=String(await ask.prompt('Nuova data\nGiorno/mese/anno',{value:d0.split('-').reverse().join('/'),ok:a.modalita==='fissa'?'Avanti':'Sposta'})||'').trim();if(!v)return;
  const g=v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/),nd=g?`${g[3]}-${g[2].padStart(2,'0')}-${g[1].padStart(2,'0')}`:v;if(!realDate(nd))return void ask.say('Data non valida\nScrivila come 24/12/2026.');
  const t=a.modalita==='fissa'?await ask.prompt('Nuovo orario\nPer esempio 10:00-13:00. Vuoto = resta com’è.',{ok:'Sposta'}):'';if(t===null)return;
  const m=String(t||'').match(/(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/);mutate(D=>R.setException(D,a.id,{data:d0,tipo:'sposta',nuova_data:nd,ora_da:m?hm(m[1]):'',ora_a:m?hm(m[2]):''}));})();
 if(act==='att-series')return void (async()=>{const t=await root.GOPVDialog.prompt(a.modalita==='fissa'?'Nuovo orario da questa settimana in poi\nPer esempio 07:00-11:00':'Nuova durata da questa settimana in poi\nIn minuti',{ok:'Cambia'});if(!t)return;
  const m=String(t).match(/(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/),campi=m?{ora_da:hm(m[1]),ora_a:hm(m[2])}:a.modalita==='fascia'?{durata_min:+t}:{monte_min:+t};
  mutate(D=>{const r=R.changeSeriesFrom(D,a.id,D.week_start,campi);if(!r.ok)root.alert?.((r.errors||['Valore non valido.']).join('\n'));});})();}
function realDate(x){const t=/^\d{4}-\d\d-\d\d$/.test(x)?new Date(x+'T12:00:00Z'):null;return !!t&&!isNaN(t)&&t.toISOString().slice(0,10)===x;}
function bind(box,ctx){mxRestore(box,ctx);if(box.__att)return;box.__att=true;if(X)mxBind(box,ctx);
 box.addEventListener('toggle',e=>{const d=e.target;if(d?.dataset?.attDet)ctx[d.dataset.attDet]=d.open;},true);
 box.addEventListener('change',e=>{const t=e.target,D=st();
  if(t.matches('[data-u-tpl]')){const v=t.value;t.value='';if(!v)return;return void (async()=>{const nome=v==='__vuota'?String(await root.GOPVDialog.prompt('Nome dell’attività',{ok:'Crea'})||'').trim():v;if(!nome)return;
   const base=R.blank({nome,ricorrenza:{tipo:'giorni',giorni:['LUN'],ogni_n:2,inizio:'',date:[],giorno_mese:1},modalita:'fissa',ora_da:'07:00',ora_a:'09:00'});
   if(/web|amministrativ/i.test(nome))Object.assign(base,{modalita:'monte_giorno',monte_min:120});if(/riassort/i.test(nome))base.presidio_vendita=true;if(/formazione|riunion/i.test(nome))Object.assign(base,{ora_da:'09:00',ora_a:'11:00',ricorrenza:{tipo:'una_tantum',date:[D.week_start||''],giorni:[]}});
   mutate(D=>{const r=R.upsert(D,base);if(r.ok)ctx.sel=r.id;});})();}
  if(t.matches('[data-u-arch]')){ctx.arch=t.checked;U.rerender();return;}
  const a=R.byId(D,ctx.sel);if(!a)return;
  if(t.matches('[data-att-follow]')){const o=baseOpen(D,a);if(t.checked){const v=R.toRel(a.ora_da,a.ora_a,o)||{ora_da:'A-30',ora_a:'A'};mutate(()=>Object.assign(a,v));}
   else mutate(()=>{const x=R.resolveT(a.ora_da,o),y=R.resolveT(a.ora_a,o);a.ora_da=R.hh(Math.max(0,x));a.ora_a=R.hh(Math.min(1440,Math.max(y,x+15)));});return;}
  if(t.dataset.rel){const k=t.dataset.rel,q=x=>box.querySelector(`[data-rel="${k}"][data-part="${x}"]`)?.value,n=Math.max(0,Math.min(600,Math.round(Number(q('n'))||0))),ref=q('ref')||'A-';mutate(()=>{a[k]=n?ref+n:ref[0];});return;}
  if(t.dataset.attAdd!=null){const k=t.dataset.attAdd,n=t.value;t.value='';if(!n)return;mutate(()=>{const P=a.persone=a.persone||{};for(const [r] of ROLES.slice(1))if(r!==k)P[r]=(P[r]||[]).filter(x=>x!==n);
    if(!(P[k]||[]).includes(n))(P[k]=P[k]||[]).push(n);});return;}
  if(t.dataset.attRep!=null){const g=t.value;if(!g)return;const T=D.turni_db||{};const ppl=Object.keys(T).filter(n=>String(T[n]?.gruppo_presidio||'')===g);
   mutate(()=>{const P=a.persone=a.persone||{};P.tutti=false;const esc0=new Set([...(P.escluse||[]),...(P.obbligatorie||[]),...(P.preferenziali||[])]);P.abilitate=[...new Set([...(P.abilitate||[]),...ppl.filter(n=>!esc0.has(n))])];ctx.who='scelti';ctx.whoId=a.id;});return;}
  if(t.dataset.day){mutate(()=>{const r=a.ricorrenza=a.ricorrenza||{};const s=new Set(r.giorni||[]);t.checked?s.add(t.dataset.day):s.delete(t.dataset.day);r.giorni=DAYS.filter(g=>s.has(g));});return;}
  if(t.dataset.role!=null){const n=t.dataset.role;mutate(()=>{const P=a.persone=a.persone||{};for(const [k] of ROLES.slice(1))P[k]=(P[k]||[]).filter(x=>x!==n);if(t.value)(P[t.value]=P[t.value]||[]).push(n);});return;}
  if(t.dataset.resp!=null){const n=t.dataset.resp;mutate(()=>{const P=a.persone=a.persone||{};P.responsabili=(P.responsabili||[]).filter(x=>x!==n);if(t.checked)P.responsabili.push(n);});return;}
  const k=t.dataset.f;if(!k)return;let v=t.type==='checkbox'?t.checked:t.value;
  if(t.type==='number'||['priorita'].includes(k))v=Number(v)||0;if(k==='ricorrenza.date')v=String(v).split(/[,;\s]+/).filter(x=>/^\d{4}-\d\d-\d\d$/.test(x));
  if(t.type==='time')v=hm(v);
  mutate(()=>{setField(a,k,v);if(k==='persone_min'&&v>0){if((+a.persone_desiderate||0)<v)a.persone_desiderate=v;if(a.persone_max!=null&&a.persone_max!==''&&(+a.persone_max||0)<v)a.persone_max=v;}if(k==='modalita'&&v==='matrice'){a.matrice=a.matrice||R.blankMatrix();a.ricorrenza=Object.assign({},a.ricorrenza,{tipo:['giorni','settimanale','ogni_n_settimane','periodo','giornaliera'].includes(a.ricorrenza?.tipo)?(a.ricorrenza.tipo==='ogni_n_settimane'||a.ricorrenza.tipo==='periodo'?a.ricorrenza.tipo:'settimanale'):a.ricorrenza?.tipo,giorni:[]});}});});}

if(typeof document!=='undefined'&&!document.getElementById('att100-css')){const s=document.createElement('style');s.id='att100-css';s.textContent=`
.att-wrap{display:grid;grid-template-columns:minmax(220px,290px) minmax(0,1fr);gap:14px;align-items:start}.att-list{display:flex;flex-direction:column;gap:4px}
.att-row{display:grid;grid-template-columns:14px 1fr;gap:2px 8px;text-align:left;border:1px solid #d6e2ec;border-radius:8px;background:#fff;padding:7px 9px;cursor:pointer}
.att-row.on{border-color:var(--ds-acc,#1f5fbf);box-shadow:0 0 0 2px var(--ds-acc-bg,#e8f0fb)}.att-row small{grid-column:2;color:#4a5866}.att-row .dot{width:12px;height:12px;border-radius:50%;margin-top:3px}
.att-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px 12px;margin-bottom:6px}.att-f{display:flex;flex-direction:column;gap:3px;font-size:var(--ds-fs-sm,13px)}.att-f>span{font-weight:600}.att-f small{color:#4a5866}
.att-rel{display:flex;gap:5px;align-items:center;font-weight:400}.att-rel input{width:64px}.att-follow small{display:block;color:#4a5866}.att-c{display:flex;gap:6px;align-items:center;font-size:13px}.att-days{display:flex;gap:6px;flex-wrap:wrap}.att-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.att-det{min-width:0}.att-card{min-width:0;overflow-x:auto}.att-card h3{margin:14px 0 6px;font-size:var(--ds-fs,14px);padding-top:10px;border-top:1px solid var(--ds-line,#e3e8ef)}.att-card h3:first-of-type{border-top:0;padding-top:0}.att-head-sel select{font-weight:600}.att-people select{min-width:140px}.att-bal td.n{text-align:right}.att-bal tr.tot td{font-weight:700;border-top:1px solid #c9d6e2}
.att-segs{display:inline-flex;border:1px solid #c9d6e2;border-radius:8px;overflow:hidden;margin:2px 0 6px}.att-seg{border:0;border-right:1px solid #c9d6e2;background:#fff;padding:6px 12px;font:600 13px var(--ds-font,inherit);cursor:pointer;color:#1f2b36}.att-seg:last-child{border-right:0}.att-seg.on{background:var(--ds-acc,#1f5fbf);color:#fff}
.att-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:2px 0 8px}.att-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 4px 2px 9px;border-radius:12px;background:#eef3f9;border:1px solid #d6e2ec;font-size:13px}.att-chip button{border:0;background:transparent;cursor:pointer;font-size:14px;line-height:1;padding:0 4px;color:#4a5866}.att-chip.todo{background:#fff4e0;border-color:#f0c36d;padding-right:9px}
.att-sub{font-size:13px;font-weight:600;margin:6px 0 2px}.att-more{margin:10px 0;border:1px solid var(--ds-line,#e3e8ef);border-radius:8px;padding:6px 10px;background:#fbfcfd}.att-more>summary{cursor:pointer;font-weight:600;padding:2px 0}.att-more[open]>summary{margin-bottom:8px}
.mx-box{margin:6px 0 10px}.mx-bar{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;margin:6px 0;font-size:13px}.mx-bar input,.mx-bar select{font-size:13px}
.mx-wrap{max-height:520px;overflow:auto;border:1px solid #d6e2ec;border-radius:8px;background:#fff}
.mx{border-collapse:separate;border-spacing:0;font-size:12px;user-select:none;outline:none;min-width:100%}.mx:focus{box-shadow:inset 0 0 0 2px #3F245D55}
.mx th{position:sticky;top:0;background:#f4f7fa;z-index:2;font-weight:600;padding:3px 6px;border-bottom:1px solid #c9d6e2;text-align:center}.mx thead th small{display:block;font-weight:400;color:#4a5866}
.mx tbody th.mx-t{position:sticky;left:0;top:auto;z-index:1;background:#f4f7fa;text-align:right;font-weight:400;color:#4a5866;padding:0 6px;white-space:nowrap}.mx tbody th.hr{color:#1f2b36;font-weight:600}
.mx-c{min-width:56px;height:20px;text-align:center;border-right:1px solid #eef2f6;border-bottom:1px solid #eef2f6;cursor:cell}
.mx-c.out{background:repeating-linear-gradient(135deg,#f6f8fa 0 4px,#eef2f6 4px 8px)}.mx-c.cl{background:#e6eaee}
.mx-c.v{background:color-mix(in srgb,var(--c) 30%,#fff);font-weight:600}.mx-c.v.out{background:color-mix(in srgb,var(--c) 22%,#eef2f6)}
.mx-c.on{box-shadow:inset 0 0 0 2px #3F245D;background-color:#e7defa}.mx-c.bad{color:#a01818;text-decoration:underline wavy #d33}
.mx,.mx-tot{table-layout:fixed;min-width:100%;border-collapse:separate;border-spacing:0;font-size:12px}.mx th.mx-t,.mx-tot th{width:96px}.mx-tot{margin-top:2px;border:1px solid #d6e2ec;border-radius:8px}.mx-tot td{text-align:center;background:#f9fbfc;padding:2px 4px;font-size:11.5px;border-bottom:1px solid #eef2f6}.mx-tot th{position:static;background:#f4f7fa;text-align:right;font-weight:400;color:#4a5866;padding:2px 6px}
.mx-band{display:inline-flex;gap:4px;align-items:center;border:1px solid #d6e2ec;border-radius:6px;padding:1px 4px;margin:2px;font-size:12px}.mx-band.rel{border-color:#3F245D88}.mx-band button{border:0;background:none;cursor:pointer;color:#a01818}
.mx-rel summary{cursor:pointer;font-size:13px;margin:6px 0}
@media (max-width:900px){.att-wrap{grid-template-columns:1fr}}`;document.head.append(s);}

U.screen({id:'att100',title:'Catalogo attività',panels:['att100'],render,bind,action,
 sig:(D,c)=>JSON.stringify([c.sel,c.arch,D.week_start,D.attivita_v100,Object.keys(D.turni_db||{}),D.gruppi_presidio?.map(g=>g.nome),D.scheduler_cfg?.chiuso_gg,
  Object.values(D.entries||{}).map(L=>(L||[]).map(r=>[r?.dipendente,r?.attivita,r?.causale]))])});
// Revisione schede 19/12: il bilancio delle ore è nella pagina «Lavori della settimana» (settimana101.js); apri un'attività dal programma della settimana.
root.GOPV100Att={balanceHtml,askRemove,doRemove};
root.gopvOpenAttivita=function(id){const s=U.screens?.find(x=>x.id==='att100');if(s&&id)U.ctxFor(s).sel=id;return root.gopvShowAttivita();};
root.gopvShowAttivita=function(){let p=document.getElementById('p-att100');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-att100';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;};
// Annulla/Ripeti ricostruiscono la pagina con switchTab(pannello attivo): i pannelli GOPVUI aggiunti dopo (attività, Excel unico,
// resoconto) non erano conosciuti e la pagina tornava alla home. Qui si riaprono gli stessi pannelli.
if(typeof root.switchTab==='function'&&!root.switchTab.__att100){const prev=root.switchTab,MAP={att100:'gopvShowAttivita',master98:'gopvShowMaster',res99:'gopvShowResoconto'};
 root.switchTab=function(id){const f=MAP[id]&&root[MAP[id]];if(typeof f==='function')return f();return prev.apply(this,arguments);};root.switchTab.__att100=true;}
})(typeof window!=='undefined'?window:globalThis);
