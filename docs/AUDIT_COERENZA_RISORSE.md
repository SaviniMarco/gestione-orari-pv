# Audit coerenza delle risorse (14/12/2026, partenza 98.4.0 · 8ac006e)

Mandato di Marco del 14/12 (PIANO_UNICO §7): consolidamento matematico e unificazione delle logiche, senza nuove
funzioni. Questo documento è la **mappa delle logiche condivise** e delle **differenze residue** tra i moduli.
Il resoconto completo (tabella delle anomalie, 14 punti) è in fondo.

## 1. Modello condiviso: `desktop/app/disponibilita100.js` (`GOPVDisp`)

Un solo modulo, senza scritture sui dati, caricato prima di `risorse100.js` e `week-audit83.js` (`index.html`) e via
`require` lato server (pubblicazione) e nei test.

| Funzione | Cosa decide | Regola (uguale al motore) |
|---|---|---|
| `ruleMode(x, chiave)` | stato della regola: `hard` / `soft` / `off` | `rules_v61.vincoli` autorevole (pagina Regole; il motore lo ricopia in `_v63_prepare_data`), poi `config.vincoli` col nome del motore (`presidio_min_gen`, `cassa`…), poi il predefinito del motore; sinonimi obbligatoria/preferenziale/disattivata; indisponibilità, ferie/malattia/permessi, formazione fuori PV e riposo 11 h **sempre obbligatorie** (D-326) |
| `ruleNeed(x, chiave)` | minimo effettivo e gravità | disattivata = minimo 0 e nessun problema; preferenziale = avviso; obbligatoria = errore |
| `status(evento)` | approvato / da approvare / respinto | stato mancante = approvato; annullata, rifiutata, revocata = respinta |
| `classify(evento)` | giornata intera, permesso a ore retribuito, indisponibilità a ore non retribuita | `permesso_ore`, `permesso_parziale`, `permesso` con fascia = permesso a ore; `indisp_oraria`, `vincolo_pianif` = solo blocco; fascia mancante = giornata bloccata per prudenza (come il motore) |
| `merge(fasce)` | fasce unite | sovrapposte o contigue contano una volta (`_v73_merge_ranges`) |
| `permitMinutes(evento, turno?)` | minuti di permesso riconosciuti | durata delle fasce unite; senza fascia le ore indicate; con il turno pubblicato solo la parte dentro il turno (D-314, confermata da Marco il 14/12) |
| `freeAt / freeMinutes / freeOver` | persona libera nel minuto / minuti liberi / libera per tutto l'intervallo | assente a giornata = mai libera; permesso e indisponibilità = non libera nelle loro fasce |

## 2. Chi usa che cosa (dopo l'audit)

| Funzione del programma | Stato regole | Eventi e permessi | Attività per fascia | Giorni chiusi con attività |
|---|---|---|---|---|
| Ferie predittive (`ferie100.js`) | `GOPVDisp.ruleNeed/ruleMode` (chiavi, presidio, cassa) | `GOPVDisp` (richiesta simulata = evento con tipo e fasce, anche in attesa) | tutta la durata, 15 min per volta | sì: attività, chiavi, assenze; nessun presidio commerciale |
| Controllo finale (`week-audit83.js`, anche lato server) | `mode()` delega a `GOPVDisp.ruleMode`; preferenziale = avviso | stato da `GOPVDisp.status`; minuti di permesso da `GOPVDisp.permitMinutes` | già per fascia (`risorse100.audit`) | sì (già prima) |
| Bilancio ore (`risorse100.balance`) | — | ore dal controllo finale (`due`) | **per minuto dentro ogni fascia** | sì (le occorrenze ci sono) |
| Controllo preventivo (`feasibility92.js`) | `GOPVDisp.ruleMode` | `absence()` del file per Colab (fasce indisponibili) | per fascia (`slot_min`) | **nuovo**: `unmodelledActivities` elenca ciò che Colab non pianifica |
| Prepara la settimana (`prepare94.js`) | `GOPVDisp.ruleMode` (chiavi) | come sopra | come sopra | righe «Attività da inserire a mano» |
| Sostituzioni (`sostituzioni100.js`, `risorse100.substitutes`) | controllo finale dopo la simulazione | sostituti liberi per tutta l'attività (`freeOver`) | — | — |
| Motore (Python) | `_v63_prepare_data` (stesse chiavi) | `_v73_normalize_partial_events` | `slot_min`/`totali` | **non pianificati** (vedi §3) |

## 3. Differenze residue (dichiarate, non nascoste)

1. **Attività a negozio chiuso al pubblico**: il motore non le pianifica (`okSl` richiede il giorno aperto; EV-36). Prima
   del calcolo ora sono elencate in «Prepara la settimana» con le persone disponibili; vanno inserite a mano. Il controllo
   finale le verifica come le altre.
2. **Permesso a ore su un giorno libero fisso**: il motore scala comunque le ore (non esclude `off_days_fissi`); il
   controllo finale pure. Le ferie predittive non lo contano (il giorno non è lavorabile). Da allineare solo con una
   decisione di Marco (regola contrattuale).
3. **Campo `divisibile_tempo`** delle attività: non usato da nessun calcolo (né programma né motore). La «stessa persona per
   tutta la fascia» vale con continuità obbligatoria e blocco minimo ≥ fascia, come nel motore.
4. **Durata minima nel suggerimento di sostituzione** (`prepare94.candidates`): usa il turno minimo anche se la regola è
   disattivata (è una proposta di durata, non un controllo).
5. **Regole di equità, obiettivi di curva e reparto**: restano obiettivi; non diventano avvisi nel controllo finale.

## 4. Anomalie trovate

| ID | Anomalia | Causa strutturale | Commit |
|---|---|---|---|
| CR-01 | Permesso a ore contato come giornata intera nelle ferie predittive (4 × 40 h: 152 invece di 158/159) | `ferie100` usava una propria lista di assenze a giornata | 01abd3c |
| CR-02 | Attività verificate solo all'ora di inizio | controllo puntuale invece che sulla durata | 01abd3c |
| CR-03 | Attività a negozio chiuso ignorate | giorni chiusi scartati prima del controllo | 01abd3c |
| CR-04 | Regola chiavi «disattivata» applicata lo stesso; regole preferenziali ignorate nel controllo finale | stato della regola letto in 4 modi diversi | 9ed85d5, 53052d1 |
| CR-05 | Bilancio che compensava tra fasce della matrice | somme giornaliere invece che per minuto e fascia | 390cc25 |
| CR-06 | Eventi annullati/rifiutati contati come assenze | stato evento non normalizzato | 5c9570c |
| CR-07 | Permesso a ore su giorno chiuso scalato (motore 0) | controllo finale non escludeva i giorni chiusi | 5c9570c |
| CR-08 | Permessi sovrapposti contati due volte | fasce non unite | 5c9570c |
| CR-09 | Sostituti proposti con permesso a ore durante l'attività | disponibilità controllata solo a giornata | 5c9570c |
| CR-10 | «Applica» sostituzione scartava il clic se i dati del giorno cambiavano (run-ci 98.4.0) | firma confrontata senza ricalcolo (da AU-08) | 9946808 |
| CR-11 | Controllo attività: un eccesso nascondeva una mancanza successiva | `break` al primo eccesso | f57053f |

## 5. Test di proprietà (punti 7–8)

`test_cr_proprieta.js`: generatore con seed (xorshift), negozi da 5 a 40 persone, eventi, permessi, attività fisse,
matrici e monte ore, regole hard/soft/off. Verificatore indipendente con 8 proprietà (P1 permessi, P2 attività sulla
durata, P3 stato regole, P4 eventi respinti, P5 giorni chiusi, P6 bilancio = controllo finale, P7 sostituti, P8 fasce
unite). Per ogni anomalia salva seed, configurazione, atteso, ottenuto e funzione in `results/proprieta_cr.json`.

| Codice | Combinazioni | Verifiche | Anomalie |
|---|---|---|---|
| 8ac006e (prima) | 1200 | 12 633 | **5041** |
| dopo (f57053f) | 1200 (seed predefinito) | 14 014 | 0 |
| dopo, seed 10001 | 3000 | 35 188 | 0 |

## 6. Run-ci 98.4.0 fallito (14/12): classificazione

- `test_ev_sostituzioni_ui`: **difetto reale** CR-10, corretto; `test_cr_sostituzioni_ui` fallisce su 8ac006e e passa dopo.
- `test_ev_ciclo_colab_ui`: **tempo CPU**. Il motore arriva al limite (360 s × scala) anche in locale (COMPLETO a 362 s).
  Confronto sullo stesso file: limite 150 s → v98.4 e v98.2 entrambi COMPLETO; limite 60 s → v98.4 COMPLETO, v98.2
  PARZIALE. Nessuna regressione del motore; soglia non toccata.

## 7. Test di questo audit

`test_cr_ferie.js`, `test_cr_bilancio.js`, `test_cr_regole.js`, `test_cr_permessi_controllo.js`, `test_cr_preventivo.js`,
`test_cr_sostituzioni_ui.js`, `test_cr_proprieta.js` (tutti falliscono su 8ac006e e passano dopo).
