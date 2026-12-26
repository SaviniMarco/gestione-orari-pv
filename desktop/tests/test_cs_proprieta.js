'use strict';
// Audit coerenza simultanea 14/12 §11: proprietà del controllo simultaneo su negozi di 5, 7, 10, 13 (come Forlì), 15, 20,
// 25, 30 e 40 persone, più reparti, attività a fasce, chiavi, ferie e permessi a ore. Seed riproducibili. Dati SINTETICI.
//  Q1 monotonia: una persona in più (o un'assenza in meno) non aggiunge mancanze né ore-persona mancanti;
//  Q2 nessun doppio conteggio: nel flusso ogni persona copre al massimo una richiesta per quarto d'ora;
//  Q3 nessuna falsa mancanza: ogni mancanza segnalata è certa anche togliendo le altre richieste non in conflitto
//     (le richieste del conflitto superano le persone del conflitto);
//  Q4 l'eccesso del mattino non compensa il pomeriggio: persone in più solo al mattino non cambiano le mancanze del pomeriggio;
//  Q5 riconciliazione: ore-persona = persone mancanti × durata della fascia;
//  Q6 regole disattivate non bloccano; preferenziali non diventano obbligatorie (solo avvisi, mai rosso per loro).
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
const X=global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPV95Presidi=require(app('presidi95.js'));
const F=require(app('ferie100.js'));
const W='2027-03-01',DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),toMin=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
const iso=i=>{const d=new Date(W+'T12:00:00');d.setDate(d.getDate()+i);return d.toISOString().slice(0,10);};
function gen(size,seed){const r=rng(size*100003+seed),pick=L=>L[Math.floor(r()*L.length)],chance=p=>r()<p;
 const GN=['CASSA','CALZATURE','TESSILE','OUTDOOR'].slice(0,1+Math.floor(r()*4));
 const groups=GN.map(g=>({nome:g,solo_cassa:g==='CASSA'||undefined,min_persone:1+Math.floor(r()*Math.max(1,size/8)),segue_curva_ingressi:g==='CASSA'?false:chance(0.7)}));
 const names=Array.from({length:size},(_,i)=>'D'+String(i).padStart(2,'0')),tdb={};
 for(const n of names)tdb[n]={fte:pick([24,30,40]),giorni_lav_contratto:5,gruppo_presidio:chance(0.6)?pick(GN):'VENDITA',reparti_abilitati:GN.filter(()=>chance(0.2)),
  indennita_cassa:chance(0.3),chiavi_apertura:chance(0.3),chiavi_chiusura:chance(0.3),escluso_presidio:chance(0.04),off_days_fissi:chance(0.3)?[pick(DAYS.slice(0,6))]:[]};
 const acts=[];for(let k=0;k<1+Math.floor(r()*4);k++){const g=DAYS.filter(()=>chance(0.4));const da=480+15*Math.floor(r()*40),a_=Math.min(1260,da+15*(2+Math.floor(r()*16)));
  acts.push({id:'att'+k,nome:'Att'+k,stato:'attiva',modalita:'fissa',ora_da:hh(da),ora_a:hh(a_),persone_min:1+Math.floor(r()*3),persone_desiderate:3,persone_max:4,obbligatoria:true,
   presidio_vendita:chance(0.25),apertura_chiusura:chance(0.6),fuori_orario:true,continuita:'preferita',ricorrenza:{tipo:'giorni',giorni:g.length?g:['LUN']},
   persone:{abilitate:chance(0.3)?[]:names.filter(()=>chance(0.3)),obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}});}
 const fer={};for(const n of names)for(let i=0;i<6;i++){if(chance(0.06))(fer[n]=fer[n]||{})[iso(i)]={tipo:'ferie',stato:'approvato'};
  else if(chance(0.04)){const x=540+15*Math.floor(r()*40),y=Math.min(1260,x+15*(1+Math.floor(r()*12)));(fer[n]=fer[n]||{})[iso(i)]={tipo:'permesso_ore',stato:'approvato',fascia_dal:hh(x),fascia_al:hh(y)};}}
 const pmin=1+Math.floor(r()*Math.max(1,size/4)),kA=chance(0.7)?1+Math.floor(r()*2):0;
 return {week_start:W,turni_db:tdb,gruppi_presidio:groups,entries:{},ferie_annuali:{2027:fer},attivita_v100:{rev:1,catalogo:acts},
  scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true},presidio_min_default:pmin,max_turno_h:8,
   rules_v61:{vincoli:{chiavi_apertura:kA?'hard':'off',chiavi_chiusura:'hard'},limiti:{presidio_min_default:pmin,apertura_min_chiavi:kA,chiusura_min_chiavi:1,max_ore_giorno:8}}}};}
const simI=w=>w.problemi.filter(p=>p.simultaneo&&p.livello==='errore');
const ph=w=>simI(w).reduce((t,p)=>t+(p.ore_persona||0),0);
const fails=[];const fail=(q,size,seed,x)=>fails.push({q,size,seed,...x});
const SIZES=[5,7,10,13,15,20,25,30,40],PER=+(process.env.GOPV_CS_PROP_N||25);let checks=0;const t0=Date.now();
// Q2/Q3 sul flusso: spia su GOPVDisp.slotFlow
const orig=X.slotFlow;let spy=null;X.slotFlow=function(spec){const r=orig(spec);if(spy)spy(spec,r);return r;};
for(const size of SIZES)for(let seed=1;seed<=PER;seed++){const D=gen(size,seed);
 spy=(spec,r)=>{checks++;const cnt={};for(const [n,u] of Object.entries(r.uso))if(u){cnt[u]=(cnt[u]||0)+1;
   const p=spec.persone.find(x=>x.id===n);if(u!=='NEGOZIO'&&!(p.solo?[p.solo]:p.domande).includes(u))fail('Q2 assegnazione non ammessa',size,seed,{n,u});}
  for(const d of spec.domande)if((cnt[d.id]||0)>d.need&&!d.negozio)fail('Q2 oltre il minimo',size,seed,{d:d.id});
  for(const c of r.conflitti||[]){const need=c.persone.length+c.persone_mancanti;// Q3: richieste del conflitto > persone del conflitto
   const sub=spec.domande.filter(d=>c.domande.includes(d.id));const req=sub.filter(d=>!d.negozio).reduce((t,d)=>t+d.need,0)+(c.domande.includes('NEGOZIO')?Math.max(spec.negozio,sub.filter(d=>d.negozio).reduce((t,d)=>t+d.need,0)):sub.filter(d=>d.negozio).reduce((t,d)=>t+d.need,0));
   if(req<need||c.persone_mancanti<1)fail('Q3 mancanza non dimostrata',size,seed,{req,need,c});}};
 const w=F.weekCheck(D,W,null);spy=null;
 // Q5 riconciliazione
 for(const p of simI(w)){checks++;const dur=(toMin(p.al)-toMin(p.dal))/60;if(Math.abs(p.ore_persona-p.persone_mancanti*dur)>1e-6)fail('Q5 ore-persona',size,seed,{p:p.msg});}
 // Q1 monotonia: persona in più (copia di una esistente, stesse abilitazioni) e assenza tolta
 {const D2=JSON.parse(JSON.stringify(D)),src=Object.keys(D2.turni_db)[seed%size];D2.turni_db.EXTRA={...D2.turni_db[src],off_days_fissi:[]};
  for(const x of D2.attivita_v100.catalogo)if(x.persone.abilitate.includes(src))x.persone.abilitate.push('EXTRA');
  const w2=F.weekCheck(D2,W,null);checks++;if(ph(w2)>ph(w)+1e-9||simI(w2).length>simI(w).length)fail('Q1 persona in più peggiora',size,seed,{prima:ph(w),dopo:ph(w2)});
  const D3=JSON.parse(JSON.stringify(D)),k=Object.keys(D3.ferie_annuali[2027])[0];if(k){delete D3.ferie_annuali[2027][k];const w3=F.weekCheck(D3,W,null);checks++;
   if(ph(w3)>ph(w)+1e-9)fail('Q1 assenza tolta peggiora',size,seed,{prima:ph(w),dopo:ph(w3)});}}
 // Q4 il mattino non compensa il pomeriggio: 3 persone in più solo 09–13 (permesso 13–21) non cambiano le mancanze dopo le 13
 {const D4=JSON.parse(JSON.stringify(D));for(let j=0;j<3;j++){D4.turni_db['MAT'+j]={fte:40,giorni_lav_contratto:6,gruppo_presidio:'VENDITA',reparti_abilitati:D4.gruppi_presidio.map(g=>g.nome),indennita_cassa:true};
   for(let i=0;i<6;i++)((D4.ferie_annuali[2027]['MAT'+j]=D4.ferie_annuali[2027]['MAT'+j]||{})[iso(i)]={tipo:'indisp_oraria',stato:'approvato',fascia_dal:'13:00',fascia_al:'21:00'});}
  for(const x of D4.attivita_v100.catalogo)x.persone.abilitate.length&&x.persone.abilitate.push('MAT0','MAT1','MAT2');
  const pm=w=>{const m={};for(const p of simI(w))for(let t=Math.max(780,toMin(p.dal));t<toMin(p.al);t+=15)m[p.date+' '+hh(t)]=(m[p.date+' '+hh(t)]||0)+p.persone_mancanti;return JSON.stringify(Object.entries(m).sort());};// persone mancanti per quarto d'ora dalle 13
  const w4=F.weekCheck(D4,W,null);checks++;
  if(pm(w4)!==pm(w))fail('Q4 il mattino compensa il pomeriggio',size,seed,{prima:pm(w),dopo:pm(w4)});}
 // Q6 regole off e preferenziali
 {const D5=JSON.parse(JSON.stringify(D));D5.scheduler_cfg.rules_v61.vincoli={...D5.scheduler_cfg.rules_v61.vincoli,presidio_min_generale:'off',presidio_min_reparto:'off',cassa_min:'off',chiavi_apertura:'off',chiavi_chiusura:'off'};
  D5.attivita_v100.catalogo=[];const w5=F.weekCheck(D5,W,null);checks++;if(w5.problemi.some(p=>p.simultaneo||p.tipo==='chiavi'))fail('Q6 regola off blocca',size,seed,{p:w5.problemi.map(p=>p.msg).slice(0,2)});
  const D6=JSON.parse(JSON.stringify(D));D6.scheduler_cfg.rules_v61.vincoli={...D6.scheduler_cfg.rules_v61.vincoli,presidio_min_generale:'soft',presidio_min_reparto:'soft',cassa_min:'soft',chiavi_apertura:'soft',chiavi_chiusura:'soft'};
  D6.attivita_v100.catalogo=[];const w6=F.weekCheck(D6,W,null);checks++;if(w6.problemi.some(p=>(p.simultaneo||p.tipo==='chiavi')&&p.livello==='errore'))fail('Q6 preferenziale obbligatoria',size,seed,{p:w6.problemi.filter(p=>p.livello==='errore').map(p=>p.msg).slice(0,2)});}}
X.slotFlow=orig;
if(fails.length)console.log(JSON.stringify(fails.slice(0,5),null,1));
console.log(`${SIZES.length*PER} negozi (${SIZES.join('/')} persone × ${PER} seed), ${checks} controlli, ${fails.length} anomalie, ${((Date.now()-t0)/1000).toFixed(1)} s`);
a.equal(fails.length,0);
console.log('PASS proprietà Q1–Q6 (monotonia, nessun doppio conteggio, mancanze dimostrate, mattino ≠ pomeriggio, ore-persona riconciliate, regole off/preferenziali)');
