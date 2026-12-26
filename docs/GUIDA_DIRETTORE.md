# Guida operativa del direttore — Gestione Orari PV 98.3

Una pagina per la settimana tipo. In alto, nelle schermate della settimana, la barra
**Configura → Prepara → Genera → Correggi → Verifica → Pubblica → Consuntiva** dice a che punto sei: il passo blu è
quello da fare, un clic porta alla schermata giusta.

## 1. Configura (una volta, poi solo quando cambia qualcosa)
- **Dipendenti e contratti**: ore, giorni, reparto, chiavi, attività abilitate (scheda › «Attività abilitate»).
- **Regole e presidi**, **Calendario annuale** (aperture, festività, Money Time), **Attività operative** (anche a matrice per fasce).
- Più veloce: **Excel unico del negozio** (scarica, compila, ricarica: vuoto = invariato, «-» cancella).

## 2. Ferie e richieste
- In **Ferie e assenze** una richiesta «da approvare» mostra **«Se la approvi»**: per ogni settimana coinvolta persone,
  chiavi, ore disponibili contro il minimo, e i **periodi alternativi** se non è sostenibile. Nuova richiesta: **«Simula prima di salvare»**.
- In alto le **prossime 8 settimane** colorate (verde / giallo / rosso). Il programma non approva mai da solo.

## 3. Prepara e Genera
- **Prepara la settimana**: mancanze certe, decisioni, domeniche (le decide Colab; vedi chi ha la precedenza; «R» in griglia se vuoi decidere tu).
- **Genera con Colab**: file → notebook → risultato. Nella scelta A/B ogni soluzione ha un **esito**: NON APPROVABILE /
  DA MIGLIORARE / BUONO, con il motivo e dove intervenire. Nessun voto unico; un valore sotto il 100% non è mai mostrato come 100%.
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
