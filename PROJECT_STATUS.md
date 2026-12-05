# PROJECT_STATUS.md

**Aggiornato:** 2026-12-05 · **Versione in sviluppo:** 89.0.0 (`desktop/app/version.js`) · **Linea attiva:** `desktop/`

## Catena di branch (PR impilate, nessuna unita)
`main` ← PR #1 `desktop/windows-setup-layout-88` (88.1) ← PR #3 `claude/fase1-consolidamento` ← PR #4 `claude/fase2-calcoli-dati`
← `claude/concept-ui` ← `claude/nuova-interfaccia`. Il branch più avanzato contiene tutto il lavoro precedente.

## Completato e verificato (test eseguiti in questa sessione, Linux)
- Fase 1 (A1–A3): 35/35 test.
- Fase 2 (B1, B2, B4–B7, C1, C2, C4, C5, C7): suite completa 37/37 (`TEST_REPORT.md`).
- Fase 4: tre concept navigabili in `desktop/concepts/` (dati sintetici), valutazione e scelta in `docs/CONCEPT_UI.md` (concept A).

## Non verificato
- Setup Windows reale e smoke test `setup/smoke.ps1` aggiornato: girano solo nel workflow "Desktop Windows" della PR.
- Esecuzione su Google Colab reale (il notebook è eseguito localmente con OR-Tools 9.15.6755, upload/download simulati).

## Da dove riprendere
Vedi `TASKS.md` (attività libere T-05, T-06, T-09) e la sezione finale di `TEST_REPORT.md`.
