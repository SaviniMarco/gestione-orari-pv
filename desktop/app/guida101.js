/* Guida del programma (verifica esterna 18/12, V18-01/V18-02): riscritta da zero sui nomi attuali di menu e pagine.
 * Sostituisce la vecchia «guida completa» v60 (Informazioni) e la guida rapida F1 con nomi superati.
 * - F1 o «Guida» in ogni pagina: guida della pagina aperta (a cosa serve, cosa compilare, come vengono usati i dati,
 *   esempio, passaggio successivo) + collegamento alla guida completa.
 * - Altro › Aiuto › Informazioni: guida completa (primo avvio da zero, tutte le pagine, domande frequenti) con la versione vera.
 * Solo testo: nessun dato viene letto o modificato.
 */
(function(root){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Chiave = voce del menu (data-nav) o pagina senza voce (prepara). Testi in HTML semplice.
const PAGES={
 home:{t:'Home',area:'',scopo:'Mostra in un colpo d’occhio la settimana scelta: a che punto è, cosa manca, come sono coperti i sette giorni e i numeri principali (persone, ore, assenze, produttività, ricavi).',
  compila:'Niente: è una pagina di sola lettura. Il pulsante in alto a destra è la prossima cosa da fare, scelta dal programma.',
  dati:'Le voci di «Cosa manca» vengono dalle altre pagine. Finché l’orario non è generato, i controlli dei turni restano «in attesa»: non sono errori.',
  esempio:'Settimana nuova con i dipendenti già inseriti: «Cosa manca» chiede i ricavi budget e la generazione dell’orario; il pulsante in alto porta alla pagina giusta.',
  dopo:'Segui il pulsante in alto oppure i cinque passi in alto, da sinistra a destra.'},
 db:{t:'Dipendenti',area:'La base',scopo:'Anagrafica delle persone: contratto, ore settimanali, reparto, competenze, chiavi, disponibilità e limiti personali.',
  compila:'Per ogni persona: nome, ore settimanali di contratto, reparto, chiavi di apertura e chiusura, competenze (per esempio cassa). Per chi ha un orario fisso compila almeno il turno A nella sezione «Turni standard A/B/C» della scheda. Molte persone insieme: «Excel e reparti» oppure «Excel unico del negozio».',
  dati:'Ore di contratto, disponibilità e competenze sono i vincoli che il calcolo dell’orario rispetta sempre. Le ore dovute della settimana sono le ore di contratto meno le assenze.',
  esempio:'Part time 24 h, reparto CASSA, chiavi di chiusura: il calcolo le assegna 24 h in turni della durata ammessa e può farle chiudere il negozio.',
  dopo:'Ferie e assenze della settimana, poi Reparti per i minimi dei reparti.'},
 ferie:{t:'Ferie e assenze',area:'La settimana',scopo:'Ferie, malattie, permessi e richieste dei dipendenti, con il calendario del mese.',
  compila:'«Nuova assenza» per registrarne una (anche solo alcune ore: «Permesso a ore» o «Ferie a ore»); «Richieste e strumenti» per approvare o respingere le richieste in attesa.',
  dati:'Le assenze approvate tolgono la persona dai giorni indicati e riducono le ore dovute. Una giornata vale le ore di contratto divise per i giorni di lavoro; una settimana intera vale il contratto. Giorni chiusi, richieste in attesa e indisponibilità contano zero ore. Le richieste in attesa vanno decise prima di generare l’orario.',
  esempio:'Ferie mercoledì e giovedì per una persona a 40 h: nella settimana le ore dovute scendono e il calcolo non la mette in turno quei due giorni.',
  dopo:'Budget e ingressi o Crea l’orario.'},
 reparti:{t:'Reparti',area:'La base',scopo:'I reparti del negozio: quante persone servono in ogni reparto e quando, chi ci lavora e come li tratta il calcolo.',
  compila:'Una riga per reparto, valida tutti i giorni: quando, il Minimo (le persone che servono sempre) e il Vorrei (quante ne vorresti quando le ore bastano), ognuno con la sua regola: fisso, può scendere al 90%, 80%… oppure se possibile. In alto scegli se quello che cambi vale «Sempre» o «Solo questa settimana»; se cambi «Sempre» e la settimana aperta ha numeri suoi, il programma chiede se cambiare anche quella. «Giorno diverso» aggiunge una riga per il sabato, la domenica, un altro giorno o i festivi: usalo solo dove i numeri cambiano; «togli» lo riporta uguale agli altri. «+ fascia» divide la giornata. «Altro» apre il resto del reparto: nome, chi ci lavora, peso sulla curva, grafico della settimana, come la tratta Colab, se le ore bastano, archivia ed elimina. In fondo «Altro per tutti i reparti»: minimi accesi o spenti e «Zone seguite insieme», cioè quando una persona sola può seguire due reparti.',
  dati:'I minimi fissi vengono prima di budget e ingressi. Se non possono stare tutti insieme, il calcolo ne copre il più possibile, tiene sempre la cassa e ti dice dove manca qualcuno. Con una percentuale, nella settimana almeno quella parte delle ore della fascia è coperta. Il «vorrei» divide tra i reparti le persone oltre i minimi. «Le ore bastano?» confronta i minimi con le ore che le persone possono dare.',
  esempio:'CASSA tutti i giorni dall’apertura alla chiusura almeno 2 persone, obbligatorio: il calcolo non lascia mai la cassa con meno di 2.',
  dopo:'Crea l’orario.'},
 prod:{t:'Budget e ingressi',area:'La base',scopo:'Ricavi budget, FTE a budget, ingressi e obiettivi della settimana; consuntivo a settimana chiusa.',
  compila:'Ricavi budget per giorno (o dal Calendario annuale), FTE a budget, ingressi previsti. Le schede: Settimana, Ingressi e obiettivi, Obiettivi giornalieri, Archivio annuale ed Excel.',
  dati:'Produttività budget = ricavi budget ÷ ore disponibili. Produttività pianificata = ricavi budget ÷ ore pianificate: finché l’orario non è completo si vede il valore a orario completo (ricavi budget ÷ ore dovute), indicato come provvisorio con la percentuale delle ore già pianificate. Gli ingressi determinano gli obiettivi di presidio per fascia.',
  esempio:'230.658 € di budget e 941 h dovute: a orario completo la produttività sarà circa 245 €/h. Il valore sulle sole ore già scritte è nel suggerimento e non è significativo finché mancano turni.',
  dopo:'Lavori ricorrenti e Calendario annuale, poi Crea l’orario.'},
 att:{t:'Lavori ricorrenti',area:'La base',scopo:'Si imposta una volta: le attività che richiedono persone a orari precisi (scarico merce, riassortimento, ordini web, inventari) e quando si ripetono.',
  compila:'Per ogni attività: cosa, quante persone, quando, chi la può fare (Tutti, Un reparto o Scelgo io) ed eventualmente chi deve farla per forza. «Tutti» vale anche per chi verrà assunto; per togliere qualcuno lo escludi. Senza nessuna scelta l’attività resta «da completare». Il resto (colore, priorità, presidio, blocchi) è in «Opzioni avanzate», già impostato.',
  dati:'Il calcolo assegna le attività solo alle persone indicate negli orari previsti. Il programma della settimana e il bilancio delle ore sono in Assenze e lavori.',
  esempio:'Scarico lunedì e giovedì 07:30–09:30 con 2 persone: 8 ore-persona nella settimana, assegnate solo a chi è abilitato allo scarico.',
  dopo:'Assenze e lavori.'},
 lavori:{t:'Assenze e lavori',area:'La settimana',scopo:'Passo 2: chi manca e il programma dei lavori della settimana aperta: quali attività, in che giorno e a che ora, quante persone e chi le fa.',
  compila:'Controlla la griglia giorni × lavori. «annulla» toglie il lavoro solo in quella data; «+ Lavoro solo per questa settimana» aggiunge un lavoro una tantum; «Scegli chi lo fa» apre il catalogo sull’attività.',
  dati:'I lavori che si ripetono arrivano da Lavori ricorrenti. Chi fa un lavoro non conta nel presidio vendita (salvo diversa scelta). Il bilancio in fondo mostra quante ore restano alla vendita.',
  esempio:'Inventario calzature solo mercoledì 14:00–17:00 con 2 persone: lo aggiungi qui, scegli le due persone e Colab lo pianifica in quella fascia.',
  dopo:'Ore e copertura.'},
 cal330:{t:'Calendario annuale',area:'Archivio',scopo:'Dati dell’anno in un solo posto: orari di apertura, chiusure e festività con il trattamento delle ore, budget ricavi, ingressi e Money Time, presidio generale.',
  compila:'Valori generali e, dove serve, eccezioni per periodo, settimana o giorno. Per ogni festività chiusa e per ogni giorno chiuso scegli come contano le ore: scala a tutti (predefinito per le festività), riposo per tutti o riposo solo per chi ha il flag. «Copia sul …» porta i dati sull’anno successivo.',
  dati:'Vale la regola più specifica: giorno, poi settimana, poi periodo, poi valore generale. Le settimane già consolidate non cambiano.',
  esempio:'Dicembre con apertura domenicale 10–20 solo dal 6 al 24: si inserisce un periodo, le altre domeniche restano chiuse.',
  dopo:'Crea l’orario.'},
 planning:{t:'Pianificazione turni',area:'La settimana',scopo:'La griglia dell’orario: una riga per persona, una colonna per giorno, con ore, presidio e criticità.',
  compila:'Per vedere i nomi di chi è in ogni reparto apri un giorno e scegli «Chi fa cosa»; l’asterisco segna chi segue anche un’altra zona. Clicca una cella e scrivi l’orario (9-13 15-20), oppure ferie, mal, perm, R per riposo o il codice turno A/B/C. Invio conferma, Tab passa al giorno dopo, Esc annulla, Canc svuota. «Cancella orario…» toglie l’orario di Colab (torna com’era prima), solo i turni calcolati oppure tutta la settimana: vedi prima cosa succede e poi puoi annullare. Viste: Settimana o Giorno; Orario, Reparti e attività, Copertura; presidio Generale o Per reparto.',
  dati:'Ogni modifica viene salvata e ricontrollata subito (ore, riposi, presidio, chiavi). Sotto la griglia una riga mostra prima e dopo di ogni turno cambiato, con Annulla. Se un turno diventa malattia o ferie si apre la Sostituzione: propone chi chiamare, quale attività spostare, chi della direzione può coprire o a chi spostare il riposo senza cambiare il resto dell’orario. Ctrl+Z annulla.',
  esempio:'Malattia di una persona giovedì: scrivi «mal» nella cella, scegli una delle proposte di sostituzione e premi Applica.',
  dopo:'Verifica e pubblica.'},
 colab:{t:'Calcolo e risultato di Colab',area:'La settimana',scopo:'Calcola l’orario della settimana rispettando tutte le regole. Il calcolo avviene su Google Colab (serve internet e un account Google); il programma prepara il file e importa il risultato.',
  compila:'Tre passi: «Crea il file per Colab», «Apri Google Colab» ed esegui il calcolo con il file, poi «Importa il risultato» (o trascina lo ZIP scaricato sulla pagina). La durata del calcolo si sceglie tra Rapida, Bilanciata, Approfondita. Nei negozi con molte persone usa almeno 25 minuti: con meno tempo l’orario può restare con mancanze.',
  dati:'Il calcolo usa persone, assenze, regole, presidi, attività e fabbisogno della settimana. All’importazione i turni scritti a mano restano come li hai messi.',
  esempio:'Settimana preparata senza mancanze: file creato, calcolo Bilanciato su Colab, ZIP importato. La griglia si riempie e parte il controllo.',
  dopo:'Pianificazione turni per le correzioni, poi Verifica e pubblica.'},
 controls:{t:'Verifica e pubblica',area:'La settimana',scopo:'Controllo finale della settimana, validazione, pubblicazione, esportazione Zucchetti, stampa e backup.',
  compila:'Guarda «Come sono distribuite le persone»: reparti rimasti senza nessuno e, giorno per giorno, ore che mancano o in più rispetto alla curva. Correggi le criticità bloccanti (ogni riga porta al punto giusto), poi Valida e Pubblica. «Esporta per Zucchetti» è disponibile dopo la validazione.',
  dati:'Valida salva la settimana nello storico (rotazioni, weekend, chiusure) e crea un backup. Una modifica successiva la riporta a «modificata» e va validata di nuovo. Prima della generazione i controlli dei turni sono «in attesa» e non contano come errori. Se dopo il calcolo cambi una regola, un avviso dice quale e se per questo qualcosa ora blocca: puoi generare di nuovo o rimettere le regole del calcolo.',
  esempio:'Orario completo con 2 bloccanti di presidio il sabato: apri il sabato, aggiungi un turno, il controllo torna a 0 bloccanti e Valida si attiva.',
  dopo:'Stampa per dipendente o per reparto, CSV Zucchetti; a settimana chiusa il resoconto.'},
 report:{t:'Report e resoconto',area:'Archivio',scopo:'Equità e storico turni, note della settimana, riepilogo stampabile e resoconto preventivo/consuntivo.',
  compila:'Niente di obbligatorio. Le soglie del conteggio (apertura, chiusura, spezzato) sono modificabili.',
  dati:'Usa solo le settimane validate o pubblicate dello storico.',
  esempio:'Chi ha chiuso più sabati nelle ultime settimane: scheda Equità e storico turni.',
  dopo:'—'},
 rules:{t:'Regole',area:'La base',scopo:'Regole dell’orario: presidio minimo del negozio, Money Time, durata dei turni, riposi, spezzati, cassa e chiavi, equità, causali di assenza.',
  compila:'Le regole che valgono sempre. Orari di apertura e dati del negozio sono in Negozio e orari, i reparti in Reparti. «Valori consigliati» compila le regole standard.',
  dati:'Nessun valore è fisso: anche riposo tra due turni, ore di fila senza pausa e domeniche di riposo si cambiano; se scendi sotto la legge di oggi il programma chiede conferma. Restano fissi solo ferie, malattia, permessi, formazione, indisponibilità tassative e turni bloccati. Le regole obbligatorie non vengono mai violate dal calcolo; quelle preferibili vengono rispettate quando possibile. Le stesse regole valgono nel controllo finale e nelle sostituzioni. Durata dei turni, giorni di fila, spezzati a settimana, aperture/chiusure e ore di cassa possono avere un valore diverso per il part time (contratto sotto le ore del tempo pieno): togli la spunta «Part time: come il tempo pieno». In Turni spezzati rispondi a quattro domande; in «Casi particolari» puoi creare più tipi di spezzato (durata, parti, pausa da–a, ampiezza dalla prima entrata all’ultima uscita, per tempo pieno e part time) e regole di pausa per il turno con pausa breve.',
  esempio:'Spezzato corto 6–7 h con pausa 0,5–1,5 h e ampiezza massima 8 h: un turno di 6,5 h con 2,5 h di pausa non viene proposto e, se inserito a mano, la Verifica lo segnala con il motivo. Presidio minimo 4 persone in ogni fascia e cassa sempre coperta: il calcolo non lascia mai meno di 4 persone e sempre una in cassa.',
  dopo:'Dipendenti o Excel unico del negozio.'},
 master:{t:'Excel unico del negozio',area:'Archivio',scopo:'Un solo file Excel con tutti i dati inseriti a mano: negozio, reparti, dipendenti, calendario, budget, attività.',
  compila:'Scarica il file, compilalo e ricaricalo trascinandolo nello stesso riquadro. Prima dell’importazione vedi cosa cambia e confermi.',
  dati:'I dati del file sostituiscono quelli dello stesso argomento. Dopo l’importazione Annulla (Ctrl+Z) riporta indietro.',
  esempio:'Primo avvio: scarichi il file vuoto, inserisci 33 dipendenti e 8 reparti, lo ricarichi e il negozio è configurato.',
  dopo:'Regole per controllare, poi la prima settimana.'},
 backup:{t:'Backup e ripristino',area:'Archivio',scopo:'Salvataggi automatici, punti di ripristino, copia su Google Drive o su file, storico delle modifiche, cancellazioni protette.',
  compila:'Niente di obbligatorio. Puoi creare un punto di ripristino prima di un’operazione importante e scegliere una cartella di Drive per le copie.',
  dati:'Il programma salva da solo a ogni modifica. Ripristina sostituisce i dati scelti con quelli del punto selezionato, dopo un backup automatico.',
  esempio:'Import sbagliato di ieri: Ripristina… e scegli il punto di ripristino di ieri mattina.',
  dopo:'—'},
 giorni:{t:'Giorni e orari',area:'La settimana',scopo:'Passo 1: quando è aperto il negozio in questa settimana e chi serve prima dell’apertura e dopo la chiusura.',
  compila:'Per ogni giorno: aperto o chiuso, apertura, chiusura, minuti e persone di pre-apertura e post-chiusura. Quello che cambi qui vale solo per quella data; la settimana tipo è in Negozio e orari. Nei giorni chiusi scegli come contano le ore.',
  dati:'La pre-apertura segue l’apertura: se mercoledì apri alle 10, con 30 minuti l’ingresso è alle 9:30. Prima dell’apertura e dopo la chiusura conta chiunque, anche il magazzino. Chi ha un turno fisso che non ci sta più viene adattato e, per i part time, le ore perse vanno a ferie; con «Gestisco a mano» decidi tu.',
  esempio:'Mercoledì apertura 10 con 30 minuti e 3 persone: quel giorno tre persone entrano alle 9:30, gli altri giorni restano come nella base.',
  dopo:'Assenze e lavori.'},
 ore:{t:'Ore e copertura',area:'La settimana',scopo:'Passo 3: quante ore hai, come si dividono tra i giorni, quante persone vuoi in ogni reparto e se le ore bastano. Tutto prima di Colab.',
  compila:'Budget dei sette giorni e, reparto per reparto, minimo e «vorrei» di ogni fascia. I valori partono dalla base e la tabella è la stessa di «Reparti»: qui si apre su «Solo questa settimana».',
  dati:'Il budget divide le ore della settimana tra i giorni; la curva degli ingressi le distribuisce nella giornata. Il calcolo copre prima i minimi, poi distribuisce il resto seguendo la curva senza riempire un reparto e lasciarne vuoto un altro. Il conto delle ore è una stima: esclude quello che di sicuro non ci sta, non promette che tutto il resto riesca.',
  esempio:'Donna sabato 15–19: minimo 2 fisso, vorrei 4 che può scendere all’80%. Se le ore non bastano lo leggi subito e scegli dove scendere.',
  dopo:'Crea l’orario.'},
 negozio:{t:'Negozio e orari',area:'La base',scopo:'Gli orari di apertura della settimana tipo, con pre-apertura e post-chiusura, e i dati del negozio.',
  compila:'Nome, codice, direttore, ore del tempo pieno. Per ogni giorno: aperto, apertura, chiusura, minuti e persone di pre-apertura e post-chiusura, di cui responsabili o con le chiavi.',
  dati:'Valgono tutte le settimane, finché non scrivi un valore diverso per una data in Giorni e orari o nel Calendario annuale.',
  esempio:'Apertura 9 con 30 minuti e 2 persone di pre-apertura: due ingressi alle 8:30, di cui uno con le chiavi.',
  dopo:'Dipendenti.'},
 prepara:{t:'Crea l’orario',area:'La settimana',scopo:'Passo 4: controllo prima del calcolo, con le mancanze certe, i dati da completare e gli obiettivi a rischio; poi il file per Colab.',
  compila:'Per ogni mancanza certa: risolvi (più ore, meno vincoli, un’altra persona) oppure prendi atto. Poi crea il file, calcola su Colab e importa il risultato. Se un’attività prima dell’apertura è segnalata come impossibile, chiedi lo stesso numero di persone fino all’apertura.',
  dati:'Usa le stesse regole del calcolo e del controllo finale. Le prese d’atto vengono passate al calcolo.',
  esempio:'Magazzino con 3 persone abilitate e 14 turni richiesti nella settimana: «Manca almeno 1 turno». Abiliti una quarta persona o riduci il minimo.',
  dopo:'Controlla e pubblica.'}};
const ORDER=['home','giorni','lavori','ferie','ore','prepara','colab','planning','controls','negozio','db','reparti','rules','prod','att','cal330','report','master','backup'];
const START=[
 ['Negozio e orari','Nome, codice, direttore, ore del tempo pieno, orari di apertura con pre-apertura e post-chiusura. In Regole, «Valori consigliati» compila le regole standard.'],
 ['Reparti e dipendenti','Il modo più rapido è Excel unico del negozio: scarica il file, compila reparti e dipendenti, ricaricalo. In alternativa Dipendenti › Nuovo dipendente o «Excel e reparti».'],
 ['Minimo e vorrei','Reparti: per ogni fascia quante persone servono e quante ne vorresti, fissi o con una percentuale.'],
 ['Budget, ingressi e lavori','Budget e ingressi: ricavi per giorno e curva. Lavori ricorrenti: scarico, visual, inventari e chi li può fare.'],
 ['Passo 1, Giorni e orari','Controlla aperture, pre-aperture e giorni chiusi di questa settimana.'],
 ['Passo 2, Assenze e lavori','Registra ferie e permessi, decidi le richieste in attesa, controlla i lavori in programma.'],
 ['Passo 3, Ore e copertura','Guarda se le ore bastano e, se serve, cambia minimo e vorrei solo per questa settimana.'],
 ['Passo 4, Crea l’orario','Risolvi o prendi atto delle mancanze certe, crea il file, calcola su Google Colab, importa il risultato.'],
 ['Passo 5, Controlla e pubblica','Ritocca i turni nella griglia, correggi le criticità bloccanti, poi Valida e Pubblica. Stampa e CSV Zucchetti.']];
const FAQ=[
 ['Ho sbagliato una modifica','Annulla (freccia ↶ nella barra in alto o Ctrl+Z) e Ripeti (↷). Funziona anche dopo un’importazione da Excel.'],
 ['Devo salvare?','No: il programma salva da solo. Lo stato del salvataggio è nella barra in alto. Ctrl+S forza il salvataggio.'],
 ['Una persona si ammala a orario pubblicato','Scrivi «mal» nella sua cella: si apre la Sostituzione, che propone chi chiamare o a chi spostare il riposo senza ricalcolare tutto. Rigenerare l’orario cambierebbe quasi tutti i turni.'],
 ['Cosa vogliono dire gli stati della settimana','Da preparare (mancano dati), In compilazione (orario da generare o completare), Da controllare (orario completo senza bloccanti), Con criticità (ci sono bloccanti), Validata, Pubblicata. Una modifica dopo la validazione la riporta a «modificata».'],
 ['Perché vedo «controlli in attesa»','Prima di generare l’orario i controlli che riguardano i turni (coperture, chiavi, ore) non possono ancora essere soddisfatti: sono in attesa, non errori.'],
 ['Il calcolo ha bisogno di internet?','Sì, solo per Google Colab. Pianificazione, controlli, stampe e salvataggi funzionano senza connessione.'],
 ['Cambio PC','Backup e ripristino: copia su file o su Google Drive, poi Ripristina sul nuovo PC.'],
 ['Il CSV Zucchetti','Si scarica da Verifica e pubblica dopo la validazione. Il formato si imposta in Profilo Zucchetti.']];
const KEYS=[['F1','guida della pagina aperta'],['Ctrl+S','salva subito'],['Ctrl+Z','annulla'],['Esc','chiude la finestra']];

function version(){return root.GOPVVersion?.version||root.__GESTIONE_ORARI_VERSION__||'';}
function current(){const b=document.querySelector('#gopv-nav [data-nav][aria-current="page"]');
 if(document.getElementById('p-prepara94')?.classList.contains('on'))return 'prepara';
 const k=b?.dataset.nav==='prep'?'prepara':b?.dataset.nav;return k&&PAGES[k]?k:'home';}
function pageHtml(k,full){const p=PAGES[k];if(!p)return '';
 const row=(l,v)=>v&&v!=='—'?`<dt>${l}</dt><dd>${v}</dd>`:'';
 return `<section class="g101-p" id="g101-${k}" data-g101="${k}">${full?`<h3>${esc(p.t)}${p.area?` <small>${esc(p.area)}</small>`:''}</h3>`:''}<dl>
 ${row('A cosa serve',esc(p.scopo))}${row('Cosa compilare',esc(p.compila))}${row('Come vengono usati i dati',esc(p.dati))}${row('Esempio',esc(p.esempio))}${row('Passaggio successivo',esc(p.dopo))}</dl></section>`;}
function shell(title,body,foot){close();const bg=document.createElement('div');bg.className='g101-bg';bg.id='g101';
 bg.innerHTML=`<section class="g101" role="dialog" aria-modal="true" aria-labelledby="g101-t"><header><h2 id="g101-t">${title}</h2><button type="button" class="ds-btn sec" data-g101-close aria-label="Chiudi la guida">Chiudi</button></header><div class="g101-b">${body}</div>${foot?`<footer>${foot}</footer>`:''}</section>`;
 bg.addEventListener('click',e=>{if(e.target===bg||e.target.closest('[data-g101-close]'))close();const a=e.target.closest('[data-g101-full]');if(a){e.preventDefault();openFull(a.dataset.g101Full||'');}
  const j=e.target.closest('[data-g101-jump]');if(j){e.preventDefault();bg.querySelector('#g101-'+j.dataset.g101Jump)?.scrollIntoView({block:'start'});}});
 document.body.appendChild(bg);bg.querySelector('[data-g101-close]').focus();return bg;}
function close(){document.getElementById('g101')?.remove();}
/** F1 / «Guida»: la pagina aperta. */
function openPage(k){k=PAGES[k]?k:current();const p=PAGES[k];
 shell(`Guida · ${esc(p.t)}`,pageHtml(k,false),`<button type="button" class="ds-btn link" data-g101-full="${k}">Guida completa del programma →</button><span class="g101-keys">${KEYS.map(([a,b])=>`<kbd>${a}</kbd> ${b}`).join(' · ')}</span>`);}
/** Informazioni: guida completa. */
function openFull(focus){const v=version();
 const idx=`<nav class="g101-idx" aria-label="Indice"><a href="#" data-g101-jump="start">Primo avvio</a>${ORDER.map(k=>`<a href="#" data-g101-jump="${k}">${esc(PAGES[k].t)}</a>`).join('')}<a href="#" data-g101-jump="faq">Domande frequenti</a></nav>`;
 const body=`${idx}<div class="g101-main"><p class="g101-intro">Il programma costruisce l’orario settimanale del punto vendita rispettando contratti, assenze, presidi e regole aziendali. Il calcolo dell’orario avviene su Google Colab; tutto il resto funziona su questo PC.</p>
 <section class="g101-p" id="g101-start"><h3>Primo avvio: dal negozio vuoto alla prima settimana pubblicata</h3><ol class="g101-steps">${START.map(([a,b])=>`<li><b>${esc(a)}.</b> ${esc(b)}</li>`).join('')}</ol>
 <p>Il menu a sinistra ha tre parti: La settimana (i cinque passi da fare ogni volta, in ordine), La base (quello che imposti una volta e ritocchi quando cambia) e Archivio. I cinque passi in alto indicano a che punto è la settimana; «sei qui» indica la pagina aperta.</p></section>
 ${ORDER.map(k=>pageHtml(k,true)).join('')}
 <section class="g101-p" id="g101-faq"><h3>Domande frequenti</h3><dl>${FAQ.map(([q,a])=>`<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl>
 <p class="g101-keys">${KEYS.map(([a,b])=>`<kbd>${a}</kbd> ${b}`).join(' · ')}</p></section></div>`;
 const bg=shell(`Gestione Orari PV${v?' '+esc(v):''} · guida completa`,body,`<span>Versione ${esc(v||'—')} · i dati restano sul PC; per cambiare PC usa Backup e ripristino.</span>`);
 bg.querySelector('.g101').classList.add('wide');if(focus&&focus!=='home')bg.querySelector('#g101-'+focus)?.scrollIntoView({block:'start'});}
const CSS=`.g101-bg{position:fixed;inset:0;background:rgba(11,31,51,.55);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px}
.g101{background:var(--ds-surface,#fff);color:var(--ds-ink,#102a43);border-radius:12px;width:min(760px,96vw);max-height:90vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.3);font:var(--ds-fs,14px)/1.45 var(--ds-font,system-ui)}
.g101.wide{width:min(1100px,96vw)}.g101>header{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--ds-line,#d7e0ea)}.g101>header h2{margin:0;font-size:18px;flex:1}
.g101-b{overflow:auto;padding:12px 16px;display:flex;gap:16px}.g101>footer{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:10px 16px;border-top:1px solid var(--ds-line,#d7e0ea);font-size:12px;color:var(--ds-muted,#52606d)}
.g101-idx{flex:0 0 190px;display:flex;flex-direction:column;gap:2px;position:sticky;top:0;align-self:flex-start}.g101-idx a{padding:3px 6px;border-radius:6px;color:var(--ds-acc,#0f5fa8);text-decoration:none;font-size:13px}.g101-idx a:hover{background:var(--ds-acc-bg,#e3f2fd)}
.g101-main{flex:1;min-width:0}.g101-p{margin:0 0 14px}.g101-p h3{margin:6px 0;font-size:16px}.g101-p h3 small{color:var(--ds-muted,#52606d);font-weight:400;font-size:12px}
.g101 dl{margin:0;display:grid;grid-template-columns:minmax(120px,190px) 1fr;gap:6px 12px}.g101 dt{font-weight:600;color:var(--ds-muted,#52606d)}.g101 dd{margin:0}
.g101-steps{margin:0 0 8px;padding-left:22px}.g101-steps li{margin:3px 0}.g101 kbd{border:1px solid var(--ds-line,#d7e0ea);border-radius:4px;padding:0 4px;font-size:11px;background:var(--ds-surface-2,#f2f6fa)}
.g101-intro{margin:0 0 10px}@media(max-width:760px){.g101-idx{display:none}.g101 dl{grid-template-columns:1fr}}
.u-head .u-help{margin-left:6px;font-size:var(--ds-fs-sm,12px)}`;
function ensureCss(){if(document.getElementById('g101-css'))return;const s=document.createElement('style');s.id='g101-css';s.textContent=CSS;document.head.appendChild(s);}
function install(){if(typeof document==='undefined')return;ensureCss();
 root.v75Help=()=>openPage();root.apriInfo=()=>openFull();root.GOPVGuida=api;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('g101')){e.stopPropagation();close();}},true);
 document.addEventListener('click',e=>{const b=e.target.closest?.('[data-g101-page]');if(b){e.preventDefault();openPage(b.dataset.g101Page||current());}});}
const api={PAGES,ORDER,START,FAQ,openPage,openFull,close,current,pageHtml};
if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install);else install();}
})(typeof window!=='undefined'?window:globalThis);
