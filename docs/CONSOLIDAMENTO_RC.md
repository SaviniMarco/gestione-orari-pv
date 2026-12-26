# Consolidamento release candidate 98.0.0 (12/12/2026)

Mandato di Marco del 12/12 (fasi 1–8): versione stabile, nessuna funzione nuova, nessuna regola aziendale cambiata in
autonomia. Tutto su dati sintetici, in sandbox Linux (2 CPU per il motore, `GOPV_SOLVER_MAX_THREADS=2`). Nessun Colab reale,
nessun Windows, nessun servizio a pagamento.

## 1. Versioni
| | Partenza | Arrivo |
|---|---|---|
| Programma | 97.0.0 | 98.0.0 |
| Motore | v97.0 | v98.0 |
| Notebook | NB-97.0 | NB-98.0 (celle 2 e 3 = motore e verificatore, `tools/sync_notebook.py --check`) |
| Commit | `746652e` (`claude/project-thread-z54xd1`, PR #26) | branch `claude/consolidamento-rc` (commit in fondo) |

Commit: f205805 (fase 1), 27fe2f1 (fase 2), 4592dc5 (fasi 3–4), 55012e9 (fase 5), 05d95d3 (fase 7), 94e4bab (RC-09, versione, documenti).

## 2. Anomalie dell'audit (fase 1): tutte confermate e corrette
Ogni test nuovo è stato eseguito anche sul codice 746652e (copia in `/tmp/rc/old`) e lì fallisce.

| ID | Anomalia | Correzione | Test |
|---|---|---|---|
| RC-01 | Chiavi: regola saltata se nessuno ha le chiavi (controllo finale, controllo prima di Colab, motore, verificatore) | Regola sempre applicata se obbligatoria e minimo > 0 | test_rc_anomalie.js, test_rc_chiavi.py |
| RC-02 | Ore contrattuali: tolleranza nascosta 0,26 h | Confronto in minuti; avviso di granularità se il contratto non è a quarti d'ora | test_rc_anomalie.js |
| RC-03 | Resoconto: differenze su ore arrotondate per giorno | Minuti, arrotondamento solo a video | test_resoconto99.js |
| RC-04 | Consuntivo confermabile a settimana in corso | Dal lunedì successivo (ora di Roma) | test_resoconto99(_ui).js |
| RC-05 | Storico domeniche letto con il contratto attuale; storico mancante = «nessuna domenica» | Fotografia dei contratti in archivio; settimane vecchie = «incerto» con avviso | test_rc_anomalie.js |

## 3. Anomalie nuove trovate e corrette
| ID | Anomalia | Dove è emersa | Test |
|---|---|---|---|
| RC-06 | Excel unico: ricaricare il file appena scaricato dava «nome cambiato» sulle schede vecchie | ciclo completo | test_rc_ciclo_ui.js, test_people82.js |
| RC-07 | Chiavi bastanti giorno per giorno ma non sulla settimana → Colab INFEASIBLE senza spiegazione | ciclo completo | test_rc_fattibilita.py (G2) |
| RC-08 | Riepiloghi: ogni giorno arrotondato prima di sommare (3 × 20 h 50 = 62,49) | fase 5 | test_rc_riepilogo.js |
| RC-09 | Malattia dopo la pubblicazione valutata con la quota del contratto e non con il turno perso: ripubblicazione rifiutata | ciclo completo | test_rc_anomalie.js, test_rc_ciclo_ui.js — **scelta di Marco: ore del turno pubblicato** (D-289) |
| M-03…M-08 | Incoerenze di regole tra programma, controllo finale, motore e verificatore | matrice | test_rc_matrice.js/.py |

## 4. Regole (fase 2)
Matrice completa in `docs/MATRICE_REGOLE.md`. Restano **non corrette** perché servirebbero funzioni nuove: M-09
(`presidio_max_generale`, `fallback_reparto` senza comando in Regole/Excel) e M-10 (`presidio_target_reparto` non
nell'Excel unico). Registrate come T-284.

## 5. Controllo prima di Colab (fase 3)
Esempi A–H tutti coperti da test, ciascuno anche con il caso «nessun falso allarme». Categorie distinte: Mancanza certa /
Dati da completare / Obiettivo a rischio / Nessuna impossibilità evidente. La presa d'atto non cambia la categoria e il
controllo finale la ignora (nessuna violazione validata). Difetti trovati: solo G (= RC-01) e le chiavi settimanali (RC-07).

## 6. Domeniche ed equità (fase 4)
Mese con 5 domeniche, settimana a cavallo di mese, domenica di ferie (non conta), cambio anno, nuovo assunto: nessun
difetto (test_rc_domeniche.js). Pesi del motore non toccati. Neutralità dei nuovi assunti: test_equita96.py parte 1.

## 7. Precisione numerica (fase 5)
9,6 / 9.6, 9,75, 37,5, 1.420, 1.518, 1.234,56, cella vuota ≠ 0: corretti (test_rc_numeri.js). Riconciliazione ore su 20
scenari da 5/10/15/25/40 persone: ore disponibili = distribuite + non distribuibili al centesimo. «1,420» negli ingressi
resta 1,42 (decimale italiano, regola già stabilita, test_separators871).

## 8. Motore: esiti e tempi (fase 6)
Esiti distinti già presenti e coperti da test: COMPLETO, PARZIALE (impossibilità dimostrata o tempo scaduto), IMPOSSIBILE,
NESSUNA_PROPOSTA, ERRORE_TECNICO; solo COMPLETO/PARZIALE importabili; un risultato vuoto non sovrascrive; B parte da A
(test_esiti93(_ui), test_calcoli96(_ui), test_solver79).

Confronto prima/dopo, scenari sintetici `tests/bench/genera_scenari.py`, soluzione A, 60 s, 2 worker, verificatore Colab:

| Persone | Prima (v97.0) | Dopo (v98.0) | Primo orario completo prima → dopo | Fasce negozio sotto minimo prima → dopo | Violazioni (verificatore) |
|---|---|---|---|---|---|
| 5 | COMPLETO | COMPLETO | 2,7 → 2,8 s | 0 → 0 | 0 → 0 |
| 10 | COMPLETO | COMPLETO | 4,3 → 4,3 s | 0 → 0 | 0 → 0 |
| 15 | PARZIALE (tempo) | PARZIALE (tempo) | — | 19 → 13 (ore mancanti 5,25 → 4,0) | 0 → 0 |
| 25 | COMPLETO | COMPLETO | 20,6 → 15,0 s | 0 → 0 | 0 → 0 |
| 40 | PARZIALE (tempo) | PARZIALE (tempo) | — | 241 → 241 | 0 → 0 |

Lettura: nessuna regressione. Le differenze su 15 e 25 persone sono nella variabilità del solver (esecuzioni singole). A 60 s
gli scenari da 15 e 40 persone non arrivano all'orario completo: sono tarati per 180–300 s (docs/BENCHMARK_FASE8.md). Il
ciclo completo con motore reale (12 persone, 120 s) ha dato COMPLETO in tutte e 6 le esecuzioni, con primo orario completo
tra 13 e 104 s: il tempo varia molto da un'esecuzione all'altra.

## 9. Ciclo completo (fase 7)
`tests/test_rc_ciclo_ui.js`, programma reale + motore reale: negozio nuovo → Excel unico (chiavi, presidio, ingressi
«1.420») → regole → riconciliazione curva → prepara settimana (Mancanza certa con 2 chiavi, poi nessuna impossibilità) →
file per Colab pseudonimizzato → motore → importazione → controllo finale = validazione del server → pubblicazione →
malattia → consuntivo → CSV bloccato da «modificata» → ripubblicazione → CSV Zucchetti con la malattia (codice MAL) e i nomi
reali → riavvio del server con stato identico. Esito e suite completa in `TEST_REPORT.md`.

## 10. Non verificabile qui
Installer Windows (serve run-ci su CircleCI), Colab reale e sua velocità, Excel aperto e salvato su Windows, tracciato
Zucchetti aziendale reale, database reale di Ravenna/Forlì.

## 11. Rischi residui
- **Chiavi**: la regola predefinita è obbligatoria con minimo 1. Un negozio che non ha mai segnato chi ha le chiavi ora vede
  «Mancanza certa» e non può validare finché non le assegna (o mette la regola preferibile). È l'applicazione corretta della
  regola, ma al primo avvio può sorprendere.
- **Storico domeniche**: le settimane confermate prima della 98.0.0 non hanno la fotografia dei contratti: avviso
  «storico incerto» finché non escono dal mese.
- **Tempi del motore**: non deterministici; sotto carico lo stesso file dà COMPLETO o PARZIALE. Da misurare su Colab reale.
- M-09, M-10 aperte (T-284).
