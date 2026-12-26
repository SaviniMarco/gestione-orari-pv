/* Turni A/B/C dei dipendenti (modelli settimanali): fonte unica di controllo e normalizzazione.
 * Usato da: creazione del file per Colab (blocco dell'esportazione), salvataggio della scheda dipendente,
 * «Genera con Colab» (elenco «Da sistemare») e «Prepara la settimana» (errori raggruppati, «Normalizza», «Correggi»).
 *
 * Regola del motore Colab (invariata): un modello è una prima fascia e, se serve, una seconda fascia che inizia
 * quando la prima è finita o dopo. Orari nel formato HH:MM (24:00 ammesso solo come uscita).
 *
 * Causa del blocco segnalato nel collaudo 91.0.0 (settimana 14–20/12/2026): il vecchio controllo dell'esportazione
 * scriveva «formato non valido (e2=16:00, u2=20:00)» anche quando il formato era corretto e il problema era un altro
 * (seconda fascia uguale, contenuta o sovrapposta alla prima, oppure turno scritto solo nella seconda fascia), e
 * mostrava solo i valori della seconda fascia. Il salvataggio della scheda inoltre non controllava l'ordine delle
 * fasce, quindi questi modelli potevano essere salvati e poi bloccavano la creazione del file.
 *
 * Correzioni automatiche (solo quando il significato non cambia; ogni modifica è registrata in
 * D.normalizzazioni_turni_v95 con valori prima/dopo):
 *  - FORMATO: spazi, caratteri invisibili, «9:00», «9.00», «0900», «09:00:00», ore Excel → «09:00»;
 *  - SOLO_FASCIA2: turno scritto solo nella seconda fascia → spostato nella prima;
 *  - DUPLICATA: una fascia uguale o contenuta nell'altra (stesso turno scritto due volte) → resta la più ampia;
 *  - SCAMBIATE: seconda fascia prima della prima, senza sovrapposizione → fasce in ordine.
 * Da correggere a mano (il programma non può sapere cosa si intendeva): FASCE_SOVRAPPOSTE, FASCIA_INVERTITA,
 * COPPIA_INCOMPLETA, ORARIO_ILLEGGIBILE, FISSO_SENZA_MODELLO.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_NAME={LUN:'lunedì',MAR:'martedì',MER:'mercoledì',GIO:'giovedì',VEN:'venerdì',SAB:'sabato',DOM:'domenica'};
const LETTERS=['A','B','C'];
const FIELDS=['e1','u1','e2','u2'];
const CANON=/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const INVISIBLE=/[\u0000-\u001f\u007f\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]/g;
const pad=n=>String(n).padStart(2,'0');
const mins=v=>{if(!v)return null;const [h,m]=String(v).split(':').map(Number);return h*60+m;};
const isCanon=v=>CANON.test(String(v??''));
const blank=v=>v==null||String(v).replace(INVISIBLE,'').trim()==='';

/** Riporta un orario a «HH:MM». Restituisce '' se vuoto, null se non è riconoscibile come orario. */
function normTime(v){
 if(blank(v))return '';
 if(typeof v==='number'){if(v>=0&&v<1){const m=Math.round(v*1440);return m<1440?pad(Math.floor(m/60))+':'+pad(m%60):null;}return null;}
 let s=String(v).replace(INVISIBLE,'').trim();
 let m=/^\d{4}-\d{2}-\d{2}[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(s);// data e ora da Excel
 if(m){if(m[3]&&+m[3]!==0)return null;s=m[1]+':'+m[2];}
 s=s.replace(/^(\d{1,2})\s*[.,hH]\s*(\d{2})$/,'$1:$2');
 m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s)||(/^\d{3,4}$/.test(s)?[s,s.slice(0,-2),s.slice(-2)]:null)||(/^\d{1,2}$/.test(s)?[s,s,'00']:null);
 if(!m||(m[3]&&+m[3]!==0))return null;
 const h=+m[1],mi=+m[2];
 if(h===24&&mi===0)return '24:00';
 if(h>23||mi>59)return null;
 return pad(h)+':'+pad(mi);
}
/** Valore come lo vede la persona, con i caratteri invisibili resi visibili. */
function shown(v){if(v==null||v==='')return 'vuoto';const s=String(v);const inv=s.replace(INVISIBLE,'')!==s;return '«'+s.replace(INVISIBLE,'·').trim()+'»'+(inv?' (contiene spazi o caratteri invisibili)':'');}
const band=(a,b)=>`${a}–${b}`;

/**
 * Controlla un giorno di un modello. or = {e1,u1,e2,u2}.
 * Ritorna {issues:[{code,fixable,field,text,cosa}], fixed} dove fixed è il giorno corretto se tutte le anomalie
 * sono correggibili automaticamente (altrimenti null), oppure null se non c'è nulla da correggere.
 */
function checkDay(or){
 or=or&&typeof or==='object'?or:{};
 const issues=[],n={};let unreadable=false;
 for(const k of FIELDS){const raw=or[k];
  if(blank(raw)){n[k]='';if(raw!=null&&raw!=='')issues.push({code:'FORMATO',fixable:true,field:k,prima:raw,dopo:'',text:`campo ${label(k)} con soli spazi o caratteri invisibili`,cosa:'svuotare il campo'});continue;}
  if(typeof raw==='string'&&isCanon(raw)){n[k]=raw;continue;}
  const v=normTime(raw);
  if(v==null||v===''){unreadable=true;n[k]=raw;issues.push({code:'ORARIO_ILLEGGIBILE',fixable:false,field:k,prima:raw,text:`${label(k)} ${shown(raw)} non è un orario`,cosa:`scrivere l'orario come HH:MM, per esempio 09:00 o 15:30`});continue;}
  n[k]=v;issues.push({code:'FORMATO',fixable:true,field:k,prima:raw,dopo:v,text:`${label(k)} ${shown(raw)} scritto in modo non standard`,cosa:`diventa ${v}`});}
 if(unreadable)return{issues,fixed:null};
 const has1=!!(n.e1||n.u1),has2=!!(n.e2||n.u2);
 for(const [a,b,f] of [['e1','u1',1],['e2','u2',2]]){
  if(!!n[a]!==!!n[b]){issues.push({code:'COPPIA_INCOMPLETA',fixable:false,field:n[a]?b:a,text:`${f===1?'prima':'seconda'} fascia con ${n[a]?'entrata '+n[a]+' ma senza uscita':'uscita '+n[b]+' ma senza entrata'}`,cosa:`completare la ${f===1?'prima':'seconda'} fascia o svuotarla`});return{issues,fixed:null};}
  if(n[a]&&(n[a]==='24:00'||mins(n[b])<=mins(n[a]))){issues.push({code:'FASCIA_INVERTITA',fixable:false,field:b,text:`${f===1?'prima':'seconda'} fascia ${band(n[a],n[b])}: l'uscita non è dopo l'entrata`,cosa:`correggere entrata o uscita della ${f===1?'prima':'seconda'} fascia (turni oltre la mezzanotte non sono ammessi)`});return{issues,fixed:null};}}
 const out={e1:n.e1,u1:n.u1,e2:n.e2,u2:n.u2};
 if(!has1&&has2){issues.push({code:'SOLO_FASCIA2',fixable:true,field:'e2',text:`turno ${band(n.e2,n.u2)} scritto solo nella seconda fascia`,cosa:`spostato nella prima fascia (${band(n.e2,n.u2)}), ore invariate`});
  out.e1=n.e2;out.u1=n.u2;out.e2='';out.u2='';}
 else if(has1&&has2){const s1=mins(n.e1),f1=mins(n.u1),s2=mins(n.e2),f2=mins(n.u2);
  if(s2>=s1&&f2<=f1){issues.push({code:'DUPLICATA',fixable:true,field:'e2',text:`seconda fascia ${band(n.e2,n.u2)} ${s2===s1&&f2===f1?'uguale alla':'già compresa nella'} prima ${band(n.e1,n.u1)}`,cosa:`resta un solo turno ${band(n.e1,n.u1)}; la seconda fascia viene svuotata`});out.e2='';out.u2='';}
  else if(s1>=s2&&f1<=f2){issues.push({code:'DUPLICATA',fixable:true,field:'e1',text:`prima fascia ${band(n.e1,n.u1)} già compresa nella seconda ${band(n.e2,n.u2)}`,cosa:`resta un solo turno ${band(n.e2,n.u2)} nella prima fascia`});out.e1=n.e2;out.u1=n.u2;out.e2='';out.u2='';}
  else if(f2<=s1){issues.push({code:'SCAMBIATE',fixable:true,field:'e2',text:`seconda fascia ${band(n.e2,n.u2)} prima della prima ${band(n.e1,n.u1)}`,cosa:`fasce rimesse in ordine: ${band(n.e2,n.u2)} poi ${band(n.e1,n.u1)}, ore invariate`});out.e1=n.e2;out.u1=n.u2;out.e2=n.e1;out.u2=n.u1;}
  else if(s2<f1){issues.push({code:'FASCE_SOVRAPPOSTE',fixable:false,field:'e2',text:`le fasce ${band(n.e1,n.u1)} e ${band(n.e2,n.u2)} si sovrappongono dalle ${n.e2} alle ${n.u1<n.u2?n.u1:n.u2}`,cosa:`se è uno spezzato: uscita della prima fascia prima dell'entrata della seconda; se è un turno continuo: lascia solo la prima fascia ${band(n.e1,n.u1<n.u2?n.u2:n.u1)}`});return{issues,fixed:null};}}
 if(!issues.length)return{issues,fixed:null};
 return{issues,fixed:issues.every(i=>i.fixable)?out:null};
}
function label(k){return{e1:'entrata della prima fascia',u1:'uscita della prima fascia',e2:'entrata della seconda fascia',u2:'uscita della seconda fascia'}[k]||k;}

const hasTemplate=(t,view)=>LETTERS.some(L=>DAYS.some(g=>{const o=view(L,g);return o&&isCanon(o.e1)&&isCanon(o.u1);}));
/**
 * Esamina tutti i modelli A/B/C. Ritorna un elenco di anomalie:
 * {nome, turno, giorno, code, fixable, field, text, cosa, prima:{...}, dopo:{...}|null}
 */
function scan(D){
 const out=[];
 for(const [nome,t] of Object.entries(D?.turni_db||{})){if(!t||typeof t!=='object')continue;
  const fixedView={};
  for(const L of LETTERS)for(const [g,or] of Object.entries(t.turni?.[L]||{})){
   if(!or||typeof or!=='object'||FIELDS.every(k=>or[k]==null||or[k]===''))continue;
   const r=checkDay(or);if(r.fixed)fixedView[L+'|'+g]=r.fixed;
   for(const i of r.issues)out.push({nome,turno:L,giorno:g,...i,prima:pick(or),dopo:r.fixed});}
  if(!t.fless&&!hasTemplate(t,(L,g)=>t.turni?.[L]?.[g])){
   const after=hasTemplate(t,(L,g)=>fixedView[L+'|'+g]||t.turni?.[L]?.[g]);
   out.push({nome,turno:'',giorno:'',code:'FISSO_SENZA_MODELLO',fixable:after,field:'e1',text:after?'nessun turno A/B/C leggibile: si sistema con la normalizzazione':'dipendente con orario fisso senza nessun turno A/B/C',cosa:after?'si sistema con le correzioni automatiche dei turni':'compilare almeno il turno A (B e C sono facoltativi), oppure indicare «orario flessibile»',prima:null,dopo:null});}}
 return out;
}
const pick=or=>Object.fromEntries(FIELDS.map(k=>[k,or?.[k]??'']));

/** Applica le sole correzioni automatiche. Registra ogni modifica (prima/dopo). Ritorna {corretti, persone, log}. */
function normalize(D,opt={}){
 const log=[],at=new Date().toISOString(),people=new Set();
 for(const [nome,t] of Object.entries(D?.turni_db||{})){if(!t?.turni)continue;
  for(const L of LETTERS)for(const [g,or] of Object.entries(t.turni[L]||{})){
   if(!or||typeof or!=='object')continue;
   const r=checkDay(or);if(!r.fixed)continue;
   const prima=pick(or);Object.assign(or,r.fixed);
   if(FIELDS.every(k=>!or[k]))delete t.turni[L][g];
   log.push({at,nome,turno:L,giorno:g,prima,dopo:pick(r.fixed),motivi:[...new Set(r.issues.map(i=>i.code))],origine:opt.origine||'prepara_settimana'});people.add(nome);}}
 if(log.length){D.normalizzazioni_turni_v95=Array.isArray(D.normalizzazioni_turni_v95)?D.normalizzazioni_turni_v95:[];D.normalizzazioni_turni_v95.push(...log);}
 return{corretti:log.length,persone:[...people],log};
}

/** Righe del blocco dell'esportazione (testo semplice, una per anomalia, con la causa reale). */
function exportMessages(D){
 return scan(D).map(i=>i.code==='FISSO_SENZA_MODELLO'?`${i.nome} — ${i.text}: ${i.cosa}`
  :`${i.nome} — turno ${i.turno} ${i.giorno}: ${i.text}${i.fixable?' (correggibile con «Normalizza automaticamente» in Prepara la settimana)':' → '+i.cosa}`);
}

/** Correggi: apre la scheda del dipendente sui turni A/B/C ed evidenzia il campo. */
function openFix(nome,turno,giorno,field){
 // D-390: si corregge nella scheda dipendente (sezione Turni standard), non più nella vecchia finestra.
 if(typeof root.gopvOpenPerson==='function'){root.gopvOpenPerson(nome,{turno:turno||'A',giorno:giorno||'LUN'});return true;}
 const open=root.openDip||(typeof openDip==='function'?openDip:null);
 if(typeof open!=='function')return false;
 open(nome);
 const id=turno&&giorno?'t'+turno.toLowerCase()+'-'+giorno.toLowerCase()+'-'+(field||'e1'):'ta-lun-e1';
 setTimeout(()=>{const el=document.getElementById(id);if(!el)return;el.classList.add('t95-fix');el.style.outline='3px solid #c62828';el.style.background='#fdecea';
  el.scrollIntoView?.({block:'center'});try{el.focus();}catch(_){}
  const clear=()=>{el.style.outline='';el.style.background='';el.classList.remove('t95-fix');el.removeEventListener('input',clear);};el.addEventListener('input',clear);},80);
 return true;
}

const api={normTime,checkDay,scan,normalize,exportMessages,openFix,isCanon,DAY_NAME,shown};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV95Turni=api;
root.gopvOpenTurno=openFix;
})(typeof window!=='undefined'?window:globalThis);
