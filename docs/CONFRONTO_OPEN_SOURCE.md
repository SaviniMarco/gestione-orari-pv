# Confronto con sei progetti open source (pacchetto di Marco 17/12)

Revisioni lette (stesse del pacchetto): StaffScheduler b33a010, chomp-decomposition 8717290, AutoShiftPlanner 228a373,
timefold-quickstarts 7f947ba, roster-wizard b1faf6b, Staffjoy suite 14ed49b. File scaricati da raw.githubusercontent.com e
letti nelle righe indicate dal pacchetto. **Nessuna riga di codice esterno copiata nel programma**: dove un'idea è stata
provata, il codice è originale e la provenienza è scritta nel commento. Regole del programma invariate.

## Licenze verificate (file LICENSE alla revisione indicata)
| Progetto | Licenza | Uso consentito qui |
|---|---|---|
| StaffScheduler | MIT (2025 Luca Ostinelli) | idee; codice riusabile con avviso di copyright |
| Staffjoy Chomp | MIT (2015-2017 StaffJoy) | idee; codice riusabile con avviso |
| AutoShiftPlanner | **GPL-3.0** | **solo idee e scenari di prova**: il codice renderebbe GPL il programma |
| Timefold Quickstarts | Apache-2.0 | idee; codice riusabile con NOTICE (non usato) |
| Roster Wizard | MIT (2018 Greg Cowell) | idee |
| Staffjoy Suite | MIT + componenti terzi (es. Highcharts con licenza propria) | idee; nessun componente terzo |

## Confronto parte per parte
| Progetto · parte | Cosa fa | Il nostro programma | Decisione |
|---|---|---|---|
| StaffScheduler · `_commitment_terms`, livelli MEDIUM > DISRUPTION > SOFT > COST | conservare i turni comunicati come livello a sé; diff dei turni rotti | stabilità = peso nel livello fabbisogno (12 per quarto d'ora) via `turni_manual_preferred`; livelli già **lessicografici veri** (`_v91_lex_solve`, uno dopo l'altro), quindi nessun rischio di overflow dei pesi impilati che StaffScheduler deve controllare (`_check_objective_magnitude`) | **Esperimento A** (livello «stabilità» in coda, spento) + **difetto trovato RS-16** |
| StaffScheduler · minimi sotto soglia con penalità | carenze = costo | i nostri minimi obbligatori sono vincoli (bloccano) | **non preso** (indebolirebbe i vincoli) |
| Chomp · `splitter.py` finestre di domanda | turni proposti dai picchi della curva | punto di partenza = turni esistenti o soluzione A (`_v91_add_warm_start`) | **Esperimento B** (partenza dalla curva, spento) |
| Chomp · `decompose.validate` | controllo copertura | — | **difetto confermato** nel loro codice: righe 90–110 confrontano con una domanda di zeri (`[0]*len`), quindi passa sempre. Non usato |
| AutoShiftPlanner · punteggio (pause, copertura, carico) | celle 30 min, punteggio unico | griglia 15 min, regole separate obbligatorie/preferenziali | solo **scenari** (pause, picchi): già coperti da `test_cs_*`, `test_spezzati344`; GPL → nessun codice |
| Timefold · ConstraintProvider con `justifyWith` | ogni violazione con motivazione | ogni violazione ha codice + messaggio + impatto (`week-audit83`), stessa fonte su server e app; matrice regole (`docs/MATRICE_REGOLE.md`) | già equivalente; loro default (10 h di riposo, 1 turno/giorno) **più deboli** dei nostri (11 h, spezzati) → non presi |
| Roster Wizard · sequenze vietate, combinazioni di competenze | alternative di ruoli per fascia | flusso massimo per quarto d'ora (`GOPVDisp.slotFlow`, D-319): una persona multireparto = una risorsa, cassa+reparto contemporanei | già più completo (sovrapposizioni retail); nessuna integrazione |
| Staffjoy Suite · stati del calcolo | calcolo in corso / ricevuto / pubblicato | registro calcoli (`calcoli96`), id calcolo e settimana all'import, stati settimana e versioni (preventivo/ultima/consuntivo) | già equivalente |

## Difetto trovato confrontando la stabilità (RS-16, P2)
Nel motore le due fonti di «turni da conservare» (settimana già pubblicata e turni segnati «preferito» a mano) finivano
nello stesso elenco con **una sola modalità**: obbligatoria se una delle due regole lo era. Effetti: «stabilità dopo la
pubblicazione = obbligatoria» rendeva obbligatori anche i preferiti a mano; «turni preferiti = spenta» non spegneva nulla.
Correzione: l'app scrive la fonte di ogni riga (`fonte_stabilita`), il motore applica a ciascuna la sua regola; file di
versioni precedenti senza fonte = comportamento di prima.

## Esperimenti (opzioni del motore spente di default)
Vedi §Risultati: R0 riferimento, R1 stabilità in coda, R2 partenza dalla curva, R3 insieme (solo se R1 e R2 validi da soli).

## Risultati (17/12, motore reale v98.5 sul container: 2 thread, 60 s per calcolo, semi 1/2/3)
Input: negozi sintetici 7, 13, 25 persone (`tests/fixtures/rs_negozio_seed.js`, file per Colab esportati dal programma).
Script: `tests/bench/esperimenti_ab.py` (risultati grezzi in `docs/esperimenti_ab_1712.json`).

**B · partenza dalla curva (R2 vs R0)**: tempo alla prima soluzione completa (s, semi 1/2/3)

| Persone | R0 | R2 | Esito R2 |
|---|---|---|---|
| 7 | 6,3 · 6,8 · 10,7 | 5,4 · 4,5 · 5,2 | più veloce, stesso orario (210 h, 0 scoperture) |
| 13 | 11,4 · 11,4 · 10,8 | 10,5 · 10,5 · 9,7 | ~1 s più veloce, stesso risultato |
| 25 | 22,2 · 23,3 · 22,6 | **nessuna** (PARZIALE ×3) | **regressione**: 666–695 h invece di 757, scoperture |

Decisione: **R2 resta spento** (peggiora il negozio più grande: il suggerimento ignora reparti, cassa e chiavi e porta la
ricerca fuori strada). Non si combina in R3.

**A · stabilità dopo una malattia di 2 giorni (MAR–MER, assenza vera) su settimana pubblicata, ricalcolo dell'intera
settimana**: persone diverse dalla malata con almeno un turno cambiato · giorni cambiati · minuti spostati (semi 1/2/3)

| Persone | R0 (attuale) | R1 (stabilità ultimo livello) | R1b (stabilità subito dopo gli obblighi, solo misura) |
|---|---|---|---|
| 7 | 6·30·9780 · 6·31·9630 · 6·28·6990 | 6·30·8580 · 5·22·5070 · 6·25·5130 | 6·29·8010 · 6·28·6840 · 6·22·6540 |
| 13 | 10·21·2550 · 12·31·2970 · 11·24·1470 | 12·25·2610 · 11·28·2460 · 10·24·1980 | 11·29·2730 · 11·25·2550 · 9·20·2700 |
| 25 | 13·16·750 · 23·63·8100 · 24·71·9450 | **PARZIALE** · 22·61·8100 · 22·67·10500 | 12·15·690 · 21·57·8130 · 23·69·10110 |

Ore e coperture uguali tra le varianti (tranne R1 a 25 persone, seme 1: PARZIALE, 0,5 h scoperte). Decisione: **R1 e R1b
restano spenti**: nessun miglioramento stabile in 60 s, R1 una volta peggiore. Controprova: senza malattia la stabilità
funziona (1 sola persona cambiata su 7; 0 con stabilità obbligatoria).

**Dato più importante**: ricalcolare con il motore l'intera settimana dopo una malattia cambia i turni di quasi tutti
(fino a 24 persone su 24). Nel programma la malattia dopo la pubblicazione si gestisce con **Sostituzione** (modifica
locale, provata in `test_cr_store_manager_ui` passi 14–17), non con un nuovo calcolo: questo va detto chiaramente al
direttore. Un ricalcolo «a modifiche minime» richiede un altro metodo (giorni non toccati congelati, `freeze_mode`), da
provare a parte: proposta MO-2 in `docs/PROPOSTE_RS.md`. Non provato con tempi lunghi (300 s+): NOT TESTED.
