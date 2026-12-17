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
| UI-3 | Turno spezzato lungo con reparto a 1366 px: seconda riga nella cella invece del troncamento | orario leggibile senza passare il mouse | celle più alte, meno persone per schermata | P2 |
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
| MO-2 | Ricalcolo dopo malattia «a modifiche minime»: congelare i giorni non toccati dall'assenza (`freeze_mode` esiste già nel motore) e ricalcolare solo i giorni interessati, con scelta esplicita del direttore | turni comunicati stabili (oggi un ricalcolo completo cambia quasi tutti) | serve provarlo; le sostituzioni locali restano la via normale | P2 |
| MO-3 | Esperimenti spenti nel motore (partenza dalla curva, stabilità in coda/prima del fabbisogno): toglierli o lasciarli spenti | codice più semplice | nessuno (spenti) | P3 |
