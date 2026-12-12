/* Configurazione › Attività operative (EV-05…EV-11, mandato Marco 12/12).
 * Elenco a sinistra (una riga per attività con frequenza e ore-persona della settimana aperta), dettaglio a destra.
 * Fonte unica dei dati e dei calcoli: risorse100.js (GOPVRisorse). Qui solo interfaccia: nessuna regola nuova.
 * In fondo: occorrenze della settimana aperta (annulla / sposta la singola, cambia da questa settimana in poi) e
 * bilancio delle ore (contrattuali → lavorabili → attività → disponibili per la vendita).
 */
(function(root){
'use strict';
const U=root.GOPVUI,R=root.GOPVRisorse;if(!U||!R)return;
const {esc}=U;const DAYS=R.DAYS;
const DL={LUN:'lun',MAR:'mar',MER:'mer',GIO:'gio',VEN:'ven',SAB:'sab',DOM:'dom'};
const MOD={fissa:'Orario fisso',fascia:'Fascia flessibile',monte_giorno:'Monte ore al giorno',monte_settimana:'Monte ore nella settimana'};
const RIC={una_tantum:'Una volta',giornaliera:'Ogni giorno',giorni:'Giorni scelti',settimanale:'Ogni settimana',ogni_n_settimane:'Ogni N settimane',mensile:'Ogni mese',date:'Date specifiche',periodo:'Periodo'};
const ROLES=[['','—'],['abilitate','abilitata'],['preferenziali','preferenziale'],['obbligatorie','obbligatoria'],['escluse','esclusa']];
const st=()=>U.state();
const h=m=>{m=Math.round(m||0);const H=Math.floor(m/60),r=m%60;return r?`${H} h ${String(r).padStart(2,'0')}`:`${H} h`;};
const op=m=>{const v=Math.round((m||0)/60*100)/100;return String(v).replace('.',',')+' ore-persona';};
const hm=v=>{const m=R.pt(v);return m<0?'':R.hh(m);};
const people=D=>Object.keys(D.turni_db||{}).filter(n=>!D.turni_db[n]?.cessato).sort((a,b)=>a.localeCompare(b,'it'));

function freq(a){const r=a.ricorrenza||{},g=(r.giorni||[]).map(x=>DL[x]||x).join(' ');
 const base={una_tantum:'il '+(r.date||[])[0],date:(r.date||[]).length+' date',giornaliera:'ogni giorno',giorni:g,settimanale:'ogni '+g,ogni_n_settimane:`ogni ${r.ogni_n||1} settimane (${g})`,mensile:'il giorno '+(r.giorno_mese||1)+' del mese',periodo:'periodo'+(g?' · '+g:'')}[r.tipo]||'';
 const when=a.modalita==='fissa'?`${a.ora_da}–${a.ora_a}`:a.modalita==='fascia'?`${h(a.durata_min)} tra ${a.ora_da} e ${a.ora_a}`:a.modalita==='monte_giorno'?`${h(a.monte_min)} al giorno`:`${h(a.monte_min)} a settimana`;
 return `${when} · ${base}`;}
function weekOcc(D){return D.week_start?R.occurrences(D,D.week_start,R.openFromCfg(D)):[];}

function render(ctx,D){const L=R.catalog(D).filter(a=>ctx.arch||a.stato!=='archiviata'),occ=weekOcc(D);
 const sel=R.byId(D,ctx.sel)||L[0]||null;if(sel)ctx.sel=sel.id;
 const hp=id=>occ.filter(o=>o.id===id).reduce((z,o)=>z+o.ore_persona_min,0);
 const list=L.length?L.map(a=>`<button type="button" class="att-row ${a.id===ctx.sel?'on':''}" data-u="att-sel" data-id="${esc(a.id)}"><span class="dot" style="background:${esc(a.colore)}"></span><b>${esc(a.nome)}</b>
   <small>${esc(freq(a))}</small><small>${a.stato!=='attiva'?`<span class="u-chip warn">${esc(a.stato)}</span> `:''}${a.obbligatoria?'obbligatoria':'facoltativa'} · questa settimana ${op(hp(a.id))}</small></button>`).join('')
  :`<p class="u-note">Nessuna attività. Il programma funziona come prima: le attività servono a togliere dal presidio vendita il tempo dedicato a scarico, visual, inventario…</p>`;
 const tpl=`<select data-u-tpl aria-label="Modello"><option value="">Nuova attività…</option>${R.ESEMPI.map(x=>`<option>${esc(x)}</option>`).join('')}<option value="__vuota">Vuota (nome libero)</option></select>`;
 return U.head({title:'Attività operative',sub:'Scarico, visual, inventario, web… Chi è in un’attività non conta nel presidio vendita (salvo diversa scelta). Le ricorrenze valgono per tutte le settimane senza copiarle.',actions:tpl})+
 `<div class="att-wrap"><div class="att-list u-card">${list}<label class="u-note"><input type="checkbox" data-u-arch ${ctx.arch?'checked':''}> mostra archiviate</label></div>
  <div class="att-det">${sel?detail(D,sel,ctx):''}${balanceHtml(D,occ)}</div></div>`;}

function field(label,inner,help){return `<label class="att-f"><span>${label}</span>${inner}${help?`<small>${help}</small>`:''}</label>`;}
function inp(k,v,type='text',extra=''){return `<input type="${type}" data-f="${k}" value="${esc(v??'')}" ${extra}>`;}
function chk(k,v,label){return `<label class="att-c"><input type="checkbox" data-f="${k}" ${v?'checked':''}> ${label}</label>`;}
function detail(D,a,ctx){const r=a.ricorrenza||{},P=a.persone||{},o=R.occurrences({attivita_v100:{catalogo:[a]}},D.week_start||R.mondayOf(new Date().toISOString().slice(0,10)),()=>({a:0,b:1440}))[0];
 const errs=R.validate(a),roleOf=n=>{for(const [k] of ROLES.slice(1))if((P[k]||[]).includes(n))return k;return '';};
 const dur=o?(a.modalita==='monte_settimana'?`${h(a.monte_min)} di lavoro nella settimana${a.monte_per==='persona'?' per ciascuna persona':' in totale'}`:`durata ${h(o.durata_min)} × ${o.persone_min} ${o.persone_min===1?'persona':'persone'} = <b>${op(o.ore_persona_min)}</b>`):'';
 const groups=(D.gruppi_presidio||[]).map(g=>g.nome).filter(Boolean);
 return `<div class="u-card att-card"><div class="att-acts"><button class="ds-btn sec" data-u="att-dup">Duplica</button>${a.stato==='attiva'?'<button class="ds-btn sec" data-u="att-state" data-s="sospesa">Sospendi</button>':'<button class="ds-btn sec" data-u="att-state" data-s="attiva">Riattiva</button>'}
  ${a.stato!=='archiviata'?'<button class="ds-btn sec" data-u="att-state" data-s="archiviata">Archivia</button>':''}<button class="ds-btn sec" data-u="att-del">Elimina</button></div>
  ${errs.length?`<div class="u-alert bad">${errs.map(esc).join('<br>')}</div>`:''}
  <h3>Cosa</h3><div class="att-grid">${field('Nome',inp('nome',a.nome))}${field('Colore',inp('colore',a.colore,'color'))}
   ${field('Reparto di riferimento',`<select data-f="reparto"><option value="">nessuno</option>${groups.map(g=>`<option ${g===a.reparto?'selected':''}>${esc(g)}</option>`).join('')}</select>`)}
   ${field('Priorità',`<select data-f="priorita">${[1,2,3,4,5].map(p=>`<option value="${p}" ${+a.priorita===p?'selected':''}>${p}${p===1?' (alta)':p===5?' (bassa)':''}</option>`).join('')}</select>`)}
   ${field('Descrizione',inp('descrizione',a.descrizione))}${chk('obbligatoria',a.obbligatoria!==false,'Obbligatoria (se manca, la settimana non si valida)')}</div>
  <h3>Quando</h3><div class="att-grid">${field('Modalità',`<select data-f="modalita">${Object.entries(MOD).map(([k,l])=>`<option value="${k}" ${k===a.modalita?'selected':''}>${l}</option>`).join('')}</select>`)}
   ${a.modalita==='fissa'||a.modalita==='fascia'?field(a.modalita==='fissa'?'Dalle':'Fascia dalle',inp('ora_da',a.ora_da,'time'))+field('alle',inp('ora_a',a.ora_a,'time')):''}
   ${a.modalita==='fascia'?field('Durata da collocare (minuti)',inp('durata_min',a.durata_min,'number','min="15" step="15"'),'il programma sceglie il momento migliore nella fascia'):''}
   ${a.modalita.startsWith('monte')?field('Monte ore (minuti)',inp('monte_min',a.monte_min,'number','min="15" step="15"'))+field('Il monte ore è',`<select data-f="monte_per"><option value="complessive" ${a.monte_per!=='persona'?'selected':''}>ore di lavoro complessive</option><option value="persona" ${a.monte_per==='persona'?'selected':''}>ore per ciascuna persona</option></select>`):''}
   ${field('Ricorrenza',`<select data-f="ricorrenza.tipo">${Object.entries(RIC).map(([k,l])=>`<option value="${k}" ${k===r.tipo?'selected':''}>${l}</option>`).join('')}</select>`)}
   ${['giorni','settimanale','ogni_n_settimane','periodo'].includes(r.tipo)?field('Giorni',`<span class="att-days">${DAYS.map(g=>`<label><input type="checkbox" data-day="${g}" ${(r.giorni||[]).includes(g)?'checked':''}>${DL[g]}</label>`).join('')}</span>`):''}
   ${r.tipo==='ogni_n_settimane'?field('Ogni quante settimane',inp('ricorrenza.ogni_n',r.ogni_n||2,'number','min="2" max="8"'))+field('A partire dal',inp('ricorrenza.inizio',r.inizio,'date')):''}
   ${r.tipo==='mensile'?field('Giorno del mese',inp('ricorrenza.giorno_mese',r.giorno_mese||1,'number','min="1" max="31"')):''}
   ${r.tipo==='una_tantum'||r.tipo==='date'?field('Date (separate da virgola)',inp('ricorrenza.date',(r.date||[]).join(', ')),'formato AAAA-MM-GG'):''}
   ${field('Valida dal',inp('dal',a.dal,'date'))}${field('al',inp('al',a.al,'date'))}
   ${chk('fuori_orario',a.fuori_orario!==false,'Ammessa prima dell’apertura o dopo la chiusura')}${chk('giorno_chiuso',!!a.giorno_chiuso,'Ammessa nei giorni di chiusura')}</div>
  <p class="u-note">${dur}</p>
  <h3>Chi</h3><div class="att-grid">${field('Persone minime',inp('persone_min',a.persone_min,'number','min="0"'))}${field('desiderate',inp('persone_desiderate',a.persone_desiderate,'number','min="0"'))}${field('massime',inp('persone_max',a.persone_max,'number','min="0"'))}
   ${field('Responsabili necessari',inp('responsabili_min',a.responsabili_min,'number','min="0"'),'almeno N persone segnate «responsabile» (una persona obbligatoria e responsabile conta una volta)')}
   ${chk('sostituibile',a.sostituibile!==false,'Il programma può proporre sostituti')}</div>
  <table class="u-table att-people"><thead><tr><th>Persona</th><th>Ruolo nell’attività</th><th>Responsabile</th></tr></thead><tbody>${people(D).map(n=>`<tr><td>${esc(n)}</td><td><select data-role="${esc(n)}">${ROLES.map(([k,l])=>`<option value="${k}" ${roleOf(n)===k?'selected':''}>${l}</option>`).join('')}</select></td><td><input type="checkbox" data-resp="${esc(n)}" ${(P.responsabili||[]).includes(n)?'checked':''}></td></tr>`).join('')}</tbody></table>
  <p class="u-note">Se nessuno è «abilitato», può farla chiunque non sia escluso. Una persona obbligatoria assente non viene mai sostituita da sola: il programma segnala e propone.</p>
  <h3>Come conta nel presidio</h3><div class="att-grid">${chk('presenza_fisica',a.presenza_fisica!==false,'Presente in negozio')}${chk('presidio_vendita',!!a.presidio_vendita,'Conta nel presidio vendita')}${chk('presidio_reparto',!!a.presidio_reparto,'Conta nel presidio del suo reparto')}${chk('cassa',!!a.cassa,'Può stare in cassa nello stesso momento')}${chk('apertura_chiusura',a.apertura_chiusura!==false,'Può aprire o chiudere il negozio')}</div>
  ${weekOccHtml(D,a)}</div>`;}
function weekOccHtml(D,a){if(!D.week_start)return '';const L=R.occurrences(D,D.week_start,R.openFromCfg(D)).filter(o=>o.id===a.id);
 const ex=(a.eccezioni||[]).filter(e=>e.data>=D.week_start&&e.data<=R.addDays(D.week_start,6));
 return `<h3>Questa settimana</h3>${L.length?`<table class="u-table"><tbody>${L.map(o=>`<tr><td>${o.giorno?DL[o.giorno]+' '+o.data.slice(8)+'/'+o.data.slice(5,7):'settimana'}</td><td>${o.modalita==='fissa'?R.hh(o.da)+'–'+R.hh(o.a):h(o.durata_min)}</td><td>${op(o.ore_persona_min)}</td>
  <td>${o.data?`<button class="ds-btn sec" data-u="att-skip" data-d="${o.data}">Annulla solo questa</button> <button class="ds-btn sec" data-u="att-move" data-d="${o.data}">Sposta…</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="u-note">Nessuna occorrenza in questa settimana.</p>'}
  ${ex.length?`<p class="u-note">Eccezioni: ${ex.map(e=>`${e.data} ${e.tipo==='annulla'?'annullata':'spostata al '+e.nuova_data} <button class="ds-btn sec" data-u="att-unex" data-d="${e.data}">ripristina</button>`).join(' · ')}</p>`:''}
  <p><button class="ds-btn sec" data-u="att-series">Cambia da questa settimana in poi…</button> <small class="u-note">le settimane precedenti (anche consuntivate) restano come erano</small></p>`;}
function balanceHtml(D,occ){const A=root.GOPVWeekAudit;if(!A||!D.week_start)return '';let due={};try{due=A.forState(D).auditSchedule().due||{};}catch(_){}
 let asg=0;for(const g of DAYS)for(const r of D.entries?.[g]||[])for(const x of R.rowActivities(r)){const d=R.byId(D,x.id);if(d&&d.presidio_vendita!==true)asg+=x.b-x.a;}
 const b=R.balance(D,{due,occ,assigned:asg||null}),f=v=>v==null?'—':(Math.round(v*100)/100).toLocaleString('it-IT');
 return `<div class="u-card"><h3>Bilancio ore della settimana</h3><table class="u-table att-bal"><tbody>
  <tr><td>Ore contrattuali</td><td class="n">${f(b.contrattuali)}</td></tr><tr><td>− ferie e assenze</td><td class="n">${f(b.assenze)}</td></tr><tr><td>− permessi a ore</td><td class="n">${f(b.permessi)}</td></tr>
  ${b.formazione_registrata?`<tr><td>− formazione registrata come assenza</td><td class="n">${f(b.formazione_registrata)}</td></tr>`:''}${b.chiusure?`<tr><td>− chiusure</td><td class="n">${f(b.chiusure)}</td></tr>`:''}
  <tr class="tot"><td>= Ore lavorabili</td><td class="n">${f(b.lavorabili)}</td></tr><tr><td>− attività operative (${b.operative_assegnate?'assegnate nei turni':'richieste'})</td><td class="n">${f(b.operative)}</td></tr>
  <tr class="tot"><td>= Ore disponibili per la vendita</td><td class="n">${f(b.commerciali)}</td></tr></tbody></table>
  <p class="u-note">Ogni ora si toglie una volta sola. Le attività che contano nel presidio vendita non si tolgono. La produttività aziendale (ricavi / ore lavorate) non cambia.</p></div>`;}

function mutate(fn){U.commit(D=>{fn(D);R.ensure(D);});}
function setField(a,k,v){const p=k.split('.');let o=a;for(let i=0;i<p.length-1;i++){o[p[i]]=o[p[i]]||{};o=o[p[i]];}o[p[p.length-1]]=v;}
function action(act,b,e,ctx){const D=st(),a=R.byId(D,ctx.sel);
 if(act==='att-sel'){ctx.sel=b.dataset.id;U.rerender();return;}
 if(!a)return;
 if(act==='att-dup')return mutate(D=>{const r=R.duplicate(D,a.id);if(r.ok)ctx.sel=r.id;});
 if(act==='att-state')return mutate(D=>R.setState(D,a.id,b.dataset.s));
 if(act==='att-del'){const n=R.usage(D,a.id);if(n){root.alert?.(`«${a.nome}» è usata in ${n} turni: archiviala invece di eliminarla, così lo storico resta leggibile.`);return;}
  if(root.confirm&&!root.confirm(`Eliminare «${a.nome}»?`))return;return mutate(D=>{R.remove(D,a.id);ctx.sel='';});}
 if(act==='att-skip')return mutate(D=>R.setException(D,a.id,{data:b.dataset.d,tipo:'annulla'}));
 if(act==='att-unex')return mutate(D=>R.clearException(D,a.id,b.dataset.d));
 if(act==='att-move'){const nd=root.prompt?.('Nuova data (AAAA-MM-GG):',b.dataset.d);if(!nd||!/^\d{4}-\d\d-\d\d$/.test(nd))return;const t=a.modalita==='fissa'?root.prompt?.('Nuovo orario (es. 10:00-13:00), vuoto = invariato:',''):'';
  const m=String(t||'').match(/(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/);return mutate(D=>R.setException(D,a.id,{data:b.dataset.d,tipo:'sposta',nuova_data:nd,ora_da:m?hm(m[1]):'',ora_a:m?hm(m[2]):''}));}
 if(act==='att-series'){const t=root.prompt?.(a.modalita==='fissa'?'Nuovo orario da questa settimana in poi (es. 07:00-11:00):':'Nuovo monte/durata in minuti da questa settimana in poi:','');if(!t)return;
  const m=String(t).match(/(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/),campi=m?{ora_da:hm(m[1]),ora_a:hm(m[2])}:a.modalita==='fascia'?{durata_min:+t}:{monte_min:+t};
  return mutate(D=>{const r=R.changeSeriesFrom(D,a.id,D.week_start,campi);if(!r.ok)root.alert?.((r.errors||['Valore non valido.']).join('\n'));});}}
function bind(box,ctx){if(box.__att)return;box.__att=true;
 box.addEventListener('change',e=>{const t=e.target,D=st();
  if(t.matches('[data-u-tpl]')){const v=t.value;t.value='';if(!v)return;const nome=v==='__vuota'?(root.prompt?.('Nome dell’attività:','')||''):v;if(!nome)return;
   const base=R.blank({nome,ricorrenza:{tipo:'giorni',giorni:['LUN'],ogni_n:2,inizio:'',date:[],giorno_mese:1},modalita:'fissa',ora_da:'07:00',ora_a:'09:00'});
   if(/web|amministrativ/i.test(nome))Object.assign(base,{modalita:'monte_giorno',monte_min:120});if(/riassort/i.test(nome))base.presidio_vendita=true;if(/formazione|riunion/i.test(nome))Object.assign(base,{ora_da:'09:00',ora_a:'11:00',ricorrenza:{tipo:'una_tantum',date:[D.week_start||''],giorni:[]}});
   return mutate(D=>{const r=R.upsert(D,base);if(r.ok)ctx.sel=r.id;});}
  if(t.matches('[data-u-arch]')){ctx.arch=t.checked;U.rerender();return;}
  const a=R.byId(D,ctx.sel);if(!a)return;
  if(t.dataset.day){mutate(()=>{const r=a.ricorrenza=a.ricorrenza||{};const s=new Set(r.giorni||[]);t.checked?s.add(t.dataset.day):s.delete(t.dataset.day);r.giorni=DAYS.filter(g=>s.has(g));});return;}
  if(t.dataset.role!=null){const n=t.dataset.role;mutate(()=>{const P=a.persone=a.persone||{};for(const [k] of ROLES.slice(1))P[k]=(P[k]||[]).filter(x=>x!==n);if(t.value)(P[t.value]=P[t.value]||[]).push(n);});return;}
  if(t.dataset.resp!=null){const n=t.dataset.resp;mutate(()=>{const P=a.persone=a.persone||{};P.responsabili=(P.responsabili||[]).filter(x=>x!==n);if(t.checked)P.responsabili.push(n);});return;}
  const k=t.dataset.f;if(!k)return;let v=t.type==='checkbox'?t.checked:t.value;
  if(t.type==='number'||['priorita'].includes(k))v=Number(v)||0;if(k==='ricorrenza.date')v=String(v).split(/[,;\s]+/).filter(x=>/^\d{4}-\d\d-\d\d$/.test(x));
  if(t.type==='time')v=hm(v);
  mutate(()=>setField(a,k,v));});}

if(typeof document!=='undefined'&&!document.getElementById('att100-css')){const s=document.createElement('style');s.id='att100-css';s.textContent=`
.att-wrap{display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:14px;align-items:start}.att-list{display:flex;flex-direction:column;gap:4px}
.att-row{display:grid;grid-template-columns:14px 1fr;gap:2px 8px;text-align:left;border:1px solid #d6e2ec;border-radius:8px;background:#fff;padding:7px 9px;cursor:pointer}
.att-row.on{border-color:#3F245D;box-shadow:0 0 0 2px #3F245D22}.att-row small{grid-column:2;color:#4a5866}.att-row .dot{width:12px;height:12px;border-radius:50%;margin-top:3px}
.att-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px 12px;margin-bottom:6px}.att-f{display:flex;flex-direction:column;gap:3px;font-size:13px}.att-f small{color:#4a5866}
.att-c{display:flex;gap:6px;align-items:center;font-size:13px}.att-days{display:flex;gap:6px;flex-wrap:wrap}.att-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.att-card h3{margin:12px 0 6px}.att-people select{min-width:140px}.att-bal td.n{text-align:right}.att-bal tr.tot td{font-weight:700;border-top:1px solid #c9d6e2}
@media (max-width:900px){.att-wrap{grid-template-columns:1fr}}`;document.head.append(s);}

U.screen({id:'att100',title:'Attività operative',panels:['att100'],render,bind,action,
 sig:(D,c)=>JSON.stringify([c.sel,c.arch,D.week_start,D.attivita_v100,Object.keys(D.turni_db||{}),D.gruppi_presidio?.map(g=>g.nome),D.scheduler_cfg?.chiuso_gg,
  Object.values(D.entries||{}).map(L=>(L||[]).map(r=>[r?.dipendente,r?.attivita,r?.causale]))])});
root.gopvShowAttivita=function(){let p=document.getElementById('p-att100');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-att100';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;};
})(typeof window!=='undefined'?window:globalThis);
