/* Dipendenti e contratti (UI 90): elenco + scheda laterale modificabile, dati del negozio in alto.
 * Tutti i dati della persona si modificano qui (D-390, 21/12: nome, riposi consecutivi, note, turni standard A/B/C e nuovo
 * dipendente portati dalla vecchia finestra «Modifica dipendente», che non si apre più dai pulsanti).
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
 chiavi_apertura:['Chiavi apertura','bool'],chiavi_chiusura:['Chiavi chiusura','bool'],
 responsabilita:['Figura di responsabilità','text',null,null,'Es. Direttore, Vice, Responsabile di reparto. Vuoto = no. Serve a «di cui responsabili» in pre-apertura e post-chiusura'],
 escluso_presidio:['Non conta nel presidio commerciale (riceve comunque un orario)','bool'],
 // v96 (D-140): chi pianifica la persona è un'impostazione distinta dal presidio (prima «escluso» toglieva anche l'orario).
 pianificazione:['Chi pianifica i turni','sel',null,null,'Automatica: li calcola Colab. A mano: li scrivi tu in griglia. Non disponibile: nessun turno finché non cambi.','auto',[['auto','Automatica (Colab)'],['manuale','A mano dal direttore'],['non_disponibile','Temporaneamente non disponibile']]],
 contratto_weekend:['Contratto solo weekend','bool',null,null,'Non entra nel confronto di sabati e domeniche'],
 // D-385: flag storico (prima solo nella vecchia finestra e nell'Excel). Conta quando la chiusura usa «Riposo solo per chi ha il flag».
 riposi_consecutivi:['Riposi della settimana consecutivi, se possibile','bool',null,null,'Preferenza per il calcolo, non un obbligo',true],
 note_scheduler:['Note per la pianificazione','area',null,null,'Promemoria per chi prepara gli orari'],
 chiusura_come_riposo:['Giorno di chiusura del negozio = riposo','bool',null,null,'Vale per le chiusure con «Riposo solo per chi ha il flag»: per questa persona le ore non si scalano']};
const STORE=[['nome_pv','Nome punto vendita'],['codice_negozio','Codice negozio'],['nome_manager','Store manager'],['patrono_data','Patrono (MM-GG)'],['patrono_nome','Nome del patrono']];

function list(D){const m=W.model(D),q=(ctx.q||'').trim().toLowerCase(),ft=root.GOPV86?.fullTimeHours?root.GOPV86.fullTimeHours(D):40;
 return {m,ft,rows:m.people.filter(p=>!q||(p.name+' '+p.group+' '+p.matricola).toLowerCase().includes(q))};}
function flags(db,D){const f=[];if(String(db.responsabilita||'').trim())f.push(`<span class="u-chip acc" title="Figura di responsabilità">${esc(db.responsabilita)}</span>`);if(root.GOPV95Presidi?.inCassa(D,db))f.push('<span class="u-chip acc" title="Abilitato alla cassa">cassa</span>');if(db.chiavi_apertura&&db.chiavi_chiusura)f.push('<span class="u-chip" title="Chiavi apertura e chiusura">chiavi apertura e chiusura</span>');else if(db.chiavi_apertura)f.push('<span class="u-chip" title="Chiavi apertura">chiavi apertura</span>');else if(db.chiavi_chiusura)f.push('<span class="u-chip" title="Chiavi chiusura">chiavi chiusura</span>');if(db.wk_disponibile===false)f.push('<span class="u-chip warn">no weekend</span>');if(db.escluso_presidio)f.push('<span class="u-chip" title="Ha un orario ma non conta nel presidio commerciale">fuori presidio</span>');if(db.pianificazione==='manuale')f.push('<span class="u-chip" title="Turni scritti a mano dal direttore">a mano</span>');if(db.pianificazione==='non_disponibile'||db.escluso_pianificazione)f.push('<span class="u-chip warn" title="Nessun turno da Colab">non pianificato</span>');if((db.off_days_fissi||[]).length)f.push(`<span class="u-chip" title="Giorni liberi fissi">off ${esc(db.off_days_fissi.join(' '))}</span>`);return f.join(' ');}
function absYear(D,n){const y=String(new Date((D.week_start||new Date().toISOString().slice(0,10))+'T12:00:00').getFullYear());const m=D.ferie_annuali?.[y]?.[n]||{};const out={};const NM={indisp_giornata:'non disponibile',indisp_oraria:'non disponibile a ore',permesso_ore:'permesso a ore',vincolo_pianif:'vincolo',maternita:'maternità',festivita:'festività'};for(const v of Object.values(m)){const k=v?.sottotipo==='ferie'?'ferie a ore':String(v?.sottotipo||v?.tipo||'altro'),t=NM[k]||k.replace(/_/g,' ');out[t]=(out[t]||0)+1;}return {y,out};}

/** Collaudo 95.0.0: «riposo» solo se deciso («R»); una cella vuota è un giorno non ancora pianificato. */
function dayEmpty(row){return row&&row.riposo_esplicito?'<span class="u-muted">riposo</span>':'<span class="u-muted" title="Nessun turno e nessun riposo deciso: lo decide Colab o la griglia">—</span>';}
function field(D,n,k){const [l,t,min,max,help,def]=FIELDS[k],db=D.turni_db[n],v=db[k]??def,id='u-pf-'+k;
 if(t==='area')return `<label class="u-field" for="${id}" style="grid-column:1/-1"><span>${l}</span><textarea id="${id}" data-f="${k}" rows="2">${esc(v??'')}</textarea>${help?`<small>${help}</small>`:''}</label>`;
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
 const can=a=>{const P=a.persone||{};return !(P.escluse||[]).includes(p.name)&&(!!P.tutti||role(a)!==''||(P.responsabili||[]).includes(p.name));};// D-386 + «Tutti» (20/12)
 const n=L.filter(can).length;
 return sec(p,'att',`Attività abilitate (${n} su ${L.length})`,`<table class="u-tab"><tr><th>Attività</th><th>Reparto</th><th>Ruolo</th><th title="Responsabile">Resp.</th><th>Può farla</th></tr>${L.map(a=>`<tr><td>${esc(a.nome)}</td><td>${esc(a.reparto||'—')}</td>
  <td><select data-attrole="${esc(a.id)}" aria-label="Ruolo in ${esc(a.nome)}">${AROLES.map(([k,l])=>`<option value="${k}" ${role(a)===k?'selected':''}>${l}</option>`).join('')}</select></td>
  <td><input type="checkbox" data-attresp="${esc(a.id)}" aria-label="Responsabile di ${esc(a.nome)}" ${(a.persone?.responsabili||[]).includes(p.name)?'checked':''}></td><td>${can(a)?(a.persone?.tutti&&!role(a)?'sì (tutti)':'sì'):'<span class="u-muted">no</span>'}</td></tr>`).join('')}</table>
  <p class="u-note">Un’attività la fa solo chi è indicato: se non c’è nessuno resta «da completare» e non viene pianificata. Essere abilitati a un’attività non sposta la persona nel reparto dell’attività. Le stesse scelte si vedono nel Catalogo attività.</p>`,false);}
// D-390: turni standard A/B/C (prima solo nella vecchia finestra). Un campo per giorno: «09:00-13:00 14:00-18:00».
const TURNI=['A','B','C'];
const hmin=t=>{const m=/^(\d\d):(\d\d)$/.exec(t||'');return m?+m[1]*60+ +m[2]:null;};
function turnoText(or){if(!or)return '';const a=or.e1&&or.u1?or.e1+'-'+or.u1:'',b=or.e2&&or.u2?or.e2+'-'+or.u2:'';return [a,b].filter(Boolean).join('\n');}
function turnoMin(or){let m=0;for(const [a,b] of [['e1','u1'],['e2','u2']]){const x=hmin(or?.[a]),y=hmin(or?.[b]);if(x!=null&&y!=null&&y>x)m+=y-x;}return m;}
/** Testo → {e1,u1,e2,u2} (vuoto = giorno senza turno) oppure {err}. Stesse regole di controllo della vecchia finestra (turni95). */
function parseTurno(txt){const raw=String(txt||'').trim();if(!raw)return {day:null};
 const tok=raw.match(/\d{1,2}(?:[:.,hH]\d{2})?/g)||[];if(tok.length!==2&&tok.length!==4)return {err:'Scrivi una o due fasce, per esempio 09:00-13:00 oppure 09:00-13:00 14:00-18:00.'};
 const or={e1:tok[0],u1:tok[1],e2:tok[2]||'',u2:tok[3]||''},T=root.GOPV95Turni;if(!T)return {day:or};
 const r=T.checkDay(or),bad=r.issues.filter(i=>!i.fixable);if(bad.length)return {err:bad.map(i=>i.text+': '+i.cosa).join('; ')};
 return {day:r.fixed||or};}
function turniSec(D,p){const db=D.turni_db[p.name],tt=db.turni||{},used=TURNI.filter(T=>Object.keys(tt[T]||{}).length);
 const rows=TURNI.map(T=>{const tot=DAYS.reduce((m,g)=>m+turnoMin(tt[T]?.[g]),0);
  return `<tr><th>Turno ${T}</th>${DAYS.map(g=>`<td><textarea class="u-tt" rows="2" data-tt="${T}|${g}" placeholder="—" aria-label="Turno ${T} ${g}" autocomplete="off">${esc(turnoText(tt[T]?.[g]))}</textarea></td>`).join('')}<td class="n">${tot?U.ore(tot/60)+' h':''}</td></tr>`;}).join('');
 return sec(p,'turni',`Turni standard A/B/C${used.length?' ('+used.join(', ')+')':''}`,`<p class="u-note">Per chi ha un orario fisso o ricorrente: una o due fasce per giorno, per esempio <b>09:00-13:00 14:00-18:00</b>. Vuoto = nessun turno quel giorno.</p>
  <div class="u-scroll-x"><table class="u-tab u-turni"><colgroup><col style="width:70px">${DAYS.map(()=>'<col>').join('')}<col style="width:76px"></colgroup><tr><th></th>${DAYS.map(g=>`<th>${g}</th>`).join('')}<th class="n">Settimana</th></tr>${rows}</table></div><p class="u-err" data-err="tt" role="alert"></p>`,false);}
// D-391: indisponibilità fisse (giorni o fasce, con periodo facoltativo) → eventi del calendario Ferie e assenze.
const FORZA=[['','Tassativa'],['evitare','Da evitare se possibile']];// D-408
function indispHtml(D,p){const I=root.GOPVIndispFisse;if(!I)return '';const db=D.turni_db[p.name],R=I.rules(db),f=ctx.inf||{},DL={LUN:'Lun',MAR:'Mar',MER:'Mer',GIO:'Gio',VEN:'Ven',SAB:'Sab',DOM:'Dom'};
 const fmtD=d=>d?d.split('-').reverse().join('/'):'';
 return `<p class="u-muted" style="margin:10px 0 2px"><b>Indisponibilità fisse</b> <small>ogni settimana, anche solo per alcune ore</small></p>
  ${R.length?`<table class="u-tab u-indf"><tr><th>Giorno</th><th>Quando</th><th>Quanto conta</th><th>Motivo</th><th>Periodo</th><th></th></tr>${R.map(r=>`<tr><td>${DL[r.giorno]||esc(r.giorno)}</td><td>${r.da?esc(r.da+'–'+r.a):'tutto il giorno'}</td><td><select data-indfz="${esc(r.id)}" aria-label="Quanto conta">${FORZA.map(([v,l])=>`<option value="${v}" ${v===(r.forza||'')?'selected':''}>${l}</option>`).join('')}</select></td><td>${esc(r.motivo||'—')}</td><td>${r.valida_dal||r.valida_al?esc((r.valida_dal?'dal '+fmtD(r.valida_dal):'')+(r.valida_al?' al '+fmtD(r.valida_al):'')):'sempre'}</td><td class="n"><button type="button" class="ds-btn link" data-u="indf-rm" data-id="${esc(r.id)}" aria-label="Togli">Togli</button></td></tr>`).join('')}</table>`:''}
  <div class="u-indf-new"><select data-if="giorno" aria-label="Giorno"><option value="">Giorno…</option>${I.DAYS.map(g=>`<option value="${g}" ${f.giorno===g?'selected':''}>${DL[g]}</option>`).join('')}</select>
  <input type="text" data-if="da" placeholder="dalle" value="${esc(f.da||'')}" aria-label="Dalle"><input type="text" data-if="a" placeholder="alle" value="${esc(f.a||'')}" aria-label="Alle">
  <select data-if="forza" aria-label="Quanto conta">${FORZA.map(([v,l])=>`<option value="${v}" ${v===(f.forza||'')?'selected':''}>${l}</option>`).join('')}</select>
  <input type="text" data-if="motivo" placeholder="motivo (facoltativo)" value="${esc(f.motivo||'')}" aria-label="Motivo">
  <label>dal <input type="date" data-if="valida_dal" value="${esc(f.valida_dal||'')}"></label><label>al <input type="date" data-if="valida_al" value="${esc(f.valida_al||'')}"></label>
  <button type="button" class="ds-btn sec" data-u="indf-add">Aggiungi</button></div>
  <small class="u-muted">Orari vuoti = tutto il giorno. Date vuote = sempre. Se in una data c’è già un’assenza inserita a mano, vale quella.<br><b>Tassativa</b>: la persona non riceve turni, come «Non disponibile» in Ferie e assenze. <b>Da evitare se possibile</b>: Colab la mette in turno in quelle ore solo se servono per i minimi, le ore di contratto o le altre regole; Verifica lo segnala come avviso.</small>
  ${ctx.infErr?`<p class="u-err" role="alert" data-err="if">${esc(ctx.infErr)}</p>`:''}`;}
function newForm(D,c){const gs=(D.gruppi_presidio||[]).map(g=>g.nome),f=c.nf||{};
 const inp=(k,l,extra='')=>`<label class="u-field"><span>${l}</span><input type="text" data-nf="${k}" value="${esc(f[k]??'')}" autocomplete="off" ${extra}></label>`;
 return `<div class="u-card" data-key="new-emp"><h2>Nuovo dipendente</h2><div class="u-form">${inp('cognome','Cognome *')}${inp('nome_dip','Nome *')}${inp('matricola','Matricola Zucchetti')}
  <label class="u-field"><span>Reparto</span><select data-nf="gruppo_presidio"><option value="">— scegli —</option>${gs.map(g=>`<option ${g===f.gruppo_presidio?'selected':''}>${esc(g)}</option>`).join('')}</select></label>
  ${inp('fte','Ore settimanali di contratto *','inputmode="decimal" class="num"')}</div>
  ${c.nfErr?`<p class="u-err" role="alert">${esc(c.nfErr)}</p>`:''}
  <p class="u-actions"><button class="ds-btn" data-u="new-save">Crea dipendente</button><button class="ds-btn sec" data-u="new-cancel">Annulla</button></p>
  <p class="u-note">Il resto (giorni, riposi, chiavi, cassa, turni standard) si completa nella scheda appena creata.</p></div>`;}
function detail(D,p,ft){if(!p)return `<div class="u-card"><p class="u-empty">Seleziona una persona dall’elenco per vederne e modificarne la scheda.</p></div>`;
 const db=D.turni_db[p.name],a=absYear(D,p.name),groups=(D.gruppi_presidio||[]).map(g=>g.nome).filter(g=>g!==db.gruppo_presidio);
 return `<div class="u-card" data-key="${esc('det|'+p.name)}"><h2>${esc(p.name)} <span class="u-actions"><button class="ds-btn sec" data-u="del" title="Elimina il dipendente">Elimina</button></span></h2>
 <div class="u-kv" style="margin-bottom:10px"><span>Questa settimana</span><b>${p.excl?`${U.ore(p.planned)} h <span class="u-muted">(non pianificato da Colab: nessuna ora dovuta)</span>`:`${U.ore(p.planned)} h su ${U.ore(p.due)} dovute <span class="${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}">(${U.oreSgn(p.delta)} h)</span>`}</b>
 <span>FTE</span><b>${fmt(ft?U.num(db.fte)/ft:0,2)}</b><span>Assenze ${a.y}</span><b>${Object.entries(a.out).map(([t,n])=>`${n} ${esc(t)}`).join(' · ')||'nessuna'}</b></div>
 ${sec(p,'contratto','Contratto',`<div class="u-form"><label class="u-field"><span>Cognome</span><input type="text" data-nm="cognome" value="${esc(db.cognome||p.name.split(' ')[0]||'')}" autocomplete="off"></label><label class="u-field"><span>Nome</span><input type="text" data-nm="nome_dip" value="${esc(db.nome_dip??p.name.split(' ').slice(1).join(' '))}" autocomplete="off"><span class="u-err" data-err="nm"></span></label>${['matricola','gruppo_presidio','fte','giorni_lav_contratto','riposi_min'].map(k=>field(D,p.name,k)).join('')}</div>`,true)}
 ${sec(p,'disp','Disponibilità',`<div class="u-form">${['fless','wk_disponibile','riposi_consecutivi','contratto_weekend','chiusura_come_riposo'].map(k=>field(D,p.name,k)).join('')}</div>
  <p class="u-muted" style="margin:6px 0 2px">Giorni liberi fissi <small>(da contratto, ogni settimana)</small></p><div class="u-chips">${DAYS.map(g=>`<label class="u-switch"><input type="checkbox" data-off="${g}" ${(db.off_days_fissi||[]).includes(g)?'checked':''}> ${g}</label>`).join('')}</div>${indispHtml(D,p)}`,!!(db.indisp_fisse||[]).length)}
 ${sec(p,'comp','Competenze e chiavi',`<div class="u-form">${['responsabilita',...(root.GOPV95Presidi?.inCassa(D,db)?['ore_cassa_max_sett']:[]),'chiavi_apertura','chiavi_chiusura'].map(k=>field(D,p.name,k)).join('')}</div>
  ${groups.length?`<p class="u-muted" style="margin:6px 0 2px">Può coprire anche</p><div class="u-chips">${groups.map(g=>`<label class="u-switch"><input type="checkbox" data-rep="${esc(g)}" ${(db.reparti_abilitati||[]).includes(g)?'checked':''}> ${esc(g)}</label>`).join('')}</div>`:''}`)}
 ${attSec(D,p)}
 ${sec(p,'presidio','Pianificazione e presidio',`<div class="u-form">${['pianificazione','escluso_presidio'].map(k=>field(D,p.name,k)).join('')}</div>`,!!db.escluso_presidio||(db.pianificazione&&db.pianificazione!=='auto'))}
 ${sec(p,'limiti','Limiti personali',`<div class="u-form">${['max_chiusure_sett','max_aperture_sett','max_mattine_sett','max_pomeriggi_sett'].map(k=>field(D,p.name,k)).join('')}</div>`)}
 ${turniSec(D,p)}
 ${sec(p,'note','Note',`<div class="u-form">${field(D,p.name,'note_scheduler')}</div>`,!!String(db.note_scheduler||'').trim())}
 <h3>Turni della settimana</h3><table class="u-tab"><tr>${DAYS.map(g=>`<th>${g}</th>`).join('')}</tr><tr>${DAYS.map(g=>`<td>${esc(p.days[g].text)||dayEmpty(p.days[g].row)}</td>`).join('')}</tr></table>
 <p class="u-note"><button class="ds-btn link" ${U.go('gopvShowWeek')}>Modifica i turni nella pianificazione →</button></p></div>`;}

function render(c,D){ctx=c;const {m,ft,rows}=list(D);if(!c.sel||!D.turni_db?.[c.sel])c.sel=rows[0]?.name||'';
 const shop=STORE.slice(0,3).every(([k])=>String(D[k]||'').trim());
 const sel=m.people.find(p=>p.name===c.sel);const fte=m.people.reduce((a,p)=>a+(ft?p.contract/ft:0),0);
 return `<div class="u-page">${U.head({title:'Dipendenti e contratti',sub:`${m.people.length} persone · ${fmt(fte,2)} FTE · tempo pieno ${U.ore(ft)} h`,
  actions:`<button class="ds-btn" data-u="new">Nuovo dipendente</button>${U.moreActions('Excel e reparti',`<button type="button" class="ds-btn link" role="menuitem" data-u="xls">Importa da Excel<small>reparti e persone, con anteprima</small></button><a class="ds-btn link" role="menuitem" href="Modello_Dipendenti.xlsx" download>Scarica modello Excel<small>reparti, fasce, regole e dipendenti</small></a><button type="button" class="ds-btn link" role="menuitem" data-u="xlsout">Esporta anagrafica in Excel<small>reparti e dipendenti di questo negozio</small></button><button type="button" class="ds-btn link" role="menuitem" ${U.go('v68ShowDemand',['rules'])}>Reparti e regole<small>presidi e regole dei turni</small></button>`)}`})}
 ${shop?'':`<div class="u-alert warn" data-key="shop"><b>Dati del negozio da completare</b> (nome, codice, store manager): servono per report, PDF e backup. <button class="ds-btn link" ${U.go('gopvOpenStore')}>Impostazioni del negozio →</button></div>`}
 <div class="u-master u-people"><div class="u-card u-people-list" style="padding:10px 0 0">
  <div class="u-search" style="padding:0 12px"><input type="text" data-q placeholder="Cerca…" title="Cerca per nome, reparto o matricola" aria-label="Cerca dipendente" value="${esc(c.q||'')}"><span class="u-muted">${rows.length} di ${m.people.length}</span><select data-sort aria-label="Ordina le persone (anche nella griglia)" title="Ordine delle persone nell’elenco e nella griglia dei turni"><option value="">Ordina per…</option><option value="reparto">Reparto e nome</option><option value="nome">Nome</option><option value="contratto">Ore di contratto</option></select></div>
  <div class="u-scroll"><table class="u-tab" id="u-people"><thead><tr><th>Persona</th><th>Reparto</th><th class="n">Contratto</th><th class="n">FTE</th><th class="n" title="Giorni lavorativi a settimana">Gg</th><th class="n">Settimana</th><th class="n">Δ</th><th>Note</th><th></th></tr></thead><tbody>
  ${rows.map(p=>{const db=D.turni_db[p.name];return `<tr class="${p.name===c.sel?'sel':''}" data-sel="${esc(p.name)}" data-key="${esc('p|'+p.name)}"><td class="nmc"><b>${esc(p.name)}</b> <small class="${p.matricola?'u-muted':'bad'}">${p.matricola?esc(p.matricola):'matricola mancante'}</small></td><td>${esc(p.group)}</td><td class="n">${U.ore(p.contract)} h</td><td class="n">${fmt(ft?p.contract/ft:0,2)}</td><td class="n">${db.giorni_lav_contratto||'—'}</td><td class="n">${U.ore(p.planned)} h</td><td class="n ${Math.abs(p.delta)>.25?(p.delta>0?'warn':'bad'):'ok'}">${U.hmSgn(p.delta)}</td><td class="fl">${flags(db,D)}</td>
  <td class="n">${p.name===c.sel?`<button class="ds-btn link" data-u="up" data-k="${esc(p.name)}" title="Sposta su nell’ordine della griglia" aria-label="Sposta su">↑</button><button class="ds-btn link" data-u="down" data-k="${esc(p.name)}" title="Sposta giù nell’ordine della griglia" aria-label="Sposta giù">↓</button>`:''}</td></tr>`;}).join('')||`<tr><td colspan="9" class="u-empty">Nessun dipendente${c.q?' trovato':''}. Usa «Nuovo dipendente» o «Importa da Excel».</td></tr>`}
  </tbody></table></div></div>
 <div class="u-people-det">${c.newOpen?newForm(D,c):detail(D,sel,ft)}</div></div></div>`;}

function setErr(box,k,msg){const e=box.querySelector(`[data-err="${k}"]`);if(e)e.textContent=msg;const i=box.querySelector(`[data-f="${k}"]`);if(i){if(msg)i.setAttribute('aria-invalid','true');else i.removeAttribute('aria-invalid');}}
function onChange(e,box){const t=e.target,D=U.state(),n=ctx.sel;
 if(t.dataset.store){const k=t.dataset.store,v=t.value.trim();if(k==='patrono_data'&&v&&!/^\d{2}-\d{2}$/.test(v)){t.setAttribute('aria-invalid','true');return;}t.removeAttribute('aria-invalid');U.commit(D=>{D[k]=v;});return;}
 if(t.dataset.nf!=null){(ctx.nf=ctx.nf||{})[t.dataset.nf]=t.value;return;}
 if(t.dataset.indfz){const id=t.dataset.indfz,v=t.value,I=root.GOPVIndispFisse;U.commit(D=>{const p=D.turni_db[n];p.indisp_fisse=I.rules(p).map(r=>{if(r.id!==id)return r;const x={...r};if(v)x.forza=v;else delete x.forza;return x;});I.sync(D);try{root.v63NormalizeCalendar?.(true);}catch(_){}});return;}
 if(t.dataset.if!=null){(ctx.inf=ctx.inf||{})[t.dataset.if]=t.value;return;}
 if(!n||!D.turni_db?.[n])return;
 if(t.dataset.nm){const db=D.turni_db[n],c=t.dataset.nm==='cognome'?t.value:db.cognome||n.split(' ')[0],m=t.dataset.nm==='nome_dip'?t.value:db.nome_dip??n.split(' ').slice(1).join(' ');
  let r=null;const chk=root.gopvRenameEmployee;if(!chk){setErr(box,'nm','Rinomina non disponibile.');return;}
  if(!String(c).trim()||!String(m).trim()){setErr(box,'nm','Nome e cognome sono obbligatori.');return;}
  const nn=String(c).trim()+' '+String(m).trim();if(nn!==n&&D.turni_db[nn]){setErr(box,'nm','Esiste già un dipendente con questo nome: '+nn);return;}
  setErr(box,'nm','');U.commit(()=>{r=chk(n,c,m);});if(r?.ok){ctx.sel=r.name;U.rerender();}else if(r)setErr(box,'nm',r.msg);return;}
 if(t.dataset.tt){const [T,g]=t.dataset.tt.split('|'),r=parseTurno(t.value),e=box.querySelector('[data-err="tt"]');
  if(r.err){if(e)e.textContent=`Turno ${T} ${g}: ${r.err}`;t.setAttribute('aria-invalid','true');return;}if(e)e.textContent='';t.removeAttribute('aria-invalid');
  U.commit(D=>{const db=D.turni_db[n],tt=db.turni=db.turni||{A:{},B:{},C:{}};tt[T]=tt[T]||{};if(r.day)tt[T][g]={e1:r.day.e1||'',u1:r.day.u1||'',e2:r.day.e2||'',u2:r.day.u2||''};else delete tt[T][g];});return;}
 if(t.dataset.off){const g=t.dataset.off,on=t.checked;U.commit(D=>{const s=new Set(D.turni_db[n].off_days_fissi||[]);on?s.add(g):s.delete(g);D.turni_db[n].off_days_fissi=DAYS.filter(x=>s.has(x));});return;}
 if(t.dataset.attrole!=null||t.dataset.attresp!=null){const R=root.GOPVRisorse,id=t.dataset.attrole??t.dataset.attresp;U.commit(D=>{const a=R?.byId(D,id);if(!a)return;const P=a.persone=a.persone||{};
  if(t.dataset.attrole!=null){for(const [k] of AROLES.slice(1))P[k]=(P[k]||[]).filter(x=>x!==n);if(t.value)(P[t.value]=P[t.value]||[]).push(n);}
  else{P.responsabili=(P.responsabili||[]).filter(x=>x!==n);if(t.checked)P.responsabili.push(n);}R.ensure(D).rev++;});return;}
 if(t.dataset.rep){const g=t.dataset.rep,on=t.checked;U.commit(D=>{const s=new Set(D.turni_db[n].reparti_abilitati||[]);on?s.add(g):s.delete(g);D.turni_db[n].reparti_abilitati=[...s];});return;}
 const k=t.dataset.f;if(!k)return;const [,type,min,max]=FIELDS[k];let v;
 if(type==='bool')v=t.checked;
 else if(type==='text'||type==='group'||type==='sel'||type==='area')v=t.value.trim();
 else if(type==='opt'){const raw=t.value.trim();if(raw===''){setErr(box,k,'');U.commit(D=>{delete D.turni_db[n][k];});return;}
  v=Number(raw);if(!Number.isInteger(v)||v<min||v>max){setErr(box,k,`Scrivi un numero intero tra ${min} e ${max}, oppure lascia vuoto.`);return;}}
 else{v=U.parse(t.value,'decimal');const raw=t.value.trim();if(!raw&&k==='ore_cassa_max_sett')v=0;
  if(!Number.isFinite(v)||(raw===''&&k!=='ore_cassa_max_sett')||v<min||v>max||(type==='int'&&!Number.isInteger(v))){setErr(box,k,`Inserisci un valore ${type==='int'?'intero ':''}tra ${min} e ${max}.`);return;}}
 setErr(box,k,'');
 U.commit(D=>{D.turni_db[n][k]=v;if(k==='gruppo_presidio')root._ensureDipRowsInHomeGroup?.(n);});}

function action(a,b){const D=U.state(),n=b.dataset.k||ctx.sel;
 if(a==='new'){root.gopvNewPerson();return;}
 if(a==='indf-add'||a==='indf-rm'){const I=root.GOPVIndispFisse,box=b.closest('[data-screen]')||document;if(!I||!n||!D.turni_db?.[n])return;
  if(a==='indf-add'){box.querySelectorAll('[data-if]').forEach(i=>{(ctx.inf=ctx.inf||{})[i.dataset.if]=i.value;});const r=I.make(ctx.inf||{});
   if(r.errors){ctx.infErr=r.errors.join(' ');U.rerender();return;}ctx.infErr='';ctx.inf=null;
   U.commit(D=>{const p=D.turni_db[n];p.indisp_fisse=[...I.rules(p),r.rule];I.sync(D);try{root.v63NormalizeCalendar?.(true);}catch(_){}});return;}
  const id=b.dataset.id;U.commit(D=>{const p=D.turni_db[n];p.indisp_fisse=I.rules(p).filter(x=>x.id!==id);if(!p.indisp_fisse.length)delete p.indisp_fisse;I.sync(D);try{root.v63NormalizeCalendar?.(true);}catch(_){}});return;}
 if(a==='new-cancel'){ctx.newOpen=false;ctx.nf=null;ctx.nfErr='';U.rerender();return;}
 if(a==='new-save'){const box=b.closest('[data-screen]')||document;box.querySelectorAll('[data-nf]').forEach(i=>{(ctx.nf=ctx.nf||{})[i.dataset.nf]=i.value;});
  const f=ctx.nf||{},fte=U.num(String(f.fte||''),'decimal');let r=null;
  if(!root.gopvCreateEmployee){ctx.nfErr='Creazione non disponibile.';U.rerender();return;}
  if(!String(f.cognome||'').trim()||!String(f.nome_dip||'').trim()){ctx.nfErr='Scrivi cognome e nome.';U.rerender();return;}
  if(!Number.isFinite(fte)||fte<=0||fte>60){ctx.nfErr='Ore settimanali: un numero tra 1 e 60.';U.rerender();return;}
  U.commit(()=>{r=root.gopvCreateEmployee({...f,fte});});
  if(!r?.ok){ctx.nfErr=r?.msg||'Dipendente non creato.';U.rerender();return;}
  ctx.newOpen=false;ctx.nf=null;ctx.nfErr='';ctx.sel=r.name;ctx.q='';(ctx.secOpen=ctx.secOpen||{}).contratto=true;U.rerender();return;}
 if(a==='xls'){root.GOPVPeopleExcel?.openImport?.();return;}
 if(a==='xlsout'){root.GOPVAnagrafica?.download?.();return;}
 if(a==='del'){root.deleteDip?.(ctx.sel);U.rerender();return;}
 if(a==='up'||a==='down'){root.moveDip?.(n,a==='up'?-1:1);U.rerender();return;}
 void D;}
function bind(box){if(box.__u90people)return;box.__u90people=true;
 box.addEventListener('click',e=>{if(e.target.closest('button,a,input,select,label,textarea'))return;const r=e.target.closest('[data-sel]');if(r&&(r.dataset.sel!==ctx.sel||ctx.newOpen)){ctx.sel=r.dataset.sel;ctx.newOpen=false;U.rerender();}});
 box.addEventListener('change',e=>{if(box.dataset.screen!=='people')return;const t=e.target;
  if(t.dataset&&'sort' in t.dataset){const k=t.value;if(!k)return;// UX-11: «Ordina per» al posto delle frecce su ogni riga (frecce solo sulla persona scelta)
   U.commit(D=>{const n=Object.keys(D.turni_db||{}),g=x=>String(D.turni_db[x]?.gruppo_presidio||''),c=x=>Number(D.turni_db[x]?.fte)||0;
    n.sort((a,b)=>k==='nome'?a.localeCompare(b,'it'):k==='contratto'?c(b)-c(a)||a.localeCompare(b,'it'):g(a).localeCompare(g(b),'it')||a.localeCompare(b,'it'));D._dipOrdine=n;});t.value='';return;}
  onChange(e,box);});
 box.addEventListener('input',e=>{if(box.dataset.screen==='people'&&e.target.matches('[data-q]')){ctx.q=e.target.value;U.rerender();}});
 box.addEventListener('toggle',e=>{const k=e.target?.dataset?.sec;if(k&&ctx){(ctx.secOpen=ctx.secOpen||{})[k]=e.target.open;}},true);}

U.screen({id:'people',title:'Dipendenti e contratti',panels:['db'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.turni_db,D._dipOrdine,D.entries,D.gruppi_presidio,D.week_start,D.ferie_annuali,D.nome_pv,D.codice_negozio,D.nome_manager,D.patrono_data,D.patrono_nome,D.ore_full_time,D.attivita_v100,c.sel,c.q,c.secOpen,c.newOpen,c.nfErr,c.infErr])});
root.gopvOpenPerson=function(n,opt){const c=U.ctxFor({id:'people'});c.sel=n;c.q='';c.newOpen=false;if(opt?.turno)(c.secOpen=c.secOpen||{}).turni=true;root.v68ShowPeople?.('db');U.rerender();
 if(opt?.turno&&opt?.giorno)setTimeout(()=>{const el=document.querySelector(`#p-db [data-tt="${String(opt.turno).toUpperCase()}|${String(opt.giorno).toUpperCase()}"]`);if(!el)return;
  el.classList.add('t95-fix');el.scrollIntoView?.({block:'center'});try{el.focus();}catch(_){}const clear=()=>{el.classList.remove('t95-fix');el.removeEventListener('input',clear);};el.addEventListener('input',clear);},80);};
// D-390: «Nuovo dipendente» = scheda corta nella pagina (la vecchia finestra non si apre più).
root.gopvNewPerson=function(){const c=U.ctxFor({id:'people'});root.v68ShowPeople?.('db');c.newOpen=true;c.nf={fte:'40'};c.nfErr='';U.rerender();setTimeout(()=>document.querySelector('#p-db [data-nf="cognome"]')?.focus(),0);};
})(typeof window!=='undefined'?window:globalThis);
