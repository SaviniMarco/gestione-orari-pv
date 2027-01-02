# Mappa delle dipendenze e delle patch sovrapposte (revisione straordinaria, blocco A, 17/12/2026)

Scansione automatica del codice (`desktop/tests/test_struttura375.js` ripete gli stessi controlli come guardia).

- `index.html`: 20086 righe, 31 blocchi di script interni; 76 moduli `.js` in `app/`.
- ID HTML duplicati nel markup statico: **0**. A runtime: nessuno su tutte le 13 pagine (test_rs_pagine_ui).
- Gestori `onclick/onchange` e azioni `U.go` che chiamano funzioni inesistenti: **0**.
- Blocchi `catch` vuoti: 215 (per lo più letture facoltative di moduli o dati: vedi rischio residuo).

## Funzioni globali ridefinite più volte (patch delle versioni successive)

Ogni riga è una funzione `window.X` assegnata più volte; «catena» = quante volte una versione successiva la avvolge (`const old=window.X; window.X=function(){… old() …}`). L'ordine conta: l'ultima assegnazione è quella eseguita.

| Funzione | Assegnazioni | Avvolgimenti | Dove pesa |
|---|---|---|---|
| `buildTabs` | 10 | 5 | costruzione schede (UI classica, ancora usata dai wrapper) |
| `_v62PrepareExportData` | 8 | 6 | file per Colab: ogni versione aggiunge campi |
| `switchTab` | 7 | 3 | navigazione schede |
| `v63BuildMaster` | 7 | 6 | DB Master (esportazione) |
| `_schExportJSON` | 5 | 4 | file per Colab |
| `setMod` | 5 | 4 | segnale «dati modificati» → autosalvataggio |
| `v63ApplyMaster` | 5 | 4 | DB Master (importazione) |
| `renderDashboard` | 4 | 0 | riepilogo classico |
| `salvaMaster` | 4 | 3 | salvataggio DB Master |
| `salvaFile` | 3 | 3 | salvataggio file |
| `_v61EnsureRules` | 3 | 2 | regole predefinite e copie di compatibilità |
| `_v62UpdateRotazioniHistory` | 3 | 0 | storico rotazioni |
| `_v61Precheck` | 2 | 0 |  |
| `_v62EnsureData` | 2 | 0 |  |
| `_v62NormalizeCalendario` | 2 | 0 |  |
| `_v62ProdSnapshot` | 2 | 0 |  |
| `v63SetWeekStatus` | 2 | 3 | cambio stato settimana (fotografia, salvataggio confermato, controllo) |
| `_autoBackupDB` | 2 | 0 |  |
| `resetDemo` | 2 | 2 |  |

## Valutazione
- Le catene sono patch di versioni successive che aggiungono comportamento (nessuna sostituisce in silenzio la precedente: ogni wrapper richiama `old`). Sono coperte dai test esistenti dei rispettivi percorsi (Colab, DB Master, stato settimana).
- **Nessuna consolidazione fatta in questa revisione**: il mandato chiede di togliere duplicazioni solo dopo aver dimostrato l'equivalenza; per `_v62PrepareExportData` (8 assegnazioni) e `buildTabs` (10) serve un confronto byte per byte del file per Colab e delle schede su più negozi. Proposta registrata (P3, manutenzione).
- Guardia aggiunta: `test_struttura375.js` fallisce se compaiono nuovi ID duplicati, gestori senza funzione o nuovi livelli di patch su queste funzioni.

## Archivi con lo stesso dato (blocco C)
Vedi `app/settimane375.js` (catalogo dei contenitori di settimana) e `docs/REVISIONE_STRAORDINARIA.md` §2.
