/* Fase 12 — Settimane e stati (punti 5 e 7 del collaudo 91.0.0; D-70, D-71, D-72, T-69).
 * 1. Date della settimana: lunedì, numero ISO, etichetta, passaggio dicembre → gennaio (sempre date locali, mai UTC).
 * 2. Stato operativo della settimana in 7 fasi (A–G), calcolato dagli stessi dati della Home (GOPVHome.current):
 *    A non iniziata · B in compilazione · C dati da completare · D orario da controllare · E orario con criticità ·
 *    F validata · G pubblicata. Lo stato salvato (bozza / validata / pubblicata) non cambia: le fasi lo spiegano.
 * 3. Criticità raggruppate per tipo, con perché, dove, cosa fare, come verificare e il pulsante «Correggi».
 *    Nelle fasi A–C i controlli che dipendono dai turni (coperture, chiavi, ore) sono «in attesa»: restano calcolati,
 *    ma non vengono presentati come errori da correggere uno per uno. Il blocco di Valida/Pubblica resta in
 *    v63SetWeekStatus (fonte unica, non modificata).
 * 4. Selettore delle settimane: calendario, numero di settimana, scorciatoie, elenco con stato, proposta automatica.
 *    Il cambio passa sempre da onWkChange (archivio e ripristino per settimana): nessuna nuova via di scrittura.
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state=()=>typeof D!=='undefined'?D:root.D;
const RX=/^\d{4}-\d{2}-\d{2}$/;

// ---------- 1. date (locali) ----------
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=s=>{if(s instanceof Date)return new Date(s.getFullYear(),s.getMonth(),s.getDate(),12);if(!RX.test(String(s||'')))return null;const [y,m,d]=String(s).split('-').map(Number);const x=new Date(y,m-1,d,12);return x.getMonth()===m-1?x:null;};
/** Lunedì della settimana che contiene la data (stringa AAAA-MM-GG o Date). */
function monday(s){const d=parse(s);if(!d)return '';const dow=d.getDay()||7;d.setDate(d.getDate()-(dow-1));return key(d);}
function addWeeks(w,n){const d=parse(w);if(!d)return '';d.setDate(d.getDate()+7*n);return key(d);}
function today(){const t=root.__GOPV_TODAY__;return t&&RX.test(t)?t:key(new Date());}
const currentWeek=t=>monday(t||today());
const nextWeek=t=>addWeeks(currentWeek(t),1);
/** Numero di settimana ISO 8601 (la settimana 1 contiene il 4 gennaio). */
function isoWeek(w){const d=parse(w);if(!d)return null;const t=new Date(d);t.setDate(t.getDate()+3-((t.getDay()+6)%7));const y=t.getFullYear();const j4=new Date(y,0,4,12);
 return {year:y,week:1+Math.round(((t-j4)/864e5-3+((j4.getDay()+6)%7))/7)};}
const weeksInYear=y=>isoWeek(key(new Date(y,11,28,12))).week;
/** Lunedì della settimana ISO n dell'anno y; '' se n non esiste in quell'anno. */
function fromIso(y,n){y=Number(y);n=Number(n);if(!Number.isInteger(y)||!Number.isInteger(n)||y<2000||y>2100||n<1||n>weeksInYear(y))return '';
 const j4=new Date(y,0,4,12);return addWeeks(monday(j4),n-1);}
const MS=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
/** «14–20 dic 2026», «30 nov – 6 dic 2026», «28 dic 2026 – 3 gen 2027». */
function label(w){const a=parse(w);if(!a)return 'settimana da scegliere';const b=new Date(a);b.setDate(b.getDate()+6);
 if(a.getFullYear()!==b.getFullYear())return `${a.getDate()} ${MS[a.getMonth()]} ${a.getFullYear()} – ${b.getDate()} ${MS[b.getMonth()]} ${b.getFullYear()}`;
 if(a.getMonth()!==b.getMonth())return `${a.getDate()} ${MS[a.getMonth()]} – ${b.getDate()} ${MS[b.getMonth()]} ${b.getFullYear()}`;
 return `${a.getDate()}–${b.getDate()} ${MS[a.getMonth()]} ${a.getFullYear()}`;}
function numLabel(w){const i=isoWeek(w);return i?`Sett. ${i.week}/${i.year}`:'';}

// ---------- 2. fasi A–G ----------
const PHASES={
 A:{label:'Da preparare: settimana ancora vuota',short:'Da preparare',tone:'idle',text:'Non ci sono ancora turni né dati inseriti per questa settimana. I controlli dell’orario partiranno quando l’orario sarà generato.'},
 B:{label:'In compilazione',short:'In compilazione',tone:'work',text:'Stai preparando la settimana: i dati di base ci sono. Completa le decisioni in «Prepara la settimana» e genera l’orario (o completa i turni a mano).'},
 C:{label:'Da preparare: mancano dati per generare l’orario',short:'Da preparare',tone:'data',text:'Mancano dati necessari per generare l’orario. Completa le voci indicate: finché mancano, Colab non può calcolare un orario corretto.'},
 D:{label:'Da controllare: orario completo senza criticità bloccanti',short:'Da controllare',tone:'check',text:'L’orario è completo e non ha criticità bloccanti. Controllalo e validalo.'},
 E:{label:'Con criticità: l’orario non rispetta requisiti obbligatori',short:'Con criticità',tone:'bad',text:'L’orario è presente ma non rispetta alcuni requisiti obbligatori. Correggi le criticità bloccanti: finché ci sono, validazione e pubblicazione restano bloccate.'},
 F:{label:'Validata: orario consolidato nello storico',short:'Validata',tone:'ok',text:'L’orario è validato e consolidato nello storico. Puoi pubblicarlo ed esportarlo.'},
 G:{label:'Pubblicata: orario comunicato',short:'Pubblicata',tone:'pub',text:'L’orario è pubblicato (comunicato). Una modifica lo riporta da validare.'}};
const DEC_KEYS=['coperture_forzate_v92','minimi_fascia_v92','prese_atto_v94'];
function decisions(D,w){return DEC_KEYS.reduce((a,k)=>a+((D?.[k]||{})[w]||[]).length,0)+Object.keys((D?.riposi_v94||{})[w]||{}).length;}
const statusOf=(D,w)=>String((D?.week_status_by_week||{})[w]||(w===D?.week_start?D?.week_status:'')||'bozza').toLowerCase();
const hoursOf=r=>{try{return root.GOPVHours?root.GOPVHours.rowHours(r):0;}catch(_){return 0;}};
function openDays(D){const c=D?.scheduler_cfg||{},ch=c.chiuso_gg||{};return ['LUN','MAR','MER','GIO','VEN','SAB','DOM'].filter(g=>!ch[g]);}
/** Orario «generato»: importato da Colab per questa settimana, oppure almeno un turno in ogni giorno di apertura. */
function generated(D,entries,w){const imp=D?.last_solver_import_v70;if(imp&&imp.week_start===w&&Object.values(entries||{}).some(l=>(l||[]).some(r=>hoursOf(r)>0)))return true;
 const days=openDays(D);return days.length>0&&days.every(g=>(entries?.[g]||[]).some(r=>hoursOf(r)>0));}

// ---------- 3. criticità per tipo ----------
const TIPI=[['tecnico','Errori tecnici del programma'],['dati','Dati mancanti o decisioni in attesa'],['regole','Errori bloccanti nei turni'],
 ['personale','Coperture insufficienti: servono persone o turni da spostare'],['preferenze','Preferenze ed equità non rispettate'],['avvisi','Avvisi non bloccanti']];
const TIPO_LABEL=Object.fromEntries(TIPI);
// famiglia: [tipo, codici, problema(n), perché, dove, cosa fare, come verificare, dipende dai turni]
const FAM={
 copertura:['personale',['PRESIDIO_MINIMO','REPARTO_MINIMO','CASSA_MINIMA','TARGET_REPARTO_HARD','TARGET_CURVA_HARD','FUORI_ORARIO_MINIMO'],n=>`${n} ${n===1?'fascia':'fasce'} con meno persone del minimo richiesto`,
  'In queste fasce sono in turno meno persone di quelle richieste dalle regole del presidio (negozio, reparto o cassa).',
  'Pianificazione turni, nel giorno indicato (vista giorno con la copertura per fascia).',
  'Allunga o sposta un turno sulla fascia scoperta. Se nessuno è disponibile apri «Prepara la settimana»: dice se il personale non basta e permette di assegnare una copertura, cambiare il minimo solo per questa settimana o prenderne atto.',
  'La fascia sparisce da questo elenco e nella vista giorno la copertura diventa verde.',true],
 reparto_vuoto:['personale',['REPARTO_VUOTO'],n=>`${n} ${n===1?'reparto resta':'reparti restano'} senza nessuno per qualche ora`,
  'I minimi dei reparti sono spenti: il calcolo segue la curva degli ingressi ma non controlla che in ogni reparto ci sia qualcuno.',
  'Verifica e pubblica, «Come sono distribuite le persone»; Reparti e regole di reparto.',
  'Accendi i minimi dei reparti da «Prepara la settimana» e ricalcola, oppure sposta un turno sulla fascia vuota. Se per quel reparto va bene così, togli le persone dalle sue fasce.',
  'La riga sparisce quando nelle fasce del reparto c’è sempre qualcuno.',true],
 copertura_ridotta:['personale',['REPARTO_COPERTURA_RIDOTTA','REPARTO_SOTTO_MINIMO_ACCETTATO'],n=>`${n} ${n===1?'reparto':'reparti'} sotto la copertura minima accettata`,
  'Per questi reparti hai accettato una copertura ridotta (es. 80% delle ore del minimo nella settimana), ma l’orario ne copre meno.',
  'Pianificazione turni; Reparti e regole di reparto (copertura accettata e fasce di presidio).',
  'Sposta o allunga turni verso il reparto finché la percentuale torna sopra la soglia, oppure abbassa la soglia o le fasce del reparto.',
  'Il reparto sparisce da questo elenco.',true],
 chiavi:['personale',['CHIAVI_APERTURA','CHIAVI_CHIUSURA'],n=>`${n} ${n===1?'apertura o chiusura':'aperture o chiusure'} senza una persona con le chiavi`,
  'All’apertura o alla chiusura non è in turno nessuna persona abilitata alle chiavi.',
  'Pianificazione turni del giorno indicato; abilitazioni in Dipendenti e contratti (scheda della persona).',
  'Metti in turno all’apertura/chiusura una persona con le chiavi, oppure abilita alle chiavi un’altra persona nella sua scheda.',
  'La riga sparisce e nella vista giorno l’apertura/chiusura risulta coperta.',true],
 ore:['regole',['ORE_CONTRATTUALI','ORE_CASSA_MAX'],n=>`${n} ${n===1?'persona':'persone'} con ore della settimana diverse dal dovuto`,
  'Le ore pianificate sono diverse dalle ore di contratto (al netto di ferie e assenze) oltre la tolleranza, o superano il massimo di ore in cassa.',
  'Pianificazione turni (settimana) e, se il contratto è sbagliato, Dipendenti e contratti.',
  'Aggiungi o togli ore ai turni della persona; se le ore dovute sono sbagliate correggi il contratto o le assenze.',
  'Nella griglia della settimana la colonna delle ore torna in pari con il dovuto.',true],
 orari:['regole',['ORARIO_INVALIDO','FASCIA_INCOMPLETA','FASCE_SOVRAPPOSTE','RIGA_DUPLICATA','FUORI_APERTURA','TURNO_GIORNO_CHIUSO','SEGMENTO_OLTRE_6H','TURNO_TROPPO_CORTO','TURNO_TROPPO_LUNGO'],n=>`${n} ${n===1?'turno scritto':'turni scritti'} in modo non valido o fuori dalle regole`,
  'Un orario è incompleto, sovrapposto, fuori dall’apertura del negozio o non rispetta la durata minima/massima del turno.',
  'Pianificazione turni, nel giorno e per la persona indicati.',
  'Correggi l’orario della cella (inizio e fine di ogni fascia) oppure svuotala.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 spezzati:['regole',['SPEZZATO_SOTTO_6H','PARTE_SPEZZATO_CORTA','PAUSA_SPEZZATO_CORTA','PAUSA_SPEZZATO_LUNGA','TROPPI_SPEZZATI','SPEZZATO_FUORI_TIPOLOGIA','PAUSA_FUORI_REGOLA','TROPPI_SPEZZATI_TIPOLOGIA'],n=>`${n} ${n===1?'turno spezzato':'turni spezzati'} fuori dalle regole`,
  'Il turno spezzato non rispetta le regole: pausa troppo corta o lunga, parte troppo breve, fuori dalle tipologie di spezzato o dalle regole di pausa, o troppi spezzati nella settimana.',
  'Pianificazione turni; le regole sono in Regole e presidi › Turni spezzati.',
  'Unisci le due parti in un turno continuo o correggi la pausa.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 riposi:['regole',['RIPOSO_11H','RIPOSI_MINIMI','GIORNI_CONSECUTIVI','DOMENICHE_RIPOSO_MESE'],n=>`${n} ${n===1?'caso':'casi'} di riposi non rispettati`,
  'Il riposo tra due turni è più corto di quello scritto in Regole, oppure la persona lavora troppi giorni (riposi minimi, giorni consecutivi, domeniche di riposo nel mese).',
  'Pianificazione turni della persona indicata.',
  'Sposta l’orario o metti un giorno di riposo («R»).',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 reparti:['regole',['COMPETENZA_REPARTO','FALLBACK_REPARTO_HARD','FASCIA_REPARTO_FUORI_TURNO','COPERTURA_NON_CONFERMATA','PRESIDIO_MASSIMO'],n=>`${n} ${n===1?'assegnazione':'assegnazioni'} di reparto non ammesse`,
  'Una persona è assegnata a un reparto per cui non è abilitata, fuori dal proprio turno, o la presenza supera il massimo previsto.',
  'Pianificazione turni (vista giorno); abilitazioni in Dipendenti e contratti.',
  'Assegna la fascia a una persona abilitata, oppure abilita la persona al reparto nella sua scheda.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 assenze:['regole',['ASSENZA_VIOLATA','INDISPONIBILITA_ORARIA','FUORI_CONTRATTO','DA_EVITARE'],n=>`${n} ${n===1?'turno sovrapposto':'turni sovrapposti'} a ferie, indisponibilità o giorni fuori contratto`,
  'La persona ha un turno in un giorno o in un orario in cui è assente o indisponibile, oppure prima dell’assunzione o dopo la fine del contratto.',
  'Pianificazione turni del giorno indicato; le assenze sono in Ferie e assenze, le date del contratto nella scheda della persona.',
  'Togli il turno, oppure correggi l’assenza o la data del contratto se è sbagliata.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 personali:['preferenze',['GIORNO_OFF_FISSO','WEEKEND_NON_DISPONIBILE'],n=>`${n} ${n===1?'turno contrario':'turni contrari'} ai vincoli personali`,
  'La persona ha un turno in un giorno di riposo fisso o nel fine settimana in cui ha dichiarato di non essere disponibile.',
  'Pianificazione turni; i vincoli sono nella scheda della persona.',
  'Sposta il turno su un altro giorno o aggiorna il vincolo nella scheda.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 cambi:['regole',['CAMBI_REPARTO'],n=>`${n} ${n===1?'giornata con troppi cambi':'giornate con troppi cambi'} di reparto`,
  'Nella giornata la persona passa da un reparto all’altro più volte del massimo impostato in Regole e presidi › Cambi di reparto.',
  'Pianificazione turni › Reparti e attività del giorno indicato.',
  'Lascia la persona nello stesso reparto finché serve, oppure ricalcola: il motore riduce i cambi da solo.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 tipologie:['regole',['TIPOLOGIA_OLTRE_MASSIMO','TIPOLOGIA_NON_VERIFICABILE'],n=>`${n} ${n===1?'persona':'persone'} oltre il massimo di chiusure, aperture, mattine o pomeriggi`,
  'Nella settimana la persona fa più chiusure, aperture, mattine o pomeriggi del massimo impostato (regola generale o scheda della persona).',
  'Pianificazione turni della persona; il massimo è in Regole e presidi › Spezzati e tipologie o nella scheda della persona.',
  'Scambia un turno con un collega (es. una chiusura con un’apertura) oppure alza il massimo.',
  'La riga sparisce da questo elenco dopo la modifica.',false],
 equita:['preferenze',['EQUITA_SABATI','EQUITA_DOMENICHE','EQUITA_CHIUSURE','EQUITA_SPEZZATI'],n=>`${n} ${n===1?'squilibrio':'squilibri'} di equità tra le persone`,
  'Sommando lo storico e questa settimana, alcune persone fanno molti più sabati, domeniche, chiusure o spezzati di altre.',
  'Pianificazione turni; lo storico è in Report e resoconto.',
  'Scambia sabati, domeniche o chiusure tra le persone indicate.',
  'La riga sparisce da questo elenco dopo la modifica.',true],
 attesa:['dati',['RICHIESTE_IN_ATTESA','CALENDARIO_IN_ATTESA','CAMBI_TURNO_IN_ATTESA'],n=>`${n} ${n===1?'richiesta':'richieste'} ancora da decidere`,
  'Ci sono richieste (permessi, eventi di calendario, cambi turno) né approvate né rifiutate: il programma non sa se la persona è disponibile.',
  'Ferie e assenze.',
  'Approva o rifiuta ogni richiesta in attesa.',
  'La riga sparisce da questo elenco dopo la decisione.',false],
 anagrafica:['dati',['MATRICOLA_MANCANTE'],n=>`${n} ${n===1?'dipendente':'dipendenti'} senza matricola Zucchetti`,
  'Senza matricola l’esportazione per Zucchetti non può attribuire le ore alla persona.',
  'Dipendenti e contratti, scheda della persona, campo «Matricola».',
  'Inserisci la matricola Zucchetti di ogni persona indicata.',
  'La riga sparisce da questo elenco quando tutte le matricole sono presenti.',false],
 // RC (consolidamento 12/12): avvisi nuovi del controllo dell'orario
 ore_granularita:['dati',['ORE_CONTRATTUALI_GRANULARITA'],n=>`${n} ${n===1?'contratto':'contratti'} con ore non pianificabili a quarti d’ora`,
  'Le ore di contratto non sono un multiplo di 15 minuti (es. 20,1 h): i turni si scrivono a quarti d’ora, quindi resta sempre un piccolo resto. Il programma lo mostra invece di nasconderlo.',
  'Dipendenti e contratti (ore settimanali della persona).','Controlla le ore di contratto: di solito sono a quarti d’ora (20, 20,25, 37,5).','L’avviso sparisce quando le ore di contratto sono a quarti d’ora.',false],
 storico:['dati',['STORICO_DOMENICHE_INCERTO'],n=>`${n} ${n===1?'persona':'persone'} con domeniche passate lette con il contratto attuale`,
  'Alcune settimane già confermate del mese sono state salvate prima della fotografia del contratto: per quelle settimane il programma usa il contratto di oggi e non può sapere se allora la domenica era libera per contratto.',
  'Pianificazione turni delle settimane indicate; Dipendenti e contratti.','Controlla le domeniche del mese della persona: se una era libera per contratto, non è un riposo scelto.','Dalle prossime settimane validate la fotografia c’è e l’avviso non compare più.',false],
 // EV-05…EV-10: attività operative
 attivita:['personale',['ATTIVITA_PERSONE_MANCANTI','ATTIVITA_ORE_MANCANTI','ATTIVITA_OBBLIGATORIO_ASSENTE','ATTIVITA_RESPONSABILE_MANCANTE'],n=>`${n} ${n===1?'attività':'attività'} senza le persone o le ore richieste`,
  'Un’attività operativa (es. scarico, visual) ha meno persone, ore o responsabili di quelli richiesti, oppure una persona obbligatoria è assente.',
  'Pianificazione turni, modalità «Organizzazione» del giorno indicato; Lavori della settimana / Catalogo attività.','Assegna l’attività a una persona abilitata (il programma propone i sostituti) oppure cambia la richiesta dell’attività. Il programma non sostituisce da solo una persona obbligatoria.','La riga sparisce quando l’attività ha le persone e le ore richieste.',true],
 attivita_dati:['regole',['ATTIVITA_FUORI_TURNO','ATTIVITA_SOVRAPPOSTE','ATTIVITA_NON_ABILITATO','ATTIVITA_PERSONA_ESCLUSA','ATTIVITA_SCONOSCIUTA','ATTIVITA_PERSONE_ECCEDENTI','ATTIVITA_BLOCCO_CORTO'],n=>`${n} ${n===1?'assegnazione':'assegnazioni'} di attività da correggere`,
  'Un’attività è assegnata fuori dal turno, a chi non è abilitato o escluso, a due attività insieme, oppure a un’attività non più in anagrafica.',
  'Pianificazione turni, modalità «Organizzazione».','Correggi l’orario dell’attività o la persona.','La riga sparisce dopo la correzione.',true],
 settimana:['dati',['SETTIMANA_MANCANTE'],()=>'Settimana non scelta',
  'Il programma non sa quale settimana stai preparando.','Barra in alto, «Settimane».','Scegli la settimana.','La settimana compare nella barra in alto.',false],
 tecnico:['tecnico',['CONTROLLO'],()=>'Il controllo dell’orario non è riuscito',
  'Un errore interno ha impedito il controllo: l’esito non è affidabile.','Nessuna correzione dei dati: è un problema del programma.',
  'Salva, chiudi e riapri il programma. Se si ripete, conserva un backup e segnala il messaggio indicato.','Dopo la riapertura questa riga non compare più.',false],
 altro:['regole',[],n=>`${n} ${n===1?'altra criticità':'altre criticità'}`,'Regola del controllo dell’orario non rispettata.','Vedi la riga.','Apri la riga e correggi il dato indicato.','La riga sparisce da questo elenco dopo la modifica.',false]};
// P1-1 (D-323): conseguenze se la criticità resta, per famiglia (oltre al blocco di validazione).
const CONSEG={copertura:'In quelle fasce il negozio o il reparto resta con meno persone del minimo che hai impostato.',
 reparto_vuoto:'Nessun blocco: in quelle ore i clienti del reparto non trovano nessuno.',
 copertura_ridotta:'Il reparto resta sotto la quota di ore che hai accettato per la settimana.',
 chiavi:'Il negozio non può aprire o chiudere senza una persona con le chiavi.',
 ore_granularita:'Nessun blocco: la differenza resta visibile nelle ore della persona.',
 attivita:'L’attività non si svolge come previsto (es. merce non scaricata) oppure qualcuno la fa senza essere conteggiato.',
 attivita_dati:'Le ore della persona e il presidio non tornano con l’attività assegnata.',
 storico:'Nessun blocco: il conteggio delle domeniche di riposo del mese può essere impreciso per quella persona.',
 ore:'Le ore pagate o il monte ore della persona non tornano con il contratto; l’esportazione Zucchetti riporterebbe ore sbagliate.',
 orari:'Il turno non si può esportare né stampare correttamente.',
 spezzati:'La persona fa un turno che le regole del negozio non ammettono.',
 riposi:'Riposo di legge o di contratto non rispettato: rischio di contestazione.',
 reparti:'La persona copre un reparto per cui non è abilitata o fuori dal suo turno.',
 assenze:'La persona risulta in turno mentre è assente: il turno non è reale.',
 personali:'Non rispetti un vincolo personale dichiarato dalla persona.',
 cambi:'La stessa persona cambia reparto troppe volte nella giornata e rende meno.',
 tipologie:'La stessa persona fa più chiusure, aperture, mattine o pomeriggi di quanto hai stabilito.',
 equita:'Le stesse persone continuano a fare più sabati, domeniche o chiusure delle altre.',
 attesa:'Il programma non sa se la persona sarà disponibile: l’orario potrebbe cambiare dopo la decisione.',
 anagrafica:'Le ore di queste persone non si possono esportare per Zucchetti.',
 settimana:'Nessun controllo è possibile.',tecnico:'L’esito del controllo non è affidabile.',altro:'La regola indicata resta non rispettata.'};
const bloccaTxt=g=>g.blocking?(g.blocking===g.items.length?'Sì':`Sì, ${g.blocking} casi su ${g.items.length}`)+': finché non è corretto la settimana non si può validare né pubblicare, e non si esporta per Zucchetti.'
 :'No: puoi validare e pubblicare. Resta segnalato.';
/** Messaggio del blocco di validazione/pubblicazione: per gruppo, con perché, esempio, cosa fare e dove. */
function blockMessage(errors,title){const gs=groups((errors||[]).map(x=>({...x,sev:'blocca'})));const n=(errors||[]).length;
 return `⛔ ${title}: ${n} ${n===1?'criticità bloccante':'criticità bloccanti'}${gs.length>1?` in ${gs.length} gruppi`:''}. La settimana resta com’era: nessun dato è stato modificato.\n\n`+
  gs.slice(0,8).map((g,i)=>`${i+1}. ${g.titolo}\n   Perché: ${g.perche}\n   Esempio: ${g.items[0].message}${g.items.length>1?` (e altri ${g.items.length-1})`:''}\n   Cosa fare: ${g.cosa}\n   Dove: ${g.dove}`).join('\n\n')+
  (gs.length>8?`\n\n… e altri ${gs.length-8} gruppi.`:'')+'\n\nApri «Verifica e pubblica»: ogni gruppo ha il pulsante «Correggi» e il controllo si ripete da solo dopo ogni modifica.';}
const FAM_OF={};for(const [k,f] of Object.entries(FAM))for(const c of f[1])FAM_OF[c]=k;
const famOf=code=>FAM_OF[code]||'altro';
const TARGET_EXTRA={copertura:{label:'Apri Prepara la settimana',fn:'gopvPrepare94',args:[]}};

/** Raggruppa le criticità (già con sev e go da GOPVHome) per tipo e famiglia. pending=true: solo quelle «in attesa». */
function groups(issues){const by=new Map();
 for(const x of issues||[]){const fam=famOf(x.code),f=FAM[fam];const tipo=x.sev==='avviso'?'avvisi':f[0];const k=tipo+'|'+fam;
  if(!by.has(k))by.set(k,{tipo,tipoLabel:TIPO_LABEL[tipo],fam,items:[],blocking:0,turni:f[7]});const g=by.get(k);g.items.push(x);if(x.sev==='blocca')g.blocking++;}
 const order=TIPI.map(t=>t[0]);
 return [...by.values()].map(g=>{const f=FAM[g.fam];return {...g,titolo:f[2](g.items.length),perche:f[3],dove:f[4],cosa:f[5],verifica:f[6],go:g.items[0].go||null,extra:TARGET_EXTRA[g.fam]||null};})
  .sort((a,b)=>order.indexOf(a.tipo)-order.indexOf(b.tipo)||b.items.length-a.items.length);}

/** Fase della settimana selezionata (modello completo della Home). */
let pcache={m:null,sig:null,r:null};
function phase(D,m,opt={}){D=D||state();let prep=null;if(opt.prep){try{prep=root.GOPV94Prepare?.gate?.()||null;}catch(_){prep=null;}}m=m||(root.GOPVHome?root.GOPVHome.current(D):{issues:[],rows:0,blocking:0});const w=D?.week_start||'';
 // Cache: il modello della Home è già memorizzato per stato dei dati; qui si aggiungono decisioni e importazione Colab.
 const sig=JSON.stringify([prep,w,statusOf(D,w),...DEC_KEYS.map(k=>(D?.[k]||{})[w]||[]),(D?.riposi_v94||{})[w]||{},D?.last_solver_import_v70?.week_start||'']);
 if(pcache.m===m&&pcache.sig===sig&&pcache.r)return pcache.r;
 const r=phaseCalc(D,m,w,prep);pcache={m,sig,r};return r;}
function phaseCalc(D,m,w,prep){
 const st=statusOf(D,w),issues=m.issues||[];
 const sched=issues.filter(x=>FAM[famOf(x.code)][7]);// controlli che dipendono dai turni
 const todo=[{k:'negozio',a:'Configura il negozio',t:'Negozio configurato (nome, codice, direttore)',ok:!!m.shop,fn:'v68ShowPeople',args:['db']},
  {k:'persone',a:'Inserisci i dipendenti',t:'Dipendenti inseriti',ok:(m.headcount||0)>0,fn:'v68ShowPeople',args:['db']},
  {k:'ricavi',a:'Inserisci i ricavi budget',t:'Ricavi budget della settimana',ok:(m.sales||0)>0,fn:'v68ShowDemand',args:['prod']}];
 const pendingReq=issues.filter(x=>famOf(x.code)==='attesa').length;
 todo.push({k:'richieste',a:'Decidi le richieste in attesa',t:'Richieste di ferie, permessi e cambi turno decise',ok:!pendingReq,fn:'v68ShowPeople',args:['ferie']});
 // L'analisi di «Prepara la settimana» crea in memoria il file per Colab e inizializza alcune chiavi della settimana:
 // solo quando una schermata visibile la chiede (Home, Verifica e pubblica), mai dai controlli periodici (barra, menu).
 if(prep)todo.push({k:'prepara',a:prep.t||'Apri Prepara la settimana',t:prep.go?'Controllo prima del calcolo superato':'Controllo prima del calcolo: '+(prep.text||prep.stato),ok:(m.headcount||0)>0&&prep.go,fn:'gopvPrepare94',args:[]});
 todo.push({k:'orario',a:'Genera l’orario',t:'Orario generato (o completato a mano)',ok:false,fn:'v68ShowFinal',args:['colab']});
 const started=(m.rows||0)>0||(m.sales||0)>0||decisions(D,w)>0;
 const missing=todo.filter(x=>['negozio','persone','ricavi'].includes(x.k)&&!x.ok);
 let code;
 if(!w)code='A';
 else if(st==='pubblicata')code='G';
 else if(st==='validata')code='F';
 else if(!(m.rows>0))code=!started?'A':missing.length?'C':'B';
 else if(!generated(D,D.entries,w))code='B';
 else code=m.blocking?'E':'D';
 const orario=todo.find(x=>x.k==='orario');orario.ok=code>='D';
 const early=code<'D';// A, B, C: i controlli dei turni sono «in attesa», non errori da correggere
 const shown=early?issues.filter(x=>!FAM[famOf(x.code)][7]):issues;
 const waiting=early?sched:[];
 const blockingShown=shown.filter(x=>x.sev==='blocca').length;
 const P=PHASES[code];
 let next;
 if(!w)next={t:'Scegli la settimana',fn:'gopvWeeksOpen',args:[]};
 else if(code==='A'||code==='C'){const f=missing[0]||todo.find(x=>!x.ok);next={t:f.a,fn:f.fn,args:f.args};}
 else if(code==='B'){const f=todo.find(x=>!x.ok&&x.k!=='orario');next=f?{t:f.a,fn:f.fn,args:f.args}:{t:(m.rows>0?'Completa i turni o genera l’orario':'Genera l’orario'),fn:'v68ShowFinal',args:['colab']};}
 else if(code==='E'){const f=shown.find(x=>x.sev==='blocca');next={t:`Risolvi ${m.blocking} ${m.blocking===1?'criticità bloccante':'criticità bloccanti'}`,fn:f?.go?.fn||'v68ShowFinal',args:f?.go?.args||['controls']};}
 else if(code==='D')next={t:'Controlla e valida la settimana',fn:'v68ShowFinal',args:['controls']};
 else if(code==='F')next={t:'Pubblica ed esporta',fn:'v68ShowFinal',args:['controls']};
 else next={t:'Apri l’orario pubblicato',fn:'gopvShowWeek',args:[]};
 // RS-01: settimana validata/pubblicata che OGGI ha criticità bloccanti (dati cambiati dopo, es. ripristino di persone):
 // stato esplicito «da ricontrollare», il documento pubblicato resta com'è.
 const review=(code==='F'||code==='G')&&(m.blocking||0)>0;let PP=P;
 if(review){PP={...P,label:P.short+' · da ricontrollare: dopo la '+(code==='G'?'pubblicazione':'validazione')+' sono cambiati dati da cui dipende il controllo',short:P.short+' · da ricontrollare',tone:'bad',
  text:`Ora ci sono ${m.blocking} ${m.blocking===1?'criticità bloccante':'criticità bloccanti'} (per esempio dopo un ripristino di persone e contratti). La versione pubblicata resta conservata; l’esportazione Zucchetti è bloccata finché la settimana non è di nuovo valida.`};
  const f=shown.find(x=>x.sev==='blocca');next={t:`Ricontrolla: ${m.blocking} ${m.blocking===1?'criticità bloccante':'criticità bloccanti'}`,fn:f?.go?.fn||'v68ShowFinal',args:f?.go?.args||['controls']};}
 return {code,key:code,...PP,review,week:w,status:st,modified:st==='modificata',todo,missing,started,early,shown,waiting,blockingShown,next,groups:groups(shown),waitingGroups:groups(waiting),prep};}

/** Fase «leggera» per l'elenco: le settimane non selezionate non vengono ricalcolate (dati archiviati). */
function lightPhase(D,w){D=D||state();if(w===D?.week_start){try{return phase(D).code;}catch(_){}}
 const st=statusOf(D,w);if(st==='pubblicata')return 'G';if(st==='validata')return 'F';
 const a=(D?.week_archive||{})[w];const entries=a?.entries||{};const rows=Object.values(entries).some(l=>(l||[]).some(r=>hoursOf(r)>0));
 if(rows)return generated(D,entries,w)?'D':'B';
 const sales=(a?.productivity85?.giorni||[]).some(g=>Number(String(g?.ricavi_bdg??0).replace(/\./g,'').replace(',','.'))>0);
 return sales||decisions(D,w)>0?'B':'A';}
const LIGHT_NOTE={D:'orario presente: i controlli si aggiornano quando la apri'};

/** Prima settimana futura (dalla prossima) non ancora validata né pubblicata. */
function proposed(D,t){D=D||state();let w=nextWeek(t);for(let i=0;i<104;i++,w=addWeeks(w,1)){const st=statusOf(D,w);if(st!=='validata'&&st!=='pubblicata')return w;}return nextWeek(t);}
/** Elenco: 4 settimane prima della corrente, 12 dopo, più quelle con dati entro un anno. */
function list(D,t){D=D||state();const cur=currentWeek(t),nxt=nextWeek(t),prop=proposed(D,t),sel=D?.week_start||'';
 const set=new Set();for(let i=-4;i<=12;i++)set.add(addWeeks(cur,i));
 const lo=addWeeks(cur,-52),hi=addWeeks(cur,52);
 for(const w of [...Object.keys(D?.week_archive||{}),...Object.keys(D?.week_status_by_week||{}),sel])if(RX.test(w)&&monday(w)===w&&w>=lo&&w<=hi)set.add(w);
 return [...set].sort().map(w=>{const c=lightPhase(D,w);return {w,label:label(w),num:numLabel(w),phase:c,phaseLabel:PHASES[c].short,tone:PHASES[c].tone,
  note:w!==sel?LIGHT_NOTE[c]||'':'',current:w===cur,next:w===nxt,proposed:w===prop,selected:w===sel,past:w<cur};});}

// ---------- 4. cambio settimana ----------
/** Unica via per cambiare settimana dalla nuova interfaccia: stessa funzione del campo data (onWkChange). */
function go(w){w=monday(w);if(!w)return false;const S=state();if(S&&S.week_start===w){refresh();return true;}
 const inp=document.getElementById('wkstart');if(!inp)return false;inp.value=w;
 // «Prepara la settimana» non è una scheda classica: dopo il cambio (che ridisegna le schede) va riaperta.
 const prep=!!document.getElementById('p-prepara94')?.classList.contains('on');
 if(typeof root.onWkChange==='function')root.onWkChange();else inp.dispatchEvent(new Event('change',{bubbles:true}));
 if(prep)root.GOPV94Prepare?.show?.();refresh();return true;}
function refresh(){try{root.GOPVTop?.sync?.();}catch(_){}try{root.GOPVUI?.rerender?.();}catch(_){}try{root.GOPVHome?.render?.(true);}catch(_){}try{root.GOPVShell?.badges?.();}catch(_){}try{root.GOPV94Prepare?.render?.(false);}catch(_){}}

// Revisione UX 15/12 (D-361): gli stati si mostrano SENZA lettere A–G (id interni invariati in data-phase).
function pillHtml(code,txt){const rv=/da ricontrollare/.test(txt||'');return `<span class="w95-pill t-${rv?'bad':PHASES[code].tone}" data-phase="${code}"${rv?' data-rs01="ricontrollare"':''} title="${esc(rv?txt:PHASES[code].label)}">${esc(txt||PHASES[code].short)}</span>`;}
/** Stato visibile della settimana: come la fase, ma «Modificata dopo la pubblicazione/validazione» se lo stato salvato è «modificata». */
function stateText(D,w,code){const st=statusOf(D,w);if(st!=='modificata'){const r=pcache.r;return r&&r.review&&r.week===w&&r.code===code?r.short:PHASES[code]?.short||'';}
 const pub=!!D?.versioni_settimana_v271?.[w]?.preventivo;return pub?'Modificata dopo la pubblicazione':'Modificata dopo la validazione';}
function pickerHtml(D,t){const items=list(D,t),cur=currentWeek(t),nxt=nextWeek(t),prop=proposed(D,t),sel=D?.week_start||'',iw=isoWeek(sel||cur);
 const sc=(w,l,k)=>`<button type="button" class="ds-btn ${w===sel?'sec':''}" data-w95-go="${w}" data-w95-k="${k}"><b>${esc(l)}</b><small>${esc(label(w))}</small></button>`;
 return `<div class="w95-box" role="dialog" aria-label="Scegli la settimana"><div class="w95-hd"><h2>Scegli la settimana</h2><button type="button" class="ds-btn sec" data-w95-close aria-label="Chiudi">Chiudi</button></div>
 <div class="w95-sc">${sc(cur,'Settimana di oggi','corrente')}${sc(nxt,'Prossima settimana','prossima')}${sc(prop,'Prima da pianificare','proposta')}</div>
 <div class="w95-direct"><label>Dal calendario <input type="date" data-w95-date value="${esc(sel)}" aria-label="Scegli un giorno: si apre la sua settimana"></label>
 <label>Settimana n. <input type="number" min="1" max="53" data-w95-n value="${iw?.week||''}" style="width:4.2em"></label><label>anno <input type="number" min="2000" max="2100" data-w95-y value="${iw?.year||''}" style="width:5.5em"></label>
 <button type="button" class="ds-btn sec" data-w95-num>Vai</button><span class="w95-err" data-w95-err role="alert"></span></div>
 <div class="w95-list" role="listbox">${items.map(x=>`<button type="button" role="option" aria-selected="${x.selected}" class="w95-item${x.selected?' on':''}${x.past?' past':''}" data-w95-go="${x.w}">
  <span class="n">${esc(x.num)}</span><span class="d">${esc(x.label)}</span>${pillHtml(x.phase)}<span class="tags">${x.selected?'<i class="sel">aperta</i>':''}${x.proposed&&!x.selected?'<i class="prop">da pianificare</i>':''}</span>${x.note?`<small>${esc(x.note)}</small>`:''}</button>`).join('')}</div>
 <p class="w95-note">Ogni settimana ha i suoi dati: turni, budget, ingressi, ferie, decisioni e rotazioni non passano da una settimana all’altra. Cambiando settimana quella aperta viene salvata nell’archivio.</p></div>`;}
function open(){const S=state();if(!S||typeof document==='undefined')return null;ensureCss();close();
 const w=document.createElement('div');w.id='gopv-weeks95';w.innerHTML=pickerHtml(S);document.body.append(w);
 const err=w.querySelector('[data-w95-err]');
 w.addEventListener('click',e=>{if(e.target===w)return close();const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-w95-close'))return close();
  if(b.dataset.w95Go){close();go(b.dataset.w95Go);return;}
  if(b.hasAttribute('data-w95-num')){const y=w.querySelector('[data-w95-y]').value,n=w.querySelector('[data-w95-n]').value,x=fromIso(y,n);
   if(!x){err.textContent=`La settimana ${n||'?'} non esiste nell’anno ${y||'?'} (l’anno ${y||'?'} ha ${Number(y)>=2000&&Number(y)<=2100?weeksInYear(Number(y)):'52 o 53'} settimane).`;return;}close();go(x);}});
 w.querySelector('[data-w95-date]').addEventListener('change',e=>{const x=monday(e.target.value);if(x){close();go(x);}});
 w.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 (w.querySelector('.w95-item.on')||w.querySelector('.w95-item'))?.scrollIntoView?.({block:'center'});w.querySelector('.w95-sc button')?.focus();return w;}
function close(){document.getElementById('gopv-weeks95')?.remove();}

/** Blocco criticità raggruppate (usato da Verifica e pubblica e dalla Home). */
function groupsHtml(gs,{go,limit=8,open:openFirst=false}={}){const call=go||((fn,args)=>`data-gopv-go="${esc(JSON.stringify([fn,args||[]]))}"`);
 return gs.map((g,gi)=>`<details class="w95-grp t-${g.tipo}" data-w95-grp="${esc(g.fam)}" data-tipo="${esc(g.tipo)}" ${openFirst&&gi===0?'open':''}><summary>${gi===0||gs[gi-1].tipo!==g.tipo?`<span class="w95-tipo">${esc(g.tipoLabel)}</span>`:''}<b>${esc(g.titolo)}</b>${g.blocking?`<span class="sev blocca">${g.blocking} ${g.blocking===1?'bloccante':'bloccanti'}</span>`:'<span class="sev avviso">non blocca</span>'}</summary>
 <div class="w95-acts">${g.go?`<button type="button" class="ds-btn" ${call(g.go.fn,g.go.args)}>Correggi: ${esc(g.go.label||'apri')}</button>`:''}${g.extra?`<button type="button" class="ds-btn sec" ${call(g.extra.fn,g.extra.args)}>${esc(g.extra.label)}</button>`:''}</div>
 <div class="w95-items">${g.items.slice(0,limit).map(x=>`<div class="w95-it"><span class="sev ${x.sev}">${x.sev==='blocca'?'Bloccante':'Avviso'}</span><span class="t">${esc(x.message)}</span>${x.go?`<button type="button" class="ds-btn sec" ${call(x.go.fn,x.go.args)} title="${esc(x.go.label)}">Correggi</button>`:''}</div>`).join('')}
 ${g.items.length>limit?`<p class="w95-more">Altri ${g.items.length-limit} casi dello stesso tipo: si risolvono allo stesso modo.</p>`:''}</div>
 <details class="w95-why"><summary>Perché succede, dove e cosa modificare</summary><dl class="w95-help"><dt>Problema</dt><dd>${esc(g.titolo)}.</dd><dt>Perché</dt><dd>${esc(g.perche)}</dd><dt>Dati interessati</dt><dd>${esc(g.items.slice(0,3).map(x=>x.message).join(' · '))}${g.items.length>3?` e altri ${g.items.length-3}`:''}</dd><dt>Dove intervenire</dt><dd>${esc(g.dove)}</dd><dt>Cosa modificare</dt><dd>${esc(g.cosa)}</dd><dt>Blocca?</dt><dd>${esc(bloccaTxt(g))}</dd><dt>Se resta così</dt><dd>${esc(CONSEG[g.fam]||CONSEG.altro)}</dd><dt>Come verificare</dt><dd>${esc(g.verifica)} Il controllo si aggiorna da solo dopo ogni modifica.</dd></dl></details></details>`).join('');}
/* UX ciclo 2 (16/12): nel gruppo prima «Correggi» e i casi, poi la spiegazione (chiusa in «Perché succede…»). */
/** UX ciclo 2 (16/12): elenco compatto per la Home. Una riga per tipo di criticità: cosa, quanti, «Correggi» subito visibile;
 *  spiegazione completa e casi singoli in «Dettagli» (stesso contenuto di groupsHtml). */
function rowsHtml(gs,{go,limit=6}={}){const call=go||((fn,args)=>`data-gopv-go="${esc(JSON.stringify([fn,args||[]]))}"`);
 return `<div class="w95-rows">${gs.map(g=>`<div class="w95-row t-${g.tipo}${g.blocking?' blk':''}" data-w95-grp="${esc(g.fam)}">
  <span class="sev ${g.blocking?'blocca':'avviso'}">${g.blocking?`${g.blocking} ${g.blocking===1?'bloccante':'bloccanti'}`:'avviso'}</span>
  <span class="w95-rt"><b>${esc(g.titolo)}</b><small>${esc(g.items.slice(0,2).map(x=>x.message).join(' · '))}${g.items.length>2?` e altri ${g.items.length-2}`:''}</small></span>
  ${g.go?`<button type="button" class="ds-btn" ${call(g.go.fn,g.go.args)}>Correggi: ${esc(g.go.label||'apri')}</button>`:''}
  <details class="w95-rd"><summary>Dettagli</summary><dl class="w95-help"><dt>Perché</dt><dd>${esc(g.perche)}</dd><dt>Cosa modificare</dt><dd>${esc(g.cosa)}</dd><dt>Se resta così</dt><dd>${esc(CONSEG[g.fam]||CONSEG.altro)}</dd></dl>
  <div class="w95-items">${g.items.slice(0,limit).map(x=>`<div class="w95-it"><span class="sev ${x.sev}">${x.sev==='blocca'?'Bloccante':'Avviso'}</span><span class="t">${esc(x.message)}</span>${x.go?`<button type="button" class="ds-btn sec" ${call(x.go.fn,x.go.args)} title="${esc(x.go.label)}">Correggi</button>`:''}</div>`).join('')}${g.items.length>limit?`<p class="w95-more">Altri ${g.items.length-limit} casi dello stesso tipo.</p>`:''}</div></details></div>`).join('')}</div>`;}
function todoHtml(ph,{go,main}={}){const call=go||((fn,args)=>`data-gopv-go="${esc(JSON.stringify([fn,args||[]]))}"`);
 // main: l'azione principale sta già in testata, la sua voce nell'elenco non ripete il pulsante
 const mk=main?ph.todo.find(x=>!x.ok&&x.a===ph.next?.t)?.k:null;
 return `<ol class="w95-todo">${ph.todo.map(x=>`<li class="${x.ok?'ok':''}" data-todo="${x.k}"><span class="ck" aria-hidden="true">${x.ok?'✓':'○'}</span><span class="t">${esc(x.t)}${x.note&&!x.ok?` <small>(${esc(x.note)})</small>`:''}</span>${x.ok?'':x.k===mk?'<span class="w95-now">adesso</span>':`<button type="button" class="ds-btn sec" ${call(x.fn,x.args)}>Apri</button>`}</li>`).join('')}</ol>`;}
function waitingHtml(ph){if(!ph.waiting.length)return '';const n=ph.waiting.length;
 return `<details class="w95-wait" data-w95-wait><summary>${n} ${n===1?'controllo dell’orario in attesa':'controlli dell’orario in attesa'} (coperture, chiavi, ore) — non sono errori da correggere ora</summary>
 <p>Con la settimana ${ph.code==='A'?'vuota':'non ancora generata'} questi controlli segnalano solo che mancano i turni. Diventano criticità vere quando l’orario è generato o completo. Riepilogo: ${ph.waitingGroups.map(g=>esc(g.titolo)).join(' · ')}.</p></details>`;}
function bannerHtml(ph){return `<div class="w95-phase t-${ph.tone}" data-phase="${ph.code}"><div><b>${esc(ph.label)}</b>${ph.modified?' <small>(modificata dopo la validazione: va validata di nuovo)</small>':''}<p>${esc(ph.text)}</p></div></div>`;}
/** Revisione UX 15/12: la sequenza A–G non si mostra più (il percorso è la barra a 4 fasi Prepara/Pianifica/Controlla/Pubblica
 *  di flusso100.js, in cima alla pagina). Resta la funzione per compatibilità. */
function stepsHtml(){return '';}

let css=false;function ensureCss(){if(css||typeof document==='undefined')return;css=true;if(document.querySelector('link[href="weeks95.css"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href='weeks95.css';document.head.append(l);}

const api={monday,addWeeks,today,currentWeek,nextWeek,isoWeek,weeksInYear,fromIso,label,numLabel,PHASES,TIPI,FAM,CONSEG,famOf,groups,blockMessage,phase,lightPhase,proposed,list,go,open,close,refresh,
 pillHtml,stateText,groupsHtml,rowsHtml,todoHtml,waitingHtml,bannerHtml,stepsHtml,generated,decisions};
root.GOPVWeeks=api;
root.gopvWeeksOpen=open;
root.gopvWeeksGo=go;
root.gopvPrepare94=()=>root.GOPV94Prepare?.show?.();
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
