/* Shared validation of the current week. The desktop server runs this same
   routine on the submitted schedule; no client verdict is trusted. */
(function(root){
'use strict';
const V='v71_COLLAUDO_COMPLETO',DAYS70=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const endTime=t=>t==='24:00'?1440:pt(t);
// 22/12: il controllo legge gli stessi pochi orari centinaia di migliaia di volte (una proposta di sostituzione = decine di
// controlli completi): gli orari già letti si tengono in memoria. Stesso risultato, solo più veloce.
const PT=new Map();
const pt=t=>{const s=String(t||'');let v=PT.get(s);if(v!==undefined)return v;const m=s.trim().match(/^([01]\d|2[0-3]):([0-5]\d)$/);v=m?Number(m[1])*60+Number(m[2]):-1;if(PT.size<5000)PT.set(s,v);return v;};
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA/;
// v95: fasce per reparto (presidi95.js, fonte unica)
// v330: calendario annuale (periodi, settimana, festività, giorno) prima degli eventi del giorno
const CAL=()=>root.GOPVCal||(typeof require==='function'?(()=>{try{return require('./calendario330.js');}catch(_){return null;}})():null);
const P95=()=>root.GOPV95Presidi||(typeof require==='function'?(()=>{try{return require('./presidi95.js');}catch(_){return null;}})():null);
// EV-03/EV-10 (mandato 12/12): attività operative e modello unico del tempo. Senza attività nessun conteggio cambia.
const RS=()=>root.GOPVRisorse||(typeof require==='function'?(()=>{try{return require('./risorse100.js');}catch(_){return null;}})():null);

function _normStatoPermesso(stato){
  const s=String(stato||'da_approvare').trim().toLowerCase();
  if(['approvato','approvata','approved','accettato','accettata'].includes(s)) return 'approvato';
  if(['respinto','respinta','rifiutato','rifiutata','rejected','declined','negato','negata'].includes(s)) return 'respinto';
  return 'da_approvare';
}
function pendingPermits(D){
  const out=[];
  const seen=new Set();
  if(!D.week_start) return out;

  const lun=new Date(D.week_start+'T00:00:00');
  const dom=new Date(lun); dom.setDate(lun.getDate()+6);
  const ymd=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const weekStart=ymd(lun);
  const weekEnd=ymd(dom);
  const dayMap={};
  DAYS70.forEach((g,gi)=>{
    const d=new Date(lun); d.setDate(lun.getDate()+gi);
    dayMap[ymd(d)]=g;
  });
  const inWeek=key=>!!key && key>=weekStart && key<=weekEnd;
  const overlapsWeek=(dal,al)=>{
    if(!dal) return false;
    const a=dal;
    const b=al||dal;
    return !(b<weekStart || a>weekEnd);
  };
  const addPending=(nome,key,entry,source)=>{
    if(!nome || !inWeek(key)) return;
    const dedupe=`${String(nome).toUpperCase()}|${key}|PERMESSO`;
    if(seen.has(dedupe)) return;
    seen.add(dedupe);
    out.push({
      nome,
      giorno:dayMap[key]||'',
      data:key,
      ore:Math.round((parseFloat(entry?.ore||0)||0)*100)/100,
      note:entry?.note||'',
      tipo_richiesta:entry?.tipo_richiesta||entry?.tipo||'',
      source:source||''
    });
  };

  // 1) Calendario annuale: controlla solo i 7 giorni della settimana che stai esportando.
  if(D.ferie_annuali){
    Object.entries(dayMap).forEach(([key,g])=>{
      const anno=key.slice(0,4);
      const annoObj=D.ferie_annuali?.[anno];
      if(!annoObj) return;
      Object.entries(annoObj).forEach(([nome,giorni])=>{
        const e=giorni?.[key];
        if(e && e.tipo==='PERM.RICHIES.' && _normStatoPermesso(e.stato)==='da_approvare'){
          addPending(nome,key,e,'calendario');
        }
      });
    });
  }

  // 2) Archivio richieste: blocca l'export solo se la richiesta pending interseca la settimana selezionata.
  (D.richieste_ferie||[]).forEach(r=>{
    const tipo=String(r?.tipo||'').toLowerCase();
    if(tipo && !tipo.includes('permesso')) return;
    if(_normStatoPermesso(r?.stato)!=='da_approvare') return;
    if(!overlapsWeek(r.data_dal,r.data_al)) return;
    Object.keys(dayMap).forEach(key=>{
      if(key>=(r.data_dal||'') && key<=(r.data_al||r.data_dal||'')){
        addPending(r.dipendente,key,r,'archivio');
      }
    });
  });

  return out.sort((a,b)=>a.data.localeCompare(b.data)||String(a.nome).localeCompare(String(b.nome)));
}

function rawSegments(row){
  const out=[];
  for(let i=1;i<=4;i++){
    const av=String(row?.['e'+i]||'').trim(),bv=String(row?.['u'+i]||'').trim();
    if(!av&&!bv)continue;
    out.push({i,av,bv,a:pt(av),b:endTime(bv)});
  }
  return out;
}
// Fasce valide per riga: riutilizzate finché gli otto orari della riga sono gli stessi (la chiave si ricontrolla a ogni lettura).
const VS=new WeakMap();
function validSegments(row){if(!row||typeof row!=='object')return [];const k=row.e1+'|'+row.u1+'|'+row.e2+'|'+row.u2+'|'+row.e3+'|'+row.u3+'|'+row.e4+'|'+row.u4,c=VS.get(row);
  if(c&&c.k===k)return c.v.slice();const v=rawSegments(row).filter(s=>s.a>=0&&s.b>s.a).sort((a,b)=>a.a-b.a);VS.set(row,{k,v});return v.slice();}
function effectiveConfig(D,base=D.scheduler_cfg||{}){
 try{const C=CAL();if(C)base=C.patchConfig(D,base);}catch(e){if(typeof console!=='undefined')console.warn('Calendario annuale',e);}
 const a=D.produttivita?.annual86,week=D.week_start;
 let snapEv=null;try{const C=CAL();if(C&&C.frozen(D,week))snapEv=C.store(D)?.congelate?.[week]?.eventi||null;}catch(_){}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(week||'')||!Number.isFinite(Date.parse(week)))return base;
 let result=base;
 DAYS70.forEach((g,i)=>{
  const date=new Date(Date.parse(week)+i*86400000).toISOString().slice(0,10),y=+date.slice(0,4);
  // RS-04: settimana definitiva con fotografia degli eventi = eventi di allora, non quelli modificati dopo.
  const event=snapEv?snapEv[g]:a?.overrides?.[week]?.events?.[g]??a?.years?.[y]?.events?.[date];
  const closed=event?.type==='Chiusura', extended=pt(event?.from)>=0&&endTime(event?.to)>pt(event?.from);
  if(!closed&&!extended)return;
  if(result===base)result={...base,chiuso_gg:{...base.chiuso_gg},apertura_gg:{...base.apertura_gg},chiusura_gg:{...base.chiusura_gg}};
  result.chiuso_gg[g]=closed;
  if(extended&&!closed){result.apertura_gg[g]=event.from;result.chiusura_gg[g]=event.to;}
 });
 // D-385: trattamento delle ore dei giorni chiusi scelto nel Calendario annuale (per data / per festività; festività chiusa
 // senza scelta = «scala le ore a tutti»). Diventa chiusura_policy_gg del giorno della settimana, letto da controllo finale,
 // Prepara e motore Colab. Settimana validata/pubblicata: solo la fotografia v3; fotografia v2 o assente = regola di allora.
 try{const C=CAL();if(C?.closureTreatment){const fr=C.frozen(D,week),snap=fr?C.store(D)?.congelate?.[week]:null;
  DAYS70.forEach((g,i)=>{if(!result.chiuso_gg?.[g])return;
   const date=new Date(Date.parse(week)+i*86400000).toISOString().slice(0,10),y=+date.slice(0,4);let t=null;
   if(fr)t=snap&&Number(snap.v)>=3?(snap.days?.[i]?.chiusura_ore||null):null;
   else t=C.closureTreatment(D,date,a?.overrides?.[week]?.events?.[g]??a?.years?.[y]?.events?.[date]).v;
   if(!t||!C.ORE[t])return;
   if(result===base)result={...base};
   result.chiusura_policy_gg={...(result.chiusura_policy_gg||{}),[g]:C.ORE[t]};});}}
 catch(e){if(typeof console!=='undefined')console.warn('Giorni chiusi',e);}
 return result;
}
// RC-05: fotografia delle condizioni contrattuali applicabili a una settimana, salvata nell'archivio quando la
// settimana diventa definitiva (validata/pubblicata). Il passato si legge con le condizioni di allora, non con quelle di oggi.
const CONTRACT_FIELDS=['fte','giorni_lav_contratto','riposi_min','riposi_consecutivi','off_days_fissi','wk_disponibile','data_inizio_contratto','data_assunzione','data_fine_contratto',
 'gruppo_presidio','reparti_abilitati','escluso_presidio','chiavi_apertura','chiavi_chiusura','indennita_cassa','ore_cassa_max_sett','fless','chiusura_come_riposo','contratto_weekend','solo_weekend'];
function contractSnapshot(d){const out={};for(const [n,e] of Object.entries(d?.turni_db||{})){const x={};for(const k of CONTRACT_FIELDS)if(e?.[k]!==undefined)x[k]=JSON.parse(JSON.stringify(e[k]));out[n]=x;}return out;}
/** Condizioni di una persona per una settimana archiviata: fotografia se c'è, altrimenti quelle attuali (segnalato). */
function contractFor(d,name,k){const snap=d?.week_archive?.[k]?.contratti;if(snap&&snap[name])return {emp:snap[name],snapshot:true};if(snap&&!snap[name])return {emp:{},snapshot:true,absent:true};return {emp:d?.turni_db?.[name]||{},snapshot:false};}
// I riposi mensili seguono la data civile della domenica, non quella del lunedì.
function sundayLedger(d,name,w=d.week_start){
 const sunday=k=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(k||''))return '';const dt=new Date(k+'T00:00:00Z');if(!Number.isFinite(+dt)||dt.getUTCDay()!==1)return '';dt.setUTCDate(dt.getUTCDate()+6);return dt.toISOString().slice(0,10);};
 const date=sunday(w),dates=[],month=date.slice(0,7),noSnapshot=[];
 function classify(k,entries,final){
  const day=sunday(k);if(!day||day.slice(0,7)!==month)return 'other';
  const cf=k===w?{emp:d.turni_db?.[name]||{},snapshot:true}:contractFor(d,name,k),emp=cf.emp,event=d.ferie_annuali?.[day.slice(0,4)]?.[name]?.[day];
  if(!cf.snapshot)noSnapshot.push(k);
  const rows=(entries?.DOM||[]).filter(r=>r.dipendente===name);
  if(rows.some(r=>validSegments(r).length))return 'work';
  // D-65: giorno libero fisso la domenica o weekend non disponibile = condizione del contratto, non riposo scelto (come le ferie)
  if((emp.off_days_fissi||[]).includes('DOM')||emp.wk_disponibile===false)return 'other';
  if((emp.data_inizio_contratto||emp.data_assunzione||'')>day||(emp.data_fine_contratto&&emp.data_fine_contratto<day))return 'other';
  if(event?.tipo&&!/respint|rifiutat|annull|pending|approvare|attesa/i.test(event.stato||'')&&!event.fascia_dal&&!event.fasce_orarie?.length)return 'other';
  if(rows.some(r=>r.causale&&!/^(r|riposo|off)$/i.test(r.causale)))return 'other';
  const cfg=effectiveConfig({...d,week_start:k});
  if(cfg.chiuso_gg?.DOM)return 'other';
  if(rows.some(r=>r.riposo_esplicito||/^(r|riposo|off)$/i.test(r.causale||r.turno||'')))return 'rest';
  if(final&&Object.values(entries||{}).some(rs=>Array.isArray(rs)&&rs.some(r=>r.dipendente===name&&validSegments(r).length)))return 'rest';
  return 'blank';
 }
 for(const k of new Set([...Object.keys(d.week_archive||{}),...Object.keys(d.riposi_v94||{})])){
  if(k===w||sunday(k).slice(0,7)!==month)continue;
  const v=d.week_archive?.[k]||{},final=['validata','pubblicata'].includes(d.week_status_by_week?.[k]||v.status);
  const state=classify(k,v.entries,final);
  if(state==='rest'||(state==='blank'&&!v.entries&&(d.riposi_v94?.[k]||[]).some(it=>it.nome===name&&it.giorno==='DOM'&&it.stato==='confermato')))dates.push(sunday(k));
 }
 const cur=d.turni_db?.[name]||{},risky=(cur.off_days_fissi||[]).includes('DOM')||cur.wk_disponibile===false;
 return {date,dates:dates.sort(),current:classify(w,d.entries,false),atApproval:classify(w,d.entries,true),
  // settimane passate senza fotografia, lette con il contratto attuale: incerte solo se oggi la domenica è esclusa dal contratto
  senza_fotografia:[...new Set(noSnapshot)].sort(),incerto:risky&&noSnapshot.length>0};
}
// RS-04 (blocco C): una settimana definitiva con fotografia si controlla con le regole di reparto di allora
// (minimi e fasce per reparto in gruppi_presidio), non con quelle cambiate dopo. Vista in sola lettura: D non cambia.
function frozenView(D){try{const C=CAL();if(!C||!D?.week_start||!C.frozen(D,D.week_start))return D;const r=C.store(D)?.congelate?.[D.week_start]?.reparti;
 return Array.isArray(r)?{...D,gruppi_presidio:r}:D;}catch(_){return D;}}
function forState(D){D=frozenView(D);
const currentCfg=effectiveConfig(D);
function cfg(){return currentCfg;}
function role(row,sl){const R=row?.attivita?.length?RS():null;return R?R.slotRole(D,row,sl):null;}
function rules(){return cfg().rules_v61||{};}
// Audit coerenza 14/12 (CR-04): stato delle regole interpretato in un solo punto (disponibilita100.js GOPVDisp.ruleMode):
// sinonimi (obbligatoria/preferenziale/disattivata) riconosciuti; prima un valore diverso da 'hard' era «non obbligatoria».
const T397=()=>root.GOPVTurni397||(typeof require==='function'?(()=>{try{return require('./turni397.js');}catch(_){return null;}})():null);// D-397
const LIM=()=>root.GOPVLimiti||(typeof require==='function'?(()=>{try{return require('./limiti408.js');}catch(_){return null;}})():null);// D-408
const IFX=()=>root.GOPVIndispFisse||(typeof require==='function'?(()=>{try{return require('./indisp390.js');}catch(_){return null;}})():null);// D-408: da evitare
const Z445=()=>root.GOPVZone445||(typeof require==='function'?(()=>{try{return require('./zone445.js');}catch(_){return null;}})():null);// D-445
const C441=()=>root.GOPVCopertura441||(typeof require==='function'?(()=>{try{return require('./copertura441.js');}catch(_){return null;}})():null);// D-441/D-442
const FO=()=>root.GOPVFuori||(typeof require==='function'?(()=>{try{return require('./fuori392.js');}catch(_){return null;}})():null);// D-392
const DSP=()=>root.GOPVDisp||(typeof require==='function'?(()=>{try{return require('./disponibilita100.js');}catch(_){return null;}})():null);
function mode(name,fallback='hard'){const X=DSP();if(X)return X.ruleMode({rules_v61:rules()},name,fallback);return String((rules().vincoli||{})[name]??fallback).toLowerCase();}
function hard(name,fallback='hard'){return mode(name,fallback)==='hard';}
// CR-04: regola attiva (obbligatoria o preferenziale) e lista dove va il problema: preferenziale = avviso, mai errore
function on(name,fallback='hard'){return mode(name,fallback)!=='off';}
function limits(){return rules().limiti||{};}
const ZL=Z445()?.leggi(D.scheduler_cfg?.zone_insieme_v445,D.gruppi_presidio)||[];// D-445
/** round() di Python (metà al pari): il motore calcola gli slot dovuti così. */
function pyRound(x){const f=Math.floor(x),d=x-f;if(Math.abs(d-.5)<1e-9)return f%2===0?f:f+1;return Math.round(x);}
function fmtMin(m){m=Math.round(m);const h=Math.floor(m/60),r=m%60;return !h?`${r} min`:r?`${h} h ${String(r).padStart(2,"0")} min`:`${h} h`;}
function dbFor(name){return D.turni_db?.[name]||{};}
const EXC=new Map();
function isExcluded(name){let v=EXC.get(name);if(v===undefined){v=isExcluded0(name);EXC.set(name,v);}return v;}
function isExcluded0(name){
  const db=dbFor(name),gn=String(db.gruppo_presidio||'').trim().toUpperCase();
  const gd=(D.gruppi_presidio||[]).find(g=>String(g.nome||'').trim().toUpperCase()===gn);
  return !!db.escluso_pianificazione||!!db.escluso_presidio||gn==='REGIA'||!!gd?.escludi;
}
function contractDays(name){
  const db=dbFor(name),explicit=Math.round(num(db.giorni_lav_contratto,0));
  if(explicit>0)return clamp(explicit,1,7);
  return clamp(7-Math.max(0,Math.round(num(db.riposi_min,2))),1,7);
}
function rowFor(g,name){return (D.entries?.[g]||[]).find(e=>e?.dipendente===name)||null;}
function isAbsRow(row){return !!row&&(ABS.test(String(row.causale||'').toUpperCase())||ABS.test(String(row.turno||'').toUpperCase())||/FORMAZIONE/.test(String(row.causale||row.turno||'').toUpperCase()));}
function covers(row,sl){return !isAbsRow(row)&&validSegments(row).some(s=>s.a<=sl&&sl<s.b);}
function opening(g){
  const c=cfg();if(c.chiuso_gg?.[g])return null;
  const a=pt(c.apertura_gg?.[g]||c.apertura||'09:00'),b=endTime(c.chiusura_gg?.[g]||c.chiusura||'21:00');
  return a>=0&&b>a?{a,b}:null;
}
function hourKey(sl){return hh(Math.floor(sl/60)*60);}
function dayDate(i){
  if(!D.week_start)return null;
  const d=new Date(D.week_start+'T00:00:00');d.setDate(d.getDate()+i);return d;
}
function ymd(d){return d?d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'):'';}
function calendarEvent(name,i){
  const date=dayDate(i);if(!date)return null;
  return D.ferie_annuali?.[String(date.getFullYear())]?.[name]?.[ymd(date)]||null;
}
// Audit coerenza 14/12: stato dell'evento da GOPVDisp.status (stessa lettura di ferie predittive e bilancio). Prima una
// richiesta «annullata» o «rifiutata» restava attiva qui (solo respinta/respinto/rejected erano riconosciuti).
function eventPending(e){if(!e)return false;const X=DSP();return X?X.status(e)==='da_approvare':['in_attesa','attesa','pending','da_approvare'].includes(String(e.stato||'').toLowerCase());}
function eventRejected(e){if(!e)return false;const X=DSP();return X?X.status(e)==='respinto':['respinta','respinto','rejected'].includes(String(e.stato||'').toLowerCase());}
function eventType(e){return String(e?.tipo||'').trim().toLowerCase();}
function eventRanges(e){
  if(!e)return[];
  const arr=Array.isArray(e.fasce_orarie)?e.fasce_orarie:[];
  if(arr.length)return arr.map(x=>({a:pt(x.dal),b:pt(x.al)})).filter(x=>x.a>=0&&x.b>x.a);
  const a=pt(e.fascia_dal),b=pt(e.fascia_al);return a>=0&&b>a?[{a,b}]:[];
}
function fullUnavailable(e){
  if(!e||eventRejected(e)||eventPending(e))return false;
  const t=eventType(e);
  return ['ferie','malattia','assenza','permesso','festivita','formazione','indisp_giornata'].includes(t)&&!eventRanges(e).length;
}
const AR=new WeakMap();
function assignedRanges(row,name){
  if(!row||typeof row!=='object')return [];
  const L=Array.isArray(row.reparti_assegnati)?row.reparti_assegnati:null;let k='';if(L)for(const x of L)k+=(x?.gruppo||'')+'|'+x?.da+'|'+x?.a+'|'+(x?.forzata?1:0)+';';
  k+='#'+(row.nota_reparto_solver||row.nota_reparto||'');const c=AR.get(row);if(c&&c.k===k)return c.v;
  const v=assignedRanges0(row,name);AR.set(row,{k,v});return v;
}
function assignedRanges0(row,name){
  let arr=Array.isArray(row?.reparti_assegnati)?row.reparti_assegnati:[];
  const out=arr.map(x=>({group:String(x.gruppo||'').trim().toUpperCase(),a:pt(x.da),b:pt(x.a),forzata:!!x.forzata}))
    .filter(x=>x.group&&x.a>=0&&x.b>x.a);
  if(out.length)return out;
  const raw=String(row?.nota_reparto_solver||row?.nota_reparto||'');
  const re=/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})\s+([^|]+)/g;let m;
  while((m=re.exec(raw)))out.push({group:String(m[3]||'').trim().toUpperCase(),a:pt(m[1]),b:pt(m[2])});
  return out.filter(x=>x.group&&x.a>=0&&x.b>x.a);
}
/** D-424: cambi di reparto della persona nella giornata, anche tra prima e dopo la pausa. Le attività non contano. */
function deptChanges(row,name){
  const G=new Set((D.gruppi_presidio||[]).filter(x=>!x?.escludi).map(x=>String(x.nome||'').trim().toUpperCase())),seq=[];
  for(const s of validSegments(row))for(let t=s.a;t<s.b;t+=15){if(role(row,t)?.attivita)continue;const g=groupAt(row,name,t);if(!G.has(g))continue;
    if(!seq.length||seq.at(-1).g!==g)seq.push({g,t});}
  return seq.slice(1).map((x,i)=>({da:seq[i].g,a:x.g,ora:hh(x.t)}));
}
function nativeGroup(name,row){return String(dbFor(name).gruppo_presidio||row?._grp||row?.dept||'').trim().toUpperCase();}
function groupAt(row,name,sl){
  const explicit=assignedRanges(row,name).find(x=>x.a<=sl&&sl<x.b);
  return explicit?.group||nativeGroup(name,row);
}
// v92: «Assegna copertura per questa fascia» (segmento reparti_assegnati con forzata) e minimi modificati per la fascia.
function decided(name,g,a){const L=((typeof D!=='undefined'&&D?.coperture_forzate_v92)||{})[(typeof D!=='undefined'&&D?.week_start)||'']||[];
  return L.some(x=>x&&x.nome===name&&x.giorno===g&&String(x.reparto||'').trim().toUpperCase()===a.group&&pt(x.dal)<=a.a&&a.b<=pt(x.al));}
function forcedAt(row,sl){const seg=(Array.isArray(row?.reparti_assegnati)?row.reparti_assegnati:[]).find(x=>x&&x.forzata&&pt(x.da)<=sl&&sl<pt(x.a));return seg?String(seg.gruppo||'').trim().toUpperCase():'';}
function minOverride(g,sl,group){const L=(D.minimi_fascia_v92||{})[D.week_start]||[];const it=L.find(x=>x&&x.giorno===g&&x.ora===hourKey(sl)&&String(x.reparto||'').trim().toUpperCase()===String(group||'').trim().toUpperCase());return it?Math.max(0,Math.round(num(it.minimo,0))):null;}
function storeMin(c,g,sl,def){const o=minOverride(g,sl,'');return o!=null?o:Math.max(0,Math.round(num(c.presidio_min_fasce?.[g]?.[hourKey(sl)],def)));}
// T-280: chi conta in un reparto in una fascia (una persona conta in un solo reparto per fascia). groupHas = quanti.
function countsIn(r,sl,gn,g){if(!covers(r,sl))return false;const ro=role(r,sl);if(ro?.attivita&&!((gn==='CASSA'||groupDef(gn)?.solo_cassa)?ro.cassa:ro.reparto))return false;const f=forcedAt(r,sl);if(f)return f===gn&&forcedValid(r,f,sl,g);if(isExcluded(r.dipendente))return false;return groupAt(r,r.dipendente,sl)===gn&&canCover(r.dipendente,gn);}
/** Persone che contano in ogni reparto nella fascia, in una sola passata (una persona conta in un solo reparto): {reparto:n}. */
function groupCounts(rows,sl,g){const n={},who=ZL.length?{}:null;for(const r of rows){if(!covers(r,sl))continue;const k=forcedAt(r,sl)||groupAt(r,r.dipendente,sl);if(countsIn(r,sl,k,g)){n[k]=(n[k]||0)+1;if(who)(who[k]=who[k]||[]).push(r.dipendente);}}
  // D-445: chi segue anche una zona vicina (regola del direttore) vale per il minimo di tutti e due i reparti
  if(who){const own={...n};for(const G of new Set(ZL.flatMap(z=>[z.a,z.b]))){const x=Z445().anche(ZL,G,g,sl,who,canCover,99).length;if(x)n[G]=(own[G]||0)+x;}}return n;}
function groupDef(group){return (D.gruppi_presidio||[]).find(g=>String(g.nome||'').trim().toUpperCase()===String(group||'').trim().toUpperCase())||null;}
function forcedValid(row,f,sl,g){return (!(f==='CASSA'||groupDef(f)?.solo_cassa)||canCover(row.dipendente,f))&&(!isExcluded(row.dipendente)||decided(row.dipendente,g,{group:f,a:sl,b:sl+1}));}
function countsGeneral(row,sl,giorno){
  if(!covers(row,sl))return false;
  const ro=role(row,sl);if(ro?.attivita&&!ro.vendita)return false;
  const forced=forcedAt(row,sl);
  if(forced&&!forcedValid(row,forced,sl,giorno))return false;
  if(!forced&&isExcluded(row.dipendente))return false;
  const g=groupDef(forced||groupAt(row,row.dipendente,sl));
  if(!g)return true;
  if(g.escludi)return false;
  if('segue_curva_ingressi' in g)return g.segue_curva_ingressi!==false;
  if('conta_curva_ingressi' in g)return g.conta_curva_ingressi!==false;
  return !['solo_presidio','presidio','minimo'].includes(String(g.logica_copertura||'').trim().toLowerCase());
}
function canCover(name,group){
  group=String(group||'').trim().toUpperCase();const db=dbFor(name);
  const enabled=[db.gruppo_presidio,...(db.reparti_abilitati||[])].map(x=>String(x||'').trim().toUpperCase());
  if(group==='CASSA'||groupDef(group)?.solo_cassa)return !!db.indennita_cassa||enabled.includes(group);
  return enabled.includes(group);
}
function reqGroup(gd,g,sl,op){
  if(!gd||gd.escludi)return 0;
  const ov=minOverride(g,sl,gd.nome);if(ov!=null&&sl>=op.a&&sl<op.b)return ov;
  const v95=P95()?.reqAt(gd,g,sl,[op.a,op.b],D.week_start,null,D);if(v95)return v95.min;
  if(gd.vincolo_min_attivo===false)return 0;
  const from=pt(gd.ore_dal),to=pt(gd.ore_al);
  if((from>=0&&sl<from)||(to>=0&&sl>=to)||sl<op.a||sl>=op.b)return 0;
  if(gd.presidio_ore_attivo===true)return Math.max(0,Math.round(num(gd.presidio_ore?.[g]?.[hourKey(sl)],0)));
  return Math.max(0,Math.round(num(gd.min_persone??gd.min,1)));
}
/** AU-01: momenti in cui il negozio si apre o si chiude fisicamente. Ogni blocco continuo di presenza (unione dei turni del
 *  giorno, anche prima dell'apertura, dopo la chiusura o a negozio chiuso al pubblico) ha un primo ingresso e un'ultima
 *  uscita: lì servono le chiavi. Un negozio già aperto non richiede una seconda apertura. Chi in quel minuto fa
 *  un'attività con «apertura_chiusura: false» non conta. Ritorna [{tipo,t,have,nomi}]. */
function keyMoments(rows){const iv=[];for(const r of rows)for(const s of validSegments(r))iv.push([s.a,s.b]);iv.sort((x,y)=>x[0]-y[0]);
  const blocks=[];for(const [a,b] of iv){const L=blocks[blocks.length-1];if(L&&a<=L[1])L[1]=Math.max(L[1],b);else blocks.push([a,b]);}
  const out=[];for(const [a,b] of blocks)for(const [tipo,t,at,flag] of [['apertura',a,a,'chiavi_apertura'],['chiusura',b,b-1,'chiavi_chiusura']]){
    const ok=rows.filter(r=>validSegments(r).some(s=>s.a<=at&&at<s.b)&&dbFor(r.dipendente)[flag]&&role(r,at)?.apertura!==false).map(r=>r.dipendente);
    out.push({tipo,t,have:ok.length,nomi:ok});}
  return out;}
function makeIssue(code,key,message,impact=1,extra={}){
  return {code,key:code+'|'+key,message,impact:Math.max(0,num(impact,1)),...extra};
}
const SEEN=new WeakMap();
function pushUnique(out,issue){let s=SEEN.get(out);if(!s||s.n!==out.length){s={k:new Set(out.map(x=>x.key)),n:out.length};SEEN.set(out,s);}if(!s.k.has(issue.key)){s.k.add(issue.key);out.push(issue);s.n=out.length;}}

function auditSchedule(){
  const errors=[],warnings=[],c=cfg(),lim=limits();
  const sev=(name,L,fallback='hard')=>mode(name,fallback)==='hard'?L:warnings;// CR-04: preferenziale = avviso
  const gran=[15,30].includes(Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)))?Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)):15;
  const minShift=Math.round(num(lim.min_ore_turno,c.min_turno_h??3)*60);
  const maxShift=Math.round(num(lim.max_ore_giorno,c.max_turno_h??8)*60);
  const minPart=Math.round(num(lim.min_parte_spezzato_h,c.min_parte_spezzato_h??3)*60);
  const minPause=Math.max(Math.round(num(lim.pausa_ccnl_min,c.pausa_ccnl_min??30)),Math.round(num(lim.min_pausa_spezzato_h,c.min_pausa_spezzato_h??.5)*60));
  const maxPause=Math.round(num(lim.max_pausa_spezzato_h,c.max_pausa_spezzato_h??3)*60);
  const L8=LIM().of(c),restMin=L8.riposo,contMax=L8.continue_,splitFrom=L8.spezzatoDa;// D-408: valori e livello di Regole
  const maxSplits=Math.max(0,Math.round(num(lim.max_spezzati_sett,c.max_spezzati_lunghi_sett??3)));
  const splitThreshold=Math.round(num(c.soglia_conteggio_spezzato_h,2)*60);
  // v97 (D-310/D-311): pausa fino a pausa_breve_max_min = turno con pausa (non spezzato); turno inserito a mano = decisione
  // del direttore: le regole organizzative diventano avvisi, restano errori i limiti di legge e i conflitti con assenze.
  const shortPause=mode('parti_turno_con_pausa','soft')==='off'?0:Math.round(num(lim.pausa_breve_max_min,c.pausa_breve_max_min??60));
  const partsHard=hard('parti_turno_con_pausa','soft');
  const people=Object.keys(D.turni_db||{});
  if(!D.week_start)pushUnique(errors,makeIssue('SETTIMANA_MANCANTE','week','Seleziona la settimana.'));
  const pendingPerm=pendingPermits(D);
  if(pendingPerm.length)pushUnique(errors,makeIssue('RICHIESTE_IN_ATTESA','permessi',`${pendingPerm.length} richieste permesso ancora in attesa.`,pendingPerm.length));
  const pendingSwap=(D.richieste_cambio_turno_v69||[]).filter(r=>r.week_start===D.week_start&&r.status==='da_approvare');
  if(pendingSwap.length)pushUnique(errors,makeIssue('CAMBI_TURNO_IN_ATTESA','swap',`${pendingSwap.length} cambi turno ancora in attesa.`,pendingSwap.length));

  for(const name of people){const m=sundayLedger(D,name);if(m.incerto)pushUnique(warnings,makeIssue('STORICO_DOMENICHE_INCERTO',name,`${name}: domeniche del mese nelle settimane ${m.senza_fotografia.join(', ')} lette con il contratto attuale (riposo fisso/weekend): quelle settimane sono state confermate prima che il programma salvasse le condizioni dell'epoca.`));}
  for(const name of people){const m=sundayLedger(D,name);if(L8.domenicheModo!=='off'&&m.dates.length>=L8.domeniche&&m.atApproval==='rest')pushUnique(L8.domenicheModo==='hard'?errors:warnings,makeIssue('DOMENICHE_RIPOSO_MESE',name+'|'+m.date,name+': massimo '+L8.domeniche+(L8.domeniche===1?' domenica':' domeniche')+' di riposo nel mese. Date: '+[...m.dates,m.date].sort().join(', ')));}
  // RC-09: righe del preventivo pubblicato (resoconto settimane, D.versioni_settimana_v271) della settimana aperta.
  const pubEntries=D.versioni_settimana_v271?.[D.week_start]?.preventivo?.entries||null;
  // CR-14 (audit 14/12): D-314 vale per i permessi registrati DOPO la prima pubblicazione. Un permesso già registrato quando
  // l'orario è stato pubblicato è dentro il piano (il motore ha pianificato attorno): conta la sua durata, come il motore.
  const pubAt=Date.parse(D.versioni_settimana_v271?.[D.week_start]?.preventivo?.at||'');
  const pubRow=(g,name)=>(pubEntries?.[g]||[]).find(r=>r?.dipendente===name)||null;
  const perPerson=Object.create(null);
  const due=Object.create(null); // ore dovute per persona (stessa formula del controllo ORE_CONTRATTUALI)
  people.forEach(name=>perPerson[name]={hours:0,days:0,splits:0,day:{}});
  const reduced=Object.create(null); // D-180: reparto -> {pct, need, have} in minuti-persona
  const quote=Object.create(null); // D-449: fascia con quota -> {cosa, q, need, have, orari, giorni}

  DAYS70.forEach((g,di)=>{
    const rows=(D.entries?.[g]||[]).filter(e=>e?.dipendente);
    const seen=new Set();
    rows.forEach(row=>{
      const name=row.dipendente,db=dbFor(name),raw=rawSegments(row),segs=validSegments(row);
      if(seen.has(name))pushUnique(errors,makeIssue('RIGA_DUPLICATA',`${name}|${g}`,`${g} ${name}: più righe per lo stesso dipendente.`));
      seen.add(name);
      raw.forEach(s=>{
        if(!s.av||!s.bv)pushUnique(errors,makeIssue('FASCIA_INCOMPLETA',`${name}|${g}|${s.i}`,`${g} ${name}: fascia ${s.i} incompleta.`));
        else if(s.a<0||s.b<0||s.b<=s.a)pushUnique(errors,makeIssue('ORARIO_INVALIDO',`${name}|${g}|${s.i}`,`${g} ${name}: fascia ${s.i} non valida.`));
      });
      if(isAbsRow(row)){if(/FORMAZIONE/.test(String(row.causale||row.turno||'').toUpperCase()))(perPerson[name]||={hours:0,days:0,splits:0,day:{}}).days++;return;}
      if(!segs.length)return;
      const op=opening(g),total=segs.reduce((z,s)=>z+s.b-s.a,0);
      perPerson[name]=perPerson[name]||{hours:0,days:0,splits:0,day:{}};
      perPerson[name].hours+=total/60;perPerson[name].days++;perPerson[name].day[g]={start:segs[0].a,end:segs.at(-1).b,total,segs};
      if(!op&&!(row.attivita?.length&&segs.every(s=>RS()?.outsideCovered(D,row,s,null))))pushUnique(errors,makeIssue('TURNO_GIORNO_CHIUSO',`${name}|${g}`,`${g} ${name}: turno inserito in un giorno chiuso.`));
      else if(op)segs.forEach((s,si)=>{
        if((s.a<op.a||s.b>op.b)&&!(row.attivita?.length&&RS()?.outsideCovered(D,row,s,op))&&!FO()?.allowed(D,c,g,name,s.a,s.b,op))pushUnique(errors,makeIssue('FUORI_APERTURA',`${name}|${g}|${si}`,`${g} ${name}: turno fuori dall’orario di apertura.`));
        if(L8.continueModo!=='off'&&s.b-s.a>contMax)pushUnique(L8.continueModo==='hard'?errors:warnings,makeIssue('SEGMENTO_OLTRE_6H',`${name}|${g}|${si}`,`${g} ${name}: più di ${LIM().h(contMax)} di fila senza pausa.`,s.b-s.a-contMax));
      });
      for(let i=1;i<segs.length;i++)if(segs[i].a<segs[i-1].b)pushUnique(errors,makeIssue('FASCE_SOVRAPPOSTE',`${name}|${g}|${i}`,`${g} ${name}: fasce sovrapposte.`));
      // Turno scritto a mano (non generato da Colab): le regole organizzative sono avvisi con la spiegazione.
      const manual=row.generated_by_solver!==true,org=manual?warnings:errors,tagM=manual?' (turno inserito a mano: tua decisione, non blocca)':'';
      const gapMax=segs.length>1?Math.max(...segs.slice(1).map((s,i)=>s.a-segs[i].b)):0,isPause=segs.length>1&&gapMax<=shortPause;
      // D-397: il part time può avere valori e modalità propri (Regole › Turni, colonna Part time)
      const T7=T397(),ptOf=(k,v)=>T7?Math.round(num(T7.val(D,name,k,v/60),v/60)*60):v,mOf=(k,f)=>T7?T7.mode(D,name,k,mode(k,f)):mode(k,f);
      const sevP=(k,L,f='hard')=>mOf(k,f)==='hard'?L:warnings,onP=(k,f='hard')=>mOf(k,f)!=='off';
      const minShiftP=ptOf('min_ore_turno',minShift),maxShiftP=ptOf('max_ore_giorno',maxShift),ptTag=T7&&T7.cat(D,name)==='pt'&&(minShiftP!==minShift||maxShiftP!==maxShift)?' (regola del part time)':'';
      if(onP('min_ore_turno')&&total<minShiftP)pushUnique(sevP('min_ore_turno',org),makeIssue('TURNO_TROPPO_CORTO',`${name}|${g}`,`${g} ${name}: ${Math.round(total)/60}h, minimo ${minShiftP/60}h${ptTag}.${tagM}`,minShiftP-total));
      if(onP('max_ore_giorno')&&total>maxShiftP)pushUnique(sevP('max_ore_giorno',org),makeIssue('TURNO_TROPPO_LUNGO',`${name}|${g}`,`${g} ${name}: ${Math.round(total)/60}h, massimo ${maxShiftP/60}h${ptTag}.${tagM}`,total-maxShiftP));
      if(segs.length>1){
        const gaps=[];for(let i=1;i<segs.length;i++)gaps.push(segs[i].a-segs[i-1].b);
        if(gaps.some(x=>x>=splitThreshold)){perPerson[name].splits++;}
        if(!isPause)perPerson[name].splitsAll=(perPerson[name].splitsAll||0)+1;// D-409: il massimo a settimana li conta tutti
        // D-397: con le tipologie di spezzato lo spezzato vero deve rientrarne in una; il turno con pausa breve segue le regole di pausa
        const tipiOn=!!T7?.tipi(D),fix=!!db.fisso;
        if(tipiOn&&!isPause){const why=T7.tipoProblem(D,name,segs);if(why)pushUnique(fix?warnings:org,makeIssue('SPEZZATO_FUORI_TIPOLOGIA',`${name}|${g}`,`${g} ${name}: spezzato fuori dalle tipologie (${why}).${fix?' (turno fisso A/B/C: avviso)':tagM}`));
         else{const t=T7.tipoOf(D,name,segs);if(t)((perPerson[name].tipi||={})[t.id]=(perPerson[name].tipi[t.id]||0)+1);}}
        if(isPause&&T7?.pause(D)&&on('regole_pausa','soft')){const why=T7.pausaProblem(D,name,segs);if(why)pushUnique(fix?warnings:sev('regole_pausa',org,'soft'),makeIssue('PAUSA_FUORI_REGOLA',`${name}|${g}`,`${g} ${name}: ${why}.${tagM}`));}
        if(!tipiOn&&on('no_spezzato_sotto_6h')&&total<=splitFrom&&!isPause)pushUnique(sev('no_spezzato_sotto_6h',org),makeIssue('SPEZZATO_SOTTO_6H',`${name}|${g}`,`${g} ${name}: turno di ${LIM().h(total)} spezzato, si spezza solo oltre ${LIM().h(splitFrom)}.${tagM}`));
        if(!(tipiOn&&!isPause)&&on('min_parte_spezzato')&&segs.some(s=>s.b-s.a<minPart))pushUnique(isPause&&!partsHard&&!segs.some(s=>s.b-s.a<Math.min(minPart,120))?warnings:sev('min_parte_spezzato',org),makeIssue('PARTE_SPEZZATO_CORTA',`${name}|${g}`,`${g} ${name}: una parte ${isPause?'del turno con pausa':'dello spezzato'} è sotto ${minPart/60}h${isPause&&!partsHard?' (preferibile con pausa breve)':''}.${tagM}`));
        if(gaps.some(x=>x<minPause))pushUnique(org,makeIssue('PAUSA_SPEZZATO_CORTA',`${name}|${g}`,`${g} ${name}: pausa sotto ${minPause} minuti.${tagM}`,minPause-Math.min(...gaps)));
        if(!(tipiOn&&!isPause)&&on('max_pausa_spezzato')&&gaps.some(x=>x>maxPause))pushUnique(sev('max_pausa_spezzato',org),makeIssue('PAUSA_SPEZZATO_LUNGA',`${name}|${g}`,`${g} ${name}: pausa oltre ${maxPause} minuti.${tagM}`,Math.max(...gaps)-maxPause));
      }
      // AU-06 (audit 13/12): turno in un giorno fuori dal periodo di contratto (prima della data di assunzione/inizio o dopo la fine)
      {const iso=ymd(dayDate(di)),R=RS();if(iso&&R?.contractActive&&!R.contractActive(db,iso)){const s0=String(db.data_inizio_contratto||db.data_assunzione||'').slice(0,10),e0=String(db.data_fine_contratto||db.data_cessazione||'').slice(0,10);
       pushUnique(errors,makeIssue('FUORI_CONTRATTO',`${name}|${g}`,`${g} ${name}: turno fuori dal periodo di contratto (${s0&&iso<s0?'assunto dal '+s0.split('-').reverse().join('/'):e0&&iso>e0?'contratto terminato il '+e0.split('-').reverse().join('/'):'non in organico'}).`));}}
      if((db.off_days_fissi||[]).includes(g))pushUnique(errors,makeIssue('GIORNO_OFF_FISSO',`${name}|${g}`,`${g} ${name}: turno su giorno off fisso.`));
      if((g==='SAB'||g==='DOM')&&db.wk_disponibile===false)pushUnique(errors,makeIssue('WEEKEND_NON_DISPONIBILE',`${name}|${g}`,`${g} ${name}: non disponibile nel weekend.`));
      const ev=calendarEvent(name,di);
      if(eventPending(ev))pushUnique(errors,makeIssue('CALENDARIO_IN_ATTESA',`${name}|${g}`,`${g} ${name}: evento calendario ancora in attesa.`));
      if(fullUnavailable(ev))pushUnique(errors,makeIssue('ASSENZA_VIOLATA',`${name}|${g}`,`${g} ${name}: turno sovrapposto a ${eventType(ev)}.`));
      eventRanges(ev).forEach((r,ri)=>segs.forEach(s=>{const ov=Math.min(s.b,r.b)-Math.max(s.a,r.a);if(ov>0)pushUnique(errors,makeIssue('INDISPONIBILITA_ORARIA',`${name}|${g}|${ri}`,`${g} ${name}: turno sovrapposto a indisponibilità oraria.`,ov));}));
      // D-408: momento «da evitare se possibile» = avviso, non blocca
      if(!fullUnavailable(ev)){const E=IFX()?.evitaOn(D,name,ymd(dayDate(di)));if(E){const R=E.giornata?[{a:0,b:1440}]:E.fasce.map(f=>({a:pt(f.dal),b:f.al==='24:00'?1440:pt(f.al)}));
       const hit=R.filter(r=>segs.some(s=>Math.min(s.b,r.b)>Math.max(s.a,r.a)));if(hit.length)pushUnique(warnings,makeIssue('DA_EVITARE',`${name}|${g}`,`${g} ${name}: lavora ${E.giornata?'in un giorno':'in ore'} da evitare se possibile${E.giornata?'':' ('+hit.map(r=>hh(r.a)+'–'+hh(r.b)).join(', ')+')'}${E.note?': '+E.note:''}.`,0));}}
      assignedRanges(row,name).forEach((a,ai)=>{
        // v94: copertura decisa dal direttore per questa fascia (direttore, vice, collega escluso o reparto secondario):
        // la competenza e il ripiego non si contestano se la decisione è registrata per la settimana. Il segmento deve
        // comunque stare dentro il turno (controllo più sotto).
        if(a.forzata&&decided(name,g,a)&&(!(a.group==='CASSA'||groupDef(a.group)?.solo_cassa)||canCover(name,a.group)))return checkInside(a,ai);
        if(a.forzata&&isExcluded(name)&&!decided(name,g,a))pushUnique(errors,makeIssue('COPERTURA_NON_CONFERMATA',`${name}|${g}|${a.group}`,`${g} ${name}: copertura in ${a.group} non confermata.`));
        if(!canCover(name,a.group))pushUnique(errors,makeIssue('COMPETENZA_REPARTO',`${name}|${g}|${a.group}`,`${g} ${name}: non abilitato a ${a.group}.`));
        if(hard('fallback_reparto','soft')&&a.group!==nativeGroup(name,row)){
          const nativeAvailable=people.some(n=>n!==name&&nativeGroup(n,rowFor(g,n))===a.group&&validSegments(rowFor(g,n)).length);
          if(nativeAvailable)pushUnique(errors,makeIssue('FALLBACK_REPARTO_HARD',`${name}|${g}|${a.group}`,`${g} ${name}: fallback su ${a.group} non ammesso in modalità HARD mentre è presente personale nativo.`));
        }
        checkInside(a,ai);
      });
      if(mode('cambi_reparto','soft')!=='off'&&lim.max_cambi_reparto_giorno!=null){const mx=Math.max(0,Math.round(num(lim.max_cambi_reparto_giorno,1))),C=deptChanges(row,name);
        if(C.length>mx)pushUnique(row.generated_by_solver===true?sev('cambi_reparto',errors,'soft'):warnings,makeIssue('CAMBI_REPARTO',`${name}|${g}`,`${g} ${name}: ${C.length} ${C.length===1?'cambio':'cambi'} di reparto (${C.map(x=>`${x.ora} ${x.da} → ${x.a}`).join(', ')}), massimo ${mx}.`,C.length-mx));}
      function checkInside(a,ai){for(let sl=a.a;sl<a.b;sl+=gran)if(!covers(row,sl)){pushUnique(errors,makeIssue('FASCIA_REPARTO_FUORI_TURNO',`${name}|${g}|${a.group}|${ai}`,`${g} ${name}: fascia ${a.group} fuori dal turno.`));break;}}
    });

    // AU-01 (audit 13/12): chiavi al primo ingresso e all'ultima uscita OPERATIVI (attività prima dell'apertura, dopo la
    // chiusura, giorno chiuso al pubblico con inventario), non solo all'apertura/chiusura commerciale. RC-01 resta: con
    // regola obbligatoria e minimo > 0 vale anche se nessuno ha le chiavi. Fonte unica: keyMoments (qui sotto), usata anche da sostituzioni e pubblicazione lato server.
    {const op0=opening(g),keyRows=rows.filter(r=>!isAbsRow(r)&&validSegments(r).length);
     if(op0||keyRows.length){const mom=keyMoments(keyRows);
      for(const [flag,code,lab,minK] of [['chiavi_apertura','CHIAVI_APERTURA','apertura','apertura_min_chiavi'],['chiavi_chiusura','CHIAVI_CHIUSURA','chiusura','chiusura_min_chiavi']]){
       const km=mode(flag);if(km==='off')continue;const req=Math.max(0,Math.round(num(lim[minK],c[minK]??1)));if(req<=0)continue;
       const KL=km==='hard'?errors:warnings;// CR-04: preferenziale = avviso (prima: nessun controllo)
       const L=mom.filter(m=>m.tipo===lab);
       if(!L.length&&op0)pushUnique(KL,makeIssue(code,g,`${g}: chiavi ${lab} 0/${req}.`,req,{day:g,time:hh(lab==='apertura'?op0.a:op0.b)}));
       L.forEach((m,i)=>{if(m.have>=req)return;
        const where=!op0?` alle ${hh(m.t)} (negozio chiuso al pubblico, attività in corso)`:lab==='apertura'?(m.t<op0.a?` al primo ingresso delle ${hh(m.t)}, prima dell'apertura al pubblico delle ${hh(op0.a)}`:m.t>op0.a?` al primo ingresso delle ${hh(m.t)}`:'')
         :(m.t>op0.b?` all'ultima uscita delle ${hh(m.t)}, dopo la chiusura al pubblico delle ${hh(op0.b)}`:m.t<op0.b?` all'ultima uscita delle ${hh(m.t)}`:'');
        pushUnique(KL,makeIssue(code,i?`${g}|${hh(m.t)}`:g,`${g}: chiavi ${lab} ${m.have}/${req}${where}.`,req-m.have,{day:g,time:hh(m.t),have:m.have,required:req,names:m.nomi}));});}}}
    const op=opening(g);if(!op)return;
    const slots=[];for(let sl=op.a;sl<op.b;sl+=gran)slots.push(sl);
    const activeRows=rows.filter(r=>!isAbsRow(r)&&validSegments(r).length);
    slots.forEach(sl=>{let counts=null;
      if(hard('presidio_min_generale')){
        const def=Math.max(0,Math.round(num(c.presidio_min_default??lim.presidio_min_default,3)));
        const req=storeMin(c,g,sl,def);
        const have=activeRows.filter(r=>countsGeneral(r,sl,g)).length;
        if(have<req)pushUnique(errors,makeIssue('PRESIDIO_MINIMO',`${g}|${hh(sl)}`,`${g} ${hh(sl)}: presidio ${have}/${req}.`,req-have,{day:g,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,required:req}));
      }
      if(hard('presidio_target_curva','soft')){
        const targetRaw=c.presidio_bdg?.[g]?.[hourKey(sl)];
        if(targetRaw!==undefined&&targetRaw!==null&&targetRaw!==''){
          const req=Math.max(0,Math.round(num(targetRaw,0)));
          const have=activeRows.filter(r=>countsGeneral(r,sl,g)).length;
          if(have<req)pushUnique(errors,makeIssue('TARGET_CURVA_HARD',`${g}|${hh(sl)}`,`${g} ${hh(sl)}: target curva ${have}/${req}.`,req-have));
        }
      }
      if(hard('presidio_max_generale','soft')){
        const raw=c.presidio_max_fasce?.[g]?.[hourKey(sl)];
        if(raw!==undefined&&raw!==null&&raw!==''){const req=Math.max(0,Math.round(num(raw)));const have=activeRows.filter(r=>countsGeneral(r,sl,g)).length;if(have>req)pushUnique(errors,makeIssue('PRESIDIO_MASSIMO',`${g}|${hh(sl)}`,`${g} ${hh(sl)}: presenti ${have}, massimo ${req}.`,have-req));}
      }
      (D.gruppi_presidio||[]).forEach(gd=>{
        const gn=String(gd.nome||'').trim().toUpperCase(),isCash=!!gd.solo_cassa||gn==='CASSA';
        const defMode=mode(isCash?'cassa_min':'presidio_min_reparto','hard'),pctR=P95()?.reducedPct?.(gd,defMode)||null;
        // D-180: copertura ridotta accettata = nessun blocco per fascia, controllo sul totale della settimana (sotto)
        const checkMin=!pctR&&(P95()?P95().modeOf(gd,defMode):defMode)==='hard';
        const checkTarget=hard('presidio_target_reparto','soft');
        const v2=!!P95()?.isV2?.(gd)&&(P95()?P95().modeOf(gd,defMode):defMode)!=='off';
        if(!checkMin&&!checkTarget&&!pctR&&!v2)return;
        const req=reqGroup(gd,g,sl,op);
        const v95=P95()?.reqAt(gd,g,sl,[op.a,op.b],D.week_start,null,D);
        const target=v95?Math.max(req,v95.des):Math.max(req,Math.round(num(gd.target_persone??gd.target,0)));
        if(req<=0&&(!(checkTarget||v95?.pd)||target<=0))return;
        const have=(counts=counts||groupCounts(activeRows,sl,g))[gn]||0;
        if(pctR&&req>0){const t=reduced[gn]=reduced[gn]||{pct:pctR,need:0,have:0,slots:0};t.need+=req*gran;t.have+=Math.min(have,req)*gran;if(have<req)t.slots++;}
        // D-449: quota della fascia (minimo o «vorrei» che può scendere al 90%, 80%…): si conta sulla settimana
        if(v2)for(const [cosa,q,n] of [['min',v95?.pm,req],['des',v95?.pd,target]])if(q&&n>0){const key=`${gn}|${v95.k}|${cosa}`,t=quote[key]=quote[key]||{gn,cosa,q,need:0,have:0,a:sl,b:sl,days:[]};
          t.need+=n*gran;t.have+=Math.min(have,n)*gran;t.a=Math.min(t.a,sl);t.b=Math.max(t.b,sl+gran);if(!t.days.includes(g))t.days.push(g);}
        // P1-3 (D-320): fascia inderogabile = minimo al 100% anche con copertura ridotta accettata (blocca la validazione).
        // D-395: persone obbligatorie della fascia (anche con reparto preferibile o copertura ridotta): bloccano la validazione.
        const obl=v2?Math.min(req,v95?.obl||0):0;
        if(obl>0&&have<obl)pushUnique(errors,makeIssue(isCash?'CASSA_MINIMA':'REPARTO_MINIMO',`${gn}|${g}|${hh(sl)}`,`${g} ${hh(sl)}: ${gn} ${have}/${obl} obbligatorie.`,obl-have,{day:g,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,required:obl,group:gn,obbligatorie:true}));
        if(!v2&&pctR&&req>0&&v95?.ind&&have<req)pushUnique(errors,makeIssue(isCash?'CASSA_MINIMA':'REPARTO_MINIMO',`${gn}|${g}|${hh(sl)}`,`${g} ${hh(sl)}: ${gn} ${have}/${req} in una fascia «sempre 100%».`,req-have,{day:g,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,required:req,group:gn,inderogabile:true}));
        if(checkMin&&have<req)pushUnique(errors,makeIssue(isCash?'CASSA_MINIMA':'REPARTO_MINIMO',`${gn}|${g}|${hh(sl)}`,`${g} ${hh(sl)}: ${gn} ${have}/${req}.`,req-have,{day:g,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,required:req,group:gn}));
        if(checkTarget){
          if(have<target)pushUnique(errors,makeIssue('TARGET_REPARTO_HARD',`${gn}|${g}|${hh(sl)}`,`${g} ${hh(sl)}: target ${gn} ${have}/${target}.`,target-have,{day:g,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,required:target,group:gn}));
        }
      });
    });
  });

  // D-392: pre-apertura / post-chiusura senza attività: almeno N persone in ogni quarto d'ora (come un presidio)
  try{for(const x of FO()?.check(D,c)||[]){const L=x.tipo==='pre'?'pre-apertura':'post-chiusura';
    // D-405: «di cui» responsabili / con le chiavi; regola «preferibile» = avviso, non blocca
    const cosa=x.cosa||'persone',val=x.peggio+'/'+x.min+' '+cosa;
    pushUnique(x.modo==='soft'?warnings:errors,makeIssue('FUORI_ORARIO_MINIMO',`${x.g}|${x.tipo}${cosa==='persone'?'':'|'+cosa}`,`${x.g} ${x.da}–${x.a}: ${L} ${val} (${x.fasce.length===x.minuti/15?'tutta la fascia':'dalle '+x.fasce[0].t}).`,x.min-x.peggio,{day:x.g,time:x.fasce[0].t,until:x.a,have:x.peggio,required:x.min,cosa}));}}catch(e){if(typeof console!=='undefined')console.warn('pre-apertura/post-chiusura',e);}
  for(const [k,t] of Object.entries(quote)){if(t.have*100>=t.q*t.need)continue;const h=m=>Math.round(m/0.6)/100,dd=t.days.length>1?`${t.days[0]}–${t.days[t.days.length-1]}`:t.days[0];
    pushUnique(errors,makeIssue('REPARTO_COPERTURA_RIDOTTA',k,`${t.gn} ${dd} ${hh(t.a)}–${hh(t.b)}: coperto il ${Math.floor(t.have*100/t.need)}% del ${t.cosa==='min'?'minimo':'«vorrei»'} (${h(t.have)} h su ${h(t.need)} h), la regola chiede almeno il ${t.q}%.`,Math.ceil((t.q*t.need/100-t.have)/60),{group:t.gn,have:h(t.have),required:h(t.need),pct:t.q}));}
  for(const [gn,t] of Object.entries(reduced)){if(!t.need)continue;const perc=Math.floor(t.have*100/t.need),h=m=>Math.round(m/0.6)/100;
    if(t.have*100<t.pct*t.need)pushUnique(errors,makeIssue('REPARTO_COPERTURA_RIDOTTA',gn,`${gn}: coperto il ${perc}% del minimo della settimana (${h(t.have)} h su ${h(t.need)} h), accettato almeno il ${t.pct}%.`,Math.ceil((t.pct*t.need/100-t.have)/60),{group:gn,have:h(t.have),required:h(t.need),pct:t.pct}));
    else if(t.slots)pushUnique(warnings,makeIssue('REPARTO_SOTTO_MINIMO_ACCETTATO',gn,`${gn}: coperto il ${perc}% del minimo della settimana (accettato almeno il ${t.pct}%); ${t.slots} fasce da ${gran} minuti sotto il minimo.`,0,{group:gn,pct:t.pct}));}
  // D-441: reparti con i minimi spenti rimasti senza nessuno (avviso: la regola è spenta per scelta, ma va detto)
  const C41=C441();if(C41){try{for(const r of C41.vuoti(D,{deptCoverage}))pushUnique(warnings,makeIssue('REPARTO_VUOTO',r.nome,C41.testoVuoto(r),0,{group:r.nome,day:r.lunga.g}));}catch(e){if(typeof console!=='undefined')console.warn('reparti vuoti',e);}}
  // D-442: riposo anche tra la domenica della settimana prima e il lunedì, e tra questa domenica e il lunedì già scritto dopo
  const domP=C41&&L8.riposoModo!=='off'?C41.domenicaPrima(D):{},lunD=C41&&L8.riposoModo!=='off'?C41.lunediDopo(D):{};
  people.forEach(name=>{
    if(isExcluded(name))return;
    {const q=perPerson[name]?.day||{},ore=m=>`${Math.round(m/60*100)/100}h`;
     if(q.LUN&&domP[name]!=null){const rest=1440-domP[name]+q.LUN.start;if(rest<restMin)pushUnique(L8.riposoModo==='hard'?errors:warnings,makeIssue('RIPOSO_11H',`${name}|DOM-prima|LUN`,`${name}: riposo ${ore(rest)} tra la domenica della settimana prima e LUN, minimo ${restMin/60}h.`,restMin-rest));}
     if(q.DOM&&lunD[name]!=null){const rest=1440-q.DOM.end+lunD[name];if(rest<restMin)pushUnique(warnings,makeIssue('RIPOSO_11H',`${name}|DOM|LUN-dopo`,`${name}: riposo ${ore(rest)} tra DOM e il lunedì della settimana dopo, minimo ${restMin/60}h.`,restMin-rest));}}
    const p=perPerson[name]||{hours:0,days:0,splits:0,day:{}},db=dbFor(name),baseDays=contractDays(name);
    for(let i=0;i<DAYS70.length-1;i++){const a=p.day[DAYS70[i]],b=p.day[DAYS70[i+1]];if(a&&b){const rest=1440-a.end+b.start;if(L8.riposoModo!=='off'&&rest<restMin)pushUnique(L8.riposoModo==='hard'?errors:warnings,makeIssue('RIPOSO_11H',`${name}|${DAYS70[i]}|${DAYS70[i+1]}`,`${name}: riposo ${Math.round(rest/60*100)/100}h tra ${DAYS70[i]} e ${DAYS70[i+1]}, minimo ${restMin/60}h.`,restMin-rest));}}
    // v91 (T-50): oltre ai giorni del contratto vale il minimo riposi della pagina Regole (full time / part time).
    const ftH=num(D.ore_full_time,40)>=10?num(D.ore_full_time,40):40,ruleKey=num(db.fte,0)>=ftH-1e-6?'min_riposi_ft':'min_riposi_pt';
    const ruleRest=lim[ruleKey]==null?0:clamp(Math.round(num(lim[ruleKey],0)),0,6),maxDays=Math.min(baseDays,7-ruleRest);
    if(on('riposi_minimi')&&p.days>maxDays)pushUnique(sev('riposi_minimi',errors),makeIssue('RIPOSI_MINIMI',name,maxDays<baseDays?`${name}: ${p.days} giorni lavorati, massimo ${maxDays} (almeno ${ruleRest} riposi ${ruleKey==='min_riposi_ft'?'full time':'part time'} da Regole).`:`${name}: ${p.days} giorni lavorati, massimo contrattuale ${baseDays}.`,p.days-maxDays));
    // D-397: valori e modalità propri del part time; massimo a settimana per tipologia di spezzato
    const T7=T397(),mP=(k,f)=>T7?T7.mode(D,name,k,mode(k,f)):mode(k,f),sevW=(k,f)=>mP(k,f)==='hard'?errors:warnings;
    const maxSplitsP=T7?Math.max(0,Math.round(num(T7.val(D,name,'max_spezzati_sett',maxSplits),maxSplits))):maxSplits;
    if(mP('max_spezzati_sett','soft')!=='off'&&(p.splitsAll||0)>maxSplitsP)pushUnique(sevW('max_spezzati_sett','soft'),makeIssue('TROPPI_SPEZZATI',name,`${name}: ${p.splitsAll} spezzati, massimo ${maxSplitsP}.`,p.splitsAll-maxSplitsP));
    if(T7?.tipi(D)&&p.tipi&&mP('max_spezzati_sett','soft')!=='off'){const k=T7.cat(D,name);for(const t of T7.tipi(D)){const lim=Math.round(num(t?.['max_'+k],0));const n=p.tipi[t?.id]||0;
     if(lim>0&&n>lim)pushUnique(sevW('max_spezzati_sett','soft'),makeIssue('TROPPI_SPEZZATI_TIPOLOGIA',name+'|'+t.id,`${name}: ${n} spezzati «${t.nome}», massimo ${lim} a settimana.`,n-lim));}}
    if(mP('max_giorni_consecutivi','soft')!=='off'){
      const maxCon=clamp(Math.round(num(T7?T7.val(D,name,'max_giorni_consecutivi',lim.max_giorni_consecutivi??5):lim.max_giorni_consecutivi,5)),1,7);let run=0,best=0;
      DAYS70.forEach(g=>{if(p.day[g]){run++;best=Math.max(best,run);}else run=0;});
      if(best>maxCon)pushUnique(sevW('max_giorni_consecutivi','soft'),makeIssue('GIORNI_CONSECUTIVI',name,`${name}: ${best} giorni consecutivi, massimo ${maxCon}.`,best-maxCon));
    }
    if(on('cassa_max_ore_persona','soft')){
      const maxCash=num(db.ore_cassa_max_sett,0)||num(rules().limiti?.max_ore_cassa_sett_default,0);if(maxCash>0){let cash=0;DAYS70.forEach(g=>{const row=rowFor(g,name);if(!row||isAbsRow(row))return;for(const s of validSegments(row))for(let sl=s.a;sl<s.b;sl+=gran){const ro=role(row,sl);if(groupAt(row,name,sl)==='CASSA'&&(!ro?.attivita||ro.cassa))cash+=gran/60;}});if(cash>maxCash+.01)pushUnique(sev('cassa_max_ore_persona',errors,'soft'),makeIssue('ORE_CASSA_MAX',name,`${name}: ${cash}h cassa, massimo ${maxCash}h.`,cash-maxCash));}
    }
    const ocMode=mode('ore_contrattuali');// RC-02: in modalità preferenziale lo scostamento resta visibile come avviso
    if(ocMode!=='off'){
      const daily=num(db.fte,0)/Math.max(1,baseDays);let absPub=0,absDays=0,partialAbs=0,outside=0,closureScale=0;const absByDay={};
      DAYS70.forEach((g,di)=>{
        const row=rowFor(g,name),ev=calendarEvent(name,di),cause=String(row?.causale||row?.turno||'').toUpperCase(),et=eventType(ev);
        const activeEvent=ev&&!eventRejected(ev)&&!eventPending(ev);const paidPartial=activeEvent&&(['permesso_ore','permesso_parziale'].includes(et)||(['permesso','perm.richies.'].includes(et)&&eventRanges(ev).length>0));
        // richiesta 13/12 (non retribuiti «riposi compresi»): un'assenza su un giorno CHIUSO non si conta, lo governa la chiusura (come il motore)
        if(!c.chiuso_gg?.[g]&&!paidPartial&&(ABS.test(cause)||(activeEvent&&['ferie','malattia','assenza','permesso','festivita'].includes(et)))){
          // RC-09 (decisione Marco 12/12): assenza su un giorno che nel preventivo pubblicato era un turno di lavoro =
          // vale le ore di quel turno, non la quota giornaliera del contratto. Negli altri casi resta la quota.
          const pr=pubRow(g,name),pm=pr&&!isAbsRow(pr)?validSegments(pr).reduce((z,s)=>z+s.b-s.a,0):0;
          if(pm>0){absPub+=pm/60;absByDay[g]=pm/60;}else{absDays++;absByDay[g]=daily;}
        }
        // CR-01 (audit 14/12): minuti del permesso dal modello condiviso (fasce unite: due permessi sovrapposti non contano due
        // volte); giorno chiuso = nessun effetto, come il motore (lo governa la chiusura); settimana pubblicata = solo la parte
        // del permesso dentro il turno pubblicato (D-314, stessa logica di RC-09 per le assenze a giornata), se registrato dopo (CR-14).
        if(paidPartial){if(!c.chiuso_gg?.[g]){const X=DSP(),pr=pubRow(g,name),evAt=Date.parse(ev.updated_at||ev.created_at||''),
          before=Number.isFinite(pubAt)&&Number.isFinite(evAt)&&evAt<=pubAt,ps=!pubEntries||before?null:pr&&!isAbsRow(pr)?validSegments(pr):[];
          partialAbs+=X?X.permitMinutes(ev,ps)/60:Math.max(0,num(ev.ore,eventRanges(ev).reduce((z,r)=>z+(r.b-r.a)/60,0)));}}else if(activeEvent&&et==='perm.richies.'&&String(ev.tipo_richiesta||'giorno').toLowerCase()!=='giorno')partialAbs+=Math.max(0,num(ev.ore,0));
        const rowTraining=String(cause).includes('FORMAZIONE');if(rowTraining||activeEvent&&et==='formazione'){const timed=rowTraining?validSegments(row).reduce((z,s)=>z+s.b-s.a,0)/60:0;outside+=Math.max(0,timed||num(ev?.ore,0));}
        if(c.chiuso_gg?.[g]){
          const local=String(c.chiusura_dip_policy_gg?.[g]?.[name]||db.chiusura_policy_giorni?.[g]||'default');
          const perDay=String(c.chiusura_policy_gg?.[g]||'default');
          const pol=local!=='default'?local:(perDay!=='default'?perDay:String(c.chiusura_policy||'riposo_flag_scala_ore'));
          const rest=pol==='riposo_tutti'||pol==='riposo'||(pol==='riposo_flag_scala_ore'&&!!db.chiusura_come_riposo);
          if(!rest)closureScale+=daily;
        }
      });
      absDays=Math.min(baseDays,absDays);
      // AU-06: assunto/cessato in settimana = quota giornaliera × giorni in contratto (stessa funzione dell'export per Colab)
      const wch=RS()?.weekContractHours?RS().weekContractHours(db,D.week_start,g=>opening(g)):{fte:num(db.fte,0),ridotte:false};
      let target=Math.max(0,wch.fte-absDays*daily-absPub-partialAbs-outside-closureScale);
      // RS-02/RS-03 (D-375): straordinari autorizzati dal calcolo Colab, salvati PER SETTIMANA (straordinari_v375) e letti
      // solo come margine: dovute = contratto; fino a contratto + straordinario autorizzato è corretto, oltre è eccedenza.
      // Prima: record unico last_solver_import_v70 (perso importando un'altra settimana) sommato come ore obbligatorie.
      const ot=overtimeOf(D,D.week_start,name);
      due[name]={planned:p.hours,target,straordinario_autorizzato_h:ot||undefined,contratto_h:wch.fte,contratto_ridotto:wch.ridotte||undefined,assenze_h:absDays*daily+absPub,assenze_giorni:absByDay,permessi_h:partialAbs,formazione_h:outside,chiusure_h:closureScale};
      // RC-02: prima una tolleranza fissa di 0,26 h accettava in silenzio fino a 15 minuti di differenza.
      // Ora il confronto è in minuti interi. Il dovuto viene portato al passo degli slot con la stessa regola del motore
      // (round di Python, metà al pari): solo questo resto, dovuto alla granularità, è ammesso ed è mostrato come avviso.
      const plannedMin=Math.round(p.hours*60),targetMin=target*60,dueMin=pyRound(targetMin/gran)*gran,rest=Math.round((dueMin-targetMin)*100)/100;
      const otMin=Math.round(ot*60),diff=plannedMin<dueMin?plannedMin-dueMin:Math.max(0,plannedMin-dueMin-otMin),fm=m=>fmtMin(Math.abs(m));
      due[name].planned_min=plannedMin;due[name].due_min=dueMin;due[name].granularity_rest_min=rest;
      // ore dovute «effettive» per i riepiloghi: contratto più la parte di straordinario autorizzato davvero pianificata
      due[name].dovute_h=(dueMin+Math.min(otMin,Math.max(0,plannedMin-dueMin)))/60;
      if(diff!==0)pushUnique(ocMode==='hard'?errors:warnings,makeIssue('ORE_CONTRATTUALI',name,`${name}: ${fmtMin(plannedMin)} pianificate, dovute ${fmtMin(dueMin)}${otMin?` (+ fino a ${fmtMin(otMin)} di straordinario autorizzato dal calcolo)`:''}: ${diff<0?'mancano '+fm(diff):fm(diff)+' in più'}.`,Math.abs(diff)/60,{employee:name,planned:p.hours,target,planned_min:plannedMin,due_min:dueMin,delta_min:diff,direction:diff<0?'mancanti':'eccedenti'}));
      else if(Math.abs(rest)>=.5)pushUnique(warnings,makeIssue('ORE_CONTRATTUALI_GRANULARITA',name,`${name}: dovute ${fmtMin(Math.round(targetMin))}, pianificabili a passi di ${gran} minuti: ${fmtMin(dueMin)} (${rest>0?'+':'−'}${fmtMin(Math.round(Math.abs(rest)))}).`,0,{employee:name,target,due_min:dueMin,rest_min:rest}));
    }
    if(hard('zucchetti_matricola')&&!String(db.matricola||'').trim())pushUnique(errors,makeIssue('MATRICOLA_MANCANTE',name,`${name}: matricola Zucchetti mancante.`));
  });
  // Le modalità di equità HARD usano lo stesso criterio del solver:
  // storico consolidato (per employee_id) + settimana corrente, scarto max 1.
  const activePeople=people.filter(n=>!isExcluded(n));
  if(activePeople.length>1&&(hard('equita_weekend','soft')||hard('equita_chiusure','soft')||hard('equita_spezzati','soft'))){
    const hist=Object.create(null);
    const identity=n=>String(dbFor(n).employee_id||n);
    activePeople.forEach(n=>hist[identity(n)]={sabati:0,domeniche:0,chiusure:0,spezzati:0});
    Object.entries(D.rotazioni_history||{}).forEach(([week,w])=>{
      if(String(week)===String(D.week_start))return;
      Object.entries(w?.dipendenti||{}).forEach(([name,r])=>{
        const id=String(r?.employee_id||dbFor(name).employee_id||name);
        hist[id]=hist[id]||{sabati:0,domeniche:0,chiusure:0,spezzati:0};
        ['sabati','domeniche','chiusure','spezzati'].forEach(k=>hist[id][k]+=Math.max(0,Math.round(num(r?.[k],0))));
      });
    });
    const totals=Object.create(null);
    activePeople.forEach(name=>{
      const id=identity(name),p=perPerson[name]||{day:{},splits:0},base=hist[id]||{sabati:0,domeniche:0,chiusure:0,spezzati:0};
      let closures=0;
      DAYS70.forEach(g=>{const d=p.day?.[g],op=opening(g);if(d&&op&&d.end>=op.b-15)closures++;});
      totals[name]={sabati:base.sabati+(p.day?.SAB?1:0),domeniche:base.domeniche+(p.day?.DOM?1:0),chiusure:base.chiusure+closures,spezzati:base.spezzati+(p.splits||0)};
    });
    const fairnessCheck=(key,code,label)=>{
      const vals=activePeople.map(n=>totals[n][key]),lo=Math.min(...vals),hi=Math.max(...vals);
      if(hi-lo>1)pushUnique(errors,makeIssue(code,key,`${label}: storico + settimana corrente ha scarto ${hi-lo}, massimo 1.`,hi-lo-1,{totals:Object.fromEntries(activePeople.map(n=>[n,totals[n][key]]))}));
    };
    if(hard('equita_weekend','soft')){fairnessCheck('sabati','EQUITA_SABATI','Equità sabati');fairnessCheck('domeniche','EQUITA_DOMENICHE','Equità domeniche');}
    if(hard('equita_chiusure','soft'))fairnessCheck('chiusure','EQUITA_CHIUSURE','Equità chiusure');
    if(hard('equita_spezzati','soft'))fairnessCheck('spezzati','EQUITA_SPEZZATI','Equità spezzati');
  }
  // v97 (P1-2, D-325): massimo di chiusure/aperture/mattine/pomeriggi per persona nella settimana (stessa definizione del motore).
  // Anomalia 10 (revisione 17/12): sul server (Node) il classificatore non era caricato → controllo saltato in silenzio
  // e pubblicazione accettata con aperture oltre il massimo obbligatorio. Ora si carica anche su Node (come equita96);
  // se manca e la regola è obbligatoria, la settimana non si certifica.
  let RT=root.GOPV93Rotation;if(!RT&&typeof require==='function'){try{RT=require('./rotation93.js');}catch(_){RT=null;}}
  const tyMode=mode('tipologie_settimana','soft');
  if(tyMode==='hard'&&!RT)pushUnique(errors,makeIssue('TIPOLOGIA_NON_VERIFICABILE','tipologie','Massimo di aperture/chiusure/mattine/pomeriggi: controllo non disponibile (modulo rotation93 mancante). La settimana non si può certificare.',1,{}));
  if(tyMode!=='off'&&RT){const LAB={chiusure:'chiusure',aperture:'aperture',mattine:'mattine',pomeriggi:'pomeriggi'};
    activePeople.forEach(name=>{const p=perPerson[name];if(!p)return;const cnt={chiusure:0,aperture:0,mattine:0,pomeriggi:0},man={chiusure:0,aperture:0,mattine:0,pomeriggi:0};
      DAYS70.forEach(g=>{const d=p.day?.[g],op=opening(g);if(!d||!op)return;const row={};d.segs.forEach((x,i)=>{row['e'+(i+1)]=hh(x.a);row['u'+(i+1)]=hh(x.b);});
        const k=RT.classify(row,op.a,op.b,{splitMin:Math.round(num(c.soglia_conteggio_spezzato_h,2)*60)});const isMan=rowFor(g,name)?.generated_by_solver!==true;
        const add=t=>{cnt[t]++;if(isMan)man[t]++;};if(k.chiusura)add('chiusure');if(k.apertura)add('aperture');if(k.tipo==='mattina')add('mattine');if(k.tipo==='pomeriggio')add('pomeriggi');});
      for(const t of Object.keys(cnt)){const own=dbFor(name)[`max_${t}_sett`],mx=Math.round(num(own!=null&&own!==""?own:lim[`max_${t}_sett`],0));
        if(mx>0&&cnt[t]>mx)pushUnique(tyMode==='hard'&&man[t]<cnt[t]?errors:warnings,makeIssue('TIPOLOGIA_OLTRE_MASSIMO',`${name}|${t}`,`${name}: ${cnt[t]} ${LAB[t]} nella settimana, massimo ${mx}${man[t]>=cnt[t]?' (turni inseriti a mano: tua decisione)':''}.`,cnt[t]-mx,{persona:name,tipo:t,max:mx}));}});}
  // EV-05…EV-10: attività operative (assegnazioni nei turni, persone, obbligatori, responsabili, ore-persona). Stesso verdetto sul server.
  {const R=RS();if(R&&(R.hasActivities(D)||DAYS70.some(g=>(D.entries?.[g]||[]).some(r=>r?.attivita?.length)))){
    const absentOn=(n,g)=>{const r=rowFor(g,n),ev=calendarEvent(n,DAYS70.indexOf(g));if(r&&isAbsRow(r))return String(r.causale||r.turno||'assenza').toLowerCase();if(ev&&fullUnavailable(ev))return eventType(ev);return '';};
    // CR-02: libera per tutto l'intervallo (anche permessi e indisponibilità a ore), per i sostituti proposti
    const freeOver=(n,g,x,y)=>{const X=DSP(),dt=dayDate(DAYS70.indexOf(g));if(!X||!dt)return true;const r=rowFor(g,n);if(r&&isAbsRow(r))return false;return X.freeOver(D,n,ymd(dt),x,y);};
    const A=R.audit(D,D.week_start,{validSegments,isAbsRow,opening,dbFor,canCover,absentOn,freeOver,gran,people});
    A.errors.forEach(x=>pushUnique(errors,makeIssue(x.code,x.key,x.message,x.impact,x.extra)));A.warnings.forEach(x=>pushUnique(warnings,makeIssue(x.code,x.key,x.message,x.impact,x.extra)));}}
  return {ok:errors.length===0,errors,warnings,due,checked_at:new Date().toISOString(),week_start:D.week_start||'',version:V};
}


/** Copertura per fascia di un giorno, con le stesse regole di auditSchedule (fonte unica per la vista giorno 90).
 * have = persone che contano nel presidio generale; present = persone in turno (anche escluse dal presidio);
 * required = minimo obbligatorio; target = target curva (se configurato); max = massimo (se configurato);
 * groups = {REPARTO:{have,required,obbligatorie}} per i reparti con un minimo ATTIVO: con la regola spenta (generale o del
 * reparto) il minimo non esiste (D-420, prima veniva contato lo stesso). obbligatorie = parte che blocca. Giorno chiuso: null. */
function coverage(g){
  const c=cfg(),op=opening(g);if(!op)return null;
  const gran=[15,30].includes(Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)))?Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)):15;
  const rows=(D.entries?.[g]||[]).filter(e=>e?.dipendente);
  const activeRows=rows.filter(r=>!isAbsRow(r)&&validSegments(r).length);
  const def=Math.max(0,Math.round(num(c.presidio_min_default??limits().presidio_min_default,3)));
  const minOn=hard('presidio_min_generale');
  const slots=[];
  for(let sl=op.a;sl<op.b;sl+=gran){
    const counts=groupCounts(activeRows,sl,g);
    const have=activeRows.filter(r=>countsGeneral(r,sl,g)).length,present=activeRows.filter(r=>covers(r,sl)).length,inAct=activeRows.filter(r=>covers(r,sl)&&role(r,sl)?.attivita).length;
    const required=minOn?storeMin(c,g,sl,def):0;
    const tr=c.presidio_bdg?.[g]?.[hourKey(sl)],mr=c.presidio_max_fasce?.[g]?.[hourKey(sl)];
    const groups={};
    (D.gruppi_presidio||[]).forEach(gd=>{const gn=String(gd.nome||'').trim().toUpperCase(),req=reqGroup(gd,g,sl,op);if(req<=0)return;
      const P=P95(),isCash=!!gd.solo_cassa||gn==='CASSA',defM=mode(isCash?'cassa_min':'presidio_min_reparto','hard'),m=P?P.modeOf(gd,defM):defM;if(m!=='hard'&&m!=='soft')return;
      const v2=!!P?.isV2?.(gd),v=v2?P.reqAt(gd,g,sl,[op.a,op.b],D.week_start,null,D):null,rid=P?.reducedPct?.(gd,defM);
      groups[gn]={required:req,have:counts[gn]||0,obbligatorie:v2?Math.min(req,v?.obl||0):m==='hard'&&!rid?req:0};});
    slots.push({t:sl,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have,present,in_attivita:inAct,required,
      target:tr===undefined||tr===null||tr===''?null:Math.max(0,Math.round(num(tr,0))),
      max:mr===undefined||mr===null||mr===''?null:Math.max(0,Math.round(num(mr))),groups});
  }
  return {day:g,open:op.a,close:op.b,gran,slots};
}
/** T-280: copertura per reparto di un giorno, fascia per fascia (stesse regole di auditSchedule e coverage).
 * Per ogni reparto: modalità del minimo (hard = obbligatorio, soft = preferibile, ridotta = copertura ridotta accettata,
 * off = regola disattivata, escluso = reparto non pianificato) e, per fascia, have (persone realmente assegnate e
 * conteggiate), min, des (desiderato), names. Una regola disattivata NON azzera la richiesta mostrata: ruleMin/ruleDes
 * riportano le fasce configurate, ma la fascia è grigia (non controllata).
 * people: per persona in turno, i tratti del giorno con il reparto effettivo (group), se conta (counted) e se è
 * diverso dal reparto principale (moved). Il numero in fascia è calcolato all'inizio di ciascuna fascia di gran minuti. */
function deptCoverage(g){
  const c=cfg(),op=opening(g);if(!op)return null;
  const gran=[15,30].includes(Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)))?Math.round(num(c.gran_slot||c.solver_strategy?.gran_slot_final,15)):15;
  const rows=(D.entries?.[g]||[]).filter(e=>e?.dipendente&&!isAbsRow(e)&&validSegments(e).length);
  const P=P95();
  const groups=(D.gruppi_presidio||[]).filter(gd=>String(gd?.nome||'').trim()).map(gd=>{
    const gn=String(gd.nome||'').trim().toUpperCase(),isCash=!!gd.solo_cassa||gn==='CASSA';
    const defMode=mode(isCash?'cassa_min':'presidio_min_reparto','hard'),pctR=P?.reducedPct?.(gd,defMode)||null;
    const pv=gd.presidio_v95&&typeof gd.presidio_v95==='object'?gd.presidio_v95:null;
    const excluded=!!gd.escludi||(pv&&pv.pianificato===false);
    const active=pv?pv.attivo!==false:gd.vincolo_min_attivo!==false;
    let m=P?P.modeOf(gd,defMode):defMode;if(m!=='hard'&&m!=='soft')m='off';
    const kind=excluded?'escluso':!active||m==='off'?'off':pctR?'ridotta':m;
    // fasce configurate anche se la regola è disattivata (per mostrarle in grigio)
    const shadow=pv&&!active?{...gd,presidio_v95:{...pv,attivo:true}}:(!active&&gd.fasce_v95?{...gd,vincolo_min_attivo:true}:gd);
    const slots=[];
    for(let sl=op.a;sl<op.b;sl+=gran){
      const who=rows.filter(r=>countsIn(r,sl,gn,g)).map(r=>r.dipendente);
      const req=reqGroup(shadow,g,sl,op),v95=P?.reqAt(shadow,g,sl,[op.a,op.b],D.week_start,null,D);
      const des=v95?Math.max(req,v95.des):req;
      const on=kind==='hard'||kind==='soft'||kind==='ridotta';
      const obl=v95?.v2?Math.min(req,v95.obl||0):(pctR&&v95?.ind?req:0);
      slots.push({t:sl,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have:who.length,names:who,min:on?req:0,des:on?des:0,obl:on?obl:0,ruleMin:req,ruleDes:des,ruleObl:obl});
    }
    return {name:gn,label:String(gd.nome||'').trim(),kind,pct:pctR,cash:isCash,slots};
  });
  // D-445: have comprende chi, da un altro reparto, segue anche questa zona (solo quanto serve); names restano le persone del reparto
  if(ZL.length)for(let i=0;i<(groups[0]?.slots.length||0);i++){const who={};for(const x of groups)who[x.name]=x.slots[i].names;
   for(const x of groups){const s=x.slots[i],serve=Math.max(s.ruleDes,s.ruleMin,1)-s.names.length;if(serve<=0)continue;const a=Z445().anche(ZL,x.name,g,s.t,who,canCover,serve);if(a.length){s.anche=a;s.have+=a.length;}}}
  const people={};
  for(const r of rows){const n=r.dipendente,nat=nativeGroup(n,r),segs=[];
    for(const s of validSegments(r))for(let sl=s.a;sl<s.b;sl+=gran){
      const f=forcedAt(r,sl),grp=f||groupAt(r,n,sl),counted=groups.some(x=>x.name===grp)?countsIn(r,sl,grp,g):countsGeneral(r,sl,g);
      const last=segs[segs.length-1],end=Math.min(sl+gran,s.b);
      if(last&&last.b===sl&&last.group===grp&&last.counted===counted)last.b=end;else segs.push({a:sl,b:end,group:grp,counted,moved:!!grp&&grp!==nat,forced:!!f});}
    people[n]={native:nat,segs,excluded:isExcluded(n)};}
  // Totale negozio (richiesta Marco 15/12): persone fisiche in turno in ogni fascia, ognuna una volta sola; inReparti = somma
  // delle righe reparto (chi è in pausa non è in turno; chi è in un'attività non conteggiata nei reparti è presente ma fuori).
  const total=[];
  for(let sl=op.a;sl<op.b;sl+=gran){const names=rows.filter(r=>validSegments(r).some(s=>s.a<=sl&&sl<s.b)).map(r=>r.dipendente);
    total.push({t:sl,time:hh(sl),until:hh(Math.min(sl+gran,op.b)),have:new Set(names).size,names:[...new Set(names)],inReparti:groups.reduce((a,x)=>a+(x.slots.find(y=>y.t===sl)?.names.length||0),0)});}
  return {day:g,open:op.a,close:op.b,gran,groups,people,total};
}
/** Lo spostamento di name in group nel giorno g violerebbe la regola «ripiego su altro reparto» obbligatoria? */
function fallbackBlocks(name,g,group){group=String(group||'').trim().toUpperCase();if(!hard('fallback_reparto','soft')||group===nativeGroup(name,rowFor(g,name)))return false;
  return Object.keys(D.turni_db||{}).some(n=>n!==name&&nativeGroup(n,rowFor(g,n))===group&&validSegments(rowFor(g,n)).length);}
function enabledFor(name,group){return !isExcluded(name)&&canCover(name,group);}
return {auditSchedule,coverage,deptCoverage,contractDays,rowFor,canCover:enabledFor,fallbackBlocks,nativeGroup:n=>nativeGroup(n,null),isExcluded};
}
/** RS-02 (D-375): ore di straordinario autorizzate dal calcolo per quella settimana e persona.
 *  Fonte: D.straordinari_v375[settimana] (una voce per settimana: id calcolo, soluzione, persone). Compatibilità: il record
 *  unico delle versioni precedenti (last_solver_import_v70) vale solo se è della stessa settimana e la mappa non c'è. */
function overtimeOf(D,w,name){const m=D?.straordinari_v375?.[w];const src=m?m.per_dipendente:(D?.last_solver_import_v70?.week_start===w?D.last_solver_import_v70.overtime_per_employee:null);
 const v=Number(src?.[name]);return Number.isFinite(v)&&v>0?v:0;}
// Anomalia 02 (pacchetto 17/12): database di prima di RS-02 con gli straordinari solo nel record unico
// last_solver_import_v70. Prima di sovrascriverlo (nuova importazione) e all'apertura si copia nella mappa per settimana,
// solo se quella settimana non ha già la sua voce (record con settimana dichiarata = attribuzione univoca).
function migrateOvertime(D){const l=D?.last_solver_import_v70,w=l?.week_start;if(!w||!l.overtime_per_employee)return false;
 D.straordinari_v375=D.straordinari_v375||{};if(D.straordinari_v375[w])return false;
 D.straordinari_v375[w]={input_id:l.input_id||'',soluzione:l.mode||'',stato:l.status||'',at:'',per_dipendente:JSON.parse(JSON.stringify(l.overtime_per_employee)),migrato:true};return true;}
const api={overtimeOf,migrateOvertime,sundayLedger,contractSnapshot,contractFor,CONTRACT_FIELDS,effectiveConfig,forState,pendingPermits,normalizePermitStatus:_normStatoPermesso,validSegments,hh};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.GOPVWeekAudit=api;
})(globalThis);
