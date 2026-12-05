# BUGS.md — Anomalie

Stato: **Aperta** · **In corso** (con owner) · **Risolta** (con PR e test). ID audit (A1…C7) da `AUDIT_CLAUDE.md` (PR #2).

| ID | Priorità | Descrizione | Stato | PR / test |
|---|---|---|---|---|
| A1 | P1 | Due linee di prodotto; build di `main` produceva la v0.15 con lo stesso nome di artifact; `.pvdb` non importabile | Risolta | PR #3 · `test_migration015.js` |
| A2 | P1 | Pannello Alert (z-index 9999) copriva "Pubblica" | Risolta | PR #3 · `test_dock_a2.js`, `test_multinegozio832.js` |
| A3 | P1 | CI senza test applicativi | Risolta | PR #3 · workflow `Desktop Test` |
| B1 | P2 | 4 formule ore divergenti (4ª fascia, mezzanotte, 24:00) | Risolta | Fase 2 · `test_hours_b1.js` |
| B2 | P2 | Backup protetto solo al primo aggiornamento | Risolta | Fase 2 · `test_fase2_dati.js` |
| B3 | P2 | Architettura a patch sovrapposte | In corso (Claude) | Fase 2 parziale; Fase 5: navigazione e Home unificate; Fase 6: tutte le schermate nel livello UI 90 con fonti uniche (renderer legacy ancora caricati, T-41) · `ARCHITECTURE.md` |
| B4 | P2 | Due canali di installazione | Risolta: smoke test superato sul runner Windows di GitHub; da collaudare su PC aziendale (T-07) | Fase 2 · `test_fase2_dati.js`, `setup/smoke.ps1` (CI Windows) |
| B5 | P2 | Due parser numerici ("1.420" = 1,42 vs 1420) | Risolta | Fase 2 · `test_fase2_dati.js` |
| B6 | P2 | 40 h scritto in 6 punti; campo `fte` ambiguo | Risolta | Fase 2 · `test_fase2_dati.js`, `test_c4_b6_ui.js` |
| B7 | P2 | Versioni incoerenti | Risolta | Fase 2 · `test_fase2_dati.js` |
| C1 | P3 | Porta casuale salvata come preferita | Risolta | Fase 2 · `test_fase2_dati.js` |
| C2 | P3 | Backup giornaliero con data UTC | Risolta | Fase 2 · `test_fase2_dati.js` |
| C3 | P3 | Testi troncati nelle schede KPI (frasi al posto dei valori) | Risolta | Fase 5 · `test_shell89.js` |
| C4 | P3 | Conferma "fuori scala" a ogni tasto; valore rifiutato salvato comunque all'uscita dal campo | Risolta | Fase 2 · `test_c4_b6_ui.js` |
| C5 | P3 | Analizzatori Zucchetti v59/v60 sovrascritti. **Correzione all'audit:** non erano codice morto: "Scarica CSV controllo" usava ancora v59 (3 fasce) | Risolta | Fase 2 · `test_hours_b1.js`, `test_zucchetti80.js` |
| C6 | P3 | Prerequisiti dei test non documentati | Risolta | `AGENTS.md`, `tests/run_all.js` |
| C7 | P3 | `/api/settings/set` senza whitelist | Risolta | Fase 2 · `test_fase2_dati.js` |
| BUG-001 | P2 | `waitForFunction(async…)` non attende le Promise: due verifiche SQLite nei test erano sempre vere | Risolta | PR #3 |
| BUG-002 | P3 | Doppia chiusura del pannello Alert generava un errore JavaScript | Risolta | PR #3 · `test_dock_a2.js` |
| BUG-003 | P3 | Anteprima Zucchetti mostrava solo 3 fasce e intestazione "F4" sulla colonna ore | Risolta | Fase 2 |
| BUG-004 | P2 | Nei primi secondi dopo l'avvio, la costruzione ritardata dei pannelli (`init` v65 → `buildTabs` → `showHome`) riportava alla Home chi aveva già aperto un'altra schermata. Anche il cambio settimana ricostruiva i pannelli forzando la Home. I test esistenti attendevano 4,2 s per aggirarlo | Risolta | Fase 5 · `test_shell89.js` (fallisce senza la correzione) |
| BUG-005 | P2 | Residuo B5: `stats()` (KPI della pianificazione) leggeva i ricavi con `Number()`: "4.200" × 7 giorni = **29 €** invece di 29.400 €, produttività 0,13 €/h | Risolta | Fase 5 · `test_shell89.js` |
| BUG-006 | P3 | Tre conteggi diversi delle criticità (664 / 172 / 77): elenco per fascia di 15 min non raggruppato e badge calcolato su uno stato precedente | Risolta | Fase 5 · `test_shell89.js` |
| BUG-007 | P2 | Orari di apertura salvati in due archivi con valori predefiniti diversi (Regole/controllo: `scheduler_cfg.apertura_gg…`; Produttività: `produttivita.orari_apertura_gg`, che prevale nel fabbisogno). Possono divergere senza avviso | Mitigata (Fase 6): la schermata Regole scrive in entrambi, segnala le differenze e offre «Allinea»; unificazione T-42 | `test_ui90.js` (scrittura nei due archivi) |
| BUG-008 | P3 | Il campo «presidio minimo» delle regole semplificate scriveva `rules_v61.limiti.presidio_min_default`, mentre controllo ed export leggono `scheduler_cfg.presidio_min_default` | Risolta nella nuova schermata (scrive entrambi); il campo resta errato solo nella Vista classica | `test_ui90.js` |
| BUG-009 | P2 | Trovato dal nuovo test durante la Fase 6: «Annulla»/«Ripeti» ricostruivano le schede (`buildTabs`) e la nuova griglia passava dalla vista settimana alla vista giorno | Risolta (Fase 6, `ui90-planning.js`) | `test_ui90.js` (annulla/ripeti) |
