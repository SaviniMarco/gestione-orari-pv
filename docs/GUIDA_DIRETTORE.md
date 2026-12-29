# Guida operativa del direttore — Gestione Orari PV 99.7

Il menu ha tre parti: **La settimana** (cinque passi, sempre nello stesso ordine), **La base** (quello che si imposta una
volta) e **Archivio**. In alto, nelle pagine della settimana, la barra dei cinque passi dice a che punto sei.

## 1. La base (una volta, poi solo quando cambia qualcosa)
- **Negozio e orari**: dati del negozio, aperture della settimana tipo, ingresso anticipato e uscita dopo la chiusura.
- **Dipendenti**: ore, giorni, reparto, chiavi, attività abilitate. **Reparti**: per ogni fascia Minimo e Vorrei, fissi o in percentuale.
- **Regole**, **Budget e ingressi**, **Lavori ricorrenti**.
- Più veloce: **Excel unico del negozio** (scarica, compila, ricarica: vuoto = invariato, «-» cancella).

## 2. Passi 1 e 2: Giorni e orari, Assenze e lavori
- **Giorni e orari**: aperture, giorni chiusi, ingressi anticipati di questa settimana. Quello che cambi vale solo per quelle date.
- **Assenze e lavori**: chi manca e i lavori in programma. Nella scheda **Ferie e assenze** una richiesta «da approvare» mostra
  **«Se la approvi»**: persone, chiavi, ore disponibili contro il minimo e **periodi alternativi**. Il programma non approva mai da solo.

## 3. Passi 3 e 4: Ore e copertura, Crea l’orario
- **Ore e copertura**: le ore dei giorni dal budget, le persone per ora dagli ingressi, minimo e «vorrei» dei reparti per questa
  settimana. Se le ore non bastano lo leggi subito, reparto per reparto.
- **Crea l’orario**: mancanze certe e decisioni, poi file → notebook di Colab → risultato. Nella scelta A/B ogni soluzione ha un
  **esito**: NON APPROVABILE / DA MIGLIORARE / BUONO, con il motivo e dove intervenire.
- Vuoi partire da una settimana già fatta? **Pianificazione › «Copia orari da un’altra settimana…»**: solo orari nelle celle vuote,
  mai malattie, ferie o «R»; assenze e chiusure ricontrollate; anteprima prima di copiare.

## 4. Correggi
- **Malattia all’ultimo momento**: scrivi «mal» nella cella. Si apre **«Sostituzione»** con le proposte A/B/C (allunga il turno di
  chi c’è già o chiama chi è libero), ore in più e conseguenze. Niente cambia finché non premi «Applica». Le ore oltre contratto
  restano segnalate: compensale in un altro giorno della persona.
- **Fasce rosse**: Pianificazione › Giorno › **«Migliora la copertura»** (fascia dalle/alle, tutte le persone o un reparto):
  pochi cambiamenti, solo turni regolari, nulla fuori dalla fascia scelta.
- **Ctrl+Z** annulla sempre l’ultima modifica.

## 5. Verifica e pubblica
- **Verifica e pubblica**: finché ci sono criticità bloccanti (regole obbligatorie) non si valida né si pubblica.
- **Stampa e PDF**: orario, giorno, riepilogo ore, **organizzazione delle attività**, **copertura per fascia**.
- Zucchetti: CSV solo da settimana validata o pubblicata (tracciato invariato).

## 6. Consuntiva e storico
- **Resoconto settimane**: preventivo, ultima pubblicazione, consuntivo.
- **Backup e ripristino › Storico delle modifiche**: ogni modifica come «chi, giorno, prima → dopo»; filtri; **«Ripristina com’era»**
  per un turno della settimana aperta (registra un nuovo passaggio, non cancella nulla). Per il resto: punti di ripristino.

## Cosa NON fa il programma
- Non calcola l’orario da solo sul PC: il calcolo resta su Colab (un generatore locale è stato provato e non è all’altezza, vedi `docs/BENCHMARK_EV20.md`).
- Non approva ferie, non pubblica, non cambia turni pubblicati senza un tuo clic.
