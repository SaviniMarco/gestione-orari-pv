# CHANGELOG.md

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
