/* Regole e presidi (UI 90, rivista in Fase 7).
 * Impostazione «elenco + dettaglio»: a sinistra ogni argomento è riassunto in una frase con i valori in uso
 * (si legge tutto senza aprire nulla); a destra i comandi del solo argomento scelto. Prima (Fase 6) tutte le regole
 * erano aperte insieme: 67 comandi nella prima schermata.
 * Percorsi dati invariati: scheduler_cfg.rules_v61.{vincoli,limiti}, scheduler_cfg.presidio_*, gruppi_presidio.
 * Orari di apertura: fonte unica GOPVOpening (opening90.js, BUG-007); eccezioni per data = eventi della Produttività.
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {DAYS,DAY_LONG,esc,fmt}=U;
let ctx=null;
const R='scheduler_cfg.rules_v61.',V=R+'vincoli.',L=R+'limiti.';
const get=(D,path)=>path.split('.').reduce((o,k)=>o?o[k]:undefined,D);
const MODES=[['hard','Obbligatoria'],['soft','Preferibile'],['off','Disattivata']];
const mlab=v=>({hard:'obbligatoria',soft:'preferibile',off:'disattivata'}[v||'soft']);
const n=v=>v==null||v===''?'—':String(v).replace('.',',');

// Regole: [percorso modalità, nome, spiegazione, limiti [[percorso, etichetta, min, max, passo, unità]], frase riassuntiva]
const RULES={
 durata:[
  [V+'ore_contrattuali','Ore di contratto','Il totale settimanale coincide con le ore dovute (contratto meno assenze).',[],()=>'ore di contratto'],
  [V+'min_ore_turno','Durata minima del turno','Evita turni troppo corti.',[[L+'min_ore_turno','minimo',1,8,.5,'h']],D=>`turno ≥ ${n(get(D,L+'min_ore_turno'))} h`],
  [V+'max_ore_giorno','Massimo ore al giorno','Impedisce turni più lunghi del limite.',[[L+'max_ore_giorno','massimo',4,10,.5,'h']],D=>`≤ ${n(get(D,L+'max_ore_giorno'))} h al giorno`]],
 riposi:[
  [V+'riposo_11h','Riposo di 11 ore tra due turni','Tra l’uscita di un giorno e l’entrata del successivo.',[],()=>'11 h tra due turni'],
  [V+'riposi_minimi','Riposi settimanali minimi','Giorni liberi garantiti.',[[L+'min_riposi_ft','tempo pieno',0,4,1,'gg'],[L+'min_riposi_pt','part time',0,5,1,'gg']],D=>`${n(get(D,L+'min_riposi_ft'))} riposi (part time ${n(get(D,L+'min_riposi_pt'))})`],
  [V+'riposi_consecutivi','Riposi consecutivi','Affianca i giorni di riposo quando possibile.',[],()=>'riposi affiancati'],
  [V+'max_giorni_consecutivi','Massimo giorni lavorati di fila','Evita sequenze troppo lunghe.',[[L+'max_giorni_consecutivi','massimo',2,7,1,'gg']],D=>`≤ ${n(get(D,L+'max_giorni_consecutivi'))} giorni di fila`]],
 spezzati:[
  [V+'max_spezzati_sett','Spezzati per settimana','Massimo per persona.',[[L+'max_spezzati_sett','massimo',0,7,1,'']],D=>`≤ ${n(get(D,L+'max_spezzati_sett'))} a settimana`],
  [V+'no_spezzato_sotto_6h','Niente spezzato sotto le 6 ore','Un turno breve resta continuo.',[],()=>'mai sotto 6 h'],
  [V+'min_parte_spezzato','Durata minima di ogni parte','Ore minime prima e dopo la pausa.',[[L+'min_parte_spezzato_h','minimo',1,5,.5,'h']],D=>`parti ≥ ${n(get(D,L+'min_parte_spezzato_h'))} h`],
  [V+'parti_turno_con_pausa','Turno con pausa breve (non è uno spezzato)','Con una pausa fino al limite indicato il turno non è uno spezzato: la regola «niente spezzato sotto le 6 ore» non vale e la durata minima di ciascuna parte è preferibile. Scegli «Obbligatoria» per renderla vincolante.',[[L+'pausa_breve_max_min','pausa fino a',15,120,15,'min']],D=>`pausa ≤ ${n(get(D,L+'pausa_breve_max_min'))} min: parti ≥ ${n(get(D,L+'min_parte_spezzato_h'))} h preferibili`],
  [V+'max_pausa_spezzato','Pausa tra le due parti','Intervallo ammesso.',[[L+'min_pausa_spezzato_h','da',0,4,.25,'h'],[L+'max_pausa_spezzato_h','a',.5,6,.25,'h']],D=>`pausa ${n(get(D,L+'min_pausa_spezzato_h'))}–${n(get(D,L+'max_pausa_spezzato_h'))} h`],
  // v97 (P1-2, D-325): massimo per persona a settimana di ogni tipologia (0 = nessun limite); la scheda persona può fissare un valore proprio.
  [V+'tipologie_settimana','Massimo per tipologia di turno','Per persona, nella settimana. 0 = nessun limite. Nella scheda della persona puoi fissare un valore diverso. Mattina = turno che non va oltre metà giornata + 1 h; pomeriggio = che non inizia prima di metà giornata − 1 h. «Obbligatoria» può rendere impossibile coprire aperture o chiusure.',
   [[L+'max_chiusure_sett','chiusure',0,7,1,''],[L+'max_aperture_sett','aperture',0,7,1,''],[L+'max_mattine_sett','mattine',0,7,1,''],[L+'max_pomeriggi_sett','pomeriggi',0,7,1,'']],
   D=>{const t=[['chiusure','max_chiusure_sett'],['aperture','max_aperture_sett'],['mattine','max_mattine_sett'],['pomeriggi','max_pomeriggi_sett']].filter(([,k])=>Number(get(D,L+k))>0).map(([l,k])=>`≤ ${n(get(D,L+k))} ${l}`);return t.length?t.join(', '):'nessun limite per tipologia';}]],
 cassa:[
  [V+'cassa_min','Copertura minima della cassa','Almeno una persona abilitata nelle fasce richieste.',[],()=>'cassa sempre coperta'],
  [V+'cassa_max_ore_persona','Ore di cassa per persona','Distribuisce la cassa (0 = nessun limite).',[[L+'max_ore_cassa_sett_default','massimo',0,40,1,'h']],D=>{const v=Number(get(D,L+'max_ore_cassa_sett_default'));return v>0?`cassa ≤ ${n(v)} h a settimana`:'ore di cassa senza limite';}],
  [V+'chiavi_apertura','Chiavi in apertura','Persone con le chiavi a inizio giornata.',[[L+'apertura_min_chiavi','almeno',0,5,1,'pers.']],D=>`${n(get(D,L+'apertura_min_chiavi'))} con le chiavi in apertura`],
  [V+'chiavi_chiusura','Chiavi in chiusura','Persone con le chiavi a fine giornata.',[[L+'chiusura_min_chiavi','almeno',0,5,1,'pers.']],D=>`${n(get(D,L+'chiusura_min_chiavi'))} in chiusura`]],
 assenze:[
  [V+'ferie_malattia_permessi','Ferie, malattia e permessi','Le assenze approvate bloccano la persona.',[],()=>'assenze approvate'],
  [V+'indisponibilita','Indisponibilità','Giornate o fasce indicate come non disponibili.',[],()=>'indisponibilità'],
  [V+'formazione_fuori_pv','Formazione fuori negozio','Conta le ore ma non il presidio.',[],()=>'formazione'],
  [V+'turni_manual_locked','Turni bloccati','I turni con lucchetto non cambiano.',[],()=>'turni bloccati'],
  [V+'turni_manual_preferred','Turni preferiti','Colab prova a conservarli.',[],()=>'turni preferiti']],
 equita:[
  [V+'equita_chiusure','Distribuire le chiusure','In base allo storico delle settimane.',[],()=>'chiusure'],
  [V+'equita_weekend','Distribuire sabati e domeniche','In base allo storico delle settimane.',[],()=>'weekend'],
  [V+'equita_spezzati','Distribuire gli spezzati','Tra le persone disponibili.',[],()=>'spezzati'],
  [V+'stabilita_post_pubblicazione','Cambiare poco dopo la pubblicazione','Su un orario pubblicato modifica il minor numero di turni.',[],()=>'stabilità dopo la pubblicazione']]};
const CALC=[['scheduler_cfg.freeze_mode','Giorni da conservare','I turni bloccati restano comunque protetti.',[['nessuno','Ricalcola tutti i giorni'],['prima_oggi','Conserva i giorni prima di oggi'],['fino_oggi','Conserva fino a oggi incluso']]],
 ['scheduler_cfg.solver_strategy.mode','Tipo di calcolo','Per settimane complesse lascia il calcolo completo.',[['heavy_colab','Calcolo completo (consigliato)'],['feasible_first','Prima una soluzione possibile'],['diagnostic_30min','Controllo rapido a 30 minuti'],['quality_refine','Migliora una soluzione esistente']]],
 ['scheduler_cfg.solver_strategy.gran_slot_final','Precisione dell’orario','15 minuti è più preciso, 30 minuti più veloce.',[[15,'15 minuti'],[30,'30 minuti']]]];
const CALC_NUM=[['scheduler_cfg.solver_strategy.tempo_max_a_min','Tempo massimo soluzione A','senza straordinari',5,180,1,'min'],['scheduler_cfg.solver_strategy.tempo_max_b_min','Tempo massimo soluzione B','con straordinari',1,90,1,'min'],['scheduler_cfg.solver_strategy.n_workers','Potenza di calcolo','thread Colab',1,16,1,'']];
// Esportazione Zucchetti (D-66): i tre controlli sono sempre obbligatori e il formato data vive nel profilo Zucchetti
// (scheduler_cfg.zucchetti_profile.date_format, letto dall'esportazione). Logica in zucchetti95.js (GOPV95Zuc).
const Z=()=>root.GOPV95Zuc;
const fixed=p=>!!Z()?.isFixed(p);

function ensure(){try{root._v61EnsureRules?.();}catch(_){}}
function setPath(path,val){ensure();U.commit(D=>{let o=D;const ps=path.split('.');for(let i=0;i<ps.length-1;i++)o=o[ps[i]]||(o[ps[i]]={});o[ps.at(-1)]=val;
 if(path==='scheduler_cfg.presidio_min_default'||path===L+'presidio_min_default'){D.scheduler_cfg.presidio_min_default=val;const l=D.scheduler_cfg.rules_v61?.limiti;if(l)l.presidio_min_default=val;}});ensure();}
function mode(D,path,label){const v=get(D,path)||'soft';return `<div class="u-mode" role="group" aria-label="${esc(label||'Modalità')}">${MODES.map(([k,l])=>`<button type="button" class="${v===k?'on '+k:''}" aria-pressed="${v===k}" data-u="mode" data-k="${esc(path+'|'+k)}">${l}</button>`).join('')}</div>`;}
function numIn(D,[path,lab,min,max,step,unit],w=64,noLab){const v=get(D,path);return `<label class="u-switch" title="${esc(lab)}: ${min}–${max}">${noLab?'':`<span class="u-muted">${esc(lab)}</span>`}<input type="text" inputmode="decimal" class="num" data-num="${esc(path)}" data-min="${min}" data-max="${max}" data-step="${step}" value="${esc(v==null?'':String(v).replace('.',','))}" aria-label="${esc(lab)}" style="width:${w}px"><span class="u-muted">${esc(unit)}</span></label>`;}
function sel(D,[p,l,opts]){return `<select data-sel="${esc(p)}" aria-label="${esc(l)}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(get(D,p))===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;}

// ---------- Riassunti ----------
const short=t=>{const [h,m]=String(t).split(':');return m==='00'?String(+h):(+h)+':'+m;};
function openingSummary(D){const parts=[];let i=0;while(i<7){const o=GOPVOpening.base(D,DAYS[i]);const k=o?short(o.a)+'–'+short(o.b):'chiuso';let j=i;
  while(j+1<7){const p=GOPVOpening.base(D,DAYS[j+1]);if((p?short(p.a)+'–'+short(p.b):'chiuso')!==k)break;j++;}
  const lab=d=>d.charAt(0)+d.slice(1).toLowerCase();parts.push((j>i?lab(DAYS[i])+'–'+lab(DAYS[j]):lab(DAYS[i]))+' '+k);i=j+1;}return parts.join(' · ');}
function exceptions(D){const f=D.scheduler_cfg?.presidio_min_fasce||{};return Object.values(f).reduce((a,x)=>a+Object.keys(x||{}).length,0);}
function ruleSummary(D,rows){const on=rows.filter(r=>(get(D,r[0])||'soft')!=='off');if(!on.length)return '<span class="u-muted">tutte disattivate</span>';
 const hard=on.filter(r=>get(D,r[0])==='hard'),soft=on.filter(r=>get(D,r[0])!=='hard');
 return [hard.length?'<b>Obbligatorie:</b> '+hard.map(r=>esc(r[4](D))).join(', '):'',soft.length?'<b>Preferibili:</b> '+soft.map(r=>esc(r[4](D))).join(', '):''].filter(Boolean).join('<br>');}
const STRAT={heavy_colab:'calcolo completo',feasible_first:'prima una soluzione possibile',diagnostic_30min:'controllo rapido',quality_refine:'miglioramento'};
function topics(D){const c=D.scheduler_cfg||{},gs=D.gruppi_presidio||[],ex=exceptions(D),pm=get(D,V+'presidio_min_generale')||'soft';
 return [
  ['negozio','Negozio',esc([D.nome_pv||'nome da completare',D.codice_negozio||'codice da completare'].join(' · '))+` · tempo pieno <b>${esc(n(root.GOPV86?.fullTimeHours?root.GOPV86.fullTimeHours(D):40))} h</b>`],
  ['orari','Orari di apertura',esc(openingSummary(D))],
  ['presidio','Presidio minimo',pm==='off'?'<span class="u-muted">disattivato</span>':`<b>${esc(n(c.presidio_min_default??3))} persone</b> in ogni fascia (${mlab(pm)})${ex?` · ${ex} eccezioni orarie`:''}${get(D,V+'presidio_target_curva')!=='off'?' · obiettivo dagli ingressi':''}`],
  ['moneytime','Money Time',root.GOPV100UI?root.GOPV100UI.mtSummary(D):'automatico'],
  ['durata','Durata dei turni',ruleSummary(D,RULES.durata)],
  ['riposi','Riposi',ruleSummary(D,RULES.riposi)],
  ['spezzati','Turni spezzati',ruleSummary(D,RULES.spezzati)],
  ['cassa','Cassa e chiavi',ruleSummary(D,RULES.cassa)],
  ['assenze','Assenze e turni fissati',ruleSummary(D,RULES.assenze)],
  ['equita','Equità e stabilità',ruleSummary(D,RULES.equita)],
  // UX-03: le impostazioni del calcolo sono solo in «Genera con Colab» › Impostazioni avanzate.
  ['causali','Causali di assenza',esc(`${(D.causali||[]).length} causali giornaliere · ${(D.causali_week||[]).length} causali settimanali`)],
  ['zucchetti','Esportazione Zucchetti',esc(`3 controlli sempre obbligatori · data ${Z()?Z().formatLabel(Z().dateFormat(D)):'GG/MM/AAAA'} · profilo ${D.scheduler_cfg?.zucchetti_profile?.confirmed?'verificato':'da verificare'}`)]];}

// ---------- Editor dei singoli argomenti ----------
// D-385: regola generale dei giorni chiusi (prima solo nella vecchia pagina Scheduler, uscita dal menu). Stesso campo di
// sempre: scheduler_cfg.chiusura_policy, letto da controllo finale, Prepara e motore. Le festività chiuse senza scelta
// scalano le ore a tutti (decisione Marco 19/12); la singola data si cambia nel Calendario annuale.
const CLOSE_OPTS=[['riposo_flag_scala_ore','Riposo solo per chi ha il flag, agli altri si scalano le ore'],['scala_tutti','Scala le ore a tutti'],['riposo_tutti','Riposo per tutti']];
/** D-392: pre-apertura e post-chiusura senza attività (minuti e persone per giorno; a chi si applica). */
function fuoriRule(D){const F=root.GOPVFuori;if(!F)return '';const c=D.scheduler_cfg||{},hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),tmn=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;};
 const reps=(D.gruppi_presidio||[]).map(g=>g?.nome).filter(Boolean),ppl=Object.keys(D.turni_db||{});
 const cell=(k,g,f)=>{const v=F.general(c,g,k);return `<input type="text" inputmode="numeric" data-fo="${k}|${g}|${f}" value="${v&&v[f]?esc(v[f]):''}" placeholder="—" style="width:52px" aria-label="${F.LABEL[k]} ${g} ${f==='minuti'?'minuti':'persone'}">`;};
 const win=(k,g)=>{const v=F.general(c,g,k),o=GOPVOpening.base(D,g);if(!F.on(v)||!o)return '';const a=tmn(o.a),b=tmn(o.b);return `<small class="u-muted">${k==='pre'?hm(Math.max(0,a-v.minuti))+'–'+o.a:o.b+'–'+hm(Math.min(1440,b+v.minuti))}</small>`;};
 const chi=k=>{const x=F.chi(c,k),n=F.eligible(D,k,c).length;
  return `<div class="u-fo-chi"><b>${F.LABEL[k]}: a chi si applica</b> <select data-fochi="${k}" aria-label="${F.LABEL[k]}: a chi si applica">${[['tutti','Tutti'],['reparti','Solo alcuni reparti'],['persone','Solo alcune persone']].map(([v,l])=>`<option value="${v}" ${x.modo===v?'selected':''}>${l}</option>`).join('')}</select> <span class="u-muted">${n} ${n===1?'persona':'persone'}</span>
  ${x.modo==='reparti'?`<div class="u-chips">${reps.map(r=>`<label class="u-switch"><input type="checkbox" data-forep="${k}|${esc(r)}" ${x.reparti.includes(r)?'checked':''}> ${esc(r)}</label>`).join('')}</div>`:''}
  ${x.modo==='persone'?`<div class="u-chips u-fo-ppl">${ppl.map(p=>`<label class="u-switch"><input type="checkbox" data-foper="${k}|${esc(p)}" ${x.persone.includes(p)?'checked':''}> ${esc(p)}</label>`).join('')}</div>`:''}</div>`;};
 return `<h3 style="margin:16px 0 4px">Pre-apertura e post-chiusura</h3>
 <p class="u-note">Persone che devono esserci prima dell’apertura o dopo la chiusura anche senza un’attività (es. 60 minuti prima, almeno 2 persone). Colab allunga i turni di chi è indicato sotto; quelle ore contano come lavorate ma non nel presidio né nella produttività. Vuoto = nessuno. Per una data diversa: Calendario annuale › il giorno.</p>
 <table class="u-tab u-fo"><thead><tr><th>Giorno</th><th>Pre-apertura: minuti</th><th>persone</th><th></th><th>Post-chiusura: minuti</th><th>persone</th><th></th></tr></thead><tbody>
 ${DAYS.map((g,i)=>`<tr data-key="${'fo|'+g}"><td>${DAY_LONG[i]}</td><td>${cell('pre',g,'minuti')}</td><td>${cell('pre',g,'min')}</td><td>${win('pre',g)}</td><td>${cell('post',g,'minuti')}</td><td>${cell('post',g,'min')}</td><td>${win('post',g)}</td></tr>`).join('')}</tbody></table>
 <div class="u-err" data-err="fuori" role="status"></div>
 ${chi('pre')}${chi('post')}
 <p class="u-note">Chi ha turni fissi o bloccati resta com’è: conta solo se il suo turno copre già quella fascia.</p>`;}
function closureRule(D){const v=String(D.scheduler_cfg?.chiusura_policy||'riposo_flag_scala_ore');
 return `<div class="u-form" data-ux385="regola-chiusure" style="margin-top:10px"><label class="u-field"><span>Giorni chiusi: come contano le ore dei dipendenti</span>
  <select data-sel="scheduler_cfg.chiusura_policy">${CLOSE_OPTS.map(([k,l])=>`<option value="${k}" ${v===k?'selected':''}>${esc(l)}</option>`).join('')}</select>
  <small class="u-muted">Vale per le chiusure senza una scelta propria. Le festività chiuse scalano le ore a tutti, salvo diversa scelta nel Calendario annuale (per festività o per singola data). Il flag è nella scheda del dipendente (Disponibilità › «Giorno di chiusura = riposo»).</small></label></div>`;}
// Revisione 22/12 (scelta di Marco: via la vecchia pagina Scheduler). Per i giorni chiusi ogni settimana (es. domenica)
// restano le due scelte che c'erano solo lì, stessi campi letti da controllo finale, Prepara e motore:
// scheduler_cfg.chiusura_policy_gg[giorno] (regola del giorno) e chiusura_dip_policy_gg[giorno][persona] (riposo/scala).
const DAY_OPTS=[['default','Come la regola generale'],...CLOSE_OPTS];
const DIP_OPTS=[['default','Come la regola'],['riposo','Riposo'],['scala','Scala le ore']];
function closedWeekly(D){const cx=ctx||{};const c=D.scheduler_cfg||{},closed=DAYS.filter(g=>c.chiuso_gg?.[g]);if(!closed.length)return '';
 const names=[...new Set([...(D._dipOrdine||[]),...Object.keys(D.turni_db||{})])].filter(n=>D.turni_db?.[n]);
 const pol=c.chiusura_dip_policy_gg||{},k=closed.reduce((a,g)=>a+Object.values(pol[g]||{}).filter(v=>v&&v!=='default').length,0);
 const opt=(L,v)=>L.map(([x,l])=>`<option value="${x}" ${String(v||'default')===x?'selected':''}>${esc(l)}</option>`).join('');
 return `<details class="u-adv" data-r2212="chiusi-settimanali" data-u-det="cw" data-key="r2212-cw" ${cx.cwOpen?'open':''} style="margin-top:8px"><summary>Giorni chiusi ogni settimana (${closed.map(g=>DAY_LONG[DAYS.indexOf(g)].toLowerCase()).join(', ')}): scelte per giorno e per persona${k?` · ${k} eccezioni`:''}</summary>
 <div class="u-scroll" style="max-height:320px"><table class="u-tab"><thead><tr><th>Regola del giorno</th>${closed.map(g=>`<th><select data-cpg="${g}" aria-label="Regola: ${esc(DAY_LONG[DAYS.indexOf(g)].toLowerCase())}">${opt(DAY_OPTS,c.chiusura_policy_gg?.[g])}</select></th>`).join('')}</tr>
 <tr><th>Persona</th>${closed.map(g=>`<th>${esc(DAY_LONG[DAYS.indexOf(g)])}</th>`).join('')}</tr></thead><tbody>
 ${names.map(n=>`<tr><td>${esc(n)}</td>${closed.map(g=>`<td><select data-cdp="${esc(g+'|'+n)}" aria-label="${esc(n+' '+g)}">${opt(DIP_OPTS,pol[g]?.[n])}</select></td>`).join('')}</tr>`).join('')||`<tr><td colspan="${closed.length+1}" class="u-empty">Nessun dipendente.</td></tr>`}</tbody></table></div>
 <p class="u-note">«Come la regola» usa la regola del giorno (o quella generale) e il flag della scheda del dipendente. Riposo = quel giorno conta come riposo; Scala le ore = le ore della settimana si riducono.</p></details>`;}
function edOrari(D){const m=D.scheduler_cfg?._opening_migration90;
 return `${m?`<div class="u-alert warn"><b>Orari della Produttività diversi da quelli del negozio</b> (settimana ${esc(m.week||'')}): ${m.diffs.map(d=>`${esc(d.g)} ${esc(d.prod)} invece di ${esc(d.store)}`).join(', ')}.
  Dalla versione 90 gli orari sono in un solo punto: il fabbisogno usa quelli qui sotto. Se in quella settimana l’orario era davvero diverso, trasformalo in eccezione per quelle date.
  <div class="u-chips" style="margin-top:6px"><button class="ds-btn sec" data-u="adopt">Crea le eccezioni per quelle date</button><button class="ds-btn link" data-u="dismiss">Usa gli orari del negozio</button></div></div>`:''}
 <table class="u-tab"><thead><tr><th>Giorno</th><th>Aperto</th><th>Apertura</th><th>Chiusura</th><th class="n">Ore</th></tr></thead><tbody>
 ${DAYS.map((g,i)=>{const c=D.scheduler_cfg||{},closed=!!c.chiuso_gg?.[g],a=c.apertura_gg?.[g]||c.apertura||'09:00',b=c.chiusura_gg?.[g]||c.chiusura||'21:00';
  return `<tr data-key="${'o|'+g}"><td>${DAY_LONG[i]}</td><td><label class="u-switch"><input type="checkbox" data-open="${g}" ${closed?'':'checked'}> ${closed?'chiuso':'aperto'}</label></td><td><input type="text" data-oa="${g}" value="${esc(a)}" style="width:72px" ${closed?'disabled':''} aria-label="Apertura ${DAY_LONG[i]}"></td><td><input type="text" data-ob="${g}" value="${esc(b)}" style="width:72px" ${closed?'disabled':''} aria-label="Chiusura ${DAY_LONG[i]}"></td><td class="n">${closed?'—':fmt((GOPVHours.endMin(b)-GOPVHours.startMin(a))/60,1)}</td></tr>`;}).join('')}</tbody></table>
 <div class="u-err" data-err="orari" role="status"></div>
 ${closureRule(D)}
 ${closedWeekly(D)}
 ${fuoriRule(D)}
 <p class="u-note">Valgono per tutte le settimane: controllo dei turni, fabbisogno della Produttività e calcolo Colab. Orari diversi per periodo o per una data (festività, chiusure, aperture straordinarie): <button class="ds-btn link" ${U.go('gopvOpenCalendar',[{view:'mese',tab:'orari'}])}>Calendario annuale →</button></p>`;}
function edPresidio(D,c){const cfg=D.scheduler_cfg||{},ex=exceptions(D);
 const hours=[];for(let h=6;h<24;h++)hours.push(String(h).padStart(2,'0')+':00');
 const o=DAYS.map(g=>GOPVOpening.base(D,g));const used=hours.filter(h=>o.some(x=>x&&x.a<=h&&h<x.b));
 return `<div class="u-rule"><div><b>Persone minime in negozio</b><small>In ogni fascia di apertura. Sotto il minimo la fascia è «scoperta».</small></div><div class="ctl">${numIn(D,['scheduler_cfg.presidio_min_default','persone',0,30,1,''])}</div><div class="ctl" style="grid-column:1/-1">${mode(D,V+'presidio_min_generale','Presidio minimo')}</div></div>
 <div class="u-rule"><div><b>Più persone quando entrano più clienti</b><small>L’obiettivo di ogni fascia si calcola dagli ingressi e dal Money Time (Calendario e Budget), non da un numero fisso.</small></div><div class="ctl" style="grid-column:1/-1">${mode(D,V+'presidio_target_curva','Obiettivo ingressi')}</div></div>
 <details ${c.exOpen?'open':''} data-u-det="ex"><summary>Eccezioni per fascia oraria${ex?` (${ex})`:''}</summary><p class="u-note" style="margin-top:4px">Lascia vuoto per usare il valore generale (${esc(n(cfg.presidio_min_default??3))}).</p>
 <div class="u-scroll" style="max-height:300px"><table class="u-tab"><thead><tr><th>Ora</th>${DAYS.map(g=>`<th class="n">${g}</th>`).join('')}</tr></thead><tbody>
 ${used.map(h=>`<tr><td>${h.slice(0,2)}</td>${DAYS.map((g,i)=>{const x=o[i],on=x&&x.a<=h&&h<x.b,v=cfg.presidio_min_fasce?.[g]?.[h];return `<td class="n">${on?`<input type="text" inputmode="numeric" class="num" style="width:40px" data-pf="${g}|${h}" value="${esc(v??'')}" placeholder="${esc(cfg.presidio_min_default??3)}" aria-label="Presidio ${g} ${h}">`:'<span class="u-muted">—</span>'}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div></details>
 ${maxTable(D,c,used,o)}`;}
// Revisione 22/12 (scelta di Marco: impostazioni della vecchia pagina Scheduler in Regole). Stesso campo di sempre:
// scheduler_cfg.presidio_max_fasce[giorno]['HH:00'], letto da controllo finale (week-audit83) e motore.
function maxCount(D){const f=D.scheduler_cfg?.presidio_max_fasce||{};return Object.values(f).reduce((a,x)=>a+Object.keys(x||{}).length,0);}
function maxTable(D,c,used,o){const cfg=D.scheduler_cfg||{},k=maxCount(D);
 return `<details ${c.mxOpen?'open':''} data-u-det="mx" data-key="r2212-mx" data-r2212="max-fasce"><summary>Massimo di persone per fascia oraria${k?` (${k})`:''}</summary><p class="u-note" style="margin-top:4px">Facoltativo: oltre questo numero di persone presenti la fascia è segnalata. Vuoto = nessun massimo.</p>
 <div class="u-scroll" style="max-height:300px"><table class="u-tab"><thead><tr><th>Ora</th>${DAYS.map(g=>`<th class="n">${g}</th>`).join('')}</tr></thead><tbody>
 ${used.map(h=>`<tr><td>${h.slice(0,2)}</td>${DAYS.map((g,i)=>{const x=o[i],on=x&&x.a<=h&&h<x.b,v=cfg.presidio_max_fasce?.[g]?.[h];return `<td class="n">${on?`<input type="text" inputmode="numeric" class="num" style="width:40px" data-pmx="${g}|${h}" value="${esc(v??'')}" placeholder="—" aria-label="Massimo ${g} ${h}">`:'<span class="u-muted">—</span>'}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div></details>`;}
function edReparti(D,c){if(root.GOPV95RepartiUI)return root.GOPV95RepartiUI.render(D,c,mode(D,V+'presidio_min_reparto','Regola generale dei reparti'));return edRepartiStorico(D,c);}
function edRepartiStorico(D,c){const gs=D.gruppi_presidio||[],people=Object.values(D.turni_db||{});
 return `<div class="u-rule"><div><b>Copertura minima dei reparti</b><small>Ogni reparto con minimo attivo deve avere le persone indicate nella sua fascia.</small></div><div class="ctl" style="grid-column:1/-1">${mode(D,V+'presidio_min_reparto','Copertura reparti')}</div></div>
 <div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-groups"><thead><tr><th>Reparto</th><th class="n">Persone</th><th title="Il reparto deve essere coperto">Minimo</th><th class="n">Persone min.</th><th>Dalle</th><th>Alle</th>${c.grpMore?'<th class="n">Target</th><th>Solo cassa</th><th>Escluso dal presidio</th><th class="n" title="Righe della griglia classica">Righe</th>':''}<th></th></tr></thead><tbody>
 ${gs.map((g,i)=>{const k=people.filter(p=>String(p.gruppo_presidio||'').trim().toUpperCase()===String(g.nome).trim().toUpperCase()).length;return `<tr data-key="${'g|'+i}">
  <td><input type="text" data-g="${i}|nome" value="${esc(g.nome)}" style="width:140px" aria-label="Nome reparto"></td><td class="n">${k}</td>
  <td><input type="checkbox" data-gb="${i}|vincolo_min_attivo|true" ${g.vincolo_min_attivo===false?'':'checked'} aria-label="Minimo attivo ${esc(g.nome)}"></td>
  <td class="n"><input type="text" class="num" data-g="${i}|min_persone|int|0|30" value="${esc(g.min_persone??g.min??1)}" style="width:44px" aria-label="Persone minime ${esc(g.nome)}"></td>
  <td><input type="text" data-g="${i}|ore_dal|time" value="${esc(g.ore_dal||'')}" placeholder="apertura" style="width:72px" aria-label="Dalle ${esc(g.nome)}"></td>
  <td><input type="text" data-g="${i}|ore_al|time" value="${esc(g.ore_al||'')}" placeholder="chiusura" style="width:72px" aria-label="Alle ${esc(g.nome)}"></td>
  ${c.grpMore?`<td class="n"><input type="text" class="num" data-g="${i}|target_persone|int|0|30" value="${esc(g.target_persone??'')}" style="width:44px" placeholder="—"></td>
  <td><input type="checkbox" data-gb="${i}|solo_cassa" ${g.solo_cassa?'checked':''} aria-label="Solo cassa"></td>
  <td><input type="checkbox" data-gb="${i}|escludi" ${g.escludi?'checked':''} aria-label="Escluso dal presidio"></td>
  <td class="n"><input type="text" class="num" data-g="${i}|righe|int|1|30" value="${esc(g.righe??1)}" style="width:44px"></td>`:''}
  <td class="n"><button class="ds-btn link" data-u="delgrp" data-k="${i}" ${k?`disabled title="${k} persone assegnate: spostale prima di eliminare"`:'title="Elimina reparto"'}>Elimina</button></td></tr>`;}).join('')||'<tr><td colspan="11" class="u-empty">Nessun reparto.</td></tr>'}</tbody></table></div>
 <div class="u-err" data-err="grp" role="status"></div>
 <div class="u-chips" style="margin-top:8px"><button class="ds-btn sec" data-u="addgrp">Aggiungi reparto</button><button class="ds-btn link" data-u="grpmore">${c.grpMore?'Meno colonne':'Altre impostazioni (target, cassa, esclusione, righe)'}</button></div>
 <p class="u-note">Rinominare un reparto aggiorna anche le persone e i turni che lo usano. Vuoto in «Dalle/Alle» = tutto l’orario di apertura.</p>`;}
// v97 (P1-2, D-326): norme di legge e dati certi: sempre obbligatorie, non si possono rendere preferibili o disattivare.
const LEGGE=new Set([V+'riposo_11h']);// ferie, indisponibilità e formazione: già fisse (zucchetti95 FIXED)
function legalRow(l,h){return `<div class="u-rule" data-legge="1"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl" style="grid-column:1/-1"><span class="u-chip bad" title="Norma di legge o dato certo">Sempre obbligatoria</span> <small class="u-muted">Norma di legge o dato certo: non si può rendere preferibile né disattivare.</small></div></div>`;}
// D-397 (Marco 21/12): regole del turno separate per tempo pieno e part time, tipologie di spezzato, regole di pausa.
const T7=()=>root.GOPVTurni397;
const PTK=()=>new Map((T7()?.PT_RULES||[]).map(r=>[r[0],r]));
const REPLACED=new Set([V+'no_spezzato_sotto_6h',V+'min_parte_spezzato',V+'max_pausa_spezzato']);
/** Riga «Part time»: come il tempo pieno oppure valori e modalità propri. */
function ptBlock(D,p,lim){const k=p.split('.').pop(),r=PTK().get(k);if(!r)return '';const P=T7().pt(D);
 const own=r[2].some(([lk])=>Object.prototype.hasOwnProperty.call(P.limiti,lk))||(r[1]&&['hard','soft','off'].includes(P.vincoli[r[1]]));
 const inputs=r[2].map(([lk])=>{const L=lim.find(x=>x[0]===L0+lk);return L?numIn(D,[R+'pt_v397.limiti.'+lk,L[1],L[2],L[3],L[4],L[5]]):'';}).join('');
 return `<div class="u-pt397" data-pt397-row="${esc(k)}" style="grid-column:1/-1;border-top:1px dashed var(--line,#ddd);padding-top:6px;margin-top:4px">
  <label class="u-switch"><input type="checkbox" data-pt397="${esc(k)}" ${own?'':'checked'}> <b>Part time</b>: come il tempo pieno</label>
  ${own?`<div class="ctl" style="margin-top:4px">${inputs}</div>${r[1]?`<div class="ctl" style="margin-top:4px">${mode(D,R+'pt_v397.vincoli.'+r[1],r[3]+' part time')}</div>`:''}`:''}</div>`;}
const L0=L;
function edRules(D,rows){const tipiOn=!!T7()?.tipi(D);
 return rows.filter(([p])=>!(tipiOn&&REPLACED.has(p))).map(([p,l,h,lim])=>fixed(p)?Z().fixedRow(p.split('.').pop()):LEGGE.has(p)?legalRow(l,h):`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div>${lim.length?`<div class="ctl">${PTK().has(p.split('.').pop())||PTK().has((lim[0]||[''])[0].split('.').pop())?'<span class="u-muted" style="margin-right:6px">Tempo pieno</span>':''}${lim.map(x=>numIn(D,x)).join('')}</div>`:''}<div class="ctl" style="grid-column:1/-1">${mode(D,p,l)}</div>${T7()?ptBlock(D,p,lim):''}</div>`).join('');}
const fmtN=v=>v==null||v===''?'':String(v).replace('.',',');
/** Tipologie di spezzato: elenco modificabile (o il pulsante per crearle dalle regole di oggi). */
function tipiHtml(D){const T=T7();if(!T)return '';const L=T.tipi(D);
 const intro=`<h3 style="margin:16px 0 4px">Tipologie di spezzato</h3><p class="u-note" data-t397-help>Ogni tipologia dice com’è fatto uno spezzato ammesso: durata del turno, durata di ogni parte, pausa tra le parti (da–a) e ampiezza massima, cioè dalla prima entrata all’ultima uscita. Si attiva per il tempo pieno, per il part time o per entrambi, con un massimo a settimana (0 = nessun limite). Colab propone solo spezzati che rientrano in una tipologia attiva per quella persona; Verifica segnala quelli fuori, anche scritti a mano. Valori in ore (6,5 = 6 ore e mezza).</p>`;
 if(!L)return intro+`<p>Oggi vale un solo spezzato, con le regole qui sopra. <button type="button" class="ds-btn sec" data-u="t397on">Crea le tipologie</button> <small class="u-muted">parte da una tipologia uguale alle regole di oggi: finché non la cambi, gli orari restano quelli di adesso.</small></p>`;
 const cell=(i,f,v,w=52)=>`<input type="text" inputmode="decimal" data-t397="${i}|${f}" value="${esc(fmtN(v))}" style="width:${w}px" aria-label="${esc(f)}">`;
 const rows=L.map((t,i)=>{const e=T.validateTipo(t);return `<tr data-key="t397|${i}"><td><input type="text" data-t397="${i}|nome" value="${esc(t.nome||'')}" style="width:130px" aria-label="Nome"></td>
  <td>${cell(i,'dur_min',t.dur_min)}–${cell(i,'dur_max',t.dur_max)}</td><td>${cell(i,'parte_min',t.parte_min)}–${cell(i,'parte_max',t.parte_max)}</td><td>${cell(i,'pausa_min',t.pausa_min)}–${cell(i,'pausa_max',t.pausa_max)}</td><td>${cell(i,'ampiezza_max',t.ampiezza_max)}</td>
  <td><label class="u-switch"><input type="checkbox" data-t397="${i}|ft" ${t.ft?'checked':''}> sì</label> ${cell(i,'max_ft',t.max_ft,40)}</td><td><label class="u-switch"><input type="checkbox" data-t397="${i}|pt" ${t.pt?'checked':''}> sì</label> ${cell(i,'max_pt',t.max_pt,40)}</td>
  <td><button type="button" class="ds-btn link" data-u="t397rm" data-k="${i}" aria-label="Elimina ${esc(t.nome||'tipologia')}">Elimina</button></td></tr>${e.length?`<tr><td colspan="8" class="u-err">${esc(t.nome||'Tipologia')}: ${esc(e[0])} Finché non è corretta Colab non la usa.</td></tr>`:''}`;}).join('');
 return intro+`<div class="u-scroll" style="max-height:none"><table class="u-tab u-t397"><thead><tr><th>Nome</th><th>Durata (h)</th><th>Ogni parte (h)</th><th>Pausa (h)</th><th title="Dalla prima entrata all’ultima uscita; vuoto = nessun limite">Ampiezza max (h)</th><th>Tempo pieno · max/sett.</th><th>Part time · max/sett.</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="8" class="u-empty">Nessuna tipologia: nessuno spezzato ammesso.</td></tr>'}</tbody></table></div>
 <div class="u-err" data-err="t397" role="status"></div>
 <p class="u-chips"><button type="button" class="ds-btn sec" data-u="t397add">+ Aggiungi tipologia</button><button type="button" class="ds-btn link" data-u="t397off">Torna a un solo spezzato (regole qui sopra)</button></p>`;}
// Revisione 22/12 (scelta di Marco): impostazioni prima modificabili solo nella vecchia pagina Scheduler, uscita dal menu.
// Stessi campi: rules_v61.limiti.pausa_ccnl_min (motore e controllo: la pausa tra le parti non scende mai sotto) e
// scheduler_cfg.soglia_conteggio_spezzato_h (da quale pausa uno spezzato è «lungo»: conteggi, equità, motore).
function altriSpezzati(D){const c=D.scheduler_cfg||{};
 return `<div class="u-rule" data-r2212="pausa-ccnl"><div><b>Pausa minima da contratto</b><small>La pausa tra le due parti di uno spezzato non scende mai sotto questo valore, anche se «Pausa tra le due parti» indica meno.</small></div><div class="ctl">${numIn(D,[L+'pausa_ccnl_min','minuti',0,60,5,'min'])}</div></div>
 <div class="u-rule" data-r2212="soglia-spezzato"><div><b>Spezzato «lungo» da</b><small>Pausa da cui uno spezzato si conta come lungo nei conteggi, nell’equità e nel calcolo Colab.</small></div><div class="ctl">${numIn(D,['scheduler_cfg.soglia_conteggio_spezzato_h','pausa di',.25,5,.25,'h'])}</div></div>`;}
// scheduler_cfg.fixed_template_rotation (predefinito sì): il motore ruota i turni standard A/B/C in base allo storico.
function rotazioneRow(D){const on=D.scheduler_cfg?.fixed_template_rotation!==false;
 return `<div class="u-rule" data-r2212="rotazione"><div><b>Ruotare i turni standard A/B/C</b><small>Per chi ha turni standard nella scheda: Colab alterna A, B e C in base alle settimane già salvate.</small></div><div class="ctl"><label class="u-switch"><input type="checkbox" data-bool="scheduler_cfg.fixed_template_rotation" ${on?'checked':''}> ${on?'sì':'no'}</label></div></div>`;}
/** Regole di pausa del turno con pausa breve, per durata del turno. */
function pauseHtml(D){const T=T7();if(!T)return '';const L=T.pause(D);
 const intro=`<h3 style="margin:16px 0 4px">Regole di pausa (turno con pausa breve)</h3><p class="u-note" data-p397-help>Per il turno continuo interrotto da una pausa breve (non uno spezzato): per i turni oltre una certa durata la pausa deve stare tra un minimo e un massimo, in minuti. Esempio: oltre 6 ore pausa da 15 a 30 minuti, oltre 8 ore da 30 a 60. Vale la regola con la durata più alta superata.</p>`;
 if(!L)return intro+`<p><button type="button" class="ds-btn sec" data-u="p397on">Aggiungi regole di pausa</button> <small class="u-muted">oggi vale solo «Turno con pausa breve» qui sopra.</small></p>`;
 const c=(i,f,v)=>`<input type="text" inputmode="decimal" data-p397="${i}|${f}" value="${esc(fmtN(v))}" style="width:52px" aria-label="${esc(f)}">`;
 return intro+`<table class="u-tab u-p397"><thead><tr><th>Turni oltre (h)</th><th>Pausa da (min)</th><th>a (min)</th><th>Tempo pieno</th><th>Part time</th><th></th></tr></thead><tbody>${L.map((r,i)=>`<tr data-key="p397|${i}"><td>${c(i,'oltre',r.oltre)}</td><td>${c(i,'pausa_min',r.pausa_min)}</td><td>${c(i,'pausa_max',r.pausa_max)}</td>
  <td><label class="u-switch"><input type="checkbox" data-p397="${i}|ft" ${r.ft?'checked':''}> sì</label></td><td><label class="u-switch"><input type="checkbox" data-p397="${i}|pt" ${r.pt?'checked':''}> sì</label></td><td><button type="button" class="ds-btn link" data-u="p397rm" data-k="${i}">Elimina</button></td></tr>`).join('')}</tbody></table>
 <div class="u-err" data-err="p397" role="status"></div><p class="u-chips"><button type="button" class="ds-btn sec" data-u="p397add">+ Aggiungi regola</button><button type="button" class="ds-btn link" data-u="p397off">Togli le regole di pausa</button></p>`;}
function edCalcolo(D){ensure();return `${CALC.map(([p,l,h,opts])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl">${sel(D,[p,l,opts])}</div></div>`).join('')}
 ${CALC_NUM.map(([p,l,h,a,b,s,u])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl">${numIn(D,[p,l,a,b,s,u],64,true)}</div></div>`).join('')}
 <p class="u-note">Valori consigliati: calcolo completo, precisione 15 minuti, A 25 min, B 12 min, 2 thread.</p>`;}
// UX-03: unico punto delle impostazioni del calcolo = «Genera con Colab» (riquadro «Impostazioni avanzate», chiuso).
function calcChange(e){const t=e.target;if(!t?.closest?.('[data-ux03="calcolo"]'))return false;
 if(t.dataset.num){const v=U.parse(t.value),min=+t.dataset.min,max=+t.dataset.max;if(!Number.isFinite(v)||v<min||v>max){t.setAttribute('aria-invalid','true');t.title=`Valore tra ${min} e ${max}`;return true;}t.removeAttribute('aria-invalid');setPath(t.dataset.num,v);return true;}
 if(t.dataset.sel){const raw=t.value;setPath(t.dataset.sel,/^\d+$/.test(raw)?Number(raw):raw);return true;}
 return false;}
function calcSummary(D){const c=D.scheduler_cfg||{},st=c.solver_strategy||{};return `${STRAT[st.mode]||'calcolo completo'} · precisione ${st.gran_slot_final||15} min · A ${n(st.tempo_max_a_min??25)} min · B ${n(st.tempo_max_b_min??12)} min · ${n(st.n_workers??2)} thread`;}
root.GOPVCalcSettings={html:edCalcolo,change:calcChange,summary:calcSummary};
function edZucchetti(D){const z=Z();if(!z)return '<p class="u-empty">Impostazioni Zucchetti non disponibili.</p>';const f=z.dateFormat(D),ok=!!D.scheduler_cfg?.zucchetti_profile?.confirmed;
 return `<p class="u-note" style="margin-top:0">Questi controlli non si possono disattivare: proteggono il file che Zucchetti importa in busta paga. Se uno non è rispettato, l’esportazione si blocca e l’anteprima indica chi correggere.</p>
 ${z.ZUC_KEYS.map(k=>z.fixedRow(k)).join('')}
 <div class="u-rule"><div><b>Formato della data</b><small>Usato nel file CSV per Zucchetti: deve corrispondere al tracciato aziendale. Cambiarlo rende il profilo «da verificare».</small></div><div class="ctl"><select data-zfmt="1" aria-label="Formato della data">${z.FORMATS.map(([v,l,ex])=>`<option value="${esc(v)}" ${v===f?'selected':''}>${esc(l)} (${esc(ex)})</option>`).join('')}</select></div></div>
 <div class="u-rule"><div><b>Profilo Zucchetti</b><small>${ok?'Verificato sul tracciato aziendale.':'Non ancora verificato: confronta un CSV con il tracciato aziendale e segnalo come verificato.'}</small></div><div class="ctl"><span class="u-chip ${ok?'ok':'warn'}">${ok?'Verificato':'Da verificare'}</span></div></div>
 <p class="u-note"><button class="ds-btn link" ${U.go('v63OpenZucchettiProfile')}>Codici causali e profilo Zucchetti →</button></p>`;}
// ---------- Negozio (T-161, D-161): dati del negozio e ore di un tempo pieno, prima sparsi tra anagrafica e «Impostazioni avanzate» ----------
const STORE=[['nome_pv','Nome punto vendita',true],['codice_negozio','Codice negozio',true],['nome_manager','Store manager',true],['patrono_data','Patrono (MM-GG)',false],['patrono_nome','Nome del patrono',false]];
function edNegozio(D){const ft=root.GOPV86?.fullTimeHours?root.GOPV86.fullTimeHours(D):40;
 return `<div class="u-form">${STORE.map(([k,l,req])=>`<label class="u-field"><span>${esc(l)}${req?' *':' (facoltativo)'}</span><input type="text" data-store="${k}" value="${esc(D[k]||'')}" autocomplete="off" aria-label="${esc(l)}"></label>`).join('')}</div>
 <div class="u-err" data-err="store" role="status"></div>
 ${(()=>{const t=Number(D.wfm_v69?.config?.target_productivity)||0;
  // Revisione schede 19/12: obiettivo di produttività del negozio inserito una volta (stesso campo di Budget e produttività ›
  // Obiettivi giornalieri: wfm_v69.config.target_productivity). Serve al controllo settimanale in Prepara e Verifica.
  return `<div class="u-form" data-s101="obiettivo-prod" style="margin-top:8px"><label class="u-field"><span>Obiettivo di produttività €/ora (facoltativo)</span><input type="text" inputmode="decimal" data-prodtarget value="${t?esc(n(t)):''}" placeholder="es. 230" aria-label="Obiettivo di produttività euro all’ora" style="width:110px">
  <small class="u-muted">Ricavi ÷ ore lavorate che vuoi ottenere. Ogni settimana Prepara e Verifica confrontano le ore con quelle che il budget ricavi permette a questo obiettivo. Non cambia i turni.</small></label></div>`;})()}
 ${(()=>{const K=root.GOPV100Curve;if(!K?.RIP)return '';const v=K.ripGeneral(D);
  // D-388: criterio predefinito; ogni settimana si può cambiare subito da Prepara la settimana
  return `<div class="u-form" data-s101="rip-generale" style="margin-top:8px"><label class="u-field"><span>Come dividere le ore tra i giorni (predefinito)</span><select data-ripgen aria-label="Come dividere le ore tra i giorni">${K.RIP.map(k=>`<option value="${k}" ${k===v?'selected':''}>${esc(K.RIP_LABEL[k])}</option>`).join('')}</select>
  <small class="u-muted">Vale per le ore che restano dopo presidio minimo, reparti e attività. Per una singola settimana lo cambi in Prepara la settimana.</small></label></div>`;})()}
 <div class="u-rule" id="u-ft-rule"><div><b>Ore settimanali di un tempo pieno: ${esc(n(ft))} h</b>
  <small>Serve a convertire le ore in FTE (FTE = ore di contratto ÷ ore di un tempo pieno). Influenza: FTE a budget e a consuntivo, ore disponibili della Produttività, produttività €/h a budget, riepiloghi FTE. Non cambia i turni né le ore di contratto delle persone.</small>
  <small>Va cambiato solo se cambia il contratto collettivo del negozio (es. 38 h). I dati già salvati restano in ore e FTE: le settimane passate non vengono ricalcolate.</small></div>
  <div class="ctl"><button type="button" class="ds-btn sec" data-u="ft" title="Il valore si cambia con conferma, per evitare modifiche accidentali">Cambia…</button></div></div>`;}
// ---------- Causali (T-160): prima solo nella vista classica dell'anagrafica ----------
function edCausali(D){const B=typeof CAUSALE_BEHAVIOR!=='undefined'?CAUSALE_BEHAVIOR:(root.CAUSALE_BEHAVIOR||{}),yes=v=>v?'<span class="ok">sì</span>':'<span class="u-muted">no</span>';
 const TL={malattia:'malattia',assenza:'assenza non retribuita',ferie:'ferie',permesso:'permesso',festivita:'festività'};
 const day=(D.causali||[]).map(c=>{const b=B[c]||{ore:true,presidio:true,tipo:null};return `<tr data-key="${esc('cg|'+c)}"><td><b>${esc(c)}</b></td><td>${yes(b.ore)}</td><td>${yes(b.presidio)}</td><td>${esc(TL[b.tipo]||b.tipo||'—')}</td><td class="n"><button class="ds-btn link" ${U.go('openCausaleModal',[c])}>Modifica</button><button class="ds-btn link" ${U.go('deleteCausale',[c])}>Elimina</button></td></tr>`;}).join('');
 const week=(D.causali_week||[]).map((c,i)=>`<tr data-key="${esc('cw|'+i)}"><td><b>${esc(c.nome)}</b></td><td>${yes(c.ore)}</td><td>${yes(c.presidio)}</td><td>${esc(TL[c.tipo]||c.tipo||'—')}</td><td>${esc(c.zucchetti||'—')}</td><td class="n"><button class="ds-btn link" ${U.go('openCausaleWeekModal',[i])}>Modifica</button><button class="ds-btn link" ${U.go('deleteCausaleWeek',[i])}>Elimina</button></td></tr>`).join('');
 return `<h3>Causali giornaliere</h3><table class="u-tab"><thead><tr><th>Causale</th><th>Ore pagate</th><th>Conta nel presidio</th><th>Tipo</th><th></th></tr></thead><tbody>${day||'<tr><td colspan="5" class="u-empty">Nessuna causale.</td></tr>'}</tbody></table>
 <p><button class="ds-btn sec" ${U.go('openCausaleModal',[null])}>Nuova causale</button></p>
 <h3>Causali di settimana intera</h3><table class="u-tab"><thead><tr><th>Causale</th><th>Ore pagate</th><th>Conta nel presidio</th><th>Tipo</th><th>Codice Zucchetti</th><th></th></tr></thead><tbody>${week||'<tr><td colspan="6" class="u-empty">Nessuna causale settimanale.</td></tr>'}</tbody></table>
 <p><button class="ds-btn sec" ${U.go('openCausaleWeekModal',[null])}>Nuova causale settimanale</button></p>
 <p class="u-note">Le causali si scrivono nella griglia dei turni (es. <kbd>ferie</kbd>, <kbd>mal</kbd>). I codici Zucchetti delle causali giornaliere sono nel profilo Zucchetti.</p>`;}
const EDIT={negozio:edNegozio,causali:edCausali,moneytime:D=>root.GOPV100UI?root.GOPV100UI.mtEditor(D):'<p class="u-empty">Non disponibile.</p>',orari:edOrari,presidio:edPresidio,reparti:edReparti,zucchetti:edZucchetti};
const HINT={moneytime:'Fasce di maggiore affluenza: Colab dà più peso alla loro copertura. Stessa regola in grafici, file per Colab e motore.',negozio:'Dati del punto vendita usati in report, PDF, backup ed export, e il riferimento delle ore di un tempo pieno.',causali:'Assenze e causali che si possono scrivere nella griglia: se le ore sono pagate e se la persona conta nel presidio.',orari:'Orario standard del negozio per giorno della settimana.',presidio:'Quante persone devono essere sempre in negozio.',reparti:'Per ogni reparto: persone, fasce orarie con minimo e desiderato, giorni feriali, sabato, domenica e festivi.',durata:'Ore di contratto e lunghezza dei turni.',riposi:'Riposi tra turni e nella settimana.',spezzati:'Quando e come spezzare un turno.',cassa:'Copertura della cassa e chiavi di apertura e chiusura.',assenze:'Assenze, indisponibilità e turni fissati a mano.',equita:'Distribuzione equa di chiusure, weekend e spezzati.',calcolo:'Impostazioni del calcolo su Google Colab.',zucchetti:'Controlli prima dell’esportazione per Zucchetti.'};

function render(c,D){ctx=c;ensure();const t=c.topic||'orari',all=topics(D),cur=all.find(x=>x[0]===t)||all[0];
 const rules=Object.values(RULES).flat(),hard=rules.filter(r=>get(D,r[0])==='hard').length;
 return `<div class="u-page">${U.head({title:'Regole e presidi',sub:`${hard} regole obbligatorie · ${(D.gruppi_presidio||[]).length} reparti · valgono per il controllo dei turni e per il calcolo Colab`,
  actions:`<button class="ds-btn sec" data-u="reset" title="Ripristina i valori consigliati delle regole dei turni">Valori consigliati</button><button class="ds-btn sec" ${U.go('v664RulesHelp')}>Come funziona</button>`})}
 <div class="u-rules">
  <nav class="u-topics" aria-label="Argomenti">${all.map(([k,l,s])=>`<button type="button" class="u-topic ${k===cur[0]?'on':''}" aria-current="${k===cur[0]?'true':'false'}" data-u="topic" data-k="${k}"><b>${esc(l)}</b><span>${s}</span></button>`).join('')}</nav>
  <section class="u-card u-topic-ed" aria-label="${esc(cur[1])}"><h2>${esc(cur[1])}</h2><p class="u-muted" style="margin:-4px 0 10px">${esc(HINT[cur[0]])}</p>
   ${RULES[cur[0]]?edRules(D,RULES[cur[0]])+(cur[0]==='spezzati'?altriSpezzati(D)+tipiHtml(D)+pauseHtml(D):'')+(cur[0]==='equita'?rotazioneRow(D):''):EDIT[cur[0]](D,c)}
   ${RULES[cur[0]]||['presidio','reparti'].includes(cur[0])?'<p class="u-note"><b class="bad">Obbligatoria</b>: blocca la validazione e Colab non la viola · <b class="warn">Preferibile</b>: Colab prova a rispettarla, il controllo segnala un avviso · <b>Disattivata</b>: ignorata.</p>':''}
  </section></div></div>`;}

const time=v=>root.GOPVWeek?.clock(v);
function err(box,k,m){const e=box.querySelector(`[data-err="${k}"]`);if(e)e.textContent=m||'';}
function renameGroup(D,from,to){const up=s=>String(s||'').trim().toUpperCase();for(const p of Object.values(D.turni_db||{}))if(up(p.gruppo_presidio)===up(from))p.gruppo_presidio=to;
 for(const g of DAYS)for(const r of D.entries?.[g]||[]){if(r._grp===from)r._grp=to;if(r.dept===from)r.dept=to;}}
function onChange(e,box){const t=e.target,D=U.state();if(root.GOPV100UI?.mtChange(e))return;if(root.GOPV95RepartiUI?.onChange(e,box,ctx))return;
 if(t.dataset.pt397){const k=t.dataset.pt397,r=PTK().get(k);if(!r)return;U.commit(D=>{const R6=D.scheduler_cfg.rules_v61=D.scheduler_cfg.rules_v61||{},P=R6.pt_v397=R6.pt_v397||{limiti:{},vincoli:{}};P.limiti=P.limiti||{};P.vincoli=P.vincoli||{};
  if(t.checked){for(const [lk] of r[2])delete P.limiti[lk];if(r[1])delete P.vincoli[r[1]];}
  else{for(const [lk] of r[2])P.limiti[lk]=R6.limiti?.[lk]??null;if(r[1])P.vincoli[r[1]]=R6.vincoli?.[r[1]]||'soft';}});return;}
 if(t.dataset.t397){const [i,f]=t.dataset.t397.split('|'),bool=f==='ft'||f==='pt';let v=bool?t.checked:t.value.trim();
  if(!bool&&f!=='nome'){if(v===''){v=null;}else{v=U.parse(v);if(!Number.isFinite(v)||v<0||v>24){t.setAttribute('aria-invalid','true');err(box,'t397','Scrivi un numero di ore, ad esempio 6,5.');return;}}}
  t.removeAttribute('aria-invalid');err(box,'t397','');U.commit(D=>{const x=D.scheduler_cfg.tipi_turno_v397?.[+i];if(x)x[f]=v;});return;}
 if(t.dataset.p397){const [i,f]=t.dataset.p397.split('|'),bool=f==='ft'||f==='pt';let v=bool?t.checked:U.parse(t.value);
  if(!bool&&(!Number.isFinite(v)||v<0||v>(f==='oltre'?12:480))){t.setAttribute('aria-invalid','true');err(box,'p397',f==='oltre'?'Durata del turno in ore, da 0 a 12.':'Pausa in minuti, da 0 a 480.');return;}
  t.removeAttribute('aria-invalid');err(box,'p397','');U.commit(D=>{const x=D.scheduler_cfg.regole_pausa_v397?.[+i];if(x)x[f]=v;});return;}
 if(t.dataset.num){const v=U.parse(t.value),min=+t.dataset.min,max=+t.dataset.max;if(!Number.isFinite(v)||v<min||v>max){t.setAttribute('aria-invalid','true');t.title=`Valore tra ${min} e ${max}`;return;}t.removeAttribute('aria-invalid');setPath(t.dataset.num,v);return;}
 if(t.dataset.store){const k=t.dataset.store,v=t.value.trim();if(k==='patrono_data'&&v&&!/^\d{2}-\d{2}$/.test(v)){t.setAttribute('aria-invalid','true');err(box,'store','Patrono: scrivi mese e giorno, ad esempio 06-24.');return;}
  if(STORE.find(x=>x[0]===k)?.[2]&&!v){t.setAttribute('aria-invalid','true');err(box,'store','Campo obbligatorio: serve per report, PDF e backup.');return;}
  t.removeAttribute('aria-invalid');err(box,'store','');U.commit(D=>{D[k]=v;});return;}
 if(t.dataset.ripgen!==undefined){const v=t.value;U.commit(D=>{D.scheduler_cfg=D.scheduler_cfg||{};if(v==='ingressi')delete D.scheduler_cfg.ripartizione_giorni;else D.scheduler_cfg.ripartizione_giorni=v;});return;}
 if(t.dataset.prodtarget!==undefined){const raw=t.value.trim(),v=raw===''?0:U.parse(raw);if(!(v>=0&&v<100000)){t.setAttribute('aria-invalid','true');err(box,'store','Obiettivo di produttività: scrivi un numero in euro all’ora, ad esempio 230.');return;}
  t.removeAttribute('aria-invalid');err(box,'store','');U.commit(D=>{D.wfm_v69=D.wfm_v69||{schema:'v69_wfm_daily',config:{},daily:{},calibration:{}};D.wfm_v69.config=D.wfm_v69.config||{};D.wfm_v69.config.target_productivity=v;});return;}
 if(t.dataset.zfmt){U.commit(D=>Z().setDateFormat(D,t.value));return;}
 if(t.dataset.sel){const raw=t.value;setPath(t.dataset.sel,/^\d+$/.test(raw)?Number(raw):raw);return;}
 if(t.dataset.fo){const F=root.GOPVFuori,[k,g]=t.dataset.fo.split('|'),q=f=>box.querySelector(`[data-fo="${k}|${g}|${f}"]`)?.value.trim()??'';const v={minuti:q('minuti'),min:q('min')};
  try{F.norm(v,`${F.LABEL[k]} ${g}`);}catch(x){t.setAttribute('aria-invalid','true');err(box,'fuori',x.message);return;}
  t.removeAttribute('aria-invalid');err(box,'fuori','');if(v.minuti===''||v.min===''){if(!(v.minuti===''&&v.min===''))return;}U.commit(D=>F.setGeneral(D,k,g,v.minuti===''?null:v));return;}
 if(t.dataset.fochi){const F=root.GOPVFuori,k=t.dataset.fochi;U.commit(D=>{const x=F.chi(D.scheduler_cfg,k);F.setChi(D,k,{...x,modo:t.value});});return;}
 if(t.dataset.forep||t.dataset.foper){const F=root.GOPVFuori,rep=!!t.dataset.forep,[k,v]=(t.dataset.forep||t.dataset.foper).split('|');
  U.commit(D=>{const x=F.chi(D.scheduler_cfg,k),L=new Set(rep?x.reparti:x.persone);if(t.checked)L.add(v);else L.delete(v);F.setChi(D,k,{...x,[rep?'reparti':'persone']:[...L]});});return;}
 if(t.dataset.open){const g=t.dataset.open,on=t.checked;U.commit(D=>GOPVOpening.set(D,g,{closed:!on}));return;}
 if(t.dataset.oa||t.dataset.ob){const g=t.dataset.oa||t.dataset.ob,isA=!!t.dataset.oa,v=isA?time(t.value):root.GOPVWeek.clock(t.value,true);
  try{if(!v)throw new Error(`${g}: orario non valido (formato 09:00).`);GOPVOpening.set(JSON.parse(JSON.stringify({scheduler_cfg:D.scheduler_cfg})),g,isA?{a:v}:{b:v});}
  catch(x){t.setAttribute('aria-invalid','true');err(box,'orari',x.message);return;}
  t.removeAttribute('aria-invalid');err(box,'orari','');U.commit(D=>GOPVOpening.set(D,g,isA?{a:v}:{b:v}));return;}
 if(t.dataset.pmx){const [g,h]=t.dataset.pmx.split('|'),raw=t.value.trim(),v=raw===''?null:U.parse(raw);if(raw!==''&&(!Number.isInteger(v)||v<1||v>60)){t.setAttribute('aria-invalid','true');t.title='Numero intero da 1 a 60, vuoto = nessun massimo';return;}t.removeAttribute('aria-invalid');
  U.commit(D=>{const c=D.scheduler_cfg,f=c.presidio_max_fasce=c.presidio_max_fasce||{};f[g]=f[g]||{};if(v===null)delete f[g][h];else f[g][h]=v;});return;}
 if(t.dataset.cpg){const g=t.dataset.cpg,v=t.value;U.commit(D=>{const c=D.scheduler_cfg;c.chiusura_policy_gg=c.chiusura_policy_gg||{};if(v==='default')delete c.chiusura_policy_gg[g];else c.chiusura_policy_gg[g]=v;});return;}
 if(t.dataset.cdp){const i=t.dataset.cdp.indexOf('|'),g=t.dataset.cdp.slice(0,i),n=t.dataset.cdp.slice(i+1),v=t.value;
  U.commit(D=>{const c=D.scheduler_cfg,P=c.chiusura_dip_policy_gg=c.chiusura_dip_policy_gg||{};P[g]=P[g]||{};if(v==='default')delete P[g][n];else P[g][n]=v;});return;}
 if(t.dataset.bool){setPath(t.dataset.bool,!!t.checked);return;}
 if(t.dataset.pf){const [g,h]=t.dataset.pf.split('|'),raw=t.value.trim(),v=raw===''?null:U.parse(raw);if(raw!==''&&(!Number.isInteger(v)||v<0||v>30)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');
  U.commit(D=>{const c=D.scheduler_cfg,f=c.presidio_min_fasce=c.presidio_min_fasce||{};f[g]=f[g]||{};if(v===null)delete f[g][h];else f[g][h]=v;});return;}
 if(t.dataset.gb){const [i,k,inv]=t.dataset.gb.split('|');U.commit(D=>{const g=D.gruppi_presidio[+i];g[k]=inv?!!t.checked:t.checked;});return;}
 if(t.dataset.g){const [i,k,type,min,max]=t.dataset.g.split('|');const raw=t.value.trim();let v=raw;
  if(k==='nome'){v=raw.toUpperCase();if(!v||D.gruppi_presidio.some((x,j)=>j!==+i&&String(x.nome).toUpperCase()===v)){t.setAttribute('aria-invalid','true');err(box,'grp','Nome reparto vuoto o già usato.');return;}}
  else if(type==='int'){if(raw===''&&k==='target_persone')v=null;else{v=U.parse(raw);if(!Number.isInteger(v)||v<+min||v>+max){t.setAttribute('aria-invalid','true');err(box,'grp',`Valore intero tra ${min} e ${max}.`);return;}}}
  else if(type==='time'){if(raw===''){v='';}else{v=time(raw)||root.GOPVWeek.clock(raw,true);if(!v){t.setAttribute('aria-invalid','true');err(box,'grp','Orario non valido (es. 09:00).');return;}}}
  t.removeAttribute('aria-invalid');err(box,'grp','');
  U.commit(D=>{const gg=D.gruppi_presidio[+i];if(k==='nome'){const old=gg.nome;gg.nome=v;renameGroup(D,old,v);}else if(v===null)delete gg[k];else gg[k]=v;if(k==='righe')DAYS.forEach(d=>{try{root.ensureGroupRows?.(d);}catch(_){}});});}}
function action(a,b,ev){const D=U.state();if(root.GOPV100UI?.mtAction(a,b,ev))return;if(root.GOPV95RepartiUI?.action(a,b,ctx))return;
 if(a==='topic'){ctx.topic=b.dataset.k;U.rerender();requestAnimationFrame(()=>document.querySelector('#p-rules .u-topic-ed h2')?.scrollIntoView({block:'nearest'}));return;}
 if(a==='mode'){const [p,v]=b.dataset.k.split('|');if(fixed(p)||LEGGE.has(p))return;setPath(p,v);return;}
 if(a==='t397on'){U.commit(D=>{D.scheduler_cfg.tipi_turno_v397=[T7().fromCurrent(D)];});return;}
 if(a==='t397off'){if(!root.confirm||root.confirm('Togliere le tipologie di spezzato? Torna a valere un solo spezzato con le regole della pagina.'))U.commit(D=>{delete D.scheduler_cfg.tipi_turno_v397;});return;}
 if(a==='t397add'){U.commit(D=>{const L=D.scheduler_cfg.tipi_turno_v397=D.scheduler_cfg.tipi_turno_v397||[];const base=L.at(-1)||T7().fromCurrent(D);let k=L.length+1;while(L.some(t=>t.id==='t'+k))k++;
  L.push({...base,id:'t'+k,nome:'Nuova tipologia '+k});});return;}
 if(a==='t397rm'){const i=+b.dataset.k;U.commit(D=>{D.scheduler_cfg.tipi_turno_v397?.splice(i,1);});return;}
 if(a==='p397on'){U.commit(D=>{D.scheduler_cfg.regole_pausa_v397=T7().DEF_PAUSE();});return;}
 if(a==='p397off'){U.commit(D=>{delete D.scheduler_cfg.regole_pausa_v397;});return;}
 if(a==='p397add'){U.commit(D=>{const L=D.scheduler_cfg.regole_pausa_v397=D.scheduler_cfg.regole_pausa_v397||[];const last=L.at(-1);L.push({oltre:last?Math.min(12,(+last.oltre||0)+1):6,pausa_min:last?.pausa_min??15,pausa_max:last?.pausa_max??30,ft:true,pt:true});});return;}
 if(a==='p397rm'){const i=+b.dataset.k;U.commit(D=>{D.scheduler_cfg.regole_pausa_v397?.splice(i,1);if(!D.scheduler_cfg.regole_pausa_v397?.length)delete D.scheduler_cfg.regole_pausa_v397;});return;}
 if(a==='ft'){root.gopvSettings?.();return;}
 if(a==='grpmore'){ctx.grpMore=!ctx.grpMore;U.rerender();return;}
 if(a==='adopt'){U.commit(D=>{const k=GOPVOpening.adoptAsEvents(D);root.notify?.(`✓ ${k} eccezioni create negli eventi della Produttività.`);});return;}
 if(a==='dismiss'){U.commit(D=>GOPVOpening.dismiss(D));return;}
 if(a==='reset'){if(!root.confirm||root.confirm('Ripristinare i valori consigliati di tutte le regole dei turni? Reparti, orari e persone non cambiano.')){root._v61Reset?.();try{root.setMod?.();}catch(_){}U.rerender();}return;}
 if(a==='addgrp'){U.commit(D=>{let k=1;while((D.gruppi_presidio||[]).some(g=>g.nome==='REPARTO '+k))k++;const g={nome:'REPARTO '+k,righe:2,min_persone:1,vincolo_min_attivo:true};if(root.GOPV95Presidi)g.presidio_v95=root.GOPV95Presidi.blank();(D.gruppi_presidio=D.gruppi_presidio||[]).push(g);if(ctx)ctx.r95sel=D.gruppi_presidio.length-1;});return;}
 if(a==='delgrp'){const i=+b.dataset.k,g=D.gruppi_presidio[i];if(!root.confirm||root.confirm(`Eliminare il reparto ${g.nome}? Le righe vuote dei turni di questo reparto verranno rimosse.`))U.commit(D=>{D.gruppi_presidio.splice(i,1);DAYS.forEach(d=>{D.entries[d]=(D.entries[d]||[]).filter(r=>r._grp!==g.nome||r.dipendente||GOPVHours.rowMinutes(r)||r.causale);});});}}
function bind(box){if(box.__u90rules)return;box.__u90rules=true;box.addEventListener('change',e=>onChange(e,box));
 box.addEventListener('toggle',e=>{if(e.target.dataset?.uDet==='ex')ctx.exOpen=e.target.open;if(e.target.dataset?.uDet==='mx')ctx.mxOpen=e.target.open;if(e.target.dataset?.uDet==='cw')ctx.cwOpen=e.target.open;},true);}
// Apertura diretta di un argomento (da Produttività, Colab, criticità): gopvOpenRules('presidio').
root.gopvOpenRules=function(topic){if(topic==='reparti'){root.gopvShowReparti?.();return;}if(topic==='calcolo'){root.v68ShowFinal?.('colab');requestAnimationFrame(()=>{const d=document.querySelector('[data-ux03="calcolo"]');if(d){d.open=true;d.scrollIntoView({block:'nearest'});}});return;}const c=U.ctxFor({id:'rules'});if(topic)c.topic=topic;root.v68ShowDemand?.('rules');U.rerender();};
// D-180: apre un reparto preciso (da «Prepara la settimana» e dalle criticità di copertura).
// D-393: i reparti hanno una pagina propria (menu Persone): ui393-reparti.js ridefinisce gopvOpenReparto.
root.GOPVRulesUI={onChange:(e,box)=>onChange(e,box),action:(a,b,ev)=>action(a,b,ev),mode:(D,path,label)=>mode(D,path,label),V};
U.screen({id:'rules',title:'Regole e presidi',panels:['rules'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.scheduler_cfg,D.gruppi_presidio,D.week_start,D.nome_pv,D.codice_negozio,D.nome_manager,D.patrono_data,D.patrono_nome,D.ore_full_time,D.causali,D.causali_week,Object.values(D.turni_db||{}).map(p=>[p.gruppo_presidio,p.reparti_abilitati]),c.topic,c.grpMore,c.r95sel,c.r95tab,c.r95day,c.r95pop])});
})(typeof window!=='undefined'?window:globalThis);
