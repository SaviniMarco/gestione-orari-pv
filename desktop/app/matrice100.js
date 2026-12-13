/* Matrice temporale delle attività: logica dell'editor stile Excel (EV-34, blocco B2, mandato Marco 12/12).
 * Celle = giorno × intervallo (granularità del negozio, 15' o 30'). Il dato salvato resta UNO: a.matrice.giorni[g] = fasce
 * [{da,a,min,des,max}] (risorse100.js). Qui solo la conversione fasce ⇄ celle e le operazioni dell'editor (scrivi, cancella,
 * copia/incolla anche da Excel, copia giorno, riempi), più i totali. Nessuna regola nuova: le occorrenze, il controllo e il
 * blocco per Colab restano in risorse100.js.
 * Una fascia con orario relativo («A-60», «C+30») che l'utente non tocca resta relativa: dopo una modifica, ogni fascia che
 * coincide ancora con una originale riusa l'oggetto originale.
 */
(function(root,factory){const R=root.GOPVRisorse||(typeof require==='function'?require('./risorse100.js'):null);const api=factory(R);
 if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVMatrice=api;})(typeof window!=='undefined'?window:globalThis,function(R){
'use strict';
const DAYS=R.DAYS,hh=R.hh,num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
/** Granularità del negozio (stessa scelta del blocco per Colab). */
function granOf(D){const g=+D?.scheduler_cfg?.gran_slot;return [15,30].includes(g)?g:15;}
/** Righe della matrice: dalle 2 ore prima della prima apertura a 1 ora dopo l'ultima chiusura, allargate alle fasce presenti. */
function rows(a,open,gran){let lo=1440,hi=0;
 for(const g of DAYS){const op=open(g);if(op){lo=Math.min(lo,op.a-120);hi=Math.max(hi,op.b+60);}for(const f of R.bandsOf(a,g,op)){lo=Math.min(lo,f.a);hi=Math.max(hi,f.b);}}
 if(lo>=hi){lo=360;hi=1320;}lo=Math.max(0,Math.floor(lo/60)*60);hi=Math.min(1440,Math.ceil(hi/60)*60);const out=[];for(let s=lo;s<hi;s+=gran)out.push(s);return out;}
/** Celle {g:{sl:[min,des,max]}} dalle fasce risolte sull'orario del giorno. Le fasce relative di un giorno chiuso non si vedono (rel). */
function cellsOf(a,open,gran){const C={},hidden={};const fin=a.matrice?.tipo==='finestre';
 for(const g of DAYS){const op=open(g),L=(a.matrice?.giorni||{})[g]||[];if(!L.length)continue;C[g]={};
  if(!op&&L.some(f=>R.isRel(f.da)||R.isRel(f.a)))hidden[g]=true;
  for(const f of R.bandsOf(a,g,op))for(let sl=Math.floor(f.a/gran)*gran;sl<f.b;sl+=gran)C[g][sl]=fin?[1,1,1]:[f.min,f.des,f.max];}
 return {cells:C,hidden};}
const same=(p,q)=>!!p&&!!q&&p[0]===q[0]&&p[1]===q[1]&&p[2]===q[2];
/** Fasce di un giorno dalle celle: tratti consecutivi con lo stesso valore. orig = fasce salvate del giorno (per conservare i relativi). */
function bandsFrom(cellsDay,gran,tipo,orig,op){const S=Object.keys(cellsDay||{}).map(Number).filter(s=>cellsDay[s]).sort((x,y)=>x-y),out=[];
 for(const s of S){const v=cellsDay[s],last=out[out.length-1];if(last&&last.b===s&&same(last.v,v))last.b=s+gran;else out.push({a:s,b:s+gran,v});}
 return out.map(z=>{const b=Math.min(1440,z.b),o=(orig||[]).find(f=>{const x=R.resolveT(f.da,op),y=R.resolveT(f.a,op);if(x!==z.a||y!==b)return false;
   if(tipo==='finestre')return true;const mn=num(f.min,0),de=num(f.des,mn),mx=num(f.max,de);return mn===z.v[0]&&de===z.v[1]&&mx===z.v[2];});
  if(o)return JSON.parse(JSON.stringify(o));return tipo==='finestre'?{da:hh(z.a),a:hh(b)}:{da:hh(z.a),a:hh(b),min:z.v[0],des:z.v[1],max:z.v[2]};});}
/** Valore scritto in una cella. Fabbisogno: «2» = 2 persone (min=desiderato=max), «1-3» = da 1 a 3, «1/2/3» = minimo/desiderato/massimo.
 *  Finestre: qualsiasi valore diverso da 0 = cella consentita. Vuoto o 0 = cella libera (null). undefined = non valido. */
function parseVal(s,tipo){s=String(s??'').trim().replace(/,/g,'.');if(s===''||s==='0'||s==='-')return null;
 if(tipo==='finestre')return /^(x|si|sì|ok|✓|\d+(\.\d+)?)$/i.test(s)&&s!=='0'?[1,1,1]:undefined;
 let m=s.match(/^(\d{1,2})$/);if(m){const n=+m[1];return [n,n,n];}
 m=s.match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);if(m){const a=+m[1],b=+m[2];return b>=a?[a,a,b]:undefined;}
 m=s.match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{1,2})$/);if(m){const v=[+m[1],+m[2],+m[3]];return v[0]<=v[1]&&v[1]<=v[2]&&v[2]>0?v:undefined;}
 return undefined;}
function fmtVal(v,tipo){if(!v)return '';if(tipo==='finestre')return '✓';if(v[0]===v[1]&&v[1]===v[2])return String(v[0]);if(v[0]===v[1])return v[0]+'-'+v[2];return v.join('/');}
/** Applica le modifiche changes={g:{sl:valore|null}} e restituisce le nuove fasce dei soli giorni toccati: {g:[fasce]|null}. */
function apply(a,open,gran,changes){const tipo=a.matrice?.tipo||'fabbisogno',{cells}=cellsOf(a,open,gran),out={};
 for(const [g,ch] of Object.entries(changes||{})){if(!DAYS.includes(g))continue;const day=Object.assign({},cells[g]||{});
  for(const [sl,v] of Object.entries(ch)){if(v)day[sl]=v;else delete day[sl];}
  const L=bandsFrom(day,gran,tipo,(a.matrice?.giorni||{})[g],open(g));out[g]=L.length?L:null;}
 return out;}
/** Scrive le nuove fasce nell'attività (dato unico). */
function write(a,days){a.matrice=a.matrice||R.blankMatrix();const G=a.matrice.giorni=a.matrice.giorni||{};
 for(const [g,L] of Object.entries(days||{})){if(L&&L.length)G[g]=L;else delete G[g];}return a;}
/** Celle selezionate → modifiche con lo stesso valore (scrittura in massa, riempimento rapido, Canc con v=null). sel=[[g,sl],…] */
function fill(sel,v){const ch={};for(const [g,sl] of sel||[])(ch[g]=ch[g]||{})[sl]=v;return ch;}
/** Riempi verso il basso / destra: ogni colonna (o riga) del rettangolo prende il valore della prima cella. */
function fillFrom(cells,days,slots,rect,dir){const ch={},D0=days.indexOf(rect.g0),D1=days.indexOf(rect.g1),S0=slots.indexOf(rect.s0),S1=slots.indexOf(rect.s1);
 for(let i=Math.min(D0,D1);i<=Math.max(D0,D1);i++)for(let j=Math.min(S0,S1);j<=Math.max(S0,S1);j++){const g=days[i],sl=slots[j];
  const src=dir==='destra'?(cells[days[Math.min(D0,D1)]]||{})[sl]:(cells[g]||{})[slots[Math.min(S0,S1)]];(ch[g]=ch[g]||{})[sl]=src||null;}
 return ch;}
/** Testo da copiare (tab e a capo, come Excel): righe = intervalli, colonne = giorni del rettangolo. */
function toTSV(cells,days,slots,rect,tipo){const D0=days.indexOf(rect.g0),D1=days.indexOf(rect.g1),S0=slots.indexOf(rect.s0),S1=slots.indexOf(rect.s1),L=[];
 for(let j=Math.min(S0,S1);j<=Math.max(S0,S1);j++){const r=[];for(let i=Math.min(D0,D1);i<=Math.max(D0,D1);i++){const v=(cells[days[i]]||{})[slots[j]];r.push(tipo==='finestre'?(v?'1':''):fmtVal(v,tipo));}L.push(r.join('\t'));}
 return L.join('\n');}
/** Incolla da Excel (o da questa matrice) a partire dalla cella in alto a sinistra. Restituisce {changes, errors, skipped}. */
function pasteTSV(text,days,slots,anchor,tipo){const ch={},errors=[];let skipped=0;const L=String(text||'').replace(/\r/g,'').split('\n');if(L.length&&L[L.length-1]==='')L.pop();
 const di=days.indexOf(anchor.g),sj=slots.indexOf(anchor.sl);if(di<0||sj<0)return {changes:ch,errors:['Seleziona la cella da cui incollare.'],skipped};
 L.forEach((line,r)=>line.split('\t').forEach((s,c)=>{const g=days[di+c],sl=slots[sj+r];if(g===undefined||sl===undefined){if(String(s).trim())skipped++;return;}
  const v=parseVal(s,tipo);if(v===undefined){errors.push(`${g} ${hh(sl)}: «${String(s).trim()}» non è un valore valido.`);return;}(ch[g]=ch[g]||{})[sl]=v;}));
 return {changes:ch,errors,skipped};}
/** Copia un giorno su altri giorni (sostituisce le celle dei giorni di destinazione). */
function copyDay(a,open,src,targets){const L=(a.matrice?.giorni||{})[src]||[],out={};for(const g of targets||[])if(g!==src&&DAYS.includes(g))out[g]=L.length?JSON.parse(JSON.stringify(L)):null;return out;}
/** Persone che possono fare l'attività (stessa regola del controllo: se nessuno è indicato, chiunque non sia escluso). */
function eligible(a,people){const P=a.persone||{},up=s=>String(s||'').trim().toUpperCase(),ex=new Set((P.escluse||[]).map(up));
 const list=[...(P.abilitate||[]),...(P.obbligatorie||[]),...(P.preferenziali||[]),...(P.responsabili||[])].map(up);
 return (people||[]).filter(n=>!ex.has(up(n))&&(!list.length||list.includes(up(n))));}
/** Totali in tempo reale: per giorno e settimana ore-persona (minimo e desiderato), persone massime contemporanee, minuti fuori
 *  orario, ore tolte alla vendita (se l'attività non conta nel presidio vendita), incompatibilità. */
function totals(a,open,gran,people){const tipo=a.matrice?.tipo||'fabbisogno',{cells,hidden}=cellsOf(a,open,gran),el=eligible(a,people).length,days={},inc=[];
 const wk={min:0,des:0,fuori:0,vendita:0,celle:0,picco:0};
 for(const g of DAYS){const C=cells[g]||{},op=open(g),t={min:0,des:0,fuori:0,vendita:0,celle:0,picco:0};
  for(const [s,v] of Object.entries(C)){const sl=+s,out=!op||sl<op.a||sl>=op.b;t.celle++;
   if(tipo==='fabbisogno'){t.min+=v[0]*gran;t.des+=v[1]*gran;t.picco=Math.max(t.picco,v[2]);if(out)t.fuori+=v[0]*gran;else if(a.presidio_vendita!==true)t.vendita+=v[0]*gran;
    if(v[0]>el)inc.push({g,sl,tipo:'persone',msg:`${g} ${hh(sl)}: servono ${v[0]} persone ma ne possono farla ${el}.`});}
   else if(out&&a.fuori_orario===false)inc.push({g,sl,tipo:'orario',msg:`${g} ${hh(sl)}: fuori dall'orario del negozio ma l'attività non è ammessa fuori orario.`});
   if(!op&&a.giorno_chiuso!==true)inc.push({g,sl,tipo:'chiuso',msg:`${g}: negozio chiuso, l'attività non è ammessa nei giorni di chiusura.`});
   if(op&&out&&a.fuori_orario===false&&tipo==='fabbisogno')inc.push({g,sl,tipo:'orario',msg:`${g} ${hh(sl)}: fuori dall'orario del negozio ma l'attività non è ammessa fuori orario.`});}
  days[g]=t;for(const k of ['min','des','fuori','vendita','celle'])wk[k]+=t[k];wk.picco=Math.max(wk.picco,t.picco);}
 if(tipo==='finestre'){const m=num(a.matrice?.monte_min,0),per=a.matrice?.monte_per==='giorno';wk.monte=per?m*DAYS.filter(g=>days[g].celle).length:m;
  const cap=DAYS.reduce((z,g)=>z+days[g].celle*gran*Math.max(1,num(a.persone_max,1)),0);wk.capienza=cap;
  if(wk.monte>cap)inc.push({g:'',sl:-1,tipo:'monte',msg:`Il monte ore (${Math.round(wk.monte/0.6)/100} h) non entra nelle celle consentite (${Math.round(cap/0.6)/100} h con ${Math.max(1,num(a.persone_max,1))} persone al massimo).`});
  if(per)for(const g of DAYS)if(days[g].celle&&m>days[g].celle*gran*Math.max(1,num(a.persone_max,1)))inc.push({g,sl:-1,tipo:'monte',msg:`${g}: il monte del giorno non entra nelle celle consentite.`});}
 const seen=new Set(),uniq=inc.filter(x=>{const k=x.tipo==='chiuso'?x.g+'|chiuso':x.msg;if(seen.has(k))return false;seen.add(k);return true;});
 return {days,week:wk,incompatibili:uniq,abilitati:el,hidden};}
return {granOf,rows,cellsOf,bandsFrom,parseVal,fmtVal,apply,write,fill,fillFrom,toTSV,pasteTSV,copyDay,eligible,totals,DAYS};
});
