/* Ore di ferie, permessi e assenze (D-437, Marco 28/12: «sistema i calcoli delle ferie o permessi nel calendario»).
 * UNICA regola per la pagina Ferie e assenze, le stampe, i fogli del giorno e la produttività: la stessa del controllo finale
 * (week-audit83, ore dovute) e quindi di quello che si manda a Colab. Settimana per settimana:
 *  - assenza a giornata = ore di contratto ÷ giorni di lavoro del contratto (36 h su 6 giorni = 6 h), al massimo per i giorni
 *    di lavoro del contratto: una settimana di ferie dal lunedì alla domenica vale il contratto, non sette quote;
 *  - assenza su un giorno in cui l'orario pubblicato prevedeva un turno = le ore di quel turno (RC-09);
 *  - permesso o ferie a ore = durata della fascia (CR-01, D-314 se arriva dopo la pubblicazione);
 *  - giorno chiuso = 0: lo governa la regola dei giorni chiusi; in attesa o respinta = 0; indisponibilità = 0;
 *  - formazione = ore lavorate, non è un'assenza.
 * Settimane archiviate: contratto fotografato allora (RC-05). Le settimane a cavallo di due mesi si dividono per data.
 * Ferie a ore = evento «permesso_ore» con sottotipo 'ferie' (come la maternità, D-391): stesse regole di calcolo del permesso
 * a ore, ma conta nelle ferie.
 */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVAssenze=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const req=(g,f)=>root[g]||(typeof require==='function'?(()=>{try{return require(f);}catch(_){return null;}})():null);
const DSP=()=>req('GOPVDisp','./disponibilita100.js'),WA=()=>req('GOPVWeekAudit','./week-audit83.js'),HR=()=>req('GOPVHours','./hours.js');
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0;},r2=x=>Math.round(x*100)/100;
const add=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const monday=s=>{const d=new Date(s+'T00:00:00Z');return add(s,-((d.getUTCDay()+6)%7));};
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const ev=(D,n,d)=>{const e=D?.ferie_annuali?.[d.slice(0,4)]?.[n]?.[d];return e&&typeof e==='object'&&e.tipo?e:null;};
/** Voce in cui si conta: ferie, permesso, malattia, altro (null = non è un'assenza). */
function voce(e){const t=String(e?.tipo||'').toLowerCase();if(!t||t==='formazione'||t==='lavoro'||/^indisp|^vincolo/.test(t))return null;
 if(t==='ferie'||e.sottotipo==='ferie')return 'ferie';return /^perm/.test(t)?'permesso':t==='malattia'?'malattia':'altro';}
const giorniContratto=p=>Math.max(1,Math.min(7,Math.round(num(p?.giorni_lav_contratto)>0?num(p.giorni_lav_contratto):7-num(p?.riposi_min??2))));
const quota=p=>num(p?.fte)/giorniContratto(p);
function chiusi(D,w){try{const c=WA().effectiveConfig(w===D.week_start?D:{...D,week_start:w})?.chiuso_gg||{};return DAYS.map(g=>!!c[g]);}catch(_){return DAYS.map(g=>!!D?.scheduler_cfg?.chiuso_gg?.[g]);}}
/** Ore di assenza della settimana (lunedì w): {data:{ore, voce, giornata, motivo}} per ogni data con un evento. */
function settimana(D,n,w,cache){const k=n+'|'+w;if(cache?.has(k))return cache.get(k);const out={};cache?.set(k,out);
 const date=DAYS.map((_,i)=>add(w,i)),E=date.map(d=>ev(D,n,d));if(!E.some(Boolean))return out;
 const X=DSP(),cf=w!==D.week_start&&WA()?.contractFor?WA().contractFor(D,n,w).emp:null,p=cf&&cf.fte!=null?cf:D.turni_db?.[n]||{};
 let C=cache?.get('c|'+w);if(!C){C=chiusi(D,w);cache?.set('c|'+w,C);}
 const pre=D.versioni_settimana_v271?.[w]?.preventivo||null,segs=(g)=>{const r=(pre?.entries?.[g]||[]).find(q=>q?.dipendente===n);return r?HR().segments(r).map(s=>({a:s.from,b:s.to})):[];};
 const off=new Set(p.off_days_fissi||[]),full=[];let rem=num(p.fte)*60;
 E.forEach((e,i)=>{if(!e)return;const d=date[i],v=voce(e),c=X.classify(e),o=out[d]={ore:0,voce:v,giornata:false,motivo:''};
  if(c.stato&&c.stato!=='approvato'){o.motivo=c.stato==='da_approvare'?'in attesa':'respinta';return;}
  if(!v){o.motivo=e.tipo==='formazione'?'formazione: ore lavorate':'non toglie ore';return;}
  if(C[i]){o.motivo='giorno chiuso: vale la regola dei giorni chiusi';return;}
  if(c.parziale){const at=Date.parse(pre?.at||''),ea=Date.parse(e.updated_at||e.created_at||''),prima=Number.isFinite(at)&&Number.isFinite(ea)&&ea<=at;
   o.ore=Math.min(rem,X.permitMinutes(e,!pre?.entries||prima?null:segs(DAYS[i])))/60;rem-=o.ore*60;return;}
  const m=segs(DAYS[i]).reduce((t,s)=>t+s.b-s.a,0);o.giornata=true;
  if(m>0){o.ore=Math.min(rem,m)/60;rem-=o.ore*60;}else full.push(i);});
 // quote: prima i giorni di lavoro, per ultimi riposo fisso, domenica e sabato; mai più dei giorni di contratto
 const peso=i=>off.has(DAYS[i])?20:i===6?10:i===5?5:0,q=quota(p),N=giorniContratto(p);
 full.sort((a,b)=>peso(a)-peso(b)||a-b).forEach((i,j)=>{const o=out[date[i]];if(j<N){o.ore=Math.max(0,Math.min(rem/60,q));rem-=o.ore*60;}else{o.giornata=false;o.motivo='oltre i giorni di lavoro del contratto';}});
 return out;}
const giorno=(D,n,d,cache)=>settimana(D,n,monday(d),cache)[d]||null;
/** Totali tra due date comprese: {giorni, ore, ferie, permesso, malattia, altro} (ore; giorni = giornate intere scalate). */
function totali(D,n,dal,al,cache){const t={giorni:0,ore:0,ferie:0,permesso:0,malattia:0,altro:0};cache=cache||new Map();
 for(let y=+dal.slice(0,4);y<=+al.slice(0,4);y++)for(const d of Object.keys(D?.ferie_annuali?.[y]?.[n]||{})){if(!isDate(d)||d<dal||d>al)continue;
  const x=giorno(D,n,d,cache);if(!x||!x.voce)continue;if(x.giornata&&x.ore>0)t.giorni++;t.ore+=x.ore;t[x.voce]+=x.ore;}
 for(const k in t)if(k!=='giorni')t[k]=Math.round(t[k]*60)/60;return t;}
/** Per i fogli del giorno: {LUN:ore} delle sole assenze a giornata della settimana aperta (0 compreso). */
function giornateSettimana(D,n){const out={};if(!isDate(D?.week_start)||!n)return out;const S=settimana(D,n,D.week_start);
 DAYS.forEach((g,i)=>{const d=add(D.week_start,i),o=S[d];if(!o||!o.voce)return;const c=DSP().classify(ev(D,n,d));if(c.parziale)return;out[g]=r2(o.ore);});return out;}
return {voce,quota,giorniContratto,settimana,giorno,totali,giornateSettimana,monday};});
