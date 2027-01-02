/* Fase 11 — «Crea l’orario» (programma, prima di Colab). Una sola schermata operativa.
 * Il PC CONTROLLA e REGISTRA le decisioni; Colab costruisce l'orario rispettando quelle confermate. Nessun solver locale.
 * Fonte unica dei dati: lo stesso file per Colab che il programma crea (GOPV92Coverage.dryRunPayload, senza salvarlo)
 * analizzato con le stesse regole del motore (GOPV92Feasibility). Ogni riga ha un'etichetta:
 *  - «Mancanza certa»: nessun orario può rispettare un minimo obbligatorio (persone per fascia, ore, cassa, chiavi,
 *    turni inseriti a mano non conformi, ore di contratto non pianificabili);
 *  - «Obiettivo a rischio»: il minimo è raggiungibile ma l'obiettivo (persone desiderate per fascia o minimo
 *    «preferibile») no;
 *  - «Dati da completare»: manca un dato per decidere (file non creabile, orari, contratti, chiavi, turni fissi);
 *  - «Nessuna impossibilità evidente»: il controllo non trova impossibilità (Colab resta necessario).
 * Le persone POTENZIALMENTE disponibili non sono persone pianificate: una griglia vuota non è una scopertura.
 * Decisioni (database locale, per settimana): coperture assegnate (D.coperture_forzate_v92), minimi della fascia
 * (D.minimi_fascia_v92), prese d'atto (D.prese_atto_v94), riposi proposti/confermati (equity94.js).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DAY_NAME={LUN:'Lunedì',MAR:'Martedì',MER:'Mercoledì',GIO:'Giovedì',VEN:'Venerdì',SAB:'Sabato',DOM:'Domenica'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const up=v=>String(v??'').trim().toUpperCase();
const tm=s=>{const m=String(s??'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
const hm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const hShort=m=>{m=typeof m==='number'?m:tm(m);return m%60?hm(m):String(Math.floor(m/60));};
const range=(a,b)=>`${hShort(a)}–${hShort(b)}`;
const h1=v=>(root.GOPVHours||(typeof require==='function'?require('./hours.js'):null)).ore(v); // ore:minuti (99.2.0)
const plural=(n,a,b)=>`${n} ${n===1?a:b}`;
const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1).toLowerCase():s;
const repName=g=>g?cap(g):'Negozio';
const S=()=>typeof D!=='undefined'?D:root.D;
const week=()=>S()?.week_start||'';
const F=()=>root.GOPV92Feasibility,C=()=>root.GOPV92Coverage;
const segs=r=>[['e1','u1'],['e2','u2'],['e3','u3'],['e4','u4']].map(([a,b])=>[tm(r?.[a]),tm(r?.[b])]).filter(([a,b])=>a!=null&&b!=null&&b>a);

// ---------- decisioni della settimana ----------
function list(key,w=week()){const d=S();if(!d)return[];d[key]=d[key]||{};d[key][w]=d[key][w]||[];return d[key][w];}
const acks=w=>list('prese_atto_v94',w);
function saved(){try{(root.setMod||(typeof setMod==='function'?setMod:null))?.();}catch(_){}}
/** Settimana validata o pubblicata: la preparazione legge ma non modifica (niente modifiche automatiche). */
function locked(){const st=String(S()?.week_status||'').toLowerCase();return st==='pubblicata'||st==='validata';}
const ackKey=r=>[r.giorno||'',r.dal||'',r.al||'',up(r.reparto||''),r.tipo_base||r.tipo||''].join('|');

// ---------- analisi (pura: payload -> righe) ----------
function rowText(p){
 if(p.staccata||p.gradino)return `${DAY_NAME[p.giorno]} ${range(p.dal,p.al)} · ${p.tipo.replace(' impossibile','')} · ${p.perche.replace(/^(LUN|MAR|MER|GIO|VEN|SAB|DOM) /,'')}`;// D-413/D-434
 if(p.manuale)return `${DAY_NAME[p.giorno]||p.giorno} · ${p.persona} · ${p.fascia} · ${p.regola}`;
 if(p.giorno&&p.dal&&p.al){const miss=Math.max(0,(p.minimo||0)-(p.utilizzabili||0));
  return `${DAY_NAME[p.giorno]} ${range(p.dal,p.al)} · ${repName(p.reparto)} · Minimo ${p.minimo} · Al massimo ${p.utilizzabili} disponibil${p.utilizzabili===1?'e':'i'} · Manca ${plural(miss,'persona','persone')}`;}
 if(p.ore_mancanti!=null){const where=p.settimana?'Settimana':DAY_NAME[p.giorno]||p.giorno;
  return `${where} · ${repName(p.reparto)} · Servono ${h1(p.ore_richieste)} h-persona · Utilizzabili al massimo ${h1(p.ore_utilizzabili)} h · Mancano almeno ${h1(p.ore_mancanti)} h`;}
 if(p.turni_richiesti!=null)return `Settimana · ${repName(p.reparto)} · Servono almeno ${p.turni_richiesti} turni (massimo ${h1(p.max_ore_giorno||8)} h a persona al giorno) · Le persone abilitate hanno al massimo ${p.giorni_utilizzabili} giorni di lavoro · Manca almeno ${plural(p.turni_richiesti-p.giorni_utilizzabili,'turno','turni')}`;// RS-17
 if(/^Chiavi/.test(p.tipo))return `${DAY_NAME[p.giorno]||''} · ${p.tipo.replace(' impossibili','')} · ${p.perche}`;
 if(p.persona)return `${p.persona} · ${p.tipo} · ${p.perche}`;
 return `${p.tipo} · ${p.dove}`;
}

/** Obiettivo per fascia (persone desiderate in negozio, presidio curva/budget): a rischio se nemmeno tutte le persone
 * disponibili lo raggiungono, mentre il minimo sì. Stesso dato che il motore usa come obiettivo (payload.presidio). */
function targetRisks(payload,hardRows){
 const f=F(),M=f.model(payload),out=[],gran=M.gran,tgt=payload.presidio||{};
 const failed=new Set(hardRows.filter(r=>r.giorno&&r.dal&&!r.reparto).flatMap(r=>{const s=[];for(let x=tm(r.dal);x<tm(r.al);x+=gran)s.push(r.giorno+'|'+x);return s;}));
 const rows=[];
 for(const d of DAYS){const op=M.open[d];if(!op)continue;
  for(let sl=op[0];sl<op[1];sl+=gran){const raw=(tgt[d]||{})[hm(Math.floor(sl/60)*60)];const t=Math.round(Number(raw));if(!Number.isFinite(t)||t<=0)continue;
   const mn=M.storeMin(d,sl);if(t<=mn||failed.has(d+'|'+sl))continue;
   const fx=f.fixedAt(M,payload,d,sl),fxN=new Set(fx.map(x=>x.nome));
   const free=M.emps.filter(e=>!M.excluded(e)&&!fxN.has(e.nome)&&!(M.fixed[e.nome]?.[d])&&!M.absence(e,d,sl)).length;
   const max=fx.length+free;if(max<t&&max>=mn)rows.push({d,sl,t,mn,max});}}
 rows.sort((a,b)=>DAYS.indexOf(a.d)-DAYS.indexOf(b.d)||a.sl-b.sl);
 for(let i=0;i<rows.length;){const r=rows[i];let j=i,end=r.sl+gran;while(j+1<rows.length&&rows[j+1].d===r.d&&rows[j+1].sl===end&&rows[j+1].t===r.t&&rows[j+1].max===r.max){j++;end+=gran;}
  out.push({categoria:'obiettivo',tipo:'Obiettivo per fascia a rischio',giorno:r.d,dal:hm(r.sl),al:hm(end),reparto:'',obiettivo:r.t,minimo:r.mn,disponibili:r.max,
   testo:`${DAY_NAME[r.d]} ${range(r.sl,end)} · Negozio · Obiettivo ${r.t} · Al massimo ${r.max} disponibil${r.max===1?'e':'i'} · Minimo ${r.mn} raggiungibile`,
   perche:`l'obiettivo di ${r.t} persone non è raggiungibile nemmeno con tutte le persone disponibili; il minimo di ${r.mn} sì. Non blocca il calcolo.`});i=j+1;}
 return out;
}

/** Dati che mancano per decidere: non sono impossibilità. */
function dataGaps(payload,dry){
 const out=[],add=(testo,perche,dove)=>out.push({categoria:'dati',tipo:'Dati da completare',testo,perche,dove_correggere:dove});
 if(!payload){const g=checkGroups(dry);if(g.length)return g;add('Il file per Colab non si può ancora creare','Mancano la settimana o i dipendenti.','Dipendenti');return out;}
 const M=F().model(payload);
 if(!Object.values(M.open).some(Boolean))add('Orari di apertura mancanti','Nessun giorno ha un orario di apertura e chiusura valido.','Regole -> Orari');
 const known=new Set((payload.gruppi_presidio||[]).map(g=>String(g?.nome||'').trim().toUpperCase()).filter(Boolean));
 for(const e of M.emps){const rep=String(e.gruppo_presidio||'').trim(),REP=rep.toUpperCase();// collaudo 95.0.0: reparto non assegnato
  if(REP!=='REGIA'&&(/^DA\s*ASSEGNARE$/.test(REP)||(known.size&&!known.has(REP))))add(`${e.nome} · reparto da assegnare`,rep?`Il reparto «${rep}» non è tra i reparti di Regole: la persona non conta nei presidi dei reparti e non può essere assegnata a un reparto.`:'Senza reparto la persona non conta nei presidi dei reparti e non può essere assegnata a un reparto.','Dipendenti -> «Reparto»');
  if(M.excluded(e))continue;
  if(!(Number(e.fte)>0))add(`${e.nome} · ore di contratto mancanti`,'Senza ore settimanali di contratto la persona non può essere pianificata.','Dipendenti -> «Ore settimanali di contratto»');
  if(e.fisso&&!M.hasTpl(e)&&!DAYS.some(d=>M.fixed[e.nome]?.[d]))add(`${e.nome} · dipendente fisso senza turno`,'È indicato come fisso ma non ha nessun modello A/B/C: compila almeno il modello A (B e C sono facoltativi).','Dipendenti -> Turni A/B/C');}
 for(const [field,minKey,lab] of [['chiavi_apertura','apertura_min_chiavi','apertura'],['chiavi_chiusura','chiusura_min_chiavi','chiusura']]){
  const need=parseInt(payload[minKey]??M.cfg[minKey]??1,10)||0;const X=root.GOPVDisp||(typeof require==='function'?(()=>{try{return require('./disponibilita100.js');}catch(_){return null;}})():null);const on=X?X.ruleMode({...M.cfg,rules_v61:M.rules},field):String((M.rules.vincoli||{})[field]??(M.cfg.vincoli||{})[field]??'hard').toLowerCase();// CR-04
  if(need>0&&on!=='off'&&!M.emps.some(e=>e[field]))add(`Chiavi di ${lab}: nessuna persona indicata`,`La regola chiede ${need} persona/e con le chiavi in ${lab}, ma nessuno ha «Chiavi ${lab}» nella scheda: il controllo non può verificarlo.`,`Dipendenti -> «Chiavi ${lab}»`);}
 return out;
}

// ---------- controlli che bloccano il file per Colab: raggruppati, con spiegazione e collegamento ----------
const TURNI_CODES={
 FASCE_SOVRAPPOSTE:{t:'turni A/B/C con le due fasce sovrapposte',p:'Nello stesso giorno la seconda fascia inizia prima che finisca la prima.',w:'Colab legge la seconda fascia come un secondo pezzo di turno dopo la pausa: con le fasce sovrapposte la stessa persona risulterebbe in negozio due volte nelle stesse ore. Il programma non può sapere se si tratta di uno spezzato o di un turno continuo.',c:'Se è uno spezzato, metti l\'uscita della prima fascia prima dell\'entrata della seconda. Se è un turno continuo, lascia solo la prima fascia con entrata e uscita complessive.'},
 FASCIA_INVERTITA:{t:'turni A/B/C con uscita non successiva all\'entrata',p:'In una fascia l\'uscita è uguale o precedente all\'entrata.',w:'Una fascia deve finire dopo essere iniziata; i turni oltre la mezzanotte non sono gestiti.',c:'Correggi l\'entrata o l\'uscita indicata.'},
 COPPIA_INCOMPLETA:{t:'turni A/B/C con una fascia incompleta',p:'Una fascia ha l\'entrata ma non l\'uscita, o il contrario.',w:'Senza entrambi gli orari il programma non può calcolare la durata del turno.',c:'Completa la fascia oppure svuota entrambi i campi.'},
 ORARIO_ILLEGGIBILE:{t:'orari dei turni A/B/C non leggibili',p:'Un campo contiene un testo che non è un orario.',w:'Colab accetta solo orari nel formato HH:MM.',c:'Scrivi l\'orario come HH:MM, per esempio 09:00 o 15:30.'},
 FISSO_SENZA_MODELLO:{t:'dipendenti con orario fisso senza turni A/B/C',p:'Il dipendente è indicato con orario fisso ma non ha nessun turno A/B/C.',w:'Per un dipendente fisso Colab sceglie solo tra i turni A, B e C: senza almeno un turno non può pianificarlo.',c:'Compila almeno il turno A (B e C sono facoltativi), oppure indica «orario flessibile» nella scheda.'}};
const AUTO_LAB={FORMATO:'orari scritti in modo non standard (spazi, caratteri invisibili, «9.00», «0900»)',SOLO_FASCIA2:'turni scritti solo nella seconda fascia',DUPLICATA:'seconde fasce uguali o già comprese nella prima (stesso turno scritto due volte)',SCAMBIATE:'fasce in ordine inverso (la seconda prima della prima)',FISSO_SENZA_MODELLO:'dipendenti fissi senza turno leggibile, sistemati dalle correzioni sopra'};
const where=(i)=>i.turno?`turno ${i.turno} ${DAY_NAME[i.giorno]?.toLowerCase()||i.giorno}`:'scheda';
function turniGroups(){
 const T=root.GOPV95Turni;if(!T||!S())return[];const iss=T.scan(S()),out=[];if(!iss.length)return out;
 const auto=iss.filter(i=>i.fixable),people=[...new Set(auto.map(i=>i.nome))];
 if(auto.length){const by={};for(const i of auto)by[i.code]=(by[i.code]||0)+1;
  out.push({categoria:'dati',tipo:'Dati da completare',gruppo:'turni_auto',n:auto.length,
   testo:`Sono stati rilevati ${plural(auto.length,'valore orario','valori orari')} da sistemare nei turni A/B/C (${plural(people.length,'dipendente','dipendenti')}): il programma può correggerli da solo`,
   problema:Object.entries(by).map(([k,n])=>`${n} ${AUTO_LAB[k]||k}`).join('; ')+'.',
   perche:'Il file per Colab legge ogni turno come prima fascia più un\'eventuale seconda fascia successiva, con orari HH:MM. Questi turni sono scritti in un altro modo: il significato è chiaro, ma finché non sono sistemati il file non si crea.',
   dati:auto.map(i=>({testo:`${i.nome} · ${where(i)}: ${i.text} → ${i.cosa}`,fix:i.turno?[i.nome,i.turno,i.giorno,i.field]:[i.nome]})),
   dove:'Dipendenti → scheda del dipendente → Turni A/B/C.',
   cosa:'Premi «Normalizza automaticamente»: ore e fasce di lavoro restano le stesse, cambia solo il modo in cui sono scritte. Ogni modifica è registrata con il valore precedente.',
   verifica:'Il controllo si ripete da solo: questo blocco sparisce e, se non restano altri punti, il file per Colab si può creare.'});}
 const man={};for(const i of iss.filter(i=>!i.fixable))(man[i.code]=man[i.code]||[]).push(i);
 for(const [code,list] of Object.entries(man)){const d=TURNI_CODES[code]||{t:code,p:'',w:'',c:''};
  out.push({categoria:'dati',tipo:'Dati da completare',gruppo:'turni_'+code,n:list.length,
   testo:`${plural(list.length,'caso','casi')}: ${d.t} (${plural(new Set(list.map(i=>i.nome)).size,'dipendente','dipendenti')})`,
   problema:d.p,perche:d.w,dati:list.map(i=>({testo:`${i.nome} · ${where(i)}: ${i.text}`,fix:i.turno?[i.nome,i.turno,i.giorno,i.field]:[i.nome]})),
   dove:'Dipendenti → scheda del dipendente → Turni A/B/C («Correggi» apre la scheda sul campo da modificare).',
   cosa:d.c,verifica:'Salva la scheda: il controllo si ripete da solo e il caso sparisce dall\'elenco.'});}
 return out;
}
const OTHER=[
 {re:/massimo inferiore al minimo/i,k:'minmax',t:'Fasce con massimo di persone inferiore al minimo',w:'Per alcune fasce il numero massimo di persone è più basso del minimo obbligatorio: nessun orario può rispettare entrambi.',d:'Regole → presidi per fascia.',c:'Alza il massimo o abbassa il minimo delle fasce indicate.',fn:'v68ShowDemand',args:['rules']},
 {re:/richieste permesso IN ATTESA/i,k:'permessi',t:'Richieste di permesso ancora in attesa in questa settimana',w:'Colab deve sapere se la persona è presente o no: una richiesta non decisa lascia il dato incerto.',d:'Ferie e assenze → richieste.',c:'Approva o respingi le richieste indicate.',fn:'v68ShowPeople',args:['ferie']},
 {re:/cambio turno/i,k:'cambi',t:'Richieste di cambio turno ancora in attesa',w:'Finché la richiesta non è decisa, il turno di partenza non è certo.',d:'Ferie e assenze → richieste di cambio turno.',c:'Approva o respingi le richieste indicate.',fn:'v68ShowPeople',args:['ferie']},
 {re:/eventi calendario/i,k:'calendario',t:'Eventi del calendario da correggere',w:'Alcuni eventi (ferie, permessi, chiusure) hanno date o orari non validi.',d:'Ferie e assenze.',c:'Correggi gli eventi elencati.',fn:'v68ShowPeople',args:['ferie']},
 {re:/non abilitato a/i,k:'abilitazione',t:'Coperture assegnate a persone non abilitate al reparto',w:'Una copertura decisa per questa settimana usa una persona che non è abilitata a quel reparto.',d:'Decisioni registrate in questa pagina, oppure Dipendenti → reparti abilitati.',c:'Annulla la copertura oppure abilita la persona al reparto.',fn:'v68ShowPeople',args:['db']}];
function checkGroups(dry){
 const out=turniGroups();
 for(const m of dry?.blocchi||[]){if(/correggi prima i turni A\/B\/C|correggi prima il DB dipendenti/i.test(m)){if(!out.length)out.push(...legacyTurni(m));continue;}
  const o=OTHER.find(x=>x.re.test(m)),lines=String(m).split('\n').map(x=>x.trim()).filter(Boolean),items=lines.slice(1).filter(x=>!/^(Devi|Formato|Apri)/.test(x));
  const head=lines[0].replace(/^⛔\s*/,'');
  out.push({categoria:'dati',tipo:'Dati da completare',gruppo:o?o.k:'altro',n:items.length||1,testo:o?`${o.t}${items.length?` (${items.length})`:''}`:head,
   problema:head,perche:o?o.w:'Il controllo dell\'esportazione ha trovato un dato che impedisce di creare il file.',
   dati:items.map(x=>({testo:x.replace(/^•\s*/,'')})),dove:o?o.d:'Sezione indicata nel testo del problema.',cosa:o?o.c:'Correggi il dato indicato.',
   verifica:'Il controllo si ripete da solo dopo la modifica.',azione:o?{fn:o.fn,args:o.args}:null});}
 return out;
}
/** Messaggio del vecchio controllo senza dettaglio strutturato (non dovrebbe accadere): mostrato comunque raggruppato. */
function legacyTurni(m){const items=String(m).split('\n').filter(x=>/—/.test(x));return [{categoria:'dati',tipo:'Dati da completare',gruppo:'turni_legacy',n:items.length,testo:`${plural(items.length,'turno','turni')} A/B/C da verificare`,problema:'Turni A/B/C non leggibili dal motore Colab.',perche:'',dati:items.map(x=>({testo:x})),dove:'Dipendenti → Turni A/B/C.',cosa:'Correggi i turni indicati.',verifica:'Il controllo si ripete da solo.'}];}
/** Correzione automatica dei turni A/B/C (solo scritture con significato certo), con registro prima/dopo. */
let notice='';
function normalizeTurni(){if(!S()||!root.GOPV95Turni)return null;const r=root.GOPV95Turni.normalize(S(),{origine:'prepara_settimana'});
 notice=r.corretti?`Sistemati ${plural(r.corretti,'turno','turni')} A/B/C di ${plural(r.persone.length,'dipendente','dipendenti')}. Le modifiche sono registrate con i valori precedenti.`:'Nessun turno da sistemare automaticamente.';
 if(r.corretti)saved();return r;}

/** Analisi completa: righe con etichetta, stato complessivo, note sulla soluzione B. */
function analyze(payload,dry,opt={}){
 const rows=[];
 for(const g of dataGaps(payload,dry))rows.push(g);
 if(!payload)return finish(rows);
 const f=F();
 // V18-04 (verifica 18/12): senza persone da pianificare le «mancanze certe» sono solo l'effetto dell'organico vuoto
 // (al primo avvio erano 30): un dato da completare, non un'impossibilità della settimana.
 {const M0=f.model(payload);if(!M0.emps.some(e=>!M0.excluded(e))){rows.unshift({categoria:'dati',tipo:'Dati da completare',gruppo:'persone',testo:'Nessun dipendente da pianificare',
  perche:'Le coperture e le mancanze si calcolano quando ci sono persone con ore di contratto.',dove_correggere:'Dipendenti (oppure Excel unico del negozio)'});return finish(rows);}}
 const lev=f.analyzeLevels(payload);
 const cfg=payload.config||{},otH=cfg.straordinario_b_attivo===false?0:Number(cfg.straordinario_b_max_h??2)||0;
 let withOt=null;if(otH>0&&lev.problemi.some(p=>p.ore_mancanti!=null))withOt=new Set(f.analyze(payload,{manuali:false,straordinarioMin:otH*60}).problemi.map(p=>p.tipo+'|'+p.dove));
 const ackSet=new Set((opt.acks||[]).map(ackKey));
 for(const p of lev.problemi){const r={...p,categoria:'mancanza',tipo_base:p.tipo,testo:rowText(p)};
  // EV-14: alla prima fascia del problema, disponibilità teorica/effettiva/impegnata/residua (stesse regole del controllo)
  if(p.giorno&&p.dal&&f.slotAvailability)try{r.disponibilita=f.slotAvailability(payload,p.giorno,tm(p.dal));}catch(_){}
  if(p.livello==='generale')r.nota_livello='Si presenta anche con tutte le persone presenti: dipende da regole o organico, non da questa settimana.';
  if(p.ore_mancanti!=null&&withOt)r.nota_b=withOt.has(p.tipo+'|'+p.dove)?`Resta anche nella soluzione B con lo straordinario autorizzato (fino a ${h1(otH)} h a persona).`
   :`Mancanza certa nella soluzione A (ore ordinarie). Nella soluzione B, con lo straordinario autorizzato fino a ${h1(otH)} h a persona, può essere coperta.`;
  r.presa_in_carico=ackSet.has(ackKey(r));rows.push(r);}
 // v97 (D-311): turni inseriti a mano fuori da una regola organizzativa = decisione del direttore: avviso, non blocca.
 for(const c of lev.avvisi_manuali||[])rows.push({categoria:'avviso',tipo:'Turno inserito a mano fuori regola',persona:c.persona,giorno:c.giorno,fascia:c.fascia,regola:c.regola,regola_tipo:c.tipo,
  testo:`${c.persona} · ${c.giorno} ${c.fascia}: ${c.regola}`,perche:'È una tua decisione: Colab lo mantiene così com\'è e distribuisce solo le ore restanti, tenendo conto di riposi, mattine/pomeriggi e presidi. Non impedisce il calcolo.',
  dove_correggere:'Se non era voluto: Pianificazione turni, cella del giorno; oppure Regole › la regola indicata.'});
 // D-413: turni già fissati fuori dall'orario del negozio di quel giorno: si vedono prima del calcolo, con lo spostamento pronto
 for(const x of lev.turni_fuori||[])rows.push({categoria:'dati',tipo:'Turno fisso fuori orario',persona:x.persona,giorno:x.giorno,fuori:x,
  testo:`${x.persona} · ${x.giorno} ${x.turno}: il negozio quel giorno è aperto ${hm(x.op[0])}–${hm(x.op[1])}`,
  perche:'Il turno è fisso o bloccato: Colab lo lascia così e in Verifica risulterà «fuori dall’orario di apertura».'+(x.proposta?'':' È più lungo dell’orario di apertura: va accorciato a mano.'),
  dove_correggere:'Pianificazione turni, cella del giorno; oppure Calendario annuale › il giorno, se l’orario del negozio è sbagliato'});
 // D-386: attività senza persone indicate = ferma (Colab non la pianifica) finché il direttore non sceglie chi la fa
 try{const R=root.GOPVRisorse,d=S();if(R?.toComplete){const L=R.toComplete(d);if(L.length)rows.push({categoria:'dati',tipo:'Dati da completare',gruppo:'attivita_persone',n:L.length,
  testo:`Attività senza persone indicate: ${L.map(x=>x.nome).join(', ')}`,
  perche:'Un’attività la fa solo chi indichi tu. Finché non scegli almeno una persona, Colab non la pianifica.',
  dove_correggere:'Lavori ricorrenti › l’attività › Chi (oppure Dipendenti › scheda › Attività abilitate)'});}}catch(_){}
 // D-397: tipologie di spezzato e regole di pausa che Colab non può usare come scritte
 try{for(const x of root.GOPVTurni397?.checks?.(S())||[])rows.push({categoria:'dati',tipo:'Dati da completare',gruppo:'turni397',...x});}catch(_){}
 // D-392: pre-apertura / post-chiusura con meno persone possibili del minimo
 try{const F=root.GOPVFuori,d=S();for(const x of F?.feasibility?.(d)||[]){const L=x.tipo==='pre'?'Pre-apertura':'Post-chiusura';
  const cosa=x.cosa||'persone';
  rows.push({categoria:x.modo==='soft'?'avviso':'mancanza',tipo:L+': '+(cosa==='persone'?'persone insufficienti':cosa==='responsabili'?'responsabili insufficienti':'persone con le chiavi insufficienti'),giorno:x.g,fascia:`${x.da}–${x.a}`,testo:`${L} ${x.g} ${x.da}–${x.a}: servono ${x.min} ${cosa==='con le chiavi'?'persone con le chiavi':cosa}, ne possono esserci ${x.disponibili}`,
   perche:cosa==='responsabili'?'È una «Figura di responsabilità» chi ha quel campo compilato nella scheda dipendente: controlla che sia indicato e che la persona sia libera e tra quelle a cui la regola si applica.':'La regola chiede un minimo di persone prima dell’apertura o dopo la chiusura, ma tra le persone a cui si applica non ce ne sono abbastanza libere quel giorno.',
   dove_correggere:'Negozio e orari › Pre-apertura e post-chiusura (persone o «a chi si applica»), oppure Calendario annuale › il giorno'});}
  for(const x of F?.incomplete?.(d)||[]){const L=x.tipo==='pre'?'Pre-apertura':'Post-chiusura';rows.push({categoria:'avviso',tipo:'Regola incompleta',giorno:x.g,testo:`${L} ${x.g}: ${x.manca}. Così com’è non vale`,
   perche:'Hai iniziato a scrivere la regola ma manca un valore: Colab non la usa finché non è completa.',dove_correggere:'Giorni e orari (solo questa settimana), Negozio e orari (sempre) oppure Calendario annuale › il giorno'});}}catch(_){}
 // CR-03 (audit 14/12): attività obbligatorie che Colab non pianifica (negozio chiuso o fuori orario non ammesso)
 for(const u of lev.non_modellate||[])rows.push({categoria:u.scoperta_alle?'mancanza':'avviso',tipo:u.scoperta_alle?'Attività a negozio chiuso: persone abilitate insufficienti':'Attività da inserire a mano',
  giorno:u.giorno,fascia:`${u.dal}–${u.al}`,testo:`${u.attivita} · ${u.giorno} ${u.dal}–${u.al}${u.chiuso?' (negozio chiuso al pubblico)':' (fuori orario)'}`,
  perche:u.scoperta_alle?`Alle ${u.scoperta_alle} servono ${u.richieste} persone abilitate e ne sono disponibili ${u.disponibili_min}. Colab non pianifica attività ${u.chiuso?'nei giorni chiusi al pubblico':'fuori orario per questa attività'}: va organizzata a mano.`
   :`Colab non pianifica attività ${u.chiuso?'nei giorni chiusi al pubblico':'fuori orario per questa attività'}: inseriscila a mano in griglia (persone abilitate disponibili: ${u.disponibili_min}).`,
  dove_correggere:'Pianificazione turni, giorno indicato: turno con l\'attività; oppure Assenze e lavori / Lavori ricorrenti › l\'attività'});
 for(const p of lev.obiettivi||[])rows.push({...p,categoria:'obiettivo',testo:rowText(p).replace(/^(.*?) · Minimo (\d+)/,'$1 · Obiettivo $2'),perche:p.perche});
 for(const t of targetRisks(payload,lev.problemi))rows.push(t);
 return finish(rows);
}
function finish(rows){
 const n=k=>rows.filter(r=>r.categoria===k).length;
 const stato=n('mancanza')?'Mancanza certa':n('dati')?'Dati da completare':n('obiettivo')?'Obiettivo a rischio':'Nessuna impossibilità evidente';
 const aperte=rows.filter(r=>r.categoria==='mancanza'&&!r.presa_in_carico);
 return{stato,righe:rows,mancanze:n('mancanza'),mancanze_aperte:aperte.length,obiettivi:n('obiettivo'),avvisi:n('avviso'),dati:n('dati'),fuori:rows.filter(r=>r.fuori).map(r=>r.testo),manuali:rows.filter(r=>r.manuale).length};
}

// ---------- P1-4 (D-322): controllo preventivo per reparto, prima di Colab ----------
/** Per ogni reparto con minimi: ore-persona richieste, coperte al massimo (ogni persona contata una sola volta, ore
 *  condivise tra reparti), mancanti, % massima, soglia accettata, esito. Esito: «Coperto», «Entro la soglia» (copertura
 *  ridotta accettata raggiungibile), «Mancanza certa» (minimo obbligatorio non raggiungibile: blocca), «A rischio» (minimo
 *  preferibile: Colab copre il possibile, non blocca). Alternative confrontabili con il loro effetto in ore; nessuna
 *  viene applicata da sola. */
function repartiCheck(payload){
 const f=F();if(!payload||!f?.groupCoverage)return[];let rows;try{rows=f.groupCoverage(payload).reparti;}catch(_){return[];}
 let M=null;try{M=f.model(payload);}catch(_){}
 if(M&&!M.emps.some(e=>!M.excluded(e)))return[];// V18-04: senza persone da pianificare nessun esito per reparto
 const cfg=payload.config||{},otH=cfg.straordinario_b_attivo===false?0:Number(cfg.straordinario_b_max_h??2)||0,gran=15;
 return rows.map(r=>{const hard=r.modalita==='hard',ok100=r.ore_mancanti<=0,reg=r.v2&&r.ore_regola>0,oltre=reg&&r.ore_coperte_max+0.01<r.ore_regola,okSoglia=!ok100&&!oltre&&((r.accettata_pct<100&&r.perc_max>=r.accettata_pct)||(reg&&r.con_quote));
  const esito=ok100?'coperto':okSoglia?'soglia':hard||oltre?'mancanza':'rischio';
  const alt=[];
  if(esito==='mancanza'||esito==='rischio'){
   const pcts=[90,80,70,60,50].filter(v=>v<=r.perc_max&&v<r.accettata_pct);
   if(pcts.length)alt.push({k:'soglia',t:`Lascia scendere il minimo al ${pcts[0]}%`,e:`nessuna ora in più; ${r.reparto} coperto almeno al ${pcts[0]}% delle ore del minimo (massimo raggiungibile ${r.perc_max}%)`});
   else alt.push({k:'soglia',t:'Copertura ridotta',e:`non basta: anche al 50% mancano ore (massimo raggiungibile ${r.perc_max}%)`});
   const crit=(r.fasce||[]).reduce((t,x)=>t+((tm(x.al)-tm(x.dal))||0),0);
   if(crit)alt.push({k:'fasce',t:`Minimo −1 persona nelle ${r.fasce.length} fasce scoperte`,e:`richiesta −${h1(crit/60)} h-persona (oggi mancano ${h1(r.ore_mancanti)} h)`});
   else alt.push({k:'fasce',t:'Minimo più basso o fasce più corte',e:`le persone per fascia bastano, mancano le ore: togli almeno ${h1(r.ore_mancanti)} h-persona di minimo (es. −1 persona per ${h1(r.ore_mancanti)} h di fasce nella settimana)`});
   if(M){const G=up(r.reparto),cand=M.emps.filter(e=>!M.excluded(e)&&!M.canCover(e,G)&&up(e.gruppo_presidio)!==G);
    if(cand.length)alt.push({k:'abilita',t:`Abilita altre persone a ${r.reparto}`,e:`${plural(cand.length,'persona non abilitata','persone non abilitate')} (${cand.slice(0,3).map(e=>e.nome).join(', ')}${cand.length>3?'…':''}); le loro ore vengono tolte agli altri reparti`});}
   if(otH>0&&r.persone)alt.push({k:'straord',t:'Straordinario autorizzato (soluzione B)',e:`fino a ${h1(otH*r.persone)} h in più (${h1(otH)} h × ${r.persone} persone abilitate), solo se le fasce scoperte non dipendono dal numero di persone presenti`});
   alt.push({k:'eccezione',t:'Eccezione solo per questa settimana',e:'abbassa il minimo di una fascia o assegna una copertura da «Risolvi» nelle righe qui sotto; le settimane successive non cambiano'});}
  return{...r,esito,alternative:alt};});
}
const ESITO={coperto:['ok','✓ Coperto'],soglia:['ok','✓ Entro la regola'],mancanza:['bad','✗ Mancanza certa'],rischio:['warn','⚠ A rischio (se possibile)']};
/** EV-16: incastri obbligati (deduzioni certe, solo informative: non sono vincoli per Colab). */
function forcedHtml(payload){const f=F();if(!payload||!f?.forcedAssignments)return'';let L;try{L=f.forcedAssignments(payload);}catch(_){return'';}if(!L.length)return'';
 return `<details class="p94-obj" data-forced><summary class="p94-h">Incastri obbligati (${L.length})</summary>
 <p class="p94-note">Dove le persone abilitate e disponibili sono esattamente quelle che servono, l’assegnazione è già decisa dalle regole. È un’informazione: il programma non la impone a Colab e non cambia nulla da solo.</p>
 <table class="p94-rep"><thead><tr><th>Persona</th><th>Giorno</th><th>Fascia</th><th>Dove</th><th>Perché</th></tr></thead><tbody>
 ${L.slice(0,60).map(x=>`<tr><td>${esc(x.persona)}</td><td>${esc(DAY_NAME[x.giorno]||x.giorno)}</td><td>${esc(range(x.dal,x.al))}</td><td>${esc(x.tipo==='attivita'?'attività «'+x.dove+'»':repName(x.dove))}</td><td>${esc(x.motivo)}</td></tr>`).join('')}</tbody></table>${L.length>60?`<p class="p94-note">e altri ${L.length-60}.</p>`:''}</details>`;}
function repartiHtml(list){if(!list.length)return'';const bad=list.filter(r=>r.esito==='mancanza'||r.esito==='rischio');
 return`<details class="p94-obj" data-reparti-check ${bad.length?'open':''}><summary class="p94-h">Reparti: le ore bastano per i minimi? ${bad.length?`(${bad.length} da decidere)`:'(tutti coperti)'}</summary>
 <table class="p94-rep"><thead><tr><th>Reparto</th><th>Minimo</th><th class="n">Richieste</th><th class="n">Coperte al massimo</th><th class="n">Mancano</th><th class="n">Copertura max</th><th class="n">La regola chiede</th><th>Esito</th></tr></thead><tbody>
 ${list.map(r=>`<tr data-rep="${esc(r.reparto)}"><td><button class="ds-btn link" data-reparto="${esc(r.reparto)}">${esc(repName(r.reparto))}</button></td><td>${r.modalita==='hard'||(r.v2&&r.ore_regola>=r.ore_richieste-0.01)?'fisso':r.con_quote||r.accettata_pct<100?'può scendere':r.ore_regola>0?'in parte fisso':'se possibile'}</td><td class="n">${h1(r.ore_richieste)} h</td><td class="n">${h1(r.ore_coperte_max)} h</td><td class="n">${r.ore_mancanti>0?h1(r.ore_mancanti)+' h':'—'}</td><td class="n">${r.perc_max}%</td><td class="n">${r.v2&&r.accettata_pct===100?h1(r.ore_regola)+' h':r.accettata_pct+'%'}</td><td class="${ESITO[r.esito][0]}">${ESITO[r.esito][1]}</td></tr>`).join('')}</tbody></table>
 <p class="p94-note">Ore-persona dei minimi della settimana. Ogni persona è contata una sola volta: le ore che copre in un reparto non valgono per gli altri. «Mancanza certa» = nessun orario può dare le ore che la regola chiede; «A rischio» = minimo «se possibile», Colab copre il possibile senza bloccare. Il programma non riduce nulla da solo.</p>
 ${bad.map(r=>`<div class="p94-alt" data-alt="${esc(r.reparto)}"><b>${esc(repName(r.reparto))}: mancano ${h1(r.ore_mancanti)} h-persona${r.fasce?.length?` in ${plural(r.fasce.length,'fascia','fasce')}`:''}. Alternative:</b>
  <table class="p94-rep"><thead><tr><th>Scelta</th><th>Effetto</th></tr></thead><tbody>${r.alternative.map(x=>`<tr data-k="${x.k}"><td>${esc(x.t)}</td><td>${esc(x.e)}</td></tr>`).join('')}</tbody></table>
  <button class="ds-btn sec" data-reparto="${esc(r.reparto)}">Apri le regole di ${esc(repName(r.reparto))}</button></div>`).join('')}</details>`;}

// ---------- prova di una decisione (prima / dopo) ----------
/** Crea in prova il file per Colab con una decisione in più (nessun salvataggio) e restituisce il confronto. */
function whatIf(mutate){
 const d=S(),keys=['coperture_forzate_v92','minimi_fascia_v92','entries','attivita_v100'],snap={};
 for(const k of keys)snap[k]=JSON.stringify(d[k]??null);
 let res;try{mutate(d);const dr=C().dryRunPayload();res={payload:dr.payload,dry:dr};}
 finally{for(const k of keys){const v=JSON.parse(snap[k]);if(v===null)delete d[k];else d[k]=v;}}
 return res;
}
const probKey=p=>p.tipo+'|'+p.dove;
/** Nuove mancanze certe (e conflitti dei turni a mano) introdotte da una decisione. */
function consequences(beforePayload,afterPayload){
 if(!afterPayload)return{nuove:[],risolte:[],errore:'Con questa scelta il file per Colab non si può creare.'};
 const f=F(),a=f.analyzeLevels(beforePayload).problemi,b=f.analyzeLevels(afterPayload).problemi;
 const ka=new Set(a.map(probKey)),kb=new Set(b.map(probKey));
 return{nuove:b.filter(p=>!ka.has(probKey(p))).map(p=>({...p,testo:rowText(p)})),risolte:a.filter(p=>!kb.has(probKey(p))).map(p=>({...p,testo:rowText(p)}))};
}

/** Persone che possono coprire la fascia, senza aggirare abilitazioni, assenze e riposi decisi. Direttore, vice e
 * colleghi esclusi dal presidio possono essere messi in copertura solo per quel giorno, orario e reparto. */
function candidates(payload,p){
 const f=F(),M=f.model(payload),a=tm(p.dal),b=tm(p.al),g=p.giorno,rep=up(p.reparto),op=M.open[g];
 const rowOf=n=>((payload.turni_manual_locked||{})[g]||[]).find(r=>r.nome===n&&!r.causale&&segs(r).length)||((payload.turni_esistenti||{})[g]||[]).find(r=>r.nome===n&&!r.causale&&segs(r).length);
 const fixedHere=new Set(f.fixedAt(M,payload,g,a).filter(x=>x.group===rep||(!rep&&x.general)).map(x=>x.nome));
 const minTurn=(()=>{const l=(M.rules.limiti||{});return 'min_ore_turno' in l?Math.round(Number(l.min_ore_turno)*60):parseInt(M.cfg.min_turno_min??180,10)||180;})();
 return M.emps.map(e=>{const row=rowOf(e.nome),sg=row?segs(row):[],inShift=sg.some(([i,j])=>i<=a&&b<=j);
  let absent=null;for(let sl=a;sl<b;sl+=M.gran){absent=M.absence(e,g,sl);if(absent&&!(sg.length&&/turno fisso/.test(absent)))break;absent=null;}
  const fuori=M.excluded(e),abil=rep?M.canCover(e,rep):true,home=up(e.gruppo_presidio);
  const c={nome:e.nome,fuori,abil,ruolo:fuori?'fuori presidio (direttore, vice o collega escluso)':(rep&&home!==rep?`abilitato (reparto principale ${repName(home)})`:'abilitato'),shift:sg,inShift,options:[]};
  if(fixedHere.has(e.nome)){c.stato='già conta in questa fascia';c.ok=false;return c;}
  if(absent){c.stato=`non disponibile: ${absent}`;c.ok=false;return c;}
  if(!abil&&(!fuori||f.isCashGroup(payload,rep))){c.stato=`non abilitato a ${repName(rep)}`;c.ok=false;return c;}
  c.ok=true;
  if(inShift){c.stato=`in turno ${sg.map(([i,j])=>range(i,j)).join(' / ')}`;c.options.push({tipo:'in_turno',dal:p.dal,al:p.al,turno:null,ore_aggiunte:0});return c;}
  if(sg.length){const s0=sg[0][0],e0=sg[sg.length-1][1],len=e0-s0;c.stato=`in turno ${sg.map(([i,j])=>range(i,j)).join(' / ')}, che non copre tutta la fascia`;
   const ext=[Math.min(s0,a),Math.max(e0,b)];c.options.push({tipo:'estendi',dal:p.dal,al:p.al,turno:{e1:hm(ext[0]),u1:hm(ext[1])},ore_aggiunte:(ext[1]-ext[0]-len)/60});
   if(sg.length===1&&len>=b-a&&op){let s=Math.min(a,Math.max(op[0],b-len));if(s+len>op[1])s=op[1]-len;if(s<=a&&s+len>=b)c.options.push({tipo:'sposta',dal:p.dal,al:p.al,turno:{e1:hm(s),u1:hm(s+len)},ore_aggiunte:0});}
   return c;}
  // non lavora quel giorno: turno nuovo di almeno la durata minima, dentro l'orario
  let s=a,t=Math.max(b,a+minTurn);if(op&&t>op[1]){t=op[1];s=Math.max(op[0],Math.min(a,t-minTurn));}
  c.stato=`non lavora ${DAY_NAME[g].toLowerCase()}`;c.options.push({tipo:'nuovo',dal:p.dal,al:p.al,turno:{e1:hm(s),u1:hm(t)},ore_aggiunte:(t-s)/60});return c;})
  .sort((x,y)=>(y.ok-x.ok)||(y.inShift-x.inShift)||(x.fuori-y.fuori)||x.nome.localeCompare(y.nome));
}

/** Decisione «assegna copertura» come la salva il programma (coperture_forzate_v92 della settimana). */
function coverageDecision(p,c,o){return{nome:c.nome,giorno:p.giorno,dal:p.dal,al:p.al,reparto:up(p.reparto),ore_aggiunte:o.ore_aggiunte>0,turno_nuovo:o.turno||null,tipo:o.tipo,creata:new Date().toISOString()};}

/** Anteprima prima/dopo di un'assegnazione: reparto di destinazione, reparto di provenienza, ore, conseguenze. */
function preview(payload,p,c,o){
 const dec=coverageDecision(p,c,o);
 const after=whatIf(d=>{(d.coperture_forzate_v92=d.coperture_forzate_v92||{})[week()]=[...((d.coperture_forzate_v92||{})[week()]||[]),dec];});
 const lines=[];const shift=c.shift.map(([i,j])=>range(i,j)).join(' / ');
 const before=(p.utilizzabili??0),after1=before+1;
 if(o.tipo==='in_turno'){const tot=c.shift.reduce((t,[i,j])=>t+j-i,0)/60;
  lines.push(`${c.nome} già in turno ${shift}. Assegnazione in ${repName(p.reparto).toLowerCase()} ${range(p.dal,p.al)}. ${repName(p.reparto)} da ${before} a ${after1}; ore lavorate sempre ${h1(tot)}.`);}
 else if(o.tipo==='nuovo')lines.push(`${c.nome} non lavora ${DAY_NAME[p.giorno].toLowerCase()}: turno nuovo ${range(o.turno.e1,o.turno.u1)} (+${h1(o.ore_aggiunte)} h), in ${repName(p.reparto).toLowerCase()} ${range(p.dal,p.al)}. ${repName(p.reparto)} da ${before} a ${after1}.`);
 else if(o.tipo==='estendi')lines.push(`${c.nome}: turno da ${shift} a ${range(o.turno.e1,o.turno.u1)} (+${h1(o.ore_aggiunte)} h), in ${repName(p.reparto).toLowerCase()} ${range(p.dal,p.al)}. ${repName(p.reparto)} da ${before} a ${after1}.`);
 else if(o.tipo==='sposta')lines.push(`${c.nome}: turno spostato da ${shift} a ${range(o.turno.e1,o.turno.u1)} (ore invariate), in ${repName(p.reparto).toLowerCase()} ${range(p.dal,p.al)}. ${repName(p.reparto)} da ${before} a ${after1}.`);
 const cons=consequences(payload,after.payload);
 return{decisione:dec,righe:lines,nuove:cons.nuove,risolte:cons.risolte,errore:cons.errore,ok:!cons.errore&&!cons.nuove.some(x=>x.manuale)};
}

// ---------- EV-15: attività operative nella fascia (annulla o sposta solo questa settimana, con prima/dopo) ----------
/** Occorrenze ad orario fisso del giorno che si sovrappongono alla fascia del problema. */
function actInSlot(p){const R=root.GOPVRisorse,D=S();if(!R||!D||!p?.giorno||!p.dal||!p.al||!R.hasActivities(D))return [];const a=tm(p.dal),b=tm(p.al);
 return R.occurrences(D,D.week_start,R.openFromCfg(D)).filter(o=>o.giorno===p.giorno&&o.modalita==='fissa'&&o.da<b&&a<o.a);}
function actException(o,k,da,a){return k==='annulla'?{data:o.data,tipo:'annulla'}:{data:o.data,tipo:'sposta',nuova_data:o.data,ora_da:da,ora_a:a};}
function actPreview(payload,p,o,k,da,a){const R=root.GOPVRisorse,ex=actException(o,k,da,a);
 if(k==='sposta'&&!(tm(da)!=null&&tm(a)>tm(da)))return{ok:false,righe:[],nuove:[],risolte:[],errore:'Scrivi il nuovo orario (es. 07:00 e 09:00).'};
 const after=whatIf(d=>R.setException(d,o.id,ex)),cons=consequences(payload,after.payload),f=F();
 const nb=f.analyzeLevels(payload).problemi.length,na=after.payload?f.analyzeLevels(after.payload).problemi.length:nb;
 const nome=o.def?.nome||o.id,riga=k==='annulla'?`${nome} ${DAY_NAME[p.giorno].toLowerCase()} ${range(hm(o.da),hm(o.a))}: annullata solo questa settimana (la serie non cambia).`
  :`${nome}: da ${range(hm(o.da),hm(o.a))} a ${range(da,a)} solo ${DAY_NAME[p.giorno].toLowerCase()} di questa settimana.`;
 return{eccezione:ex,righe:[riga,`Mancanze certe della settimana: ${nb} prima → ${na} dopo.`],nuove:cons.nuove,risolte:cons.risolte,errore:cons.errore,ok:!cons.errore};}
function actApply(o,ex){if(locked())return false;const R=root.GOPVRisorse;if(!R?.setException(S(),o.id,ex).ok)return false;saved();return true;}

/** D-413: sposta il turno fisso dentro l'orario del negozio solo in quel giorno (stesse ore, lucchetto invariato). */
function shiftIn(x){if(locked()||!x?.delta)return false;const row=(S().entries?.[x.giorno]||[]).find(r=>r?.dipendente===x.persona);if(!row)return false;
 const mv=t=>{const v=tm(t);return v==null?t:hm(v+x.delta);};
 const go=D=>{const r=(D.entries?.[x.giorno]||[]).find(q=>q?.dipendente===x.persona);if(!r)return;for(const i of [1,2,3,4])for(const k of ['e'+i,'u'+i])if(r[k])r[k]=mv(r[k]);
  for(const L of [r.attivita,r.reparti_assegnati])for(const z of L||[])if(z){if(z.da)z.da=mv(z.da);if(z.a)z.a=mv(z.a);}
  if(r.turno)r.turno='';};
 if(root.GOPVUI?.commit)root.GOPVUI.commit(go);else{go(S());saved();}
 try{root.renderDay?.(x.giorno);}catch(_){}
 const t=`${x.persona} · ${x.giorno}: turno spostato a ${x.proposta}.`;if(root.GOPVCancella?.undoToast)root.GOPVCancella.undoToast(t);else root.notify?.(t);return true;}

// ---------- azioni ----------
function assign(p,c,o){if(locked())return false;list('coperture_forzate_v92').push(coverageDecision(p,c,o));saved();return true;}
function acknowledge(r){if(locked())return false;const L=acks();if(!L.some(x=>ackKey(x)===ackKey(r)))L.push({giorno:r.giorno||'',dal:r.dal||'',al:r.al||'',reparto:up(r.reparto||''),tipo:r.tipo_base||r.tipo,testo:r.testo,creata:new Date().toISOString()});saved();return true;}
function setMinimum(p,v){if(locked())return false;const L=list('minimi_fascia_v92'),hours=[];for(let h=Math.floor(tm(p.dal)/60)*60;h<tm(p.al);h+=60)hours.push(hm(h));
 for(const ora of hours){const i=L.findIndex(x=>x.giorno===p.giorno&&x.ora===ora&&up(x.reparto)===up(p.reparto));const item={giorno:p.giorno,ora,reparto:up(p.reparto),minimo:v,prima:p.minimo,creata:new Date().toISOString()};if(i>=0)L[i]=item;else L.push(item);}saved();return true;}
function undo(kind,i){if(locked())return false;const L=list(kind);if(i>=0&&i<L.length){L.splice(i,1);saved();return true;}return false;}
/** Esportazione: le prese d'atto e le preferenze vanno nel file per Colab come informazione (non cambiano i minimi). */
function applyToPayload(payload){if(!payload||typeof payload!=='object')return payload;const w=payload.week_start||week();
 payload.prese_atto_v94=(((S()?.prese_atto_v94)||{})[w]||[]).map(x=>({...x}));
 if(payload.prese_atto_v94.length)payload.proposta_parziale_richiesta_v94=true;return payload;}

// ---------- schermata ----------
const CSS=`#p-prepara94{padding:14px 20px 40px!important;max-width:1680px;box-sizing:border-box;font:var(--ds-fs)/1.45 var(--ds-font);color:var(--ds-ink)}#p-prepara94>.p94-state,#p-prepara94>.p94-row,#p-prepara94>details,#p-prepara94>.p94-dec{max-width:1200px}#p-prepara94 .p94-rep{border-collapse:collapse;margin:6px 0;font-size:13px}#p-prepara94 .p94-rep th,#p-prepara94 .p94-rep td{border-bottom:1px solid #e0e0e0;padding:4px 8px;text-align:left}#p-prepara94 .p94-rep .n{text-align:right}#p-prepara94 .p94-rep .ok{color:#2e7d32}#p-prepara94 .p94-rep .bad{color:#c62828;font-weight:600}#p-prepara94 .p94-rep .warn{color:#b26a00}#p-prepara94 .p94-alt{margin:10px 0;padding:8px 10px;border-left:3px solid #b26a00;background:#fffaf0}#p-prepara94 h1{font-size:var(--ds-fs-lg);margin:0;line-height:1.25}#p-prepara94 .sub{color:var(--ds-muted);margin:2px 0 10px}
.p94-state{border-radius:10px;padding:12px 14px;margin:10px 0;border:1px solid #cfd8dc;font-size:15px}.p94-state b{font-size:17px}
.p94-state.mancanza{background:#fdecea;border-color:#f5c2c7}.p94-state.dati{background:#fff8e1;border-color:#ffe082}.p94-state.obiettivo{background:#fff3e0;border-color:#ffcc80}.p94-state.ok{background:#e8f5e9;border-color:#a5d6a7}
.p94-row{display:flex;gap:10px;align-items:flex-start;border:1px solid #e0e0e0;border-left:4px solid #c62828;border-radius:8px;padding:8px 10px;margin:6px 0;background:#fff}
.p94-row.obiettivo{border-left-color:#ef6c00}.p94-row.dati{border-left-color:#f9a825}.p94-row.preso{border-left-color:#8e24aa;background:#faf5fc}
.p94-row .t{flex:1}.p94-row .tag{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#c62828}.p94-row.obiettivo .tag{color:#ef6c00}.p94-row.dati .tag{color:#a07800}.p94-row.preso .tag{color:#8e24aa}
.p94-row details{margin-top:4px;color:#455a64}.p94-row details p{margin:3px 0}.p94-h{margin:18px 0 6px;font-size:16px}
.p94-group{display:block}.p94-group>summary{cursor:pointer;list-style:revert}.p94-group .p94-row{margin:6px 0 6px 10px}
.p94-dec{border:1px dashed #b0bec5;border-radius:8px;padding:6px 10px;margin:5px 0;display:flex;gap:10px;align-items:center}.p94-dec span{flex:1}
.p94-foot{position:sticky;bottom:0;background:#fff;border-top:1px solid #e0e0e0;padding:10px 0;margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.p94-note{color:#546e7a;font-size:13px}.p94-cand label{display:block;padding:5px 6px;border-radius:6px}.p94-cand label.no{color:#90a4ae}.p94-cand small{display:block;margin-left:22px;color:#546e7a}
.p94-why p{margin:3px 0;color:#37474f}.p94-acts{margin-top:6px;display:flex;gap:6px;flex-wrap:wrap}.p94-list ul{margin:4px 0;padding-left:18px}.p94-list li{margin:3px 0}.p94-list li .ds-btn{padding:2px 8px;font-size:12px}.p94-notice{background:#e8f5e9;border:1px solid #a5d6a7;border-radius:8px;padding:8px 10px;margin:8px 0}
.p94-prev{border:1px solid #90caf9;background:#e3f2fd;border-radius:8px;padding:8px 10px;margin:8px 0}.p94-prev .bad{color:#b71c1c}.p94-prev .good{color:#1b5e20}`;
function ensureCss(){if(document.getElementById('p94-css'))return;const s=document.createElement('style');s.id='p94-css';s.textContent=CSS;document.head.append(s);}
let last=null,sig='';
function compute(){const dr=C().dryRunPayload();const a=analyze(dr.payload,dr,{acks:acks()});last={dry:dr,payload:dr.payload,analisi:a};return last;}

function checkHtml(r,i){
 const fixBtn=(x,j)=>x.fix?`<button class="ds-btn sec" data-fix="${i}:${j}">Correggi</button>`:'';
 const first=r.dati?.find(x=>x.fix);
 const acts=[r.gruppo==='turni_auto'&&!locked()?`<button class="ds-btn" data-normalize>Normalizza automaticamente</button>`:'',
  r.azione?`<button class="ds-btn" data-goto="${i}">Correggi</button>`:first&&r.gruppo!=='turni_auto'?`<button class="ds-btn" data-fix="${i}:${r.dati.indexOf(first)}">Correggi il primo caso</button>`:'',
  r.dati?.length?`<button class="ds-btn sec" data-showlist="${i}">Visualizza dipendenti interessati</button>`:'',
  `<button class="ds-btn sec" data-recheck>Ricontrolla</button>`].filter(Boolean).join(' ');
 const dl=[['Problema',r.problema],['Perché si verifica',r.perche],['Dove intervenire',r.dove],['Cosa modificare',r.cosa],['Come verificare',r.verifica]].filter(([,v])=>v).map(([k,v])=>`<p><b>${k}:</b> ${esc(v)}</p>`).join('');
 const list=r.dati?.length?`<details class="p94-list" data-list="${i}"><summary>Dati interessati (${r.dati.length})</summary><ul>${r.dati.map((x,j)=>`<li><span>${esc(x.testo)}</span> ${fixBtn(x,j)}</li>`).join('')}</ul></details>`:'';
 return `<div class="p94-row dati p94-check" data-row="${i}" data-check="${esc(r.gruppo)}"><div class="t"><div class="tag">Dati da completare${r.n>1?' · '+r.n:''}</div><div class="txt">${esc(r.testo)}</div><div class="p94-why">${dl}</div>${list}<div class="p94-acts">${acts}</div></div></div>`;
}
function rowHtml(r,i){
 if(r.gruppo)return checkHtml(r,i);
 const cls=r.categoria==='mancanza'?(r.presa_in_carico?'preso':''):r.categoria;
 const tag=r.categoria==='mancanza'?(r.presa_in_carico?'Mancanza certa · presa in carico':'Mancanza certa'):r.categoria==='obiettivo'?'Obiettivo a rischio':r.categoria==='avviso'?r.regola_tipo||r.persona?'Avviso · turno a mano':'Avviso':'Dati da completare';
 const det=[r.perche&&`<p><b>Causa:</b> ${esc(r.perche)}</p>`,r.reparto&&r.settimana&&`<p><b>Due strade:</b> cambiare le fasce di presidio di ${esc(repName(r.reparto))} oppure accettare una copertura ridotta (es. 80% delle ore del minimo) in Reparti › «Se le ore non bastano».</p>`,r.disponibilita&&`<p class="p94-disp"><b>Alle ${esc(r.disponibilita.fascia)}:</b> ${r.disponibilita.teorica} persone in organico, ${r.disponibilita.effettiva} disponibili, ${r.disponibilita.fissate} già fissate, ${r.disponibilita.attivita_fuori_presidio} in attività fuori dal presidio, richieste ${r.disponibilita.richiesta} → <b>margine ${r.disponibilita.residua}</b>${r.disponibilita.assenti.length?' · assenti: '+esc(r.disponibilita.assenti.slice(0,6).map(x=>x.nome+' ('+x.motivo+')').join(', ')):''}</p>`,r.nota_livello&&`<p>${esc(r.nota_livello)}</p>`,r.nota_b&&`<p>${esc(r.nota_b)}</p>`,r.dove_correggere&&`<p><b>Dove correggere:</b> ${esc(r.dove_correggere)}</p>`,
  r.presa_in_carico&&`<p>Presa in carico: il minimo non cambia, la segnalazione resta e la pubblicazione non è autorizzata. Colab produrrà una proposta parziale con questa mancanza dichiarata.</p>`].filter(Boolean).join('');
 const rep=r.reparto&&r.settimana?`<button class="ds-btn sec" data-reparto="${esc(r.reparto)}" title="Fasce di presidio del reparto o copertura ridotta accettata (es. 80%)">Apri il reparto</button>`:'';// D-180
 const act=(r.fuori?.proposta&&!locked()?`<button class="ds-btn" data-shiftin="${i}">Sposta a ${esc(r.fuori.proposta)}</button>`:r.fuori?`<button class="ds-btn sec" data-shiftday="${esc(r.giorno)}">Apri il giorno</button>`:'')+(r.turno_fisso?.length?`<button class="ds-btn sec" data-shiftday="${esc(r.turno_fisso[0])}">Apri ${esc((DAY_NAME[r.turno_fisso[0]]||'').toLowerCase())}</button>`:'')+(r.categoria==='mancanza'&&!locked()?`<button class="ds-btn" data-resolve="${i}">Risolvi</button>`:'')+rep;
 return `<div class="p94-row ${cls}" data-row="${i}"><div class="t"><div class="tag">${esc(tag)}</div><div class="txt">${esc(r.testo)}</div>${det?`<details><summary>Dettagli</summary>${det}</details>`:''}</div>${act}</div>`;
}
/** Chiave di raggruppamento: stessa causa = un solo blocco (es. 26 turni a mano senza pausa). */
function groupOf(r){
 if(r.manuale){const lab={BLOCCO_OLTRE_6H:'troppe ore di fila senza pausa',PAUSA_MANCANTE:'pausa mancante',PAUSA_CORTA:'pausa troppo corta',PAUSA_LUNGA:'pausa troppo lunga',PARTE_CORTA:'parte di spezzato troppo corta',SPEZZATO_SOTTO_6H:'spezzato su un turno troppo corto',TURNO_SOPRA_MASSIMO:'oltre le ore massime al giorno',TURNO_SOTTO_MINIMO:'sotto le ore minime del turno',RIPOSO_TRA_TURNI:'riposo insufficiente tra due turni'}[r.regola_tipo]||r.regola;
  return{k:'man|'+(r.regola_tipo||r.regola),t:`Turni inseriti a mano da correggere · ${lab}`};}
 if(r.tipo_base==='Ore di contratto non pianificabili')return{k:'ore_contratto',t:'Ore di contratto non pianificabili con i turni e le assenze inseriti'};
 if(/^Giorni di lavoro insufficienti/.test(r.tipo_base||r.tipo||''))return{k:'giorni_settimana',t:'Turni dei reparti non coperti: le persone abilitate non hanno abbastanza giorni di lavoro'};// RS-17
 if(r.settimana)return{k:'ore_settimana',t:'Ore settimanali dei reparti non coperte'};
 return null;
}
/** Righe singole per le fasce; le cause ripetute in un blocco espandibile con il conteggio. */
function groupedHtml(items){
 const out=[],seen=new Map();
 for(const it of items){const g=groupOf(it.x);if(!g){out.push(it);continue;}
  let b=seen.get(g.k);if(!b){b={g,items:[]};seen.set(g.k,b);out.push(b);}b.items.push(it);}
 return out.map(o=>{if(!o.g)return rowHtml(o.x,o.i);if(o.items.length===1)return rowHtml(o.items[0].x,o.items[0].i);
  const x0=o.items[0].x,tag=x0.categoria==='mancanza'?'Mancanza certa':'Dati da completare';
  return `<details class="p94-row p94-group ${x0.categoria==='mancanza'?'':x0.categoria}" data-group="${esc(o.g.k)}"><summary class="t"><div class="tag">${esc(tag)} · ${o.items.length}</div><div class="txt">${esc(o.g.t)} · ${o.items.length} casi</div></summary>${o.items.map(({x,i})=>rowHtml(x,i)).join('')}</details>`;}).join('');
}
function decisionsHtml(){
 const f=list('coperture_forzate_v92'),m=list('minimi_fascia_v92'),k=acks(),eq=root.GOPV94Equity?.decisionsHtml?.()||'';
 if(!f.length&&!m.length&&!k.length&&!eq)return '<p class="p94-note">Nessuna decisione registrata per questa settimana.</p>';
 const dis=locked()?'disabled':'';
 return f.map((x,i)=>`<div class="p94-dec" data-dec="cov"><span><b>Copertura assegnata:</b> ${esc(x.nome)} · ${esc(DAY_NAME[x.giorno])} ${esc(range(x.dal,x.al))} · ${esc(repName(x.reparto))}${x.turno_nuovo?` · turno ${esc(range(x.turno_nuovo.e1,x.turno_nuovo.u1))}`:''}${x.ore_aggiunte?' · ore aggiunte':' · ore invariate'} · vincolante per Colab</span><button class="ds-btn sec" ${dis} data-undo="coperture_forzate_v92:${i}">Annulla</button></div>`).join('')
  +m.map((x,i)=>`<div class="p94-dec" data-dec="min"><span><b>Minimo modificato:</b> ${esc(DAY_NAME[x.giorno])} ore ${esc(x.ora)} · ${esc(repName(x.reparto))} = ${esc(x.minimo)} (era ${esc(x.prima)}) · solo questa settimana</span><button class="ds-btn sec" ${dis} data-undo="minimi_fascia_v92:${i}">Annulla</button></div>`).join('')
  +k.map((x,i)=>`<div class="p94-dec" data-dec="ack"><span><b>Mancanza presa in carico:</b> ${esc(x.testo||'')} · il minimo non cambia</span><button class="ds-btn sec" ${dis} data-undo="prese_atto_v94:${i}">Annulla</button></div>`).join('')+eq;
}
/** D-448 (Marco 29/12, programma poco fluido): l'analisi si rifà solo se i dati sono cambiati. Prima, a pagina ferma, si
 *  ripeteva ogni secondo e mezzo. La firma è la stessa di gate(): Prepara, Home e Crea l’orario usano lo stesso risultato. */
let ccache={sig:null,r:null},drawnSig='';
const envSig=()=>[root.__GOPV72_READY__?1:0,new Date().toDateString()].join('|');
function analisiCorrente(sig){if(ccache.r&&ccache.sig===sig)return ccache.r;const r=compute();ccache={sig,r};return r;}
const drawKey=sig=>[sig,notice,root.GOPV94Equity?.signature?.()||'',root.GOPV96Equita?.signature?.()||''].join('\u0001');
function render(force){
 const p=document.getElementById('p-prepara94');if(!p)return;
 let ds=dataSig(S());if(!force&&sig&&drawKey(ds)===drawnSig)return;
 if(visible())try{root.GOPVFissi?.ensure();ds=dataSig(S());}catch(_){}// D-438
 drawnSig=drawKey(ds);
 const r=analisiCorrente(ds),a=r.analisi,c441=root.GOPVCopertura441?.prepHtml(S(),locked())||'',repH=repartiHtml(repartiCheck(r.payload))+forcedHtml(r.payload);// D-441: minimi spenti
 // Revisione schede 19/12: riepilogo della settimana in cima (giorni speciali con le ore, assenze, budget, lavori) — settimana101.js
 const sumH=root.GOPVSettimana101?.prepHtml?root.GOPVSettimana101.prepHtml(S()):'';
 const s=JSON.stringify([week(),notice,c441,sumH,repH,a.righe.map(x=>x.testo+x.presa_in_carico+(x.dati||[]).map(d=>d.testo).join('|')),decisionsHtml(),locked(),root.GOPV94Equity?.signature?.()||'',root.GOPV96Equita?.signature?.()||'']);if(!force&&s===sig)return;sig=s;// Fase 12: la firma include la settimana
 const cls={'Mancanza certa':'mancanza','Dati da completare':'dati','Obiettivo a rischio':'obiettivo','Nessuna impossibilità evidente':'ok'}[a.stato];
 const msg={'Mancanza certa':`${plural(a.mancanze,'mancanza certa','mancanze certe')}${a.mancanze_aperte<a.mancanze?` (${plural(a.mancanze-a.mancanze_aperte,'presa','prese')} in carico)`:''}: nessun orario può rispettare questi minimi con le persone e le ore disponibili. Risolvi o prendi atto prima di Colab.`,
  'Dati da completare':r.payload?'Manca qualche dato per verificare la settimana.':'Il file per Colab non si può ancora creare: sistema i punti qui sotto. Ogni punto spiega cosa fare e il controllo si ripete da solo dopo ogni correzione.','Obiettivo a rischio':'I minimi sono raggiungibili; alcuni obiettivi no (non bloccano).',
  'Nessuna impossibilità evidente':'Persone, ore, reparti, cassa e chiavi bastano per i minimi richiesti. Colab costruirà l\'orario.'}[a.stato];
 const order=['mancanza','dati','obiettivo','avviso'],rows=a.righe.map((x,i)=>({x,i})).sort((u,v)=>order.indexOf(u.x.categoria)-order.indexOf(v.x.categoria)||(u.x.presa_in_carico-v.x.presa_in_carico)||(!!v.x.manuale-!!u.x.manuale)||(DAYS.indexOf(u.x.giorno)+1||9)-(DAYS.indexOf(v.x.giorno)+1||9)||String(u.x.dal||'').localeCompare(String(v.x.dal||'')));
 const canGo=gateOf(a,r.payload).go;// i dati da completare sono segnalati ma non bloccano
 const why=!r.payload?'Completa i dati per creare il file.':a.manuali?'Correggi prima i turni inseriti a mano: con questi Colab non può calcolare.':a.mancanze_aperte?`Risolvi o prendi atto di ${plural(a.mancanze_aperte,'mancanza certa','mancanze certe')}.`:a.dati?'Puoi creare il file; completa i dati indicati appena possibile.':'';
 p.innerHTML=`${root.GOPVFlusso?.bar(S(),'prepara')||''}<h1>Crea l’orario${root.GOPVGuida?' <button type="button" class="ds-btn link u-help" data-g101-page title="Guida a questa pagina (F1)">Guida</button>':''}</h1><p class="sub">${esc(root.GOPVWeeks?root.GOPVWeeks.numLabel(week())+' · '+root.GOPVWeeks.label(week()):week())} <button class="ds-btn link" data-p94-weeks>Cambia settimana</button>${locked()?' <b>Settimana validata o pubblicata: sola lettura.</b>':''}</p>
 ${c441}${sumH}<h2 class="p94-h2">Controllo prima del calcolo</h2>
 <div class="p94-state ${cls}" data-stato="${esc(a.stato)}"><b>${esc(a.stato)}</b><div>${esc(msg)}</div></div>
 ${notice?`<div class="p94-notice" data-notice>${esc(notice)}</div>`:''}
 ${repH}
 <h2 class="p94-h">Decisioni necessarie</h2>${groupedHtml(rows.filter(({x})=>x.categoria!=='obiettivo'&&x.categoria!=='avviso'))||'<p class="p94-note">Nessuna.</p>'}
 ${a.avvisi?`<details class="p94-obj" data-avvisi-manuali><summary class="p94-h">Avvisi: turni a mano fuori regola e altre segnalazioni (${a.avvisi}) — non bloccano</summary>${rows.filter(({x})=>x.categoria==='avviso').map(({x,i})=>rowHtml(x,i)).join('')}</details>`:''}
 ${a.obiettivi?`<details class="p94-obj"><summary class="p94-h">Obiettivi a rischio (${a.obiettivi}) — non bloccano</summary>${rows.filter(({x})=>x.categoria==='obiettivo').map(({x,i})=>rowHtml(x,i)).join('')}</details>`:''}
 <div id="p96-pianificazione"></div>
 <div id="p94-equity"></div>
 <h2 class="p94-h">Decisioni registrate</h2><div id="p94-decisions">${decisionsHtml()}</div>
 <div class="p94-foot"><button class="ds-btn" data-go ${canGo?'':'disabled'}>${a.mancanze?'Crea il file per Colab (proposta parziale)':'Crea il file per Colab'}</button><span class="p94-note">${esc(why)}</span><button class="ds-btn sec" data-home>Torna alla Home</button><button class="ds-btn sec" data-s101-go="${esc(JSON.stringify(['v68ShowFinal',['colab']]))}">Ho già il risultato →</button></div>`;
 root.GOPV96Equita?.renderPlanning?.(document.getElementById('p96-pianificazione'),r.payload);// v96: chi viene pianificato e come (punto 14)
 root.GOPV94Equity?.render?.(document.getElementById('p94-equity'),r.payload);
 p.querySelectorAll('[data-resolve]').forEach(b=>b.onclick=()=>openResolve(a.righe[+b.dataset.resolve]));
 p.querySelector('[data-normalize]')?.addEventListener('click',()=>{normalizeTurni();render(true);});
 p.querySelectorAll('[data-recheck]').forEach(b=>b.onclick=()=>{notice='';render(true);});
 p.querySelectorAll('[data-showlist]').forEach(b=>b.onclick=()=>{const d=p.querySelector(`[data-list="${b.dataset.showlist}"]`);if(d){d.open=true;d.scrollIntoView?.({block:'nearest'});}});
 p.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{const [i,j]=b.dataset.fix.split(':').map(Number);const x=a.righe[i]?.dati?.[j];if(x?.fix)root.GOPV95Turni?.openFix(...x.fix);});
 p.querySelectorAll('[data-reparto]').forEach(b=>b.onclick=()=>root.gopvOpenReparto?.(b.dataset.reparto));
 p.querySelectorAll('[data-goto]').forEach(b=>b.onclick=()=>{const z=a.righe[+b.dataset.goto]?.azione;if(z&&typeof root[z.fn]==='function')root[z.fn](...(z.args||[]));});
 p.querySelectorAll('[data-shiftin]').forEach(b=>b.onclick=()=>{if(shiftIn(a.righe[+b.dataset.shiftin]?.fuori))render(true);});
 p.querySelectorAll('[data-shiftday]').forEach(b=>b.onclick=()=>root.v68ShowPlanning?.(b.dataset.shiftday));
 p.querySelectorAll('[data-undo]').forEach(b=>b.onclick=()=>{const [k,i]=b.dataset.undo.split(':');undo(k,+i);render(true);});
 p.querySelector('[data-c441-on]')?.addEventListener('click',()=>{const go=D=>root.GOPVCopertura441.accendi(D);if(root.GOPVUI?.commit)root.GOPVUI.commit(go);else{go(S());saved();}notice='Minimi dei reparti accesi: qui sotto vedi se le ore bastano. Per tornare indietro usa «Annulla» in alto o Reparti.';render(true);});
 p.querySelector('[data-home]').onclick=()=>root.v68ShowHome?.();
 p.querySelector('[data-p94-weeks]')?.addEventListener('click',()=>root.GOPVWeeks?.open?.());
 p.querySelector('[data-go]').onclick=()=>{if(!canGo)return;const go=root.__gopv94Export;go?go():root.v66ExportForColab?.();};
}

/** D-413/D-434: attività impossibile per come è chiesta: assegnare una persona non serve, si cambia la richiesta. */
function openImpossible(r){
 const box=document.createElement('dialog');box.className='gopv92-dlg p94-dlg';
 box.innerHTML=`<header><h2>${esc(r.tipo_base||r.tipo)}</h2></header><div class="body"><p style="margin:0 0 8px"><b>${esc(DAY_NAME[r.giorno])} ${esc(range(r.dal,r.al))}.</b> ${esc((r.perche||'').replace(/^(LUN|MAR|MER|GIO|VEN|SAB|DOM) (.)/,(_,g,c)=>c.toUpperCase()))}.</p>
 <p class="p94-note"><b>Come si corregge:</b> ${esc((r.dove_correggere||'').split(' -> ').slice(1).join(' › ')||r.dove_correggere||'')}.</p>
 <h3>Oppure prendi atto</h3><p class="p94-note">Colab calcola lo stesso l’orario, ma l’attività resterà scoperta e la settimana non si potrà approvare.</p></div>
 <footer><button class="ds-btn sec" data-close>Chiudi</button><button class="ds-btn sec" data-ack ${r.presa_in_carico?'disabled':''}>${r.presa_in_carico?'Già presa in carico':'Prendi atto'}</button><button class="ds-btn" data-att>Apri l’attività</button></footer>`;
 box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);
 box.querySelector('[data-close]').onclick=()=>box.close();
 box.querySelector('[data-ack]').onclick=()=>{acknowledge(r);box.close();render(true);};
 box.querySelector('[data-att]').onclick=()=>{box.close();root.gopvOpenAttivita?.(r.attivita);};
 try{box.showModal();}catch(_){box.setAttribute('open','');}
 return box;
}
function openResolve(r){
 if(r?.staccata||r?.gradino)return openImpossible(r);
 ensureCss();const payload=last?.payload;if(!payload||!r)return;const slot=r.giorno&&r.dal&&r.al;
 const cands=slot?candidates(payload,r):[],acts=slot?actInSlot(r):[];
 const box=document.createElement('dialog');box.className='gopv92-dlg p94-dlg';
 const opts=[];cands.forEach((c,ci)=>c.options.forEach((o,oi)=>opts.push({c,o,id:ci+'_'+oi})));
 const label=o=>({in_turno:'conta in questa fascia, ore invariate',nuovo:`turno nuovo ${range(o.turno?.e1,o.turno?.u1)} (+${h1(o.ore_aggiunte)} h)`,estendi:`estendi il turno a ${range(o.turno?.e1,o.turno?.u1)} (+${h1(o.ore_aggiunte)} h)`,sposta:`sposta il turno a ${range(o.turno?.e1,o.turno?.u1)} (ore invariate)`}[o.tipo]);
 const allowMin=(payload.config?.rules_v61?.minimi_fascia_modificabili)!==false;
 box.innerHTML=`<header><h2>${esc(r.testo)}</h2></header><div class="body">
 <p class="p94-note"><b>Causa:</b> ${esc(r.perche||'')}</p>
 ${slot?`<h3>1. Assegna una persona a questa fascia</h3><p class="p94-note">Vale solo ${esc(DAY_NAME[r.giorno].toLowerCase())} ${esc(range(r.dal,r.al))} in ${esc(repName(r.reparto).toLowerCase())}. Abilitazioni, assenze e riposi decisi restano rispettati.</p>
 <div class="p94-cand">${cands.map((c,ci)=>`<div><b>${esc(c.nome)}</b> — ${esc(c.ruolo)} · <small style="display:inline;margin:0">${esc(c.stato)}</small>${c.ok?c.options.map((o,oi)=>`<label><input type="radio" name="p94who" value="${ci}_${oi}"> ${esc(label(o))}</label>`).join(''):''}</div>`).join('')}</div>
 <div class="p94-prev" data-preview hidden></div><div><button class="ds-btn" data-assign disabled>Conferma</button></div>`:''}
 ${acts.length?`<h3>Attività operative in questa fascia</h3><p class="p94-note">Chi fa l’attività non è in vendita. Puoi annullarla o spostarla solo per questa settimana: la serie e le altre settimane non cambiano.</p>
 <div class="p94-acts">${acts.map((o,i)=>`<div data-act="${i}"><b>${esc(o.def?.nome||o.id)}</b> ${esc(range(hm(o.da),hm(o.a)))} · ${o.persone_min} ${o.persone_min===1?'persona':'persone'}${o.obbligatoria?' · obbligatoria':''}
  <label><input type="radio" name="p94act" value="${i}|annulla"> annulla questa settimana</label>
  <label><input type="radio" name="p94act" value="${i}|sposta"> sposta a <input type="time" data-act-da="${i}" value="${esc(hm(Math.max(0,o.da-(o.a-o.da))))}"> – <input type="time" data-act-a="${i}" value="${esc(hm(o.da))}"></label></div>`).join('')}</div>
 <div class="p94-prev" data-act-preview hidden></div><div><button class="ds-btn" data-act-ok disabled>Conferma</button></div>`:''}
 <h3>${slot?2:1}. Modifica la richiesta o il turno che genera il conflitto</h3><div class="gopv92-row"><button class="ds-btn sec" data-ferie>Apri Ferie e assenze</button>${r.giorno&&DAYS.includes(r.giorno)?`<button class="ds-btn sec" data-day>Apri ${esc(DAY_NAME[r.giorno])} in Pianificazione turni</button>`:''}<button class="ds-btn sec" data-people>Apri Dipendenti</button></div>
 ${slot&&allowMin?`<h3>3. Cambia il minimo solo per questa fascia</h3><p class="p94-note">Solo questa settimana, ${esc(DAY_NAME[r.giorno].toLowerCase())} ${esc(range(r.dal,r.al))}, ${esc(repName(r.reparto).toLowerCase())}. La regola generale non cambia.</p>
 <div class="gopv92-row">Nuovo minimo <input type="number" min="0" max="${Math.max(0,(r.minimo||1)-1)}" value="${Math.max(0,r.utilizzabili||0)}" data-min style="width:70px"><button class="ds-btn sec" data-setmin>Applica il nuovo minimo</button></div>`:''}
 <h3>${slot?(allowMin?4:3):2}. Prendi atto e chiedi comunque una proposta parziale</h3><p class="p94-note">Il minimo non cambia, la segnalazione resta, la pubblicazione non è autorizzata. Colab calcolerà l'orario con questa mancanza dichiarata.</p>
 <div class="gopv92-row"><button class="ds-btn sec" data-ack ${r.presa_in_carico?'disabled':''}>${r.presa_in_carico?'Già presa in carico':'Prendi atto'}</button></div>
 </div><footer><button class="ds-btn sec" data-close>Chiudi</button></footer>`;
 box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);
 const close=()=>{box.close();render(true);};
 box.querySelector('[data-close]').onclick=()=>box.close();
 let pick=null;const pv=box.querySelector('[data-preview]'),btn=box.querySelector('[data-assign]');
 box.querySelectorAll('input[name=p94who]').forEach(inp=>inp.onchange=()=>{pick=opts.find(x=>x.id===inp.value);const v=preview(payload,r,pick.c,pick.o);pick.v=v;
  pv.hidden=false;pv.innerHTML=`<b>Prima e dopo</b>${v.righe.map(x=>`<p>${esc(x)}</p>`).join('')}`
   +(v.errore?`<p class="bad">${esc(v.errore)}</p>`:'')
   +(v.nuove.length?`<p class="bad"><b>Conseguenze:</b></p>${v.nuove.map(x=>`<p class="bad">• ${esc(x.testo)}${x.perche&&!x.manuale?` — ${esc(x.perche)}`:''}</p>`).join('')}`:'<p class="good">Nessuna nuova mancanza certa altrove (reparto di provenienza, chiavi, ore, regole dei turni).</p>')
   +(v.risolte.length?`<p class="good">Risolve: ${v.risolte.map(x=>esc(x.testo)).join(' · ')}</p>`:'');
  btn.disabled=!v.ok;btn.textContent=v.ok?'Conferma':'Non confermabile: il turno violerebbe una regola';});
 btn?.addEventListener('click',()=>{if(!pick||!pick.v?.ok)return;assign(r,pick.c,pick.o);close();});
 let apick=null;const apv=box.querySelector('[data-act-preview]'),abtn=box.querySelector('[data-act-ok]');
 const actPrev=()=>{const el=box.querySelector('input[name=p94act]:checked');if(!el)return;const [i,k]=el.value.split('|'),o=acts[+i];
  const v=actPreview(payload,r,o,k,box.querySelector(`[data-act-da="${i}"]`).value,box.querySelector(`[data-act-a="${i}"]`).value);apick={o,v};
  apv.hidden=false;apv.innerHTML=`<b>Prima e dopo</b>${v.righe.map(x=>`<p>${esc(x)}</p>`).join('')}`+(v.errore?`<p class="bad">${esc(v.errore)}</p>`:'')
   +(v.nuove.length?`<p class="bad"><b>Conseguenze:</b></p>${v.nuove.map(x=>`<p class="bad">• ${esc(x.testo)}</p>`).join('')}`:v.errore?'':'<p class="good">Nessuna nuova mancanza certa.</p>')
   +(v.risolte.length?`<p class="good">Risolve: ${v.risolte.map(x=>esc(x.testo)).join(' · ')}</p>`:'');abtn.disabled=!v.ok;};
 box.querySelectorAll('input[name=p94act],[data-act-da],[data-act-a]').forEach(x=>x.addEventListener('change',actPrev));
 abtn?.addEventListener('click',()=>{if(!apick?.v?.ok)return;actApply(apick.o,apick.v.eccezione);close();});
 box.querySelector('[data-setmin]')?.addEventListener('click',()=>{const v=Math.max(0,parseInt(box.querySelector('[data-min]').value,10)||0);setMinimum(r,v);close();});
 box.querySelector('[data-ack]').onclick=()=>{acknowledge(r);close();};
 box.querySelector('[data-ferie]').onclick=()=>{box.close();root.v68ShowPeople?.('ferie');};
 box.querySelector('[data-people]').onclick=()=>{box.close();root.v68ShowPeople?.('db');};
 box.querySelector('[data-day]')?.addEventListener('click',()=>{box.close();root.v68ShowPlanning?.(r.giorno);});
 try{box.showModal();}catch(_){box.setAttribute('open','');}
 return box;
}

function show(){
 ensureCss();let p=document.getElementById('p-prepara94');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-prepara94';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>x.classList.remove('on'));p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));
 render(true);window.scrollTo?.(0,0);return p;
}
const visible=()=>document.getElementById('p-prepara94')?.classList.contains('on');

/** D-401: UN SOLO esito «si può creare il file?» per Home, fasi, Crea l’orario e questa pagina.
 *  gate() → {go, k, n, aperte, manuali, dati, stato, t (azione), text}. L'analisi è costosa: si ripete solo quando cambiano i
 *  dati da cui dipende. gate({peek:true}) non calcola mai se per la settimana c'è già un esito (barra delle fasi mentre si
 *  scrive in griglia): l'esito si aggiorna in Home, in Crea l’orario e in Prepara. */
const GATE_SKIP=new Set(['storico_settimane','storico_turni_draft','rotazioni_draft','curve_snapshots_v100','calendar_audit','ui_v66','_v63','_v62','_app_version','_schema_version']);
let gcache={sig:null,w:null,r:null};
// voci escluse a ogni livello, ma senza passare una funzione a JSON.stringify per ogni valore (molto più lento)
function gateSig(d){return JSON.stringify(senza(d,2));}
function senza(o,lv){if(!o||typeof o!=='object'||Array.isArray(o))return o;const r={};for(const k of Object.keys(o))if(!GATE_SKIP.has(k))r[k]=lv>1?senza(o[k],lv-1):o[k];return r;}
const dataSig=d=>gateSig(d)+envSig();
/** Stesso criterio del pulsante «Crea il file per Colab»: i dati da completare avvisano, non bloccano. */
function gateOf(a,payload){const m=a.manuali||0,o=a.mancanze_aperte||0,go=!!payload&&!m&&!o;
 const r={go,k:'ok',n:0,aperte:o,manuali:m,dati:a.dati||0,fuori:a.fuori||[],stato:a.stato,t:'',text:''};if(go)return r;
 if(!payload)return Object.assign(r,{k:'dati',n:a.dati||1,t:'Completa i dati della settimana',text:'Mancano dati senza i quali il file per Colab non si può creare.'});
 if(m)return Object.assign(r,{k:'manuali',n:m,t:m===1?'Correggi 1 turno a mano':`Correggi ${m} turni a mano`,text:`${m===1?'Un turno inserito':m+' turni inseriti'} a mano ${m===1?'è':'sono'} fuori dalle regole obbligatorie: Colab non può calcolare.`});
 return Object.assign(r,{k:'mancanze',n:o,t:`Risolvi ${plural(o,'mancanza','mancanze')}`,text:`${plural(o,'mancanza certa','mancanze certe')}: con le persone e le ore di questa settimana il minimo non si può rispettare. Risolvi o prendi atto prima di creare il file.`});}
function gate({peek=false}={}){const d=S();if(!d?.week_start)return null;
 if(!Object.keys(d.turni_db||{}).length)return {go:false,k:'dati',n:1,aperte:0,manuali:0,dati:1,stato:'Dati da completare',t:'Inserisci i dipendenti',text:'Inserisci prima i dipendenti.'};
 if(peek&&gcache.w===d.week_start&&gcache.r)return gcache.r;
 const s=dataSig(d);if(gcache.sig===s)return gcache.r;
 // D-438: anche da Home e Crea l’orario i turni fissi si adattano da soli (dopo il disegno della pagina, mai durante)
 try{if(root.__GOPV_READY__&&root.GOPVFissi?.plan(d).ops.length)setTimeout(()=>root.GOPVFissi.ensure(),0);}catch(_){}
 let r=null;try{const c=analisiCorrente(s);r=gateOf(c.analisi,c.payload);}catch(_){r=null;}
 gcache={sig:s,w:d.week_start,r};return r;}

function install(){
 if(root.__gopv94)return;root.__gopv94=true;ensureCss();
 // export: prese d'atto nel file per Colab
 const oldPrep=root._v62PrepareExportData;
 root._v62PrepareExportData=function(payload){const r=typeof oldPrep==='function'?oldPrep.apply(this,arguments):undefined;applyToPayload(payload);root.GOPV94Equity?.applyToPayload?.(payload);root.GOPV96Equita?.applyToPayload?.(payload);return r;};
 try{_v62PrepareExportData=root._v62PrepareExportData;}catch(_){}
 // Le aggiunte all'esportazione (identificativo del calcolo, versione) si installano qualche secondo dopo l'apertura:
 // creare il file prima produceva «Settimana o identificativo del calcolo mancante». Si attende il segnale (max 10 s).
 const oldExp=root._schExportJSON;
 if(typeof oldExp==='function'){root._schExportJSON=function(){const self=this,args=arguments,go=()=>root.__gopv94ExportOrig.apply(self,args);
   if(root.__GOPV72_READY__||root.__gopv92Dry)return go();// pronto, o prova a secco del controllo: subito
   return (async()=>{for(let i=0;i<100&&!root.__GOPV72_READY__;i++)await new Promise(r=>setTimeout(r,100));return go();})();};root.__gopv94ExportOrig=oldExp;
  try{_schExportJSON=root._schExportJSON;}catch(_){}}
 // percorso di generazione: «Verifica dati e regole» e «Crea il file per Colab» passano da qui
 const exp=root.v66ExportForColab;
 if(typeof exp==='function'){root.__gopv94Export=()=>{try{root.GOPVFissi?.ensure();}catch(_){}root.__gopv94Bypass=true;try{return exp.apply(root,[]);}finally{root.__gopv94Bypass=false;}};
  root.v66ExportForColab=function(){if(root.__gopv94Bypass)return exp.apply(this,arguments);try{root.GOPVFissi?.ensure();}catch(_){}let a;try{a=compute().analisi;}catch(_){return exp.apply(this,arguments);}
   if(gateOf(a,last.payload).go)return exp.apply(this,arguments);show();};
  try{v66ExportForColab=root.v66ExportForColab;}catch(_){}}
 root.v66RunPrecheck=function(){show();};try{v66RunPrecheck=root.v66RunPrecheck;}catch(_){}
 // il controllo storico (Fase 9) resta disponibile come GOPV92Coverage.openCheck
 // aggiornamento immediato quando cambiano i dati (nessun refresh, nessun Colab)
 const oldSet=root.setMod;if(typeof oldSet==='function'){root.setMod=function(){const r=oldSet.apply(this,arguments);schedule();return r;};try{setMod=root.setMod;}catch(_){}}
 setInterval(()=>{if(visible())render(false);},1500);// confronta solo la firma dei dati: a pagina ferma non ricalcola (D-448)
}
let tmr;function schedule(){clearTimeout(tmr);tmr=setTimeout(()=>{if(visible())render(false);},200);}

const api={actInSlot,actPreview,actApply,repartiCheck,analyze,dataGaps,checkGroups,normalizeTurni,targetRisks,rowText,candidates,preview,consequences,whatIf,assign,acknowledge,setMinimum,undo,applyToPayload,show,render,openResolve,compute,dataSig,gate,gateOf,locked,ackKey,DAY_NAME};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV94Prepare=api;
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(install,0));else setTimeout(install,0);}
})(typeof window!=='undefined'?window:globalThis);
