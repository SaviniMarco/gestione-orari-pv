/* Regole (UI 90, rivista in Fase 7).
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
  [V+'min_ore_turno','Durata minima del turno','Evita turni troppo corti.',[[L+'min_ore_turno','minimo',1,12,.5,'h']],D=>`turno di almeno ${n(get(D,L+'min_ore_turno'))} h`],
  [V+'max_ore_giorno','Massimo ore al giorno','Impedisce turni più lunghi del limite.',[[L+'max_ore_giorno','massimo',4,13,.5,'h']],D=>`al massimo ${n(get(D,L+'max_ore_giorno'))} h al giorno`],
  [V+'max_ore_continue','Ore di fila senza pausa','Oltre queste ore il turno deve avere una pausa.',[[L+'max_ore_continue_h','massimo',2,12,.5,'h']],D=>`pausa dopo ${n(get(D,L+'max_ore_continue_h'))} h di fila`]],
 riposi:[
  [V+'riposo_11h','Riposo tra due turni','Tra l’uscita di un giorno e l’entrata del successivo.',[[L+'riposo_tra_turni_h','almeno',0,24,.5,'h']],D=>`${n(get(D,L+'riposo_tra_turni_h'))} h tra due turni`],
  [V+'domeniche_riposo','Domeniche di riposo nel mese','Chi le ha già avute tutte, la domenica dopo lavora. Ferie e giorno libero fisso non contano.',[[L+'domeniche_riposo_mese','massimo',0,5,1,'']],D=>`al massimo ${n(get(D,L+'domeniche_riposo_mese'))} domeniche libere al mese`],
  [V+'riposi_minimi','Riposi settimanali minimi','Giorni liberi garantiti.',[[L+'min_riposi_ft','tempo pieno',0,4,1,'gg'],[L+'min_riposi_pt','part time',0,5,1,'gg']],D=>`${n(get(D,L+'min_riposi_ft'))} riposi (part time ${n(get(D,L+'min_riposi_pt'))})`],
  [V+'riposi_consecutivi','Riposi consecutivi','Affianca i giorni di riposo quando possibile.',[],()=>'riposi affiancati'],
  [V+'max_giorni_consecutivi','Massimo giorni lavorati di fila','Evita sequenze troppo lunghe.',[[L+'max_giorni_consecutivi','massimo',2,7,1,'gg']],D=>`al massimo ${n(get(D,L+'max_giorni_consecutivi'))} giorni di fila`]],
 spezzati:[
  [V+'max_spezzati_sett','Quanti spezzati a settimana può fare una persona?','Conta ogni spezzato, lungo o corto.',[[L+'max_spezzati_sett','massimo',0,7,1,'']],D=>`al massimo ${n(get(D,L+'max_spezzati_sett'))} a settimana`],
  [V+'no_spezzato_sotto_6h','Da quante ore si può spezzare un turno?','Un turno più corto resta tutto di fila.',[[L+'spezzato_min_ore_giorno','solo oltre',2,10,.5,'h']],D=>`solo turni oltre ${n(get(D,L+'spezzato_min_ore_giorno'))} h`],
  [V+'min_parte_spezzato','Quanto deve durare ogni parte?','Prima e dopo la pausa.',[[L+'min_parte_spezzato_h','almeno',.5,6,.5,'h']],D=>`parti di almeno ${n(get(D,L+'min_parte_spezzato_h'))} h`],
  [V+'parti_turno_con_pausa','Turno con pausa breve (non è uno spezzato)','Con una pausa fino al limite indicato il turno non è uno spezzato: la durata da cui si può spezzare non vale e la durata minima di ciascuna parte è preferibile. Scegli «Obbligatoria» per renderla vincolante.',[[L+'pausa_breve_max_min','pausa fino a',15,180,15,'min']],D=>`con pausa fino a ${n(get(D,L+'pausa_breve_max_min'))} min, parti di almeno ${n(get(D,L+'min_parte_spezzato_h'))} h preferibili`],
  [V+'max_pausa_spezzato','Quanto può durare la pausa in mezzo?','Dall’uscita della prima parte al rientro.',[[L+'min_pausa_spezzato_h','da',0,6,.25,'h'],[L+'max_pausa_spezzato_h','a',.5,12,.25,'h']],D=>`pausa ${n(get(D,L+'min_pausa_spezzato_h'))}–${n(get(D,L+'max_pausa_spezzato_h'))} h`],
  // v97 (P1-2, D-325): massimo per persona a settimana di ogni tipologia (0 = nessun limite); la scheda persona può fissare un valore proprio.
  [V+'tipologie_settimana','Massimo per tipologia di turno','Per persona, nella settimana. 0 = nessun limite. Nella scheda della persona puoi fissare un valore diverso. Mattina = turno che non va oltre metà giornata + 1 h; pomeriggio = che non inizia prima di metà giornata − 1 h. «Obbligatoria» può rendere impossibile coprire aperture o chiusure.',
   [[L+'max_chiusure_sett','chiusure',0,7,1,''],[L+'max_aperture_sett','aperture',0,7,1,''],[L+'max_mattine_sett','mattine',0,7,1,''],[L+'max_pomeriggi_sett','pomeriggi',0,7,1,'']],
   D=>{const t=[['chiusure','max_chiusure_sett'],['aperture','max_aperture_sett'],['mattine','max_mattine_sett'],['pomeriggi','max_pomeriggi_sett']].filter(([,k])=>Number(get(D,L+k))>0).map(([l,k])=>`al massimo ${n(get(D,L+k))} ${l}`);return t.length?t.join(', '):'nessun limite per tipologia';}]],
 // D-424 (Marco 25/12): meno cambi di reparto, altrimenti cala la produttività.
 cambi:[[V+'cambi_reparto','Quante volte una persona può cambiare reparto in un giorno?','Di norma nessuna: ognuno resta tutto il giorno nello stesso reparto e si sposta solo se serve a coprire una fascia scoperta. Vale anche tra prima e dopo la pausa; le attività non contano. «Preferibile»: il massimo si supera solo per non lasciare scoperta una fascia obbligatoria. «Obbligatoria»: non si supera mai. 0 = mai.',[[L+'max_cambi_reparto_giorno','massimo',0,6,1,'al giorno']],D=>{const v=Number(get(D,L+'max_cambi_reparto_giorno'));return v?`al massimo ${n(v)} ${v===1?'cambio':'cambi'} al giorno, solo se serve a coprire`:'nessun cambio di reparto nella giornata';}]],
 cassa:[
  [V+'cassa_min','Copertura minima della cassa','Almeno una persona abilitata nelle fasce richieste.',[],()=>'cassa sempre coperta'],
  [V+'cassa_max_ore_persona','Ore di cassa per persona','Distribuisce la cassa (0 = nessun limite).',[[L+'max_ore_cassa_sett_default','massimo',0,40,1,'h']],D=>{const v=Number(get(D,L+'max_ore_cassa_sett_default'));return v>0?`cassa al massimo ${n(v)} h a settimana`:'ore di cassa senza limite';}],
  [V+'chiavi_apertura','Chiavi in apertura','Persone con le chiavi a inizio giornata.',[[L+'apertura_min_chiavi','almeno',0,5,1,'pers.']],D=>`${n(get(D,L+'apertura_min_chiavi'))} con le chiavi in apertura`],
  [V+'chiavi_chiusura','Chiavi in chiusura','Persone con le chiavi a fine giornata.',[[L+'chiusura_min_chiavi','almeno',0,5,1,'pers.']],D=>`${n(get(D,L+'chiusura_min_chiavi'))} in chiusura`]],
 assenze:[
  [V+'ferie_malattia_permessi','Ferie, malattia e permessi','Le assenze approvate bloccano la persona.',[],()=>'assenze approvate'],
  [V+'indisponibilita','Indisponibilità tassative','Giornate o fasce indicate come non disponibili.',[],()=>'indisponibilità tassative'],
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
/** D-408: conferma prima di allentare una regola di legge o di contratto; poi vale la scelta. */
function okLegge(path,val,si,no){const m=root.GOPVLimiti?.loosens(path,get(U.state(),path),val);return !m||root.GOPVDialog.gate(m,{title:'Applicare la modifica?',ok:'Applica'},si,no);}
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
  ['spezzati','Turni spezzati',(()=>{const L=T7()?.tipi(D);if(!L)return ruleSummary(D,RULES.spezzati);const no=[V+'no_spezzato_sotto_6h',V+'min_parte_spezzato',V+'max_pausa_spezzato'];return `<b>${L.length} ${L.length===1?'tipo':'tipi'} di spezzato</b><br>`+ruleSummary(D,RULES.spezzati.filter(r=>!no.includes(r[0])));})()],
  ['cambi','Cambi di reparto',ruleSummary(D,RULES.cambi)],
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
/** D-392/D-405: pre-apertura e post-chiusura senza attività. Una scheda per tipo: obbligatoria o preferibile, a chi si applica,
 *  un valore unico per tutti i giorni aperti e una riga per giorno con la frase che dice cosa succederà. */
const FOF=[['minuti','minuti'],['min','persone'],['resp','responsabili'],['chiavi','con le chiavi']];
function fuoriRule(D){const F=root.GOPVFuori;if(!F)return '';const c=D.scheduler_cfg||{},hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),tmn=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;};
 const reps=(D.gruppi_presidio||[]).map(g=>g?.nome).filter(Boolean),ppl=Object.keys(D.turni_db||{}),figs=ppl.filter(n=>F.FIG(D.turni_db[n]));
 const openDays=DAYS.filter(g=>!c.chiuso_gg?.[g]);
 const same=(k,f)=>{const L=openDays.map(g=>F.general(c,g,k)?.[f]||0);return L.length&&L[0]&&L.every(x=>x===L[0])?L[0]:'';};
 const block=k=>{const x=F.chi(c,k),n=F.eligible(D,k,c).length,md=F.modo(c,k),lab=F.LABEL[k],asks=openDays.some(g=>F.general(c,g,k)?.resp),who=F.eligible(D,k,c).filter(p=>figs.includes(p));
  // D-411: le date con orario diverso dal solito (settimana aperta e otto settimane dopo): la regola si sposta da sola, qui si vede dove
  const w0=D.week_start,G=root.GOPVCal,sp=[];if(w0&&G?.resolveDay)for(let i=0;i<63;i++){const d=G.add(w0,i),g=DAYS[i%7],b=GOPVOpening.base(D,g);let o=null;try{o=(i<7?GOPVOpening.effective(D,g):dayOpen(D,d));}catch(_){continue;}
   const v=F.forDate(D,d,c)[k];if(!v)continue;const same=(!o&&!b)||(o&&b&&o.a===b.a&&o.b===b.b);if(v.src!=='D'&&(same||(o&&b&&(k==='pre'?o.a===b.a:o.b===b.b))))continue;
   const t=!o?'negozio chiuso: nessuno':!F.on(v)?(v.src==='D'?'nessuno (scelto per questa data)':'nessuno'):`${k==='pre'?`apre alle ${o.a}: dalle ${hm(Math.max(0,tmn(o.a)-v.minuti))} alle ${o.a}`:`chiude alle ${o.b}: dalle ${o.b} alle ${hm(Math.min(1440,tmn(o.b)+v.minuti))}`}, ${esc(F.testo(v))}${v.src==='D'?' (scelto per questa data)':''}`;
   if(!F.on(v)&&v.src!=='D'&&!F.on(F.general(c,g,k)))continue;sp.push(`<li${i<7?' class="now"':''}><b>${DAY_LONG[i%7].toLowerCase()} ${d.slice(8)}/${d.slice(5,7)}</b>${i<7?' <span class="u-chip">settimana aperta</span>':''} ${t}</li>`);}
  const dates=sp.length?`<div class="u-fo-dates" data-ux411="${k}"><b>Date con orario diverso</b> <small class="u-muted">prossime 8 settimane; la regola si sposta da sola</small><ul>${sp.join('')}</ul><button type="button" class="ds-btn link" ${U.go('gopvShowCalendar')}>Cambia una data nel Calendario annuale →</button></div>`:`<p class="u-note" data-ux411="${k}">Se una data ha un orario diverso (Calendario annuale), la regola si sposta da sola${k==='pre'?': apertura alle 10 invece che alle 9 = tutto un’ora dopo':''}. Nelle prossime 8 settimane nessuna.</p>`;
  return `<section class="u-fo-card" data-ux405="${k}" data-draft="fuori-${k}"><h4>${k==='pre'?'Ingresso anticipato (pre-apertura)':'Uscita dopo la chiusura (post-chiusura)'} <small class="u-muted">${k==='pre'?'prima dell’apertura al pubblico':'dopo la chiusura al pubblico'}</small></h4>
  <div class="u-fo-all"><b>Tutti i giorni aperti</b>${FOF.map(([f,l],i)=>`<label><input type="text" inputmode="numeric" data-foall="${k}|${f}" value="${esc(same(k,f))}" placeholder="—" aria-label="${lab}, tutti i giorni: ${l}"> ${i===0?(k==='pre'?'minuti prima':'minuti dopo'):i===2?'di cui responsabili':i===3?'di cui con le chiavi':l}</label>`).join('')}
   <button type="button" class="ds-btn sec" data-u="foall" data-k="${k}">Applica a tutti i giorni</button>${openDays.some(g=>F.general(c,g,k))?`<button type="button" class="ds-btn link" data-u="foclear" data-k="${k}">Togli tutto</button>`:''}</div>
  ${dates}
  ${asks?(who.length?`<p class="u-note">Figure di responsabilità tra queste persone: <b>${esc(who.join(', '))}</b>.</p>`:`<p class="u-note"><span class="u-chip warn">Nessuna figura di responsabilità</span> Compila «Figura di responsabilità» nella scheda di chi lo è: <button type="button" class="ds-btn link" ${U.go('v68ShowPeople',['db'])}>Dipendenti →</button></p>`):''}
  <div class="u-fo-opt"><label>Se non si riesce <select data-fomodo="${k}" aria-label="${lab}: obbligatoria o preferibile"><option value="hard" ${md==='hard'?'selected':''}>Obbligatoria: la settimana non si valida</option><option value="soft" ${md==='soft'?'selected':''}>Preferibile: solo un avviso</option></select></label>
  <label>A chi si applica <select data-fochi="${k}" aria-label="${lab}: a chi si applica">${[['tutti','Tutti'],['reparti','Solo alcuni reparti'],['persone','Solo alcune persone']].map(([v,l])=>`<option value="${v}" ${x.modo===v?'selected':''}>${l}</option>`).join('')}</select> <span class="u-muted">${n} ${n===1?'persona':'persone'}</span></label></div>
  ${x.modo==='reparti'?`<div class="u-chips">${reps.map(r=>`<label class="u-switch"><input type="checkbox" data-forep="${k}|${esc(r)}" ${x.reparti.includes(r)?'checked':''}> ${esc(r)}</label>`).join('')}</div>`:''}
  ${x.modo==='persone'?`<div class="u-chips u-fo-ppl">${ppl.map(p=>`<label class="u-switch"><input type="checkbox" data-foper="${k}|${esc(p)}" ${x.persone.includes(p)?'checked':''}> ${esc(p)}</label>`).join('')}</div>`:''}</section>`;};
 return `<h3 style="margin:16px 0 4px">Ingresso anticipato e uscita dopo la chiusura: valori uguali per tutti i giorni e regole</h3>
 <p class="u-note">Persone presenti a negozio chiuso anche senza un’attività. Colab allunga i turni di chi è indicato; quelle ore sono lavorate ma non contano nel presidio né nella produttività. Chi ha un turno fisso o bloccato resta com’è. Per questa settimana si cambia in Giorni e orari, per un’altra data nel Calendario annuale.</p>
 ${block('pre')}${block('post')}`;}
/** Orario di una data qualsiasi: eventi del libro annuale e calendario (stessa risoluzione della settimana aperta). */
function dayOpen(D,d){const G=root.GOPVCal,A=root.GOPV86,y=+d.slice(0,4),e=D.produttivita?.annual86?.years?.[y]?.events?.[d];
 if(e?.type==='Chiusura')return null;if(e?.from&&e?.to)return {a:e.from,b:e.to};const v=G.resolveDay(D,d).orari.v;return v.chiuso?null:{a:v.a,b:v.b};}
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
/** D-449 (Marco 29/12: «non trovo più le pre-aperture»): ingresso anticipato e uscita dopo nella stessa riga dell'orario. */
function foGiorno(D,g){const F=root.GOPVFuori,X=root.GOPVSettimana449,c=D.scheduler_cfg||{};if(!F||!X)return '<td></td><td></td>';if(c.chiuso_gg?.[g])return '<td class="u-muted">—</td><td class="u-muted">—</td>';
 const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),o=GOPVOpening.base(D,g),t=x=>{const [h,m]=x.split(':').map(Number);return h*60+m;};
 return ['pre','post'].map(k=>{const v=F.general(c,g,k),m=F.incompleta(v),fr=m?`<span class="u-chip warn">${m}: così non vale</span>`:!F.on(v)||!o?'nessuno':`Dalle ${k==='pre'?hm(Math.max(0,t(o.a)-v.minuti))+' alle '+o.a:o.b+' alle '+hm(Math.min(1440,t(o.b)+v.minuti))}: ${esc(F.testo(v))}`;
  return `<td data-draft="fuori-${k}">${X.foCella(k,v,f=>`data-fo="${k}|${g}|${f}"`,DAY_LONG[DAYS.indexOf(g)],fr)}</td>`;}).join('');}
function edOrari(D){const m=D.scheduler_cfg?._opening_migration90;
 return `${m?`<div class="u-alert warn"><b>Orari della Produttività diversi da quelli del negozio</b> (settimana ${esc(m.week||'')}): ${m.diffs.map(d=>`${esc(d.g)} ${esc(d.prod)} invece di ${esc(d.store)}`).join(', ')}.
  Dalla versione 90 gli orari sono in un solo punto: il fabbisogno usa quelli qui sotto. Se in quella settimana l’orario era davvero diverso, trasformalo in eccezione per quelle date.
  <div class="u-chips" style="margin-top:6px"><button class="ds-btn sec" data-u="adopt">Crea le eccezioni per quelle date</button><button class="ds-btn link" data-u="dismiss">Usa gli orari del negozio</button></div></div>`:''}
 <table class="u-tab"><thead><tr><th>Giorno</th><th>Aperto</th><th>Apertura</th><th>Chiusura</th><th class="n">Ore</th><th>Ingresso anticipato</th><th>Uscita dopo la chiusura</th></tr></thead><tbody>
 ${DAYS.map((g,i)=>{const c=D.scheduler_cfg||{},closed=!!c.chiuso_gg?.[g],a=c.apertura_gg?.[g]||c.apertura||'09:00',b=c.chiusura_gg?.[g]||c.chiusura||'21:00';
  return `<tr data-key="${'o|'+g}"><td>${DAY_LONG[i]}</td><td><label class="u-switch"><input type="checkbox" data-open="${g}" ${closed?'':'checked'}> ${closed?'chiuso':'aperto'}</label></td><td><input type="text" data-oa="${g}" value="${esc(a)}" style="width:72px" ${closed?'disabled':''} aria-label="Apertura ${DAY_LONG[i]}"></td><td><input type="text" data-ob="${g}" value="${esc(b)}" style="width:72px" ${closed?'disabled':''} aria-label="Chiusura ${DAY_LONG[i]}"></td><td class="n">${closed?'—':U.hm((GOPVHours.endMin(b)-GOPVHours.startMin(a))/60)}</td>${foGiorno(D,g)}</tr>`;}).join('')}</tbody></table>
 <div class="u-err" data-err="orari" role="status"></div><div class="u-err" data-err="fuori-pre" role="status"></div><div class="u-err" data-err="fuori-post" role="status"></div>
 ${fuoriRule(D)}
 ${closureRule(D)}
 ${closedWeekly(D)}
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
// D-408: nessuna regola è fissa. Dove oggi c'è un riferimento di legge o di contratto si dice qual è, il valore resta di Marco.
const RIF={[V+'riposo_11h']:'Oggi per legge: 11 ore (D.Lgs. 66/2003, art. 7).',[V+'max_ore_continue']:'Oggi per legge: pausa oltre le 6 ore (D.Lgs. 66/2003, art. 8).',[V+'riposi_minimi']:'Oggi per legge: almeno un giorno ogni sette (D.Lgs. 66/2003, art. 9).'};
// D-397 (Marco 21/12): regole del turno separate per tempo pieno e part time, tipologie di spezzato, regole di pausa.
const T7=()=>root.GOPVTurni397;
const PTK=()=>new Map((T7()?.PT_RULES||[]).map(r=>[r[0],r]));
/** Riga «Part time»: come il tempo pieno oppure valori e modalità propri. */
function ptBlock(D,p,lim){const k=p.split('.').pop(),r=PTK().get(k);if(!r)return '';const P=T7().pt(D);
 const own=r[2].some(([lk])=>Object.prototype.hasOwnProperty.call(P.limiti,lk))||(r[1]&&['hard','soft','off'].includes(P.vincoli[r[1]]));
 const inputs=r[2].map(([lk])=>{const L=lim.find(x=>x[0]===L0+lk);return L?numIn(D,[R+'pt_v397.limiti.'+lk,L[1],L[2],L[3],L[4],L[5]]):'';}).join('');
 return `<div class="u-pt397" data-pt397-row="${esc(k)}" style="grid-column:1/-1;border-top:1px dashed var(--line,#ddd);padding-top:6px;margin-top:4px">
  <label class="u-switch"><input type="checkbox" data-pt397="${esc(k)}" ${own?'':'checked'}> <b>Part time</b>: come il tempo pieno</label>
  ${own?`<div class="ctl" style="margin-top:4px">${inputs}</div>${r[1]?`<div class="ctl" style="margin-top:4px">${mode(D,R+'pt_v397.vincoli.'+r[1],r[3]+' part time')}</div>`:''}`:''}</div>`;}
const L0=L;
function edRules(D,rows,ex){return rows.map(([p,l,h,lim])=>fixed(p)?Z().fixedRow(p.split('.').pop()):`<div class="u-rule" data-rule="${esc(p.split('.').pop())}"><div><b>${esc(l)}</b><small>${esc(h)}${RIF[p]?' '+esc(RIF[p]):''}</small>${ex?.[p]?`<small class="u-es">${esc(ex[p])}</small>`:''}</div>${lim.length?`<div class="ctl">${PTK().has(p.split('.').pop())||PTK().has((lim[0]||[''])[0].split('.').pop())?'<span class="u-muted" style="margin-right:6px">Tempo pieno</span>':''}${lim.map(x=>numIn(D,x)).join('')}</div>`:''}<div class="ctl" style="grid-column:1/-1">${mode(D,p,l)}</div>${T7()?ptBlock(D,p,lim):''}</div>`).join('');}
const fmtN=v=>v==null||v===''?'':String(v).replace('.',',');
/** D-409 (Marco 23/12: «io in queste regole non ci capisco niente»). Quattro domande con un esempio calcolato sui valori scritti;
 *  tutto il resto in «Casi particolari», chiuso se non è in uso. Stessi campi di prima, nessuna regola doppia: con le
 *  tipologie attive le prime tre risposte sono nelle schede delle tipologie e le tre domande non compaiono. */
const SP=k=>RULES.spezzati.find(r=>r[0]===V+k);
const oh=h=>{const m=Math.round(h*60);return Math.floor(m/60)+':'+String(m%60).padStart(2,'0');},ore=v=>n(v)+(Number(v)===1?' ora':' ore');
function esempi(D){const g=k=>Number(get(D,L+k)),da=g('spezzato_min_ore_giorno'),p=g('min_parte_spezzato_h'),a=Math.max(g('min_pausa_spezzato_h'),g('pausa_ccnl_min')/60||0),b=g('max_pausa_spezzato_h'),mx=g('max_spezzati_sett'),br=get(D,V+'parti_turno_con_pausa')==='off'?0:g('pausa_breve_max_min');
 return {[V+'no_spezzato_sotto_6h']:`Esempio: un turno di ${ore(da+1)} si può dividere in due parti, uno di ${ore(da)} no.`,
  [V+'min_parte_spezzato']:`Esempio: una parte 9:00–${oh(9+p)} va bene, 9:00–${oh(8.5+p)} è troppo corta.`,
  [V+'max_pausa_spezzato']:`Esempio: chi esce alle 13:00 rientra tra le ${oh(13+a)} e le ${oh(13+b)}.`+(br?` Fino a ${br} minuti di pausa non è uno spezzato, ma un turno con pausa.`:''),
  [V+'max_spezzati_sett']:mx>0?`Esempio: chi ne ha già ${mx} in settimana non ne riceve ${mx===1?'un altro':'altri'}.`:'Con 0 nessuno fa spezzati.'};}
function edSpezzati(D,c){const T=T7(),tipi=T?.tipi(D),pz=T?.pause(D),ex=esempi(D),open=c.spMore??!!pz;
 const q=tipi?['max_spezzati_sett']:['no_spezzato_sotto_6h','min_parte_spezzato','max_pausa_spezzato','max_spezzati_sett'];
 return `<p class="u-note" style="margin-top:0">Spezzato = turno in due parti con una pausa in mezzo. ${tipi?'Stai usando più tipi di spezzato: durata, parti e pausa sono scritte qui sotto, per ogni tipo.':'Rispondi a quattro domande: valgono per il calcolo Colab e per la Verifica.'}</p>
 ${tipi?tipiHtml(D):''}<div data-ux409="domande">${edRules(D,q.map(SP),ex)}</div>
 <details class="u-adv" data-ux409="casi" ${open?'open':''} style="margin-top:14px"><summary><b>Casi particolari</b> <span class="u-muted">· turno con pausa breve${tipi?'':', più tipi di spezzato'}, pause per durata, massimo aperture e chiusure</span></summary>
 ${edRules(D,[SP('parti_turno_con_pausa')])}${altriSpezzati(D)}${tipi?'':tipiHtml(D)}${pauseHtml(D)}<h3 style="margin:16px 0 4px">Aperture, chiusure, mattine e pomeriggi</h3>${edRules(D,[SP('tipologie_settimana')])}</details>`;}
/** Più tipi di spezzato: una scheda per tipo, che va a capo e non esce mai dalla pagina. */
function tipiHtml(D){const T=T7();if(!T)return '';const L=T.tipi(D);
 if(!L)return `<h3 style="margin:16px 0 4px">Più tipi di spezzato</h3><p class="u-note">Serve solo se vuoi ammettere spezzati diversi, per esempio uno corto per il part time e uno lungo per il tempo pieno. <button type="button" class="ds-btn sec" data-u="t397on">Usa più tipi di spezzato</button> <small class="u-muted">parte da un tipo uguale alle risposte qui sopra: finché non lo cambi, nulla cambia.</small></p>`;
 const cell=(i,f,v,l)=>`<input type="text" inputmode="decimal" data-t397="${i}|${f}" value="${esc(fmtN(v))}" aria-label="${esc(l)}">`;
 const pair=(i,t,l,a,b,u)=>`<div class="u-t409-f"><span>${l}</span><span>da ${cell(i,a,t[a],l+' da')} a ${cell(i,b,t[b],l+' a')} ${u}</span></div>`;
 const who=(i,t,k,l)=>`<div class="u-t409-f"><label class="u-switch"><input type="checkbox" data-t397="${i}|${k}" ${t[k]?'checked':''}> ${l}</label><span>massimo ${cell(i,'max_'+k,t['max_'+k],l+', massimo a settimana')} a settimana <small class="u-muted">(0 = conta solo il massimo generale)</small></span></div>`;
 return `<h3 style="margin:6px 0 4px">Tipi di spezzato ammessi</h3><p class="u-note" data-t397-help>Uno spezzato è ammesso se rientra in almeno un tipo attivo per quella persona. Valori in ore (6,5 = 6 ore e mezza).</p>
 <div class="u-t409">${L.map((t,i)=>{const e=T.validateTipo(t);return `<section class="u-t409-c" data-key="t397|${i}"><div class="u-t409-h"><input type="text" data-t397="${i}|nome" value="${esc(t.nome||'')}" aria-label="Nome del tipo"><button type="button" class="ds-btn link" data-u="t397rm" data-k="${i}" aria-label="Elimina ${esc(t.nome||'tipo')}">Elimina</button></div>
  ${pair(i,t,'Durata del turno','dur_min','dur_max','ore')}${pair(i,t,'Ogni parte','parte_min','parte_max','ore')}${pair(i,t,'Pausa in mezzo','pausa_min','pausa_max','ore')}
  <div class="u-t409-f"><span>Dalla prima entrata all’ultima uscita</span><span>massimo ${cell(i,'ampiezza_max',t.ampiezza_max,'Dalla prima entrata all’ultima uscita, massimo')} ore <small class="u-muted">(vuoto o 0 = nessun limite)</small></span></div>
  ${who(i,t,'ft','Tempo pieno')}${who(i,t,'pt','Part time')}
  ${e.length?`<p class="u-err">${esc(e[0])} Finché non è corretto Colab non lo usa.</p>`:''}</section>`;}).join('')||'<p class="u-empty">Nessun tipo: nessuno spezzato ammesso.</p>'}</div>
 <div class="u-err" data-err="t397" role="status"></div>
 <p class="u-chips"><button type="button" class="ds-btn sec" data-u="t397add">+ Aggiungi un tipo</button><button type="button" class="ds-btn link" data-u="t397off">Torna a un solo spezzato con le quattro domande</button></p>`;}
// Revisione 22/12 (scelta di Marco): impostazioni prima modificabili solo nella vecchia pagina Scheduler, uscita dal menu.
// Stessi campi: rules_v61.limiti.pausa_ccnl_min (motore e controllo: la pausa tra le parti non scende mai sotto) e
// scheduler_cfg.soglia_conteggio_spezzato_h (da quale pausa uno spezzato è «lungo»: conteggi, equità, motore).
function altriSpezzati(D){const c=D.scheduler_cfg||{};
 return `<div class="u-rule" data-r2212="pausa-ccnl"><div><b>Pausa minima da contratto</b><small>La pausa tra le due parti di uno spezzato non scende mai sotto questo valore, anche se sopra indichi meno.</small></div><div class="ctl">${numIn(D,[L+'pausa_ccnl_min','minuti',0,120,5,'min'])}</div></div>
 <div class="u-rule" data-r2212="soglia-spezzato"><div><b>Spezzato «lungo» da</b><small>Serve solo a distribuire in modo equo gli spezzati più scomodi. Il massimo a settimana conta tutti gli spezzati.</small></div><div class="ctl">${numIn(D,['scheduler_cfg.soglia_conteggio_spezzato_h','pausa di',.25,5,.25,'h'])}</div></div>`;}
// scheduler_cfg.fixed_template_rotation (predefinito sì): il motore ruota i turni standard A/B/C in base allo storico.
function rotazioneRow(D){const on=D.scheduler_cfg?.fixed_template_rotation!==false;
 return `<div class="u-rule" data-r2212="rotazione"><div><b>Ruotare i turni standard A/B/C</b><small>Per chi ha turni standard nella scheda: Colab alterna A, B e C in base alle settimane già salvate.</small></div><div class="ctl"><label class="u-switch"><input type="checkbox" data-bool="scheduler_cfg.fixed_template_rotation" ${on?'checked':''}> ${on?'sì':'no'}</label></div></div>`;}
/** Regole di pausa del turno con pausa breve, per durata del turno. */
function pauseHtml(D){const T=T7();if(!T)return '';const L=T.pause(D);
 const intro=`<h3 style="margin:16px 0 4px">Pausa breve in base alla durata del turno</h3><p class="u-note" data-p397-help>Per il turno di fila con una pausa breve (non uno spezzato). Esempio: oltre 6 ore pausa da 15 a 30 minuti, oltre 8 ore da 30 a 60. Vale la riga con la durata più alta superata.</p>`;
 if(!L)return intro+`<p><button type="button" class="ds-btn sec" data-u="p397on">Aggiungi regole di pausa</button> <small class="u-muted">oggi vale solo «Turno con pausa breve» qui sopra.</small></p>`;
 const c=(i,f,v)=>`<input type="text" inputmode="decimal" data-p397="${i}|${f}" value="${esc(fmtN(v))}" style="width:52px" aria-label="${esc(f)}">`;
 return intro+`<div class="ctl" data-rule="regole_pausa" style="margin:0 0 6px">${mode(D,V+'regole_pausa','Pausa breve in base alla durata')} <small class="u-muted">${get(D,V+'regole_pausa')==='hard'?'blocca la validazione':get(D,V+'regole_pausa')==='off'?'non viene controllata':'solo un avviso, non blocca'}</small></div><table class="u-tab u-p397"><thead><tr><th>Turni oltre (h)</th><th>Pausa da (min)</th><th>a (min)</th><th>Tempo pieno</th><th>Part time</th><th></th></tr></thead><tbody>${L.map((r,i)=>`<tr data-key="p397|${i}"><td>${c(i,'oltre',r.oltre)}</td><td>${c(i,'pausa_min',r.pausa_min)}</td><td>${c(i,'pausa_max',r.pausa_max)}</td>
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
  // Revisione schede 19/12: obiettivo di produttività del negozio inserito una volta (stesso campo di Budget e ingressi ›
  // Obiettivi giornalieri: wfm_v69.config.target_productivity). Serve al controllo settimanale in Prepara e Verifica.
  return `<div class="u-form" data-s101="obiettivo-prod" style="margin-top:8px"><label class="u-field"><span>Obiettivo di produttività €/ora (facoltativo)</span><input type="text" inputmode="decimal" data-prodtarget value="${t?esc(n(t)):''}" placeholder="es. 230" aria-label="Obiettivo di produttività euro all’ora" style="width:110px">
  <small class="u-muted">Ricavi ÷ ore lavorate che vuoi ottenere. Ogni settimana Prepara e Verifica confrontano le ore con quelle che il budget ricavi permette a questo obiettivo. Non cambia i turni.</small></label></div>`;})()}
 ${(()=>{const K=root.GOPV100Curve;if(!K?.RIP)return '';const v=K.ripGeneral(D);
  // D-388: criterio predefinito; ogni settimana si può cambiare subito da Crea l’orario
  return `<div class="u-form" data-s101="rip-generale" style="margin-top:8px"><label class="u-field"><span>Come dividere le ore tra i giorni (predefinito)</span><select data-ripgen aria-label="Come dividere le ore tra i giorni">${K.RIP.map(k=>`<option value="${k}" ${k===v?'selected':''}>${esc(K.RIP_LABEL[k])}</option>`).join('')}</select>
  <small class="u-muted">Con i ricavi a budget tutte le ore del giorno seguono il budget e il presidio minimo fa da soglia; con gli altri criteri si dividono le ore che restano dopo presidio minimo, reparti e attività. Per una singola settimana lo cambi in Ore e copertura.</small></label></div>`;})()}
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
const HINT={moneytime:'Fasce di maggiore affluenza: Colab dà più peso alla loro copertura. Stessa regola in grafici, file per Colab e motore.',negozio:'Dati del punto vendita usati in report, PDF, backup ed export, e il riferimento delle ore di un tempo pieno.',causali:'Assenze e causali che si possono scrivere nella griglia: se le ore sono pagate e se la persona conta nel presidio.',orari:'Orario standard del negozio per giorno della settimana.',presidio:'Quante persone devono essere sempre in negozio.',reparti:'Per ogni reparto: persone, fasce orarie con minimo e desiderato, giorni feriali, sabato, domenica e festivi.',durata:'Ore di contratto e lunghezza dei turni.',riposi:'Riposi tra turni e nella settimana.',spezzati:'Quando un turno si può dividere in due parti.',cambi:'Chi cambia reparto spesso rende meno: qui si decide quanto è ammesso.',cassa:'Copertura della cassa e chiavi di apertura e chiusura.',assenze:'Assenze, indisponibilità e turni fissati a mano.',equita:'Distribuzione equa di chiusure, weekend e spezzati.',calcolo:'Impostazioni del calcolo su Google Colab.',zucchetti:'Controlli prima dell’esportazione per Zucchetti.'};

// D-449: «Negozio e orari» (la base) è separato dalle regole: stessi argomenti, due voci di menu.
const NEGOZIO=['orari','negozio'];
function render(c,D){ctx=c;ensure();const t=c.topic||'orari',neg=NEGOZIO.includes(t),all=topics(D).filter(x=>NEGOZIO.includes(x[0])===neg),cur=all.find(x=>x[0]===t)||all[0];
 const rules=Object.values(RULES).flat(),hard=rules.filter(r=>get(D,r[0])==='hard').length;
 return `<div class="u-page">${U.head({title:neg?'Negozio e orari':'Regole',sub:neg?'Vale per tutte le settimane. Un orario diverso solo per una settimana si cambia in «Giorni e orari».':`${hard} regole obbligatorie · ${(D.gruppi_presidio||[]).length} reparti · valgono per il controllo dei turni e per il calcolo Colab`,
  actions:neg?`<button class="ds-btn sec" ${U.go('gopvShowGiorni')}>Orari di questa settimana →</button>`:`<button class="ds-btn sec" data-u="reset" title="Ripristina i valori consigliati delle regole dei turni">Valori consigliati</button><button class="ds-btn sec" ${U.go('v664RulesHelp')}>Come funziona</button>`})}
 <div class="u-rules${neg?' u-neg':''}">
  <nav class="u-topics" aria-label="Argomenti">${all.map(([k,l,s])=>`<button type="button" class="u-topic ${k===cur[0]?'on':''}" aria-current="${k===cur[0]?'true':'false'}" data-u="topic" data-k="${k}" title="${esc(String(s).replace(/<br>/g,'\n').replace(/<[^>]+>/g,''))}"><b>${esc(l)}</b><span>${s}</span></button>`).join('')}</nav>
  <section class="u-card u-topic-ed" aria-label="${esc(cur[1])}"><h2>${esc(cur[1])}</h2><p class="u-muted" style="margin:-4px 0 10px">${esc(HINT[cur[0]])}</p>
   ${cur[0]==='spezzati'?edSpezzati(D,c):RULES[cur[0]]?edRules(D,RULES[cur[0]])+(cur[0]==='equita'?rotazioneRow(D):''):EDIT[cur[0]](D,c)}
   ${RULES[cur[0]]||['presidio','reparti'].includes(cur[0])?'<p class="u-note"><b class="bad">Obbligatoria</b>: blocca la validazione e Colab non la viola · <b class="warn">Preferibile</b>: Colab prova a rispettarla, il controllo segnala un avviso · <b>Disattivata</b>: ignorata.</p>':''}
  </section></div></div>`;}

/** «Applica a tutti i giorni»: stessi valori in tutti i giorni aperti; «Togli tutto» svuota la settimana (annullabile). */
function foAll(b,clear){const F=root.GOPVFuori,k=b.dataset.k,card=b.closest('[data-ux405]'),box=b.closest('.ui90'),D=U.state(),v={};
 if(!clear){for(const [f] of FOF)v[f]=card.querySelector(`[data-foall="${k}|${f}"]`)?.value.trim()??'';
  if(!FOF.some(([f])=>v[f])){err(box,'fuori-'+k,'Scrivi prima i valori da ripetere in tutti i giorni.');return;}
  try{F.norm(v,F.LABEL[k]+', tutti i giorni');}catch(x){err(box,'fuori-'+k,x.message);return;}}
 err(box,'fuori-'+k,'');U.draftDone('fuori-'+k);
 U.commit(D=>{for(const g of DAYS)if(clear||!D.scheduler_cfg?.chiuso_gg?.[g])F.setGeneral(D,k,g,clear?null:v);});}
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
 if(t.dataset.num){const v=U.parse(t.value),min=+t.dataset.min,max=+t.dataset.max;if(!Number.isFinite(v)||v<min||v>max){t.setAttribute('aria-invalid','true');t.title=`Valore tra ${min} e ${max}`;return;}t.removeAttribute('aria-invalid');const k=t.dataset.num;if(okLegge(k,v,()=>{if(okLegge(k,v))setPath(k,v);},()=>{const old=get(U.state(),k);t.value=old==null?'':String(old).replace('.',',');}))setPath(k,v);return;}
 if(t.dataset.store){const k=t.dataset.store,v=t.value.trim();if(k==='patrono_data'&&v&&!/^\d{2}-\d{2}$/.test(v)){t.setAttribute('aria-invalid','true');err(box,'store','Patrono: scrivi mese e giorno, ad esempio 06-24.');return;}
  if(STORE.find(x=>x[0]===k)?.[2]&&!v){t.setAttribute('aria-invalid','true');err(box,'store','Campo obbligatorio: serve per report, PDF e backup.');return;}
  t.removeAttribute('aria-invalid');err(box,'store','');U.commit(D=>{D[k]=v;});return;}
 if(t.dataset.ripgen!==undefined){const v=t.value;U.commit(D=>{D.scheduler_cfg=D.scheduler_cfg||{};D.scheduler_cfg.ripartizione_giorni=v;});return;}
 if(t.dataset.prodtarget!==undefined){const raw=t.value.trim(),v=raw===''?0:U.parse(raw);if(!(v>=0&&v<100000)){t.setAttribute('aria-invalid','true');err(box,'store','Obiettivo di produttività: scrivi un numero in euro all’ora, ad esempio 230.');return;}
  t.removeAttribute('aria-invalid');err(box,'store','');U.commit(D=>{D.wfm_v69=D.wfm_v69||{schema:'v69_wfm_daily',config:{},daily:{},calibration:{}};D.wfm_v69.config=D.wfm_v69.config||{};D.wfm_v69.config.target_productivity=v;});return;}
 if(t.dataset.zfmt){U.commit(D=>Z().setDateFormat(D,t.value));return;}
 if(t.dataset.sel){const raw=t.value;setPath(t.dataset.sel,/^\d+$/.test(raw)?Number(raw):raw);return;}
 if(t.dataset.foall)return;// valore unico: vale con «Applica a tutti i giorni»
 if(t.dataset.fo){const F=root.GOPVFuori,[k,g]=t.dataset.fo.split('|'),L=FOF.map(([q])=>box.querySelector(`[data-fo="${k}|${g}|${q}"]`)).filter(Boolean),v=Object.fromEntries(L.map(i=>[i.dataset.fo.split('|')[2],i.value.trim()]));
  try{F.norm(v,`${F.LABEL[k]}, ${DAY_LONG[DAYS.indexOf(g)].toLowerCase()}`);}catch(x){t.setAttribute('aria-invalid','true');err(box,'fuori-'+k,x.message);return;}
  L.forEach(i=>{i.removeAttribute('aria-invalid');U.draftDone(i);});err(box,'fuori-'+k,'');U.commit(D=>F.setGeneral(D,k,g,v));return;}
 if(t.dataset.fomodo){const k=t.dataset.fomodo,v=t.value;U.draftDone(t);U.commit(D=>root.GOPVFuori.setModo(D,k,v));return;}
 if(t.dataset.fochi){const F=root.GOPVFuori,k=t.dataset.fochi;U.draftDone(t);U.commit(D=>{const x=F.chi(D.scheduler_cfg,k);F.setChi(D,k,{...x,modo:t.value});});return;}
 if(t.dataset.forep||t.dataset.foper){const F=root.GOPVFuori,rep=!!t.dataset.forep,[k,v]=(t.dataset.forep||t.dataset.foper).split('|');U.draftDone(t);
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
function action(a,b,ev){const D=U.state();if(a==='foall'||a==='foclear'){foAll(b,a==='foclear');return;}if(root.GOPV100UI?.mtAction(a,b,ev))return;if(root.GOPV95RepartiUI?.action(a,b,ctx))return;
 if(a==='topic'){ctx.topic=b.dataset.k;U.rerender();requestAnimationFrame(()=>document.querySelector('#p-rules .u-topic-ed h2')?.scrollIntoView({block:'nearest'}));return;}
 if(a==='mode'){const [p,v]=b.dataset.k.split('|');if(fixed(p)||!okLegge(p,v,()=>{if(okLegge(p,v))setPath(p,v);}))return;setPath(p,v);return;}
 if(a==='t397on'){U.commit(D=>{D.scheduler_cfg.tipi_turno_v397=[T7().fromCurrent(D)];});return;}
 if(a==='t397off'){root.GOPVDialog.ask('Togliere i tipi di spezzato?\n\nTorna a valere un solo spezzato, con le quattro domande della pagina.',{ok:'Togli',danger:true}).then(si=>{if(si)U.commit(D=>{delete D.scheduler_cfg.tipi_turno_v397;});});return;}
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
 if(a==='reset'){root.GOPVDialog.ask('Ripristinare i valori consigliati di tutte le regole dei turni?\n\nReparti, orari e persone non cambiano.',{ok:'Ripristina',danger:true}).then(si=>{if(!si)return;root._v61Reset?.();try{root.setMod?.();}catch(_){}U.rerender();});return;}
 if(a==='addgrp'){U.commit(D=>{let k=1;while((D.gruppi_presidio||[]).some(g=>g.nome==='REPARTO '+k))k++;const g={nome:'REPARTO '+k,righe:2,min_persone:1,vincolo_min_attivo:true};if(root.GOPV95Presidi)g.presidio_v95=root.GOPV95Presidi.blank();(D.gruppi_presidio=D.gruppi_presidio||[]).push(g);if(ctx)ctx.r95sel=D.gruppi_presidio.length-1;});return;}
 if(a==='delgrp'){const i=+b.dataset.k,g=D.gruppi_presidio[i];root.GOPVDialog.ask(`Eliminare il reparto ${g.nome}?\n\nLe righe vuote dei turni di questo reparto vengono tolte.`,{ok:'Elimina',danger:true}).then(si=>{if(!si||U.state().gruppi_presidio[i]?.nome!==g.nome)return;U.commit(D=>{D.gruppi_presidio.splice(i,1);DAYS.forEach(d=>{D.entries[d]=(D.entries[d]||[]).filter(r=>r._grp!==g.nome||r.dipendente||GOPVHours.rowMinutes(r)||r.causale);});});});}}
function bind(box){if(box.__u90rules)return;box.__u90rules=true;box.addEventListener('change',e=>onChange(e,box));
 box.addEventListener('toggle',e=>{if(e.target.dataset?.ux409==='casi')ctx.spMore=e.target.open;if(e.target.dataset?.uDet==='ex')ctx.exOpen=e.target.open;if(e.target.dataset?.uDet==='mx')ctx.mxOpen=e.target.open;if(e.target.dataset?.uDet==='cw')ctx.cwOpen=e.target.open;},true);}
// Apertura diretta di un argomento (da Produttività, Colab, criticità): gopvOpenRules('presidio').
root.gopvOpenRules=function(topic){if(topic==='reparti'){root.gopvShowReparti?.();return;}if(topic==='calcolo'){root.v68ShowFinal?.('colab');requestAnimationFrame(()=>{const d=document.querySelector('[data-ux03="calcolo"]');if(d){d.open=true;d.scrollIntoView({block:'nearest'});}});return;}const c=U.ctxFor({id:'rules'});if(topic)c.topic=topic;root.v68ShowDemand?.('rules');U.rerender();};
// D-180: apre un reparto preciso (da «Crea l’orario» e dalle criticità di copertura).
// D-393: i reparti hanno una pagina propria (menu Persone): ui393-reparti.js ridefinisce gopvOpenReparto.
root.gopvShowRegole=function(){const c=U.ctxFor({id:'rules'}),t=['orari','negozio',undefined].includes(c.topic)?'presidio':c.topic;root.gopvOpenRules(t);};
root.GOPVRulesUI={topic:()=>U.ctxFor({id:'rules'}).topic||'orari',onChange:(e,box)=>onChange(e,box),action:(a,b,ev)=>action(a,b,ev),mode:(D,path,label)=>mode(D,path,label),V};
U.screen({id:'rules',title:'Regole',panels:['rules'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.calendario_v330,D.produttivita?.annual86?.years,D.scheduler_cfg,D.gruppi_presidio,D.week_start,D.nome_pv,D.codice_negozio,D.nome_manager,D.patrono_data,D.patrono_nome,D.ore_full_time,D.causali,D.causali_week,Object.values(D.turni_db||{}).map(p=>[p.gruppo_presidio,p.reparti_abilitati]),c.topic,c.grpMore,c.r95sel,c.r95tab,c.r95day,c.r95pop])});
})(typeof window!=='undefined'?window:globalThis);
