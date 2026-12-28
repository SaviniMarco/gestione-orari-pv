/* D-441, D-442 (Marco 28/12, primo calcolo completo: «correggi tutto e fai in modo che distribuisca bene le coperture»).
 *  - spenti():  reparti con le fasce scritte ma i minimi spenti: il calcolo non guarda se c'è qualcuno (avviso in Prepara,
 *               con il pulsante per accenderli; decide il direttore, nessuna soglia nascosta);
 *  - vuoti():   ore di apertura senza nessuno nel reparto, anche con i minimi spenti (GOPVWeekAudit.deptCoverage, fonte unica);
 *  - giorni():  per ogni giorno, ore-persona sotto e oltre l'obiettivo per fascia;
 *  - domenicaPrima()/lunediDopo(): turni delle settimane vicine, per il riposo tra domenica e lunedì.
 * Solo lettura, salvo il pulsante «Accendi i minimi».
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],LONG={LUN:'lunedì',MAR:'martedì',MER:'mercoledì',GIO:'giovedì',VEN:'venerdì',SAB:'sabato',DOM:'domenica'};
const req=(k,f)=>root[k]||(typeof require==='function'?require(f):null);
const HR=()=>req('GOPVHours','./hours.js'),WA=()=>req('GOPVWeekAudit','./week-audit83.js'),P95=()=>req('GOPV95Presidi','./presidi95.js');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const up=v=>String(v??'').trim().toUpperCase(),h=m=>HR().ore(m/60);
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const cash=g=>!!g?.solo_cassa||up(g?.nome)==='CASSA';
const sala=g=>{const p=g?.presidio_v95;return !!p&&p.pianificato!==false&&p.attivo!==false&&p.conta_commerciale!==false&&!g.escludi;};
const mode=D=>String(D?.scheduler_cfg?.rules_v61?.vincoli?.presidio_min_reparto||'hard').toLowerCase();
/** Reparti di sala con almeno una persona chiesta nelle fasce, ma con i minimi spenti: [{nome, obl, pref}] (massimo tra le fasce). */
function spenti(D){const P=P95();return (D?.gruppi_presidio||[]).filter(g=>!cash(g)&&sala(g)&&(P?P.modeOf(g,mode(D)):mode(D))==='off').map(g=>{const p=g.presidio_v95;
  const L=[...Object.values(p.fasce||{}).filter(Array.isArray).flat(),...Object.values(p.giorni||{}).flat()],mx=k=>L.reduce((t,x)=>Math.max(t,Number(x?.[k])||0),0);
  return {nome:g.nome,obl:mx('obl'),pref:mx('min')};}).filter(x=>x.obl>0||x.pref>0);}
/** Ore senza nessuno, reparto per reparto. Per i reparti accesi ci pensano già le criticità del presidio. */
function vuoti(D,au){au=au||WA().forState(D);const off=new Set(spenti(D).map(x=>up(x.nome)));if(!off.size)return [];const m=new Map();
 for(const g of DAYS){let c=null;try{c=au.deptCoverage(g);}catch(_){}if(!c||!c.total.some(x=>x.have>0))continue;// giorno chiuso o non ancora pianificato
  for(const x of c.groups){if(!off.has(x.name))continue;let cur=null;
   for(const s of x.slots){if(s.have>0||!(s.ruleMin>0)){cur=null;continue;}const r=m.get(x.name)||{nome:x.name,label:x.label,min:0,fasce:[]};m.set(x.name,r);r.min+=c.gran;
    if(cur&&cur.b===s.t)cur.b+=c.gran;else r.fasce.push(cur={g,a:s.t,b:s.t+c.gran});}}}
 return [...m.values()].map(r=>({...r,lunga:r.fasce.reduce((t,x)=>x.b-x.a>t.b-t.a?x:t)})).sort((a,b)=>b.min-a.min);}
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const testoVuoto=r=>`${r.label}: ${h(r.min)} ore della settimana senza nessuno del reparto (la fascia più lunga: ${LONG[r.lunga.g]} ${hm(r.lunga.a)}–${hm(r.lunga.b)}). Minimi dei reparti spenti.`;
/** Per giorno: ore-persona presenti, obiettivo, quanto manca e quanto c'è in più, fascia per fascia. */
function giorni(D,au){// Nel programma: stessi obiettivi della curva mandati a Colab (GOPV100Curve, come il confronto prima di importare).
 const C=root.GOPV100Curve;if(C&&root._prod85Slots)try{const curve=C.curvePeople(D),ok=x=>curve(x)&&(typeof root._isDipPresidioAttivo!=='function'||root._isDipPresidioAttivo(x)),tm=v=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||''));return m?+m[1]*60+ +m[2]:null;},by={};
  for(const r of C.compute(D).rows||[]){if(!(r.sent>0))continue;const q=by[r.day]=by[r.day]||{g:r.day,presenti:0,obiettivo:0,manca:0,oltre:0};
   for(let t=tm(r.from),e=tm(r.to);t<e;t+=15){const n=C.plannedAt(D,r.day,t,Math.min(e,t+15),ok),d=n-r.sent;q.presenti+=n*15;q.obiettivo+=r.sent*15;if(d<0)q.manca-=d*15;else q.oltre+=d*15;}}
  return DAYS.map(g=>by[g]).filter(x=>x&&x.presenti>0);}catch(e){console.error('copertura441 curva',e);return [];}
 au=au||WA().forState(D);const out=[];for(const g of DAYS){let c=null;try{c=au.coverage(g);}catch(_){}if(!c)continue;const S=c.slots.filter(s=>s.target>0);if(!S.length||!c.slots.some(s=>s.have>0))continue;
  const r={g,presenti:0,obiettivo:0,manca:0,oltre:0};for(const s of S){r.presenti+=s.have*c.gran;r.obiettivo+=s.target*c.gran;r.manca+=Math.max(0,s.target-s.have)*c.gran;r.oltre+=Math.max(0,s.have-s.target)*c.gran;}out.push(r);}
 return out;}
/** Una o due frasi per il messaggio dopo l'importazione. '' se non c'è niente da dire. */
function frase(D){const L=[],V=vuoti(D),G=giorni(D);
 if(V.length)L.push('Ore senza nessuno del reparto (minimi spenti): '+V.map(r=>`${r.label} ${h(r.min)}`).join(', ')+'.');
 const a=G.reduce((t,x)=>x.manca>(t?.manca||0)?x:t,null),b=G.reduce((t,x)=>x.oltre>(t?.oltre||0)?x:t,null);
 const M=G.reduce((t,x)=>t+x.manca,0),O=G.reduce((t,x)=>t+x.obiettivo,0);
 if(G.length)L.push(M?`Alla copertura piena mancano ${h(M)} ore su ${h(O)}: è il massimo che si può ancora recuperare.`:'Copertura al massimo: in ogni fascia ci sono almeno le persone richieste dalla curva.');// D-446
 if(a&&b&&a.g!==b.g)L.push(`Rispetto alla curva, il giorno in cui manca di più è ${LONG[a.g]} (${h(a.manca)} ore), quello con più ore oltre è ${LONG[b.g]} (${h(b.oltre)}).`);
 return L.join('\n');}

// ---------- settimane vicine ----------
function righe(D,w,g){return D?.week_archive?.[w]?.entries?.[g]||D?.storico_turni?.[w]?.[g]||D?.storico_turni_draft?.[w]?.[g]||[];}
function estremi(D,w,g,fine){const out={};if(!w)return out;for(const r of righe(D,w,g)){const n=r?.dipendente||r?.nome;if(!n||r.causale)continue;const s=HR().segments(r);if(s.length)out[n]=fine?Math.max(...s.map(x=>x.to)):Math.min(...s.map(x=>x.from));}return out;}
/** {persona: minuto di uscita della domenica prima della settimana aperta} */
const domenicaPrima=D=>D?.week_start?estremi(D,add(D.week_start,-7),'DOM',true):{};
/** {persona: minuto di entrata del lunedì dopo la settimana aperta} */
const lunediDopo=D=>D?.week_start?estremi(D,add(D.week_start,7),'LUN',false):{};
/** Per il file di Colab: senza chi ha un lunedì bloccato a mano che non rispetta il riposo (decisione del direttore: lo dice il
 *  controllo dell'orario; dentro il calcolo renderebbe impossibile tutta la settimana). */
function perColab(D,bloccati,riposo){const out=domenicaPrima(D);for(const r of bloccati||[]){const n=r?.nome;if(out[n]==null)continue;const s=HR().segments(r);if(s.length&&1440-out[n]+Math.min(...s.map(x=>x.from))<riposo)delete out[n];}return out;}

// ---------- pagine ----------
/** Prepara la settimana: prima del calcolo. */
function prepHtml(D,locked){const L=spenti(D);if(!L.length)return '';
 return `<div class="p94-notice c441" data-c441="spenti" role="note"><b>I minimi dei reparti sono spenti.</b> Il calcolo segue la curva degli ingressi ma non controlla se in ogni reparto c’è qualcuno: può restare vuoto per ore.
 <div style="margin:6px 0">Accendendoli chiede, nelle fasce già scritte: ${L.map(x=>`<button type="button" class="ds-btn link" data-reparto="${esc(x.nome)}" title="Apri il reparto per cambiare fasce e persone">${esc(x.nome)}</button> ${x.obl?`${x.obl} ${x.obl===1?'obbligatoria':'obbligatorie'}`:`${x.pref} ${x.pref===1?'preferibile':'preferibili'}`}`).join(' · ')}. Più persone rendi obbligatorie, meno il calcolo può seguire gli ingressi.</div>
 ${locked?'':'<button type="button" class="ds-btn sec" data-c441-on>Accendi i minimi dei reparti</button>'}</div>`;}
function accendi(D){const c=D.scheduler_cfg=D.scheduler_cfg||{},r=c.rules_v61=c.rules_v61||{};(r.vincoli=r.vincoli||{}).presidio_min_reparto='hard';}
/** Verifica e pubblicazione: dopo il calcolo. */
function verificaHtml(D){let V=[],G=[];try{const au=WA().forState(D);V=vuoti(D,au);G=giorni(D,au);}catch(e){console.error('copertura441',e);return '';}if(!V.length&&!G.length)return '';
 const t=G.reduce((s,x)=>({manca:s.manca+x.manca,oltre:s.oltre+x.oltre,presenti:s.presenti+x.presenti,obiettivo:s.obiettivo+x.obiettivo}),{manca:0,oltre:0,presenti:0,obiettivo:0});
 const row=(n,x,b)=>`<tr${b?' class="tot"':''}><th scope="row">${n}</th><td class="n">${h(x.obiettivo)}</td><td class="n">${h(x.presenti)}</td><td class="n">${x.manca?h(x.manca):'—'}</td><td class="n">${x.oltre?h(x.oltre):'—'}</td></tr>`;
 return `<div class="u-card" data-c441="verifica"><h2>Come sono distribuite le persone</h2>
 ${V.length?`<div class="u-alert warn"><b>Reparti rimasti senza nessuno</b>${V.map(r=>`<div>${esc(r.label)}: ${h(r.min)} ore nella settimana (la più lunga ${LONG[r.lunga.g]} ${hm(r.lunga.a)}–${hm(r.lunga.b)})</div>`).join('')}<div>I minimi dei reparti sono spenti: il calcolo non lo evita. Si accendono da «Prepara la settimana».</div></div>`:''}
 ${G.length?`<table class="u-table"><thead><tr><th>Giorno</th><th class="n">Ore richieste dalla curva</th><th class="n">Ore presenti</th><th class="n">Mancano</th><th class="n">Oltre</th></tr></thead><tbody>${G.map(x=>row(LONG[x.g][0].toUpperCase()+LONG[x.g].slice(1),x)).join('')}${row('Settimana',t,true)}</tbody></table><p class="u-muted">Conto fascia per fascia: nello stesso giorno può mancare qualcuno il pomeriggio e avanzare a mezzogiorno. Se in un giorno manca e in un altro avanza, ricalcola con questo orario in griglia: il calcolo riparte da qui e sposta i turni.</p>`:''}</div>`;}
const api={spenti,vuoti,testoVuoto,giorni,frase,domenicaPrima,lunediDopo,perColab,prepHtml,accendi,verificaHtml};
root.GOPVCopertura441=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
