/* Dipendenti e contratti (UI 90): elenco + scheda laterale modificabile, dati del negozio in alto.
 * I campi principali si modificano qui; la scheda completa storica (turni A/B/C, note, avanzate) resta disponibile.
 * Ogni modifica passa da GOPVUI.commit (annulla/ripeti, salvataggio). v96: campi facoltativi «pianificazione» e
 * «contratto_weekend» (assenti = automatica / no): i database esistenti non cambiano.
 */
(function(root){
'use strict';
const U=root.GOPVUI,W=root.GOPVWeek;if(!U||!W)return;
const {DAYS,esc,fmt,sgn}=U;
let ctx=null;
const FIELDS={ // campo: [etichetta, tipo, min, max, aiuto]
 matricola:['Matricola Zucchetti','text'],
 gruppo_presidio:['Reparto','group'],
 fte:['Ore settimanali di contratto','num',1,60,'FTE = ore ÷ ore di un tempo pieno'],
 giorni_lav_contratto:['Giorni lavorativi a settimana','int',0,7,'0 = automatico: 7 − riposi minimi'],
 riposi_min:['Riposi minimi a settimana','int',0,6],
 ore_cassa_max_sett:['Massimo ore in cassa a settimana','num',0,60,'0 = nessun limite'],
 // v97 (P1-2, D-325): limiti personali per tipologia (vuoto = regola generale di Regole › Spezzati e tipologie; 0 = nessun limite)
 max_chiusure_sett:['Massimo chiusure a settimana','opt',0,7,'Vuoto = regola generale'],max_aperture_sett:['Massimo aperture a settimana','opt',0,7,'Vuoto = regola generale'],
 max_mattine_sett:['Massimo mattine a settimana','opt',0,7,'Vuoto = regola generale'],max_pomeriggi_sett:['Massimo pomeriggi a settimana','opt',0,7,'Vuoto = regola generale'],
 fless:['Orario flessibile','bool'],wk_disponibile:['Disponibile nel weekend','bool',null,null,null,true],
 indennita_cassa:['Abilitato alla cassa','bool'],chiavi_apertura:['Chiavi apertura','bool'],chiavi_chiusura:['Chiavi chiusura','bool'],
 escluso_presidio:['Non conta nel presidio commerciale (riceve comunque un orario)','bool'],
 // v96 (D-140): chi pianifica la persona è un'impostazione distinta dal presidio (prima «escluso» toglieva anche l'orario).
 pianificazione:['Chi pianifica i turni','sel',null,null,'Automatica: li calcola Colab. A mano: li scrivi tu in griglia. Non disponibile: nessun turno finché non cambi.','auto',[['auto','Automatica (Colab)'],['manuale','A mano dal direttore'],['non_disponibile','Temporaneamente non disponibile']]],
 contratto_weekend:['Contratto solo weekend','bool',null,null,'Non entra nel confronto di sabati e domeniche'],
 // D-385: flag storico (prima solo nella vecchia finestra e nell'Excel). Conta quando la chiusura usa «Riposo solo per chi ha il flag».
 chiusura_come_riposo:['Giorno di chiusura del negozio = riposo','bool',null,null,'Vale per le chiusure con «Riposo solo per chi ha il flag»: per questa persona le ore non si scalano']};
const STORE=[['nome_pv','Nome punto vendita'],['codice_negozio','Codice negozio'],['nome_manager','Store manager'],['patrono_data','Patrono (MM-GG)'],['patrono_nome','Nome del patrono']];

function list(D){const m=W.model(D),q=(ctx.q||'').trim().toLowerCase(),ft=root.GOPV86?.fullTimeHours?root.GOPV86.fullTimeHours(D):40;
 return {m,ft,rows:m.people.filter(p=>!q||(p.name+' '+p.group+' '+p.matricola).toLowerCase().includes(q))};}
function flags(db){const f=[];if(db.indennita_cassa)f.push('<span class="u-chip acc" title="Abilitato alla cassa">cassa</span>');if(db.chiavi_apertura&&db.chiavi_chiusura)f.push('<span class="u-chip" title="Chiavi apertura e chiusura">chiavi A+C</span>');else if(db.chiavi_apertura)f.push('<span class="u-chip" title="Chiavi apertura">chiavi A</span>');else if(db.chiavi_chiusura)f.push('<span class="u-chip" title="Chiavi chiusura">chiavi C</span>');if(db.wk_disponibile===false)f.push('<span class="u-chip warn">no weekend</span>');if(db.escluso_presidio)f.push('<span class="u-chip" title="Ha un orario ma non conta nel presidio commerciale">fuori presidio</span>');if(db.pianificazione==='manuale')f.push('<span class="u-chip" title="Turni scritti a mano dal direttore">a mano</span>');if(db.pianificazione==='non_disponibile'||db.escluso_pianificazione)f.push('<span class="u-chip warn" title="Nessun turno da Colab">non pianificato</span>');if((db.off_days_fissi||[]).length)f.push(`<span class="u-chip" title="Giorni liberi fissi">off ${esc(db.off_days_fissi.join(' '))}</span>`);return f.join(' ');}
function absYear(D,n){const y=String(new Date((D.week_start||new Date().toISOString().slice(0,10))+'T12:00:00').getFullYear());const m=D.ferie_annuali?.[y]?.[n]||{};const out={};for(const v of Object.values(m)){const t=String(v?.tipo||'altro');out[t]=(out[t]||0)+1;}return {y,out};}

/** Collaudo 95.0.0: «riposo» solo se deciso («R»); una cella vuota è un giorno non ancora pianificato. */
function dayEmpty(row){return row&&row.riposo_esplicito?'<span class="u-muted">riposo</span>':'<span class="u-muted" title="Nessun turno e nessun riposo deciso: lo decide Colab o la griglia">—</span>';}
function field(D,n,k){const [l,t,min,max,help,def]=FIELDS[k],db=D.turni_db[n],v=db[k]??def,id='u-pf-'+k;
 if(t==='bool')return `<label class="u-switch"${help?` title="${esc(help)}"`:''}><input type="checkbox" data-f="${k}" ${v?'checked':''}> ${l}</label>`;
 if(t==='sel'){const opts=FIELDS[k][6];return `<label class="u-field" for="${id}"><span>${l}</span><select id="${id}" data-f="${k}">${opts.map(([o,lab])=>`<option value="${o}" ${o===(v||def)?'selected':''}>${esc(lab)}</option>`).join('')}</select>${help?`<small>${help}</small>`:''}</label>`;}
 if(t==='group'){const gs=(D.gruppi_presidio||[]).map(g=>g.nome);return `<label class="u-field" for="${id}"><span>${l}</span><select id="${id}" data-f="${k}">${(v&&!gs.includes(v)?[v,...gs]:['',...gs]).map(g=>`<option value="${esc(g)}" ${g===v?'selected':''}>${esc(g||'— scegli —')}</option>`).join('')}</select></label>`;}
 const val=t==='num'?String(v??'').replace('.',','):String(v??'');
 return `<label class="u-field" for="${id}"><span>${l}</span><input id="${id}" type="text" ${t!=='text'?'inputmode="decimal" class="num"':''} data-f="${k}" value="${esc(val)}" autocomplete="off">${help?`<small>${help}</small>`:''}<span class="u-err" data-err="${k}"></span></label>`;}

// UX-11: scheda in sezioni richiudibili; lo stato aperto/chiuso resta mentre si lavora (ctx.secOpen).
function sec(p,k,title,body,def=false){const o=ctx?.secOpen?.[k];const open=o===undefined?def:o;
 return `<details class="u-adv u-sec" data-sec="${k}" data-key="${esc('sec|'+k+'|'+p.name)}" ${open?'open':''}><summary><b>${esc(title)}</b></summary><div style="margin-top:6px">${body}</div></details>`;}
// EV-35 (B2): attività operative della persona. Fonte unica = le liste persone di ogni attività (D.attivita_v100), le stesse
// della schermata Attività operative: qui si vedono e si cambiano dal lato della persona. Abilitazione ≠ appartenenza al reparto.
const AROLES=[['','—'],['abilitate','abilitata'],['preferenziali','preferenziale'],['obbligatorie','obbligatoria'],['escluse','esclusa']];
function attSec(D,p){const R=root.GOPVRisorse;if(!R||!R.hasActivities(D))return '';const L=R.catalog(D).filter(a=>a.stato!=='archiviata');
 const role=a=>{for(const [k] of AROLES.slice(1))if((a.persone?.[k]||[]).includes(p.name))return k;return '';};
 const can=a=>{const P=a.persone||{},any=['abilitate','preferenziali','obbligatorie','responsabili'].some(k=>(P[k]||[]).length);return !(P.escluse||[]).includes(p.name)&&(!any||role(a)!==''||(P.responsabili||[]).includes(p.name));};
 const n=L.filter(can).length;
 return sec(p,'att',`Attività abilitate (${n} su ${L.length})`,`<table class="u-tab"><tr><th>Attività</th><th>Reparto</th><th>Ruolo</th><th title="Responsabile">Resp.</th><th>Può farla</th></tr>${L.map(a=>`<tr><td>${esc(a.nome)}</td><td>${esc(a.reparto||'—')}</td>
  <td><select data-attrole="${esc(a.id)}" aria-label="Ruolo in ${esc(a.nome)}">${AROLES.map(([k,l])=>`<option value="${k}" ${role(a)===k?'selected':''}>${l}</option>`).join('')}</select></td>
  <td><input type="checkbox" data-attresp="${esc(a.id)}" aria-label="Responsabile di ${esc(a.nome)}" ${(a.persone?.responsabili||[]).includes(p.name)?'checked':''}></td><td>${can(a)?'sì':'<span class="u-muted">no</span>'}</td></tr>`).join('')}</table>
  <p class="u-note">Un’attività la fa solo chi è indicato: se non c’è nessuno resta «da completare» e non viene pianificata. Essere abilitati a un’attività non sposta la persona nel reparto dell’attività. Le stesse scelte si vedono nel Catalogo attività.</p>`,false);}
function detail(D,p,ft){if(!p)return `<div class="u-card"><p class="u-empty">Seleziona una persona dall’elenco per vederne e modificarne la scheda.</p></div>`;
 const db=D.turni_db[p.name],a=absYear(D,p.name),groups=(D.gruppi_presidio||[]).map(g=>g.nome).filter(g=>g!==db.gruppo_presidio);
 return `<div class="u-card" data-key="${esc('det|'+p.name)}"><h2>${esc(p.name)} <span class="u-actions"><button class="ds-btn sec" data-u="full" title="Turni standard A/B/C, note, nome e opzioni avanzate">Turni standard e altre opzioni</button><button class="ds-btn sec" data-u="del" title="Elimina il dipendente">Elimina</button></span></h2>
 <div class="u-kv" style="margin-bottom:10px"><span>Questa settimana</span><b>${fmt(p.planned,1)} h su ${fmt(p.due,1)} dovute <span class="${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}">(${sgn(p.delta)} h)</span></b>
 <span>FTE</span><b>${fmt(ft?U.num(db.fte)/ft:0,2)}</b><span>Assenze ${a.y}</span><b>${Object.entries(a.out).map(([t,n])=>`${n} ${esc(t)}`).join(' · ')||'nessuna'}</b></div>
 ${sec(p,'contratto','Contratto',`<div class="u-form">${['matricola','gruppo_presidio','fte','giorni_lav_contratto','riposi_min'].map(k=>field(D,p.name,k)).join('')}</div>`,true)}
 ${sec(p,'disp','Disponibilità',`<div class="u-form">${['fless','wk_disponibile','contratto_weekend','chiusura_come_riposo'].map(k=>field(D,p.name,k)).join('')}</div>
  <p class="u-muted" style="margin:6px 0 2px">Giorni liberi fissi</p><div class="u-chips">${DAYS.map(g=>`<label class="u-switch"><input type="checkbox" data-off="${g}" ${(db.off_days_fissi||[]).includes(g)?'checked':''}> ${g}</label>`).join('')}</div>`)}
 ${sec(p,'comp','Competenze e chiavi',`<div class="u-form">${['indennita_cassa','ore_cassa_max_sett','chiavi_apertura','chiavi_chiusura'].map(k=>field(D,p.name,k)).join('')}</div>
  ${groups.length?`<p class="u-muted" style="margin:6px 0 2px">Può coprire anche</p><div class="u-chips">${groups.map(g=>`<label class="u-switch"><input type="checkbox" data-rep="${esc(g)}" ${(db.reparti_abilitati||[]).includes(g)?'checked':''}> ${esc(g)}</label>`).join('')}</div>`:''}`)}
 ${attSec(D,p)}
 ${sec(p,'presidio','Pianificazione e presidio',`<div class="u-form">${['pianificazione','escluso_presidio'].map(k=>field(D,p.name,k)).join('')}</div>`,!!db.escluso_presidio||(db.pianificazione&&db.pianificazione!=='auto'))}
 ${sec(p,'limiti','Limiti personali',`<div class="u-form">${['max_chiusure_sett','max_aperture_sett','max_mattine_sett','max_pomeriggi_sett'].map(k=>field(D,p.name,k)).join('')}</div>`)}
 <h3>Turni della settimana</h3><table class="u-tab"><tr>${DAYS.map(g=>`<th>${g}</th>`).join('')}</tr><tr>${DAYS.map(g=>`<td>${esc(p.days[g].text)||dayEmpty(p.days[g].row)}</td>`).join('')}</tr></table>
 <p class="u-note"><button class="ds-btn link" ${U.go('gopvShowWeek')}>Modifica i turni nella pianificazione →</button></p></div>`;}

function render(c,D){ctx=c;const {m,ft,rows}=list(D);if(!c.sel||!D.turni_db?.[c.sel])c.sel=rows[0]?.name||'';
 const shop=STORE.slice(0,3).every(([k])=>String(D[k]||'').trim());
 const sel=m.people.find(p=>p.name===c.sel);const fte=m.people.reduce((a,p)=>a+(ft?p.contract/ft:0),0);
 return `<div class="u-page">${U.head({title:'Dipendenti e contratti',sub:`${m.people.length} persone · ${fmt(fte,2)} FTE · tempo pieno ${fmt(ft)} h`,
  actions:`<button class="ds-btn" data-u="new">Nuovo dipendente</button>${U.moreActions('Excel e reparti',`<button type="button" class="ds-btn link" role="menuitem" data-u="xls">Importa da Excel<small>reparti e persone, con anteprima</small></button><a class="ds-btn link" role="menuitem" href="Modello_Dipendenti.xlsx" download>Scarica modello Excel<small>reparti, fasce, regole e dipendenti</small></a><button type="button" class="ds-btn link" role="menuitem" data-u="xlsout">Esporta anagrafica in Excel<small>reparti e dipendenti di questo negozio</small></button><button type="button" class="ds-btn link" role="menuitem" ${U.go('v68ShowDemand',['rules'])}>Reparti e regole<small>presidi e regole dei turni</small></button>`)}`})}
 ${shop?'':`<div class="u-alert warn" data-key="shop"><b>Dati del negozio da completare</b> (nome, codice, store manager): servono per report, PDF e backup. <button class="ds-btn link" ${U.go('gopvOpenStore')}>Impostazioni del negozio →</button></div>`}
 <div class="u-master u-people"><div class="u-card u-people-list" style="padding:10px 0 0">
  <div class="u-search" style="padding:0 12px"><input type="text" data-q placeholder="Cerca per nome, reparto o matricola…" aria-label="Cerca dipendente" value="${esc(c.q||'')}"><span class="u-muted">${rows.length} di ${m.people.length}</span><select data-sort aria-label="Ordina le persone (anche nella griglia)" title="Ordine delle persone nell’elenco e nella griglia dei turni"><option value="">Ordina per…</option><option value="reparto">Reparto e nome</option><option value="nome">Nome</option><option value="contratto">Ore di contratto</option></select></div>
  <div class="u-scroll"><table class="u-tab" id="u-people"><thead><tr><th>Persona</th><th>Reparto</th><th class="n">Contratto</th><th class="n">FTE</th><th class="n" title="Giorni lavorativi a settimana">Gg</th><th class="n">Settimana</th><th class="n">Δ</th><th>Note</th><th></th></tr></thead><tbody>
  ${rows.map(p=>{const db=D.turni_db[p.name];return `<tr class="${p.name===c.sel?'sel':''}" data-sel="${esc(p.name)}" data-key="${esc('p|'+p.name)}"><td class="nmc"><b>${esc(p.name)}</b> <small class="${p.matricola?'u-muted':'bad'}">${p.matricola?esc(p.matricola):'matricola mancante'}</small></td><td>${esc(p.group)}</td><td class="n">${fmt(p.contract,1)} h</td><td class="n">${fmt(ft?p.contract/ft:0,2)}</td><td class="n">${db.giorni_lav_contratto||'—'}</td><td class="n">${fmt(p.planned,1)} h</td><td class="n ${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}">${sgn(p.delta)}</td><td class="fl">${flags(db)}</td>
  <td class="n">${p.name===c.sel?`<button class="ds-btn link" data-u="up" data-k="${esc(p.name)}" title="Sposta su nell’ordine della griglia" aria-label="Sposta su">↑</button><button class="ds-btn link" data-u="down" data-k="${esc(p.name)}" title="Sposta giù nell’ordine della griglia" aria-label="Sposta giù">↓</button>`:''}</td></tr>`;}).join('')||`<tr><td colspan="9" class="u-empty">Nessun dipendente${c.q?' trovato':''}. Usa «Nuovo dipendente» o «Importa da Excel».</td></tr>`}
  </tbody></table></div></div>
 <div class="u-people-det">${detail(D,sel,ft)}</div></div></div>`;}

function setErr(box,k,msg){const e=box.querySelector(`[data-err="${k}"]`);if(e)e.textContent=msg;const i=box.querySelector(`[data-f="${k}"]`);if(i){if(msg)i.setAttribute('aria-invalid','true');else i.removeAttribute('aria-invalid');}}
function onChange(e,box){const t=e.target,D=U.state(),n=ctx.sel;
 if(t.dataset.store){const k=t.dataset.store,v=t.value.trim();if(k==='patrono_data'&&v&&!/^\d{2}-\d{2}$/.test(v)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');U.commit(D=>{D[k]=v;});return;}
 if(!n||!D.turni_db?.[n])return;
 if(t.dataset.off){const g=t.dataset.off,on=t.checked;U.commit(D=>{const s=new Set(D.turni_db[n].off_days_fissi||[]);on?s.add(g):s.delete(g);D.turni_db[n].off_days_fissi=DAYS.filter(x=>s.has(x));});return;}
 if(t.dataset.attrole!=null||t.dataset.attresp!=null){const R=root.GOPVRisorse,id=t.dataset.attrole??t.dataset.attresp;U.commit(D=>{const a=R?.byId(D,id);if(!a)return;const P=a.persone=a.persone||{};
  if(t.dataset.attrole!=null){for(const [k] of AROLES.slice(1))P[k]=(P[k]||[]).filter(x=>x!==n);if(t.value)(P[t.value]=P[t.value]||[]).push(n);}
  else{P.responsabili=(P.responsabili||[]).filter(x=>x!==n);if(t.checked)P.responsabili.push(n);}R.ensure(D).rev++;});return;}
 if(t.dataset.rep){const g=t.dataset.rep,on=t.checked;U.commit(D=>{const s=new Set(D.turni_db[n].reparti_abilitati||[]);on?s.add(g):s.delete(g);D.turni_db[n].reparti_abilitati=[...s];});return;}
 const k=t.dataset.f;if(!k)return;const [,type,min,max]=FIELDS[k];let v;
 if(type==='bool')v=t.checked;
 else if(type==='text'||type==='group'||type==='sel')v=t.value.trim();
 else if(type==='opt'){const raw=t.value.trim();if(raw===''){setErr(box,k,'');U.commit(D=>{delete D.turni_db[n][k];});return;}
  v=Number(raw);if(!Number.isInteger(v)||v<min||v>max){setErr(box,k,`Scrivi un numero intero tra ${min} e ${max}, oppure lascia vuoto.`);return;}}
 else{v=U.num(t.value,'decimal');const raw=t.value.trim();if(!raw&&k==='ore_cassa_max_sett')v=0;
  if(!Number.isFinite(v)||(raw===''&&k!=='ore_cassa_max_sett')||v<min||v>max||(type==='int'&&!Number.isInteger(v))){setErr(box,k,`Inserisci un valore ${type==='int'?'intero ':''}tra ${min} e ${max}.`);return;}}
 setErr(box,k,'');
 U.commit(D=>{D.turni_db[n][k]=v;if(k==='gruppo_presidio')root._ensureDipRowsInHomeGroup?.(n);});}

function action(a,b){const D=U.state(),n=b.dataset.k||ctx.sel;
 if(a==='new'){root.openDip?.(null);return;}
 if(a==='xls'){root.GOPVPeopleExcel?.openImport?.();return;}
 if(a==='xlsout'){root.GOPVAnagrafica?.download?.();return;}
 if(a==='full'){root.openDip?.(ctx.sel);return;}
 if(a==='del'){root.deleteDip?.(ctx.sel);U.rerender();return;}
 if(a==='up'||a==='down'){root.moveDip?.(n,a==='up'?-1:1);U.rerender();return;}
 void D;}
function bind(box){if(box.__u90people)return;box.__u90people=true;
 box.addEventListener('click',e=>{if(e.target.closest('button,a,input,select,label'))return;const r=e.target.closest('[data-sel]');if(r&&r.dataset.sel!==ctx.sel){ctx.sel=r.dataset.sel;U.rerender();}});
 box.addEventListener('change',e=>{if(box.dataset.screen!=='people')return;const t=e.target;
  if(t.dataset&&'sort' in t.dataset){const k=t.value;if(!k)return;// UX-11: «Ordina per» al posto delle frecce su ogni riga (frecce solo sulla persona scelta)
   U.commit(D=>{const n=Object.keys(D.turni_db||{}),g=x=>String(D.turni_db[x]?.gruppo_presidio||''),c=x=>Number(D.turni_db[x]?.fte)||0;
    n.sort((a,b)=>k==='nome'?a.localeCompare(b,'it'):k==='contratto'?c(b)-c(a)||a.localeCompare(b,'it'):g(a).localeCompare(g(b),'it')||a.localeCompare(b,'it'));D._dipOrdine=n;});t.value='';return;}
  onChange(e,box);});
 box.addEventListener('input',e=>{if(box.dataset.screen==='people'&&e.target.matches('[data-q]')){ctx.q=e.target.value;U.rerender();}});
 box.addEventListener('toggle',e=>{const k=e.target?.dataset?.sec;if(k&&ctx){(ctx.secOpen=ctx.secOpen||{})[k]=e.target.open;}},true);}

U.screen({id:'people',title:'Dipendenti e contratti',panels:['db'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.turni_db,D._dipOrdine,D.entries,D.gruppi_presidio,D.week_start,D.ferie_annuali,D.nome_pv,D.codice_negozio,D.nome_manager,D.patrono_data,D.patrono_nome,D.ore_full_time,D.attivita_v100,c.sel,c.q,c.secOpen])});
root.gopvOpenPerson=function(n){const c=U.ctxFor({id:'people'});c.sel=n;c.q='';root.v68ShowPeople?.('db');U.rerender();};
})(typeof window!=='undefined'?window:globalThis);
