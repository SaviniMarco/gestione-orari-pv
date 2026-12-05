# PROJECT_STATUS.md

**Aggiornato:** 2026-12-05 · **Versione in sviluppo:** 90.0.0 (`desktop/app/version.js`) · **Linea attiva:** `desktop/`

## Catena di branch (PR impilate, nessuna unita)
`main` ← PR #1 `desktop/windows-setup-layout-88` (88.1) ← PR #3 `claude/fase1-consolidamento` ← PR #4 `claude/fase2-calcoli-dati`
← PR #5 `claude/concept-ui` ← PR #6 `claude/nuova-interfaccia` ← PR Fase 6 `claude/fase6-revisione-completa` (90.0.0).
Il branch più avanzato contiene tutto il lavoro precedente.

## Completato e verificato (test eseguiti in questa sessione, Linux)
- Fase 1 (A1–A3): 35/35 test.
- Fase 2 (B1, B2, B4–B7, C1, C2, C4, C5, C7): suite completa 37/37 (`TEST_REPORT.md`).
- Fase 4: tre concept navigabili in `desktop/concepts/` (dati sintetici), valutazione e scelta in `docs/CONCEPT_UI.md` (concept A). PR #5.
- Fase 5: shell per aree, Home 89, design system, C3, BUG-004/005/006 (`claude/nuova-interfaccia`). Screenshot prima/dopo in `docs/screenshots/fase5/`.
- **Fase 6 (90.0.0, `claude/fase6-revisione-completa`)**: tutte le sezioni ridisegnate con lo stesso design system (livello UI 90, `app/ui90-*.js`):
  griglia settimanale a modifica rapida, vista giorno con presidi e copertura per fascia, Produttività a schede, anagrafica a elenco+scheda,
  ferie/assenze in matrice mensile, regole/reparti/vincoli in 4 schede, Colab in 3 passi, Verifica e pubblica, Report e storico.
  Suite completa **41 PASS, 0 FAIL, 0 SKIP** (2 test nuovi: `test_ui90.js`, `test_ui90_model.js`). Confronto misurato in `TEST_REPORT.md`,
  screenshot in `docs/screenshots/fase6/{prima,dopo}`.

## Verificato in CI (GitHub Actions)
- Suite completa su Ubuntu: 39/39 su PR #6. Per la PR della Fase 6 vedere l'esito del workflow sulla PR (non ancora riportato qui).
- Setup Inno su runner Windows: installazione, rimozione del canale ZIP, aggiornamento con il motore aperto, dati conservati dopo la disinstallazione. Artifact `Gestione-Orari-PV-Windows` (vedi `TEST_REPORT.md`).

## Non verificato
- PC Windows aziendale reale: Edge in modalità app, SmartScreen, criteri di gruppo, aggiornamento da un'installazione 88.1 esistente con dati veri (T-07).
- Esecuzione su Google Colab reale. Il notebook è eseguito localmente con OR-Tools 9.15.6755; upload e download sono simulati (T-08).

## Residui della Fase 6 (non fatti, dichiarati)
- **Produttività**: l'editor dettagliato (FTE consolidato «Da DB», ferie e straordinari della settimana, grafico presidio, obiettivi giornalieri) è ancora nella *Vista classica*; la scheda «Archivio annuale ed Excel» mostra la sezione esistente restilizzata (T-43).
- **Report e storico / Note / Riepilogo stampabile**: intestazione e schede nuove, contenuto esistente restilizzato (non ridisegnato).
- **Codice legacy**: le vecchie schermate sono nascoste ma ancora caricate e disegnate (raggiungibili con «Vista classica»). La rimozione dei renderer v65/v68 è T-41.
- **Orari di apertura in due archivi** (BUG-007): la nuova schermata scrive in entrambi e offre «Allinea»; l'unificazione del dato è T-42.
- Barra superiore storica (Salva, «Controllo completo», stato) non ancora ridisegnata (T-44).

## Da dove riprendere (in ordine)
1. **Collaudo di Marco** sul PC Windows con l'installer della PR Fase 6 (artifact *Desktop Windows*): nuova griglia, vista giorno, assenze, regole (T-45, T-07); un calcolo reale su Colab (T-08).
2. **T-41**: rimuovere i renderer legacy nascosti della griglia (v65/v68) dopo il collaudo, con i test UI 90 come rete.
3. **T-43** editor dettagliato della Produttività nella nuova pagina; **T-42** orari di apertura in un solo archivio.
4. **B3**: estrazione di `v63BuildMaster` / `_v62PrepareExportData` (T-05); rimozione delle attese fisse nei test (T-12); T-09 soglie prestazioni.
Le PR sono impilate: si rivedono e si uniscono nell'ordine #1 → #3 → #4 → #5 → #6 → Fase 6. Nessuna è stata unita.
