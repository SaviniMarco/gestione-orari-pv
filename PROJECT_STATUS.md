# PROJECT_STATUS.md

**Aggiornato:** 2026-12-05 · **Versione in sviluppo:** 89.0.0 (`desktop/app/version.js`) · **Linea attiva:** `desktop/`

## Catena di branch (PR impilate, nessuna unita)
`main` ← PR #1 `desktop/windows-setup-layout-88` (88.1) ← PR #3 `claude/fase1-consolidamento` ← PR #4 `claude/fase2-calcoli-dati`
← PR #5 `claude/concept-ui` ← PR #6 `claude/nuova-interfaccia`. Il branch più avanzato contiene tutto il lavoro precedente.

## Completato e verificato (test eseguiti in questa sessione, Linux)
- Fase 1 (A1–A3): 35/35 test.
- Fase 2 (B1, B2, B4–B7, C1, C2, C4, C5, C7): suite completa 37/37 (`TEST_REPORT.md`).
- Fase 4: tre concept navigabili in `desktop/concepts/` (dati sintetici), valutazione e scelta in `docs/CONCEPT_UI.md` (concept A). PR #5.
- Fase 5: shell per aree, Home 89, design system, C3, BUG-004/005/006 (`claude/nuova-interfaccia`). Screenshot prima/dopo in `docs/screenshots/fase5/`.

## Verificato in CI (GitHub Actions)
- Suite completa su Ubuntu a ogni push: 39/39 sull'ultima PR.
- Setup Inno su runner Windows: installazione, rimozione del canale ZIP, aggiornamento con il motore aperto, dati conservati dopo la disinstallazione. Artifact `Gestione-Orari-PV-Windows` (vedi `TEST_REPORT.md`).

## Non verificato
- PC Windows aziendale reale: Edge in modalità app, SmartScreen, criteri di gruppo, aggiornamento da un'installazione 88.1 esistente con dati veri (T-07).
- Esecuzione su Google Colab reale. Il notebook è eseguito localmente con OR-Tools 9.15.6755; upload e download sono simulati (T-08).

## Da dove riprendere (in ordine)
1. **Collaudo di Marco** sul PC Windows: setup dalla PR (artifact del workflow *Desktop Windows*), aggiornamento da 88.1, nuova interfaccia (T-07); un calcolo reale su Colab (T-08).
2. **T-11 griglia settimanale** (concept A + vista giorno del concept B): modulo `app/grid89.js` con test, al posto delle patch v65/v68 sulla griglia (T-06).
3. **B3**: estrazione di `v63BuildMaster` / `_v62PrepareExportData` (T-05); rimozione delle attese fisse nei test (T-12).
4. **T-09**: test automatico delle prestazioni con soglie (le misure attuali sono in `TEST_REPORT.md`).
Le PR sono impilate: si rivedono e si uniscono nell'ordine #1 → #3 → #4 → #5 → #6. Nessuna è stata unita.
