'use strict';
// Audit coerenza simultanea 14/12 §11: verificatore INDIPENDENTE per enumerazione. Per ogni combinazione generata (seed
// riproducibile) si costruisce un negozio piccolo (2–7 persone) e, quarto d'ora per quarto d'ora del lunedì, si provano
// TUTTE le assegnazioni persona -> {niente, vendita, reparto, attività}: si sa così con certezza se la fascia è coperta e
// quante persone mancano al minimo. Il verificatore legge i dati grezzi dello stato (non usa ferie100, disponibilita100,
// risorse100 né il flusso massimo) e confronta con la simulazione ferie (ferie100.weekCheck): falsi verdi (mancanza certa
// non segnalata), falsi rossi (segnalata ma una copertura esiste), numero di persone mancanti diverso.
// Regole scritte qui per esteso (le stesse del controllo finale):
//  - vende chi è libero e non escluso dal presidio con reparto principale «di vendita» (curva) o senza reparto, oppure
//    abilitato a un reparto di vendita; chi è assegnato a un reparto di vendita o a un'attività di vendita conta in vendita;
//  - reparto fuori curva (es. CASSA), attività non di vendita: la persona non vende in quel quarto d'ora;
//  - cassa: indennità di cassa o abilitazione; altri reparti: reparto principale o abilitazione; esclusi dal presidio no;
//  - attività: solo le persone indicate (D-386: nessuna indicata = attività ferma, non è un fabbisogno), persona obbligatoria solo nella sua attività;
//  - chiavi all'apertura (09:00) e alla chiusura (12:45): almeno k titolari presenti che non fanno un'attività con
//    apertura/chiusura disattivata.
// GOPV_CS_N = numero di combinazioni (predefinito 5000). Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPV95Presidi=require(app('presidi95.js'));
const F=require(app('ferie100.js'));
const N=+(process.env.GOPV_CS_N||5000),W='2027-03-01',DATE=W,OPEN=540,CLOSE=780;// lunedì, aperto 09–13
function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const toMin=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};

function gen(seed){const r=rng(seed*7919+13),pick=L=>L[Math.floor(r()*L.length)],chance=p=>r()<p;
 const np=2+Math.floor(r()*6),names=Array.from({length:np},(_,i)=>'P'+i);
 const GN=['CASSA','CALZATURE','TESSILE'].filter(()=>chance(0.45));
 const groups=GN.map(g=>({nome:g,solo_cassa:g==='CASSA'?true:undefined,min_persone:Math.floor(r()*3),segue_curva_ingressi:g==='CASSA'?chance(0.3):chance(0.7)}));
 const tdb={};for(const n of names){const home=chance(0.5)&&GN.length?pick(GN):'VENDITA';
  tdb[n]={fte:24,giorni_lav_contratto:6,gruppo_presidio:home,reparti_abilitati:GN.filter(()=>chance(0.25)),indennita_cassa:chance(0.3),
   chiavi_apertura:chance(0.5),chiavi_chiusura:chance(0.5),escluso_presidio:chance(0.08)};}
 const acts=[];const na=Math.floor(r()*3);
 for(let k=0;k<na;k++){const da=480+15*Math.floor(r()*20),dur=15*(1+Math.floor(r()*12)),a_=Math.min(840,da+dur);
  const ab=chance(0.4)?[]:names.filter(()=>chance(0.5));const ob=ab.length&&chance(0.25)?[pick(ab)]:[];
  acts.push({id:'att'+k,nome:'Att'+k,stato:'attiva',modalita:'fissa',ora_da:hh(da),ora_a:hh(a_),persone_min:1+Math.floor(r()*2),persone_desiderate:2,persone_max:3,obbligatoria:true,
   presidio_vendita:chance(0.3),apertura_chiusura:chance(0.6),fuori_orario:true,giorno_chiuso:false,continuita:'preferita',ricorrenza:{tipo:'giorni',giorni:['LUN']},
   persone:{abilitate:ab,obbligatorie:ob,preferenziali:[],escluse:[],responsabili:[]}});}
 const kA=chance(0.5)?1+Math.floor(r()*2):0,kC=chance(0.5)?1:0,pmin=Math.floor(r()*4);
 const fer={};for(const n of names){if(chance(0.15))fer[n]={[DATE]:{tipo:'ferie',stato:'approvato'}};
  else if(chance(0.12)){const x=540+15*Math.floor(r()*14),y=Math.min(780,x+15*(1+Math.floor(r()*8)));fer[n]={[DATE]:{tipo:'permesso_ore',stato:'approvato',fascia_dal:hh(x),fascia_al:hh(y)}};}}
 const D={week_start:W,turni_db:tdb,gruppi_presidio:groups,entries:{},ferie_annuali:{2027:fer},attivita_v100:{rev:1,catalogo:acts},
  scheduler_cfg:{apertura:'09:00',chiusura:'13:00',chiuso_gg:{MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true},presidio_min_default:pmin,max_turno_h:8,
   rules_v61:{vincoli:{chiavi_apertura:kA?'hard':'off',chiavi_chiusura:kC?'hard':'off'},limiti:{presidio_min_default:pmin,apertura_min_chiavi:kA,chiusura_min_chiavi:kC,max_ore_giorno:8}}}};
 return D;}

// ---------- verificatore per enumerazione (dati grezzi) ----------
function present(D,n,sl){const e=D.ferie_annuali[2027]?.[n]?.[DATE];if(!e)return true;if(e.tipo==='ferie')return false;return !(toMin(e.fascia_dal)<=sl&&sl<toMin(e.fascia_al));}
function slotSpec(D,sl){const inOpen=sl>=OPEN&&sl<CLOSE,G=D.gruppi_presidio,names=Object.keys(D.turni_db),db=n=>D.turni_db[n];
 const isG=g=>G.some(x=>x.nome===g),curve=g=>!!G.find(x=>x.nome===g)?.segue_curva_ingressi;
 const dem=[];
 if(inOpen)for(const g of G)if(g.min_persone>0)dem.push({id:'G:'+g.nome,need:g.min_persone,sale:!!g.segue_curva_ingressi,keyOk:true,
  ok:n=>!db(n).escluso_presidio&&(g.solo_cassa?(db(n).indennita_cassa||db(n).gruppo_presidio===g.nome||db(n).reparti_abilitati.includes(g.nome)):(db(n).gruppo_presidio===g.nome||db(n).reparti_abilitati.includes(g.nome)))});
 for(const x of D.attivita_v100.catalogo){const a0=toMin(x.ora_da),b0=toMin(x.ora_a);if(!(a0<=sl&&sl<b0))continue;const ab=x.persone.abilitate,ob=x.persone.obbligatorie;
  if(!ab.length&&!ob.length)continue;// D-386: nessuna persona indicata = attività ferma (non pianificata, non è un fabbisogno)
  dem.push({id:'A:'+x.id,need:x.persone_min,sale:x.presidio_vendita&&inOpen,keyOk:x.apertura_chiusura,ob,ok:n=>ab.includes(n)||ob.includes(n)});}
 const P=inOpen?D.scheduler_cfg.presidio_min_default:0;
 const seller=n=>!db(n).escluso_presidio&&(!isG(db(n).gruppo_presidio)||curve(db(n).gruppo_presidio)||db(n).reparti_abilitati.some(g=>curve(g)));
 const live=D.attivita_v100.catalogo.filter(x=>x.persone.abilitate.length||x.persone.obbligatorie.length);// D-386: senza persone = ferma
 const kAct=live.some(x=>x.apertura_chiusura&&toMin(x.ora_da)<OPEN)||false,kActC=live.some(x=>x.apertura_chiusura&&toMin(x.ora_a)>CLOSE);
 let key=null;const L=D.scheduler_cfg.rules_v61.limiti;
 if(sl===OPEN&&L.apertura_min_chiavi>0&&!kAct)key={flag:'chiavi_apertura',k:L.apertura_min_chiavi};
 if(sl===CLOSE-15&&L.chiusura_min_chiavi>0&&!kActC)key={flag:'chiavi_chiusura',k:L.chiusura_min_chiavi};
 const pres=names.filter(n=>present(D,n,sl));
 if(key&&pres.filter(n=>db(n)[key.flag]).length<key.k)key=null;// titolari insufficienti: è un altro controllo (conteggio), non simultaneo
 return {dem,P,pres,seller,key,db};}
/** Enumera: ritorna {ok, minMiss (persone mancanti minime ai minimi, chiavi escluse), keyOk (esiste copertura con chiavi)}. */
function enumerate(S){const {dem,P,pres,seller,key,db}=S;
 const opts=pres.map(n=>{const ob=dem.find(d=>d.ob&&d.ob.includes(n)&&d.ok(n));const L=[-1];// -1 = libero
  if(ob)L.push(dem.indexOf(ob));else{dem.forEach((d,i)=>{if(d.ok(n))L.push(i);});}return {n,L,sells:!ob&&seller(n)};});
 const got=dem.map(()=>0);let best={miss:Infinity,keyFeasible:false},storeFree=0;
 const evalNow=(asg)=>{let miss=0,subShort=0,store=storeFree;dem.forEach((d,i)=>{const s=Math.max(0,d.need-got[i]);miss+=s;if(d.sale){store+=Math.min(got[i],d.need)+Math.max(0,got[i]-d.need);subShort+=s;}});
  // persone in più in un'attività/reparto di vendita contano comunque in vendita (come chi è libero)
  const storeShort=Math.max(0,P-store);miss+=Math.max(0,storeShort-subShort);
  let kOk=true;if(key){kOk=pres.filter((n,j)=>db(n)[key.flag]&&!(asg[j]>=0&&!dem[asg[j]].keyOk)).length>=key.k;}
  if(miss===0&&kOk)best.keyFeasible=true;if(miss<best.miss)best.miss=miss;};
 const asg=[];const rec=j=>{if(best.keyFeasible)return;if(j===opts.length){evalNow(asg);return;}
  for(const o of opts[j].L){asg[j]=o;if(o>=0)got[o]++;else if(opts[j].sells)storeFree++;rec(j+1);if(o>=0)got[o]--;else if(opts[j].sells)storeFree--;if(best.keyFeasible)return;}};
 rec(0);return best;}

// ---------- confronto ----------
let combos=0,slots=0,infeas=0,falseGreen=0,falseRed=0,wrongMiss=0;const bad=[];const t0=Date.now();
for(let seed=1;seed<=N;seed++){const D=gen(seed),snap=JSON.stringify(D);combos++;
 const w=F.weekCheck(D,W,null),iss=w.problemi.filter(p=>p.simultaneo&&p.date===DATE&&p.livello==='errore');
 const cover=sl=>iss.filter(p=>toMin(p.dal)<=sl&&sl<toMin(p.al));
 const slotsAll=new Set();for(let s=OPEN;s<CLOSE;s+=15)slotsAll.add(s);for(const x of D.attivita_v100.catalogo)for(let s=toMin(x.ora_da);s<toMin(x.ora_a);s+=15)slotsAll.add(s);
 for(const sl of slotsAll){slots++;const S=slotSpec(D,sl),v=enumerate(S),c=cover(sl);
  const feasible=v.keyFeasible;if(!feasible)infeas++;
  const reported=c.length>0,missRep=c.filter(p=>p.tipo!=='chiavi').reduce((t,p)=>t+(p.persone_mancanti||0),0);
  if(!feasible&&!reported){falseGreen++;bad.push({seed,slot:hh(sl),tipo:'falso verde',verificatore:v});}
  else if(feasible&&reported){falseRed++;bad.push({seed,slot:hh(sl),tipo:'falso rosso',segnalato:c.map(p=>p.msg)});}
  else if(v.miss!==missRep){wrongMiss++;bad.push({seed,slot:hh(sl),tipo:'persone mancanti diverse',verificatore:v.miss,segnalato:missRep,msg:c.map(p=>p.msg)});}}
 a.equal(JSON.stringify(D),snap,'nessuna scrittura');}
if(bad.length)console.log(JSON.stringify(bad.slice(0,6),null,1));
console.log(`combinazioni ${combos}, quarti d'ora ${slots}, con mancanza certa ${infeas}; falsi verdi ${falseGreen}, falsi rossi ${falseRed}, persone mancanti diverse ${wrongMiss} (${((Date.now()-t0)/1000).toFixed(1)} s)`);
a.equal(falseGreen,0,'falsi verdi');a.equal(falseRed,0,'falsi rossi');a.equal(wrongMiss,0,'persone mancanti');
a.ok(infeas>N/10,'il generatore produce abbastanza casi di mancanza certa');
console.log(`PASS verificatore indipendente per enumerazione: ${combos} combinazioni (seed 1…${N}), ${slots} quarti d'ora, ${infeas} con mancanza certa: 0 falsi verdi, 0 falsi rossi, persone mancanti identiche`);
