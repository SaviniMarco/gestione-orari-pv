/* D-414 (secondo calcolo vero 23/12: copriva meno del primo e nessuno lo diceva) — Prima di applicare un risultato di Colab lo si
 * confronta con l'orario già in griglia, sulle stesse persone e sugli stessi obiettivi per fascia:
 *  copertura  quota dell'obiettivo per fascia coperta (GOPV100Curve, stessi numeri della pagina Budget e produttività)
 *  minimo     ore-persona sotto il presidio minimo obbligatorio, negozio e reparti con la regola attiva (GOPVWeekAudit)
 *  lunghe     giornate con una pausa oltre un'ora (non è un motivo di avviso: è l'altro lato della scelta)
 * Se il nuovo copre meno lo dice nella finestra di scelta. Non applica e non impedisce niente: decide il direttore.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],TK=['e1','u1','e2','u2','e3','u3','e4','u4'];
const req=(k,f)=>root[k]||(typeof require==='function'?require(f):null);
const time=v=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||'').trim());return m?(+m[1])*60+(+m[2]):null;};
/** La griglia come sarebbe dopo l'importazione: restano bloccati e assenze, il resto è il risultato (nomi già ripristinati). */
function simulate(D,sol){const C=req('GOPVCancella','./cancella406.js'),out={};
 for(const g of DAYS){const rows=(D.entries?.[g]||[]).filter(r=>r?.dipendente),keep=new Map();
  for(const r of rows)if(['assenza','bloccato'].includes(C.classify(D,r)))keep.set(r.dipendente,r);
  const L=[...keep.values()];for(const s of sol?.turni?.[g]||[]){if(!s?.nome||keep.has(s.nome)||s.causale||!(s.e1||s.e2))continue;
   const r={dipendente:s.nome,dept:D.turni_db?.[s.nome]?.gruppo_presidio||s.gruppo||'',causale:'',solver_mode:'auto',generated_by_solver:true,reparti_assegnati:s.reparti_assegnati||[]};
   for(const k of TK)r[k]=s[k]||'';if(s.attivita?.length)r.attivita=s.attivita;L.push(r);}
  out[g]=L;}
 return Object.assign({},D,{entries:out});}
function measure(D,rows,ok){let copertura=null,minimo=0,ore=0;
 if(rows?.length){const C=root.GOPV100Curve,need=rows.reduce((t,r)=>t+r.sent*r.duration,0);
  if(need>0)copertura=rows.reduce((t,r)=>t+Math.min(r.sent,C.plannedAt(D,r.day,time(r.from),time(r.to),ok))*r.duration,0)/need*100;}
 const A=req('GOPVWeekAudit','./week-audit83.js').forState(D);
 for(const g of DAYS){const c=A.coverage(g);for(const s of c?.slots||[]){minimo+=Math.max(0,s.required-s.have)*c.gran/60;for(const v of Object.values(s.groups||{}))minimo+=Math.max(0,(v.obbligatorie??v.required)-v.have)*c.gran/60;}}
 for(const g of DAYS)for(const r of D.entries?.[g]||[])if(r?.dipendente)for(const i of [1,2,3,4]){const a=time(r['e'+i]),b=time(r['u'+i]);if(a!=null&&b>a)ore+=(b-a)/60;}
 let lunghe=0;for(const g of DAYS)for(const r of D.entries?.[g]||[]){if(!r?.dipendente||r.causale)continue;const s=[1,2,3,4].map(i=>[time(r['e'+i]),time(r['u'+i])]).filter(x=>x[0]!=null&&x[1]>x[0]).sort((a,b)=>a[0]-b[0]);if(s.some((x,i)=>i&&x[0]-s[i-1][1]>60))lunghe++;}
 return {copertura,minimo:Math.round(minimo*100)/100,ore,lunghe};}
/** {prima,dopo,peggio,motivi} oppure null se in griglia non c'è un orario da confrontare (nessun turno calcolato o scritto a mano). */
function compare(D,sol){const n=req('GOPVCancella','./cancella406.js').count(D);if(n.colab+n.mano<1||!sol?.turni)return null;
 let rows=null,ok=()=>true;try{const C=root.GOPV100Curve;if(C&&root._prod85Slots){rows=C.compute(D).rows;const curve=C.curvePeople(D);ok=x=>curve(x)&&(typeof root._isDipPresidioAttivo!=='function'||root._isDipPresidioAttivo(x));}}catch(_){rows=null;}
 const prima=measure(D,rows,ok),dopo=measure(simulate(D,sol),rows,ok);
 // Un orario appena iniziato a mano non è un termine di paragone: servono almeno i tre quarti delle ore del risultato.
 if(prima.ore<dopo.ore*0.75)return {prima,dopo,peggio:false,incompleto:true,motivi:[]};
 const f=v=>v.toLocaleString('it-IT',{maximumFractionDigits:1}),h=v=>req('GOPVHours','./hours.js').fmtIt(v),motivi=[];
 if(prima.copertura!=null&&dopo.copertura!=null&&dopo.copertura<prima.copertura-1)motivi.push(`${f(prima.copertura-dopo.copertura)} punti in meno sull’obiettivo per fascia`);
 if(dopo.minimo>prima.minimo+0.5)motivi.push(`${h(dopo.minimo)} ore sotto il presidio minimo invece di ${h(prima.minimo)}`);
 const compenso=dopo.lunghe<prima.lunghe?`le giornate con una pausa oltre un’ora sono ${dopo.lunghe} invece di ${prima.lunghe}`:'';
 return {prima,dopo,peggio:motivi.length>0,motivi,compenso};}
function text(c,k){return `${k?'La soluzione '+k:'Il nuovo calcolo'} copre meno dell’orario che hai in griglia: ${c.motivi.join('; ')}.${c.compenso?` In compenso ${c.compenso}.`:''}`;}
/** D-418: da dove è partito il calcolo, letto dal risultato (il motore lo misura; i risultati vecchi non lo dicono). */
function ripartenza(sol,nomi={}){const r=sol?.ottimizzazione_v91?.ripartenza_v418;if(!r||!r.turni_in_griglia)return '';
 if(!r.riuscita)return `Il calcolo non è riuscito a ripartire dai ${r.turni_in_griglia} turni che erano in griglia: ha cercato un orario nuovo.`;
 const via=(r.cambiati||[]).map(x=>`${nomi[x.nome]||x.nome} ${String(x.giorno||'').toLowerCase()}`),n=via.length;
 return `Il calcolo è ripartito dal tuo orario: ${r.turni_tenuti} turni su ${r.turni_in_griglia} erano ancora validi.${n?` ${n===1?'Non lo era':'Non lo erano'}: ${via.slice(0,8).join(', ')}${n>8?` e altri ${n-8}`:''}.`:''} Poi li ha migliorati dove poteva.`;}
/** D-446: quanto manca alla copertura massima, letto dal risultato (i risultati vecchi non lo dicono). */
function massimo(sol){const m=sol?.ottimizzazione_v91?.massimo_v446;if(!m||!(m.ore_obiettivo>0))return '';const h=v=>req('GOPVHours','./hours.js').fmtIt(v);
 if(!(m.ore_mancanti>0))return 'Copertura al massimo: in ogni fascia ci sono almeno le persone richieste.';
 if(m.dimostrato)return `Copertura al massimo possibile con le tue regole: mancano ${h(m.ore_mancanti)} ore su ${h(m.ore_obiettivo)} e il calcolo ha dimostrato che non si può fare meglio.`;
 return `Alla copertura piena mancano ${h(m.ore_mancanti)} ore su ${h(m.ore_obiettivo)}: è il massimo che si può ancora recuperare. Il calcolo non ha dimostrato che ci si riesca. Per provarci, crea un nuovo file con questo orario in griglia: riparte da qui.`;}
function restored(raw,sol){const P=root.GOPV84Privacy;return P?.restore?P.restore({turni:sol.turni},root.GOPV96Runs?root.GOPV96Runs.identityMap(raw):{}):sol;}
/** Avviso per la finestra «Scegli soluzione»: '' se il nuovo non è peggiore o non c'è niente da confrontare. */
function html(raw,D){const L=[];for(const [k,s] of Object.entries(raw?.soluzioni||{})){if(!s?.turni)continue;let c=null;try{c=compare(D,restored(raw,s));}catch(e){console.error('confronto prima di importare',e);}if(c?.peggio)L.push(text(c,k));}
 const e=root.GOPVUI?.esc||(x=>x);let nomi={};try{nomi=root.GOPV96Runs?.identityMap(raw)||{};}catch(_){}
 const da=ripartenza(raw?.soluzioni?.A,nomi),mx=massimo(raw?.soluzioni?.A),info=(mx?`<div data-c446 class="sol-info">${e(mx)}</div>`:'')+(da?`<div data-c418 class="sol-info">${e(da)}</div>`:'');
 if(!L.length)return info;
 return `<div data-c414="peggio" role="alert" class="sol-peggio"><b>Attenzione: il nuovo orario copre meno di quello in griglia.</b>${L.map(x=>`<div>${e(x)}</div>`).join('')}<div class="u-muted">Se applichi, l’orario in griglia viene sostituito. Con «Annulla» resta com’è. Per migliorarlo crea un nuovo file con questo orario in griglia: il calcolo riparte dai turni ancora validi.</div></div>`+info;}
/** Risultato con una sola soluzione: true (o Promise di true) = si può proseguire. */
function confirmSingle(raw,D){let c=null;try{c=compare(D,restored(raw,raw));}catch(e){console.error('confronto prima di importare',e);}
 if(!c?.peggio)return true;const m='Il nuovo orario copre meno di quello in griglia\n\n'+text(c);
 return root.GOPVDialog?root.GOPVDialog.ask(m,{ok:'Importa comunque',no:'Tieni l’orario in griglia'}):!root.confirm||root.confirm(m);}
const api={simulate,compare,html,confirmSingle,text,ripartenza,massimo};root.GOPVConfronto414=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
