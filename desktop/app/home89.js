/* Home 89 — unica Home del programma (sostituisce le Home v68 e ux76).
 * Mostra settimana, stato, persone, ore, assenze, straordinari, produttività, presidi,
 * criticità e prossima azione. Ogni criticità porta alla funzione che la risolve.
 * Fonti uniche: ore = GOPVHours; numeri = GOPV86.numeric; tempo pieno = GOPV86.fullTimeHours;
 * criticità = GOPVWeekAudit (stesso controllo del server); ore disponibili = calcOreDispo().
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_LONG=['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'],DAY_SHORT=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=0)=>Number(n||0).toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d});
const num=(v,kind)=>{const n=root.GOPV86?.numeric?root.GOPV86.numeric(v,kind):Number(v);return Number.isFinite(n)?n:0;};
const AREA={PRESIDIO_MINIMO:'Presidio',FUORI_ORARIO_MINIMO:'Presidio',PRESIDIO_MASSIMO:'Presidio',TARGET_CURVA_HARD:'Presidio',TARGET_REPARTO_HARD:'Reparti',CAMBI_REPARTO:'Reparti',REPARTO_MINIMO:'Reparti',REPARTO_VUOTO:'Reparti',REPARTO_COPERTURA_RIDOTTA:'Reparti',CASSA_MINIMA:'Reparti',FALLBACK_REPARTO_HARD:'Reparti',COMPETENZA_REPARTO:'Reparti',
 ORE_CONTRATTUALI:'Ore',ORE_CASSA_MAX:'Ore',CHIAVI_APERTURA:'Apertura',CHIAVI_CHIUSURA:'Chiusura',RICHIESTE_IN_ATTESA:'Assenze',CALENDARIO_IN_ATTESA:'Assenze',CAMBI_TURNO_IN_ATTESA:'Assenze',
 ASSENZA_VIOLATA:'Assenze',DA_EVITARE:'Assenze',MATRICOLA_MANCANTE:'Anagrafica',SETTIMANA_MANCANTE:'Settimana',ORARIO_INVALIDO:'Orari',FASCIA_INCOMPLETA:'Orari',FASCE_SOVRAPPOSTE:'Orari',RIGA_DUPLICATA:'Orari',SEGMENTO_OLTRE_6H:'Orari',TURNO_TROPPO_CORTO:'Orari',TURNO_TROPPO_LUNGO:'Orari',FUORI_APERTURA:'Orari',TURNO_GIORNO_CHIUSO:'Orari',RIPOSO_11H:'Riposi',RIPOSI_MINIMI:'Riposi',GIORNI_CONSECUTIVI:'Riposi',SPEZZATO_SOTTO_6H:'Spezzati',PARTE_SPEZZATO_CORTA:'Spezzati',PAUSA_SPEZZATO_CORTA:'Spezzati',PAUSA_SPEZZATO_LUNGA:'Spezzati',TROPPI_SPEZZATI:'Spezzati'};

/** Dove si risolve una criticità: {label, run} (run = nome funzione + argomenti, eseguibile e testabile). */
const dayOf=issue=>issue.day&&DAYS.includes(issue.day)?issue.day:String(issue.key||'').split('|').find(x=>DAYS.includes(x))||'';
function target(issue,D){const c=issue.code;const day=dayOf(issue);
 const open=g=>({label:'Apri '+g,fn:typeof root.gopvShowDay==='function'?'gopvShowDay':'v68ShowPlanning',args:[g]});
 if(c==='SETTIMANA_MANCANTE')return {label:'Scegli la settimana',fn:'focusWeek',args:[]};
 if(/RICHIESTE_IN_ATTESA|CALENDARIO_IN_ATTESA|CAMBI_TURNO_IN_ATTESA/.test(c))return {label:'Apri assenze',fn:'v68ShowPeople',args:['ferie']};
 if(c==='MATRICOLA_MANCANTE')return {label:'Apri anagrafica',fn:'v68ShowPeople',args:['db']};
 if(c==='REPARTO_COPERTURA_RIDOTTA')return {label:'Apri il reparto',fn:'gopvOpenRules',args:['reparti']};// D-180
 if(day)return open(day);
 if(c==='ORE_CONTRATTUALI'&&typeof root.gopvShowWeek==='function')return {label:'Apri la settimana',fn:'gopvShowWeek',args:[]};
 if(issue.employee){const g=DAYS.find(d=>(D.entries?.[d]||[]).some(r=>r?.dipendente===issue.employee))||'LUN';return open(g);}
 if(issue.employee===undefined&&D.turni_db?.[String(issue.key||'').split('|')[1]]&&typeof root.gopvOpenPerson==='function')return {label:'Apri scheda',fn:'gopvOpenPerson',args:[String(issue.key).split('|')[1]]};
 return {label:'Apri controllo',fn:'v68ShowFinal',args:['controls']};}

const toMin=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):0;};
/** Le criticità di copertura arrivano per fascia (es. ogni 15 min): le fasce contigue dello stesso giorno
 * (e dello stesso reparto) diventano un unico intervallo. Il conteggio delle criticità è quello raggruppato. */
const SLOT_CODES=new Set(['PRESIDIO_MINIMO','REPARTO_MINIMO','CASSA_MINIMA','TARGET_REPARTO_HARD']);
function groupPresidio(list){const out=[],open=new Map();
 for(const x of list){if(!SLOT_CODES.has(x.code)||!x.day||!x.time){out.push(x);continue;}
  const k=[x.code,x.sev,x.day,x.group||''].join('|'),run=open.get(k);
  if(run&&run.until===x.time){run.until=x.until;run.have=Math.min(run.have,x.have);run.required=Math.max(run.required,x.required);run.n++;label(run);continue;}
  const r={...x,n:1};label(r);open.set(k,r);out.push(r);}
 return out;}
function label(r){const what=r.code==='PRESIDIO_MINIMO'?'presidio minimo':r.code==='TARGET_REPARTO_HARD'?'target '+r.group:r.group+' minimo';r.message=`${r.day} ${r.time}–${r.until}: ${what} ${r.have}/${r.required}.`;}
/** Copertura vera di un giorno (g) o della settimana (g assente), dalle criticità raggruppate: presidio del negozio, minimi di
 *  reparto e cassa, attività senza persone, chiavi. D-423: prima bastava il minimo del negozio per scrivere «Presidio coperto». */
const NEG=/^(PRESIDIO_MINIMO|FUORI_ORARIO_MINIMO)$/,REP=/^(REPARTO_MINIMO|CASSA_MINIMA|TARGET_REPARTO_HARD)$/,ATT=/^ATTIVITA_(PERSONE_MANCANTI|ORE_MANCANTI|RESPONSABILE_MANCANTE|OBBLIGATORIO_ASSENTE)$/,KEY=/^CHIAVI_/;
function cover(issues,g){const L=(issues||[]).filter(x=>(NEG.test(x.code)||REP.test(x.code)||ATT.test(x.code)||KEY.test(x.code))&&(!g||dayOf(x)===g));
 const hm=v=>root.GOPVHours?.hm?root.GOPVHours.hm(v):fmt(v,1),len=x=>Math.max(0,toMin(x.until)-toMin(x.time))/60,ore=l=>l.reduce((a,x)=>a+len(x),0);
 const neg=L.filter(x=>NEG.test(x.code)),rep=L.filter(x=>REP.test(x.code)),att=L.filter(x=>ATT.test(x.code)),key=L.filter(x=>KEY.test(x.code)),nomi=[...new Set(rep.map(x=>x.code==='CASSA_MINIMA'?'CASSA':x.group||'reparto'))];
 const parti=[neg.length?`negozio ${ore(neg)?hm(ore(neg))+' h':''}`.trim():'',nomi.length===1?`${nomi[0]} ${hm(ore(rep))} h`:nomi.length?`${nomi.length} reparti ${hm(ore(rep))} h`:'',att.length?`${att.length} attività`:'',key.length?'chiavi':''].filter(Boolean);
 const blocca=L.some(x=>x.sev==='blocca')||neg.length>0;
 return {stato:!L.length?'ok':blocca?'bad':'warn',parti,breve:!L.length?'Tutto coperto':parti[0]+(parti.length>1?` +${parti.length-1}`:''),testo:!L.length?'Presidio del negozio, reparti, attività e chiavi coperti':'Scoperto: '+parti.join(', '),dettaglio:L.map(x=>x.message).join('\n'),ore:ore(neg),oreReparti:ore(rep),n:L.length};}
function model(D){
 const H=root.GOPVHours,P=root.GOPV86,names=Object.keys(D.turni_db||{}),ft=P?.fullTimeHours?P.fullTimeHours(D):40;
 let planned=0,rows=0;const hoursBy={};const worked=new Set(),absent=new Set();let absDays=0;
 const byDay=DAYS.map(g=>{let h=0,abs=0;const ppl=new Set();for(const r of D.entries?.[g]||[]){const x=H?H.rowHours(r):0;if(x>0){h+=x;rows++;if(r.dipendente){hoursBy[r.dipendente]=(hoursBy[r.dipendente]||0)+x;ppl.add(r.dipendente);worked.add(r.dipendente);}}
  else if(r?.dipendente&&ABS.test(String(r.causale||''))){absent.add(r.dipendente);absDays++;abs++;}}planned+=h;return {g,h,people:ppl.size,abs,closed:!!D.scheduler_cfg?.chiuso_gg?.[g]};});
 const contract=names.reduce((a,n)=>a+num(D.turni_db[n]?.fte),0);
 const pr=D.produttivita||{},giorni=pr.giorni||[];
 const sales=giorni.reduce((a,x)=>a+num(x?.ricavi_bdg,'itMoney'),0);
 byDay.forEach((d,i)=>{d.sales=num(giorni[i]?.ricavi_bdg,'itMoney');});
 let avail=0;try{if(typeof root.calcOreDispo==='function')avail=num(root.calcOreDispo());}catch(_){}
 const prodTarget=num(pr.prod_bdg);
 let audit={errors:[],warnings:[]};try{if(root.GOPVWeekAudit)audit=root.GOPVWeekAudit.forState(D).auditSchedule();}catch(e){audit={errors:[{code:'CONTROLLO',message:'Controllo non eseguibile: '+e.message}],warnings:[]};}
 // D-401: ore dovute e mancanti con la stessa regola di Pianificazione (GOPVHours.dueOf), anche per chi il controllo finale non verifica
 let over=0,under=0,due=0;for(const n of names){const p=hoursBy[n]||0,d=H?.dueOf?H.dueOf(D.turni_db[n],audit.due?.[n],p):p;due+=d;over+=Math.max(0,p-d);under+=Math.max(0,d-p);}
 const pres=[...audit.errors,...audit.warnings].filter(x=>x.code==='PRESIDIO_MINIMO');
 const presMissing=pres.reduce((a,x)=>a+Math.max(0,num(x.required)-num(x.have)),0);
 const issues=groupPresidio([...audit.errors.map(x=>({...x,sev:'blocca'})),...audit.warnings.map(x=>({...x,sev:'avviso'}))]).map(x=>({...x,area:AREA[x.code]||'Regole',go:target(x,D)}));
 const presHours=pres.reduce((a,x)=>a+Math.max(0,(toMin(x.until)-toMin(x.time))/60),0);
 byDay.forEach(d=>{d.presH=pres.filter(x=>x.day===d.g).reduce((a,x)=>a+Math.max(0,(toMin(x.until)-toMin(x.time))/60),0);});
 byDay.forEach(d=>{d.cover=cover(issues,d.g);});const copertura=cover(issues);
 const status=D.week_status_by_week?.[D.week_start]||D.week_status||'bozza';
 return {week:D.week_start||'',store:D.nome_pv||'',shop:!!(D.nome_pv&&D.codice_negozio&&D.nome_manager),status,headcount:names.length,worked:worked.size,absentPeople:absent.size,absDays,ft,contract,fte:ft?contract/ft:0,
  planned,due,rows,avail,sales,prod:planned&&sales?sales/planned:0,prodTarget,over,under,presSlots:pres.length,presHours,presMissing,copertura,issues,byDay,audit,
  blocking:issues.filter(x=>x.sev==='blocca').length,pending:issues.filter(x=>x.area==='Assenze').length};}

function nextAction(m){
 if(!m.week)return {t:'Seleziona la settimana',fn:'focusWeek',args:[]};
 if(!m.shop)return {t:'Configura il negozio',fn:'v68ShowPeople',args:['db']};
 if(!m.headcount)return {t:'Inserisci i dipendenti',fn:'v68ShowPeople',args:['db']};
 if(!m.sales)return {t:'Inserisci i ricavi budget',fn:root.gopvOpenCalendar?'gopvOpenCalendar':'v68ShowDemand',args:root.gopvOpenCalendar?[{view:'settimana',tab:'budget'}]:['prod']};
 if(!m.rows)return {t:'Calcola l’orario',fn:'v68ShowFinal',args:['colab']};
 if(m.blocking){const f=m.issues.find(x=>x.sev==='blocca');return {t:'Risolvi '+m.blocking+(m.blocking===1?' criticità bloccante':' criticità bloccanti'),fn:f.go.fn,args:f.go.args};}
 if(m.status==='bozza')return {t:'Valida la settimana',fn:'v68ShowFinal',args:['controls']};
 if(m.status==='validata')return {t:'Pubblica ed esporta',fn:'v68ShowFinal',args:['controls']};
 return {t:'Apri l’orario pubblicato',fn:'v68ShowPlanning',args:['LUN']};}

const call=(fn,args)=>`data-gopv-go="${esc(JSON.stringify([fn,args]))}"`;
function kpi(l,v,d,na,wd){const t=String(d||'').replace(/<[^>]+>/g,'');return `<div class="kpi${wd?' wd':''}"${t?` title="${esc(t)}"`:''}><div class="l">${l}</div><div class="v ${na?'na':''}">${v}</div><div class="d">${d}</div></div>`;}
/** Fase 12: fase A–G della settimana (weeks95.js) se disponibile. */
function phaseOf(m){try{const W=root.GOPVWeeks,S=state();return W&&S?W.phase(S,m,{prep:true}):null;}catch(_){return null;}}
function proposeHtml(m){const W=root.GOPVWeeks,S=state();if(!W||!S)return '';let p,ph;try{p=W.proposed(S);ph=W.lightPhase(S,p);}catch(_){return '';}
 const cur=W.currentWeek(),st=String(m.status||'');
 if(!m.week||p===m.week)return m.week?'':`<div class="w95-propose" data-w95-propose="${esc(p)}">Prima settimana da pianificare: <b>${esc(W.label(p))}</b> ${W.pillHtml(ph)} <button class="ds-btn" ${call('gopvWeeksGo',[p])}>Apri questa settimana</button></div>`;
 if(m.week>=cur&&st!=='validata'&&st!=='pubblicata')return '';
 return `<div class="w95-propose" data-w95-propose="${esc(p)}">${m.week<cur?'Stai guardando una settimana passata.':'Questa settimana è già '+esc(st)+'.'} Prima settimana da pianificare: <b>${esc(W.label(p))}</b> ${W.pillHtml(ph)} <button class="ds-btn sec" ${call('gopvWeeksGo',[p])}>Apri</button> <button class="ds-btn link" ${call('gopvWeeksOpen',[])}>Altre settimane…</button></div>`;}
// Revisione UX/UI 15/12 (blocco B, D-362): Home = scrivania del direttore. In alto la settimana, lo stato (senza lettere)
// e UNA sola azione principale (la prossima da fare); sotto le 4 fasi, i 7 giorni a colpo d'occhio, cosa fare adesso e
// gli indicatori in una riga. Stessi dati e stesse funzioni di prima (model/nextAction/phase): cambia solo la disposizione.
/** Ore di presenza pianificate e obiettivo di ogni giorno (dalla curva ingressi): stessi valori di «Ingressi e obiettivi». */
function dayGoals(){try{return root.GOPV100Curve?.compute?root.GOPV100Curve.compute(state()).summary.per_giorno:null;}catch(_){return null;}}
function dayBar(x,max){if(!x||!x.aperto||!(x.obiettivo>0)||!(max>0))return '';const w=v=>Math.min(100,v/max*100).toFixed(1),o=root.GOPVHours.ore,pct=Math.round(x.pianificate/x.obiettivo*100);
 return `<span class="h-bar" title="Ore di presenza in vendita: ${o(x.pianificate)} h pianificate, ${o(x.obiettivo)} h chieste dagli ingressi (${pct}%)"><i style="width:${w(x.pianificate)}%"></i><b style="left:${w(x.obiettivo)}%"></b></span>`;}
function dayTiles(m){const pg=m._goals===undefined?(m._goals=m.week?dayGoals():null):m._goals,top=pg?Math.max(...Object.values(pg).map(x=>x.aperto?Math.max(x.pianificate||0,x.obiettivo||0):0)):0;const W=root.GOPVWeeks;const base=m.week?new Date(m.week+'T12:00:00'):null;const early=m._early;
 return `<div class="h-days" role="list" aria-label="I 7 giorni della settimana">${m.byDay.map((d,i)=>{const dt=base?new Date(base.getTime()+i*864e5):null;
  const cov=d.closed?['closed','Chiuso','—']:!m.rows||early?['idle','Da pianificare','○']:d.cover.stato==='ok'?['ok',d.cover.breve,'✓']:[d.cover.stato,d.cover.breve,'⚠'];
  return `<button type="button" role="listitem" class="h-day t-${cov[0]}" ${call('v68ShowPlanning',[d.g])} title="${esc((d.cover&&d.cover.n&&m.rows&&!early?d.cover.dettaglio+'\n':'')+'Apri '+DAY_LONG[i]+' in Pianificazione')}">
   <span class="h-dn"><b>${DAY_SHORT[i]}</b> ${dt?dt.getDate():''}</span>
   <span class="h-cov"><i aria-hidden="true">${cov[2]}</i> ${esc(cov[1])}</span>
   <span class="h-row"><span>${root.GOPVHours.ore(d.h)} h</span><span>${d.people} pers.</span></span>
   ${d.closed?'':dayBar(pg?.[d.g],top)}
   <span class="h-row"><span>${d.sales?fmt(d.sales)+' €':'budget —'}</span>${d.abs?`<span title="persone in ferie o assenti">${d.abs} ass.</span>`:'<span></span>'}</span></button>`;}).join('')}</div>${top?'<p class="h-leg"><i></i> ore pianificate <b></b> ore chieste dagli ingressi del giorno</p>':''}`;}
function html(m){const ph=phaseOf(m);const n=ph?ph.next:nextAction(m);const W=root.GOPVWeeks;const date=m.week?new Date(m.week+'T12:00:00').toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'';
 m._early=!!ph?.early;const S=state();
 const pill=ph?W.pillHtml(ph.code,W.stateText?W.stateText(S,m.week,ph.code):ph.short):`<span class="ds-pill ${esc(m.status)}">${esc(m.status)}</span>`;
 const pv=m.prod&&root.GOPVUI?.provisional?root.GOPVUI.provisional(m.planned,m.due,m.sales):{incomplete:false,note:''};
 // UX ciclo 2 (16/12): niente riquadri che ripetono i giorni; una riga di sintesi della settimana (stessi valori di prima).
 // Nella riga si vede solo etichetta + valore; il dettaglio è nel suggerimento (wd = dettaglio breve sempre visibile).
 const line=`<div class="kpis" aria-label="Sintesi della settimana">
 ${kpi('Persone in turno',`${m.worked} / ${m.headcount}`,`${fmt(m.fte,1)} FTE`,false,true)}
 ${kpi('Ore pianificate',root.GOPVHours.ore(m.planned)+' h',`contratto ${root.GOPVHours.ore(m.contract)} h`+(m.avail?` · disponibili ${root.GOPVHours.ore(m.avail)} h`:''))}
 ${kpi('Ferie e assenze',m.absDays+' gg',`${m.absentPeople} ${m.absentPeople===1?'persona':'persone'}`)}
 ${m.rows?kpi('Straordinari / mancanti',`+${root.GOPVHours.ore(m.over)} / −${root.GOPVHours.ore(m.under)} h`,'rispetto alle ore dovute'):kpi('Straordinari / mancanti','—','nessun turno pianificato',true)}
 ${m.prod?kpi('Produttività pianificata'+(pv.incomplete?` <small>(a orario completo · provvisoria · ${pv.pctTxt}% delle ore)</small>`:''),pv.incomplete?pv.value:fmt(m.prod,1)+' €/h',(m.prodTarget?`target ${fmt(m.prodTarget,1)} €/h`+(m.prod<m.prodTarget&&!pv.incomplete?' · <span class="bad">sotto target</span>':''):'')+(pv.incomplete?' '+pv.note:''),pv.incomplete,m.prodTarget&&m.prod<m.prodTarget&&!pv.incomplete):kpi('Produttività pianificata','—',m.sales?'mancano i turni':'servono i ricavi budget',true)}
 ${kpi('Ricavi budget',m.sales?fmt(m.sales)+' €':'—',m.sales?'':'non inseriti',!m.sales)}
 </div>`;
 return `<div class="gopv-home" data-gopv-home="1">
 <div class="head"><div><h1>${esc(m.store||'Il mio negozio')}</h1><p class="sub">${ph?esc(W.numLabel(m.week))+' · ':''}<b>${esc(W&&m.week?W.label(m.week):date||'settimana da scegliere')}</b> · ${pill} · tempo pieno ${fmt(m.ft)} h</p></div>
 <button class="ds-btn next" ${call(n.fn,n.args)}>${esc(n.t)} <span aria-hidden="true">→</span></button></div>
 ${S&&root.GOPVFlusso?root.GOPVFlusso.bar(S,''):''}
 ${proposeHtml(m)}
 ${line}
 ${dayTiles(m)}
 ${ph?phaseCard(ph):legacyCard(m)}</div>`;}
function legacyCard(m){const show=m.issues.slice(0,12);return `<section class="card"><h2>Criticità <span class="ds-pill ${m.blocking?'bozza':'validata'}">${m.issues.length}</span></h2>
 ${show.map(x=>`<div class="issue"><span class="sev ${x.sev}">${x.sev==='blocca'?'Bloccante':'Avviso'}</span><span class="t"><b>${esc(x.area)}</b> · ${esc(x.message)}</span><button class="ds-btn sec" ${call(x.go.fn,x.go.args)} title="${esc(x.go.label)}">Risolvi <span aria-hidden="true">→</span></button></div>`).join('')||'<p class="ok">Nessuna criticità.</p>'}</section>`;}

/** Riquadro in alto: nelle fasi iniziali cosa manca; poi le criticità, una riga per tipo con «Correggi». */
function phaseCard(ph){const W=root.GOPVWeeks,nb=ph.blockingShown;
 if(ph.early){const left=ph.todo.filter(x=>!x.ok).length;
  return `<section class="card todo" data-w95-home="${ph.code}"><h2>Cosa manca <span class="ds-pill ${left?'bozza':'validata'}">${left} da fare</span></h2><p class="sub">${esc(ph.text)}</p>${W.todoHtml(ph,{main:true})}${ph.groups.length?`<h3>Da sistemare già adesso</h3>${W.rowsHtml(ph.groups,{limit:4})}`:''}${W.waitingHtml(ph)}</section>`;}
 if(!ph.groups.length)return `<section class="card ok" data-w95-home="${ph.code}"><h2>Criticità <span class="ds-pill validata">0 bloccanti</span></h2><p class="ok">Nessuna criticità: la settimana si può controllare e pubblicare.</p></section>`;
 return `<section class="card crit" data-w95-home="${ph.code}"><h2>Criticità <span class="ds-pill ${nb?'bozza':'validata'}">${nb} ${nb===1?'bloccante':'bloccanti'}</span><button class="ds-btn link" ${call('v68ShowFinal',['controls'])}>tutte in Verifica e pubblica →</button></h2>${W.rowsHtml(ph.groups,{limit:4})}</section>`;}
let lastSig='',cache={sig:null,m:null};
const sigOf=D=>JSON.stringify([D.week_start,D.week_status,D.week_status_by_week?.[D.week_start],D.entries,D.turni_db,D.produttivita,D.scheduler_cfg,D.ferie_annuali,D.richieste_ferie,D.gruppi_presidio,D.nome_pv,D.codice_negozio,D.nome_manager,D.ore_full_time,D.last_solver_import_v70,D.straordinari_v375]);
/** Modello calcolato una sola volta per stato dei dati (condiviso da Home e menu). */
function current(D){const sig=sigOf(D);if(cache.sig!==sig)cache={sig,m:model(D)};return cache.m;}
/** Disegna la Home nel pannello #p-dashboard se visibile. Idempotente: ridisegna solo se i dati cambiano. */
// D è dichiarato con let in index.html: non è una proprietà di window, ma è visibile da tutti gli script classici.
const state=()=>typeof D!=='undefined'?D:root.D;
function render(force){const D=state(),p=typeof document!=='undefined'&&document.getElementById('p-dashboard');if(!D||!p||!p.classList.contains('on'))return false;
 const sig=sigOf(D);
 if(!force&&sig===lastSig&&p.querySelector(':scope>[data-gopv-home]'))return false;
 const a=document.activeElement;if(a&&p.contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))return false;
 lastSig=sig;p.innerHTML=html(current(D));root.GOPVShell?.badges?.();return true;}
function run(fn,args){if(fn==='focusWeek'){if(root.GOPVWeeks?.open){root.GOPVWeeks.open();return;}const w=document.getElementById('wkstart');w?.focus();w?.showPicker?.();return;}const f=root[fn];if(typeof f==='function')f(...args);}
if(typeof document!=='undefined')document.addEventListener('click',e=>{const b=e.target.closest('[data-gopv-go]');if(!b)return;e.preventDefault();const [fn,args]=JSON.parse(b.dataset.gopvGo);run(fn,args);});
const api={model,cover,current,nextAction,target,render,run,html};
root.GOPVHome=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
