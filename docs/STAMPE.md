# Stampe ed esportazioni (T-270, collaudo 11/12/2026)

Segnalazione di Marco: la finestra «Stampa / Esporta PDF» era poco chiara. Ogni voce aveva due pulsanti (Stampa e PDF), c'erano 9 colori diversi e la grafica era quella vecchia. Il pulsante PDF apriva comunque la stessa anteprima.

## Finestra unica «Stampa e PDF» (`app/stampe98.js`, `GOPVStampe`)
Si apre da **Verifica e pubblica › Stampa / PDF**, dal menu **Altro** della barra in alto e da **Report e storico › Esporta › Stampa o PDF della settimana…**.
C'è una riga per documento e un solo pulsante «Apri anteprima». Dall'anteprima si stampa oppure si sceglie «Salva come PDF» come stampante.

| Gruppo | Documento | Scelta | Funzione (index.html) |
|---|---|---|---|
| Orario della settimana | Tutti i giorni (un foglio per giorno) | — | `stampaSettimana` |
| | **Chi fa cosa nel giorno** (22/12, D-400): una riga per persona con turno, reparti e attività con orario; anche a schermo in Pianificazione › Giorno › Chi fa cosa | giorno o «tutti» | `stampaChiFaCosa98` (stampe98.js) |
| | Un giorno | giorno | `stampaGiorni(g)` (dai dati, 99.2.0) |
| | Riepilogo della settimana (ore per persona e giorno) | — | `stampaRiepilogo` |
| | Organizzazione delle attività (per giorno: attività, chi, orario) — EV-29 | — | `stampaAttivita98` (stampe98.js) |
| | Copertura per fascia (minimo, presenti in vendita, in attività, obiettivo, reparti sotto il minimo) — EV-29 | — | `stampaCopertura98` (stampe98.js) |
| | **Foglio per dipendente** (ciclo 2, 16/12): giornata fascia per fascia con reparto (↔ se non è il principale) e ◆ attività al loro posto, orario, ore e totale; una persona o tutte (un foglio a testa) | persona o «tutte» | `stampaPersona98` (stampe98.js) |
| | **Presenze per reparto** (ciclo 2, 16/12): per giorno, tabella reparto × ora (presenti per tutta l'ora / minimo, in rosso se sotto), totale negozio, chi c'è e quando in ogni reparto («da X» se arriva da un altro reparto), chi è in attività | giorno o «tutti» | `stampaReparti98` (stampe98.js) |
| | Note dei turni | — | `stampaNoteTab` |
| | Produttività | — | `stampaProd` |
| Persone | Calendario ferie e assenze (periodo, negozio o persona, tipi) | nella sua finestra | `apriStampaCalendarioAvanzata` |
| | Riepilogo assenze di una persona | persona | `stampaCalendarioDipendente(n)` |
| | Presenze e festività | nella sua finestra | `apriReportPresenze` |
| | Anagrafica dipendenti | — | `stampaDB` (riscritta in `stampe98.js`) |

- **Anagrafica**: prima copiava la schermata Dipendenti, con i pulsanti Modifica, le frecce e «Nuovo dipendente». Ora è una tabella pulita con matricola, cognome, nome, reparto, ore di contratto, giorni, riposi, orario e note, più la tabella delle causali.
- **Calendario ferie e assenze**: la finestra usa i colori del programma (prima l'intestazione era viola).

## Altre esportazioni (invariate)
- **Report e storico › Esporta**: stampa, PDF e CSV dello storico.
- **Verifica e pubblica › CSV Zucchetti**: solo per una settimana validata o pubblicata.
- **Configurazione › Excel unico del negozio**: tutti i dati inseriti a mano (`docs/EXCEL_UNICO.md`).
- **Dipendenti e contratti › Excel e reparti**: anagrafica in Excel.
- **Backup e ripristino**: copia completa su file.

Fonti delle due stampe nuove (nessun calcolo nuovo): orari = `GOPVWeek.model` (griglia), reparto per fascia = `GOPVWeekAudit.deptCoverage` (Presidio per reparto), attività = `GOPVRisorse.rowActivities`. Anteprime sullo scenario Ravenna: `node tests/ux/stampe.js <home> <uscita> persona:* reparto:LUN`.

Test: `tests/test_stampe98_ui.js` (14 documenti), `tests/test_chifacosa2212_ui.js`.
