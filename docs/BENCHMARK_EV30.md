# EV-30 — Benchmark del motore v98.2 su organici 5–40 (12/12/2026)

Container Linux (non Colab reale), dati sintetici deterministici (`desktop/tests/bench/genera_scenari.py`, aggiunte le
taglie 13, 20, 30), runner `esegui_benchmark.py` (2 prove alla volta, 2 core ciascuna come Colab gratuito, CP-SAT 2 worker,
seed predefinito), **tempo massimo dimezzato** (fattore 0,5: 60–150 s). Metriche dal verificatore indipendente del runner.
A = orario senza straordinario; B = straordinario equo che parte dalla A (soluzione iniziale).

| Scenario | Sol. | Esito | Prima soluzione (s) | Tempo (s) | Minimo % | Reparti % | Ore esatte % | Violazioni |
|---|---|---|---|---|---|---|---|---|
| org05 | A | COMPLETA | 2,3 | 60,6 | 100 | 100 | 100 | 0 |
| org05 | B | straordinario equo | 2,1 | 60,6 | 100 | 100 | 40 | 0 |
| org07 | A | COMPLETA | 7,9 | 60,8 | 100 | 100 | 100 | 0 |
| org07 | B | straordinario equo | 3,9 | 60,9 | 100 | 100 | 29 | 0 |
| org10 | A | COMPLETA | 4,6 | 61,3 | 100 | 100 | 100 | 0 |
| org10 | B | straordinario equo | 4,1 | 61,2 | 100 | 100 | 30 | 0 |
| org13 | A | COMPLETA | 7,4 | 76,3 | 100 | 100 | 100 | 0 |
| org13 | B | straordinario equo | 5,7 | 76,4 | 100 | 100 | 33 | 0 |
| org15 | A | **PARZIALE** (con mancanze) | 39,7 | 84,9 | 95,1 | 82,9 | 50 | 0 |
| org15 | B | straordinario equo | 26,3 | 91,7 | 100 | 100 | 29 | 0 |
| org20 | A | COMPLETA | 11,1 | 107,6 | 100 | 100 | 100 | 0 |
| org20 | B | straordinario equo | 10,4 | 107,6 | 100 | 100 | 42 | 0 |
| org25 | A | COMPLETA | 12,3 | 123,0 | 100 | 100 | 100 | 0 |
| org25 | B | straordinario equo | 11,8 | 123,1 | 100 | 100 | 30 | 0 |
| org30 | A | COMPLETA | 21,2 | 138,8 | 100 | 100 | 100 | 0 |
| org30 | B | straordinario equo | 14,6 | 138,8 | 100 | 100 | 29 | 0 |
| org40 | A | COMPLETA | 39,6 | 155,3 | 100 | 100 | 100 | 0 |
| org40 | B | straordinario equo | 22,9 | 155,4 | 100 | 100 | 46 | 0 |
| org07 cassa insufficiente | A | PARZIALE (atteso: cassa impossibile) | 3,9 | 30,9 | 100 | 86,8 | 100 | 0 |

## Lettura
- 8 organici su 9 completi a metà del tempo normale; prima soluzione valida entro 40 s anche con 40 persone.
- **org15 A** resta parziale con il tempo dimezzato (scenario noto come il più vincolato: ferie intera + 3 reparti); la B
  copre tutto con straordinario. Con il tempo pieno non rieseguito in questo giro.
- «Ore esatte» basse nella B sono attese (la B è proprio lo straordinario).
- Confronti richiesti dal piano: **A** (Colab) = righe A; **C** (Colab + soluzione iniziale) = righe B (partono dalla A);
  **D** (solo locale) = `docs/BENCHMARK_EV20.md` (non all'altezza, fermato). **B** (Colab + preparazione) e più seed:
  **non eseguiti** in questo giro. Settimane consecutive: non eseguite qui (coperte da test_stabilita91, non bloccante).
