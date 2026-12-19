'use strict';
// Audit coerenza 14/12, punti 7–8: PROPRIETÀ che devono valere in ogni scenario, verificate su combinazioni sintetiche
// casuali e riproducibili (seed). Il verificatore è INDIPENDENTE: ricalcola qui ore, fasce e coperture senza usare le
// funzioni del programma, poi confronta. Per ogni anomalia: seed, configurazione minima, atteso, ottenuto, funzione.
// Variabili: GOPV_PROP_N (combinazioni, predefinito 1200), GOPV_PROP_SEED (primo seed, predefinito 1).
const a=require('node:assert/strict'),path=require('path'),fs=require('fs');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));
const W=require(app('week-audit83.js'));global.GOPVWeekAudit=W;const F=require(app('ferie100.js')),R=global.GOPVRisorse;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],WK='2027-03-01',iso=i=>'2027-03-0'+(i+1);
const N=+process.env.GOPV_PROP_N||1200,S0=+process.env.GOPV_PROP_SEED||1,SIZES=[5,7,10,13,15,20,25,30,40];
function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const pt=t=>{const m=/^(\d\d):(\d\d)$/.exec(t||'');return m?+m[1]*60+ +m[2]:-1;};
// ---------- generatore ----------
function gen(seed){const r=rng(seed),pick=L=>L[Math.floor(r()*L.length)],int=(x,y)=>x+Math.floor(r()*(y-x+1)),q=m=>Math.round(m/15)*15;
 const n=SIZES[seed%SIZES.length],names=Array.from({length:n},(_,i)=>'P'+String(i+1).padStart(2,'0'));
 const ap=pick([480,540,600]),ch=pick([1140,1200,1260]),closed={DOM:r()<0.8};if(r()<0.15)closed[pick(['LUN','MER'])]=true;
 const vinc={};for(const k of ['chiavi_apertura','chiavi_chiusura','presidio_min_generale','cassa_min'])vinc[k]=pick(['hard','hard','soft','off']);
 const D={week_start:WK,scheduler_cfg:{apertura:hh(ap),chiusura:hh(ch),chiuso_gg:closed,presidio_min_default:int(1,Math.max(1,Math.floor(n/4))),chiusura_policy:'riposo_tutti',
  rules_v61:{vincoli:{...vinc,ore_contrattuali:'soft'},limiti:{apertura_min_chiavi:int(0,2),chiusura_min_chiavi:int(0,2),max_ore_giorno:8,min_ore_turno:2}}},
  turni_db:{},ferie_annuali:{2027:{}},gruppi_presidio:r()<0.5?[{nome:'CASSA',solo_cassa:true,min_persone:int(1,2)}]:[],entries:{},attivita_v100:{catalogo:[],rev:0}};
 for(const nm of names){const pt_=r()<0.3,fte=pt_?pick([20,24,30]):40;
  D.turni_db[nm]={fte,giorni_lav_contratto:pt_?pick([3,4,5]):5,gruppo_presidio:'V',chiavi_apertura:r()<0.3,chiavi_chiusura:r()<0.3,indennita_cassa:r()<0.3,
   escluso_presidio:r()<0.07,off_days_fissi:r()<0.3?[pick(DAYS.slice(0,6))]:[],...(r()<0.05?{data_assunzione:iso(int(1,6))}:{}),...(r()<0.05?{data_fine_contratto:iso(int(0,5))}:{})};}
 // eventi: ferie, permessi a ore (anche due fasce sovrapposte), indisponibilità, annullati, in attesa
 for(const nm of names)for(let i=0;i<7;i++){const x=r();if(x>0.22)continue;const y=r();let e;
  if(y<0.3)e={tipo:'ferie'};else if(y<0.65){const s=q(ap+r()*(ch-ap-60)),d=pick([15,30,60,90,120]);e={tipo:'permesso_ore',fasce_orarie:[{dal:hh(s),al:hh(Math.min(ch,s+d))}]};
   if(r()<0.3){const s2=q(s+r()*120);e.fasce_orarie.push({dal:hh(s2),al:hh(Math.min(1439,s2+pick([15,60])))});}}
  else if(y<0.8){const s=q(ap+r()*(ch-ap-60));e={tipo:'indisp_oraria',fascia_dal:hh(s),fascia_al:hh(s+60)};}
  else e={tipo:pick(['ferie','malattia','permesso_ore']),stato:pick(['annullato','respinto','da_approvare','rifiutata']),fascia_dal:'10:00',fascia_al:'11:00'};
  (D.ferie_annuali[2027][nm]=D.ferie_annuali[2027][nm]||{})[iso(i)]=e;}
 // attività: fissa (anche prima/dopo l'orario e nei giorni chiusi), matrice a fasce, fascia flessibile
 const acts=[];const nA=int(0,4);for(let k=0;k<nA;k++){const t=pick(['fissa','fissa','matrice','fascia']),ab=names.filter(()=>r()<0.35),g=pick(DAYS);
  const base={id:'a'+k,nome:'Att'+k,stato:'attiva',obbligatoria:r()<0.8,ricorrenza:{tipo:'giorni',giorni:[g]},giorno_chiuso:r()<0.5,fuori_orario:true,persone:{abilitate:ab,obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}};
  if(t==='fissa'){const s=q(ap-60+r()*(ch-ap)),d=pick([60,120,180]),pm=int(1,3);acts.push({...base,modalita:'fissa',ora_da:hh(s),ora_a:hh(Math.min(1425,s+d)),persone_min:pm,persone_desiderate:pm,persone_max:pm+int(0,1)});}
  else if(t==='matrice'){const s=q(ap+r()*120);const f=[{da:hh(s),a:hh(s+60),min:int(1,2),des:2,max:int(2,3)},{da:hh(s+300),a:hh(s+360),min:int(0,2),des:2,max:3}];
   acts.push({...base,modalita:'matrice',ricorrenza:{tipo:'giorni',giorni:[]},matrice:{tipo:'fabbisogno',giorni:{[g]:f}}});}
  else{const s=q(ap+r()*120);acts.push({...base,modalita:'fascia',ora_da:hh(s),ora_a:hh(s+240),durata_min:pick([60,120]),persone_min:1,persone_desiderate:1,persone_max:1});}}
 for(const x of acts)R.upsert(D,R.blank(x));
 // orario: turni casuali (anche spezzati), attività assegnate dentro i turni, assenze in griglia
 for(const [i,g] of DAYS.entries()){D.entries[g]=[];if(closed[g])continue;for(const nm of names){if(r()<0.35)continue;const e=D.ferie_annuali[2027][nm]?.[iso(i)];
   if(e&&e.tipo==='ferie'&&!e.stato){D.entries[g].push({dipendente:nm,_grp:'V',causale:'FERIE'});continue;}
   const s=q(ap+r()*(ch-ap-240)),len=pick([240,300,360,480]);const row={dipendente:nm,_grp:'V',e1:hh(s),u1:hh(Math.min(ch,s+Math.min(len,360)))};
   if(len>360&&s+len+60<=ch){row.e2=hh(s+360+60);row.u2=hh(Math.min(ch,s+len+60));}
   const myA=acts.filter(x=>(x.persone.abilitate||[]).includes(nm)&&(x.ricorrenza.giorni.includes(g)||x.matrice?.giorni?.[g]));
   if(myA.length&&r()<0.6){const x=myA[0],da=q(pt(row.e1)+r()*120);row.attivita=[{id:x.id,da:hh(da),a:hh(Math.min(pt(row.u1),da+pick([30,60,90])))}].filter(z=>pt(z.a)>pt(z.da));}
   D.entries[g].push(row);}}
 return D;}
// ---------- verificatore indipendente ----------
function mergeR(L){const S=L.filter(x=>x[1]>x[0]).sort((p,q)=>p[0]-q[0]),o=[];for(const x of S){const l=o[o.length-1];if(l&&x[0]<=l[1])l[1]=Math.max(l[1],x[1]);else o.push([...x]);}return o;}
const ST=e=>{const s=String(e?.stato??'approvato').toLowerCase();return ['approvato','approvata',''].includes(s)?'ok':/annull|respint|rifiut|reject|revoc/.test(s)?'no':'attesa';};
const FULLQ=new Set(['ferie','permesso','malattia','congedo','assenza','aspettativa','festivita']);
function rangesOfE(e){const L=Array.isArray(e.fasce_orarie)&&e.fasce_orarie.length?e.fasce_orarie.map(x=>[pt(x.dal),pt(x.al)]):[[pt(e.fascia_dal),pt(e.fascia_al)]];return mergeR(L.filter(x=>x[0]>=0));}
function active(p,d){const s=p.data_assunzione||'',e=p.data_fine_contratto||'';return !(s&&d<s)&&!(e&&d>e);}
function expectedHours(D){let tot=0;const cfg=D.scheduler_cfg;
 for(const [nm,p] of Object.entries(D.turni_db)){if(p.escluso_presidio)continue;const gc=p.giorni_lav_contratto,daily=p.fte/gc;let work=0,lost=0;
  DAYS.forEach((g,i)=>{if(cfg.chiuso_gg[g]||(p.off_days_fissi||[]).includes(g)||!active(p,iso(i)))return;work++;const e=D.ferie_annuali[2027][nm]?.[iso(i)];if(!e||ST(e)!=='ok')return;
   if(e.tipo==='permesso_ore')lost+=rangesOfE(e).reduce((t,[x,y])=>t+y-x,0)/60;else if(FULLQ.has(e.tipo))lost+=daily;});
  tot+=Math.max(0,Math.min(p.fte,p.fte*Math.min(work,gc)/gc)-lost);}
 return Math.round(tot*100)/100;}
// ---------- proprietà ----------
const anomalies=[],perProp={},t0=Date.now();let checks=0,nAnom=0;
const fail=(seed,prop,fn,exp,got,cfg)=>{nAnom++;perProp[prop]=(perProp[prop]||0)+1;if(anomalies.length<50)anomalies.push({seed,proprieta:prop,funzione:fn,atteso:exp,ottenuto:got,configurazione:cfg});};
for(let k=0;k<N;k++){const seed=S0+k,D=gen(seed),snap=JSON.stringify(D);
 // P1 ore disponibili (ferie predittive) = ricalcolo indipendente: permesso a ore = sue fasce unite, mai la giornata
 const w=F.weekCheck(D,WK,null);checks++;const exp=expectedHours(D);if(Math.abs(w.ore_disponibili-exp)>0.011)fail(seed,'P1 ore disponibili','ferie100.weekCheck',exp,w.ore_disponibili,{persone:Object.keys(D.turni_db).length});
 // P2 un permesso di 15 minuti toglie 0,25 h (persona e giorno lavorabili senza altri eventi), mai una giornata
 {const r=rng(seed*7+1),names=Object.keys(D.turni_db).filter(n=>!D.turni_db[n].escluso_presidio);const nm=names[Math.floor(r()*names.length)];
  const i=DAYS.findIndex((g,j)=>!D.scheduler_cfg.chiuso_gg[g]&&!(D.turni_db[nm].off_days_fissi||[]).includes(g)&&active(D.turni_db[nm],iso(j))&&!D.ferie_annuali[2027][nm]?.[iso(j)]);
  if(i>=0){const s=F.simulate(D,{nome:nm,dal:iso(i),al:iso(i),tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'10:15'},{alternative:0});checks++;
   const d=Math.round((s.settimane[0].prima.ore_disponibili-s.settimane[0].dopo.ore_disponibili)*100)/100;
   // la quota contratto è al massimo l'FTE: con giorni lavorabili oltre i giorni di contratto la perdita può essere assorbita (0)
   if(!(d===0.25||d===0))fail(seed,'P2 permesso 15 minuti','ferie100.simulate',0.25,d,{persona:nm,giorno:iso(i)});}}
 // P3 regola disattivata = nessun problema di quel tipo
 {const v=D.scheduler_cfg.rules_v61.vincoli,map={chiavi:['chiavi_apertura','chiavi_chiusura'],persone:['presidio_min_generale'],ore_giorno:['presidio_min_generale'],cassa:['cassa_min']};
  for(const p of w.problemi){const ks=map[p.tipo];if(!ks)continue;checks++;
   if(p.tipo==='chiavi'){const k=/apertura/.test(p.msg)?'chiavi_apertura':'chiavi_chiusura';if(v[k]==='off')fail(seed,'P3 regola off','ferie100.weekCheck','nessun problema',p.msg,{regola:k});
    else if(v[k]==='soft'&&p.livello!=='avviso')fail(seed,'P3 preferenziale = avviso','ferie100.weekCheck','avviso',p.livello,{regola:k});}
   else if(ks.every(k=>v[k]==='off'))fail(seed,'P3 regola off','ferie100.weekCheck','nessun problema',p.msg,{regola:ks[0]});}
  if(w.esito==='rosso'&&!w.problemi.some(p=>p.livello==='errore')){checks++;fail(seed,'P3 rosso solo con errori','ferie100.weekCheck','giallo/verde','rosso',{});}}
 // P4 richiesta annullata = nessun effetto su nessun indicatore
 {const D2=JSON.parse(snap);for(const nm of Object.keys(D2.turni_db))for(const [d,e] of Object.entries(D2.ferie_annuali[2027][nm]||{}))if(ST(e)==='ok')e.stato='annullato';
  const D3=JSON.parse(snap);for(const nm of Object.keys(D3.turni_db))for(const [d,e] of Object.entries(D3.ferie_annuali[2027][nm]||{}))if(ST(e)==='ok')delete D3.ferie_annuali[2027][nm][d];
  checks++;const x=JSON.stringify(F.weekCheck(D2,WK,null)),y=JSON.stringify(F.weekCheck(D3,WK,null));if(x!==y)fail(seed,'P4 annullate = nessun effetto','ferie100.weekCheck',y.slice(0,120),x.slice(0,120),{});}
 // P5 bilancio: richieste = utili + mancanti; assegnate = utili + oltre il minimo; ore pianificate = vendita + attività + esclusi + fuori orario
 const au=W.forState(D).auditSchedule(),occ=R.occurrences(D,WK,R.openFromCfg(D)),b=R.balance(D,{due:au.due,occ});
 for(const x of b.per_attivita){checks++;const e=1e-6;
  if(Math.abs(x.richieste-(x.utili+x.mancanti))>e)fail(seed,'P5 richieste = utili + mancanti','risorse100.balance',x.richieste,x.utili+x.mancanti,{attivita:x.id});
  if(Math.abs(x.assegnate-(x.utili+x.eccedenti))>e)fail(seed,'P5 assegnate = utili + oltre il minimo','risorse100.balance',x.assegnate,x.utili+x.eccedenti,{attivita:x.id});
  if(x.utili>x.assegnate+e||x.utili>x.richieste+e)fail(seed,'P5 utili ≤ assegnate e ≤ richieste','risorse100.balance','≤',x.utili,{attivita:x.id});}
 {checks++;const s=b.commerciali_pianificate+b.operative_in_apertura_pianificate+b.esclusi_presidio_pianificate+b.fuori_apertura_pianificate;
  if(Math.abs(s-b.ore_pianificate)>1e-6)fail(seed,'P5 nessuna ora duplicata','risorse100.balance',b.ore_pianificate,s,{});}
 // P6 bilancio e controllo finale dicono la stessa cosa: fascia scoperta ⇔ ATTIVITA_PERSONE_MANCANTI
 {const miss=new Set([...au.errors,...au.warnings].filter(e=>e.code==='ATTIVITA_PERSONE_MANCANTI').map(e=>e.key.split('|').slice(1,3).join('|')));
  // D-386: attività senza persone indicate = ferma: il controllo finale la segnala come «da completare», non come scoperta
  const todo=new Set(au.warnings.filter(e=>e.code==='ATTIVITA_DA_COMPLETARE').map(e=>e.key.split('|').slice(1).join('|'))),ferma=id=>{const c=(D.attivita_v100?.catalogo||[]).find(z=>z.id===id);return !!c&&R.needsPeople(c);};
  for(const x of b.per_attivita){if(!ferma(x.id))continue;checks++;if(!todo.has(x.id))fail(seed,'P6 attività senza persone','risorse100.audit','ATTIVITA_DA_COMPLETARE','nessun avviso',{attivita:x.id});}
  for(const x of b.per_attivita.filter(z=>!ferma(z.id)))for(const gd of x.giorni)for(const f of gd.fasce||[]){if(!f.min)continue;checks++;const k=x.id+'|'+gd.giorno;
   if(f.mancanti>0&&!miss.has(k))fail(seed,'P6 bilancio vs controllo finale','risorse100.balance/audit','ATTIVITA_PERSONE_MANCANTI',`mancano ${f.mancanti} h, nessun errore`,{attivita:x.id,giorno:gd.giorno,fascia:hh(f.da)+'–'+hh(f.a)});}
  for(const k of miss){checks++;const [id,g]=k.split('|');const x=b.per_attivita.find(z=>z.id===id);const gd=x?.giorni.find(z=>z.giorno===g);
   if(!gd||!(gd.fasce||[]).some(f=>f.mancanti>0))fail(seed,'P6 controllo finale vs bilancio','risorse100.balance/audit','mancanti > 0','0',{attivita:id,giorno:g});}}
 // P7 attività fissa obbligatoria: problema in ferie predittive ⇔ in qualche fascia le persone abilitate libere < minimo (verifica indipendente)
 for(const o of occ.filter(o=>o.modalita==='fissa'&&o.obbligatoria!==false&&o.giorno&&o.persone_min>0)){const i=DAYS.indexOf(o.giorno),date=iso(i);checks++;
  const AL=o.def.persone?.abilitate||[];if(!AL.length)continue;// D-386: elenco vuoto = attività ferma (non è un fabbisogno)
  const ab=Object.keys(D.turni_db).filter(nm=>AL.includes(nm)&&active(D.turni_db[nm],date)&&!(D.turni_db[nm].off_days_fissi||[]).includes(o.giorno));
  const free=(nm,t)=>{const e=D.ferie_annuali[2027][nm]?.[date];if(!e||ST(e)!=='ok')return true;if(e.tipo==='permesso_ore'||e.tipo==='indisp_oraria'){const R2=rangesOfE(e);return !R2.some(([x,y])=>x<=t&&t<y);}return false;};
  let short=false;for(let t=o.da;t<o.a;t+=15)if(ab.filter(nm=>free(nm,t)).length<o.persone_min){short=true;break;}
  // 98.6.0 (controllo simultaneo): attività scoperta da sola ⇒ segnalata (anche dentro un conflitto simultaneo); attività
  // coperta da sola ma segnalata ⇒ solo dentro un conflitto con altre richieste (verificato per enumerazione in test_cs_verificatore)
  const hit=w.problemi.filter(p=>(p.tipi||[p.tipo]).includes('attivita')&&p.date===date&&p.msg.includes(o.nome+' '));
  const got=short?hit.length>0:hit.some(p=>p.tipo!=='simultaneo');
  if(short!==got)fail(seed,'P7 attività su tutta la durata','ferie100.weekCheck',short?'segnalata':'non segnalata',got?'segnalata':'non segnalata',{attivita:o.nome,giorno:date,da:hh(o.da),a:hh(o.a),min:o.persone_min,abilitati:ab.length});}
 // P8 nessuna scrittura nei dati
 checks++;if(JSON.stringify(D)!==snap)fail(seed,'P8 nessuna scrittura','ferie100/balance/audit','dati invariati','dati modificati',{});
}
const ms=Date.now()-t0,report={combinazioni:N,seed_iniziale:S0,controlli:checks,anomalie:nAnom,per_proprieta:perProp,durata_s:Math.round(ms/100)/10,dettaglio:anomalies};
try{const out=process.env.GOPV_TEST_RESULTS_DIR||path.join(__dirname,'results');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'proprieta_cr.json'),JSON.stringify(report,null,1));}catch(_){}
if(anomalies.length){console.error(JSON.stringify(anomalies.slice(0,5),null,1));}
a.equal(nAnom,0,`${nAnom} anomalie su ${N} combinazioni (dettaglio in results/proprieta_cr.json)`);
console.log(`PASS ${N} combinazioni casuali riproducibili (seed ${S0}…${S0+N-1}, ${SIZES.join('/')} persone): ${checks} controlli di proprietà, 0 anomalie, ${report.durata_s} s`);
