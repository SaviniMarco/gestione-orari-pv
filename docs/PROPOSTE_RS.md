# Proposte da approvare (revisione straordinaria 17/12)

Nessuna di queste è stata fatta: richiedono l'ok di Marco (regola del mandato: niente nuova rivoluzione grafica né
modifiche a funzioni concordate senza approvazione). Priorità P0–P3 come nella classificazione delle anomalie.

## Interfaccia (residui di `docs/AUDIT_UX_UI.md` §8 e prove del blocco E)
Il blocco E (13 pagine × 3 risoluzioni × 3 zoom = 117 combinazioni, `tests/test_rs_pagine_ui.js`) non ha trovato
malfunzionamenti: niente scorrimento orizzontale, testi ≥ 11 px, pulsanti con nome, nessun ID duplicato, nessun errore JS.
Restano scelte di presentazione:

| # | Proposta | Beneficio | Costo / rischio | P |
|---|----------|-----------|-----------------|---|
| UI-1 | Un solo nome per la schermata «Verifica e pubblica» (oggi le fasi dicono «Controlla / Pubblica») | meno ambiguità al primo uso | cambia etichette e 2 test | P3 |
| UI-2 | Stato settimana mostrato una volta sola (oggi barra in alto + titolo; il titolo è tenuto per UX 10/12) | meno ripetizioni | va contro una decisione UX già approvata | P3 |
| UI-3 | ~~GIÀ RISOLTA~~ (verificata 17/12 su Ravenna pianificata: 101 turni spezzati su due righe, 0 troncati a 1280×720, 1366×768 al 100% e 125%, 1920×1080; il reparto è il segno ↔ dal ciclo 2 UX) | — | — | — |
| UI-4 | Ridisegno Regole/Persone con lo stesso schema delle pagine nuove | coerenza | lavoro grafico ampio, nuovi test di aspetto | P3 |

## Struttura del codice (blocco A, `docs/MAPPA_DIPENDENZE.md`)
| # | Proposta | Beneficio | Costo / rischio | P |
|---|----------|-----------|-----------------|---|
| ST-1 | Consolidare le funzioni ridefinite a strati (buildTabs 10 livelli, `_v62PrepareExportData` 8, switchTab 7, v63BuildMaster 7…) in una sola definizione per funzione, una alla volta, con prova di equivalenza (stesso output su 30 stati sintetici) | meno dipendenze dall'ordine di caricamento, correzioni più sicure | rischio di regressione alto se fatto in blocco; da fare dopo il collaudo, una funzione per commit | P3 |
| ST-3 | ~~FATTA 17/12 (RS-12) per la cronologia interna~~ Punti di ripristino automatici compressi (gzip nel database) e anni chiusi spostati in un archivio a parte, letto solo quando serve (RS-12) | database ~5–10 volte più piccolo, salvataggi più veloci a fine anno | cambia il formato dei punti di ripristino (compatibilità in lettura con i vecchi da garantire) | P2 |
| ST-2 | Ridurre i 215 `catch` vuoti: almeno registro dell'errore nel diagnostico | errori silenziosi visibili | molte righe toccate | P3 |

## Motore (nessuna modifica fatta: richiede nuovo notebook e nuova build)
| # | Proposta | Beneficio | Costo / rischio | P |
|---|----------|-----------|-----------------|---|
| MO-1 | Il motore usa le ore di assenza inviate dal programma (`ore_assenza_per_giorno`) invece di ricalcolarle dal calendario | una sola regola (oggi allineata dal programma all'esportazione, RS-11) | nuova build motore + notebook, collaudo Colab | P2 |
| MO-2 | ~~FATTA 17/12 (D-382)~~ nella Sostituzione: proposta «lavora il giorno scoperto e riposa in un tuo giorno di lavoro futuro» quando togliere quel turno non apre scoperture; 2 celle cambiate, mai giorni passati né turni bloccati. Ricalcolo nel motore con gli altri giorni bloccati: provato, nessuna soluzione (13 persone, malattia 2 giorni, anche con straordinario) | turni comunicati stabili | — | — |
| MO-3 | Esperimenti spenti nel motore (partenza dalla curva, stabilità in coda/prima del fabbisogno): toglierli o lasciarli spenti | codice più semplice | nessuno (spenti) | P3 |

**Decisione 17/12 (D-382, delega di Marco):** non fatte UI-1, UI-2 (contraddice una scelta approvata), UI-4, ST-1, ST-2 (rischio regressioni senza beneficio operativo), MO-1 (già coperta da RS-11), MO-3 (alla prossima build del motore).
