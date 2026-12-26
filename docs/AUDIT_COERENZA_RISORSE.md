# Audit coerenza delle risorse (14/12/2026, partenza 98.4.0 · 8ac006e)

Mandato di Marco del 14/12 (PIANO_UNICO §7): consolidamento matematico e unificazione delle logiche, senza nuove
funzioni. Questo documento è la **mappa delle logiche condivise** e delle **differenze residue** tra i moduli.
Il resoconto completo (tabella delle anomalie, 14 punti) è in fondo (§10).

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

## 8. Percorso Store Manager (punto 9)

`test_cr_store_manager_ui.js`: server reale, SQLite, Chromium e **motore reale** (Python, OR-Tools), dati sintetici. I 23 passi
richiesti, dall'interfaccia dove esiste un comando (Excel unico, attività, matrice, permesso, simulazione, prepara settimana,
malattia in griglia, sostituzione, Migliora la copertura, Ctrl+Z, Valida, Pubblica). Controlli: aggiornamento senza ricaricare,
nessun indicatore vecchio (la simulazione dopo la modifica dell'attività non mostra più lo scarico), indicatori identici dopo il
ripristino, valori in SQLite a ogni passo, riapertura con server nuovo, nessun errore JavaScript.
Con orario del motore COMPLETO arriva a pubblicazione, consuntivo (riapertura il lunedì dopo) e riapertura; con un orario
PARZIALE (CPU lenta) verifica che il server respinga la validazione per gli stessi errori del controllo finale.
Ha trovato tre difetti veri: CR-12, CR-13 (attività del motore perse all'importazione) e CR-14 (pubblicazione respinta).

## 9. Prestazioni (punto 11)

`tests/bench/prestazioni_cr.js`, 40 persone, 2 attività, permessi, 156 settimane di storico, mediana di 5 ripetizioni, stesso PC.
Risultati in `desktop/tests/bench/risultati_cr/`.

| Operazione | 8ac006e (ms) | 98.5.0 (ms) |
|---|---|---|
| Apertura (database vuoto) | 571 | 600 |
| Caricamento 40 persone + 3 anni e salvataggio | 259 | 284 |
| Ridisegno griglia | 56 | 76 |
| Cambio settimana | 227 | 246 |
| Modifica turno (salva e ridisegna) | 168 | 162 |
| Inserimento permesso | 167 | 158 |
| Modifica matrice attività | 101 | 95 |
| Simulazione ferie | 1,6 | 5,6 |
| Presidio 7 giorni | 62 | 60 |
| Controllo completo | 59 | 59 |
| Bilancio attività | 66 | 65 |
| Salvataggio | 261 | 296 |
| Riapertura con storico | 1232 | 1236 |
| CPU a riposo 10 s (pagina / server) | 17 / 0 | 17 / 0 |

Differenze nell'ordine del rumore di misura, tranne la simulazione ferie (controllo ogni 15 minuti per tutta la durata delle
attività: da 1,6 a 5,6 ms, non percepibile). Database: 10 MB dopo il carico; i punti di ripristino crescono fino al limite di 30
(con 3 anni di storico circa 3,6 MB ciascuno: 81 MB dopo 20 salvataggi con modifiche, identico su 8ac006e). Crescita limitata,
non incontrollata; nessun dato perso alla riapertura.

## 10. Resoconto finale

| Anomalia | Riprodotta | Causa | Correzione | Test prima | Test dopo | Stato finale |
|---|---|---|---|---|---|---|
| CR-01 permesso a ore = giornata | Sì: 152 h nei 3 casi | ferie100 con una propria lista di assenze a giornata | modello condiviso, durata riconosciuta | FAIL (152) | PASS (158/159/159) | Risolta |
| CR-02 attività solo all'inizio | Sì: caso B verde | disponibilità letta all'ora di inizio | ogni 15 min per tutta la durata; continuità, responsabili, obbligatori, flessibili, monte ore | FAIL | PASS | Risolta |
| CR-03 attività a negozio chiuso | Sì: 0 giorni, verde | giorni chiusi scartati prima | giorno chiuso con attività = operativo (attività, chiavi, assenze; niente presidio) | FAIL | PASS | Risolta |
| CR-04 regole off applicate | Sì: chiavi 0/1 rosso | stato regola letto in 4 modi | `ruleMode` unico; preferenziale = avviso | FAIL | PASS | Risolta |
| CR-05 compensazione tra fasce | Sì: mancanti 0 | somme per giorno | riconciliazione per minuto e fascia | FAIL | PASS | Risolta |
| CR-06 eventi annullati contati | Sì | stato evento non normalizzato | `status()` condiviso | FAIL | PASS | Risolta |
| CR-07 permesso su giorno chiuso | Sì (2 h, motore 0) | chiusura non esclusa | come il motore | FAIL | PASS | Risolta |
| CR-08 permessi sovrapposti | Sì (4 h invece di 3) | fasce non unite | `merge()` | FAIL | PASS | Risolta |
| CR-09 sostituti con permesso | Sì | disponibilità a giornata | `freeOver` sull'attività | FAIL | PASS | Risolta |
| CR-10 Applica perde il clic | Sì (run-ci 98.4.0) | firma confrontata senza ricalcolo | ricalcolo: applica o spiega | FAIL | PASS | Risolta |
| CR-11 eccesso nasconde mancanza | Sì (test proprietà, seed 296) | `break` al primo eccesso | ricerca indipendente | FAIL | PASS | Risolta |
| CR-12 errore JS nel ridisegno | Sì (2 errori) | ridisegno annidato | rimandato a fine ridisegno | FAIL | PASS | Risolta |
| CR-13 attività perse all'import | Sì (motore COMPLETO, scarico 0/1) | copia solo su righe nuove | anche sulle righe esistenti | FAIL | PASS | Risolta |
| CR-14 pubblicazione respinta | Sì (422, 39 su 40 h) | D-314 applicata al piano appena pubblicato | D-314 solo per permessi registrati dopo | FAIL | PASS | Risolta |

1. **Partenza**: 98.4.0, commit 8ac006e.
2. **Finale**: 98.5.0 (motore v98.4, NB-98.4 invariati), codice fino a 8c53fde più i commit dei documenti, branch
   `claude/project-thread-z54xd1`, PR #26.
3. **Le cinque anomalie**: tutte e cinque confermate e riprodotte sul codice di partenza (CR-01…CR-05).
4. **Ulteriori**: CR-06…CR-14 (tabella). CR-11 dal test di proprietà; CR-12, CR-13, CR-14 dal percorso Store Manager; CR-10
   dal run-ci. In più: controllo preventivo che non elencava le attività non pianificate da Colab; preferenziali ignorate nel
   controllo finale; feasibility che lasciava vincere la configurazione vecchia sulle Regole.
5. **Centralizzato** (`disponibilita100.js`): stato delle regole, stato degli eventi, classificazione degli eventi (giornata,
   permesso retribuito, indisponibilità non retribuita), fasce unite, minuti di permesso, persona libera nel minuto/intervallo.
   Usato da simulazione ferie, controllo finale (anche lato server), controllo preventivo, Prepara la settimana, bilancio e
   sostituti. Mappa in §1–2.
6. **Differenze programma/motore rimaste** (§3): attività a negozio chiuso non pianificate dal motore (elencate prima del
   calcolo, da inserire a mano); permesso su riposo fisso contato da motore e controllo finale, non dalla simulazione;
   `divisibile_tempo` non usato da nessuno; equità/obiettivi restano obiettivi.
7. **Test**: suite completa sulla versione finale, primo giro 165 PASS su 165, nessuna ripetizione (TEST_REPORT).
8. **Simulazioni casuali**: 1200 combinazioni 0 anomalie (14 014 verifiche), 3000 con altro seed 0; codice di partenza 5041 (§5).
9. **Prestazioni**: invariate (§9); simulazione ferie 1,6 → 5,6 ms; CPU a riposo uguale; database limitato a 30 punti di ripristino.
10. **Non verificato**: Windows/installer (serve run-ci), Colab reale (verificato il motore Python reale in locale), CircleCI
    sulla 98.5.0, dati reali di un negozio.
11. **Rischi residui**: con poca CPU il motore può chiudere PARZIALE (il programma lo dichiara e non lascia validare);
    CR-14 usa la data di aggiornamento dell'evento: un permesso già noto ma modificato dopo la pubblicazione segue D-314;
    eventi senza data seguono D-314; attività a negozio chiuso da inserire a mano.
12. **Database esistenti**: nessun cambio di struttura né migrazione; nessun campo nuovo obbligatorio; storico invariato;
    test di migrazione e salvataggi verdi. Le settimane già pubblicate con permessi registrati prima possono ora risultare
    corrette dove prima davano «ore mancanti».
13. **Installer**: codice pronto; l'installer 98.5.0 si produce con «run-ci» (CircleCI), non ancora avviato.
14. **Collaudo operativo**: (a) permesso 10–12 su settimana vuota: ore della simulazione −2; (b) permesso a metà di uno scarico
    con un solo abilitato: rosso con l'ora; (c) inventario a negozio chiuso con l'unico abilitato in ferie: rosso; (d) regola
    chiavi disattivata: nessun problema chiavi; preferenziale: solo avviso; (e) matrice con 2 persone al mattino e 0 al
    pomeriggio: bilancio con mancanza del pomeriggio; (f) calcolo Colab → importazione: le attività restano nelle righe;
    (g) permesso registrato prima e pubblicazione: accettata; permesso aggiunto dopo fuori turno: 0 h; (h) richiesta annullata:
    nessun effetto; (i) malattia → sostituzione → Ctrl+Z: tutto torna come prima; (j) chiudi e riapri: dati identici.
