/* Fase 12 — Presidi per reparto a fasce (modello `presidio_v95`). Fonte unica per:
 * - migrazione automatica dai campi storici (min_persone, ore_dal/ore_al, griglia presidio_ore, target_persone);
 * - scelta delle fasce di ogni data della settimana (feriali, sabato, domenica, festivi);
 * - file per Colab: ogni reparto riceve `fasce_v95` già risolte per LUN…DOM e `modalita_v95`;
 * - lettura del minimo e del desiderato per i controlli del programma (fattibilità, «Verifica e pubblica»).
 *
 * Modello (in D.gruppi_presidio[i].presidio_v95):
 *  {versione:1, attivo, modalita:'hard'|'soft'|'' (''=come regola generale), conta_commerciale, pianificato,
 *   fasce:{FERIALI:[f], SAB:[f], DOM:[f], FESTIVI:'DOM'|'GIORNO'|'chiuso'|[f]}, giorni:{LUN..VEN:[f]} (feriale diverso),
 *   legacy_sig}   con f = {dal:'HH:MM'|'' , al:'HH:MM'|'', min:int, des:int}; '' = apertura / chiusura del giorno.
 * D-395 (versione 2, Marco 21/12): per fascia obl = persone OBBLIGATORIE (Colab non scende sotto), min = PREFERIBILI
 *  (stessa priorità dei minimi, cede solo se mancano persone o ore), des = SE AVANZANO ORE; obl ≤ min ≤ des.
 *  Il reparto non ha più «obbligatorio/preferibile» per intero: vale solo spento ('off', anche dalla regola generale).
 *  Migrazione (migrate395, con lo stato): minimo obbligatorio → obl=min; preferibile → obl=0; «sempre 100%» → obl=min.
 * D-449 (Marco 29/12): per fascia due sole righe, «minimo» (min) e «vorrei» (des), ognuna con la sua regola: fisso, può scendere al
 *  90/80/70/60/50% (delle ore-persona di quella fascia nella settimana) o «se possibile». Minimo fisso = obl uguale a min; mp = % del
 *  minimo; vp = % del vorrei (100 = fisso). norma() è l'unico punto che le traduce in obl/min/des e nelle quote per Colab.
 *  p.settimane[lunedì] = {fasce,giorni} vale solo per quella settimana e non tocca la base.
 * I campi storici restano salvati (nessun dato perso). Se vengono cambiati dalla vista classica (legacy_sig diverso)
 * il reparto viene ricostruito da quelli: vale l'ultima modifica.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],FERIALI=DAYS.slice(0,5);
const TYPES=['FERIALI','SAB','DOM','FESTIVI'];
const int=(v,d=0)=>{const n=parseInt(v,10);return Number.isFinite(n)?n:d;};
const up=v=>String(v??'').trim().toUpperCase();
const clock=v=>{const m=String(v??'').trim().match(/^(\d{1,2})[:.](\d{2})$/);if(!m)return null;const h=+m[1],mi=+m[2];if(h>24||mi>59||(h===24&&mi))return null;return String(h).padStart(2,'0')+':'+String(mi).padStart(2,'0');};
const tm=s=>{const c=clock(s);if(!c)return null;const[h,m]=c.split(':');return(+h)*60+(+m);};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const clone=o=>JSON.parse(JSON.stringify(o));
const START=-1,END=24*60+1;// '' = apertura / chiusura
const sOf=f=>f.dal===''?START:tm(f.dal),eOf=f=>f.al===''?END:tm(f.al);

function fascia(dal,al,min,des,obl){const m=Math.max(0,int(min,0));return{dal:dal?clock(dal)||'':'',al:al?clock(al)||'':'',min:m,des:Math.max(m,int(des,m)),...(obl!==undefined?{obl:Math.min(m,Math.max(0,int(obl,0)))}:{})};}
/** D-449: regola del minimo e del vorrei: 100 = fisso, 50-90 = può scendere fino a quella %, 0 = se possibile. */
const quota=v=>{const n=int(v,0);return n>0&&n<100?n:0;};
const regolaMin=f=>int(f.min,0)>0&&int(f.obl,0)>=int(f.min,0)?100:quota(f.mp);
const regolaDes=f=>int(f.vp,0)===100?100:quota(f.vp);
function setRegola(f,cosa,v){const n=int(v,0);if(cosa==='min'){f.obl=n===100?int(f.min,0):0;if(quota(n))f.mp=n;else delete f.mp;}else if(n===100||quota(n))f.vp=n;else delete f.vp;return f;}
function setPersone(f,cosa,v){const n=Math.max(0,int(v,0));if(cosa==='min'){const fisso=regolaMin(f)===100||(!int(f.min,0)&&f.mp==null);f.min=n;f.des=Math.max(n,int(f.des,0));f.obl=fisso?n:Math.min(n,int(f.obl,0));}else f.des=n;return f;}
/** Fascia pronta per il calcolo e per i controlli: {min,des,obl,pm,pd}. «Vorrei» fisso = tutto obbligatorio. */
function norma(f){const min=Math.max(0,int(f.min,0)),des=Math.max(min,int(f.des,0)),obl=Math.min(min,Math.max(0,int(f.obl,0)));
 if(regolaDes(f)===100&&des>0)return{min:des,des,obl:des,pm:0,pd:0};
 return{min,des,obl,pm:min>obl?quota(f.mp):0,pd:des>min?quota(f.vp):0};}
/** Fasce valide in quella settimana: quelle riviste solo per lei, altrimenti la base. */
const perSettimana=(p,ws)=>{const w=p?.settimane?.[ws];return w&&typeof w==='object'?{...p,fasce:w.fasce||p.fasce,giorni:w.giorni||{}}:p;};
function rivedi(p,ws){if(!p.settimane||typeof p.settimane!=='object')p.settimane={};if(!p.settimane[ws])p.settimane[ws]=clone({fasce:p.fasce,giorni:p.giorni||{}});return p.settimane[ws];}
function tornaBase(p,ws){if(p?.settimane){delete p.settimane[ws];if(!Object.keys(p.settimane).length)delete p.settimane;}}
// ---------- «Tutti i giorni» e «Giorno diverso» (Marco 31/12) ----------
/* Solo un modo di leggere e scrivere gli stessi dati: FERIALI fa da riga generale (GEN); un giorno è a parte se ha numeri suoi
 * o se la persona lo ha appena separato (div). Niente si converte: finché non si cambia una riga il dato resta identico. */
const canone=L=>JSON.stringify(sortF(L||[]).map(f=>[f.dal,f.al,int(f.min,0),int(f.des,0),int(f.obl,0),regolaMin(f),regolaDes(f),!!f.ind]));
const NOMI={LUN:'Lunedì',MAR:'Martedì',MER:'Mercoledì',GIO:'Giovedì',VEN:'Venerdì',SAB:'Sabato',DOM:'Domenica',FESTIVI:'Festivi'},CORTI={LUN:'Lun',MAR:'Mar',MER:'Mer',GIO:'Gio',VEN:'Ven',SAB:'Sab',DOM:'Dom'};
/** Righe da mostrare: [{k:'GEN'|giorno|'FESTIVI', nome, giorni, fasce (null = i festivi rimandano ad altro), fest}] */
function gruppi(q,div,festa=true){const F=q.fasce.FERIALI||[],c=canone(F),sep=new Set(div||[]),out=[],insieme=[];const FS=q.fasce.FESTIVI??'DOM';
 for(const d of DAYS){const L=d==='SAB'||d==='DOM'?q.fasce[d]||[]:q.giorni?.[d]||F;if(canone(L)!==c||sep.has(d))out.push({k:d,nome:NOMI[d],giorni:[d],fasce:L});else insieme.push(d);}
 const prop=Array.isArray(FS),mostraF=prop?canone(FS)!==c||sep.has('FESTIVI'):FS==='chiuso'||(FS==='GIORNO'&&out.length>0);
 const dom=out.find(x=>x.k==='DOM');if(FS==='DOM'&&dom)dom.nome='Domenica e festivi';
 if(mostraF&&festa)out.push({k:'FESTIVI',nome:'Festivi',giorni:['DOM'],fasce:prop?FS:null,fest:prop?'PROPRIE':FS});
 let nome='Tutti i giorni';if(insieme.length<7){const i=insieme.map(d=>DAYS.indexOf(d)),fila=i.length>2&&i.at(-1)-i[0]===i.length-1;nome=!i.length?'Altri giorni':fila?CORTI[insieme[0]]+'–'+CORTI[insieme.at(-1)]:'Altri giorni';if(dom&&prop&&!mostraF)nome+=' e festivi';}
 // nessun giorno segue la riga generale: non la si mostra (il dato resta)
 return(insieme.length?[{k:'GEN',nome,giorni:insieme,fasce:F}]:[]).concat(out);}
/** Cambia le fasce di una riga: fn(elenco) lo modifica. Con GEN si aggiornano anche i giorni che la seguivano, e solo quelli. */
function cambia(q,k,fn,div){if(!q.giorni)q.giorni={};
 if(k==='GEN'){const seg=(gruppi(q,div).find(x=>x.k==='GEN')||{giorni:[]}).giorni,FS=q.fasce.FESTIVI,fe=Array.isArray(FS)&&canone(FS)===canone(q.fasce.FERIALI)&&!(div||[]).includes('FESTIVI');
  // un feriale separato ma ancora uguale prende la sua copia, così non segue più
  for(const d of FERIALI)if(!seg.includes(d)&&!q.giorni[d])q.giorni[d]=clone(q.fasce.FERIALI||[]);
  const L=q.fasce.FERIALI=q.fasce.FERIALI||[];fn(L);for(const d of seg)if(d==='SAB'||d==='DOM')q.fasce[d]=clone(L);else delete q.giorni[d];if(fe)q.fasce.FESTIVI=clone(L);return L;}
 let L;if(k==='SAB'||k==='DOM')L=q.fasce[k]=q.fasce[k]||[];else if(k==='FESTIVI')L=q.fasce.FESTIVI=Array.isArray(q.fasce.FESTIVI)?q.fasce.FESTIVI:[];else L=q.giorni[k]=q.giorni[k]||clone(q.fasce.FERIALI||[]);
 fn(L);return L;}
/** Il giorno torna a seguire la riga generale. */
function riunisci(q,k){if(k==='SAB'||k==='DOM')q.fasce[k]=clone(q.fasce.FERIALI||[]);else if(k==='FESTIVI')q.fasce.FESTIVI='DOM';else if(q.giorni)delete q.giorni[k];}
/** La settimana chiede cose diverse dalla base? */
function diversa(p,ws){const w=p?.settimane?.[ws];if(!w)return false;const v=q=>{const F=q.fasce.FESTIVI??'DOM',g=d=>canone(q.giorni?.[d]||q.fasce.FERIALI);return JSON.stringify([FERIALI.map(g),canone(q.fasce.SAB),canone(q.fasce.DOM),Array.isArray(F)?canone(F):F==='DOM'?canone(q.fasce.DOM):F]);};
 return v({fasce:w.fasce||p.fasce,giorni:w.giorni||{}})!==v(p);}
function sortF(list){return list.slice().sort((a,b)=>sOf(a)-sOf(b));}

// ---------- migrazione dai campi storici ----------
function gridActive(g){const po=g.presidio_ore;const pos=!!po&&typeof po==='object'&&Object.values(po).some(d=>d&&typeof d==='object'&&Object.values(d).some(v=>int(v,0)>0));
 return g.presidio_ore_attivo===undefined?pos:g.presidio_ore_attivo===true;}
/** Target storico davvero scelto dal direttore. La vista classica scriveva da sola target_persone = righe (numero di righe
 * della griglia turni) e l'esportazione lo mandava a Colab come obiettivo: quel valore automatico non è un desiderato. */
function legacyTarget(g){const t=int(g.target_persone,0);return t>0&&!(g.righe!=null&&t===int(g.righe,-1))?t:0;}
function legacySig(g){const grid={};if(gridActive(g))for(const d of DAYS){const x=(g.presidio_ore||{})[d]||{};const k=Object.keys(x).filter(h=>int(x[h],0)>0).sort();if(k.length)grid[d]=k.map(h=>h+'='+int(x[h],0)).join(',');}
 return JSON.stringify([gridActive(g),grid,int(g.min_persone??g.min,1),clock(g.ore_dal)||'',clock(g.ore_al)||'',legacyTarget(g)]);}
function clip(list,a,b){// limita alle ore_dal/ore_al storiche
 return list.map(f=>{let s=sOf(f),e=eOf(f);if(a!=null&&s<a)s=a;if(b!=null&&e>b)e=b;return s<e?{...f,dal:s===START?'':hm(s),al:e===END?'':hm(e)}:null;}).filter(Boolean);}
function fillTarget(list,T){// target storico: valeva su tutta l'apertura, anche dove il minimo era 0
 if(!(T>0))return list;const out=[];let cur=START;
 for(const f of sortF(list)){const s=sOf(f);if(s>cur)out.push(fascia(cur===START?'':hm(cur),hm(s),0,T));out.push({...f,des:Math.max(f.min,T)});cur=eOf(f);}
 if(cur<END)out.push(fascia(cur===START?'':hm(cur),'',0,T));return out;}
function legacyDay(g,d){const a=tm(g.ore_dal),b=tm(g.ore_al);let list=[];
 if(gridActive(g)){const x=(g.presidio_ore||{})[d]||{};const hs=Object.keys(x).map(h=>[tm(h),int(x[h],0)]).filter(([h,v])=>h!=null&&v>0).sort((p,q)=>p[0]-q[0]);
  for(const [h,v] of hs){const last=list[list.length-1];if(last&&tm(last.al)===h&&last.min===v)last.al=hm(h+60);else list.push(fascia(hm(h),hm(h+60),v,v));}}
 else{const M=Math.max(0,int(g.min_persone??g.min,1));if(M>0)list.push(fascia('','',M,M));}
 return fillTarget(clip(list,a,b),legacyTarget(g));}
function fromLegacy(g){const per=Object.fromEntries(DAYS.map(d=>[d,legacyDay(g,d)]));
 const key=d=>JSON.stringify(per[d]),count={};FERIALI.forEach(d=>count[key(d)]=(count[key(d)]||0)+1);
 const best=FERIALI.reduce((p,d)=>count[key(d)]>count[key(p)]?d:p,'LUN');
 const giorni={};FERIALI.forEach(d=>{if(key(d)!==key(best))giorni[d]=per[d];});
 return{versione:1,attivo:g.vincolo_min_attivo!==false,modalita:'',conta_commerciale:g.segue_curva_ingressi!==false,pianificato:!g.escludi,
  fasce:{FERIALI:per[best],SAB:per.SAB,DOM:per.DOM,FESTIVI:'GIORNO'},giorni,legacy_sig:legacySig(g),migrato:true};}
function blank(){return{versione:2,attivo:true,modalita:'',conta_commerciale:true,pianificato:true,fasce:{FERIALI:[],SAB:[],DOM:[],FESTIVI:'DOM'},giorni:{},legacy_sig:null};}
/** Garantisce il modello del reparto; ricostruisce dai campi storici se mancano o se la vista classica li ha cambiati. */
function ensure(g){if(!g||typeof g!=='object')return null;const p=g.presidio_v95;
 if(!p||typeof p!=='object'||(p.legacy_sig!=null&&p.legacy_sig!==legacySig(g)))g.presidio_v95=fromLegacy(g);
 else if(p.legacy_sig==null)p.legacy_sig=legacySig(g);
 return g.presidio_v95;}
function ensureAll(D){for(const g of D?.gruppi_presidio||[]){ensure(g);migrate395(g,D);}migraCassa(D);return D;}
/** Reparti cassa: «CASSA» oppure un reparto con «Reparto cassa» acceso, qualunque nome abbia. */
const eCassa=g=>!!g&&(!!g.solo_cassa||String(g.nome||'').trim().toUpperCase()==='CASSA');
const repartiCassa=D=>(D?.gruppi_presidio||[]).filter(eCassa).map(g=>g.nome);
/** D-407 (Marco 23/12): l'indennità di cassa non esiste più, conta l'abilitazione al reparto cassa. Chi aveva solo l'indennità viene
 *  abilitato ai reparti cassa e il vecchio campo sparisce; senza un reparto cassa il campo resta (nessun dato perso) finché non c'è. */
function migraCassa(D){const C=repartiCassa(D);if(!C.length)return 0;let n=0;const up=x=>String(x||'').trim().toUpperCase();
 for(const p of Object.values(D.turni_db||{})){if(!p||p.indennita_cassa===undefined)continue;if(p.indennita_cassa){const has=new Set([p.gruppo_presidio,...(p.reparti_abilitati||[])].map(up)),add=C.filter(g=>!has.has(up(g)));
   if(add.length){p.reparti_abilitati=[...(p.reparti_abilitati||[]),...add];n++;}}delete p.indennita_cassa;}return n;}
/** La persona può stare in un reparto cassa? (lista, stampe, resoconti) */
const inCassa=(D,p)=>{const s=new Set([p?.gruppo_presidio,...(p?.reparti_abilitati||[])].map(x=>String(x||'').trim().toUpperCase()));return !!p?.indennita_cassa||repartiCassa(D).some(g=>s.has(String(g).trim().toUpperCase()));};
const isV2=gd=>!!(gd&&(gd.v395===true||(gd.presidio_v95&&gd.presidio_v95.versione>=2)));
function lists(p){const out=[p.fasce.FERIALI,p.fasce.SAB,p.fasce.DOM];if(Array.isArray(p.fasce.FESTIVI))out.push(p.fasce.FESTIVI);for(const k of Object.keys(p.giorni||{}))out.push(p.giorni[k]);return out.filter(Array.isArray);}
/** D-395: converte il reparto in obbligatorio/preferibile per fascia senza cambiare cosa chiede oggi a Colab. */
function migrate395(g,state){const p=g?.presidio_v95;if(!p||p.versione>=2)return false;
 const def=generalMode(state,g),m=modeOf(g,def),pct=reducedPct(g,def);
 for(const L of lists(p))for(const f of L){const mn=Math.max(0,int(f.min,0));f.obl=(m==='hard'&&!pct)||(pct&&f.ind)?mn:0;delete f.ind;}
 // reparto messo «obbligatorio» a mano: le obbligatorie restano rigide anche nell'orario garantito (prima: IMPOSSIBILE)
 if(String(p.modalita||'').toLowerCase()==='hard'&&!pct)p.obl_rigide=true;
 p.modalita=m==='off'&&p.modalita==='off'?'off':'';p.versione=2;
 // copertura ridotta: prima valeva solo con minimo obbligatorio; ora vale sulla parte preferibile
 if(!pct&&p.copertura_pct!=null&&int(p.copertura_pct,100)<100)p.copertura_pct=100;
 return true;}
/** Allinea i campi storici letti da altre parti del programma (esclusione, curva, minimo attivo). */
function syncLegacy(g){const p=g.presidio_v95;if(!p)return;g.vincolo_min_attivo=!!p.attivo;g.segue_curva_ingressi=!!p.conta_commerciale;g.escludi=!p.pianificato;}

// ---------- fasce di una data ----------
const DATE=new Map();
function dateOf(ws,i){const k=ws+'|'+i;let v=DATE.get(k);if(v===undefined){v=dateOf0(ws,i);if(DATE.size<5000)DATE.set(k,v);}return v;}
function dateOf0(ws,i){const d=new Date(String(ws)+'T00:00:00');if(isNaN(d))return'';d.setDate(d.getDate()+i);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
const FEST=()=>root.GOPVFestivi||(typeof require==='function'?(()=>{try{return require('./festivi95.js');}catch(_){return null;}})():null);
function festivoFn(state){const F=FEST(),S=state||(typeof D!=='undefined'?D:root.D);return F?ds=>F.nome(ds,S):()=>null;}
function typeOf(p,d,festivo){if(festivo&&p.fasce.FESTIVI!=='GIORNO')return'FESTIVI';return d==='SAB'||d==='DOM'?d:(p.giorni?.[d]?d:'FERIALI');}
function dayFasce(p,d,festivo){const t=typeOf(p,d,festivo);
 if(t==='FESTIVI'){const v=p.fasce.FESTIVI;if(v==='chiuso')return[];if(v==='DOM')return p.fasce.DOM||[];return Array.isArray(v)?v:[];}
 if(t==='FERIALI')return p.fasce.FERIALI||[];if(t==='SAB'||t==='DOM')return p.fasce[t]||[];return p.giorni[d]||[];}
/** Fasce per LUN…DOM della settimana (festivi risolti sulle date reali). */
function weekFasce(p,weekStart,isFest,state){p=perSettimana(p,weekStart);const f=isFest||festivoFn(state),out={},fest=[];
 DAYS.forEach((d,i)=>{const ds=dateOf(weekStart,i),fe=ds?f(ds):null;if(fe)fest.push(d);const L=dayFasce(p,d,!!fe),t=typeOf(p,d,!!fe);
  out[d]=sortF(L).filter(x=>x.min>0||x.des>0).map(x=>{if(!(p.versione>=2))return{dal:x.dal,al:x.al,min:x.min,des:Math.max(x.min,x.des),...(x.ind&&x.min>0?{inderogabile:true}:{})};
   const n=norma(x);return{dal:x.dal,al:x.al,min:n.min,des:n.des,obl:n.obl,...(n.pm?{pct_min:n.pm}:{}),...(n.pd?{pct_des:n.pd}:{}),...(n.pm||n.pd?{k:t+'#'+(L.indexOf(x)+1)}:{})};});});
 return{fasce:out,festivi:fest};}

// ---------- file per Colab ----------
function compileGroup(pg,g,weekStart,isFest,state){const p=ensure(g);if(!p)return pg;const w=weekFasce(p,weekStart,isFest,state);
 Object.assign(pg,{fasce_v95:w.fasce,festivi_v95:w.festivi,modalita_v95:p.modalita||'',vincolo_min_attivo:!!p.attivo,segue_curva_ingressi:!!p.conta_commerciale,
  // i campi storici non devono contare due volte: il motore usa solo fasce_v95
  min:0,target:0,presidio_ore_attivo:false,presidio_ore:{},ore_dal:'',ore_al:''});
 // D-395: obbligatorio per fascia (obl, vincolo) + preferibile (min, morbido con la priorità dei minimi): reparto 'soft' o 'off'
 if(p.versione>=2){pg.v395=true;pg.modalita_v95=modeOf(g,generalMode(state,g));}else delete pg.v395;
 if(pg.v395&&p.obl_rigide)pg.obl_rigide_v395=true;else delete pg.obl_rigide_v395;
 // D-180: copertura ridotta accettata. Minimo obbligatorio + soglia < 100% = minimo flessibile fascia per fascia
 // (modalita_v95 'soft') con un vincolo obbligatorio sul totale della settimana (copertura_min_pct_v96, motore v96.1).
 delete pg.copertura_min_pct_v96;const r=reducedPct(g,generalMode(state,g));if(r){pg.modalita_v95='soft';pg.copertura_min_pct_v96=r;}
 return pg;}
function compilePayload(D,payload,isFest){if(!payload)return payload;ensureAll(D);const by={};for(const g of D?.gruppi_presidio||[])by[up(g.nome)]=g;
 const ws=payload.week_start||D?.week_start;
 payload.gruppi_presidio=(payload.gruppi_presidio||[]).filter(pg=>{const g=by[up(pg.nome)];return !(g&&g.presidio_v95&&!g.presidio_v95.pianificato);});
 for(const pg of payload.gruppi_presidio){const g=by[up(pg.nome)];if(g)compileGroup(pg,g,ws,isFest,D);}
 // D-396: peso % dei reparti sulla curva ingressi oltre i minimi (predefinito: quota delle preferibili, calcolata dal motore)
 if(D?.presidio_peso_v396!==false)payload.peso_reparti_v396=true;else delete payload.peso_reparti_v396;
 for(const pg of payload.gruppi_presidio){const g=by[up(pg.nome)],v=g?.presidio_v95?.peso;if(pg.v395&&v!=null&&v!==''&&isFinite(+v))pg.peso_v396=Math.max(0,Math.min(100,Math.round(+v)));else delete pg.peso_v396;}
 payload.presidi_reparto_v95=true;payload.vorrei_v448=true;// D-449: il «vorrei» conta nel fabbisogno e divide le persone in più
 {const Z=root.GOPVZone445||(typeof require==='function'?(()=>{try{return require('./zone445.js');}catch(_){return null;}})():null),L=Z?.perColab(D)||[];if(L.length)payload.zone_insieme_v445=L;else delete payload.zone_insieme_v445;}// D-445
 return payload;}
/** D-396: peso % automatico per reparto = quota delle ore-persona del «vorrei» (cassa esclusa), come il motore. */
function autoPesi(D,openFn){ensureAll(D);const m={};let tot=0,fixed=0;
 for(const g of D?.gruppi_presidio||[]){const p=g.presidio_v95;if(!p||!isV2(g)||!p.attivo||!p.pianificato||!p.conta_commerciale)continue;
  {const pv=p.peso;if(pv!=null&&pv!==''&&isFinite(+pv)){fixed+=Math.max(0,Math.min(100,+pv));continue;}}
  if(up(g.nome)==='CASSA'||g.solo_cassa)continue;
  let s=0;for(const d of DAYS){const o=openFn?openFn(d):[540,1200];if(!o)continue;for(const f of dayFasce(perSettimana(p,D?.week_start),d,false)||[]){const a=f.dal===''?o[0]:tm(f.dal),b=f.al===''?o[1]:(f.al==='24:00'?1440:tm(f.al));if(a!=null&&b!=null&&b>a)s+=norma(f).des*(b-a);}}
  m[g.nome]=s;tot+=s;}
 const rest=Math.max(0,100-fixed),out={};for(const k in m)out[k]=tot>0?Math.round(rest*m[k]/tot):0;return out;}

/** D-449: divide `tot` persone tra i reparti come il motore (_v448_riparto): prima i minimi, poi i «vorrei» partendo da chi ne ha
 *  coperto la parte più piccola, poi il resto in parti uguali. voci {nome:{min,des,cassa}}; la cassa solo fino al suo «vorrei»;
 *  un reparto senza «vorrei» suo conta come la media degli altri. */
function riparto(tot,voci){const N=Object.keys(voci).filter(k=>voci[k].des>0),scritti=N.filter(k=>voci[k].des>voci[k].min&&!voci[k].cassa).map(k=>voci[k].des),media=scritti.length?Math.floor(scritti.reduce((a,b)=>a+b,0)/scritti.length):0;
 const des={},out={};for(const k of N){const v=voci[k];des[k]=v.des<=v.min&&!v.cassa&&media?Math.max(v.min,media):v.des;out[k]=0;}
 const primo=(L,f)=>L.reduce((a,b)=>{const x=f(a),y=f(b);return y<x-1e-9||(Math.abs(y-x)<=1e-9&&(des[b]>des[a]||(des[b]===des[a]&&b<a)))?b:a;});
 for(let i=0;i<Math.max(0,Math.floor(tot));i++){let L=N.filter(k=>out[k]<voci[k].min),g;if(L.length)g=primo(L,k=>out[k]/Math.max(1,voci[k].min));
  else if((L=N.filter(k=>out[k]<des[k])).length)g=primo(L,k=>out[k]/Math.max(1,des[k]));else if((L=N.filter(k=>!voci[k].cassa)).length)g=primo(L,k=>out[k]-Math.max(voci[k].min,des[k]));else break;out[g]++;}
 return out;}

// ---------- lettura per i controlli ----------
function fasciaAt(list,sl,open){for(const f of list||[]){const a=f.dal===''?open[0]:tm(f.dal),b=f.al===''?open[1]:(f.al==='24:00'?1440:tm(f.al));if(a!=null&&b!=null&&a<=sl&&sl<b)return f;}return null;}
/** {min,des} del reparto alla fascia; null = reparto con i campi storici (usare la logica precedente). */
function reqAt(gd,d,sl,open,weekStart,isFest,state){if(!gd||!open)return null;let list;
 if(gd.fasce_v95&&typeof gd.fasce_v95==='object'){if(gd.vincolo_min_attivo===false)return{min:0,des:0};list=gd.fasce_v95[d]||[];}
 else if(gd.presidio_v95&&typeof gd.presidio_v95==='object'){const p=perSettimana(gd.presidio_v95,weekStart);if(!p.attivo)return{min:0,des:0};const ds=dateOf(weekStart,DAYS.indexOf(d));list=dayFasce(p,d,!!(ds&&(isFest||festivoFn(state))(ds)));}
 else return null;
 const f=fasciaAt(list,sl,open);if(!f)return{min:0,des:0};
 if(isV2(gd)){const pl=!!gd.fasce_v95,n=pl?{min:Math.max(0,int(f.min,0)),des:Math.max(int(f.min,0),int(f.des,0)),pm:quota(f.pct_min),pd:quota(f.pct_des)}:norma(f);
  const r={min:n.min,des:n.des,obl:pl?Math.min(n.min,Math.max(0,int(f.obl,0))):n.obl,v2:true};if(f.ind||f.inderogabile)r.ind=true;
  if(n.pm)r.pm=n.pm;if(n.pd)r.pd=n.pd;if(n.pm||n.pd)r.k=f.k||(typeOf(gd.presidio_v95,d,false)+'#'+(list.indexOf(f)+1));return r;}
 const r={min:Math.max(0,int(f.min,0)),des:Math.max(int(f.min,0),int(f.des,0))};if(f.ind||f.inderogabile)r.ind=true;
 if(r.ind)r.obl=r.min;return r;}
/** Modalità del minimo del reparto: la sua, altrimenti quella generale. */
function modeOf(gd,def){if(gd?.presidio_v95?.versione>=2&&gd.modalita_v95==null){const own=String(gd.presidio_v95.modalita||'').toLowerCase();return own==='off'||String(def||'').toLowerCase()==='off'?'off':'soft';}
 const m=String(gd?.modalita_v95??gd?.presidio_v95?.modalita??'').toLowerCase();return['hard','soft','off'].includes(m)?m:def;}
// ---------- copertura ridotta accettata (D-180) ----------
const PCTS=[100,90,80,70,60,50];
/** Percentuale delle ore-persona del minimo che il reparto deve comunque avere nella settimana (100 = tutto il minimo). */
function pctOf(g){const v=int(g?.copertura_min_pct_v96??g?.presidio_v95?.copertura_pct,100);return v>=1&&v<100?v:100;}
/** Modalità generale (Regole) per il reparto: cassa_min per la cassa, presidio_min_reparto per gli altri. */
function generalMode(state,g){const v=state?.scheduler_cfg?.rules_v61?.vincoli||{},cash=!!g?.solo_cassa||up(g?.nome)==='CASSA';
 return String((cash?v.cassa_min:v.presidio_min_reparto)||'hard').toLowerCase();}
/** Soglia attiva: solo per un minimo obbligatorio con percentuale < 100. Nel file per Colab è già risolta. */
function reducedPct(g,def){if(!g)return null;if(g.copertura_min_pct_v96!=null){const v=int(g.copertura_min_pct_v96,100);return v>=1&&v<100?v:null;}
 const p=pctOf(g);if(isV2(g))return p<100&&modeOf(g,def||'hard')!=='off'?p:null;return p<100&&modeOf(g,def||'hard')==='hard'?p:null;}
/** «Modifica il minimo per questa fascia» (una settimana): imposta il minimo in [ora, ora+60) nel file per Colab. */
function overrideHour(pg,d,ora,minimo,open){if(!pg?.fasce_v95||!open)return false;const h=tm(ora);if(h==null)return false;
 const a=Math.max(h,open[0]),b=Math.min(h+60,open[1]);if(a>=b)return false;const out=[];let des=minimo,obl=null;
 for(const f of pg.fasce_v95[d]||[]){const s=f.dal===''?open[0]:tm(f.dal),e=f.al===''?open[1]:tm(f.al);
  if(e<=a||s>=b){out.push({...f});continue;}des=Math.max(des,int(f.des,0));if(f.obl!=null)obl=Math.min(obl==null?Infinity:obl,int(f.obl,0));
  if(s<a)out.push({...f,dal:hm(s),al:hm(a)});if(e>b)out.push({...f,dal:hm(b),al:hm(e)});}
 const nf={dal:hm(a),al:hm(b),min:Math.max(0,int(minimo,0)),des:Math.max(int(minimo,0),minimo>0?des:0)};if(pg.v395)nf.obl=Math.min(nf.min,obl==null||obl===Infinity?0:obl);out.push(nf);
 pg.fasce_v95[d]=out.sort((x,y)=>tm(x.dal||'00:00')-tm(y.dal||'00:00'));return true;}

// ---------- validazione (testi per il direttore) ----------
function validate(list){const errs=[];const L=list||[];
 L.forEach((f,i)=>{const n=i+1;if(f.dal!==''&&tm(f.dal)==null)errs.push(`Fascia ${n}: «Dalle» non valido (scrivi ad esempio 09:30).`);
  if(f.al!==''&&tm(f.al)==null)errs.push(`Fascia ${n}: «Alle» non valido (scrivi ad esempio 20:00).`);
  if(sOf(f)>=eOf(f))errs.push(`Fascia ${n}: «Alle» deve essere dopo «Dalle».`);
  if(!(int(f.min,-1)>=0&&int(f.min,-1)<=30))errs.push(`Fascia ${n}: le persone vanno da 0 a 30.`);
  if(int(f.obl,0)>int(f.min,0))errs.push(`Fascia ${n}: le persone fisse non possono essere più del minimo.`);
  if(int(f.des,0)<int(f.min,0))errs.push(`Fascia ${n}: «Vorrei» non può essere più basso del minimo.`);});
 const s=sortF(L);for(let i=1;i<s.length;i++)if(sOf(s[i])<eOf(s[i-1]))errs.push(`Le fasce ${s[i-1].dal||'apertura'}–${s[i-1].al||'chiusura'} e ${s[i].dal||'apertura'}–${s[i].al||'chiusura'} si sovrappongono: in ogni momento vale una sola fascia.`);
 return errs;}

const api={riparto,regolaMin,regolaDes,setRegola,setPersone,norma,perSettimana,rivedi,tornaBase,gruppi,cambia,riunisci,diversa,canone,NOMI,eCassa,repartiCassa,migraCassa,inCassa,autoPesi,DAYS,TYPES,isV2,migrate395,fascia,legacySig,fromLegacy,blank,ensure,ensureAll,syncLegacy,dayFasce,weekFasce,typeOf,compileGroup,compilePayload,reqAt,modeOf,pctOf,reducedPct,generalMode,PCTS,overrideHour,validate,dateOf,clock,tm,sortF,clone};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV95Presidi=api;
})(typeof window!=='undefined'?window:globalThis);
