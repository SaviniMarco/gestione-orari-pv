/* Regole, reparti e vincoli (UI 90). Semplificazione: ogni regola è una riga con modalità + limite insieme
 * (prima: due righe separate), quattro schede invece di otto sezioni, orari di apertura in un solo punto.
 * Percorsi dati invariati (scheduler_cfg.rules_v61.*, gruppi_presidio, apertura_gg/chiusura_gg/chiuso_gg).
 * Gli orari di apertura erano memorizzati due volte (scheduler_cfg e produttivita.orari_apertura_gg, BUG-007):
 * qui si scrivono entrambi, e una differenza esistente è segnalata con il pulsante «Allinea».
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {DAYS,DAY_LONG,esc,fmt}=U;
let ctx=null;
const R='scheduler_cfg.rules_v61.',V=R+'vincoli.',L=R+'limiti.';
// [modalità, etichetta, spiegazione, [[limite, etichetta breve, min, max, passo, unità]…]]
const SECTIONS=[
 ['Durata dei turni',[
  [V+'ore_contrattuali','Rispettare le ore di contratto','Il totale settimanale deve coincidere con le ore dovute (contratto meno assenze).',[]],
  [V+'min_ore_turno','Durata minima del turno','Evita turni troppo corti.',[[L+'min_ore_turno','minimo',1,8,.5,'h']]],
  [V+'max_ore_giorno','Massimo ore al giorno','Impedisce turni più lunghi del limite.',[[L+'max_ore_giorno','massimo',4,10,.5,'h']]]]],
 ['Riposi',[
  [V+'riposo_11h','Riposo di 11 ore tra due turni','Tempo tra l’uscita di un giorno e l’entrata del successivo.',[]],
  [V+'riposi_minimi','Riposi settimanali minimi','Giorni liberi garantiti.',[[L+'min_riposi_ft','tempo pieno',0,4,1,'gg'],[L+'min_riposi_pt','part time',0,5,1,'gg']]],
  [V+'riposi_consecutivi','Riposi consecutivi','Affianca i giorni di riposo quando possibile.',[]],
  [V+'max_giorni_consecutivi','Massimo giorni lavorati di fila','Evita sequenze troppo lunghe.',[[L+'max_giorni_consecutivi','massimo',2,7,1,'gg']]]]],
 ['Turni spezzati',[
  [V+'max_spezzati_sett','Massimo spezzati a settimana','Per persona.',[[L+'max_spezzati_sett','massimo',0,7,1,'']]],
  [V+'no_spezzato_sotto_6h','Niente spezzato sotto le 6 ore','Un turno breve resta continuo.',[]],
  [V+'min_parte_spezzato','Durata minima di ogni parte','Ore minime prima e dopo la pausa.',[[L+'min_parte_spezzato_h','minimo',1,5,.5,'h']]],
  [V+'max_pausa_spezzato','Pausa dello spezzato','Intervallo tra le due parti.',[[L+'min_pausa_spezzato_h','da',0,4,.25,'h'],[L+'max_pausa_spezzato_h','a',.5,6,.25,'h']]]]],
 ['Presidio, reparti e cassa',[
  [V+'presidio_min_generale','Presidio minimo del negozio','Persone minime in ogni fascia di apertura.',[[L+'presidio_min_default','persone',0,30,1,'']]],
  [V+'presidio_target_curva','Seguire ingressi e Money Time','Più copertura nelle fasce con più clienti.',[[L+'presidio_target_default','obiettivo',0,30,1,'pers.']]],
  [V+'presidio_min_reparto','Copertura minima dei reparti','Minimi impostati nella scheda Reparti.',[]],
  [V+'cassa_min','Copertura minima della cassa','Almeno una persona abilitata nelle fasce richieste.',[]],
  [V+'cassa_max_ore_persona','Limite ore cassa per persona','Distribuisce la cassa (0 = nessun limite generale).',[[L+'max_ore_cassa_sett_default','massimo',0,40,1,'h']]],
  [V+'chiavi_apertura','Chiavi in apertura','Persone con chiavi a inizio giornata.',[[L+'apertura_min_chiavi','almeno',0,5,1,'pers.']]],
  [V+'chiavi_chiusura','Chiavi in chiusura','Persone con chiavi a fine giornata.',[[L+'chiusura_min_chiavi','almeno',0,5,1,'pers.']]]]],
 ['Assenze, equità e stabilità',[
  [V+'ferie_malattia_permessi','Rispettare ferie, malattia e permessi','Le assenze approvate bloccano la persona.',[]],
  [V+'indisponibilita','Rispettare le indisponibilità','Giornate o fasce indicate come non disponibili.',[]],
  [V+'formazione_fuori_pv','Formazione fuori negozio','Conta le ore ma non il presidio.',[]],
  [V+'equita_chiusure','Distribuire le chiusure','Usa lo storico delle settimane.',[]],
  [V+'equita_weekend','Distribuire sabati e domeniche','Usa lo storico delle settimane.',[]],
  [V+'equita_spezzati','Distribuire gli spezzati','Bilancia tra le persone disponibili.',[]],
  [V+'stabilita_post_pubblicazione','Cambiare poco dopo la pubblicazione','Su un orario pubblicato modifica il minor numero di turni.',[]],
  [V+'turni_manual_locked','Rispettare i turni bloccati','I turni con lucchetto non cambiano.',[]],
  [V+'turni_manual_preferred','Mantenere i turni preferiti','Prova a conservarli.',[]]]]];
const CALC=[['scheduler_cfg.freeze_mode','Giorni da conservare','I turni bloccati restano comunque protetti.',[['nessuno','Ricalcola tutti i giorni'],['prima_oggi','Conserva i giorni prima di oggi'],['fino_oggi','Conserva fino a oggi incluso']]],
 ['scheduler_cfg.solver_strategy.mode','Tipo di calcolo','Per settimane complesse lascia il calcolo completo.',[['heavy_colab','Calcolo completo Colab (consigliato)'],['feasible_first','Trova prima una soluzione possibile'],['diagnostic_30min','Controllo rapido a 30 minuti'],['quality_refine','Migliora una soluzione esistente']]],
 ['scheduler_cfg.solver_strategy.gran_slot_final','Precisione dell’orario','15 minuti è più preciso, 30 minuti più veloce.',[[15,'15 minuti'],[30,'30 minuti']]],
 ['scheduler_cfg.rules_v61.zucchetti.data_format','Formato data per Zucchetti','Deve corrispondere al tracciato aziendale.',[['DD/MM/YYYY','GG/MM/AAAA'],['YYYY-MM-DD','AAAA-MM-GG']]]];
const CALC_NUM=[['scheduler_cfg.solver_strategy.tempo_max_a_min','Tempo massimo soluzione principale',5,180,1,'min'],['scheduler_cfg.solver_strategy.tempo_max_b_min','Tempo massimo soluzione alternativa',1,90,1,'min'],['scheduler_cfg.solver_strategy.n_workers','Potenza di calcolo (thread Colab)',1,16,1,'']];
const ZUC=[[V+'zucchetti_matricola','Matricola obbligatoria','Blocca l’esportazione se manca.'],[V+'zucchetti_causale','Causale mappata obbligatoria','Blocca l’esportazione se una causale non ha codice.'],[V+'zucchetti_orari','Orari validi','Blocca fasce incomplete, sovrapposte o non valide.']];

const get=(D,path)=>path.split('.').reduce((o,k)=>o?o[k]:undefined,D);
function ensure(){try{root._v61EnsureRules?.();}catch(_){}}
function setPath(path,val){ensure();U.commit(D=>{let o=D;const ps=path.split('.');for(let i=0;i<ps.length-1;i++)o=o[ps[i]]||(o[ps[i]]={});o[ps.at(-1)]=val;});ensure();}
function mode(D,path){const v=get(D,path)||'soft';return `<div class="u-mode" role="group" aria-label="Modalità">${[['hard','Obbligatoria'],['soft','Preferibile'],['off','Disattivata']].map(([k,l])=>`<button type="button" class="${v===k?'on '+k:''}" aria-pressed="${v===k}" data-u="mode" data-k="${esc(path+'|'+k)}">${l}</button>`).join('')}</div>`;}
function numIn(D,[path,lab,min,max,step,unit]){const v=get(D,path);return `<label class="u-switch" title="${esc(lab)}: ${min}–${max}"><span class="u-muted">${esc(lab)}</span><input type="text" inputmode="decimal" class="num" data-num="${esc(path)}" data-min="${min}" data-max="${max}" data-step="${step}" value="${esc(v==null?'':String(v).replace('.',','))}" aria-label="${esc(lab)}" style="width:64px"><span class="u-muted">${esc(unit)}</span></label>`;}

function opening(D){const c=D.scheduler_cfg||{},p=D.produttivita?.orari_apertura_gg||{};
 return DAYS.map(g=>{const a=c.apertura_gg?.[g]||c.apertura||'09:00',b=c.chiusura_gg?.[g]||c.chiusura||'21:00',pa=p[g]?.dal,pb=p[g]?.al;return {g,a,b,closed:!!c.chiuso_gg?.[g],diff:(pa&&pa!==a)||(pb&&pb!==b)?`${pa||a}–${pb||b}`:''};});}
function tabOrari(D){const o=opening(D),diff=o.filter(x=>x.diff&&!x.closed),c=D.scheduler_cfg||{};
 const hours=[];for(let h=6;h<24;h++)hours.push(String(h).padStart(2,'0')+':00');
 const used=hours.filter(h=>o.some(x=>!x.closed&&x.a<=h&&h<x.b));
 return `${diff.length?`<div class="u-alert warn"><b>Orari di apertura diversi tra Regole e Produttività</b> in ${diff.map(x=>x.g).join(', ')} (Produttività: ${diff.map(x=>x.g+' '+x.diff).join(', ')}). Il controllo dei turni usa quelli qui sotto. <button class="ds-btn sec" data-u="align">Allinea la Produttività a questi orari</button></div>`:''}
 <div class="u-cols"><div class="u-card"><h2>Orari di apertura</h2><table class="u-tab"><thead><tr><th>Giorno</th><th>Aperto</th><th>Apertura</th><th>Chiusura</th><th class="n">Ore</th></tr></thead><tbody>
 ${o.map((x,i)=>`<tr data-key="${'o|'+x.g}"><td>${DAY_LONG[i]}</td><td><label class="u-switch"><input type="checkbox" data-open="${x.g}" ${x.closed?'':'checked'}> ${x.closed?'chiuso':'aperto'}</label></td><td><input type="text" data-oa="${x.g}" value="${esc(x.a)}" style="width:72px" ${x.closed?'disabled':''} aria-label="Apertura ${DAY_LONG[i]}"></td><td><input type="text" data-ob="${x.g}" value="${esc(x.b)}" style="width:72px" ${x.closed?'disabled':''} aria-label="Chiusura ${DAY_LONG[i]}"></td><td class="n">${x.closed?'—':fmt((GOPVHours.endMin(x.b)-GOPVHours.startMin(x.a))/60,1)}</td></tr>`).join('')}</tbody></table>
 <div class="u-err" data-err="orari"></div><p class="u-note">Le aperture straordinarie e le chiusure di singole date si inseriscono come eventi nella pagina Budget e produttività.</p></div>
 <div class="u-card"><h2>Presidio minimo</h2>
  <div class="u-rule"><div><b>Presidio minimo del negozio</b><small>Persone minime in ogni fascia, salvo eccezioni orarie.</small></div><div class="ctl">${mode(D,V+'presidio_min_generale')}${numIn(D,['scheduler_cfg.presidio_min_default','persone',0,30,1,''])}</div></div>
  <h3>Eccezioni per fascia oraria</h3><p class="u-note" style="margin-top:0">Lascia vuoto per usare il valore generale (${esc(c.presidio_min_default??3)}).</p>
  <div class="u-scroll" style="max-height:320px"><table class="u-tab"><thead><tr><th>Ora</th>${DAYS.map(g=>`<th class="n">${g}</th>`).join('')}</tr></thead><tbody>
  ${used.map(h=>`<tr><td>${h.slice(0,2)}</td>${DAYS.map((g,i)=>{const x=o[i],on=!x.closed&&x.a<=h&&h<x.b,v=c.presidio_min_fasce?.[g]?.[h];return `<td class="n">${on?`<input type="text" inputmode="numeric" class="num" style="width:44px" data-pf="${g}|${h}" value="${esc(v??'')}" placeholder="${esc(c.presidio_min_default??3)}" aria-label="Presidio ${g} ${h}">`:'<span class="u-muted">—</span>'}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div></div></div>`;}

function tabReparti(D){const gs=D.gruppi_presidio||[],people=Object.values(D.turni_db||{});
 return `<div class="u-card"><h2>Reparti <span class="u-actions"><button class="ds-btn" data-u="addgrp">Aggiungi reparto</button></span></h2>
 <div class="u-scroll" style="max-height:none"><table class="u-tab" id="u-groups"><thead><tr><th>Nome</th><th class="n">Persone</th><th class="n" title="Righe mostrate nella griglia storica">Righe</th><th>Minimo attivo</th><th class="n">Minimo pers.</th><th class="n">Target pers.</th><th>Dalle</th><th>Alle</th><th>Solo cassa</th><th>Escluso dal presidio</th><th></th></tr></thead><tbody>
 ${gs.map((g,i)=>{const n=people.filter(p=>String(p.gruppo_presidio||'').trim().toUpperCase()===String(g.nome).trim().toUpperCase()).length;return `<tr data-key="${'g|'+i}">
  <td><input type="text" data-g="${i}|nome" value="${esc(g.nome)}" style="width:150px" aria-label="Nome reparto"></td><td class="n">${n}</td>
  <td class="n"><input type="text" class="num" data-g="${i}|righe|int|1|30" value="${esc(g.righe??1)}" style="width:48px"></td>
  <td><input type="checkbox" data-gb="${i}|vincolo_min_attivo|true" ${g.vincolo_min_attivo===false?'':'checked'} aria-label="Minimo attivo"></td>
  <td class="n"><input type="text" class="num" data-g="${i}|min_persone|int|0|30" value="${esc(g.min_persone??g.min??1)}" style="width:48px"></td>
  <td class="n"><input type="text" class="num" data-g="${i}|target_persone|int|0|30" value="${esc(g.target_persone??'')}" style="width:48px" placeholder="—"></td>
  <td><input type="text" data-g="${i}|ore_dal|time" value="${esc(g.ore_dal||'')}" placeholder="apertura" style="width:78px"></td>
  <td><input type="text" data-g="${i}|ore_al|time" value="${esc(g.ore_al||'')}" placeholder="chiusura" style="width:78px"></td>
  <td><input type="checkbox" data-gb="${i}|solo_cassa" ${g.solo_cassa?'checked':''} aria-label="Solo cassa"></td>
  <td><input type="checkbox" data-gb="${i}|escludi" ${g.escludi?'checked':''} aria-label="Escluso dal presidio"></td>
  <td class="n"><button class="ds-btn link" data-u="delgrp" data-k="${i}" ${n?`disabled title="${n} persone assegnate: spostale prima di eliminare"`:'title="Elimina reparto"'}>Elimina</button></td></tr>`;}).join('')||'<tr><td colspan="11" class="u-empty">Nessun reparto.</td></tr>'}</tbody></table></div>
 <div class="u-err" data-err="grp"></div>
 <p class="u-note">Rinominare un reparto aggiorna anche le persone e le righe dei turni che lo usano. Minimo e fascia oraria valgono per il controllo «Copertura minima dei reparti».</p></div>`;}

function tabTurni(D){return `<div class="u-cols3">${SECTIONS.map(([t,rows])=>`<div class="u-card"><h2>${esc(t)}</h2>${rows.map(([p,l,h,lim])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl">${mode(D,p)}</div>${lim.length?`<div class="ctl" style="grid-column:1/-1">${lim.map(x=>numIn(D,x)).join('')}</div>`:''}</div>`).join('')}</div>`).join('')}</div>`;}
function tabCalcolo(D){return `<div class="u-cols3"><div class="u-card"><h2>Calcolo con Colab</h2>${CALC.slice(0,3).map(([p,l,h,opts])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl"><select data-sel="${esc(p)}" aria-label="${esc(l)}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(get(D,p))===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select></div></div>`).join('')}
 ${CALC_NUM.map(x=>`<div class="u-rule"><div><b>${esc(x[1])}</b></div><div class="ctl">${numIn(D,[x[0],'',x[2],x[3],x[4],x[5]])}</div></div>`).join('')}</div>
 <div class="u-card"><h2>Controlli per Zucchetti</h2>${ZUC.map(([p,l,h])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl">${mode(D,p)}</div></div>`).join('')}
 ${CALC.slice(3).map(([p,l,h,opts])=>`<div class="u-rule"><div><b>${esc(l)}</b><small>${esc(h)}</small></div><div class="ctl"><select data-sel="${esc(p)}">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(get(D,p))===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select></div></div>`).join('')}
 <p class="u-note"><button class="ds-btn link" ${U.go('v63OpenZucchettiProfile')}>Codici causali e profilo Zucchetti →</button></p></div></div>`;}

function render(c,D){ctx=c;ensure();const tab=c.tab||'orari';const rules=SECTIONS.flatMap(s=>s[1]);const hard=rules.filter(r=>get(D,r[0])==='hard').length;
 return `<div class="u-page">${U.head({title:'Regole, reparti e vincoli',sub:`${hard} regole obbligatorie su ${rules.length} · ${(D.gruppi_presidio||[]).length} reparti · valgono per il controllo dei turni e per il calcolo Colab`,
  actions:`<button class="ds-btn sec" data-u="reset" title="Ripristina i valori consigliati delle regole">Valori consigliati</button><button class="ds-btn sec" ${U.go('v664RulesHelp')}>Come funziona</button>${U.classicLink()}`})}
 <div class="u-tabs" role="tablist">${[['orari','Apertura e presidio'],['reparti','Reparti'],['turni','Regole dei turni'],['calcolo','Calcolo e controlli']].map(([k,l])=>`<button role="tab" aria-selected="${k===tab}" class="${k===tab?'on':''}" data-u="tab" data-k="${k}">${l}</button>`).join('')}</div>
 <p class="u-note" style="margin:-6px 0 10px"><b class="bad">Obbligatoria</b>: blocca la pubblicazione e Colab non la viola · <b class="warn">Preferibile</b>: Colab prova a rispettarla, il controllo segnala un avviso · <b>Disattivata</b>: ignorata.</p>
 ${tab==='reparti'?tabReparti(D):tab==='turni'?tabTurni(D):tab==='calcolo'?tabCalcolo(D):tabOrari(D)}</div>`;}

const time=v=>root.GOPVWeek?.clock(v);
function err(box,k,m){const e=box.querySelector(`[data-err="${k}"]`);if(e)e.textContent=m||'';}
function renameGroup(D,from,to){const up=s=>String(s||'').trim().toUpperCase();for(const p of Object.values(D.turni_db||{}))if(up(p.gruppo_presidio)===up(from))p.gruppo_presidio=to;
 for(const g of DAYS)for(const r of D.entries?.[g]||[]){if(r._grp===from)r._grp=to;if(r.dept===from)r.dept=to;}}
function onChange(e,box){const t=e.target,D=U.state();
 if(t.dataset.num){const v=U.num(t.value),min=+t.dataset.min,max=+t.dataset.max;if(!Number.isFinite(v)||v<min||v>max){t.setAttribute('aria-invalid','true');t.title=`Valore tra ${min} e ${max}`;return;}t.removeAttribute('aria-invalid');
  setPath(t.dataset.num,v);if(t.dataset.num==='scheduler_cfg.presidio_min_default')setPath(L+'presidio_min_default',v);return;}
 if(t.dataset.sel){const raw=t.value;setPath(t.dataset.sel,/^\d+$/.test(raw)?Number(raw):raw);return;}
 if(t.dataset.open){const g=t.dataset.open,on=t.checked;U.commit(D=>{D.scheduler_cfg.chiuso_gg={...(D.scheduler_cfg.chiuso_gg||{}),[g]:!on};});return;}
 if(t.dataset.oa||t.dataset.ob){const g=t.dataset.oa||t.dataset.ob,isA=!!t.dataset.oa,v=isA?time(t.value):root.GOPVWeek.clock(t.value,true);const o=opening(D).find(x=>x.g===g);
  const a=isA?v:o.a,b=isA?o.b:v;if(!v||GOPVHours.slotMinutes(a,b)<=0){t.setAttribute('aria-invalid','true');err(box,'orari',`${g}: orario non valido (la chiusura deve essere dopo l’apertura, formato 09:00).`);return;}
  t.removeAttribute('aria-invalid');err(box,'orari','');
  U.commit(D=>{const c=D.scheduler_cfg;c.apertura_gg={...(c.apertura_gg||{}),[g]:a};c.chiusura_gg={...(c.chiusura_gg||{}),[g]:b};const p=D.produttivita.orari_apertura_gg=D.produttivita.orari_apertura_gg||{};p[g]={...(p[g]||{}),dal:a,al:b};});return;}
 if(t.dataset.pf){const [g,h]=t.dataset.pf.split('|'),raw=t.value.trim(),v=raw===''?null:U.num(raw);if(raw!==''&&(!Number.isInteger(v)||v<0||v>30)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');
  U.commit(D=>{const c=D.scheduler_cfg,f=c.presidio_min_fasce=c.presidio_min_fasce||{};f[g]=f[g]||{};if(v===null)delete f[g][h];else f[g][h]=v;});return;}
 if(t.dataset.gb){const [i,k,inv]=t.dataset.gb.split('|');U.commit(D=>{const g=D.gruppi_presidio[+i];if(inv)g[k]=t.checked?true:false;else g[k]=t.checked;});return;}
 if(t.dataset.g){const [i,k,type,min,max]=t.dataset.g.split('|');const raw=t.value.trim(),g=D.gruppi_presidio[+i];let v=raw;
  if(k==='nome'){v=raw.toUpperCase();if(!v||D.gruppi_presidio.some((x,j)=>j!==+i&&String(x.nome).toUpperCase()===v)){t.setAttribute('aria-invalid','true');err(box,'grp','Nome reparto vuoto o già usato.');return;}}
  else if(type==='int'){if(raw===''&&k==='target_persone')v=null;else{v=U.num(raw);if(!Number.isInteger(v)||v<+min||v>+max){t.setAttribute('aria-invalid','true');err(box,'grp',`Valore intero tra ${min} e ${max}.`);return;}}}
  else if(type==='time'){if(raw===''){v='';}else{v=time(raw)||root.GOPVWeek.clock(raw,true);if(!v){t.setAttribute('aria-invalid','true');err(box,'grp','Orario non valido (es. 09:00).');return;}}}
  t.removeAttribute('aria-invalid');err(box,'grp','');
  U.commit(D=>{const gg=D.gruppi_presidio[+i];if(k==='nome'){const old=gg.nome;gg.nome=v;renameGroup(D,old,v);}else if(v===null)delete gg[k];else gg[k]=v;if(k==='righe')DAYS.forEach(d=>{try{root.ensureGroupRows?.(d);}catch(_){}});});void g;}}
function action(a,b){const D=U.state();
 if(a==='tab'){ctx.tab=b.dataset.k;U.rerender();return;}
 if(a==='mode'){const [p,v]=b.dataset.k.split('|');setPath(p,v);return;}
 if(a==='reset'){if(!root.confirm||root.confirm('Ripristinare i valori consigliati di tutte le regole? Reparti, orari e persone non cambiano.')){root._v61Reset?.();try{root.setMod?.();}catch(_){}U.rerender();}return;}
 if(a==='align'){U.commit(D=>{const p=D.produttivita.orari_apertura_gg=D.produttivita.orari_apertura_gg||{};for(const x of opening(D))p[x.g]={...(p[x.g]||{}),dal:x.a,al:x.b};});return;}
 if(a==='addgrp'){U.commit(D=>{let n=1;while((D.gruppi_presidio||[]).some(g=>g.nome==='REPARTO '+n))n++;(D.gruppi_presidio=D.gruppi_presidio||[]).push({nome:'REPARTO '+n,righe:2,min_persone:1,vincolo_min_attivo:true});});return;}
 if(a==='delgrp'){const i=+b.dataset.k,g=D.gruppi_presidio[i];if(!root.confirm||root.confirm(`Eliminare il reparto ${g.nome}? Le righe vuote dei turni di questo reparto verranno rimosse.`))U.commit(D=>{D.gruppi_presidio.splice(i,1);DAYS.forEach(d=>{D.entries[d]=(D.entries[d]||[]).filter(r=>r._grp!==g.nome||r.dipendente||GOPVHours.rowMinutes(r)||r.causale);});});}}
function bind(box){if(box.__u90rules)return;box.__u90rules=true;box.addEventListener('change',e=>onChange(e,box));}
U.screen({id:'rules',title:'Regole, reparti e vincoli',panels:['rules'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.scheduler_cfg,D.gruppi_presidio,D.produttivita?.orari_apertura_gg,Object.values(D.turni_db||{}).map(p=>p.gruppo_presidio),c.tab])});
})(typeof window!=='undefined'?window:globalThis);
