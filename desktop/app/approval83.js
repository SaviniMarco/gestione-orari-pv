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
// Cancellare tutto il registro resta possibile solo con il reset esplicito (RS-05).
const VKEY='versioni_settimana_v271';
function romeToday(){const t=process.env.GOPV_TEST_TODAY;if(/^\d{4}-\d{2}-\d{2}$/.test(t||''))return t;
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
const plusDays=(w,n)=>{const d=new Date(w+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
// RS-05 (revisione straordinaria 17/12): si controllano TUTTE le settimane del registro precedente, non solo quelle
// presenti nel nuovo stato. Togliere una settimana (o l'intero registro) con un salvataggio normale cancellerebbe preventivo,
// ripubblicazioni e consuntivo: respinto. Solo le procedure esplicite e confermate, con punto di ripristino creato prima
// (reset dei dati, importazione di un archivio che sostituisce tutto), passano opts.reset.
const VFIELDS=[['preventivo','La versione pubblicata (preventivo)'],['ultima_pubblicazione','L’ultima pubblicazione'],['consuntivo','Il consuntivo']];
function validateVersions(st,previous,opts){if(opts?.reset)return null;
 const raw=st?.[VKEY],now=raw&&typeof raw==='object'?raw:{},before=previous?.[VKEY]&&typeof previous[VKEY]==='object'?previous[VKEY]:{};const t=romeToday();
 for(const [w,old] of Object.entries(before)){const v=now[w];
  for(const [k,lab] of VFIELDS)if(old?.[k]&&!v?.[k])return reject(lab+' della settimana '+w+' non si può cancellare con un salvataggio normale: lo storico della settimana resta conservato.');}
 for(const [w,v] of Object.entries(now)){const old=before?.[w]||{};
  if(old.preventivo&&v?.preventivo&&!isDeepStrictEqual(old.preventivo,v.preventivo))return reject('La versione pubblicata (preventivo) della settimana '+w+' non si può modificare.');
  if(v?.consuntivo&&!isDeepStrictEqual(old.consuntivo,v.consuntivo)){
   if(!(plusDays(w,6)<t))return reject('Consuntivo della settimana '+w+' non registrato: si conferma a settimana conclusa (dal '+plusDays(w,7)+').');
   if(!v.preventivo)return reject('Consuntivo della settimana '+w+' non registrato: la settimana non è mai stata pubblicata.');}}
 return null;}
// Salvataggi che sostituiscono tutto dopo conferma scritta e punto di ripristino (salvataggi97 reset, loadFile).
const RESET_REASONS=new Set(['reset','import_archivio']);
function validateApproval(st,previous,reason){
 const vr=validateVersions(st,previous,{reset:RESET_REASONS.has(reason)});if(vr)return vr;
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
 if(!approving){recheck(st,nextStatus);return null;}
 if(!Object.keys(st.turni_db).length)return reject('Inserisci almeno un dipendente prima di confermare l’orario.');
 let audit;
 try{audit=forState(st).auditSchedule();}
 catch{return reject('Dati orario non validi: impossibile completare il controllo.');}
 if(!audit.ok)return reject('Orario non confermato: '+audit.errors.length+' violazioni bloccanti. '+audit.errors[0].message,audit.errors);
 // Recompute independently; store the evidence alongside the approved plan.
 st.hard_validation_v70={...audit,source:'server',status:nextStatus,fingerprint:createHash('sha256').update(JSON.stringify(st.entries)).digest('hex')};
 return null;
}
// Anomalia 01 (revisione 17/12): settimana validata/pubblicata salvata senza cambiare turni, ma con dati da cui dipende
// cambiati (ripristino «Persone» senza chiavi, regole, calendario…). Prima il server teneva la certificazione positiva della
// pubblicazione. Ora ricontrolla: con violazioni bloccanti la certificazione diventa negativa (ricontrollo:true, data della
// certificazione originale conservata). Lo stato resta «pubblicata» e il preventivo non cambia (D-376: «da ricontrollare»,
// Zucchetti bloccato); tornata valida, la certificazione torna positiva. Nessun salvataggio respinto: i dati restano dell'utente.
function recheck(st,nextStatus){
 if(!finalStatus(nextStatus)||!st?.week_start||!st.turni_db||!Object.keys(st.turni_db).length)return;
 let audit;try{audit=forState(st).auditSchedule();}catch{audit={ok:false,errors:[{code:'CONTROLLO_NON_ESEGUITO',message:'Dati orario non validi: impossibile completare il controllo.'}],warnings:[]};}
 const old=st.hard_validation_v70,fp=createHash('sha256').update(JSON.stringify(st.entries)).digest('hex');
 if(audit.ok&&old?.ok&&old.fingerprint===fp)return;
 st.hard_validation_v70={...audit,source:'server',status:nextStatus,fingerprint:fp,ricontrollo:!audit.ok,certificata_il:old?.certificata_il||old?.checked_at||''};
}
module.exports={validateApproval,recheck,validateVersions,romeToday,RESET_REASONS};
