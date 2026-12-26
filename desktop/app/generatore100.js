/* EV-20 — PROTOTIPO di generatore locale (JavaScript), isolato e disattivato per default.
 * Decisione di Marco 12/12: si tiene solo se i benchmark battono Colab; altrimenti resta prototipo (non visibile nel menu).
 * Euristica costruttiva: per ogni persona la lunghezza giornaliera = ore dovute / giorni di contratto (≤ 6 h continue,
 * oltre → spezzato 2 parti con 1 h di pausa); poi, giorno per giorno, assegna il turno che copre più minuti-persona sotto
 * il minimo (negozio + reparto della persona); i giorni rimasti vanno dove la copertura è più bassa. Rispetta assenze,
 * «R», turni già scritti (bloccati), giorni di contratto. Le regole sono quelle del controllo finale: il risultato si
 * valuta SOLO con GOPVWeekAudit (stessa gerarchia, EV-21). Non scrive mai lo stato: generate() lavora su una copia e
 * restituisce le righe; applicarle è un passo separato con confronto.
 * Limiti noti (motivo per cui non sostituisce Colab): niente ottimizzazione globale, equità annuale, Money Time, attività,
 * chiavi solo come preferenza (chi ha le chiavi viene scelto per prima/ultima fascia a parità di copertura).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const A=()=>root.GOPVWeekAudit||(typeof require==='function'?require('./week-audit83.js'):null);
const H=()=>root.GOPVHours||(typeof require==='function'?require('./hours.js'):null);
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/i;
const pad=n=>String(n).padStart(2,'0'),hh=m=>pad(Math.floor(m/60))+':'+pad(m%60);
const up=s=>String(s||'').trim().toUpperCase();

function templates(a,b,L,gran,cont=360){const out=[];if(L<=0)return out;
 if(L<=cont){for(let s=a;s+L<=b;s+=gran)out.push([[s,s+L]]);}
 else{const p1=Math.ceil(L/2/gran)*gran,p2=L-p1;for(let s=a;s+p1+60+p2<=b;s+=gran)for(const pause of [60,120])if(s+p1+pause+p2<=b)out.push([[s,s+p1],[s+p1+pause,s+p1+pause+p2]]);}
 return out;}

function generate(D,opt={}){const t0=Date.now();const S={...D,entries:JSON.parse(JSON.stringify(D.entries||{}))};
 const au=A().forState(S),audit=au.auditSchedule(),gran=15;
 const people=Object.keys(S.turni_db||{}).filter(n=>{const db=S.turni_db[n];return !db.escluso_pianificazione&&!db.escluso_presidio&&db.attivo!==false;});
 const rowOf=(g,n)=>(S.entries[g]||[]).find(r=>r?.dipendente===n);
 const st={};
 for(const n of people){const db=S.turni_db[n];let used=0,days=0;const free=[];
  for(const g of DAYS){const r=rowOf(g,n);const m=r?H().rowMinutes(r):0;if(m>0&&!ABS.test(String(r.causale||''))){used+=m;days++;continue;}
   if(r&&(ABS.test(String(r.causale||''))||r.riposo_esplicito))continue;free.push(g);}
  const due=audit.due?.[n]?.due_min??Math.round((+db.fte||0)*60);const gd=Math.max(0,Math.min(free.length,(+db.giorni_lav_contratto||5)-days));
  const rest=Math.max(0,due-used);st[n]={free,left:gd,rest,grp:up(db.gruppo_presidio),keys:!!(db.chiavi_apertura||db.chiavi_chiusura)};}
 const cov={};for(const g of DAYS){const c=au.coverage(g);if(c)cov[g]=c;}
 const need=(g,sl)=>{const c=cov[g];const s=c&&c.slots.find(x=>x.t===sl);return s;};
 const gain=(g,n,segs)=>{const c=cov[g];if(!c)return -1;let v=0;for(const s of c.slots){if(!segs.some(([a,b])=>a<=s.t&&s.t<b))continue;
   if(s.have<s.required)v+=3*gran;else if(s.target!=null&&s.have<s.target)v+=gran;else v+=0.1;
   const gr=s.groups?.[st[n].grp];if(gr&&gr.have<gr.required)v+=2*gran;}
  if(st[n].keys&&segs.some(([a])=>a===c.open))v+=gran;if(st[n].keys&&segs.some(([,b])=>b===c.close))v+=gran;return v;};
 const put=(g,n,segs)=>{const c=cov[g];for(const s of c.slots)if(segs.some(([a,b])=>a<=s.t&&s.t<b)){s.have++;const gr=s.groups?.[st[n].grp];if(gr)gr.have++;}
  S.entries[g]=S.entries[g]||[];let r=rowOf(g,n);if(!r){r={dipendente:n,_grp:S.turni_db[n].gruppo_presidio||'',dept:S.turni_db[n].gruppo_presidio||'',turno:'',causale:'',solver_mode:'auto'};S.entries[g].push(r);}
  for(const i of [1,2,3,4]){r['e'+i]='';r['u'+i]='';}segs.forEach(([a,b],i)=>{r['e'+(i+1)]=hh(a);r['u'+(i+1)]=hh(b);});r.generated_by_local_v100=true;r.generated_by_solver=false;
  const x=st[n];x.rest-=segs.reduce((z,[a,b])=>z+b-a,0);x.left--;x.free=x.free.filter(d=>d!==g);};
 let steps=0;
 for(;;){if(opt.deadline&&Date.now()>opt.deadline)break;let best=null;
  for(const n of people){const x=st[n];if(x.left<=0||x.rest<=0)continue;const L=Math.round(x.rest/x.left/gran)*gran;
   for(const g of x.free){const c=cov[g];if(!c)continue;for(const segs of templates(c.open,c.close,Math.min(L,x.rest),gran,root.GOPVLimiti?.of(S).continue_)){const v=gain(g,n,segs);
     if(!best||v>best.v)best={v,g,n,segs};}}}
  if(!best)break;put(best.g,best.n,best.segs);steps++;opt.progress?.(steps);}
 const rows={};for(const g of DAYS)for(const r of S.entries[g]||[])if(r.generated_by_local_v100)(rows[g]=rows[g]||[]).push({dipendente:r.dipendente,e1:r.e1,u1:r.u1,e2:r.e2,u2:r.u2});
 return {stato:S,righe:rows,passi:steps,ms:Date.now()-t0};}

/** Misura con il controllo finale (stessa gerarchia di Colab, EV-21). */
function evaluate(S){const r=A().forState(S).auditSchedule();const G=root.GOPVGerarchia||(typeof require==='function'?require('./gerarchia100.js'):null);
 let scop=0;for(const g of DAYS){const c=A().forState(S).coverage(g);if(c)for(const s of c.slots)scop+=Math.max(0,s.required-s.have)*c.gran;}
 return {errori:r.errors.length,livelli:G?G.summary(r):null,presidio_scoperto_min:scop,codici:Object.entries(r.errors.reduce((m,e)=>(m[e.code]=(m[e.code]||0)+1,m),{})).map(([k,v])=>k+' '+v)};}

const api={generate,evaluate,templates,ATTIVO:false};
root.GOPVGeneratore=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
