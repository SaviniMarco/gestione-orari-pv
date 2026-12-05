# TEST_REPORT.md

Solo esecuzioni reali. Ambiente sviluppo: Linux, Node 22.23.5, Chromium (Playwright 1.63), Python 3.13 con
`ortools==9.15.6755`, `reportlab`, `openpyxl` in virtualenv temporaneo. CI: workflow `Desktop Test` (Node 24.14.0).

## Fase 4 — `claude/concept-ui` — suite completa 38 PASS, 0 FAIL, 0 SKIP · `test_concepts.js`
**15 PASS** (5 controlli × 3 concept, compreso il controllo con font di ripiego più largo aggiunto dopo il fallimento della CI): 7 schermate × 4 risoluzioni senza errori JS, overflow o comandi fuori schermo;
modifica turno con aggiornamento immediato, focus conservato durante un aggiornamento esterno, fascia non valida rifiutata,
annulla/ripeti; criticità → persona; percorso di pubblicazione con clic contati. Il test ha trovato e fatto correggere 3 overflow
a 1024 px (tabella in A, intestazioni di A, B, C). Misure in `docs/CONCEPT_UI.md`.

## Fase 2 — `claude/fase2-calcoli-dati` — `node tests/run_all.js`
**37 PASS, 0 FAIL, 0 SKIP.** Nuovi test: `test_hours_b1.js`, `test_fase2_dati.js` (11 controlli, eseguito anche da solo dopo
l'aggiunta del controllo presidio), `test_c4_b6_ui.js`. Rimosso `test_installer.js` insieme al canale ZIP (B4): l'installazione
è coperta dallo smoke test Windows in CI.

## Fase 1 — PR #3 — `node tests/run_all.js`
**35 PASS** (34 nella suite + `test_browser86` rieseguito dopo aver installato `openpyxl`, prerequisito dell'ambiente).

## Baseline audit (88.1, `0800a0f`)
32 PASS, 1 FAIL (`test_multinegozio832`, A2).
