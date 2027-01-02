# CHANGELOG.md

## 99.8.0 (02/01/2027) — Prima i minimi fissi, poi budget e ingressi (PR #26; motore v99.8, NB-99.8)
- **Su Colab va caricato il notebook NB-99.8.** Il motore è cambiato.
- Se i minimi fissi non possono stare tutti insieme (o non si trova come), l’orario esce lo stesso: ore di contratto intere, cassa fissa sempre coperta, gli altri minimi fissi coperti il più possibile e solo dopo budget e ingressi. Prima il calcolo poteva finire senza nessun orario.
- Dopo il calcolo si legge quali minimi fissi mancano: reparto, giorno, ora e quante persone.
- Il controllo prima di Colab avvisa se un minimo fisso richiede più turni di quanti le persone abilitate possono farne; chi è pianificato a mano non viene più contato come disponibile.
- Nei negozi grandi, se la prima ricerca non trova niente, la seconda arriva al primo orario circa tre volte più in fretta. La memoria usata non cresce più durante il calcolo (negozio da 34 persone: da 6,5 GB a circa 2,5).
- Cruscotto di Colab: il tempo massimo mostrato è quello di tutto il calcolo, non della sola fase in corso.

## 99.7.1 (31/12/2026) — Tabella unica dei reparti e fasce orarie nella riga (PR #26; motore v99.7, NB-99.7 invariati)
- **Una sola tabella dei reparti** (Marco 31/12 «si voglio questo»), uguale in «Reparti» e in «Ore e copertura»: una riga per reparto valida tutti i giorni, modificabile nella riga. Le schede Feriali / Sabato / Domenica / Festivi non ci sono più: «Giorno diverso» aggiunge una riga solo dove i numeri cambiano; giorni già diversi si vedono da soli. «Festivi» nella settimana compare solo se c’è una festa.
- Una sola scelta in alto, «Solo questa settimana» o «Sempre». Se si cambia «Sempre» e la settimana aperta ha numeri suoi, il programma chiede se cambiare anche quella.
- Tutto il resto del reparto è sotto «Altro»; minimi accesi/spenti e «Zone seguite insieme» sotto «Altro per tutti i reparti». Nessuna funzione tolta, nessun dato convertito.
- In «Ore e copertura», tabella «Persone per reparto»: inizio e fine di ogni fascia si cambiano nella riga, con «+ fascia» e «✕» per aggiungere e togliere. Sotto si legge com’è di solito, se è diverso.
- «Aggiungi fascia» divide l’ultima anche quando finisce all’orario di chiusura scritto in chiaro (prima ne creava una dopo la chiusura).

## 99.7.0 (29/12/2026) — La base, la settimana in cinque passi, copertura per fascia (PR #26; motore v99.7, NB-99.7)
- **Su Colab va caricato il notebook NB-99.7.** Il motore è cambiato.
- Menu in tre parti. **La settimana**: 1 Giorni e orari, 2 Assenze e lavori, 3 Ore e copertura, 4 Crea l’orario, 5 Controlla e pubblica. **La base**: Negozio e orari, Dipendenti, Reparti, Regole, Budget e ingressi, Lavori ricorrenti. **Archivio**: calendario, report, Excel, backup. Le pagine di prima ci sono tutte; Ferie e assenze, Calcolo e risultato di Colab, Verifica e pubblica sono schede dentro il loro passo (D-449).
- Ingresso anticipato e uscita dopo la chiusura stanno nella stessa riga degli orari di apertura: per sempre in Negozio e orari, per una sola data in Giorni e orari. Seguono l’apertura del giorno.
- Reparti: per ogni fascia **Minimo** e **Vorrei**, ognuno «fisso», «può scendere al 90%, 80%… 50%» o «se possibile». La percentuale si conta sulle ore di quella fascia nella settimana. Si possono cambiare solo per una settimana, la base resta com’è.
- Ore e copertura dice subito, prima di Colab, se le ore bastano per i minimi e per i «vorrei», e per quale reparto no.
- Calcolo: prima i minimi fissi e in percentuale, poi la curva degli ingressi; le persone si dividono tra i reparti secondo i «vorrei», senza riempirne uno e svuotarne un altro. Un minimo «se possibile» non toglie più persone alle ore di punta.
- Ore e copertura avvisa quando minimi fissi e curva insieme chiedono più ore di quelle disponibili, e dice quante ne mancheranno almeno.
- I minimi dei reparti spenti con la regola generale si riaccendono «se possibile»: non bloccano, e un clic li rende fissi.
- Se la settimana ha un budget, le ore dei giorni seguono il budget; un criterio scelto a mano resta quello scelto.
- Excel unico: «Fasce reparto» ha Minimo, Vorrei e le due regole. I file vecchi si importano ancora.
- Reparti: si scelgono anche dalla fila sopra la scheda; «Zone seguite insieme» sta in fondo. Nella 99.6.0 il riquadro era in mezzo e la scelta del reparto sembrava sparita (Marco 29/12).
- Più fluido: i controlli prima del calcolo si rifanno solo se un dato cambia; «Ferie e assenze» si apre subito (D-448).

## 99.6.0 (28/12/2026) — Persone distribuite meglio tra i giorni, reparti vuoti segnalati (PR #26; motore v99.6, NB-99.6)
- **Su Colab va caricato il notebook NB-99.6.** Il motore è cambiato.
- Calcolo: dopo la ricerca su tutta la settimana il motore scambia turni tra due giorni per volta, partendo da dove manca più gente e da dove ne avanza. Ore di contratto, regole e minimi non cambiano (D-440).
- Calcolo: prima la copertura. Finché mancano persone e la ricerca rende, il tempo va lì; turni con pausa, domeniche e qualità si migliorano a parità di copertura (D-446).
- Dopo il calcolo e nella scelta della soluzione: quante ore mancano alla copertura piena, cioè quanto si può ancora recuperare, e se è dimostrato che di meglio non esiste (D-446).
- «Ricavi a budget, poi curva ingressi»: ora tutte le ore del giorno seguono il budget, e il presidio minimo è solo la soglia sotto cui non si scende. Più ore nei giorni che incassano di più (D-447).
- Ore divise tra i giorni in base ai ricavi: corretta la lettura dei budget presi da Budget e produttività quando importi tondi e con i centesimi erano insieme.
- Prepara la settimana e Genera orario: avviso se i minimi dei reparti sono spenti, con quello che chiederebbero e un pulsante per accenderli. Decide il direttore (D-441).
- Dopo l'importazione e in Verifica e pubblica, «Come sono distribuite le persone»: ore senza nessuno, reparto per reparto, e per ogni giorno le ore che mancano e quelle in più rispetto alla curva (D-441).
- Riposo tra due turni controllato anche tra la domenica e il lunedì di due settimane, nel file per Colab e nel controllo dell'orario. Prima non succedeva mai (D-442).
- Reparti e regole di reparto, «Zone seguite insieme»: una persona può valere per due reparti nei giorni e nelle fasce che scegli, se è abilitata a tutti e due. Elenco vuoto in partenza (D-445).
- Pianificazione, giorno: i nomi di chi è in ogni reparto, tutti insieme, nella vista «Per reparto» e in «Chi fa cosa», anche in stampa (D-445).
- File per Colab: le persone rinominate non compaiono più con il nome vecchio (D-444).

## 99.5.0 (28/12/2026) — Turni fissi e orari diversi, orari in Prepara, ore di ferie e permessi (PR #26; motore v99.4 e NB-99.4 invariati)
- **Su Colab non cambia niente:** resta valido il notebook NB-99.4.
- Turni fissi: se in una data il negozio ha un orario diverso e il turno fisso non ci sta, il programma lo adatta da solo. Ingresso all'apertura, o alla pre-apertura se la regola vale per quella persona (apre alle 10 con 30 minuti: 9:30). Per i part time le ore perse vanno a ferie; per il tempo pieno è solo segnalato, si applica con un pulsante. «Gestisco a mano» toglie turno adattato e ferie. Se l'orario torna quello solito si annulla da solo (D-438).
- Prepara la settimana: apertura e chiusura dei 7 giorni, modificabili lì; i giorni diversi dal solito sono evidenziati. Stesso dato del Calendario annuale (D-439).
- Ferie e assenze: ore corrette per ferie, permessi, malattia e altre assenze, con la stessa regola delle ore dovute. Prima una settimana intera contava 7 giornate, e richieste in attesa, giorni chiusi, indisponibilità e formazione potevano finire nei totali. Nuove colonne Ferie e Permessi del mese (D-437).
- Nuovo tipo «Ferie a ore», anche nell'Excel unico.
- Stampe «Calendario ferie e assenze», «Presenze» e «Riepilogo assenze di una persona»: stesse ore della pagina.
- Avviso «Ore di contratto non pianificabili»: per chi ha l'orario fisso dice quale turno, quale giorno e l'orario del negozio.

## 99.4.0 (27/12/2026, in sviluppo) — Avvisi prima del calcolo, attività obbligatorie sempre coperte se si può (PR #26; motore v99.4, NB-99.4)
- **Su Colab va caricato il notebook NB-99.4.** Il motore è cambiato.
- Calcolo: se resta scoperta un'attività obbligatoria o un presidio minimo, il motore riapre solo i giorni con la mancanza invece di tutta la settimana (D-433).
- Prepara e Genera orario segnalano prima del calcolo le attività impossibili per come sono chieste: più persone all'inizio che in seguito, prima dell'apertura (o il contrario dopo la chiusura), senza lavoro per chi è in più. «Risolvi» dice come correggere e apre l'attività (D-434).
- Genera orario: avviso quando la durata è troppo bassa per un negozio grande, con il pulsante «Usa 25 minuti» (D-435).
- Finestre «Risolvi», copertura ed esito: stesso aspetto delle altre anche alla prima apertura (D-436).
- Convertite le ultime finestre di Windows, rimaste per errore nella 99.3.0: sposta e ripeti attività, nome del modello, nuovo lavoro ricorrente, minuti della ricerca. Il controllo automatico ora le trova tutte (D-430).
- Corretto il testo «Minimo undefined» nelle righe di Prepara per le attività staccate dal turno.

## 99.3.0 (26/12/2026) — Finestre del programma, codice vecchio tolto, passata grafica (PR #26; motore v99.2 e NB-99.2 invariati)
- **Su Colab non cambia niente:** resta valido il notebook NB-99.2.
- Conferme e domande: finestre del programma al posto di quelle di Windows, con titolo, elenco di ciò che cambia e pulsanti con il nome dell'azione. Esc annulla. Se si cancella qualcosa, Invio non conferma per sbaglio (D-430).
- Conferma di un valore «fuori scala»: il valore scritto resta nel campo mentre si risponde.
- Finestre rifatte: Copia settimana, Nuova richiesta, Nuova assenza o vincolo, Profilo Zucchetti (codici in tabella, non più testo tecnico), Anteprima per Zucchetti.
- Pianificazione: i segni dello spezzato non coprono più gli orari; colonne e pulsanti allineati. Ritocchi di spazi e allineamenti in Genera orario, Lavori, Dipendenti, Backup, Report e Prepara. Bilancio e curva in ore e minuti.
- Tolte circa 540 righe di funzioni coperte da versioni più nuove (D-431).

## 99.2.0 (26/12/2026) — Meno cambi di reparto, copertura vera, stampe e aspetto rifatti (PR #26; motore v99.2, NB-99.2)
- **Su Colab va caricato il notebook NB-99.2.** Il motore è cambiato.
- Cambi di reparto: di norma nessuno nella giornata, al massimo uno al giorno per persona e solo se serve a coprire. Nuova voce in Regole e presidi › Cambi di reparto: valore e livello modificabili, anche dall'Excel unico. Verifica elenca chi supera il massimo (D-424).
- Calcolo da griglia vuota (33 persone, 400 s): orario completo in 5 prove su 6, prima 4 su 7; differenza troppo piccola per dirla certa (D-425). Se la ricerca si blocca riparte da zero con un'altra sequenza invece di fermarsi all'orario con mancanze (D-426).
- Stampe: settimana, giorni, riepilogo, note, produttività, copertura, calendario ferie e presenze costruiti dai dati, con un aspetto solo e meno pagine. Corretto lo scarto di un giorno delle date in Italia (D-422).
- Copertura: Home, Pianificazione, Verifica e giorni dicono la stessa cosa e contano anche reparti, attività e chiavi. «Coperto» solo se lo è davvero (D-423).
- Home: indicatori in alto, ore pianificate e ore chieste dagli ingressi per ogni giorno, poi le criticità.
- Scegli soluzione: prima ciò che blocca, poi i consigli; pulsanti sempre visibili.
- Ore sempre in ore e minuti (3:15, non 3,25). Testi sovrapposti o tagliati corretti in Prepara, Lavori, Pianificazione, Dipendenti e Verifica.
- Excel unico: indice cliccabile, filtri, colonne larghe quanto serve, prima colonna ferma.
- Tolte 28 funzioni non più raggiungibili (660 righe) e le vecchie stampe (D-427).

## 99.1.0 (24/12/2026) — Il calcolo riparte davvero dall'orario che hai (PR #26; motore v99.1, NB-99.1)
- **Su Colab va caricato il notebook NB-99.1.** Il motore è cambiato.
- Se in griglia c'è già un orario, il calcolo parte da lì: ricalcola i turni non più validi, tiene gli altri come partenza e poi migliora. La finestra dei risultati dice quanti turni erano ancora validi e quali no. Vale per calcoli da almeno 2 minuti. Per ricominciare da zero: «Cancella orario…» prima di creare il file (D-418).
- Ridurre gli spezzati e curare la qualità non può più togliere copertura né Money Time già raggiunti (D-419).
- «Ore sotto il presidio minimo»: non contano più i reparti con il minimo spento. Corretto alla fonte: vale per confronto dei risultati, Pianificazione, Sostituzioni e stampe (D-420).
- Finestra «Scegli soluzione»: la colonna dei valori non è più tagliata; una sola misura nel confronto; accanto a ciò che peggiora si dice se calano le giornate con pausa oltre un'ora (D-420).
- Genera orario: i turni fissi fuori dall'apertura hanno un avviso proprio, con nome e giorno, che dice che l'orario non si potrà approvare e porta alla correzione (D-421).

## 99.0.0 (23/12/2026) — Correzioni dopo il primo calcolo vero (PR #26; motore v99.0, NB-99.0)
- **Su Colab va caricato il notebook NB-99.0.** Il motore è cambiato.
- Attività: l'orario può seguire l'apertura («30 minuti prima dell'apertura»). Se un giorno il negozio apre alle 10, l'attività si sposta da sola. Vale anche nell'Excel unico (D-411).
- Attività: «Elimina…» chiede da dove: solo un giorno, tutta la settimana o per sempre. La toglie anche dai turni già scritti e si torna indietro con «Annulla». Le settimane validate o pubblicate non cambiano (D-412).
- Pre-apertura e post-chiusura: sotto la tabella si vedono le date delle prossime 8 settimane con orario diverso e gli orari già spostati (D-411).
- Prima del calcolo: segnalate le attività che nessun turno può contenere perché staccate dall'apertura, e i turni fissati fuori dall'orario del giorno, con «Sposta a…» (D-413).
- Importazione: se il risultato copre meno dell'orario già in griglia, il programma lo dice prima di applicarlo (D-414).
- Riepilogo di Colab: i minimi di reparto spenti non sono più elencati come scoperti; la percentuale dice su quali reparti è calcolata (D-415).
- Esito di Colab: con chiavi scoperte o regole non rispettate non scrive più «tutti i vincoli rispettati» e l'orario non risulta approvabile. Gli scostamenti nei turni fissati a mano sono dichiarati a parte (D-416).
- Turni spezzati: contano anche quelli con pausa tra 1 e 2 ore, prima ignorati, e hanno un passaggio proprio del calcolo che non tocca copertura minima né ore. Un passaggio che finisce il tempo non lascia più peggiorare quello già ottenuto (D-417).

## 98.9.0 (23/12/2026) — Nessuna regola fissa, spezzati in quattro domande, «Cancella orario» (PR #26; motore v98.9, NB-98.9)
- **Su Colab va caricato il notebook NB-98.9.** Il programma riconosce un notebook non aggiornato.
- Regole: riposo tra due turni (11 h), ore di fila senza pausa (6 h), domeniche di riposo nel mese (2) e ore da cui si può spezzare (6 h) si cambiano in valore e livello, come le altre. Se si scende sotto la legge di oggi il programma chiede conferma e poi applica la scelta. Restano fissi ferie, malattia, permessi, formazione e turni bloccati. Chi aggiorna riparte dai valori di prima (D-408).
- Indisponibilità, una per una: «Tassativa» oppure «Da evitare se possibile» (scheda, Ferie e assenze, Excel unico). Quella da evitare non è un'assenza: Colab ci mette un turno solo se serve per minimi, ore o altre regole, e Verifica avvisa (D-408).
- Turni spezzati: quattro domande con esempi calcolati sui valori scritti; il resto in «Casi particolari». Più tipi di spezzato come schede che non escono dalla pagina. Il massimo a settimana conta tutti gli spezzati. Le regole di pausa aggiunte avvisano e non bloccano, finché non si sceglie «Obbligatoria» (D-409).
- Se una regola cambia dopo il calcolo, Pianificazione e Verifica dicono quale, quanti controlli ora bloccano per questo, e permettono di generare di nuovo o rimettere le regole del calcolo (D-410). Vale per i file creati dalla 98.9.0.
- Pre-apertura e post-chiusura: quello che si scrive non si cancella più; un valore per tutti i giorni; «di cui almeno N responsabili / con le chiavi», obbligatoria o preferibile. Nuovo campo «Figura di responsabilità» nella scheda (D-405). Stessa protezione nel Calendario e nei Lavori della settimana.
- Pianificazione › «Cancella orario…»: torna a prima di Colab, solo i turni calcolati, oppure tutta la settimana, con riepilogo prima e Annulla in un clic (D-406).
- Cassa: tolta l'indennità, basta l'abilitazione al reparto cassa. Chi aveva solo l'indennità viene abilitato da solo; i file Excel vecchi restano validi (D-407).
- Dalla verifica esterna: totale settimanale degli obiettivi esatto, produttività a orario completo anche in Verifica, tabella della curva e nomi interi a 1366 (D-404).

## 98.8.0 (22/12/2026) — Un solo controllo, confronto prima/dopo, sostituzioni complete (PR #26; motore v98.8, NB-98.8)
- Numeri di versione aggiornati: programma 98.8.0, motore v98.8, notebook NB-98.8. Il motore era cambiato dal 21/12 (fasce, peso dei reparti, regole part time) tenendo il vecchio numero: ora il programma riconosce un notebook non aggiornato. **Su Colab va caricato il notebook NB-98.8.**
- Un solo esito prima del calcolo: Home, barra delle fasi, Genera orario e Prepara usano lo stesso controllo. Con una mancanza da decidere il pulsante è «Risolvi 1 mancanza» ovunque e «Prepara» non risulta fatta; con le mancanze prese in carico «Crea il file per Colab» crea subito il file (D-401).
- Home: tolto il riquadro doppio di «Prepara la settimana»; un solo pulsante per l'azione da fare. Ore mancanti uguali a Pianificazione (contano anche quelle di chi è escluso solo dal presidio).
- Obiettivi per fascia: l'arrotondamento conserva il totale della settimana (prima poteva scostarsi fino a circa 2,7 h).
- Produttività: finché l'orario non è completo si vede il valore a orario completo; quello sulle sole ore già scritte è nel suggerimento.
- Pianificazione: dopo ogni turno cambiato a mano (o reparto spostato) una riga sotto la griglia mostra prima e dopo: turno, ore della settimana, presidio del negozio e dei reparti, criticità nuove e risolte, con «Annulla» (D-402).
- Sostituzione per malattia: propone anche di spostare un'attività di chi è già in turno (nello stesso giorno o, per i monte ore settimanali, in un altro giorno; saltarla solo se facoltativa) e di mettere in copertura direttore, vice o colleghi fuori presidio, registrando la decisione (D-402).
- Controllo finale 3–5 volte più veloce a parità di risultati: proposte di sostituzione da 5–10 secondi a 1–3 secondi su 33 persone.
- Corretto: dopo un cambio di settimana, un'importazione o un clic nel primo secondo dall'avvio, Prepara, Reparti, Calendario annuale e Backup finivano su «Genera orario». Ora resta aperta la pagina in cui si è (BUG-403).
- Colonna dei nomi più larga; singolari e plurali corretti.

## Dentro la 98.8.0 (19–22/12/2026) — Revisione delle schede: settimana più fluida (PR #26)
- Calendario annuale: per ogni festività chiusa e per ogni singola data chiusa si sceglie come contano le ore dei dipendenti (scala a tutti, riposo per tutti, riposo solo per chi ha il flag). Festività chiusa senza scelta = scala le ore a tutti (D-385).
- Attività: le fa solo chi è indicato. Un’attività senza persone resta «da completare» (Prepara e Verifica la segnalano) e Colab non la pianifica (D-386).
- Menu per la settimana: «La settimana» (Prepara, Lavori della settimana, Genera, Pianificazione, Verifica) e «Il negozio» per quello che si imposta una volta (Calendario, Catalogo attività, Budget, Regole) (D-387).
- Prepara la settimana: in alto giorni speciali, assenze, budget e produttività, lavori della settimana; nei giorni chiusi si sceglie lì come contano le ore.
- Lavori della settimana: griglia attività × giorni con chi le fa, annulla/ripristina per la settimana, lavoro solo per questa settimana, bilancio ore.
- Produttività: obiettivo €/ora in Regole › Negozio, controllo in Prepara e Verifica. Tolti i pulsanti «Applica» degli obiettivi giornalieri: gli obiettivi seguono la curva ingressi.
- Calendario › giorno: «Ingressi rispetto al solito %» per le giornate eccezionali (es. vigilia di Natale +200%), per tutta la giornata o solo per alcune fasce orarie; anche dall'Excel dell'anno (colonna «Variazione per fascia»).
- Prepara la settimana › «Come dividere le ore tra i giorni»: ingressi (come prima), ricavi a budget poi curva ingressi, oppure % manuali; prima si coprono sempre minimi, reparti e attività (D-388). Le attività a orario tolgono persone dalla vendita nella loro fascia.
- Reparti: «Peso sulla curva (%)» per reparto (Automatico = quota delle preferibili). Oltre i minimi il calcolo divide le persone tra i reparti secondo la curva ingressi e il peso, spostandole solo dove sono abilitate; colonna nel quadro, riquadro nella scheda, colonna nel foglio Regole reparto dell'Excel unico.
- Regole: durata dei turni, giorni di fila, spezzati a settimana, aperture/chiusure/mattine/pomeriggi e ore di cassa possono avere valori e modalità propri per il part time (togli «Part time: come il tempo pieno»). Turni spezzati: più tipologie di spezzato (durata, parti, pausa da–a, ampiezza dalla prima entrata all’ultima uscita, tempo pieno / part time, massimo a settimana) e regole di pausa per il turno con pausa breve. Colab costruisce solo turni che ci rientrano; Verifica segnala gli spezzati fuori tipologia con il motivo; Prepara avvisa se una tipologia non si può usare; Excel unico con foglio «Tipologie di turno». Senza tipologie tutto resta come prima.
- Campi di numeri e orari: errore segnalato mentre scrivi con un suggerimento; un testo sbagliato non viene più salvato come 0; incolla da Excel di più celle in tutte le tabelle; Invio scende alla cella sotto; frecce come in Excel.
- Ore da pianificare uguali in Prepara e Pianificazione: chi non riceve un orario (escluso dalla pianificazione, non disponibile) non ha ore «dovute» e in Pianificazione il suo Δ è «—». Chi è solo escluso dal presidio (es. il direttore) riceve l’orario e le sue ore restano dovute; Lavori › bilancio ore lo indica a parte, perché il bilancio riguarda la vendita.
- Prepara › divisione per ingressi: avviso se gli ingressi della settimana non sono inseriti (le ore si dividono in parti uguali). Menu: le voci lunghe vanno a capo invece di essere tagliate. Pianificazione › Giorno: tabella delle fasce contenuta nella scheda. Backup: motivi dei punti di ripristino leggibili (es. «Prima dell’import dell’Excel unico»).
- Tolta la vecchia pagina Scheduler (D-399). Le impostazioni che si cambiavano solo lì ora sono in Regole: pausa minima da contratto e spezzato «lungo» (Turni spezzati), massimo persone per fascia (Presidio), rotazione dei turni A/B/C (Equità), regola dei giorni chiusi ogni settimana per giorno e per persona (Orari). Valori invariati. Tolte anche tre finestre vecchie che nessuna pagina apriva più.
- «Chi fa cosa»: in Pianificazione › Giorno (accanto a Grafico) e in Stampa e PDF, una riga per persona con turno, reparto e attività, ognuno con il suo orario; assenti in fondo; un foglio per giorno (D-400). Se una persona cambia reparto più di 4 volte lo segnala. Corretto il foglio per dipendente: due attività di fila comparivano come una sola; un’attività che conta nel reparto ora mostra anche il reparto.
- Testi più chiari: «Bloccante» al posto di «Blocca» nelle criticità; in Verifica la categoria compare una volta sola; chiavi «apertura e chiusura» al posto di «A+C»; Prepara spiega che le ore obiettivo sono le sole ore di vendita; Zucchetti indica subito il primo errore del tracciato; «1 persona riceve» invece di «1 persone ricevono».
- Reparti e regole di reparto: per ogni fascia Obbligatorie (Colab non scende mai sotto), Preferibili (stessa priorità dei minimi) e Se avanzano ore; orari a tendina; «Aggiungi fascia» continua dall'ultima o la divide; i reparti esistenti si convertono senza cambiare cosa si chiede a Colab. Minimi dei reparti accesi o spenti per tutti. Excel anagrafica con la colonna «Obbligatorie» (D-395).
- Prepara › «Come dividere le ore tra i giorni» › Manuale: il totale delle percentuali si aggiorna mentre scrivi, verde a 100%, rosso con quanto manca o avanza, e una riga spiega cosa succede se non fa 100% (D-394).
- Persone › «Reparti e regole di reparto»: pagina propria (prima era dentro Regole e presidi). In alto il quadro di tutti i reparti; la scheda in tre passi: quando e quante persone, chi ci lavora (con «Aggiungi una persona»), come la tratta Colab (D-393).
- Regole e presidi › Orari: «Pre-apertura e post-chiusura» per giorno (es. lunedì 60 minuti prima, almeno 2 persone) e a chi si applica (tutti, alcuni reparti, alcune persone); eccezione per data nel Calendario annuale. Colab allunga i turni di chi è indicato; Verifica segnala le fasce sotto il minimo; anche nell'Excel unico (D-392).
- Dipendenti › Disponibilità: «Indisponibilità fisse» (es. ogni martedì 14–20 università, ogni giovedì tutto il giorno fino al 31/01). Diventano da sole indisponibilità nel calendario e nel calcolo; una data si può togliere in Ferie e assenze; anche nell'Excel unico (foglio «Indisponibilità fisse») (D-391).
- Ferie e assenze: nuovo tipo «Maternità», conta come il Congedo; in griglia «MATERNITÀ»; codice Zucchetti proprio se indicato nel profilo (chiave MATERNITA) (D-391).
- Dipendenti: una sola scheda. Nome e cognome, riposi consecutivi, note, turni standard A/B/C e il nuovo dipendente sono nella scheda della pagina; la vecchia finestra «Modifica dipendente» non si apre più (D-390).
- Catalogo attività più corto: nome, quante persone, quando, chi la può fare (Tutti, Un reparto, Scelgo io) e chi deve farla per forza; il resto in «Opzioni avanzate» e «Dettaglio per persona». «Tutti» comprende anche chi verrà assunto, tranne gli esclusi (D-389). Excel unico: colonna «Tutti abilitati».
- Lavori della settimana: «Chi lo può fare» nel lavoro di una data e «+ Nuova attività ricorrente».
- Corretto: i riquadri apribili della Home (es. «controlli dell’orario in attesa») si richiudevano da soli ogni secondo e mezzo.
- Schermata di caricamento all'avvio; scheda dipendente non più tagliata.
- Regole e presidi › Orari di apertura: regola generale dei giorni chiusi di nuovo visibile; scheda dipendente: «Giorno di chiusura del negozio = riposo».

## 98.7.0 (aggiornamento 18/12/2026) — Verifica esterna: errori d'uso (PR #26; motore e notebook invariati)
- Guida riscritta: F1 o «Guida» = guida della pagina aperta; Informazioni = guida completa con primo avvio e domande frequenti (V18-01/02).
- Verifica e pubblica: niente più «0 bloccanti» accanto a «correggi le N criticità bloccanti» prima della generazione (V18-03).
- Primo avvio senza dipendenti: nessuna «mancanza certa» (V18-04).
- Produttività provvisoria leggibile: «provvisoria · 0,4% delle ore» e stima a orario completo (V18-05).
- La barra superiore resta visibile scorrendo (V18-06); barra delle fasi con «sei qui» (V18-07); indicatori di Pianificazione non tagliati (V18-08).
- «Genera con Colab» si chiama «Genera orario».

## 98.7.0 — Revisione straordinaria completa e confronto open source (17/12/2026, PR #26; motore v98.5, NB-98.5)
Dettagli: `docs/REVISIONE_STRAORDINARIA.md`, `docs/CONFRONTO_OPEN_SOURCE.md`, proposte da approvare `docs/PROPOSTE_RS.md`.
- Salvataggio fallito prima di ripristino/cancellazione/reset: operazione annullata e dati come prima (RS-10).
- Ore di ferie/assenza al motore uguali a quelle del controllo finale (RS-11).
- Il server controlla il massimo di aperture/chiusure/mattine/pomeriggi (RS-13) e ricontrolla le settimane pubblicate quando cambiano persone o regole (RS-14).
- Straordinari dei database precedenti conservati per settimana (RS-15).
- Motore: turni pubblicati e turni preferiti a mano seguono ciascuno la propria regola (RS-16).
- Archivio settimana unico (`settimane375.js`) per cancellare/ripristinare e controllare la coerenza.
- Cronologia interna del database compressa; i database esistenti si compattano da soli all'avvio (RS-12).
- **Annulla dopo l'importazione dell'Excel unico non cancella più l'anagrafica** (P0, RS-18): Annulla non torna mai a prima di un'importazione o di un ripristino.
- Sostituzione dopo una malattia: se chi è libero non può aggiungere un giorno di lavoro, il programma propone di spostargli il riposo su un suo giorno futuro dove non serve (cambiano 2 celle, il resto della settimana resta com'è) (MO-2).
- Prepara segnala i reparti dove le persone abilitate non hanno abbastanza giorni di lavoro per coprire l'orario, anche se le ore bastano (RS-17).

## In sviluppo — Revisione straordinaria, blocchi A–B (17/12/2026, PR #26; versione invariata 98.6.0)
Motore e notebook invariati. Dettagli: `docs/REVISIONE_STRAORDINARIA.md`.
- Settimana pubblicata che ora ha violazioni bloccanti: «Pubblicata · da ricontrollare», CSV Zucchetti bloccato, pubblicato conservato.
- Straordinari del calcolo Colab salvati per settimana e usati come margine (non più ore obbligatorie); cancellare, ripristinare o copiare i turni toglie quelli del calcolo vecchio.
- Fotografia completa delle settimane definitive (orari, presidio, Money Time, eventi anche se venivano dalle regole generali).
- Registro versioni protetto: una settimana pubblicata non si perde con un salvataggio normale.
- Resoconto: differenze organizzative (reparto, fasce, attività) separate da quelle di ore; settimana cancellata dopo la pubblicazione mostrata come tale.
- Budget settimana: niente falso «non quadra» con giorni chiusi o ancora da stimare.
- Ripristino «Regole, calendario e budget»: il libro annuale segue il punto di ripristino, con avviso in anteprima.

## In sviluppo — Revisione UX/UI, ciclo 2 (16/12/2026, PR #26; versione invariata 98.6.0)
Motore, notebook, regole e calcoli invariati. Dettagli: `docs/AUDIT_UX_UI.md` §11.
- **Home**: criticità bloccanti in alto con «Correggi»; sintesi della settimana su una riga invece di 7 riquadri.
- **Pianificazione**: comandi su una riga, Schermo intero a icona; cella con i soli orari (↔ reparto diverso, attività su riga compatta, dettaglio al passaggio del mouse); vista giorno con filtro in barra e orari non più coperti.
- **Menu**: 5 aree e 13 voci (Resoconto settimane dentro «Report e resoconto»).
- **Dipendenti** 15 righe visibili (prima 10); **Ferie** mese intero senza scorrimento; **Attività operative** e **Excel unico** nel design system; **Budget**: «—» al posto di 0,0 senza FTE a budget.
- **Verifica e pubblica**: «Correggi» prima della spiegazione; Valida/Pubblica in attesa con motivo se ci sono bloccanti.
- Nessun testo sotto 11 px in nessuna schermata (anche Calendario annuale).
- **Stampe nuove** (Stampa e PDF): **Foglio per dipendente** (cosa fa e dove, fascia per fascia, con attività) e **Presenze per reparto** (reparto × ora rispetto al minimo, chi c'è e da quale reparto arriva). Corretto il colore delle intestazioni delle tabelle nelle stampe Attività e Copertura (testo bianco su fondo chiaro).

## In sviluppo — Revisione UX/UI, consegna A+B (15/12/2026, PR #26; versione invariata 98.6.0 fino alla consegna)
Motore, notebook e regole invariati. Report: `docs/AUDIT_UX_UI.md`.
- **Budget dei giorni** (3.1): il budget del calendario non è più sostituito dalla distribuzione del budget settimanale; il residuo va solo ai giorni senza budget; somma incoerente segnalata.
- **Reparto «GRUPPO 1»** (3.2) dell’installazione tolto all’importazione dell’Excel unico solo se nessun dato lo usa.
- **FTE budget mancante** (3.3): «Inserisci gli FTE a budget per calcolare la copertura prevista.» invece di 0.
- **Produttività provvisoria** (3.4) finché la settimana non è pianificata del tutto.
- **Excel unico tra installazioni** (UX-A): codici attività sconosciuti non bloccano più l’importazione.
- **Menu per aree** con icone SVG, **4 fasi** Prepara/Pianifica/Controlla/Pubblica, **stati senza lettere**.
- **Home** con un’azione principale e i 7 giorni; **Pianificazione** con 15 persone visibili a 1366×768 (prima 7), Schermo intero.
- Nessun testo sotto 11 px nelle schermate della consegna.

## 98.6.0 — Audit «coerenza simultanea» (14/12/2026, branch `claude/coerenza-simultanea`, PR senza merge)
Solo programma: motore v98.4 e notebook NB-98.4 invariati. Nessuna funzione nuova. Report: `docs/AUDIT_COERENZA_SIMULTANEA.md`.
- **Una persona, una cosa alla volta** (CS-01…CS-04): simulazione ferie e Prepara la settimana assegnano ogni persona a una sola richiesta per quarto d'ora (presidio vendita, tutti i reparti, cassa, ogni attività, chiavi), con le stesse compatibilità del controllo finale. Prima: due attività contemporanee con un solo abilitato = VERDE; scarico contato nella vendita; solo la cassa controllata; chiavi contate anche se l'unico titolare è obbligato in un'attività senza apertura/chiusura.
- **Messaggi**: giorno, fascia, richieste in conflitto, persone utilizzabili e non disponibili con il motivo, persone mancanti, ore-persona, interventi possibili; mai «abbassa il presidio» per un conflitto tra attività.
- **Ferie prima/dopo**: ogni problema è «nuovo», «peggiora» o «già presente», e certo / a rischio / stimato.
- **Sostituzioni**: la proposta mostra le scoperture nuove che crea altrove; quelle che ne creano vanno in fondo.
- **Prepara la settimana** (CS-05): la persona obbligatoria fa solo la sua attività; testo «impegnata alla stessa ora in …» al posto di «necessaria nel presidio».
- **Copertura del direttore + assenza registrata dopo** (CS-06): conflitto «Copertura assegnata non valida» in Prepara; la copertura non va nel file per Colab ma la decisione resta salvata.
- **Importazione Colab** (CS-07): la copertura forzata resta sulla riga bloccata (prima si perdeva).
- **Presidio per reparto, vista Giorno**: riga **TOTALE NEGOZIO** con le persone in turno per fascia di 15 minuti, ognuna contata una volta (richiesta Marco 15/12, T-291).
- **Import Excel della produttività** (CS-09, dal run-ci): una marca di versione riscritta dal programma nei primi secondi non conta più come «dati cambiati durante il backup».

## 98.5.0 — Audit coerenza delle risorse del 14/12 (14/12/2026, PR #26)
Solo programma: motore v98.4 e notebook NB-98.4 invariati. Nessuna funzione nuova. Mappa delle logiche condivise e differenze residue: `docs/AUDIT_COERENZA_RISORSE.md`.
- **Un solo modello della disponibilità** (`disponibilita100.js`): stato delle regole, stato degli eventi, permessi a ore, persone libere minuto per minuto. Lo usano simulazione ferie, controllo finale (anche lato server), controllo preventivo, Prepara la settimana, bilancio e sostituti.
- **Permessi a ore** (CR-01, CR-08): un permesso toglie la sua durata, non la giornata (4 × 40 h, permesso 10–12: 158 h, prima 152). Permessi sovrapposti contano una volta.
- **Attività per tutta la durata** (CR-02): controllo ogni 15 minuti, non solo all'ora di inizio; stessa persona per tutta la fascia quando la continuità è obbligatoria; responsabili, persone obbligatorie, finestre flessibili e monte ore.
- **Giorni chiusi al pubblico** (CR-03): le attività obbligatorie, le chiavi e le ferie si controllano anche lì; niente presidio commerciale.
- **Regole disattivate e preferenziali** (CR-04): «disattivata» non genera mai un problema; «preferenziale» è un avviso, anche nel controllo finale.
- **Bilancio per fascia** (CR-05): la persona in più al mattino non copre quella mancante al pomeriggio; utili, mancanti, oltre il minimo, oltre il massimo e fuori fascia separati.
- **Eventi annullati o rifiutati** (CR-06) non contano più; **permesso su giorno chiuso** (CR-07) nessun effetto, come il motore; **sostituti** (CR-09) senza chi ha un permesso durante l'attività.
- **Sostituzione «Applica»** (CR-10): se i dati del giorno sono cambiati, la proposta ancora valida si applica, altrimenti il motivo a schermo (prima il clic si perdeva).
- **Controllo attività** (CR-11): un eccesso di persone non nasconde più una mancanza più tardi nella stessa fascia.
- **Errore JavaScript nel ridisegno** (CR-12) modificando in fretta i campi di un'attività.
- **Importazione da Colab** (CR-13): le attività assegnate dal motore restano anche sulle righe già presenti nella settimana (prima andavano perse e il controllo finale segnalava l'attività scoperta).
- **Pubblicazione con un permesso a ore registrato prima** (CR-14): non è più respinta; D-314 vale per i permessi registrati dopo la pubblicazione.
- **Controllo preventivo**: elenca le attività che Colab non pianifica (negozio chiuso, fuori dalle fasce modellate).
- CircleCI: `test_ev_ciclo_colab_ui` tra i test di prestazione non bloccanti (decisione di Marco del 14/12).

## 98.4.0 — Audit indipendente del 13/12 (13/12/2026, PR #26)
Motore v98.4, notebook NB-98.4. Nessuna funzione nuova: correzioni dell'audit sulla 98.3.0. Report: `docs/AUDIT_1312.md`.
- **Chiavi** (AU-01): servono a chi entra per primo (anche prima dell'apertura per lo scarico) e a chi esce per ultimo (anche dopo la chiusura o nei giorni chiusi con inventario). Stessa regola nel controllo finale, nel controllo preventivo, nel motore Colab e nel verificatore.
- **Bilancio delle attività** (AU-02): attività per attività e giorno per giorno; un'ora assegnata non cancella più le altre richieste.
- **Ferie** (AU-03): la simulazione guarda il contratto giorno per giorno, il direttore per le chiavi, la cassa e le attività obbligatorie.
- **Copia settimana** (AU-04): chi ha finito il contratto o non è ancora assunto non riceve turni; ogni riga è copiabile, incompatibile, da rivalutare o saltata, con il motivo; ricontrollo all'applicazione.
- **Ore** (AU-05): calcoli in minuti interi, a video al massimo 2 decimali (4,25 h, non 4,3).
- **Contratto valido** (AU-06): un turno prima dell'assunzione o dopo la fine del contratto è un errore; ore dovute della settimana in proporzione ai giorni in contratto; sostituti e Colab escludono chi non è in contratto quel giorno.
- **Ore in vendita** (AU-07): nel bilancio solo le ore in orario e di chi conta nel presidio; a parte attività in apertura, esclusi dal presidio e fuori orario.
- **Cambio settimana** (AU-08): una sostituzione o un «Migliora la copertura» aperti si chiudono se cambi settimana.
- **Giorni non retribuiti, riposi compresi** (richiesta del 13/12): «Assenza non retribuita» su un periodo che contiene un giorno chiuso ora toglie quel giorno una volta sola, nel programma e nel motore (prima: due volte nel controllo, mai nel motore). Al rientro nessun debito di domeniche e sabati.
- **Orario del giorno** (AU-09): le attività seguono chiusure festive e aperture speciali del calendario, come il controllo finale.

## 98.3.0 — Blocchi D–H del piano evoluzione (12/12/2026, PR #26, installer finale del piano)
Programma 98.3.0; motore v98.2 e notebook NB-98.2 invariati (D-306). Guida: `docs/GUIDA_DIRETTORE.md`.
- **Ferie predittive** (EV-19): «Se la approvi» sulla richiesta in attesa e «Simula prima di salvare»: persone, chiavi, ore disponibili contro il minimo per settimana, periodi alternativi; prossime 8 settimane verde/giallo/rosso. Mai approvazioni automatiche.
- **Domeniche** (EV-18): in Prepara l'elenco di chi ha la precedenza per la domenica libera, solo informativo; decide sempre Colab (D-73). Marco ha confermato (12/12): nessuna proposta da accettare.
- **Sostituzione assenze** (EV-23): scrivendo malattia/ferie/permesso su un turno si apre «Sostituzione» con proposte A/B/C simulate con il controllo finale (allunga il turno, anche in parte, o chiama chi è libero), ore in più e conseguenze; «R» e assenti esclusi; Applica + Ctrl+Z.
- **Migliora la copertura** (EV-24): vista Giorno, fascia dalle/alle e persone; pochi cambiamenti, solo turni regolari, nulla fuori dalla fascia; se non si può, motivi e «Allarga».
- **Esito di qualità** (EV-25): nella scelta A/B NON APPROVABILE / DA MIGLIORARE / BUONO con motivi e dove intervenire; mai 100% con mancanze.
- **Storico delle modifiche** (EV-26): Backup e ripristino › Storico (chi, giorno, prima → dopo), filtri, «Ripristina com'era» che registra un nuovo passaggio.
- **Copia orari da un'altra settimana** (EV-27): precedente, salvata o anno prima; solo orari nelle celle vuote, rivalutati su assenze e chiusure; anteprima.
- **Gerarchia comune** (EV-21): obbligatorie → fabbisogno → equità → qualità, stessa nel motore, nel controllo finale e nell'esito.
- **Generatore locale** (EV-20): prototipo misurato contro Colab e fermato (non lo batte, D-302); nessuna voce di menu.
- **Flusso unico** (EV-28): barra Configura → … → Consuntiva in Pianificazione, Colab, Verifica.
- **Stampe** (EV-29): + organizzazione delle attività, + copertura per fascia.
- **Aggiornamento** (EV-31): provato da un database 97.0.0 (backup protetto, dati intatti, tutto funziona senza attività).
- **Benchmark** (EV-30): organici 5–40 sul motore (`docs/BENCHMARK_EV30.md`).

## 98.2.0 — Matrice temporale delle attività (blocco B2 del piano evoluzione, 12/12/2026, PR #26)
Motore v98.2, notebook NB-98.2. Richiesta di Marco del 12/12 «gestione attività operative mediante matrice temporale». Senza attività tutto resta come prima.
- **Matrice per fasce** (Attività operative › Modalità «Matrice per fasce»): griglia giorno × intervallo (15' o 30') anche prima dell'apertura e dopo la chiusura, quante fasce si vuole, anche non consecutive e con un numero di persone diverso per fascia. Due tipi: **persone per fascia** (minimo / desiderato / massimo: «2», «1-3», «1/2/3») e **monte ore nelle celle consentite** (per la settimana o per ogni giorno). Le celle vuote non si usano mai.
- **Editor stile Excel**: clic, trascina un rettangolo, Ctrl+clic, Maiusc+clic, scrivi un numero e Invio su tutte le celle scelte, Canc, Ctrl+C / Ctrl+V anche da e verso Excel, copia un giorno su altri giorni, copia la settimana, copia da un'altra attività, riempi in basso (Ctrl+D) e a destra (Ctrl+R), Annulla/Ripeti (Ctrl+Z/Ctrl+Y). Sotto la griglia: ore-persona per giorno e settimana, persone massime, ore tolte alla vendita, ore fuori orario, incompatibilità (più persone di quelle abilitate, fuori orario non ammesso, giorno chiuso, monte che non entra).
- **Orari relativi**: «A-60» (un'ora prima dell'apertura), «A», «C», «C+30»: seguono da soli aperture speciali e domeniche. Una fascia relativa non toccata resta relativa anche dopo modifiche nella griglia.
- **Motore Colab**: le fasce prima dell'apertura e dopo la chiusura sono calcolate (prima andavano assegnate a mano). In quegli intervalli lavora solo chi fa l'attività; il turno è continuo (riassortimento 08–09 e poi vendita senza spezzato), le ore contano una volta. Presidio, reparti, chiavi e cassa non cambiano.
- **Continuità**: preferita (meglio un blocco unico per persona), obbligatoria (un solo blocco per persona in ogni fascia) o nessuna; blocco minimo e massimo per persona. Un'attività di 15' è un impiego dentro il turno, non un turno di 15'.
- **Esito**: un'attività obbligatoria scoperta rende l'orario PARZIALE e non approvabile, con giorno, fascia e quante persone mancano.
- **Scheda del dipendente › Attività abilitate**: ruolo (abilitata / preferenziale / obbligatoria / esclusa) e responsabile, stessa fonte della schermata Attività operative. Abilitazione non significa appartenenza al reparto.
- **Excel unico**: nuovo foglio «Attività fasce» (una riga per fascia, orari anche relativi), modalità Matrice nel foglio Attività, colonne Continuità e Blocco minimo/massimo. I file 98.1 sono ancora accettati.
- **Correzione del rosso CircleCI 98.1.0**: con poco tempo di calcolo (CPU lente) il motore assegnava a un'attività a monte ore il doppio delle ore richieste (32 fasce-persona su 16). Ora l'eccesso pesa già nel primo livello del calcolo: 16 su 16 anche con metà tempo.
- **Correzioni**: le fasce relative erano verificate su un orario tipo 09–20 (falsa «sovrapposizione» con l'orario vero del negozio); Annulla/Ripeti dalle schermate Attività, Excel unico e Resoconto riportavano alla home.

## 98.1.0 — Attività operative e controllo preventivo (installer intermedio, blocchi A–C del piano evoluzione, 12/12/2026, PR #26)
Motore v98.1, notebook NB-98.1. Piano e stato: `docs/PIANO_EVOLUZIONE_INTELLIGENTE.md`. Un negozio che non configura attività ottiene gli stessi risultati di prima (test dedicati).
- **Attività operative** (Configurazione › Attività operative, nuova voce dopo Dipendenti): scarico, inventario, riunioni, ordini web… con orario fisso, fascia flessibile o monte ore (giorno/settimana); ricorrenze (una volta, giorni scelti, ogni N settimane, mensile, date, periodo); eccezioni della singola settimana (annulla, sposta) e modifica «da questa settimana in poi»; persone obbligatorie, preferenziali, abilitate, escluse, responsabili; se conta nel presidio vendita; anche prima dell'apertura o a negozio chiuso. Durata, persone e ore-persona sempre distinte (3 h × 3 persone = 9 ore-persona). Modelli proposti, nessuna regola imposta.
- **Assegnazione nella vista giorno** (scheda della persona: «aggiungi attività»), barre colorate nella giornata, etichette nella griglia. Chi è in un'attività non vendita **non conta nel presidio** né nei reparti; i presenti non cambiano.
- **Griglia a tre modalità**: Orario / Organizzazione («09–10 Scarico merce · 10–15 Calzature») / Copertura (ore in vendita e in attività per persona, mappa coperture).
- **Bilancio ore della settimana**: contrattuali → assenze/permessi/formazione/chiusure → lavorabili → attività → ore commerciali, senza doppie sottrazioni; lo stimato del presidio usa solo le ore commerciali, la produttività aziendale non cambia.
- **Controllo finale**: nuovi codici ATTIVITA_* (persone mancanti per fascia, ore mancanti, persona obbligatoria assente con i possibili sostituti e nessuna sostituzione automatica, non abilitato, sovrapposte, fuori turno, responsabile mancante).
- **Colab**: il file per Colab porta le attività; il motore le assegna (obbligatorie con peso molto alto, mai «impossibile» per colpa di un'attività), il verificatore le controlla, l'orario importato le riporta nella griglia. Le parti fuori dall'orario commerciale si assegnano a mano.
- **Excel unico**: fogli «Attività» e «Attività persone» (codice vuoto = nuova attività; nessuna eliminazione da file: Stato = Archiviata; file vecchi accettati).
- **Prepara la settimana**: le attività obbligatorie consumano le stesse persone di presidio e reparti (chi scarica alle 10 non è in cassa alle 10); «Attività … impossibile» con causa e dove correggere; per ogni mancanza la disponibilità alla fascia (organico, disponibili, già fissate, in attività, richieste, margine); **Risolvi** propone anche di annullare o spostare l'attività solo questa settimana, con prima/dopo; nuova sezione **Incastri obbligati** (deduzioni certe, solo informative).
- **Mappa coperture**: righe delle attività nella matrice della settimana, controllo fascia per fascia di 15 minuti (un eccesso alle 10 non compensa una mancanza alle 11).

## 98.0.0 — Consolidamento release candidate (12/12/2026, T-282, branch `claude/consolidamento-rc`)
Nessuna funzione nuova: correzioni verificate con un test che fallisce sul codice 97.0.0 e passa ora. Motore v98.0, notebook NB-98.0 (cambia solo il numero e i controlli chiavi/limiti indicati sotto). Report completo in `docs/CONSOLIDAMENTO_RC.md`.
- **Chiavi**: la regola obbligatoria vale anche se nessuno ha le chiavi in anagrafica (prima veniva saltata). Prima di Colab si controllano anche le chiavi sull'intera settimana, non solo giorno per giorno (RC-01, RC-07).
- **Ore al minuto**: ore contrattuali, resoconto settimane e riepiloghi sommano minuti interi e arrotondano solo alla fine. Spariscono la tolleranza nascosta di 0,26 h e gli scarti di un centesimo nei totali (RC-02, RC-03, RC-08).
- **Consuntivo** confermabile solo dal lunedì successivo alla settimana (RC-04).
- **Storico domeniche**: ogni settimana archiviata conserva i contratti del momento. Le settimane vecchie senza questo dato sono segnalate come «storico incerto», senza inventare nulla (RC-05).
- **Excel unico**: ricaricare lo stesso file scaricato non dà più «nome cambiato» sulle schede vecchie (RC-06).
- **Regole allineate** tra programma, controllo finale, motore e verificatore Colab: predefiniti di spezzati, ripiego reparto e giorni consecutivi (5); il verificatore controlla il limite spezzati obbligatorio; tolto da Regole il campo «obiettivo nelle fasce di punta», che nessun calcolo usava (`docs/MATRICE_REGOLE.md`).
- **Nuovi test**: test_rc_anomalie, test_rc_chiavi, test_rc_matrice (js/py), test_rc_fattibilita (esempi A–H), test_rc_domeniche, test_rc_numeri, test_rc_riepilogo, test_rc_ciclo_ui (ciclo completo con motore reale).

## Collaudo 11/12: pannelli coperti, Colab, presidio per reparto, stampe, resoconto settimane (T-270, T-271, PR #26)
- **Resoconto settimane** (Controllo di gestione, nuova voce): per ogni settimana dell'anno lo stato è «da fare», «in preparazione», «preventivo pubblicato», «modificata dopo la pubblicazione» o «consuntivata». Mostra le ore pubblicate e quelle attuali, la differenza e i cambi per persona e giorno. Ci sono filtri e la scelta dell'anno. Alla pubblicazione il programma conserva la versione pubblicata (preventivo), che non cambia più. Dopo si modifica e si salva come sempre. «Conferma consuntivo» registra l'orario reale e consolida lo storico (rotazioni, produttività) senza cambiare lo stato. Le settimane pubblicate prima di questa versione ricostruiscono il preventivo dall'archivio (`app/resoconto99.js`, `D.versioni_settimana_v271`).
- **Stampe**: una sola finestra «Stampa e PDF», con una riga per documento e un solo pulsante «Apri anteprima» (prima Stampa + PDF in 9 colori). L'anagrafica stampata è una tabella pulita, senza i pulsanti della schermata. Il calendario ferie ha i colori del programma. Inventario in `docs/STAMPE.md`.
- **Pannelli coperti**: in Ferie e assenze le colonne «Ore mese/Ore anno» coprivano gli ultimi giorni del mese. Il falso avviso «Il browser ha bloccato la nuova finestra» all'apertura di Colab è stato tolto. Nel presidio per reparto la legenda sta su una riga sua.
- **Presidio per reparto più grande**: la griglia a 15 minuti occupa tutta la larghezza, con righe e numeri più grandi. Il dettaglio del reparto va sotto e la pagina scorre fino a lui al clic.
- **Colab**: istruzioni brevi in cima, celle numerate ①–⑤ con il codice nascosto, caricamento del file e cruscotto nella cella ④ (prima stavano in fondo alla pagina). Le note sono alla fine.

## Excel unico del negozio (T-269, 11/12/2026, PR #26)
- **Configurazione › Excel unico del negozio**: un solo file con 18 fogli, cioè tutto ciò che si inserisce a mano. Comprende negozio, orari, 55 regole (presidio, Money Time, riposi, spezzati, cassa e chiavi, equità, calcolo Colab, formato Zucchetti), presidio per fascia, reparti, dipendenti, turni A/B/C, dipendenti altro, ferie e assenze e i dati dell'anno. Contiene le istruzioni anche per un'AI e dichiara cosa resta fuori (`docs/EXCEL_UNICO.md`).
- **Più file e più anni**: si trascinano anche insieme. Ogni file porta i dati annuali nel suo anno e gli altri anni restano. Dal secondo file entrano solo le sue modifiche. Un file scaricato prima dell'ultimo caricamento genera un avviso. Cella vuota = invariato, «-» = cancella, persone e reparti assenti dal file restano.
- Anteprima per file con l'anno, conferma per i reparti nuovi o modificati, salvataggio unico con punto di ripristino. Funzionano anche i file vecchi (anagrafica, Excel dell'anno). Calendario annuale e Budget › Archivio rimandano all'Excel unico.
- Correzione: le righe della festività senza regola non danno più errore se è cambiato il nome del patrono.

## Excel dell’anno: tutti i dati annuali in un file (T-268, 11/12/2026, PR #26)
- **Un solo file per anno** (Calendario annuale e Budget › Archivio, «Scarica l’Excel del …»): fogli Giorni (aperture/chiusure, chiuso, budget ricavi, variazione ingressi %, evento, nota, presidio), Settimane (budget e consuntivo), Ingressi (mese × fascia × giorno), Periodi (orari, presidio, Money Time), Festività. Precompilato con i dati esistenti; compilabile anche da un'AI.
- **L'anno si legge dal file** (foglio «Anno»): a ottobre si può caricare l'anno successivo senza toccare quello in corso. Anteprima per area con l'anno di destinazione ben visibile, salvataggio unico dopo conferma con punto di ripristino. Nessun codice negozio obbligatorio (altro negozio = solo avviso). Settimane validate: orari e presidio protetti.
- **Trascinamento** del file in un'area grande (anche nell'import anagrafica). Il vecchio modello resta come «Modello solo produttività» per i file già compilati.

## Anagrafica completa in Excel: reparti + dipendenti (T-267, 10/12/2026, PR #26)
- **Un solo file per tutto il negozio**: il modello Excel ha ora i fogli «Reparti» (conta nel presidio di sala, pianificato da Colab, reparto cassa, festivi), «Fasce reparto» (minimo, desiderato, inderogabile per feriali, singolo giorno, sabato, domenica, festivi) e «Regole reparto» (minimo attivo, obbligatorio/preferibile/generale, copertura accettata, preferenze per Colab), oltre a «Dipendenti» e «Turni ABC». Elenchi a valori fissi in Excel; matricole e orari come testo.
- **Ordine di importazione** reparti → dipendenti → reparti abilitati → turni A/B/C. Un reparto citato in Dipendenti ma non configurato dà **un solo avviso** con la proposta di crearlo (casella di conferma), non un errore per riga.
- **Reparti esistenti**: anteprima delle sole differenze e salvataggio dopo conferma. Duplicati e incoerenze bloccano l'importazione; si salva tutto o niente, con un punto di ripristino prima.
- **Esporta anagrafica in Excel** (Dipendenti e contratti › Excel e reparti): stesso formato del modello, ricostruisce reparti e dipendenti in un database vuoto.

## 97.0.0 — revisione interfaccia UX-01…UX-21 (10/12/2026, PR #26, dettagli in `docs/AUDIT_UI_97.md` e `docs/PIANO_UNICO.md` §9)
- **Settimana non generata**: celle «—» (riposo solo con R), criticità «in attesa», Valida/Pubblica/Anteprima/CSV disattivati con il motivo solo se la settimana non ha turni (UX-16, UX-18). Stato della settimana unico (fasi A–G) in tutte le schermate (UX-01). Orari a 24 ore (UX-06).
- **Salvataggi** (UX-21, UX-04, UX-20): salvataggio automatico unico; punti di ripristino automatici (ultimi 30 + uno al mese per 12 mesi) con motivo e contenuto; ripristino selettivo (tutto, una settimana, persone e contratti, ferie e assenze, regole e calendario) con le differenze e un punto di ripristino prima; «Zona pericolosa» in Backup (cancella settimana, reset totale o tranne persone e regole) con conferma scritta; tolti import/export JSON vecchi; restano copia completa su file e import da versioni precedenti.
- **Budget della settimana** nel Calendario annuale (UX-02); impostazioni del calcolo dentro «Genera con Colab» › Impostazioni avanzate, tempo B predefinito 12 minuti ovunque (UX-03).
- **Report** con un solo filtro periodo/persona ed esportazioni raccolte (UX-19). Scheda persona in sezioni richiudibili e «Ordina per» (UX-11); reparto con 3 domande in chiaro e «Avanzate» (UX-12); calendario con simboli e legenda (UX-13); «Ferie e assenze» (UX-15); selettore settimana sul titolo (UX-05); messaggi in italiano operativo (UX-07); Home senza schede ridondanti (UX-10).

## Copertura per reparto in Pianificazione turni (T-280) — secondo collaudo Ravenna, punti 2–6
- **Presidio generale / Presidio per reparto** nella pagina Pianificazione turni (D-280). Vista giorno: una riga per reparto, una casella per fascia di 15 minuti con il numero di persone realmente assegnate; rosso = minimo obbligatorio non rispettato, arancione a righe = minimo preferibile non rispettato, arancione = desiderato non raggiunto, verde = coperto, grigio = non richiesto o regola disattivata (mai verde).
- **Dettaglio reparto**: curve minimo/desiderato/pianificato, % di copertura, ore-persona mancanti (al minimo e al desiderato) ed eccedenti, fasce scoperte, persone assegnate (anche da altri reparti). Clic su una fascia: minimo, desiderato, assegnate, esito e chi può coprire (solo abilitati) con l'effetto sul reparto di provenienza; «Sposta in … hh–hh» e «riporta in …» (D-281).
- **Matrice settimanale** reparti × giorni (% e ore-persona mancanti, ⛔ e «!»); clic apre il giorno sul reparto.
- **Filtri** della griglia e della vista giorno: tutti, del reparto, assegnati al reparto (reparto effettivo), abilitati, spostati. Tratti in altri reparti visibili nella cella e come barra a righe nella vista giorno.
- **Reparto del giorno (✎) ora conta** nel presidio e nel controllo (BUG-280). Tabella oraria con criterio dichiarato e totale coerente con «Obiettivo non coperto» (BUG-281).
## Colab senza cercare i file (T-200, richiesta di Marco 08/12)
- **Cartella unica «Documenti › Gestione Orari PV › Colab»** con il notebook e il file della settimana (`scheduler_input_<settimana>.json`). Dopo «Crea il file per Colab» la cartella si apre con il file già selezionato, pronto da trascinare su Colab.
- **Percorsi in pagina** (Genera con Colab): «Copia percorso» (si incolla nel campo «Nome file» della finestra di scelta) e «Mostra il file», per notebook e file.
- **Notebook NB-96.2 (include anche il motore v96.1)**: riquadro «Trascina qui il file» al posto del solo pulsante di Colab (se non funziona resta il pulsante standard). Motore invariato.
- **Import**: area visibile «Trascina qui lo ZIP»; i risultati nella cartella Download sono riconosciuti dall'identificativo del calcolo (nome dello ZIP) e abbinati ai calcoli della settimana, con «Importa questo risultato» (D-204). Resta la scelta manuale.

## Copertura dei reparti e pulizia del menu (T-180, T-182) — nella versione unica di collaudo
- **Elimina reparto funziona anche con persone assegnate** (BUG-180): prima il pulsante era disattivato e il motivo si vedeva solo passando col mouse. Ora chiede dove spostare le persone e spiega cosa succede a fasce, abilitazioni e turni già scritti.
- **Le ore bastano per i minimi?** (D-180): in Regole › Reparti, per ogni reparto ore richieste dai minimi, ore coperte al massimo con contratti, ferie e assenze della settimana, ore mancanti, percentuale e fasce scoperte; con le due strade: cambiare le fasce o accettare una copertura ridotta.
- **Copertura ridotta accettata** (D-180): per reparto, 90/80/70/60/50% delle ore del minimo nella settimana. Colab (motore v96.1, notebook NB-96.1) garantisce la quota; «Verifica e pubblica» blocca solo se la quota non è raggiunta. Il controllo prima di Colab segnala «Copertura ridotta non raggiungibile» se nemmeno la quota è possibile.
- **Minimo e desiderato spiegati** sotto la tabella delle fasce.
- **Menu** (T-182): icone monocromatiche; «Importa dati» diventa «Apri archivio dati…» e avvisa che sostituisce tutti i dati (con backup); finestra Backup senza «Scheduler». Inventario delle altre schermate vecchie: `docs/MENU_E_SCHERMATE_VECCHIE.md`.

## 96 (in preparazione, nella versione unica di collaudo) — curva ingressi, obiettivi e Money Time (T-100)
Collaudo v95 punti 2–6, 33, 34, 37. Dettagli, regole e numeri in `docs/CURVA_V96.md`.
- **Obiettivi per fascia anche senza budget (BUG-100, D-100)**: calcolati dalle ore disponibili (contratti meno ferie/assenze del presidio commerciale) distribuite sulla curva ingressi, partendo dal minimo e senza superare le persone presenti. Prima, con FTE budget 0, Colab riceveva solo il minimo in ogni fascia.
- **Automatici e manuali (D-101)**: colonna Obiettivo nella vista giorno (vuoto = automatico), origine di ogni valore, avviso se l'automatico è cambiato, «Ripristina il calcolo automatico» per giorno o settimana.
- **Grafici (punto 4)**: settimana intera, media per ora, giorno, confronto; serie accendibili; quote ingressi/ore per giorno e weekend.
- **Prima/dopo (D-104)**: fotografia salvata a ogni file per Colab, presidio generato aggiunto all'importazione, confronto con indicatori.
- **Money Time unico (D-102)**: stessa regola ovunque; automatico/misto/manuale, soglie feriali e weekend, picco del giorno o della settimana, eccezioni della sola settimana.
- **Controllo prima del file per Colab (D-103)**: riepilogo ore nella pagina Colab; finestra solo se gli obiettivi coincidono con i minimi o ci sono manuali da rivedere.
- **Indicatori (BUG-101/102, D-105)**: «Non disponibile» al posto di 0%/100% senza dato; `pct_ccnl` corretto; copertura Money Time e minimi di reparto.
- **Motore v96.0 (D-106)**: pesi invariati; nuova opzione `peso_giorno_v100` provata con benchmark, peggiora, lasciata spenta.

## Revisione dopo il collaudo reale 95 (Ravenna) — equità e persone da pianificare (punti 14, 17–24, 38; T-140)
- **Esclusi dal presidio ora hanno un orario** (BUG-140): prima «escluso dal presidio» toglieva la persona dal calcolo (a Ravenna 8 persone, 210 h). Ora riceve le sue ore e non conta nel presidio commerciale. Nella scheda dipendente, sezione «Pianificazione e presidio»: «Chi pianifica i turni» (Automatica (Colab) / A mano dal direttore / Temporaneamente non disponibile) e «Non conta nel presidio commerciale». **Attenzione**: chi scrive da sé i propri turni (es. direttore escluso dal presidio) va impostato «A mano», altrimenti Colab lo completa fino alle ore di contratto.
- **Prepara la settimana › Persone da pianificare**: persone totali, da Colab, a mano, non pianificate con il motivo, fuori presidio, ore di contratto, ore già scritte a mano, ore residue e ore che non entrano nei giorni rimasti.
- **Equità delle rotazioni** (BUG-141…144): confronto proporzionale alle occasioni reali (nuovi assunti, ferie, assenze, contratti weekend e non disponibili nel weekend senza debiti), costo centrato sulla media (non spinge più le persone fuori dal weekend), riequilibrio graduale a fasce, domeniche di fila, cambio anno con finestra di 8 settimane e riporto del 25%. Nuovo livello «equità» nel calcolo: a parità di copertura decide chi fa sabato, domenica, mattine, pomeriggi, spezzati, aperture, chiusure, con i turni scritti a mano contati. Equità «HARD» = peso triplo, non più vincolo.
- **Preferenze di riposo** rispettate ogni volta che non tolgono copertura (prima quasi mai).
- **Storico**: alla validazione registra anche mattine, pomeriggi, intermedi, festività, disponibilità del weekend, weekend libero, contratto della settimana.
- **Report e storico › Equità e rotazioni**: tabella comparativa per settimana, mese, trimestre, anno, periodo personalizzato o storico pluriennale, con valore atteso, scostamento, periodo di presenza ed evidenza dei soli squilibri significativi (o giustificati da vincoli).
- Motore e notebook Colab aggiornati insieme (stesso codice).

## 95.0.0 — versione unica di collaudo (non rilasciata)

### Collaudo reale 95.0.0 (Ravenna), punti 7–13 e 39 — import dei risultati e calcolo su Colab
- **Risultato di un calcolo precedente importabile** (BUG-121): ogni file per Colab è registrato con la sua mappa dei nomi e l'impronta dei dati. Il risultato del primo calcolo si importa anche dopo averne creato un secondo; se i dati sono cambiati il programma dice cosa (assenze/persone: bloccato; turni a mano, regole, ingressi: chiede conferma).
- **Calcoli fatti con la 95.0.0** (come quello di Ravenna): premi «Crea il file per Colab» e reimporta lo ZIP; se i dati sono identici il risultato viene recuperato senza rifare il calcolo.
- **ZIP diretto**: si sceglie (o si trascina) lo ZIP scaricato da Colab, anche se il file è in una cartella; ZIP con più risultati o prova pilota respinti con il motivo. Avviso se si crea due volte lo stesso file.
- **Import tutto o niente**: se il salvataggio fallisce, la griglia torna com'era.
- **Storico dei calcoli**: stati «Input creato · risultato non ancora acquisito», «Risultato disponibile · Completo / Completo con avvisi / Parziale / Non utilizzabile», «Importato (soluzione A/B)», «Sostituito», «Dati cambiati dopo il calcolo», «Non più compatibile»; mai «in esecuzione». «Dettagli» con file, versioni, mappa, esito, miglioramento dalla prima soluzione.
- **Colab**: versioni di programma, notebook (NB-96.0), motore (v95.0) e protocollo stampate e controllate prima del calcolo; cruscotto aggiornato con prima soluzione completa, miglioramenti, copertura fabbisogno e Money Time, grafico; durata Rapida / Bilanciata (predefinita) / Approfondita / Personalizzata; ■ ferma il calcolo tenendo la migliore soluzione; cella per riscaricare lo ZIP.
- Pannello avvisi: il controllo turno + ferie nello stesso giorno andava in errore (BUG-120).
Riunisce in un solo programma le modifiche dalle fasi 8–12 e dal collaudo 91.0.0 (PR #13 domeniche e «Prepara la settimana», #14 Zucchetti, #15 turni A/B/C, #16 presidi per reparto con motore v95.0, #17 settimane e stati A–G). Il numero di versione cambia da 91.0.0 a 95.0.0 per distinguere l'installazione di collaudo: all'aggiornamento al primo avvio il programma crea da solo una copia protetta del database (`PROTETTO_da_91.0.0_a_95.0.0_….db` nella cartella dei backup).
- **Domeniche libere (D-73)**: «Prepara la settimana» non chiede più a chi dare la domenica (prima 40 proposte, una per persona, senza storico). Mostra solo se il presidio permette domeniche libere; le assegna Colab con l'equità, il massimo di 2 al mese, giorno libero fisso e chiavi. Per decidere tu un riposo: «R» in griglia.
- **Scheda dipendente**: «Turni della settimana» mostra «—» per i giorni non ancora pianificati; «riposo» solo dove c'è «R». «Giorni lavorativi a settimana» 0 = automatico.
- **Reparto da assegnare**: una persona con reparto «DA ASSEGNARE», vuoto o non esistente compare tra i «Dati da completare» (non blocca il file per Colab).
- Integrazione: in «Prepara la settimana» il controllo che evita di ridisegnare la pagina tiene conto sia della settimana (PR #17) sia degli errori raggruppati (PR #15); nella PR #17 la riga era rimasta dentro un commento e la pagina si ridisegnava sempre.

### Revisione dopo il collaudo reale v95 — interfaccia unica (T-160, T-161)
- **Viste classiche rimosse** (D-160): nessun pulsante «Vista classica» né «Barra della versione precedente». Inventario in `docs/VISTE_CLASSICHE.md`.
- **Funzioni portate nella nuova interfaccia**: nota e reparto del giorno, «Stampa giorno» e «+ Vincolo» nella vista giorno; «Strumenti» del calendario (controlla, allinea, copia, esporta rotazioni) e ore di assenza mese/anno; causali in Regole e presidi; opzioni avanzate dei reparti (prestiti, continuità, priorità).
- **Impostazioni del negozio** (D-161): dati del negozio e ore di un tempo pieno in Regole e presidi › Negozio, con spiegazione e conferma.

### Collaudo 91.0.0, punti 3 e 4 — file per Colab bloccato dai turni A/B/C, errori leggibili
- **Causa reale al posto di «formato non valido»**: il controllo indicava «formato non valido (e2=16:00, u2=20:00)» anche quando l'orario era scritto bene e il problema era l'ordine delle fasce (seconda fascia uguale o dentro la prima, turno scritto solo nella seconda fascia, fasce in ordine inverso o sovrapposte). Ora ogni riga dice cosa non va, con entrambe le fasce (BUG-017).
- **«Normalizza automaticamente»** in «Prepara la settimana»: sistema da solo i casi con significato certo (spazi e caratteri invisibili, «9.00», «0900», orari Excel, turno solo in seconda fascia, fascia ripetuta, fasce invertite) senza cambiare le ore di lavoro; ogni modifica è registrata con il valore precedente. Un turno scritto due volte non conta più doppie ore per Colab.
- **Errori raggruppati**: «Sono stati rilevati N valori orari da sistemare…», con problema, perché, dati interessati, dove intervenire, cosa modificare, come verificare; «Correggi» apre la scheda del dipendente sul campo da modificare; il controllo si ripete da solo dopo ogni salvataggio. Niente più «Dove correggere: Vedi il messaggio».
- La scheda dipendente non salva più fasce sovrapposte o invertite, e spiega perché.

### Fase 12 — Presidi per reparto a fasce (programma + motore v95.0)
- **Regole e presidi › Reparti riprogettato**: elenco dei reparti a sinistra, pannello del reparto scelto a destra, settimana grafica con minimo e desiderato per giorno (festivi segnati ★). Sostituisce la tabella a 10 colonne (Persone, Minimo, Persone minime, Dalle, Alle, Target, Solo cassa, Escluso, Righe).
- **Per ogni reparto**: regola attiva/spenta per ora (le fasce restano salvate), obbligatoria / preferibile / come la regola generale, conta o no nel presidio commerciale, pianificato o no da Colab, reparto cassa, persone assegnate e abilitate (abilitazione cambiabile con un clic).
- **Fasce di presidio** con Dalle, Alle (al quarto d'ora; vuoto = apertura/chiusura), minimo e desiderato; più fasce nello stesso giorno; feriali Lun–Ven con fasce proprie per singolo giorno, sabato, domenica, festivi («come la domenica», «come il giorno», «nessuna fascia» o fasce proprie). Controlli con spiegazione: orari non validi, fasce sovrapposte, desiderato sotto il minimo.
- **Copia** delle fasce su altri giorni e da un altro reparto.
- **Migrazione automatica senza perdite**: minimo, Dalle/Alle, griglia ora per ora e target storici diventano fasce; i campi storici restano salvati; una modifica fatta dalla vista classica viene ripresa (vale l'ultima). Il «Target» uguale a «Righe», scritto in automatico dalla vista classica, non è più mandato a Colab come obiettivo (D-68).
- **Motore v95.0**: legge le fasce per data (`fasce_v95`), il desiderato per fascia e la modalità del singolo reparto; i file senza fasce funzionano come prima. Controllo fattibilità, «Verifica e pubblica» e verificatore indipendente usano le stesse fasce.
- **Festività corrette**: Pasqua e Pasquetta cadevano un giorno prima (ora UTC); fonte unica `festivi95.js`.
### Fase 12 — settimane e stati A–G (collaudo 91.0.0, punti 5 e 7)
- **Scelta della settimana** («Settimane ▾» nella barra, «Cambia settimana» in Home e in Prepara la settimana): settimana corrente, prossima, prima da pianificare (proposta automatica: la prima futura non validata né pubblicata), giorno dal calendario, numero di settimana + anno, elenco di 17 settimane (e quelle con dati entro un anno) con la fase di ognuna.
- **Passaggio dicembre → gennaio**: numerazione ISO (28 dic 2026 – 3 gen 2027 = settimana 53 del 2026), etichette con due anni, date sempre locali (nessuno slittamento con ora legale/solare); settimana inesistente (53 del 2027) = messaggio chiaro.
- **Ogni settimana tiene i suoi dati**: verificato che budget, ingressi, turni, decisioni di «Prepara la settimana», ferie e storico rotazioni non passano da una settimana all'altra e tornano al rientro.
- **Fasi della settimana A–G** (non iniziata, in compilazione, dati da completare, da controllare, con criticità, validata, pubblicata) nella barra, in Home e in «Verifica e pubblica».
- **Settimana vuota senza decine di errori**: nelle fasi A–C i controlli che dipendono dai turni (coperture, chiavi, ore) sono «in attesa» e raggruppati; si vede l'elenco di cosa manca con il pulsante «Apri». I dati veramente mancanti (es. matricola) restano visibili. Validazione e pubblicazione restano bloccate come prima.
- **Criticità raggruppate per tipo** (errori tecnici, dati mancanti, errori nei turni, coperture insufficienti, preferenze ed equità, avvisi), ognuna con problema, perché, dati interessati, dove intervenire, cosa modificare, come verificare e «Correggi».
- Prepara la settimana resta aperta e aggiornata quando si cambia settimana (prima si passava a «Genera con Colab» e il titolo poteva restare sulla settimana precedente).

### Fase 11 — «Prepara la settimana» (programma + motore)
- **Esportazione Zucchetti (D-66)**: matricola, codice causale e orari validi sono mostrati come «Sempre obbligatoria» con il motivo, senza selettori che il programma ignorava; il formato data scelto in «Regole» ora è quello usato nel CSV (prima non veniva applicato), resta dopo la chiusura e rende il profilo «da verificare»; in «Verifica e pubblica» una settimana vuota mostra «Niente da esportare» e non più «Controllo formale senza errori»; il CSV per Zucchetti si scarica solo da una settimana validata o pubblicata (il CSV di controllo resta sempre disponibile).
- **Nuova schermata «Prepara la settimana»** (da Home, da «Verifica dati e regole» e da «Crea il file per Colab» quando c'è una mancanza certa): prima le decisioni, dettagli espandibili, aggiornamento immediato senza Colab. Esito: «Mancanza certa», «Obiettivo a rischio», «Dati da completare», «Nessuna impossibilità evidente».
- **Una riga per problema**, es. «Sabato 17–19 · Cassa · Minimo 3 · Al massimo 2 disponibili · Manca 1 persona»; ore della settimana separate dalle persone per fascia («Servono 50 h-persona · Utilizzabili al massimo 48 h · Mancano almeno 2 h»), con la nota se lo straordinario B la copre. Cause ripetute raggruppate.
- **«Risolvi»**: assegna una persona abilitata (anche di un reparto secondario) o il direttore/vice/un collega escluso solo per quella fascia; prima della conferma mostra prima e dopo e le conseguenze (reparto di provenienza scoperto, chiavi, ore aggiunte, regole). Oppure apre richiesta/turno, cambia il minimo solo per quella fascia e settimana, o **prende atto** (il minimo resta, la segnalazione resta, Colab produce una proposta parziale). Tutto salvato nella settimana, annullabile, in sola lettura se la settimana è validata o pubblicata.
- **Riposi e domeniche libere secondo equità**: proposte con motivo leggibile; «Lascia come preferenza» (indicazione al motore) o «Conferma e blocca» («R» vincolante) con avviso se nasce una mancanza certa (es. domenica senza chiavi).
- **Orario finale coerente con la decisione**: «Verifica e pubblica» accetta la copertura decisa (prima rifiutava il direttore in cassa) e la contesta di nuovo se la decisione viene annullata.
- Motore v94.0: con tempi brevi l'orario completo ha fino al 60% del tempo (prima 35%): org10 a 10-15 s da 6/10 a 10/10 completi; il controllo preliminare conta chi ha un turno scritto a mano (prima poteva dichiarare impossibile un orario possibile).
- «Crea il file per Colab» subito dopo l'apertura del programma non fallisce più («identificativo del calcolo mancante»).
- **Cassa solo per chi è abilitato**: anche direttore e vice possono coprire la cassa solo se abilitati (D-63).
- **Al massimo 2 domeniche di riposo nel mese**: niente proposta né blocco della terza; il calcolo fa lavorare la domenica chi ha già 2 riposi nel mese; «Verifica e pubblica» segnala persona e date (D-64).
- **Domenica obbligatoria senza sorprese su Colab**: chi ha un giorno libero fisso la domenica o non è disponibile nel weekend non viene obbligato (e quelle domeniche non contano come riposi); se la domenica obbligatoria non si può pianificare, «Prepara la settimana» lo dice con persona e causa. Le domeniche libere non vengono più negate per un problema della domenica che il riposo non peggiora (D-65).

### Fase 10 — turni manuali affidabili, esito del calcolo, importazione sicura (programma + motore)
- **Esito chiaro dopo Colab**: «Orario completo», «Orario parziale con mancanze dichiarate», «Nessun orario trovato nel tempo disponibile» (non significa che manchino persone), «Orario impossibile con i dati attuali» (con i turni a mano da correggere), «Errore tecnico». Il notebook lo stampa con persone con turno, ore, scoperture e tempo del primo orario completo.
- **Un risultato senza orario non tocca l'orario presente**: niente sostituzione, niente backup d'importazione, finestra con motivo e cosa fare. Prima una griglia vuota poteva cancellare la settimana.
- **Meno griglie vuote**: se il primo passaggio (35% del tempo) non trova l'orario completo, il secondo passaggio non si ferma senza orario ma continua per un tempo di garanzia; la «soluzione d'emergenza» vuota non viene più restituita. Prova sintetica a 10-15 s: griglie vuote da 5 su 10 a 0 su 10.
- **«R» = riposo deciso** nella griglia (bloccato per Colab); cella vuota = giorno che il calcolo può usare.
- **Turni inseriti a mano**: controllati prima di Colab (persona, giorno, fascia, regola) e contati una volta sola in aperture, chiusure, spezzati e weekend.
- **Obiettivi commerciali** non raggiungibili mostrati a parte: non bloccano il file; i minimi obbligatori sì.
- **Storico rotazioni**: solo settimane precedenti dello stesso anno della settimana; stessa definizione di apertura, chiusura e spezzato nel programma e nel motore. Gli orari calcolati possono cambiare leggermente rispetto alla versione precedente.

### Fase 9 — controllo di fattibilità e coperture del direttore (programma + motore)
- **Controllo prima di Colab** (al «Controllo» e all'esportazione): fasce in cui un minimo di negozio o di reparto non può essere rispettato (con minimo, persone utilizzabili, nomi degli assenti e motivo, persone già necessarie in altri reparti alla stessa ora), giorni e settimane in cui le ore disponibili non bastano, cassa oltre il limite, chiavi, ore di contratto non pianificabili. Le ore di una persona usate dal reparto principale non vengono contate di nuovo nell'altro reparto abilitato. Ogni problema dice dove correggere.
- **Prima generale, poi questa settimana**: la finestra mostra i problemi che ci sarebbero anche con tutti presenti e, separatamente, quelli dovuti a ferie, malattie, permessi e indisponibilità della settimana.
- **«Risolvi» su una scopertura**: «Assegna copertura per questa fascia» (anche direttore, vice, persone fuori presidio), «Modifica una richiesta o un turno», «Modifica il minimo per questa fascia» (solo questa settimana). Il controllo si ricalcola subito; la scelta è vincolante per Colab (turno bloccato con la copertura) e riconosciuta dal motore, dal verificatore e da «Verifica e pubblica».
- Motore: i controlli preliminari contano le coperture assegnate e i turni bloccati nei minimi di reparto (prima l'orario completo veniva escluso per errore).

### Fase 8 — motore Colab v91 (solo motore, notebook, export e test; interfaccia invariata)
- **Obiettivi in ordine di priorità** invece di un'unica somma pesata: prima obblighi (minimi negozio/reparto/cassa, ore, riposi, chiavi), poi fabbisogno commerciale con **Money Time a peso doppio**, poi qualità (continuità di reparto, spezzati, equità, preferenze). La modalità precedente resta selezionabile (`solver_strategy.obiettivo = "pesato"`).
- **Diagnostica**: prima del calcolo il motore verifica se le ore disponibili bastano (per persona, reparto, cassa, presidio) e, se l'orario completo è impossibile, lo dice con il motivo (es. «CASSA: servono 68 ore … al massimo 62»). Il notebook stampa i motivi; sono salvati in `diagnostics.tentativo_completo_v91`.
- **Tempi**: la prima soluzione completa è attesa entro il 35% del tempo; se non arriva il motore prepara l'orario con mancanze e riparte da quello per cercare l'orario completo. Se l'orario completo è dimostrato impossibile, la soluzione con mancanze riceve tutto il tempo residuo.
- **Soluzione B**: parte dalla A; se l'orario completo con straordinario non arriva, produce «B con mancanze» (lo straordinario resta sempre entro il tetto autorizzato) invece di nessun orario.
- **Continuità**: l'obiettivo di reparto oltre il minimo diventa una preferenza (livello 3), niente più frammenti di reparto da 15 minuti; nessun premio agli spezzati che non aggiungono copertura.
- **Export**: il file per Colab include le fasce Money Time (`config.money_time`, stessa regola della Produttività).
- **Regole**: il limite generale «Massimo ore cassa settimanali» della pagina Regole ora è applicato da motore e controllo (0 = nessun limite, come scritto nella pagina).
- Correzioni: fasce di reparto oltre la seconda perse nell'output (BUG-014); nessuna spiegazione e nessuna B quando l'orario completo non era possibile (BUG-015); limite ore cassa generale ignorato (BUG-016).
- **Regole effettive (T-50)**: riposi minimi full time / part time della pagina Regole applicati da motore e controllo; turni preferiti e «stabilità turni» tornano a pesare come prima (livello fabbisogno); peso «reparto abituale» della pagina applicato; passo dello straordinario B e «riposi consecutivi preferiti» letti. Le opzioni di strategia non implementate sono elencate nell'output e nel notebook, mai ignorate in silenzio. Il file per Colab include le ore full time del negozio.
- **Versione pilota `v91.1_PILOTA`** (T-51): nel notebook l'opzione «CONFRONTO_PILOTA» confronta l'orario scritto a mano con l'orario v91 calcolato da zero sulla stessa settimana (minimi per fascia e reparto, Money Time, ore extra, spezzati, cambi reparto, correzioni necessarie). Il risultato non è importabile. Istruzioni in `docs/PILOTA_FORLI.md`.
- **Tempo del primo orario completo**: il notebook stampa «Primo orario completo dopo X s (tempo impostato Y s)» oppure «Orario completo NON trovato entro il tempo impostato»; lo stesso dato è nel confronto pilota. Serve a capire se il tempo di calcolo impostato è adeguato.
- **Perché e dove correggere**: dopo ogni calcolo il notebook elenca i problemi dell'orario (minimi di negozio e reparto scoperti raggruppati per fascia, chiavi, regole violate, ore sotto/oltre contratto) con la causa misurata sui dati e la pagina/campo del programma da correggere; stesso elenco in `problemi_e_correzioni.md` nello ZIP. Orario completo = «Nessun problema».
- Benchmark riproducibili su dati sintetici (`desktop/tests/bench/`), verificatore indipendente e controllo del programma sugli stessi orari; risultati in `TEST_REPORT.md`.

### Fase 7 — completamento della riprogettazione
- **Budget e produttività** completa nella nuova pagina, quattro schede:
  - *Settimana*: ricavi, ore e produttività budget / pianificata / consuntiva; tabella per giorno con presenti, ore, ricavi, €/h, assenze non retribuite, ferie e permessi, festività; budget (libro annuale), **stima della settimana** (FTE da contratti o manuale, ore effettive stimate), consuntivo ufficiale; avviso chiavi e fasce senza ingressi.
  - *Ingressi e obiettivi*: per ogni giorno grafico e confronto per fascia (ingressi modificabili, minimo, obiettivo, budget, stima, pianificati, massimo, scarto, Money Time), incolla da Excel, eventi della data, «Vedi nella pianificazione»; per la settimana matrice ingressi o pianificati/obiettivo.
  - *Obiettivi giornalieri*: fonte vendite, previsione, correzioni promo/traffico/turismo/evento, ore raccomandate, «Applica» per giorno o settimana.
  - *Archivio annuale ed Excel* invariato.
- **Orari di apertura in un solo punto** (Regole e presidi + eccezioni per data). I database precedenti vengono migrati all'apertura senza perdere dati; se la Produttività usava orari diversi, il programma propone di trasformarli in eccezioni per quelle date.
- **Un solo presidio minimo** (Regole e presidi), usato anche dalla Produttività.
- **Obiettivo per fascia identico** in Produttività, vista giorno della pianificazione e file per Colab.
- **Barra superiore unica**: settimana con frecce, stato (apre Verifica e pubblica), salvataggio, annulla/ripeti, menu «Altro» per settimana, stampe ed esportazioni, svuota e guida. Eliminati i doppioni («Controllo completo», Regole, Backup, Importa, Impostazioni, Richieste, Zucchetti, ricarica output) e la seconda barra.
- **Regole e presidi**: elenco degli argomenti con riassunto e un solo editor aperto (da 116 a 36 comandi visibili).
- Correzioni: «Applica» degli obiettivi giornalieri ignorava promo/traffico/turismo/evento (BUG-010); obiettivo mostrato diverso da quello inviato a Colab (BUG-011); consuntivo parziale confrontato con il budget dell'intera settimana (BUG-012); due minimi di presidio (BUG-013).
- Le viste classiche restano disponibili («Vista classica» in ogni pagina, «Barra della versione precedente» nel menu Altro) fino al collaudo.

## 90.0.0 — in sviluppo (non rilasciata)
### Fase 6 — revisione completa dell'interfaccia
- **Pianificazione turni**: una griglia per tutta la settimana (persone × giorni, raggruppate per reparto) con ore, contratto e Δ per persona e totali per giorno. Si scrive direttamente nella cella: «9-13 15-20», «ferie», «mal», «R» per riposo, la lettera del turno standard. Invio salva e scende, Tab va a destra, frecce per muoversi, Canc svuota, Esc annulla. Un valore non valido viene spiegato e non salvato.
- **Vista giorno**: turni su linea del tempo e, in alto, la copertura per fascia (presenti, minimo, fabbisogno della produttività), con tabella delle fasce e criticità del giorno. Stessi numeri del controllo.
- **Budget e produttività** a schede: Settimana (KPI, giorni, budget e consuntivo), Ingressi e fabbisogno, Archivio annuale ed Excel.
- **Dipendenti e contratti**: elenco con ricerca e scheda modificabile accanto; import Excel e scheda completa restano disponibili.
- **Ferie e calendario**: matrice del mese per tutte le persone, inserimento rapido, approvazione delle richieste in attesa.
- **Regole e presidi** in 4 schede: apertura e presidio, reparti, regole dei turni (modalità e limiti sulla stessa riga), calcolo e controlli.
- **Genera con Colab** in 3 passi con stato e blocchi da risolvere; **Verifica e pubblica** con stato, esito del controllo per area e uscite Zucchetti/stampa/backup.
- **Report e storico**: intestazione e schede comuni (storico per persona, note, riepilogo stampabile). «Riepilogo settimana» non è più una voce di menu.
- Ogni sezione ha la stessa intestazione e il pulsante «Vista classica» per tornare alla schermata precedente.
- Correzioni: orari di apertura e presidio minimo salvati in entrambi i punti letti dal programma (BUG-007, BUG-008); annulla/ripeti non cambia più vista (BUG-009).


## 89.0.0 — in sviluppo (non rilasciata)
### Fase 5 — nuova interfaccia (concept A)
- Menu laterale per aree: A Configurazione, B Pianificazione periodica, C Settimana, D Controllo di gestione, E Amministrazione. Comprimibile; ricerca Ctrl+K di schermate, giorni, persone e azioni.
- Nuova Home: persone, ore pianificate e da contratto, assenze, straordinari e ore mancanti, produttività, presidio scoperto, ricavi budget, criticità raggruppate con «Risolvi» che apre la schermata giusta, avanzamento e prossima azione. Si aggiorna da sola quando cambiano i dati.
- Impostazioni: ore settimanali di un tempo pieno (default 40) modificabili, con ricalcolo FTE.
- Correzioni: dopo l'avvio o un cambio settimana il programma non riporta più alla Home da solo; i ricavi "4.200" negli indicatori della pianificazione valevano 4,2 € (ora 4.200 €); indicatori senza frasi al posto dei valori; conteggio criticità unico.
- Design system (`DESIGN_SYSTEM.md`).

### Fase 4 — concept interfaccia
- Tre prototipi navigabili con dati sintetici (`desktop/concepts/`, non inclusi nel setup) e valutazione: scelto il concept A «Aree».

### Fase 2 — calcoli e dati
- Ore di turno da un'unica regola (`hours.js`), identica al controllo del server: 4 fasce, fine 24:00 ammessa,
  turni a cavallo di mezzanotte segnalati come non validi (prima, a seconda della schermata, 0 h, 4 h o 6 h).
- "1.420" nei ricavi vale 1420 € ovunque (un solo riconoscimento dei numeri).
- Ore full-time configurabili per negozio (default 40) usate da tutti i calcoli FTE.
- Copia protetta del database a ogni aggiornamento di versione (prima solo una volta).
- Setup Windows unico (Inno): chiude il programma aperto, rimuove il vecchio canale ZIP e i collegamenti doppi,
  conserva sempre i dati; cancellazione dati solo con due conferme. Avvio automatico a fine installazione.
- Versione unica in `app/version.js` (finestra, server, setup, CI).
- "Scarica CSV controllo" usa il controllo Zucchetti attuale (prima una versione vecchia a 3 fasce); anteprima con 4 fasce.
- Valore "fuori scala" nella produttività: una sola conferma all'uscita dal campo; se rifiutato non viene salvato.
- Server: impostazioni modificabili solo da elenco chiuso; backup giornaliero con data locale; porta stabile; chiusura ordinata per il setup.

### Fase 1 — consolidamento
- Linea v0.15 Electron archiviata in `legacy/v0.15/`; import degli archivi `.pvdb` nella linea Desktop.
- Avvisi e pannello Alert in un'area laterale che non copre mai i comandi.
- Test automatici su ogni pull request.

## 88.1.0 — 2026-12-05
Linea Desktop locale (PR #1). Vedi `AUDIT_CLAUDE.md` per l'audit.
