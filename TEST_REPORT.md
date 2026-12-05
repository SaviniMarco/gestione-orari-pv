# TEST_REPORT.md

Solo esecuzioni reali. Ambiente sviluppo: Linux, Node 22.23.5, Chromium (Playwright 1.63), Python 3.13 con
`ortools==9.15.6755`, `reportlab`, `openpyxl` in virtualenv temporaneo. CI: workflow `Desktop Test` (Node 24.14.0).

## CI GitHub Actions (esecuzioni reali)
| Branch / PR | Desktop Test (Ubuntu, Node 24.14.0) | Desktop Windows (setup Inno + smoke test) |
|---|---|---|
| `claude/fase1-consolidamento` · PR #3 | successo | successo |
| `claude/fase2-calcoli-dati` · PR #4 | successo | successo |
| `claude/concept-ui` · PR #5 (`7e497ca`) | successo | successo |
| `claude/nuova-interfaccia` · PR #6 (`df92be5`) | **39 PASS, 0 FAIL, 0 SKIP** | successo: «Smoke test superato: versione 89.0.0, aggiornamento con motore aperto, dati conservati.» |

Lo smoke test Windows gira su un runner GitHub `windows-latest`. Verifica in sequenza:
1. rimozione del vecchio canale ZIP e dei collegamenti doppi;
2. collegamento sul desktop e versione nel registro;
3. avvio del motore e `/health`;
4. aggiornamento con il motore aperto;
5. database identico (hash) dopo reinstallazione e disinstallazione;
6. collegamenti rimossi.

Il setup è l'artifact `Gestione-Orari-PV-Windows` (24 MB) dell'esecuzione
https://github.com/SaviniMarco/gestione-orari-pv/actions/runs/47523801510.
**Non è un PC aziendale reale:** restano da provare Edge, SmartScreen e criteri aziendali (T-07).

Fallimento CI trovato e corretto: `test_concepts.js` sul runner Ubuntu dava 51 px di overflow a 1280×720 nel concept C. Il runner non ha Segoe UI e usa un font di ripiego più largo. Ora il test forza un font largo e riproduce il caso (41–60 px senza la correzione).

## Fase 5 — `claude/nuova-interfaccia` — `node tests/run_all.js`
**39 PASS, 0 FAIL, 0 SKIP.** Nuovo test `test_shell89.js` (13 controlli, eseguito 3 volte di fila senza errori), che copre:
- menu per aree alle 4 risoluzioni;
- ritorno automatico alla Home dopo l'avvio (BUG-004): il test fallisce se si toglie la correzione, verificato;
- numeri della Home ricalcolati dalle fonti uniche, ricavi «4.200» (BUG-005);
- conteggi delle criticità coerenti (BUG-006);
- «Risolvi» che apre il giorno giusto;
- aggiornamento in tempo reale e focus conservato;
- tempo pieno 38 h;
- ricerca Ctrl+K;
- C3 e menu comprimibile.

Test esistenti aggiornati alla nuova navigazione: cambiano solo i selettori della barra a schede sostituita, i percorsi verificati restano gli stessi. Riguarda `test_dock_a2`, `test_layout87`, `test_workflow88` e `test_browser78`.

**`test_browser85` instabile già prima di questa fase:** falliva 1 volta su 4 sul codice di `claude/concept-ui`. La causa era nel test: simulava il guasto disco senza attendere che il valore precedente fosse salvato, e il salvataggio automatico con ritardo unisce due modifiche ravvicinate. Ora il test attende il salvataggio: 5 esecuzioni su 5 riuscite.

### Prestazioni prima/dopo (T-09, misura singola, Chromium headless su Linux, non su PC Windows)
Tempo dall'apertura della schermata al primo disegno (ms). Il caso «CPU ÷4» usa la limitazione della CPU di Chromium.
Negozio sintetico: 6 persone, settimana completa. Script: `apri schermata → requestAnimationFrame`.

| Schermata | Prima ×1 | Dopo ×1 | Prima ÷4 | Dopo ÷4 |
|---|---|---|---|---|
| Avvio (pronto) | 617 | 577 | 2077 | 2214 |
| Home | 10 | 39 | 23 | 142 |
| Persone | 31 | 30 | 103 | 112 |
| Pianificazione | 40 | 38 | 180 | 130 |
| Produttività | 33 | 33 | 317 | 220 |
| Controllo | 14 | 7 | 34 | 29 |

La Home è più lenta perché ora esegue il controllo completo della settimana. Prima mostrava solo 2 numeri. Il risultato è in memoria condivisa con il badge del menu e viene ricalcolato solo quando cambiano i dati. Sono misure singole: variazioni sotto i 30 ms non sono significative.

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
