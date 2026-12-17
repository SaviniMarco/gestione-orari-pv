# Revisione straordinaria (mandato di Marco 17/12/2026)

Base: **98.6.0, commit 46a5bf1** (run-ci verde 16/12 con installer). Branch unico `claude/project-thread-z54xd1`, PR #26.
Vincoli: nessun merge, nessuna run-ci, nessun installer senza autorizzazione; solo dati sintetici; Colab resta il motore
esterno (nessun OR-Tools nel programma Windows); regole aziendali invariate; compatibilità con i database esistenti.

## Punto di ripresa
- **Blocchi A–E fatti** (17/12), **F in corso**: collaudo per dimensione fatto (§6), RS-10 (P0) e RS-11 (P1) trovate e corrette.
- Restano: simulazione anno 53 settimane (`tests/collaudo_rs53.js`), suite completa, resoconto in 18 punti a Marco.
- Proposte da approvare (non fatte): `docs/PROPOSTE_RS.md`.

## 1. Classificazione

| ID | Anomalia (audit 98.6.0) | Priorità | Causa primaria | Correzione | Esito |
|---|---|---|---|---|---|
| RS-01 | Settimana pubblicata resta «valida» dopo il ripristino di persone senza chiavi | P0 | Zucchetti e stato guardavano solo lo stato salvato, non il controllo con i dati di adesso | `zucchetti95.exportBlock/readiness` ricontrollano; `weeks95.phase` → «Pubblicata · da ricontrollare» | PASS (node + programma reale) |
| RS-02 | `last_solver_import_v70` (record unico) perde gli straordinari di un'altra settimana | P0 | un solo record globale | mappa `straordinari_v375[settimana]` (id calcolo, soluzione, stato, persone); record unico solo compatibilità | PASS (node + programma reale) |
| RS-03 | Ripristino/cancellazione settimana tiene gli straordinari del calcolo vecchio | P1 | straordinario sommato come ore obbligatorie; riferimenti non tolti | D-375: straordinario = margine; cancella, ripristina, copia turni tolgono i riferimenti | PASS (node + programma reale) |
| RS-04 | Fotografia della settimana pubblicata vs nuove regole generali | P1 | `freeze` saltata a calendario vuoto; `patchConfig` ignorava i valori «regola generale» | fotografia sempre, con valori generali ed eventi della settimana | PASS (node) |
| RS-05 | `validateVersions` ammette la rimozione di una settimana dal registro | P0 | ciclo solo sulle chiavi nuove | controllo su tutte le settimane precedenti; reset/import archivio = reset esplicito | PASS (node) |
| RS-06 | Confronto preventivo/consuntivo ignora il reparto | P2 | confronto sul solo testo orario | differenze organizzative (reparto, fasce in altri reparti, attività, cassa) separate dalle quantitative | PASS (node) |
| RS-07 | `weekBudget` falso allarme −20.000 | P2 | 0 del giorno chiuso contato come ufficiale; completezza errata | completezza sui giorni aperti; quadra/scarto solo a settimana completa; `incoerente` | PASS (node) |
| RS-08 | Settimana cancellata torna «pubblicata» nel resoconto | P1 | archivio assente letto come «uguale al preventivo» | griglia vuota = «modificata», flag `cancellata`, preventivo conservato | PASS (node) |
| RS-09 | Ripristino budget senza `annual86` lascia i dati | P1 | copiato solo se presente nel punto | assente nel punto = tolto anche ora, con avviso in anteprima | PASS (node) |
| RS-10 | (trovata in revisione, §10) `before()` ignorava il salvataggio fallito (`gopvSaveNow` = null); errore del salvataggio finale non gestito | P0 | risultato del salvataggio non controllato; `return saveAndReload` senza `await` | `before` si ferma se salvataggio o punto di ripristino falliscono; ritorno allo stato di prima e copia di recupero tolta; recupero modifiche non parte senza punto di ripristino | PASS (programma reale; FAIL sul codice precedente) |
| RS-11 | (trovata nel collaudo F, 7 persone) motore COMPLETO ma controllo finale bloccante: part time 24 h/4 gg con 1 giorno di ferie pianificato 16 h, dovute 18 h | P1 | il motore ricalcola `ore_assenza_per_giorno` dagli eventi di `calendar_v62/v63` («ore» = 8) e ignora quelle inviate; il controllo usa la quota giornaliera (6 h, RC-09) | all'esportazione le ore di assenza e le «ore» degli eventi della settimana in una COPIA del calendario sono quelle del controllo (`assenze_giorni`); motore e calendario del programma invariati | PASS (FAIL sul codice precedente; collaudo 7 persone 12/12 passi) |
| RS-12 | (trovata nella simulazione dell'anno, F) database 138 MB dopo un anno con 10 persone; salvataggio da 0,8 a 3,9 s | P2 | 30 punti automatici = 30 copie intere dello stato (5 MB); stato cresce con archivio e versioni di ogni settimana | NON corretta: cambia il modello dei punti di ripristino approvato (UX-21) → proposta ST-3 | OPEN (misurata) |
| RS-13 | (pacchetto, anomalia 10) massimo aperture obbligatorio non controllato dal server | P1 | `week-audit83` usava solo `root.GOPV93Rotation`, assente su Node → blocco saltato | caricamento anche su Node (come equita96); regola obbligatoria senza classificatore = errore «non verificabile»; eccezione turni a mano invariata | PASS (FAIL sul codice precedente; HTTP 422) |
| RS-14 | (pacchetto, anomalia 01 lato server) certificazione positiva tenuta dopo un ripristino che rompe la settimana | P1 | il server ricontrollava solo cambi di stato o di turni | `approval83.recheck`: settimana definitiva salvata senza nuovi turni = ricontrollo; con violazioni certificazione negativa (`ricontrollo:true`, data originale conservata), stato e preventivo invariati (D-376, D-380) | PASS (prova del pacchetto: CHECK = esito atteso con D-380) |
| RS-15 | (pacchetto, anomalia 02) straordinari dei database di prima di RS-02 | P2 | record unico sovrascritto | `migrateOvertime` per settimana prima dell'import, all'apertura e da DB Master | PASS |
| RS-16 | (confronto open source) stabilità e preferiti a mano mescolati nel motore | P2 | una sola lista `turni_manual_preferred` con modalità unica (hard se una delle due regole è hard) | l'app scrive `fonte_stabilita` (pubblicata/manuale), il motore applica a ogni fonte la sua regola; righe senza fonte = comportamento di prima | PASS (controprova = comportamento vecchio IMPOSSIBILE) |

## 2. Decisioni prese (da confermare a Marco dove indicato)
- **D-375** Straordinari del calcolo Colab = **margine autorizzato**, non ore obbligatorie: dovute = contratto; corretto fino a contratto + straordinario autorizzato; oltre = eccedenza. Prima il controllo pretendeva le ore di straordinario anche dopo modifiche a mano o ripristini. *Da confermare a Marco.*
- **D-376** Settimana validata/pubblicata con violazioni bloccanti **attuali** = «da ricontrollare»: il documento pubblicato resta com'era, l'esportazione Zucchetti è bloccata finché non torna valida.
- **D-377** Registro versioni: preventivo, ultima pubblicazione e consuntivo non si cancellano con un salvataggio normale; solo «Reset» e «Importa da una versione precedente» (conferma + punto di ripristino) passano come reset esplicito.
- **D-378** Fotografia di settimana definitiva sempre creata (anche a calendario vuoto) con i valori in uso, compresi quelli generali, e gli eventi del libro annuale. Le settimane pubblicate **prima** di questa versione senza fotografia continuano a usare le regole attuali (non si inventa la storia).
- **D-379** Ripristino «Regole, calendario e budget»: il libro annuale segue il punto (assente = tolto, vuoto = vuoto, zero = zero).

- **D-380** Settimana definitiva i cui dati cambiano dopo la certificazione (persone, regole, calendario): il server **non respinge** il salvataggio (i dati sono dell'utente) e **non toglie** lo stato «pubblicata» (preventivo e documento comunicato restano), ma salva una certificazione negativa; Zucchetti resta bloccato finché la settimana non torna valida. Il pacchetto del 17/12 ipotizzava in alternativa il ritorno a uno stato non definitivo: *da confermare a Marco*.

- **D-381** Versione 98.7.0, motore v98.5 / notebook NB-98.5 (RS-16 + opzioni sperimentali spente). Il notebook va ricaricato su Colab insieme al nuovo programma.

## 3. Limiti dichiarati
- Le settimane già pubblicate prima di RS-04 non hanno la fotografia delle regole generali: non è ricostruibile.
- Regole di reparto (minimi per reparto in `gruppi_presidio`) non sono ancora nella fotografia: va nel blocco C (archivio settimanale unico).
- Colab reale: BLOCKED in questo ambiente (si usa il motore Python locale identico al notebook).

## 4. Test
- `tests/test_rs_anomalie.js` (logica, 01–09): sul codice di partenza 02–09 FAIL (01 FAIL su `zucchetti95` originale), dopo le correzioni 9/9 PASS.
- `tests/test_rs_anomalie_ui.js` (programma reale: import Colab su due settimane, Cancella settimana, Zucchetti): PASS.
- Test esistenti adeguati al nuovo comportamento (non soglie): `test_resoconto99` (reset solo esplicito; campo `tipo`), `test_zucchetti95` (verifica del blocco RS-01; per il formato del file il controllo valido è simulato perché lo scenario ha violazioni di proposito).
- Mirati collegati: vedi registro di avanzamento.

## 5. Registro di avanzamento
- 17/12 mattina: blocco A (lettura codice, cause, test di riproduzione).
- 17/12: blocco B, commit 4d98edd (test), 8bf4c0e (RS-05), a53e5b7 (RS-06/08), 4c4fe90 (RS-07), d25ce8b (RS-09), a21d345 (RS-02/03), 3aaaf0d (RS-04), 27cb9de (RS-01), test UI.
