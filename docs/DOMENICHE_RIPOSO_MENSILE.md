# Passaggio di consegne — riposi domenicali

Decisione operativa: da zero a due domeniche di riposo per persona nel mese civile. È un massimo, non un diritto o un obiettivo di ottimizzazione. Ferie e altre assenze registrate restano distinte dal riposo. Una domenica libera proposta non deve togliere la copertura obbligatoria di negozio, reparti, cassa, apertura o chiusura.

- Il conteggio usa la data della domenica, le settimane archiviate dello stesso mese (anche future) e la settimana corrente dal vivo; evita il doppio conteggio della copia archiviata. Un riposo esplicito è distinto da una cella vuota in bozza. Per una settimana validata/pubblicata, una domenica senza turno né causale è trattata come riposo se la persona ha lavorato nella settimana e il negozio era aperto.
- La preparazione scarta le proposte sopra il tetto e simula l'impatto sui minimi prima di proporre o bloccare un riposo. La simulazione locale individua carenze dimostrabili; la fattibilità dei turni resta compito del solver.
- L'export trasmette solo l'indicatore per dipendente, senza aggiungere uno storico nominativo. Il motore A/B lo applica come vincolo. Il controllo finale segnala persona e date se il tetto viene superato. Nessun riposo già confermato viene cancellato automaticamente.
- Il notebook include lo stesso codice del motore. Usare programma e notebook dello stesso commit. La correzione cassa di 6c771a8 resta parte della PR.
- Limiti: gli archivi mancanti o non compilati non consentono di ricostruire riposi pregressi; il conteggio non prova che lo storico sia completo. Questa modifica non ritara l'equità annuale e non fissa un massimo di domeniche lavorate consecutive. Da provare su Windows/Edge e Colab reale, usando una copia del database di Forlì, senza pubblicare.

Comandi dalla cartella desktop: `node tests/test_domeniche_mese.js`, `node tests/test_prepara94.js`, `python tests/test_domeniche_mese.py`, `python tests/test_solver79.py`, `node tests/test_prepara94_ui.js`.

Verifica eseguita in Linux con dati sintetici: tutti i comandi sopra superati, compreso il percorso Chromium + SQLite + motore + import + controllo finale. Non eseguita l'intera suite del repository.

## Aggiornamento dopo la revisione (D-65, 2026-12-07)
- Il motore non impone la domenica a chi ha il giorno libero fisso la domenica, non è disponibile nel weekend o è indisponibile quel giorno: prima il calcolo risultava IMPOSSIBILE senza spiegazione (riprodotto con dati sintetici). Queste domeniche non contano come riposi del mese.
- «Prepara la settimana» segnala «Domenica obbligatoria non pianificabile» con persona e causa negli altri casi in cui la persona non può lavorare la domenica.
- Le proposte di domenica libera sono bloccate solo se il riposo crea o aggrava una mancanza, non per un problema della domenica già presente.
- Ripristinata nel test con browser la prova di proposta, preferenza, «R» e cella vuota. Suite completa eseguita: esito in `TEST_REPORT.md`.
