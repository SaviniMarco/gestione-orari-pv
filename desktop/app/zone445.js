/* D-445 (Marco 28/12: «specificare maggiormente chi è presente nel reparto e se deve gestire più zone contemporaneamente»).
 * Zone seguite insieme: in giorni e fasce scelti dal direttore, chi è in uno dei due reparti ed è abilitato anche all'altro vale
 * per entrambi (minimo e desiderato del reparto). Resta una persona sola per la curva degli ingressi e per il totale del negozio.
 * Regola: {id, a, b, giorni:[...] ([] = tutti), dal, al ('' = apertura/chiusura), persone (quante al massimo valgono per due)}
 * in scheduler_cfg.zone_insieme_v445. Elenco vuoto = nessun effetto. La cassa resta sempre fuori.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],SH=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'];
const up=v=>String(v??'').trim().toUpperCase(),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=v=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||'').trim());return m&&+m[1]<=24&&+m[2]<60?+m[1]*60+ +m[2]:null;};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const cash=g=>!!g?.solo_cassa||up(g?.nome)==='CASSA';
const tutte=D=>Array.isArray(D?.scheduler_cfg?.zone_insieme_v445)?D.scheduler_cfg.zone_insieme_v445:[];
/** Regole utilizzabili, già lette: {a,b,giorni:Set|null,dal,al,n}. gruppi = reparti dello stato o del file per Colab. */
function leggi(L,gruppi){const G=new Map((gruppi||[]).filter(g=>g?.nome&&!g.escludi&&!cash(g)).map(g=>[up(g.nome),g])),out=[];
 for(const r of L||[]){const a=up(r?.a),b=up(r?.b);if(!G.has(a)||!G.has(b)||a===b)continue;const gg=(r.giorni||[]).filter(x=>DAYS.includes(x)),dal=tm(r.dal),al=tm(r.al);
  if(dal!=null&&al!=null&&al<=dal)continue;out.push({a,b,giorni:gg.length&&gg.length<7?new Set(gg):null,dal,al,n:Math.max(1,Math.round(+r.persone||1))});}
 return out;}
const vale=(r,g,sl)=>(!r.giorni||r.giorni.has(g))&&(r.dal==null||sl>=r.dal)&&(r.al==null||sl<r.al);
/** Reparti da cui può arrivare chi segue anche G in quella fascia: [{con,n}]. */
function con(L,G,g,sl){const o=[];for(const r of L)if((r.a===G||r.b===G)&&vale(r,g,sl))o.push({con:r.a===G?r.b:r.a,n:r.n});return o;}
/** Chi, tra le persone di ogni reparto (who = {REPARTO:[nomi]}), segue anche G. serve = quante ne mancano al reparto. */
function anche(L,G,g,sl,who,canCover,serve){const out=[];for(const x of con(L,G,g,sl)){let n=0;for(const p of who[x.con]||[]){if(out.length>=serve||n>=x.n)break;if(out.includes(p)||!canCover(p,G))continue;out.push(p);n++;}}return out;}
/** Controlli di fattibilità: tra i reparti collegati resta solo la richiesta più alta. È un limite minimo sicuro: chi copre quel
 *  reparto può coprire anche gli altri, quindi non si dichiara mai impossibile qualcosa che non lo è. */
function ridotti(L,g,sl,G,minOf){const V=L.filter(r=>vale(r,g,sl));if(!V.length)return minOf(G);const seen=[G];for(let i=0;i<seen.length;i++)for(const r of V){const o=r.a===seen[i]?r.b:r.b===seen[i]?r.a:null;if(o&&!seen.includes(o))seen.push(o);}
 if(seen.length<2)return minOf(G);let best=null,mx=-1;for(const x of seen.sort()){const m=minOf(x);if(m>mx){mx=m;best=x;}}return best===G?mx:0;}
const perColab=D=>tutte(D).filter(r=>leggi([r],D.gruppi_presidio).length).map(r=>({a:up(r.a),b:up(r.b),giorni:(r.giorni||[]).filter(x=>DAYS.includes(x)),dal:r.dal||'',al:r.al||'',persone:Math.max(1,Math.round(+r.persone||1))}));

// ---------- Regole › Reparti ----------
const nomi=D=>(D?.gruppi_presidio||[]).filter(g=>g?.nome&&!cash(g)&&!g.escludi).map(g=>g.nome);
const abil=(D,G)=>new Set(Object.entries(D?.turni_db||{}).filter(([,p])=>!p.cessato&&[p.gruppo_presidio,...(p.reparti_abilitati||[])].map(up).includes(up(G))).map(x=>x[0]));
function riga(D,r,i){const N=nomi(D),sel=k=>`<select data-z445="${i}|${k}" aria-label="${k==='a'?'Primo':'Secondo'} reparto">${(N.some(x=>up(x)===up(r[k]))?'':`<option value="">${r[k]?esc(r[k])+' (non più disponibile)':'Scegli…'}</option>`)+N.map(x=>`<option value="${esc(x)}" ${up(x)===up(r[k])?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
 const A=abil(D,r.a),B=abil(D,r.b),tutti=[...A].filter(x=>B.has(x)),gg=r.giorni||[];let say='';
 if(!r.a||!r.b)say='<span class="bad">Scegli i due reparti.</span>';else if(up(r.a)===up(r.b))say='<span class="bad">I due reparti devono essere diversi.</span>';
 else if(tm(r.dal)!=null&&tm(r.al)!=null&&tm(r.al)<=tm(r.dal))say='<span class="bad">La fine deve essere dopo l’inizio.</span>';
 else say=tutti.length?`<span class="u-muted">Possono farlo le ${tutti.length} persone abilitate a tutti e due i reparti.</span>`:'<span class="bad">Nessuno è abilitato a tutti e due i reparti: la regola non ha effetto.</span>';
 return `<div class="z445" data-key="z445|${esc(r.id)}"><div class="r95-row">${sel('a')}<b>con</b>${sel('b')}
  <label>dalle <input type="text" data-z445="${i}|dal" value="${esc(r.dal||'')}" placeholder="apertura" style="width:78px" aria-label="Dalle"></label><label>alle <input type="text" data-z445="${i}|al" value="${esc(r.al||'')}" placeholder="chiusura" style="width:78px" aria-label="Alle"></label>
  <label title="Quante persone, nella stessa fascia, possono valere per tutti e due i reparti">al massimo <input type="text" inputmode="numeric" class="num" data-z445="${i}|persone" value="${esc(r.persone||1)}" style="width:44px" aria-label="Persone che seguono due zone"> ${(+r.persone||1)===1?'persona':'persone'}</label>
  <button type="button" class="ds-btn link bad" data-u="r95zdel" data-k="${i}">Elimina</button></div>
  <div class="r95-row" role="group" aria-label="Giorni">${DAYS.map((g,k)=>`<label class="u-switch"><input type="checkbox" data-z445="${i}|g|${g}" ${!gg.length||gg.includes(g)?'checked':''}> ${SH[k]}</label>`).join('')}</div>${say}</div>`;}
function html(D){const L=tutte(D);return `<section class="u-card z445c" data-key="z445" data-z445-box><h3>Zone seguite insieme</h3>
 <p class="u-muted" style="margin:4px 0 8px">Quando una persona sola può seguire due reparti: chi è in uno dei due, ed è abilitato anche all’altro, vale per tutti e due. Per gli ingressi e per il totale del negozio resta una persona. La cassa resta fuori. ${L.length?'':'Nessun abbinamento: ogni persona vale per un reparto solo.'}</p>
 ${L.map((r,i)=>riga(D,r,i)).join('')}<div class="u-err" data-err="z445" role="status"></div><button type="button" class="ds-btn sec" data-u="r95zadd">Aggiungi un abbinamento</button></section>`;}
function onChange(t){const k=t.dataset?.z445;if(k==null)return false;const U=root.GOPVUI,[i,f,x]=k.split('|'),box=t.closest('[data-z445-box]'),err=m=>{const e=box?.querySelector('[data-err="z445"]');if(e)e.textContent=m||'';t.toggleAttribute('aria-invalid',!!m);};
 let v=t.value;
 if(f==='g'){const on=[...t.closest('.r95-row').querySelectorAll('input')].filter(e=>e.checked).map(e=>e.dataset.z445.split('|')[2]);if(!on.length){t.checked=true;err('Lascia almeno un giorno, oppure elimina l’abbinamento.');return true;}v=on.length===7?[]:on;}
 else if(f==='dal'||f==='al'){if(v.trim()){const c=root.GOPV95Presidi?.clock(/^\d{1,2}$/.test(v.trim())?v.trim()+':00':v);if(!c){err('Orario non valido: scrivi ad esempio 09:30 (vuoto = '+(f==='dal'?'apertura':'chiusura')+').');return true;}v=c;}else v='';}
 else if(f==='persone'){if(!/^\d{1,2}$/.test(v.trim())||+v<1||+v>10){err('Scrivi un numero tra 1 e 10.');return true;}v=+v;}
 err('');U.commit(D=>{const r=tutte(D)[+i];if(r)r[f==='g'?'giorni':f]=v;});return true;}
function action(a,b){const U=root.GOPVUI;if(a==='r95zadd'){U.commit(D=>{const c=D.scheduler_cfg=D.scheduler_cfg||{};(c.zone_insieme_v445=tutte(D)).push({id:'z'+Date.now().toString(36),a:'',b:'',giorni:[],dal:'',al:'',persone:1});});return true;}
 if(a==='r95zdel'){U.commit(D=>{tutte(D).splice(+b.dataset.k,1);});return true;}return false;}

// ---------- Chi è in ogni reparto, ora per ora ----------
/** dc = GOPVWeekAudit.deptCoverage(giorno). Una riga per tratto in cui non cambia nessuno; in ogni reparto i nomi. */
function chiCe(dc){if(!dc)return [];const G=dc.groups.filter(x=>x.kind!=='escluso'),out=[];const n=G[0]?.slots.length||0;
 for(let i=0;i<n;i++){const celle=G.map(x=>({nomi:x.slots[i].names,anche:x.slots[i].anche||[],st:x.slots[i].have>=x.slots[i].min?'':'bad',zero:!x.slots[i].have&&x.slots[i].ruleMin>0})),k=JSON.stringify(celle),t=G[0].slots[i].t,l=out.at(-1);
  if(l&&l.k===k)l.al=t+dc.gran;else out.push({k,dal:t,al:t+dc.gran,celle});}
 return out.map(({dal,al,celle})=>({dal,al,celle}));}
function chiCeHtml(dc,cls){const R=chiCe(dc),G=(dc?.groups||[]).filter(x=>x.kind!=='escluso');if(!R.length)return '';let ha=false;
 const cell=c=>{if(c.anche.length)ha=true;const L=[...c.nomi.map(esc),...c.anche.map(x=>`<i title="È in un altro reparto e segue anche questa zona">${esc(x)}&nbsp;*</i>`)];return `<td class="${c.st||(c.zero?'z0':'')}">${L.join('<br>')||(c.st||c.zero?'<b>nessuno</b>':'—')}</td>`;};
 const body=R.map(r=>`<tr><th scope="row">${hm(r.dal)}–${hm(r.al)}</th>${r.celle.map(cell).join('')}</tr>`).join('');
 return `<div class="z445w"><table class="${cls} z445t" data-chice="1"><thead><tr><th>Ora</th>${G.map(x=>`<th>${esc(x.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div><p class="u-note" style="font-size:11px">Una riga nuova ogni volta che cambia qualcuno. In rosso: sotto il minimo.${ha?' * = è in un altro reparto e segue anche questa zona.':''}</p>`;}
const api={tutte,leggi,vale,con,anche,ridotti,perColab,html,onChange,action,chiCe,chiCeHtml};
root.GOPVZone445=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
