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
Vedi `TEST_REPORT.md` (sezione T-140) e §7.

## 7. Simulazioni multi-settimana (punto 38)
Vedi sotto (compilato con i risultati reali).
