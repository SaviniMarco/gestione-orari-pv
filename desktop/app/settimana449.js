/* D-449 (Marco 29/12: «la struttura va rivista… ho una base e poi la settimana»). La settimana in cinque passi:
 *  1 Giorni e orari (p-giorni449, qui): orari, ingresso anticipato e uscita dopo la chiusura nella stessa riga, turni fissi adattati;
 *  2 Assenze e lavori (p-lav101, settimana101.js) con chi manca in cima (assenzeHtml);
 *  3 Ore e copertura (p-cop449, qui): minimo e «vorrei» di ogni reparto solo per questa settimana, se le ore bastano, ore per
 *    giorno secondo il budget, persone per ora secondo gli ingressi;
 *  4 Crea l’orario (prepare94.js + ui90-colab.js) · 5 Controlla e pubblica (griglia + verifica).
 * Nessun calcolo nuovo: orari = GOPVCal, pre/post = GOPVFuori, fasce = GOPV95Presidi, «le ore bastano?» = GOPV92Feasibility
 * sullo stesso file per Colab, obiettivi = GOPV100Curve. Le modifiche passano da GOPVUI.commit (storico, Annulla).
 */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const {esc,fmt,DAYS}=U;const DL={LUN:'Lun',MAR:'Mar',MER:'Mer',GIO:'Gio',VEN:'Ven',SAB:'Sab',DOM:'Dom'};
const S1=()=>root.GOPVSettimana101,P=()=>root.GOPV95Presidi,F=()=>root.GOPVFuori,RU=()=>root.GOPV95RepartiUI;
const H=v=>root.GOPVHours.ore(Math.round((+v||0)*10)/10)+' h';
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const chiusa=D=>['validata','pubblicata'].includes(D?.week_status_by_week?.[D?.week_start]||D?.week_status);
const PASSI=[['giorni','Giorni e orari','gopvShowGiorni'],['assenze','Assenze e lavori','gopvShowLavori'],['ore','Ore e copertura','gopvShowCopertura'],['crea','Crea l’orario','gopvPrepare94']];
/** Quanti dei primi tre passi il direttore ha già passato in quella settimana (serve solo alla barra e alla Home). */
const fatti=D=>Math.max(0,Math.min(3,+(D?.passi_v449?.[D?.week_start])||0));
function piede(k){const i=PASSI.findIndex(x=>x[0]===k),pr=PASSI[i-1],nx=PASSI[i+1];
 return `<div class="s449-piede">${pr?`<button type="button" class="ds-btn sec" ${U.go(pr[2])}>← ${esc(pr[1])}</button>`:'<span></span>'}${nx?`<button type="button" class="ds-btn" data-s449-avanti="${i+1}">Avanti: ${esc(nx[1])} →</button>`:''}</div>`;}
const barra=(D,k)=>root.GOPVFlusso?root.GOPVFlusso.bar(D,k):'';
const blocco=D=>chiusa(D)?'<p class="u-note"><b>Settimana validata o pubblicata: sola lettura.</b></p>':'';

// ───────── ingresso anticipato e uscita dopo: stessa cella nella base (Regole) e nella settimana ─────────
const CAMPI=[['minuti','min','minuti'],['min','pers.','persone'],['resp','resp.','di cui responsabili'],['chiavi','chiavi','di cui con le chiavi']];
/** attr(campo) = attributo data-… dell’input; v = {minuti,min,resp,chiavi}; frase = che cosa succede. */
function foCella(k,v,attr,chi,frase,dis=''){return `<div class="s449-fo">${CAMPI.map(([f,s,l])=>`<label title="${esc(l)}"><input type="text" inputmode="numeric" ${attr(f)} value="${v&&v[f]?esc(v[f]):''}" placeholder="—" ${dis} aria-label="${esc(F().LABEL[k]+' '+chi+' '+l)}"> ${esc(s)}</label>`).join('')}</div><small class="s449-frase">${frase}</small>`;}
/** Le due celle di una data: finestra vera (si sposta con l’orario del giorno) e ritorno al solito. */
function foData(D,date,g,ap,dis){if(!F())return '<td></td><td></td>';const r=F().forDate(D,date);let W=[];try{W=F().windows(D).filter(w=>w.g===g);}catch(_){}
 return ['pre','post'].map(k=>{if(!ap)return '<td class="u-muted">—</td>';const v=r[k],w=W.find(x=>x.tipo===k),m=F().incompleta(v.minuti||v.min?v:null);
  const fr=m?`<span class="u-chip warn">${esc(m)}: così non vale</span>`:w?`${w.da}–${w.a}: ${esc(F().testo(w))}`:'nessuno';
  return `<td data-draft="fod-${k}-${date}">${foCella(k,v,f=>`data-fod="${k}|${date}|${f}"`,DL[g]+' '+date,fr+(v.src==='D'&&!dis?` <button type="button" class="ds-btn link" data-fod-solito="${k}|${date}">come al solito</button>`:''),dis)}</td>`;}).join('');}
function cambiaFo(t){const [k,date]=t.dataset.fod.split('|'),L=[...t.closest('td').querySelectorAll('[data-fod]')],v=Object.fromEntries(L.map(i=>[i.dataset.fod.split('|')[2],i.value.trim()]));
 const er=m=>{const e=t.closest('.s101-card')?.querySelector('[data-s101-operr]');if(e)e.textContent=m;};
 try{F().norm(v,F().LABEL[k]);}catch(x){t.setAttribute('aria-invalid','true');er(x.message);return;}
 L.forEach(i=>i.removeAttribute('aria-invalid'));U.draftDone(`fod-${k}-${date}`);er('');U.commit(D=>scriviFo(D,date,k,v));}
/** Un solo lato per volta: l’altro resta com’è. v null = come al solito. Uguale alla base = nessuna eccezione. */
function scriviFo(D,date,k,v){const X=F(),altro=k==='pre'?'post':'pre',ora=X.dateOverride(D,date,altro),g=DAYS[(new Date(date+'T00:00:00Z').getUTCDay()+6)%7];
 const n=v?X.norm(v)||{minuti:0,min:0}:null,b=X.general(D.scheduler_cfg,g,k)||{minuti:0,min:0},eq=n&&['minuti','min','resp','chiavi'].every(f=>(n[f]||0)===(b[f]||0));
 X.setDate(D,date,{...(ora!==undefined?{[altro]:ora}:{}),...(n&&!eq?{[k]:n}:{})});}

// ───────── passo 1 ─────────
function giorni(c,D){if(!D?.week_start)return '<div class="u-page"><p class="u-note">Scegli una settimana.</p></div>';const dis=chiusa(D)?'disabled':'',X=S1();
 // D-438: cambiato l’orario qui, i turni fissi si adattano da soli (dopo il disegno, mai durante)
 if(!dis)try{if(root.__GOPV_READY__&&root.GOPVFissi?.plan(D).ops.length)setTimeout(()=>root.GOPVFissi.ensure(),0);}catch(_){}
 return `<div class="u-page s449">${barra(D,'giorni')}${U.head({title:'Giorni e orari',sub:`${esc(U.weekLabel(D))} · quello che cambi qui vale solo per questa settimana`,actions:`<button type="button" class="ds-btn sec" ${U.go('gopvOpenRules',['orari'])}>Orari di sempre →</button>`})}${blocco(D)}
 <div class="s101-card" data-s101="apertura">${X.openHtml(D,X.specialDays(D),dis)}
 <p class="u-note">L’ingresso anticipato e l’uscita dopo seguono l’orario del giorno. A negozio chiuso conta chiunque, anche chi fa magazzino: i reparti non si guardano. Le giornate con più ingressi del solito si impostano nel <button type="button" class="ds-btn link" ${U.go('gopvOpenCalendar',[{view:'mese',tab:'orari'}])}>Calendario annuale →</button></p></div>
 ${X.fissiHtml(D,dis)}${piede('giorni')}</div>`;}

// ───────── passo 2: chi manca (in cima ai lavori) ─────────
function assenzeHtml(D){let M=null;try{M=root.GOPVWeek?.model?root.GOPVWeek.model(D):null;}catch(_){}const L=M?M.people.filter(p=>p.absDays>0):[];
 return `<div class="s101-card" data-s449="assenze"><h2>Chi manca</h2>${L.length?`<table class="u-tab s449-ass"><tbody>${L.map(p=>`<tr><th scope="row">${esc(p.name)}</th><td>${DAYS.filter(g=>['abs','mix'].includes(p.days[g].kind)).map(g=>`${DL[g]} ${esc(String(p.days[g].text||'').toLowerCase())}`).join(' · ')}</td></tr>`).join('')}</tbody></table>`:'<p class="u-note">Nessuna assenza registrata.</p>'}
 <button type="button" class="ds-btn sec" ${U.go('v68ShowPeople',['ferie'])}>Ferie e assenze →</button></div>`;}

// ───────── passo 3 ─────────
let cov={sig:null,r:null};
/** «Le ore bastano?» sullo stesso file che andrebbe a Colab; rifatto solo se i dati cambiano. */
function bastano(D){const PR=root.GOPV94Prepare,FE=root.GOPV92Feasibility;if(!PR?.compute||!FE?.groupCoverage)return null;const sig=PR.dataSig(D);if(cov.sig===sig)return cov.r;
 let r=null;try{const pl=PR.compute().payload;if(pl)r={min:FE.groupCoverage(pl).reparti,des:FE.groupCoverage(pl,{vorrei:true}).reparti,tot:FE.minimiECurva(pl)};}catch(e){console.error('copertura449',e);}
 cov={sig,r};return r;}
function esito(D){const r=bastano(D);if(!r)return {k:'dati'};const by=Object.fromEntries(r.des.map(x=>[x.reparto,x]));
 const no=r.min.filter(x=>x.ore_coperte_max+0.01<x.ore_regola).concat(r.des.filter(x=>x.con_quote&&x.ore_coperte_max+0.01<x.ore_regola).map(x=>({...x,vorrei:true})));
 const somma=(L,k)=>L.reduce((t,x)=>t+x[k],0);
 const t=r.tot||{},stretti=t.mancano>0&&t.insieme>t.curva;
 return {k:no.length?'no':r.min.some(x=>x.ore_mancanti>0)?'parte':stretti?'curva':'si',tot:t,stretti,no,min:somma(r.min,'ore_richieste'),minOk:somma(r.min,'ore_coperte_max'),des:somma(r.des,'ore_richieste'),desOk:somma(r.des,'ore_coperte_max'),righe:r.min,by};}
function esitoHtml(D){const e=esito(D),T={
  dati:['warn','Mancano dei dati','Il controllo delle ore si fa quando la settimana è completa: vedi «Crea l’orario».'],
  no:['bad','Le ore non bastano',''],parte:['warn','I minimi non si coprono tutti',''],curva:['warn','I minimi tolgono persone alle ore di punta',''],si:['ok','Si può fare','']}[e.k];
 const rep=x=>`<li><b>${esc(x.reparto)}</b>: ${x.vorrei?'il «vorrei»':'il minimo'} chiede almeno ${H(x.ore_regola)}, al massimo se ne coprono ${H(x.ore_coperte_max)}</li>`;
 const d=e.k==='no'?`I minimi chiedono ${H(e.min)}, al massimo se ne coprono ${H(e.minOk)}.<ul>${e.no.map(rep).join('')}</ul>Abbassa le persone, lascia scendere la percentuale o trova altre ore.`:e.k==='parte'?`I minimi fissi ci stanno. Quelli che possono scendere no: ${e.righe.filter(x=>x.ore_mancanti>0).map(x=>`${esc(x.reparto)} al massimo ${x.perc_max}%`).join(', ')}.`
  :e.k==='curva'?'I minimi ci stanno tutti.'
  :e.k==='si'?`I minimi chiedono ${H(e.min)} e ci stanno tutti. Dei «vorrei» (${H(e.des)}) si può arrivare al massimo a ${H(e.desOk)}.`:T[2];
 return `<div class="u-alert ${T[0]} s449-esito" data-s449-esito="${e.k}" role="status"><b>${T[1]}</b><div>${d}${e.stretti?` Minimi fissi e curva degli ingressi insieme chiedono ${H(e.tot.insieme)}, le persone ne hanno ${H(e.tot.ore)}: nelle ore di punta ne mancheranno almeno ${H(e.tot.mancano)}. Per recuperarle abbassa un minimo o mettilo «se possibile».`:''}</div>${e.k==='dati'?'':'<small>È il massimo teorico con contratti, assenze, riposi e reparti di ognuno: il calcolo può restare un po’ sotto.</small>'}</div>`;}
const TIPI=[['FERIALI','Lun–Ven'],['SAB','Sabato'],['DOM','Domenica'],['FESTIVI','Festivi']];
const conFesta=D=>{const N=root.GOPVFestivi;return !!N&&DAYS.some((g,i)=>N.nome(add(D.week_start,i),D));};
const usati=D=>(D.gruppi_presidio||[]).map((g,i)=>({g,i,p:g.presidio_v95})).filter(x=>x.p&&x.p.pianificato&&x.p.attivo);
const stesso=(a,b)=>!!a&&!!b&&a.min===b.min&&a.des===b.des&&P().regolaMin(a)===P().regolaMin(b)&&P().regolaDes(a)===P().regolaDes(b)&&a.dal===b.dal&&a.al===b.al;
/** Tutti i reparti, una riga per fascia: si scrive subito, vale solo per questa settimana (presidio_v95.settimane). */
function repartiHtml(c,D,dis){const X=P(),ws=D.week_start,L=usati(D),t=c.r95tab,reg=n=>n===100?'fisso':n?n+'%':'se possibile';if(!L.length)return '<p class="u-note">Nessun reparto da coprire.</p>';
 const giorno=c.r95day,open=RU().openOf(D,c),righe=L.map(({g,i,p})=>{const w=X.perSettimana(p,ws),leg=(q,b)=>t==='FERIALI'?(giorno&&q.giorni?.[giorno])||q.fasce.FERIALI||[]:Array.isArray(q.fasce[t])?q.fasce[t]:b,fs=leg(w,null),base=leg(p,[]);
  if(!fs)return `<tr><th scope="row">${esc(g.nome)}</th><td colspan="4" class="u-muted">come ${w.fasce.FESTIVI==='DOM'?'la domenica':w.fasce.FESTIVI==='GIORNO'?'il giorno della settimana':'negozio chiuso'}</td></tr>`;
  // le fasce si scrivono qui (31/12): stesso dato della scheda del reparto, solo per questa settimana
  const base1=base||[],ug=fs.length===base1.length&&fs.every((x,k)=>stesso(x,base1[k])),propri=t==='FERIALI'?DAYS.slice(0,5).filter(d=>w.giorni?.[d]):[],n=Math.max(1,fs.length);
  const piu=dis?'':`<button type="button" class="ds-btn link" data-u="r95addf" data-k="${i}" aria-label="Aggiungi fascia, ${esc(g.nome)}">+ fascia</button>`;
  const nome=`<th scope="row" rowspan="${n}">${esc(g.nome)}<div class="s449-az">${piu}${t==='FERIALI'?`<button type="button" class="ds-btn link" data-reparto449="${esc(g.nome)}" title="Fasce diverse in un solo giorno">giorno per giorno</button>`:''}</div>${propri.length?`<small class="s449-frase">${propri.map(d=>DL[d]).join(', ')}: fasce proprie, qui non cambiano</small>`:''}</th>`;
  const solito=ug?'':`<td class="u-muted" rowspan="${n}">di solito ${base1.length?base1.map(b=>`${esc((b.dal||'apertura')+'–'+(b.al||'chiusura'))}: ${b.min} (${reg(X.regolaMin(b))})${b.des>b.min?` e ${b.des} (${reg(X.regolaDes(b))})`:''}`).join('<br>'):'niente'}</td>`,vuota=`<td rowspan="${n}"></td>`;
  if(!fs.length)return `<tr class="${ug?'':'diff'}">${nome}<td colspan="3" class="u-muted">nessuna fascia: non richiesto</td>${solito||vuota}</tr>`;
  return fs.map((x,k)=>{let cel=`<td class="s449-ore">${RU().timeSel(i,k,'dal',x.dal,open,g.nome)}–${RU().timeSel(i,k,'al',x.al,open,g.nome)}${dis?'':` <button type="button" class="ds-btn link" data-u="r95delf" data-k="${i}|${k}" title="Togli fascia" aria-label="Togli fascia ${k+1}, ${esc(g.nome)}">✕</button>`}</td>`+RU().cella(i,k,x,'min',g.nome)+RU().cella(i,k,x,'des',g.nome);if(dis)cel=cel.replace(/<(input|select)/g,'<$1 disabled');
   return `<tr data-key="${i}|${k}" class="${ug?'':'diff'}">${k?'':nome}${cel}${k?'':solito||vuota}</tr>`;}).join('');}).join('');
 const mod=L.some(x=>x.p.settimane?.[ws]);
 return `<div class="r95-tabs" role="tablist">${TIPI.filter(([k])=>k!=='FESTIVI'||conFesta(D)||t===k).map(([k,l])=>`<button type="button" role="tab" data-u="r95tab" data-k="${k}" class="${t===k?'on':''}" aria-selected="${t===k}">${l}</button>`).join('')}</div>
 <table class="u-tab s449-rep"><thead><tr><th>Reparto</th><th>Quando</th><th>Minimo</th><th>Vorrei</th><th></th></tr></thead><tbody>${righe}</tbody></table>
 <div class="u-err" data-err="r95" role="alert"></div>
 <p class="u-note">${RU().AIUTO}</p>${mod&&!dis?'<button type="button" class="ds-btn sec" data-u="base449">Torna ai valori di sempre</button>':'<p class="u-note">Valori di sempre. Se cambi orari o persone, vale solo per questa settimana; quelli di sempre si cambiano in «Reparti».</p>'}`;}
/** Persone per ora nel giorno scelto (obiettivo della curva) e come si dividerebbero tra i reparti nell’ora di punta. */
function giornoHtml(c,D){let m=null;try{m=root.GOPV100Curve.compute(D);}catch(_){return '';}const pg=m.summary.per_giorno||{},ap=DAYS.filter(g=>pg[g]?.aperto);if(!ap.length)return '';
 if(!ap.includes(c.g449))c.g449=ap.reduce((a,b)=>(pg[b].obiettivo||0)>(pg[a].obiettivo||0)?b:a,ap[0]);const g=c.g449,R=m.rows.filter(r=>r.day===g),val=r=>+(r.sent??r.auto??r.minimum)||0,mx=Math.max(1,...R.map(val));if(!R.length)return '';
 const tot=ap.reduce((t,x)=>t+(pg[x].obiettivo||0),0);const pk=R.reduce((a,b)=>val(b)>val(a)?b:a,R[0]),t0=(([h,q])=>h*60+q)(pk.from.split(':').map(Number));
 let op=null;try{const o=root.GOPVOpening.effective(D,g);op=[P().tm(o.a),o.b==='24:00'?1440:P().tm(o.b)];}catch(_){}
 const q=op?usati(D).filter(x=>x.p.conta_commerciale!==false&&P().modeOf(x.g,P().generalMode(D,x.g))!=='off').map(x=>({n:x.g.nome,cassa:P().eCassa(x.g),...P().reqAt(x.g,g,t0,op,D.week_start,null,D)})).filter(x=>x.min||x.des):[];
 const parti=P().riparto(val(pk),Object.fromEntries(q.map(x=>[x.n,x]))),tx=q.map(x=>`${esc(x.n)} ${parti[x.n]||0}`).join(' · ');
 return `<div class="s101-card" data-s449="curva"><h2>Persone in vendita per ora</h2><div class="u-seg" role="tablist">${ap.map(x=>`<button type="button" role="tab" data-u="g449" data-k="${x}" class="${x===g?'on':''}" aria-selected="${x===g}">${DL[x]} <small>${H(pg[x].obiettivo||0)}${tot?` · ${Math.round((pg[x].obiettivo||0)/tot*100)}%`:''}</small></button>`).join('')}</div>
 <div class="s449-bar" role="img" aria-label="Persone per ora ${DL[g]}">${R.map(r=>`<div><b>${val(r)}</b><i style="height:${Math.round(val(r)/mx*90)+4}px"></i><span>${esc(r.from.slice(0,2))}</span></div>`).join('')}</div>
 ${tx?`<p>Ora di punta, alle ${esc(pk.from)} con ${val(pk)} persone, si dividerebbero così: ${tx}.</p>`:''}<p class="u-note">Previsione: il budget decide le ore di ogni giorno, gli ingressi in quali ore metterle, i minimi e i «vorrei» in quali reparti.</p></div>`;}
function copertura(c,D){if(!D?.week_start)return '<div class="u-page"><p class="u-note">Scegli una settimana.</p></div>';P().ensureAll(D);RU().css();c.r95wk=true;c.r95tab=c.r95tab||'FERIALI';c.r95day=c.r95day||'';
 const dis=chiusa(D)?'disabled':'';let M=null;try{M=root.GOPVWeek?.model(D);}catch(_){}
 return `<div class="u-page s449">${barra(D,'ore')}${U.head({title:'Ore e copertura',sub:`${esc(U.weekLabel(D))} · dal budget alle ore, dalle ore alle persone in ogni reparto`,actions:`<button type="button" class="ds-btn sec" ${U.go('gopvShowReparti')}>Reparti di sempre →</button>`})}${blocco(D)}
 ${notaMinimi(D)}${root.GOPVCopertura441?.prepHtml(D,dis)||''}${esitoHtml(D)}
 <div class="s101-card" data-s449="reparti"><h2>Persone per reparto <small class="u-muted">solo per questa settimana</small></h2>${repartiHtml(c,D,dis)}</div>
 ${S1().ripHtml(D,dis)}${giornoHtml(c,D)}
 <div class="s101-card" data-s449="budget"><h2>Budget e produttività</h2>${S1().budgetHtml(D,M)}</div>${piede('ore')}</div>`;}

// ───────── minimi dei reparti spenti (regola generale) ─────────
/** Marco 29/12: «il minimo presidio dei reparti ci deve essere sempre». Chi li aveva spenti li ritrova accesi ma «se possibile»
 *  (il calcolo divide le persone tra i reparti senza bloccarsi); con un clic tornano fissi com’erano scritti. Una volta sola. */
function accendiMinimi(D){const c=D?.scheduler_cfg;if(!c||c._minimi_v449)return false;const v=c.rules_v61?.vincoli;if(String(v?.presidio_min_reparto||'').toLowerCase()!=='off'){c._minimi_v449={reparti:[]};return false;}// già accesi: chi li spegne da qui in poi li trova spenti
 P().ensureAll(D);const fatti=[];for(const g of D.gruppi_presidio||[]){const p=g.presidio_v95;if(!p||P().eCassa(g))continue;let n=0;for(const L of fasce(p))for(const f of L)if(f.obl>0){f.obl_prima=f.obl;f.obl=0;n++;}
  if(p.attivo&&p.pianificato&&fasce(p).some(L=>L.some(f=>f.min>0)))fatti.push(g.nome);}
 v.presidio_min_reparto='hard';c._minimi_v449={reparti:fatti};return true;}
const fasce=p=>[...Object.values(p.fasce||{}).filter(Array.isArray),...Object.values(p.giorni||{})];
function notaMinimi(D){const m=D.scheduler_cfg?._minimi_v449;if(!m||m.visto||!m.reparti?.length)return '';
 return `<div class="u-alert warn" data-s449="minimi"><b>I minimi dei reparti erano spenti: ora sono accesi, «se possibile».</b><div>Il calcolo divide le persone in modo da avere sempre qualcuno in ${m.reparti.map(esc).join(', ')}, senza toglierle alle ore di punta. Controlla i numeri qui sotto.</div>
 <button type="button" class="ds-btn sec" data-u="min449" data-k="fissi">Rendili fissi</button> <button type="button" class="ds-btn link" data-u="min449" data-k="ok">Va bene così</button></div>`;}
function minimi(D,k){const c=D.scheduler_cfg;for(const g of D.gruppi_presidio||[]){const p=g.presidio_v95;if(!p)continue;for(const L of [...fasce(p),...Object.values(p.settimane||{}).flatMap(fasce)])for(const f of L){if(k==='fissi'&&f.obl_prima>0&&!f.mp)f.obl=Math.min(f.min,f.obl_prima);delete f.obl_prima;}}
 c._minimi_v449.visto=true;}

// ───────── schermate ─────────
const base=D=>[D.week_start,D.week_status_by_week?.[D.week_start],D.passi_v449,D.scheduler_cfg,D.calendario_v330,D.produttivita,D.gruppi_presidio,D.ferie_annuali,D.turni_db,D.attivita_v100];
U.screen({id:'giorni449',title:'Giorni e orari',panels:['giorni449'],render:giorni,action(){},sig:D=>JSON.stringify([base(D),D.turni_fissi_v438,D.entries])});
U.screen({id:'cop449',title:'Ore e copertura',panels:['cop449'],render:copertura,
 bind(box){if(box.__s449)return;box.__s449=true;box.addEventListener('change',e=>{RU()?.onChange(e,box,U.ctxFor({id:'cop449'}));});box.addEventListener('click',e=>{if(e.target.closest?.('[data-c441-on]'))U.commit(D=>root.GOPVCopertura441.accendi(D));});},
 action(a,b,e,c){if(a==='g449'){c.g449=b.dataset.k;U.rerender();return;}
  if(a==='base449'){U.commit(D=>{for(const g of D.gruppi_presidio||[])P().tornaBase(g.presidio_v95,D.week_start);});return;}
  if(a==='min449'){U.commit(D=>minimi(D,b.dataset.k));return;}
  RU()?.action(a,b,c);},
 sig:(D,c)=>JSON.stringify([base(D),D.ripartizione_v388,c.r95tab,c.g449,D.entries,D.dayforce100])});
function mostra(id){let p=document.getElementById('p-'+id);const host=document.getElementById('panels');if(!p){p=document.createElement('div');p.id='p-'+id;p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;}
root.gopvShowGiorni=()=>mostra('giorni449');root.gopvShowCopertura=()=>mostra('cop449');
if(typeof root.switchTab==='function'){const prev=root.switchTab;root.switchTab=function(id){if(id==='giorni449'||id==='cop449')return mostra(id);return prev.apply(this,arguments);};}
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{if(e.target?.dataset?.fod)cambiaFo(e.target);});
 document.addEventListener('click',e=>{const q=s=>e.target.closest?.(s);let b=q('[data-fod-solito]');if(b){const [k,d]=b.dataset.fodSolito.split('|');U.draftDone(`fod-${k}-${d}`);U.commit(D=>scriviFo(D,d,k,null));return;}
  b=q('[data-s449-avanti]');if(b){const n=+b.dataset.s449Avanti;if(fatti(U.state())<n)U.commit(D=>{(D.passi_v449=D.passi_v449||{})[D.week_start]=n;});root[PASSI[n][2]]?.();return;}
  b=q('[data-reparto449]');if(b){root.gopvOpenReparto?.(b.dataset.reparto449,{settimana:true});}});
 const css=document.createElement('style');css.textContent=`.s449-piede{display:flex;justify-content:space-between;margin:14px 0 6px}.s449-fo{display:flex;gap:6px;white-space:nowrap}.s449-fo label{font-size:12px;color:var(--ds-muted)}.s449-fo input{width:34px;text-align:right;color:var(--ds-ink)}.s449-frase{display:block;margin-top:2px;color:var(--ds-muted)}
.s449-ass th{text-align:left;font-weight:600;width:220px}.s449-rep th[scope=row]{text-align:left;vertical-align:top}.s449-ore{white-space:nowrap}.s449-az{display:flex;gap:10px;font-weight:400;font-size:12px}.s449-az .ds-btn,.s449-ore .ds-btn{padding:2px 0;min-height:0}.s449-az .ds-btn{font-size:12px}.s449-rep select{max-width:150px}@media(min-width:1300px){.s449-rep .r449-c{white-space:nowrap}}.s449 h2 small{font-weight:400}.s449-rep tr.diff td{background:#fff8e6}.s449-esito ul{margin:4px 0 4px 18px;padding:0}.s449-esito small{color:var(--ds-muted)}
.s449-bar{display:flex;align-items:flex-end;gap:6px;height:130px;margin:10px 0 8px;max-width:760px}.s449-bar>div{flex:1;text-align:center;font-size:12px;display:flex;flex-direction:column;justify-content:flex-end}.s449-bar i{display:block;background:var(--ds-acc);border-radius:3px 3px 0 0}.s449-bar span{color:var(--ds-muted);margin-top:2px}
.s449 .s101-opens{max-width:none}`;document.head.append(css);}
root.GOPVSettimana449={PASSI,fatti,piede,foCella,foData,scriviFo,assenzeHtml,esito,accendiMinimi,minimi,notaMinimi,bastano};
})(typeof window!=='undefined'?window:globalThis);
