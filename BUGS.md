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
| BUG-007 | P2 | Orari di apertura salvati in due archivi con valori predefiniti diversi (Regole/controllo: `scheduler_cfg.apertura_gg…`; Produttività: `produttivita.orari_apertura_gg`, che prevale nel fabbisogno). Possono divergere senza avviso | **Risolta (Fase 7, 91.0.0)**: fonte unica `opening90.js` (`scheduler_cfg` + eccezioni per data); la vecchia copia viene archiviata in `produttivita._orari_apertura_gg_v89` all'apertura e le differenze si trasformano, su richiesta, in eccezioni per data | `test_fase7.js`, `test_ui90.js`, `test_restore.js` |
| BUG-008 | P3 | Il campo «presidio minimo» delle regole semplificate scriveva `rules_v61.limiti.presidio_min_default`, mentre controllo ed export leggono `scheduler_cfg.presidio_min_default` | Risolta nella nuova schermata (scrive entrambi); il campo resta errato solo nella Vista classica | `test_ui90.js` |
| BUG-009 | P2 | Trovato dal nuovo test durante la Fase 6: «Annulla»/«Ripeti» ricostruivano le schede (`buildTabs`) e la nuova griglia passava dalla vista settimana alla vista giorno | Risolta (Fase 6, `ui90-planning.js`) | `test_ui90.js` (annulla/ripeti) |
| BUG-010 | P2 | Trovata in Fase 7: «Obiettivi giornalieri → Applica» distribuiva le ore base e ignorava promo, traffico, turismo ed evento, mentre la tabella mostrava le «ore raccomandate» che li includono | Risolta (Fase 7): si applicano le ore raccomandate mostrate | `test_fase7.js` (promo +20% su SAB) |
| BUG-011 | P2 | Trovata in Fase 7: l'obiettivo per fascia mostrato (Produttività, vista giorno) era decimale e, senza budget nel libro annuale, diverso da quello inviato a Colab (arrotondato a persone; solo minimi). Il minimo per fascia vuoto ('') valeva 0 in Produttività e il minimo del negozio nel file Colab | Risolta (Fase 7, D-22): una sola regola `GOPV86UI.slotTable` | `test_fase7.js` (confronto fascia per fascia con il file Colab generato) |
| BUG-012 | P3 | Trovata in Fase 7: con il consuntivo inserito solo per alcuni giorni, il KPI «Δ ricavi» lo confrontava con il budget dell'intera settimana (es. −66,9% invece di −2,5%) | Risolta nella nuova pagina: confronto con il budget e le ore degli stessi giorni, numero di giorni dichiarato | `test_fase7.js` |
| BUG-013 | P3 | Trovata in Fase 7: due minimi di presidio diversi («Presidio minimo per la stima» della Produttività e minimo del negozio nelle Regole) usati da calcoli diversi | Risolta (D-21): un solo minimo, in Regole e presidi | `test_ui90.js`, `test_fase7.js` |
| BUG-014 | P2 | Trovata in Fase 8: nell'output di Colab le fasce di reparto/cassa di una persona erano troncate a due per reparto (`_group_assignment_ranges` usava `_slots_to_segments`, limitato a due parti): un terzo rientro in cassa nella stessa giornata non arrivava al programma | Risolta (v91): tutte le fasce, ordinate per ora | `test_motore91.py` |
| BUG-015 | P2 | Trovata in Fase 8: quando l'orario completo era impossibile (es. ore di cassa abilitate insufficienti, turno bloccato incompatibile col contratto) il motore produceva «A con mancanze» senza dire perché; la B non aveva alcun ripiego e poteva finire senza orario (org15 di prova: nessuna B in 180 s) | Risolta (v91): controllo di capacità prima del calcolo con motivo in chiaro (`tentativo_completo_v91.motivi`, stampato nel notebook); B con mancanze entro il tetto di straordinario | `test_motore91.py` |
| BUG-016 | P3 | Trovata in Fase 8: `limiti.max_ore_cassa_sett_default` della pagina Regole («0 = nessun limite generale; prevale l'individuale») non era letto né dal motore né dal controllo | Risolta (v91) con la semantica indicata nella pagina; valore predefinito 0 = nessun effetto | `test_motore91.py` |
