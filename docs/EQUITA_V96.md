# Equità delle rotazioni e persone da pianificare — revisione dopo il collaudo reale 95 (Ravenna)

**Punti della revisione:** 14, 17–24, 38 · **Branch:** `claude/project-thread-ms7ss8` (PR verso `claude/project-thread-fkjob5`, PR #18)
**ID:** D-140…D-147, BUG-140…BUG-144, T-140…T-142 · **Dati:** solo sintetici · **Data:** 2026-12-07

Riferimento storico: `docs/AUDIT_EQUITA_ROTAZIONI.md` (audit AE-01…AE-17). Qui c'è cosa è stato cambiato, perché, dove,
cosa è stato misurato e cosa resta.

## 1. Anomalie corrette (causa effettiva e file)

| ID | Problema visto | Causa effettiva | File |
|---|---|---|---|
| BUG-140 | Ravenna: 33 persone nell'input, 25 pianificate; 8 (210 h) escluse con motivo ESCLUSO_PRESIDIO | Nel motore `_solver_excluded` serviva sia per «non conta nella copertura» sia per «non pianificare»: chi era escluso dal presidio (flag personale o reparto fuori presidio) usciva dal calcolo. Il programma intendeva solo «non conta» (etichetta «Escluso dal conteggio del presidio»; `escluso_pianificazione` era un flag separato) | motore: `_solver_excluded`, `_v96_not_planned`, `_solve` (elenchi `active`/`counting`), diagnosi `_diag_employee_exclusion_reason`, `_v96_presidio_note`, copertura in output; programma: `ui90-people.js`, `equita96.js`, `prepare94.js` |
| BUG-141 | Domeniche: squilibri annuali, nuovi assunti «in credito», sequenze lunghe | Conteggi assoluti; costo `(storico+1)×peso` per ogni sabato/domenica a tutti (spingeva fuori dal weekend), nessuna recenza, nessuna proporzione a presenza/contratto | motore: `_v96_history_stats`, `_v96_equity_targets`, `_v96_band`, blocco «v96 equità» in `_solve` |
| BUG-142 | Preferenze di riposo ignorate (5/20 sabati, 8/17 domeniche) ed equità quasi senza effetto | Termini piccoli nel livello «qualità», risolto dopo il fabbisogno bloccato e spesso senza tempo | motore: `_V91_TIER_SHARE` (livello 4 «equità»), `obj_eq`, preferenze in fabbisogno + equità |
| BUG-143 | Mattine/pomeriggi/spezzati non bilanciati; turni scritti a mano non considerati | Nessun termine di equità settimanale per tipologia; i giorni bloccati non entravano nei contatori delle tipologie | motore: indicatori `v96_e/l/m/p`, gruppi confrontabili, `_v93_manual_week_counts` (tipologie); `rotation93.js` |
| BUG-144 | Equità «HARD» rendeva impossibile il calcolo | Vincolo «scarto ≤ 1» tra ogni coppia di dipendenti, anche con contratti diversi | motore: HARD = peso ×3 |

Nota sulle preferenze di Ravenna: le 37 preferenze erano in buona parte le proposte automatiche della versione 95.0.0
(«Lascia come preferenza» su 40 proposte senza storico), poi tolte con D-73. Le nuove preferenze sono rare; ora sono
rispettate ogni volta che non tolgono copertura. Su un giorno di picco in cui serve tutto l'organico cedono (scelta voluta).

## 2. Funzioni già presenti e mantenute
Storico consolidato solo a «validata/pubblicata» con chiave = settimana (nessun doppio conteggio, generare non incrementa,
ripubblicare sovrascrive); solo settimane precedenti nel calcolo (D-53); definizione unica di apertura/chiusura/spezzato (D-53);
turni scritti a mano bloccati con ore e copertura scalate (fase 10); «R» = riposo deciso vincolante (D-51); massimo 2 domeniche
di riposo al mese e domenica obbligatoria (D-64/D-65); domeniche decise da Colab senza proposte (D-73); rotazione A/B/C dei fissi;
controllo dei turni a mano non conformi prima di Colab (D-54); identità `employee_id` nello storico.

## 3. Funzioni nuove
1. **Pianificazione distinta dal presidio** (D-140): nella scheda «Chi pianifica i turni» (Colab / a mano / temporaneamente non
   disponibile) e «Non conta nel presidio commerciale». Motivi in diagnosi: `PIANIFICATO_A_MANO`, `NON_DISPONIBILE`,
   `FERIE_SETTIMANA`, `ESCLUSO_PIANIFICAZIONE` (regola precedente: reparto escluso + orario fisso), `REGIA_NON_SOLVER`;
   pianificati fuori presidio in `pianificati_fuori_presidio`.
2. **Prepara la settimana › Persone da pianificare**: totali, da Colab, a mano, non pianificate con motivo, fuori presidio, ore di
   contratto, ore già scritte a mano (turni e «R»), ore residue, **ore che non entrano nei giorni rimasti**.
3. **Equità annuale proporzionale** (D-141), **cambio anno** (D-146), **livello equità** (D-143), **tipologie settimanali** (D-142,
   D-143), **preferenze** (D-145).
4. **Storico v96** (D-147) e **report «Equità e rotazioni»** in Report e storico (punto 24): periodo settimana, mese, trimestre,
   anno, personalizzato, storico pluriennale; per persona domeniche, sabati, weekend liberi, festività, mattine, pomeriggi,
   spezzati, aperture, chiusure, ore oltre contratto, domeniche di fila; atteso, scostamento, tolleranza, periodo di presenza;
   stato «nella tolleranza / da monitorare / da riequilibrare / giustificato da vincoli» con il vincolo scritto.

## 4. Regole (valori iniziali da tarare, non soglie rigide)
| Parametro | Valore | Dove |
|---|---|---|
| Mattina / pomeriggio | continuato che non lavora oltre / prima di metà giornata ± 60' | `_V96_ZONA_CENTRALE_MIN`, `rotation93.js` |
| Spezzato | pausa ≥ soglia di conteggio (120'); pausa breve = continuato | regole |
| Tolleranza weekend e festività | ±max(1; 6% delle occasioni) | `_V96_TOLLERANZA_WEEKEND` |
| Tolleranza tipologie (annuale) | ±max(1; 10% delle giornate lavorate) | `_V96_TOLLERANZA_TIPI` |
| Tolleranza tipologie (settimana) | scarto ±1 tra confrontabili; oltre 1: 1×, oltre 2: 3× | `equita_tipologie` (peso 3) |
| Penalità a fasce | dentro tolleranza lieve, poi 3× e 6× | `_v96_band` |
| Domeniche di fila | costo dalla 2ª, più alto dalla 3ª | blocco v96 |
| Cambio anno | 25% dello scostamento dell'anno prima + finestra 8 settimane | `_V96_RIPORTO_ANNO_PRECEDENTE`, `_V96_FINESTRA_SETTIMANE` |
| Quota weekend per contratto | 1 per 4–5 giorni, giorni/5 sotto (min 0,4); contratto solo weekend fuori confronto | `_v96_weekend_quota` |
| Preferenza di riposo | 3×(2+2×copertura picchi) nel fabbisogno + livello equità | peso `preferenze_riposo` |
| Tempo del livello equità | 15% (fabbisogno 40%, qualità 25%) | `_V91_TIER_SHARE` |

## 5. Cosa deve sapere lo Store Manager
- Chi era «escluso dal presidio» nei database esistenti **ora riceve un orario da Colab** con tutte le ore di contratto. Se quella
  persona (es. il direttore) scrive da sé i propri turni, nella scheda va scelto «A mano dal direttore». «Prepara la settimana» la
  elenca prima di creare il file e segnala le ore che non entrano nei giorni rimasti.
- La prima settimana dopo l'aggiornamento lo storico precedente non ha mattine/pomeriggi/disponibilità: il motore usa le regole
  equivalenti (conta come occasione solo una settimana lavorata). Dalla prima settimana validata con la nuova versione i dati sono completi.

## 6. Test realmente eseguiti
- Nuovi: `test_equita96.py` (17 controlli), `test_equita96.js` (18), `test_equita96_ui.js` (6, browser con SQLite).
- Suite completa (`GOPV_TEST_PYTHON=python3 node tests/run_all.js`, Linux, CPU contesa): **66 PASS, 2 FAIL**.
  `test_equita96.py` (4a: 37,5 h su 40 con esito A_CON_MANCANZE sotto carico) e `test_regole91.py` (82% invece di 85%, test già noto come instabile)
  rieseguiti da soli: **PASS entrambi**. Il controllo 4a ora chiede 40 h esatte solo con esito A_COMPLETA.
- Non provato: copia del database reale, Colab reale, Windows.

## 7. Simulazioni multi-settimana (punto 38)
Script: `tests/audit_equita/simula96.py` (calcolo settimana per settimana con lo storico che si accumula) e `analizza96.py`.
Organici sintetici del generatore di benchmark. Eventi: ferie a rotazione, assenza lunga 6 settimane, assunzione a 1/3 del periodo,
cessazione a 3/4, cambio contratto 30→24 h a metà, contratto solo weekend (da 10 persone), riposo fisso MER, spezzato manuale ogni 4 settimane,
festività, dicembre con obiettivo +1 persona (picco). Vecchio = motore della PR #18 prima di questa PR, nuovo = questa PR.

| Persone | Motore | Sett. | Complete | Copertura % | Scarto curva | Dom. entro toll. | Sab. entro toll. | Nuovo assunto (dom.) | Max dom. di fila | ≥4 di fila | Tipologie sett. scarto ≤1 | Scarto medio matt/pom/spez | Tempo s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | nuovo | 53 | 36 | 99.18 | 165.7 | 40% | 40% | -4.93 | 8 | 3 | 33% (9) | 1.67/1.11/1 | 8.5 |
| 5 | vecchio | 53 | 36 | 99.29 | 156.7 | 20% | 0% | -0.23 | 8 | 4 | 22% (9) | 1/1.67/1.44 | 8.5 |
| 7 | nuovo | 53 | 16 | 87.28 | 231.8 | 43% | 43% | +1.45 | 7 | 6 | 38% (13) | 0.69/0.92/1.23 | 10.0 |
| 7 | vecchio | 53 | 16 | 88.01 | 228.3 | 14% | 43% | -3.03 | 12 | 5 | 50% (12) | 0.75/0.83/1.33 | 10.1 |
| 10 | nuovo | 53 | 52 | 99.96 | 366.0 | 38% | 25% | n.d. | 7 | 7 | 65% (69) | 0.64/0.48/0.83 | 11.2 |
| 10 | vecchio | 53 | 52 | 99.91 | 337.0 | 25% | 38% | n.d. | 14 | 7 | 57% (75) | 0.59/0.48/0.91 | 11.2 |
| 15 | nuovo | 53 | 0 | 61.28 | 805.8 | 54% | 38% | +0.29 | 8 | 9 | 56% (61) | 0.87/0.98/0.72 | 18.0 |
| 15 | vecchio | 53 | 1 | 61.09 | 810.1 | 15% | 23% | -3.15 | 8 | 9 | 54% (56) | 0.93/0.88/0.89 | 17.8 |
| 25 | nuovo | 26 | 19 | 86.77 | 902.4 | 9% | 17% | -1.19 | 12 | 18 | 52% (104) | 0.92/0.82/1.12 | 25.0 |
| 25 | vecchio | 26 | 24 | 97.91 | 764.9 | 30% | 22% | -4.28 | 14 | 16 | 58% (124) | 0.85/0.82/1.11 | 23.6 |
| 33 | nuovo | 16 | 0 | 55.24 | 1857.8 | 52% | 45% | +2.7 | 8 | 8 | 72% (61) | 0.62/0.61/0.66 | 28.7 |
| 33 | vecchio | 16 | 0 | 40.65 | 2101.8 | 55% | 39% | -0.93 | 9 | 7 | 71% (45) | 0.53/0.67/0.6 | 28.8 |
| 40 | nuovo | 12 | 0 | 13.82 | 2733.2 | 60% | 68% | +0.28 | 12 | 6 | 73% (26) | 0.69/0.77/0.65 | 49.0 |
| 40 | vecchio | 12 | 0 | 34.11 | 2236.2 | 46% | 65% | +1.52 | 8 | 6 | 67% (45) | 0.71/0.56/0.8 | 48.7 |

Lettura (colonne «entro toll.» = quota di persone entro ±max(1; 6%) dell'atteso proporzionale):
- **Domeniche**: il nuovo motore porta più persone in tolleranza a 5, 7, 10, 15 e 40 persone (es. 15 persone: 54% contro 15%);
  peggiora a 25 (9% contro 30%) e di poco a 33 (52% contro 55%). **Sabati**: meglio a 5, 15, 33, 40; peggio a 10 e 25; pari a 7.
- **Domeniche di fila**: massimo dimezzato a 7 e 10 persone (7 contro 12 e 14), peggiore a 40 (12 contro 8).
- **Tipologie settimanali** (mattina/pomeriggio/spezzato entro ±1 tra confrontabili): meglio o pari in 5 casi su 7, peggio a 7 e 25.
- **Nuovo assunto**: più vicino all'atteso a 7, 15, 25, 40; peggio a 5 (-4,9) e 33 (+2,7). A 10 persone «n.d.» perché l'assunto
  sintetico non è disponibile nel weekend.
- **Copertura**: pari tra i due motori a 5, 7, 10, 15. A 25 e 40 il nuovo risulta peggiore (86,8% contro 97,9%; 13,8% contro 34,1%), ma
  le due simulazioni giravano in parallelo sulla stessa macchina con 20–30 s a settimana. Ho rieseguito da sole, con lo stesso storico,
  le 3 settimane peggiori a 25 persone (28/12, 25/01, 01/02) con 20 s e con 60 s: **100% di copertura con entrambi i motori**.
  Il calo è quindi dovuto al tempo e alla CPU contesa, non al nuovo livello equità. A 15, 33 e 40 persone l'organico sintetico con
  questi eventi è sotto il fabbisogno: copertura bassa con entrambi i motori, confronto di equità meno significativo.

Cosa **non** è stato fatto (dichiarato):
- 25, 33 e 40 persone su 26, 16 e 12 settimane invece di un anno (tempo macchina); 5–15 persone su 53 settimane.
- Un solo seme per simulazione, tempo 8–30 s a settimana invece dei 900 s predefiniti di Colab.
- Nessun calcolo su Colab reale né su dati reali; il picco di traffico è simulato solo come +1 persona di obiettivo a dicembre.
- Le simulazioni a 25 e 40 persone non sono state ripetute per intero in condizioni pulite.
I file completi `sim96_*.json` non sono nel repository (rigenerabili con lo script); il riepilogo è in `tests/audit_equita/risultati_sim96.json`.

Conclusione: miglioramento misurabile ma non uniforme. La taratura (T-142) va fatta con Marco sulla copia del DB, in locale.
