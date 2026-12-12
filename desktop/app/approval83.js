'use strict';
const {isDeepStrictEqual}=require('node:util');
const {createHash}=require('node:crypto');
const {forState}=require('./week-audit83');
const finalStatus=status=>status==='validata'||status==='pubblicata';
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const activeStatus=st=>st?.week_status_by_week?.[st.week_start]||st?.week_status||'bozza';
const sameEntries=(a,b)=>days.every(g=>isDeepStrictEqual(a?.[g]||[],b?.[g]||[]));

function reject(message,issues=[]){
 return {approvalRejected:true,error:message,issues:issues.slice(0,20)};
}
// RC-04: versioni della settimana (Resoconto settimane, D.versioni_settimana_v271), controllate anche dal server.
// - il preventivo (prima pubblicazione) non si modifica più;
// - il consuntivo si registra solo a settimana conclusa (giorno di Roma) e solo se la settimana ha un preventivo.
// Cancellare tutto il registro (reset) resta possibile.
const VKEY='versioni_settimana_v271';
function romeToday(){const t=process.env.GOPV_TEST_TODAY;if(/^\d{4}-\d{2}-\d{2}$/.test(t||''))return t;
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
const plusDays=(w,n)=>{const d=new Date(w+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
function validateVersions(st,previous){const now=st?.[VKEY],before=previous?.[VKEY];if(!now||typeof now!=='object')return null;const t=romeToday();
 for(const [w,v] of Object.entries(now)){const old=before?.[w]||{};
  if(old.preventivo&&v?.preventivo&&!isDeepStrictEqual(old.preventivo,v.preventivo))return reject('La versione pubblicata (preventivo) della settimana '+w+' non si può modificare.');
  if(old.preventivo&&!v?.preventivo)return reject('La versione pubblicata (preventivo) della settimana '+w+' non si può cancellare.');
  if(v?.consuntivo&&!isDeepStrictEqual(old.consuntivo,v.consuntivo)){
   if(!(plusDays(w,6)<t))return reject('Consuntivo della settimana '+w+' non registrato: si conferma a settimana conclusa (dal '+plusDays(w,7)+').');
   if(!v.preventivo)return reject('Consuntivo della settimana '+w+' non registrato: la settimana non è mai stata pubblicata.');}}
 return null;}
function validateApproval(st,previous,reason){
 const vr=validateVersions(st,previous);if(vr)return vr;
 const today=st.week_start, nextStatus=activeStatus(st), explicit=finalStatus(reason);
 if(explicit&&(!today||reason!==nextStatus))return reject('Salvataggio dello stato settimana incoerente.');
 const before=previous?.week_start===today
  ? {status:activeStatus(previous),entries:previous.entries}
  : {status:previous?.week_status_by_week?.[today]||previous?.week_archive?.[today]?.status,entries:previous?.week_archive?.[today]?.entries};
 const approving=finalStatus(nextStatus)&&(explicit||nextStatus!==before.status||!sameEntries(st.entries,before.entries));
 if(approving){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(today||'')||!Number.isFinite(Date.parse(today))||
     new Date(today).toISOString().slice(0,10)!==today||new Date(today).getUTCDay()!==1)
   return reject('Seleziona un lunedì valido prima di confermare l’orario.');
  if(!explicit)return reject('Per salvare turni nuovi come definitivi, usa Valida o Pubblica.');
 }
 // Old archived weeks can be retained and the previous active week can be
 // archived as-is. An ordinary save cannot certify a different archived plan.
 for(const w of new Set([...Object.keys(st.week_archive||{}),...Object.keys(st.week_status_by_week||{})])){
  if(w===today)continue;
  const archive=st.week_archive?.[w],status=st.week_status_by_week?.[w];
  const oldArchive=previous?.week_archive?.[w],oldStatus=previous?.week_status_by_week?.[w];
  const oldActive=previous?.week_start===w;
  const oldActiveStatus=oldActive?activeStatus(previous):null;
  if(finalStatus(status)&&status!==oldStatus&&status!==oldActiveStatus)
   return reject('La settimana '+w+' deve essere aperta e controllata prima di confermarla.');
  if(finalStatus(archive?.status)&&!(archive.status===oldArchive?.status&&sameEntries(archive.entries,oldArchive.entries))&&
     !(archive.status===oldActiveStatus&&sameEntries(archive.entries,previous.entries)))
   return reject('Non è possibile confermare un orario modificato direttamente nell’archivio della settimana '+w+'.');
  if(finalStatus(status)&&archive&&!finalStatus(archive.status)&&!sameEntries(archive.entries,oldArchive?.entries))
   return reject('Archivio e stato finale non coerenti per la settimana '+w+'.');
 }
 if(!approving)return null;
 if(!Object.keys(st.turni_db).length)return reject('Inserisci almeno un dipendente prima di confermare l’orario.');
 let audit;
 try{audit=forState(st).auditSchedule();}
 catch{return reject('Dati orario non validi: impossibile completare il controllo.');}
 if(!audit.ok)return reject('Orario non confermato: '+audit.errors.length+' violazioni bloccanti. '+audit.errors[0].message,audit.errors);
 // Recompute independently; store the evidence alongside the approved plan.
 st.hard_validation_v70={...audit,source:'server',status:nextStatus,fingerprint:createHash('sha256').update(JSON.stringify(st.entries)).digest('hex')};
 return null;
}
module.exports={validateApproval,validateVersions,romeToday};
