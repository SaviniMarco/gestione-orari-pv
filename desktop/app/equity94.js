/* Fase 11 (parte 2) — Domeniche e sabati liberi. Collaudo 95.0.0: la schermata non mostra più proposte persona per persona
 * (vedi estimate/render): decide Colab; proposals() resta come funzione di calcolo e per i test.
 * Storico: Proposte di riposo secondo equità. Solo SUGGERIMENTI del programma;
 * i pesi di ottimizzazione del motore non cambiano.
 * Misure per persona (storico pertinente: settimane PRECEDENTI dello stesso anno di riferimento, GOPV93Rotation):
 *  - settimane lavorate = settimane dello storico (dalla data di assunzione) in cui la persona ha almeno un turno;
 *  - domeniche (sabati) lavorate e quota sul servizio; quota del gruppo = totale lavorate / totale settimane in servizio;
 *  - «debito» = lavorate − quota del gruppo × settimane in servizio (positivo = ha lavorato più della sua parte);
 *  - domeniche consecutive lavorate fino alla settimana precedente e settimane dall'ultima domenica libera.
 * Un nuovo assunto (nessuna settimana in servizio) parte da zero: nessun debito. Ore di contratto e domeniche lavorate
 * sono misure distinte: il part-time NON fa automaticamente meno domeniche. I turni inseriti a mano della settimana
 * contano una volta sola (chi ha già un turno bloccato la domenica non è proposto; chi ha già «R» è già libero).
 * Stati: proposta → «Lascia come preferenza» (al motore come preferenza: livello qualità, peso dell'equità weekend
 * esistente) oppure «Conferma e blocca» (= «R» nella griglia, riposo deciso vincolante). Una cella vuota non è un riposo.
 * Prima del blocco il programma mostra se la scelta crea una mancanza certa (es. domenica senza chiavi).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=s=>{const m=String(s??'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const pct=x=>Math.round(x*100)+'%';
const S=()=>typeof D!=='undefined'?D:root.D;
const week=()=>S()?.week_start||'';
const R=()=>root.GOPV93Rotation,F=()=>root.GOPV92Feasibility,P=()=>root.GOPV94Prepare,W=()=>root.GOPVWeek;
const FIELD={DOM:'domeniche',SAB:'sabati'},LAB={DOM:'domenica',SAB:'sabato'},LABP={DOM:'domeniche',SAB:'sabati'};
function monday(iso){const d=new Date(String(iso||'').slice(0,10)+'T00:00:00Z');if(isNaN(d))return null;d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function list(w=week()){const d=S();if(!d)return[];d.riposi_v94=d.riposi_v94||{};d.riposi_v94[w]=d.riposi_v94[w]||[];return d.riposi_v94[w];}
function saved(){try{(root.setMod||(typeof setMod==='function'?setMod:null))?.();}catch(_){}}

/** Statistiche di equità per giorno (DOM/SAB) dallo storico pertinente. history: {settimana:{dipendenti:{nome:{...}}}} */
function stats(history,people,weekStart,day='DOM'){
 const field=FIELD[day],weeks=Object.keys(history||{}).filter(w=>R().historyWeekOk(w,weekStart)).sort();
 const out={};
 for(const p of people){const hire=monday(p.assunzione)||null;const rec=w=>((history[w]||{}).dipendenti||{})[p.nome];const mine=weeks.filter(w=>(!hire||monday(w)>=hire)&&(+(rec(w)||{}).giorni||0)>0);// settimane lavorate (ferie intere escluse)
  let worked=0;const seq=[];for(const w of mine){const r=((history[w]||{}).dipendenti||{})[p.nome]||{};const did=(+r[field]||0)>0;if(did)worked++;seq.push(did);}
  let consec=0;for(let i=seq.length-1;i>=0&&seq[i];i--)consec++;
  let sinceOff=null;for(let i=seq.length-1;i>=0;i--)if(!seq[i]){sinceOff=seq.length-1-i;break;}
  out[p.nome]={servizio:mine.length,lavorate:worked,consecutive:consec,dall_ultima_libera:sinceOff,nuovo:mine.length===0};}
 const tot=Object.values(out).reduce((a,x)=>a+x.servizio,0),lav=Object.values(out).reduce((a,x)=>a+x.lavorate,0);
 const rate=tot?lav/tot:0;
 for(const x of Object.values(out)){x.quota=x.servizio?x.lavorate/x.servizio:null;x.debito=x.servizio?x.lavorate-rate*x.servizio:0;}
 return{per:out,quota_gruppo:rate,settimane:weeks.length};
}

const audit=root.GOPVWeekAudit||(typeof require==='function'?require('./week-audit83.js'):null);
const LIM=()=>root.GOPVLimiti||(typeof require==='function'?(()=>{try{return require('./limiti408.js');}catch(_){return null;}})():null);// D-408
// D-408: domeniche di riposo ammesse nel mese (Regole › Riposi). Infinito = regola disattivata.
const domMax=()=>{const L=LIM()?.of(S()||{});return !L?2:L.domenicheModo==='off'?Infinity:L.domeniche;};
const domTxt=c=>{const m=domMax();return c+(Number.isFinite(m)?'/'+m:'')+' domeniche di riposo nel mese. ';};
function month(n,w=week()){return audit.sundayLedger(S()||{},n,w);}
function canOffer(payload,names){
 if(!payload)return false;
 const locks={...(payload.turni_manual_locked||{}),DOM:[...(payload.turni_manual_locked?.DOM||[]),...names.map(nome=>({nome,riposo_esplicito:true,tipo:'riposo'}))]};
 const issues=F().analyze({...payload,turni_manual_locked:locks}).problemi;
 const old=F().analyze(payload).problemi;
 return !issues.some(x=>worsens(x,old));
}
/** Un problema conta solo se nasce o peggiora con il riposo: una mancanza della domenica già presente e non
 * aggravata (es. obiettivo o chiavi già scoperti per altri motivi) non blocca le domeniche libere degli altri. */
function worsens(x,old){
 const y=old.find(o=>o.tipo===x.tipo&&o.dove===x.dove);if(!y)return true;
 const n=v=>Number.isFinite(Number(v))?Number(v):null;
 if(n(x.ore_mancanti)!=null&&n(y.ore_mancanti)!=null&&n(x.ore_mancanti)>n(y.ore_mancanti))return true;
 if(n(x.utilizzabili)!=null&&n(y.utilizzabili)!=null&&n(x.utilizzabili)<n(y.utilizzabili))return true;
 return false;
}
/** Collaudo 95.0.0: una proposta nasce solo da un motivo di equità nello storico di quest'anno: ha lavorato più della
 * media del gruppo (debito > 0) oppure almeno 2 domeniche/sabati consecutivi. Senza storico nessuno ha un motivo:
 * prima il programma proponeva tutti i «nuovi» fino a disponibili − minimo (40 proposte nella settimana 14–20/12). */
const reason=s=>!!s&&!s.nuovo&&(s.debito>1e-9||s.consecutive>=2);
function motive(day,s,g){
 if(s.nuovo)return `nuovo nello storico di quest'anno: nessun debito di ${LABP[day]}; proposto solo per completare il turno di riposo del gruppo`;
 const parts=[`ha lavorato ${s.lavorate} ${LABP[day]} su ${s.servizio} settimane lavorate (${pct(s.quota)}; media del gruppo ${pct(g.quota_gruppo)})`];
 if(s.consecutive>=2)parts.push(`${s.consecutive} ${LABP[day]} consecutive fino alla settimana scorsa`);
 if(s.dall_ultima_libera==null&&s.servizio)parts.push(`nessuna ${LAB[day]} libera nello storico di quest'anno`);else if(s.dall_ultima_libera>=2)parts.push(`ultima ${LAB[day]} libera ${s.dall_ultima_libera+1} settimane fa`);
 return parts.join('; ');
}

/** Quante persone servono almeno quel giorno (minimo/obiettivo di negozio: picco di persone e ore-persona). */
function needed(payload,M,day){const op=M.open[day];if(!op)return null;const t=payload.presidio||{};let peak=0,mins=0;
 for(let sl=op[0];sl<op[1];sl+=M.gran){const raw=Number((t[day]||{})[hm(Math.floor(sl/60)*60)]);const n=Math.max(M.storeMin(day,sl),day!=='DOM'&&Number.isFinite(raw)?Math.round(raw):0);peak=Math.max(peak,n);mins+=n*M.gran;}
 return Math.max(peak,Math.ceil(mins/Math.max(60,M.maxDay)));}

/** Proposte per DOM e SAB. Ogni proposta è verificata con il controllo di fattibilità: nessuna mancanza certa nuova. */
function proposals(payload,opt={}){
 const d=S(),f=F(),M=f.model(payload),hist=d?.rotazioni_history||{},out=[],state=list();
 const days=(opt.days||['DOM','SAB']).filter(x=>M.open[x]);
 const lockedRow=(n,g)=>((payload.turni_manual_locked||{})[g]||[]).find(r=>r.nome===n);
 for(const day of days){
  const people=M.emps.filter(e=>!M.excluded(e)).map(e=>({nome:e.nome,assunzione:(d?.turni_db?.[e.nome]||{}).data_inizio_contratto??(d?.turni_db?.[e.nome]||{}).data_assunzione,e}));
  const g=stats(hist,people,week(),day);
  const already=people.filter(p=>{const r=lockedRow(p.nome,day);return r&&r.riposo_esplicito;}).map(p=>p.nome);
  const avail=people.filter(p=>!M.absence(p.e,day,null)&&!lockedRow(p.nome,day)&&!M.fixed[p.nome]?.[day]);
  const need=needed(payload,M,day)??0;
  let n=Math.max(0,avail.length-need);
  const ranked=avail.filter(p=>day!=='DOM'||month(p.nome).dates.length<domMax()).map(p=>({...p,s:g.per[p.nome]})).sort((a,b)=>(b.s.debito-a.s.debito)||(b.s.consecutive-a.s.consecutive)||a.nome.localeCompare(b.nome));
  const chosen=[];
  for(const c of ranked){if(chosen.length>=n)break;if(!reason(c.s))continue;// collaudo 95: solo chi ha un motivo di equità (prima: tutti i nuovi nello storico)
   if(day==='DOM'&&!canOffer(payload,[...chosen,c.nome]))continue;
   const st=state.find(x=>x.nome===c.nome&&x.giorno===day);
   out.push({nome:c.nome,giorno:day,motivo:(day==='DOM'?domTxt(month(c.nome).dates.length):'')+motive(day,c.s,g),stato:st?.stato||'proposta',misure:c.s});chosen.push(c.nome);}
  for(const nm of already)out.push({nome:nm,giorno:day,motivo:`riposo già deciso («R»)`,stato:'confermato',misure:g.per[nm]});
  out.meta=out.meta||{};out.meta[day]={necessarie:need,disponibili:avail.length,quota_gruppo:g.quota_gruppo,settimane_storico:g.settimane};
 }
 return out;
}

/** Conseguenze del blocco: nuove mancanze certe con «R» per la persona (programma, file per Colab in prova). */
function checkBlock(nome,giorno){
 const p=P(),before=p.compute().payload;
 const after=p.whatIf(d=>{W().writeCell(d,nome,giorno,W().parse('R'));});
 return p.consequences(before,after.payload);
}
function prefer(nome,giorno,motivo){if(P()?.locked())return false;const L=list();const i=L.findIndex(x=>x.nome===nome&&x.giorno===giorno);const it={nome,giorno,stato:'preferenza',motivo,creata:new Date().toISOString()};if(i>=0)L[i]=it;else L.push(it);saved();return true;}
function confirm(nome,giorno,motivo){if(P()?.locked()||(giorno==='DOM'&&(month(nome).dates.length>=domMax()||!canOffer(P().compute().payload,[nome]))))return false;W().writeCell(S(),nome,giorno,W().parse('R'));const L=list();const i=L.findIndex(x=>x.nome===nome&&x.giorno===giorno);const it={nome,giorno,stato:'confermato',motivo,creata:new Date().toISOString()};if(i>=0)L[i]=it;else L.push(it);saved();return true;}
function cancel(nome,giorno){if(P()?.locked())return false;const L=list(),i=L.findIndex(x=>x.nome===nome&&x.giorno===giorno);if(i<0)return false;const it=L[i];L.splice(i,1);
 if(it.stato==='confermato'){const row=W().rowFor(S(),giorno,nome);if(row&&row.riposo_esplicito)W().writeCell(S(),nome,giorno,W().parse(''));}saved();return true;}
/** Esportazione: solo le preferenze (non vincolanti). I riposi confermati sono già «R» nella griglia (righe bloccate). */
function applyToPayload(payload){if(!payload)return payload;const w=payload.week_start||week();
 for(const emp of payload.dipendenti||[]){
  const m=month(emp.nome,w),lock=(payload.turni_manual_locked?.DOM||[]).find(r=>r.nome===emp.nome&&r.riposo_esplicito);
  emp.domenica_lavoro_per_limite=!!(m.date&&m.dates.length>=domMax()&&m.current!=='other'&&!(payload.config?.chiuso_gg?.DOM));
  const soft=LIM()?.of(S()||{}).domenicheModo==='soft';if(emp.domenica_lavoro_per_limite&&soft)emp.domenica_limite_modo='soft';
  if(emp.domenica_lavoro_per_limite&&!soft&&(m.current==='rest'||lock))throw Error(emp.nome+': domeniche di riposo oltre il massimo di '+domMax()+' nel mese ('+[...m.dates,m.date].sort().join(', ')+'). Verifica il riposo confermato.');
 }
 payload.riposi_preferiti_v94=(((S()?.riposi_v94)||{})[w]||[]).filter(x=>x.stato==='preferenza'&&(x.giorno!=='DOM'||month(x.nome,w).dates.length<domMax())).map(x=>({nome:x.nome,giorno:x.giorno}));return payload;}

// ---------- interfaccia (sezione della schermata «Prepara la settimana») ----------
let cache={sig:'',items:null};
function signature(){const d=S();return JSON.stringify([week(),list(),Object.keys(d?.rotazioni_history||{}).length]);}
/** Collaudo 95.0.0 (richiesta di Marco): il programma NON chiede a chi dare la domenica. Stima soltanto se il presidio
 * permette domeniche libere; chi lavora e chi riposa lo decide Colab (equità weekend sullo storico, massimo 2 domeniche
 * di riposo al mese come vincolo, chiavi e presidio come vincoli). Il direttore interviene solo se vuole, con «R» in griglia. */
function estimate(payload,day='DOM'){
 const d=S(),M=F().model(payload);if(!M.open[day])return null;
 const lockedRow=n=>((payload.turni_manual_locked||{})[day]||[]).find(r=>r.nome===n);
 const people=M.emps.filter(e=>!M.excluded(e));
 const avail=people.filter(e=>!M.absence(e,day,null)&&!lockedRow(e.nome)?.riposo_esplicito);// chi ha un turno fissato lavora: conta
 const need=needed(payload,M,day)??0,obbligati=avail.filter(e=>month(e.nome).dates.length>=2).length;
 const decisi=people.filter(e=>lockedRow(e.nome)?.riposo_esplicito).map(e=>e.nome);
 return{giorno:day,disponibili:avail.length,necessarie:need,possibili:Math.max(0,avail.length-need),obbligati,decisi,settimane_storico:Object.keys(d?.rotazioni_history||{}).filter(w=>R().historyWeekOk(w,week())).length};
}
/** EV-18 (opzione senza domande, D-73 invariata): indice di precedenza per la domenica libera, SOLO informativo.
 * Ordine: chi ha lavorato più domeniche della media del gruppo (debito), poi domeniche consecutive, poi settimane
 * dall'ultima domenica libera. Esclusi: assenti, giorno fisso, riposo già deciso, chi ha già 2 domeniche di riposo nel mese.
 * Nessuna scrittura: decide Colab (equità weekend sullo storico), il direttore interviene solo con «R». */
function priority(payload,day='DOM'){
 const d=S(),f=F(),M=f.model(payload);if(!M.open[day])return[];
 const lockedRow=n=>((payload.turni_manual_locked||{})[day]||[]).find(r=>r.nome===n);
 const people=M.emps.filter(e=>!M.excluded(e)).map(e=>({nome:e.nome,assunzione:(d?.turni_db?.[e.nome]||{}).data_inizio_contratto??(d?.turni_db?.[e.nome]||{}).data_assunzione,e}));
 const g=stats(d?.rotazioni_history||{},people,week(),day);
 return people.filter(p=>!M.absence(p.e,day,null)&&!lockedRow(p.nome)&&!M.fixed[p.nome]?.[day]&&(day!=='DOM'||month(p.nome).dates.length<domMax()))
  .map(p=>({nome:p.nome,s:g.per[p.nome],mese:day==='DOM'?month(p.nome).dates.length:null}))
  .sort((a,b)=>(b.s.debito-a.s.debito)||(b.s.consecutive-a.s.consecutive)||((b.s.dall_ultima_libera??99)-(a.s.dall_ultima_libera??99))||a.nome.localeCompare(b.nome))
  .map((x,i)=>({pos:i+1,nome:x.nome,motivo:reason(x.s),debito:Math.round(x.s.debito*10)/10,consecutive:x.s.consecutive,mese:x.mese,spiegazione:(x.mese!=null?domTxt(x.mese):'')+(x.s.nuovo?`nuovo nello storico di quest'anno: nessun debito di ${LABP[day]}`:motive(day,x.s,g))}));
}
function priorityHtml(payload,e){
 let L=[];try{L=priority(payload,'DOM');}catch(_){return'';}
 if(!e||!e.possibili||!L.length)return'';
 const top=L.slice(0,Math.max(e.possibili,Math.min(L.length,5)));
 return `<div class="p94-prio" data-eq-prio><div class="p94-note"><b>Chi ha la precedenza</b> (solo informazione: decide Colab)</div><ol class="p94-prio-l">${top.map(x=>`<li data-prio="${esc(x.nome)}"><b>${esc(x.nome)}</b>${x.motivo?'':' · nessun motivo di equità'} <span class="p94-note">${esc(x.spiegazione)}</span></li>`).join('')}</ol></div>`;
}
function render(host,payload){
 if(!host)return;if(!payload){host.innerHTML='';return;}
 let e=null,err='';try{e=estimate(payload,'DOM');}catch(x){err=x.message;}
 const ro=P()?.locked(),old=list().filter(x=>x.stato==='preferenza');
 const msg=!e?(err?'Stima non disponibile: '+err:'Il negozio è chiuso la domenica.')
  :e.possibili>0?`Domenica: servono almeno ${e.necessarie} persone per il presidio, ne sono disponibili ${e.disponibili}. Le domeniche libere sono possibili: le assegna Colab da solo, rispettando presidio e chiavi, e dà la precedenza a chi ha lavorato più domeniche${e.settimane_storico?` (storico di ${e.settimane_storico} settimane)`:' (oggi non c\'è ancora storico di quest\'anno: parte alla pari per tutti)'}. Non devi scegliere nulla.`
  :`Domenica: servono almeno ${e.necessarie} persone per il presidio e ne sono disponibili ${e.disponibili}. Il presidio non permette domeniche libere questa settimana: nessuna domanda.`;
 host.innerHTML=`<details class="p94-eq" ${old.length?"open":""}><summary class="p94-h">Domeniche libere: le decide Colab</summary>
  <p class="p94-note" data-eq-stima>${esc(msg)}</p>
  ${priorityHtml(payload,e)}
  <p class="p94-note">${Number.isFinite(domMax())?`Regole applicate: al massimo ${domMax()} domeniche di riposo nel mese (le ferie non contano),`:'Regole applicate:'} giorno libero fisso rispettato, nessun riposo a chi serve per le chiavi.${e&&e.obbligati?` ${e.obbligati} persona/e hanno già ${domMax()} domeniche di riposo nel mese: questa domenica lavorano.`:''} Se vuoi decidere tu un riposo, scrivi «R» nella griglia${e&&e.decisi.length?` (già decisi: ${esc(e.decisi.join(', '))})`:''}.</p>
  ${old.map(x=>`<div class="p94-row obiettivo" data-eq="${esc(x.nome)}|${x.giorno}"><div class="t"><div class="tag">Preferenza salvata in precedenza</div><div class="txt">${esc(x.nome)} · ${esc(LAB[x.giorno]||x.giorno)} libera (Colab può cambiarla)</div></div>${ro?'':`<button class="ds-btn sec" data-cancel-pref="${esc(x.nome)}|${x.giorno}">Togli</button>`}</div>`).join('')}</details>`;
 host.querySelectorAll('[data-cancel-pref]').forEach(b=>b.onclick=()=>{const [n,g]=b.dataset.cancelPref.split('|');cancel(n,g);cache.sig='';P()?.render(true);});
}
function decisionsHtml(){return list().map(x=>`<div class="p94-dec" data-dec="eq"><span><b>${x.stato==='confermato'?'Riposo confermato':'Preferenza di riposo'}:</b> ${esc(x.nome)} · ${esc(LAB[x.giorno]||x.giorno)} libera${x.stato==='confermato'?' · vincolante («R»)':' · Colab può cambiarla'}</span></div>`).join('');}

const api={stats,estimate,priority,proposals,needed,checkBlock,prefer,confirm,cancel,applyToPayload,render,decisionsHtml,signature,list};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV94Equity=api;
})(typeof window!=='undefined'?window:globalThis);
