# Audit: storico, rotazioni ed equità dei turni (Gestione Orari PV)

**Data:** 2026-12-06 · **Branch dell'audit:** `claude/audit-equita-rotazioni` (creato da `claude/fase9-fattibilita-coperture`, il ramo
più avanzato: contiene PR #10 e PR #11) · **Codice del prodotto:** non modificato (nessun cambio a programma, motore, notebook, versione).
Aggiunti solo script di misura in `desktop/tests/audit_equita/` (dati sintetici) e questo report.

Fonti lette: `desktop/app/index.html` (programma), `desktop/app/week-audit83.js`, `desktop/app/server.js`, `desktop/app/ui90-rules.js`,
`desktop/solver/presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py` (motore = cella 2 del notebook Colab).
PR #9 (Codex, interfaccia) non tocca storico/rotazioni/equità del motore (verificato con `grep`: solo la pagina Regole mostra le tre voci di equità).

Legenda affidabilità: **[codice]** = letto nel sorgente con riga; **[misurato]** = eseguito in sandbox con OR-Tools 9.15 su dati sintetici;
**[stima]** = valutazione non misurata.

---

## Sintesi per la direzione

| Tema | Stato oggi | Gravità |
|---|---|---|
| Equità settimanale mattine / pomeriggi / aperture / intermedi | **Non esiste** nel motore: nessun conteggio né obiettivo. | Alta |
| Equità settimanale spezzati | Solo un tetto «max spezzati a settimana» (3) e una penalità sullo storico. | Media |
| Equità annuale weekend / chiusure / spezzati | Esiste, ma: conteggi **assoluti** (nessuna proporzione a contratto o presenza), **tutto lo storico senza limite di anno**, settimane **future** incluse, peso **lineare** e collocato nell'ultimo livello (qualità) dopo che copertura e fabbisogno sono già fissati. | Alta |
| Festività lavorate, weekend liberi, domeniche consecutive | Non memorizzate per il motore, non usate. | Alta |
| Turni manuali **dentro** il calcolo | Ore, giorni e copertura **sì**; tipologia (spezzato, chiusura, sabato/domenica) **no**: il motore non li conta nell'equità della settimana. Misurato: con uno spezzato manuale a MARIO il motore gliene assegna un secondo. | Alta |
| Riposo inserito a mano (senza lucchetto) | **Ignorato**: MARIO messo a riposo il mercoledì viene fatto lavorare il mercoledì [misurato]. | Alta |
| Turno manuale non conforme a una regola | Nessun avviso prima di Colab; il motore restituisce un **orario d'emergenza vuoto per tutti** in 0 s [misurato]. Il tuo esempio «spezzato di 6 ore» è vietato dalla regola predefinita «nessuno spezzato fino a 6 h». | Alta |
| Nuovi assunti / cessati / cambio contratto | Date di assunzione/cessazione usate solo dalla Produttività; il motore non le riceve. Nuovi assunti partono da 0 = «in credito» → ricevono più domeniche. | Alta |
| Cambio anno | Motore: nessun cambio anno (somma tutto). Programma: `storico_anno` usa l'anno **del PC**, non quello della settimana. | Media |
| Storico: duplicazioni | Nessuna: chiave = settimana, sovrascritta a ogni validazione. Le generazioni multiple non incrementano. | OK |
| Cruscotto equità | Non esiste. | Media |
| Domeniche consecutive | Lo storico pesa il totale, non la recenza: in simulazione 52 settimane con storico 12 e 14 domeniche consecutive [misurato, tempi brevi]. | Alta |

**Raccomandazione:** sistema misto (progressivo annuale per tipologia + finestra mobile 8 settimane), atteso **proporzionale alle
opportunità reali** della persona, penalità **progressiva a fasce di tolleranza**, equità settimanale al livello fabbisogno con peso
contenuto, turni manuali conteggiati come costanti nei contatori della settimana. Dettagli §15–§22.

---

## 1. Funzionalità già implementate

| # | Funzionalità | Dove | Note |
|---|---|---|---|
| 1 | Contatori settimanali per persona: ore, giorni, aperture, chiusure, sabati, domeniche, weekend, spezzati, ore/giorni cassa, modelli A/B/C | `index.html` `calcRot63` (riga 17869) | Calcolati sulla griglia `D.entries` |
| 2 | Consolidamento nello storico solo a «Validata» / «Pubblicata» | `_v62UpdateRotazioniHistory` (17874), `v63SetWeekStatus` (17886) e v74 (19823) | Bozze in `rotazioni_draft` |
| 3 | Persistenza SQLite tabella `rotation_history(week_start, employee_id, rotation_type)` | `server.js` 71, 91 | Chiave primaria impedisce doppioni |
| 4 | Export a Colab di tutto lo storico (`rotazioni_v62`/`v63`: `rotazioni_history`, `rotazioni_draft`, `storico_turni`) | `index.html` v74 `installExport74` (≈19846) | |
| 5 | Equità motore su sabati, domeniche, chiusure, spezzati (soft/hard/off da Regole) | motore 2184-2235 | v. §4-5 |
| 6 | Rotazione modelli A/B/C dei dipendenti fissi | motore 2136-2160 + `storico_anno.template_counts` | Solo per i fissi |
| 7 | `storico_anno` per dipendente (domeniche, sabati, festivi, aperture ≤10:00, chiusure ≥19:00, spezzati, modelli) | `_schCalcolaStoricoAnno` (16560) | Il motore usa solo i modelli A/B/C |
| 8 | `medie_team` (medie, min, max per metrica) | `_schCalcolaMediaTeam` (16660), export 15969 | **Mai letto dal motore** |
| 9 | Controllo «Verifica e pubblica» in equità HARD (scarto ≤1 storico+settimana) | `week-audit83.js` 373-395 | Stesso criterio del motore |
| 10 | Turni manuali bloccati / preferiti / auto; export «completa e blocca» predefinito | `_schExportJSON` (16004-16070) | v. §6 |

## 2. Dati memorizzati (per dipendente)

| Informazione | Memorizzata | Dove | Calcolo | Aggiornata | Periodo | Storico | Esportata | Usata dal motore | Peso |
|---|---|---|---|---|---|---|---|---|---|
| Mattine | No | — | — | — | — | No | No | No | — |
| Pomeriggi | No | — | — | — | — | No | No | No | — |
| Spezzati | Sì | `rotazioni_history[w].dipendenti[n].spezzati`; `storico_anno.spezzati` | pausa ≥120' (`calcRot63`); in `storico_anno` basta avere `e2/u2` (definizione diversa) | validazione | tutte le settimane | Sì | Sì | Sì (soft): `-(storico+1)·peso·spezzati_settimana` | `equita_spezzati` 2 (pagina) → livello 3 |
| Continuati / intermedi | No (solo `tipo_turno` «intermedio» delle ultime 2 settimane in `storico_anno`) | — | — | — | — | — | Sì (non usato) | No | — |
| Aperture | Sì | `rotazioni_history.aperture` (inizio ≤ apertura+15'); `storico_anno.aperture` (inizio ≤10:00) | due definizioni diverse | validazione | — | Sì | Sì | **No** | — |
| Chiusure | Sì | `rotazioni_history.chiusure` (fine ≥ chiusura−15'); `storico_anno.chiusure` (≥19:00) | | validazione | tutte | Sì | Sì | Sì (soft): penalità su chi copre l'ultimo quarto d'ora | `equita_chiusure` 3 → liv. 3 |
| Sabati / domeniche lavorati | Sì | `rotazioni_history.sabati/domeniche`; `storico_anno.sabati/domeniche` | giorno con orario | validazione | tutte | Sì | Sì | Sì (soft) | `equita_weekend` 3 × `rotazione_weekend` (2-3) → liv. 3 |
| Sabati / domeniche di riposo | No (derivabile) | — | — | — | — | — | — | No | — |
| Weekend lavorati | Sì (`weekend` = sab+dom, non «weekend intero») | rotazioni | | | | Sì | Sì | No (letto ma non usato) | — |
| Weekend completamente liberi | No | — | — | — | — | — | — | No | — |
| Festività lavorate | Sì solo in `storico_anno.festivi` | `isFestivo` | | export | anno del PC | Sì | Sì | **No** | — |
| Festività non lavorate | No | — | — | — | — | — | — | No | — |
| Weekend / domeniche consecutive | No | — | — | — | — | — | — | No | — |
| Straordinari | Ore B per settimana in output; nessun progressivo | — | — | — | — | — | No | Solo nella settimana (B) | — |
| Ore contrattuali | Sì | `turni_db[n].fte` | | anagrafica | attuale (nessuna storicità) | No | Sì | Sì (hard) | — |
| Ore pianificate | Sì | `rotazioni_history.ore` | | validazione | | Sì | Sì | No | — |
| Disponibilità / assenze | Sì | `ferie_annuali`, calendario, `indisponibile_settimana`, fasce | | continuo | per data | Sì | Sì (settimana) | Sì (hard) | — |
| Data assunzione / cessazione | Sì (`data_inizio_contratto`/`data_assunzione`, `data_fine_contratto`) | `turni_db` | | anagrafica | | — | **No** | **No** (solo Produttività `_prod86People`, riga 5182) | — |

**Visualizzato ma non usato per generare:** `medie_team`, `storico_anno` (tranne modelli A/B/C dei fissi), `aperture`, `weekend`, `festivi`,
`cassa_ore/giorni` storiche, `ore` storiche. **Usato realmente:** sabati, domeniche, chiusure, spezzati di `rotazioni_history`; modelli A/B/C.

## 3. Cosa usa realmente il motore (matrice programma → export → motore)

| Informazione nel programma | Dato esportato | Funzione del motore | Vincolo / obiettivo | Peso effettivo | Verificato |
|---|---|---|---|---|---|
| Storico sabati/domeniche | `rotazioni_v62.rotazioni_history[*].dipendenti[*].sabati/domeniche` | `_solve`, blocco «fairness storica» (2184) | soft: `-(storico+1)·w·lavora_SAB/DOM`; hard: scarto ≤1 tra **ogni** coppia | `w = equita_weekend(3)·rotazione_weekend(2-3)`, livello 3 | [misurato] simulazione §14 |
| Storico chiusure | `…chiusure` | idem | soft: penalità sull'ultimo quarto d'ora del giorno | `equita_chiusure` 3, liv. 3 | [codice] |
| Storico spezzati | `…spezzati` | idem | soft: penalità per spezzato della settimana | `equita_spezzati` 2, liv. 3 | [misurato] S1 |
| Max spezzati/settimana | `limiti.max_spezzati_sett` | 2083 | soft (eccesso penalizzato) / hard | `equita_spezzati` 5, liv. 1 | [codice] |
| Modelli A/B/C fissi | `storico_anno.template_counts(_giorno)`, `ultimo_template_giorno` | 2136 | soft | 4 per uso + 10 se uguale all'ultimo | [codice] |
| Turni bloccati | `turni_manual_locked` | `_existing_state` (928) | giorno **bloccato** per il solver, ore scalate, copertura sottratta | hard | [misurato] |
| Turni preferiti | `turni_manual_preferred` | 2163 | soft | `stabilita_turni`·3 = 12/quarto d'ora, liv. 2 | [misurato fase 8] |
| Aperture storiche, weekend, festivi, medie_team, data assunzione, ore storiche | esportati (tranne date) | — | **nessuno** | — | [codice] `grep` |
| Mattine, pomeriggi, intermedi, weekend liberi, consecutività | non esistono | — | — | — | — |

## 4. Equità settimanale oggi

- Non esiste un obiettivo che distribuisca mattine, pomeriggi, intermedi o aperture tra persone comparabili [codice: nessun termine nel
  modello]. La distribuzione che si vede è un effetto collaterale di copertura, continuità di reparto, stabilità e spezzati.
- Spezzati: tetto settimanale per persona (`max_spezzati_sett`, predefinito 3) e penalità `(storico+1)` per spezzato: chi ha zero storico
  paga 1, non c'è confronto con gli altri della **stessa settimana**.
- Misurato (negozio sintetico 6 persone: 4 comparabili 30 h/5 gg + 2 da 40 h, 40 s, una esecuzione per scenario):

| Scenario | Stato | Scarto max tra i 4 comparabili (mattine / pomeriggi / spezzati / aperture / chiusure / domeniche) |
|---|---|---|
| S0 nessun manuale | A_COMPLETA | 1 / 2 / 0 / 3 / 1 / 0 |
| S1 spezzato manuale MARIO LUN | A_COMPLETA | 1 / 2 / **2** / 2 / 1 / 0 — **MARIO 2 spezzati (1 manuale + 1 del motore), LUCA 0** |
| S2 due spezzati manuali MARIO | A_COMPLETA | 2 / 3 / 2 / 3 / 3 / 1 — il motore non gliene aggiunge un terzo (il tetto di 3 lo avrebbe permesso; con una sola esecuzione non si può attribuire all'equità) |
| S3 mattina manuale | A_COMPLETA | 2 / 2 / 1 / 2 / 1 / 1 |
| S5 sabato manuale | A_COMPLETA | 1 / 1 / 2 / 0 / 2 / 1 |

Con un'unica esecuzione per scenario gli scarti 1-3 sono compatibili anche con la variabilità del solver: la conclusione certa viene dal
codice (nessun termine di equità su mattine/pomeriggi/aperture; turni manuali esclusi dai contatori, §6).

## 5. Equità annuale oggi

Formula [codice, motore 2184-2219], per ogni persona attiva:
`storico[k] = Σ_{tutte le settimane in rotazioni_history, tranne quella in calcolo} contatore k`
`penalità = −(storico_sabati+1)·w·lavora_SAB − (storico_domeniche+1)·w·lavora_DOM − (storico_chiusure+1)·w_c·Σ_giorni chiude − (storico_spezzati+1)·w_s·spezzati`

Problemi:
1. **Assoluta, non proporzionale**: chi ha 16 h e chi ha 40 h, chi è arrivato a ottobre e chi c'è da gennaio sono confrontati sui numeri
   assoluti. Il nuovo assunto ha storico 0 → costo minimo → riceve domeniche finché non «raggiunge» gli altri (esattamente il caso da evitare).
2. **Nessun limite temporale**: somma tutte le settimane presenti (anni precedenti compresi) → crediti/debiti infiniti, nessun cambio anno.
3. **Settimane future incluse**: esclude solo la settimana in calcolo; se si validano settimane fuori ordine, una settimana futura già
   validata pesa sul calcolo di una precedente.
4. **Lineare**: la stessa pendenza per 1 o 15 domeniche di differenza; nessuna tolleranza, nessuna progressività.
5. **Collocata al livello 3 (qualità)**: con obiettivi gerarchici (D-27) il livello 2 (fabbisogno) viene ottimizzato e **bloccato con
   tolleranza 0** (`_v91_lex_solve`, `tolleranza_fabbisogno` predefinita 0): l'equità sceglie solo tra orari con lo stesso identico valore di
   fabbisogno → effetto debole.
6. **HARD** (se scelto in Regole): scarto ≤1 tra **ogni coppia** di dipendenti attivi, inclusi part-time 16 h, studenti weekend, persone
   senza chiavi → rende facilmente il problema impossibile.
7. Weekend: penalizza il singolo giorno, non il weekend intero; nessun concetto di weekend libero né di consecutività.
8. Festività: nessuna gestione.

Risultati simulazione sequenziale: §14.

## 6. Inserimenti manuali

Flusso [codice, `_schExportJSON` 16004-16070]: ogni riga della griglia con orario o causale va in `turni_esistenti`. In modalità predefinita
«completa e blocca» (`export_mode='completa_blocca'`) i turni **scritti a mano dei flessibili** vanno anche in `turni_manual_locked`
(i turni importati dal solver no; i fissi no, salvo lucchetto esplicito). Nel motore (`_existing_state` 928) un turno bloccato:

| Il motore riconosce… | Esito | Fonte |
|---|---|---|
| ore già assegnate (scalate dal monte ore) | **Sì** | `worked_hours_frozen`; MARIO 30 h totali in S1 [misurato] |
| giorno lavorativo occupato (riposi ancora da dare) | **Sì** | `preserved_work_days` → `max_workable_days` (2010-2036) |
| copertura negozio / reparto / cassa / chiavi nelle fasce | **Sì** | `_preserved_coverage_maps`, chiavi `locked_slot_names` |
| reparto assegnato nel turno | Sì, se `reparti_assegnati` presente; altrimenti reparto nativo | `_assigned_group_for_slot` |
| **spezzato già assegnato** | **No**: il giorno è bloccato, `split_count_terms` contiene solo i giorni liberi | 1475/1618; S1: MARIO riceve un 2° spezzato |
| **chiusura già fatta** | **No** (equità chiusure solo sui giorni liberi) | 2211 |
| **sabato/domenica già lavorato** | **No** (`wd`=0 nei giorni bloccati) | 1528 |
| mattine/pomeriggi | non esistono contatori | — |
| tetto `max_spezzati_sett` | **No** (non conta gli spezzati bloccati) | 2083 |

**Riposo scritto a mano** (riga senza orario e senza causale, `turno` «R»): l'export lo marca bloccato solo con lucchetto esplicito
(`hasRealTurno` richiede orario o causale). Senza lucchetto il motore non lo vede: **S4 misurato, MARIO lavora MER 09:00-13:00**. Con
lucchetto (S4b) il riposo è rispettato.

**Turno manuale non conforme**: nessun controllo del programma prima di Colab (il controllo di fattibilità della fase 9 non verifica la
forma dei turni bloccati). Nel motore `_diag_manual_locked_rest_conflicts` lo rileva e la soluzione finisce in `A_CON_MANCANZE_EMERGENZA`
**vuota per tutti i dipendenti** (S7: spezzato 6 h 09-12/14-17, vietato da «nessuno spezzato fino a 6 h», regola hard predefinita) [misurato].
La causa è scritta nella diagnosi del motore (`failure_analysis`), ma l'orario è inutilizzabile.

**Protezione**: il programma distingue auto / preferito / bloccato (`solver_mode`, badge in griglia), turni fissi A/B/C, causali. Il motore
non modifica i bloccati. Mancano: un riposo manuale protetto per impostazione predefinita, e l'avviso preventivo di conflitto.

## 7. Ore residue

`ore_nette = contratto − ore bloccate/congelate − fuori PV − assenze parziali − assenze (ferie/permessi in proporzione) − chiusure`
(`_diag_employee_theoretical`, identico in `feasibility92.js`); il motore impone `ore assegnate = ore_nette` (hard) sui soli giorni liberi.
Misurato: S1 MARIO 7 h manuali + 23 h del motore = 30 h; S2 14 + 16 = 30 h. Corretto. Limite: i turni manuali dei **fissi** non sono
bloccati per default (il motore rigenera A/B/C) — scelta voluta (commento 16018), da rendere esplicita all'utente.

## 8. Nuovi assunti

Nessuna gestione nel motore: storico 0 = massimo credito. Nessuna inizializzazione neutra, nessuna proporzione al periodo di presenza.
Le date di assunzione/cessazione esistono in anagrafica ma non sono esportate.

## 9. Contratti differenti

L'equità confronta numeri assoluti tra tutti i dipendenti attivi (soft) o tutte le coppie (hard). Non considera: ore e giorni da contratto,
disponibilità nel weekend (`wk_disponibile`), giorni liberi fissi, chiavi (in HARD chi non ha chiavi entra comunque nel confronto
sulle chiusure), fissi con modelli. Lo studente 16 h solo weekend e il full time
40 h stanno nella stessa scala.

## 10. Cambio anno

- Motore: nessuno (somma di tutte le settimane, qualsiasi anno).
- Programma: `storico_anno` filtra per `new Date().getFullYear()` (anno del computer, non della settimana generata): a gennaio, generando
  l'ultima settimana di dicembre, lo storico «dell'anno» è vuoto.
- Il calendario commerciale (libro annuale `GOPV86`) non è usato dall'equità.

## 11. Regole mancanti

Equità settimanale per tipologia; conteggio dei turni manuali nei contatori; riposo manuale protetto; weekend libero; festività;
consecutività (domeniche/weekend); proporzione a contratto/disponibilità/presenza; finestra temporale e cambio anno; tolleranze e
penalità progressiva; segnalazione squilibri persistenti; definizione unica di mattina/pomeriggio/spezzato/apertura/chiusura.

## 12. Anomalie individuate

| ID | Anomalia | Dove | Evidenza |
|---|---|---|---|
| AE-01 | Spezzati/chiusure/weekend dei turni bloccati esclusi dall'equità e dal tetto spezzati | motore 1475, 1528, 2083, 2211 | S1 [misurato] |
| AE-02 | Riposo manuale senza lucchetto ignorato | `_schExportJSON` filtro `locked` (`hasRealTurno`) | S4 [misurato] |
| AE-03 | Turno manuale non conforme → orario d'emergenza vuoto, nessun avviso prima di Colab | motore `_diag_manual_locked_rest_conflicts`; `feasibility92.js` | S7 [misurato] |
| AE-04 | Storico senza limite di anno e con settimane future | motore 2188-2198 | [codice] |
| AE-05 | Equità assoluta, non proporzionale; nuovi assunti favoriti/penalizzati | motore 2200-2219 | [codice] + §14 |
| AE-06 | `storico_anno` usa l'anno del PC | `index.html` 16563 | [codice] |
| AE-07 | Tre definizioni diverse di apertura/chiusura/spezzato (calcRot63 ±15'/120'; storico_anno 10:00/19:00/«ha e2»; motore ultimo quarto d'ora / soglia) | 16542, 17869, motore | [codice] |
| AE-08 | `medie_team`, `aperture`, `festivi`, `weekend` esportati ma non usati | export 15969 | [codice] |
| AE-09 | Equità HARD su tutte le coppie: rende impossibile il calcolo con contratti diversi | motore 2222-2235 | [codice] |
| AE-10 | Equità al livello 3 dopo fabbisogno bloccato a tolleranza 0: peso pratico molto basso | `_v91_lex_solve` | [codice] + §14 |
| AE-11 | Settimana modificata dopo la pubblicazione: lo storico resta quello della versione validata finché non si rivalida (coerente, ma non dichiarato) | `markWeekModified84` | [codice] |
| AE-12 | Con 5 s l'orario completo dell'organico da 10 non arriva (con 15 s sì) | — | [misurato] (tempo, non equità) |
| AE-13 | Se la prima soluzione non arriva entro il 35% del tempo, l'orario restituito è vuoto (emergenza) invece di un orario parziale | `_v91_lex_solve` / fallback | §14.3 [misurato] |
| AE-14 | Lo storico pesa il totale, non la recenza: non impedisce sequenze lunghe di domeniche (12-14 consecutive in simulazione) | motore 2184-2219 | §14.3 [misurato] |

## 13. Test realmente eseguiti

- `desktop/tests/audit_equita/settimana.py` (scenari S0-S7, 40 s ciascuno, OR-Tools 9.15, 2 worker) — risultati in
  `risultati_settimana*.json`. S0, S3, S4, S4b, S5, S6 eseguiti una volta; S1, S2 rieseguiti con spezzato conforme (7 h); S7 = caso non conforme.
- `desktop/tests/audit_equita/annuale.py` simulazione sequenziale **52 settimane** (2027), storico di ogni settimana usato dalla successiva:
  negozio comparabile 6 persone (20 s/settimana) e organico sintetico 10 persone (15 s/settimana), varianti «attuale» e «senza storico».
  Misure con `analisi.py` → `risultati_annuali.json`.
- `annuale.py` **16 settimane a 60 s** (negozio comparabile 6 persone), varianti «attuale» e «senza storico»: configurazione più vicina
  all'uso reale, tutte le settimane A_COMPLETA.
- **Non eseguiti** (piano in §22): organici 5/15/25/40, 53 settimane, assunzioni/cessazioni/cambi contratto in corso d'anno, festività,
  algoritmi migliorativi (il prodotto non è stato modificato), Colab reale.

## 14. Risultati

Dati sintetici, OR-Tools 9.15, 2 worker, **una sola esecuzione per configurazione** (nessuna statistica su semi diversi).
«Entro tolleranza» = quota di valori (persona × tipologia) entro la tolleranza proposta in §16 rispetto alla media del gruppo comparabile.

### 14.1 Settimana singola (40 s per scenario)

Scarto max-min tra i 4 comparabili da 30 h/5 gg — mattine / pomeriggi / spezzati / aperture / chiusure / domeniche:

| Scenario | Stato | Scarto | Osservazione |
|---|---|---|---|
| S0 base | A_COMPLETA | 1/2/0/3/1/0 | equità settimanale accettabile senza manuali |
| S1 spezzato manuale a MARIO | A_COMPLETA | 1/2/**2**/2/1/0 | MARIO 2 spezzati (1 manuale + 1 del motore), LUCA 0 → **AE-01** |
| S2 manuali multipli | A_COMPLETA | 2/3/2/3/3/1 | scarti oltre ±1 su 4 tipologie su 6 |
| S3 | A_COMPLETA | 2/2/1/2/1/1 | |
| S4 riposo manuale senza lucchetto | A_COMPLETA | — | MARIO lavora MER 09-13: riposo ignorato → **AE-02** |
| S4b riposo bloccato | A_COMPLETA | — | riposo rispettato |
| S5 sabato manuale 15-21 | A_COMPLETA | 1/1/2/0/2/1 | |
| S6 storico MARIO 10 domeniche | A_COMPLETA | — | MARIO riceve comunque 1 domenica (peso storico debole, **AE-10**) |
| S7 spezzato manuale da 6 h (vietato) | emergenza in 0 s | — | orario vuoto per tutti → **AE-03** |

### 14.2 Anno sequenziale — 16 settimane a 60 s (configurazione più vicina all'uso reale)

Negozio comparabile 6 persone (4 × 30 h/5 gg, 2 × 40 h/5 gg). Tutte le 16 settimane A_COMPLETA in entrambe le varianti;
livelli tipici: obblighi OPTIMAL, fabbisogno FEASIBLE, qualità FEASIBLE.

| Misura (gruppo 30 h/5 gg) | Attuale (con storico) | Senza storico |
|---|---|---|
| Quota entro tolleranza (tutti i gruppi) | **0,667** | 0,542 |
| Domeniche (min-max) | 8-14 | 7-14 |
| Sabati | 9-15 | 13-16 |
| Weekend liberi | 0-1 | 0-1 |
| Chiusure | 34-41 | 28-40 |
| Spezzati | 12-19 | 11-17 |
| Max domeniche consecutive (tutti) | 7 (ANNA) | 8 (FT1) |

Lettura: lo storico attuale migliora l'equità di circa 12 punti, ma restano scarti di 6 domeniche su 16 settimane e sequenze di
7 domeniche consecutive. I weekend liberi sono quasi assenti (0-1 in 16 settimane) perché nessuna regola li cerca.

### 14.3 Anno sequenziale — 52 settimane a tempi brevi (15-20 s, due simulazioni in parallelo)

| Simulazione | Settimane complete | Emergenze (orario vuoto) | Entro tolleranza | Dato saliente | Max domeniche consecutive |
|---|---|---|---|---|---|
| comp6 attuale (20 s) | 34/52 (+16 con mancanze) | 2 | **0,854** | domeniche gruppo 30 h: 23-37 | **ANNA 12, FT2 14** |
| comp6 senza storico (20 s) | 27/52 (+23 con mancanze) | 2 | 0,75 | domeniche gruppo 30 h: 20-35 | 9 (FT1) |
| org10 attuale (15 s) | 41/52 | 11 | 0,625 | domeniche 30 h: 24-27; aperture 30 h: 33-62 | 7 |
| org10 senza storico (15 s) | 35/52 | 17 | 0,625 | domeniche 30 h: 20-21 | 8 |

Le settimane in emergenza hanno orario vuoto e contano 0 in tutti i contatori, quindi **i totali annuali di questa tabella sono distorti** e vanno letti solo come tendenza.

Lettura:
- Lo storico attuale riduce lo scarto complessivo (comp6: 0,75 → 0,854) ma **non impedisce le sequenze**: con storico si osservano
  12 e 14 domeniche consecutive, peggio che senza storico. Causa: il motore pesa il totale accumulato, non la recenza.
- Lo scarto annuale sulle domeniche (23 vs 37 su 52) è nella fascia che l'utente considera **non accettabile** (esempio 10 vs 35) solo
  in parte; con il criterio proposto (±6% delle settimane ≈ ±3) è fuori tolleranza per 3 persone su 4.
- Nell'organico da 10 l'equità delle domeniche è buona, ma aperture, chiusure e pomeriggi hanno scarti forti (es. aperture 33-62 tra due
  30 h): oggi lo storico non contiene le aperture (AE-08) e il motore non le bilancia.

### 14.4 Caveat sui risultati

- A 15-20 s il livello qualità (dove vive l'equità) spesso non viene risolto (stato UNKNOWN o prima soluzione appena trovata):
  le simulazioni a 52 settimane **sottostimano** l'effetto dello storico. Le 16 settimane a 60 s sono più rappresentative.
- Le emergenze a 15-20 s sono un artefatto di tempo breve + CPU condivisa (lo stesso caso a 15 s eseguito da solo è A_COMPLETA),
  ma confermano un comportamento reale del motore: se la prima soluzione non arriva entro il 35% del tempo, l'orario è vuoto (**AE-13**).
- Nessuna simulazione su Colab reale; organici 5/15/25/40, 53 settimane, assunzioni/cessazioni, festività **non eseguiti**.
- Un solo seme per configurazione: differenze di pochi punti tra varianti possono essere rumore.

## 15. Algoritmo di equità proposto

**Principio:** l'equità è un obiettivo di ottimizzazione con tolleranze, mai un vincolo che rende impossibile l'orario.

1. **Classificazione unica** (una funzione condivisa programma/motore/storico, parametri del negozio):
   - spezzato: ≥2 parti con pausa ≥ `soglia_conteggio_spezzato` (120');
   - mattina: continuato che termina entro `fine_mattina` (predefinito: apertura + 55% dell'orario del giorno, es. 15:00);
   - pomeriggio: continuato che inizia da `inizio_pomeriggio` (es. 13:00); intermedio: il resto;
   - apertura: inizio ≤ apertura del giorno; chiusura: fine ≥ chiusura del giorno (si sommano alla tipologia, non la sostituiscono);
   - weekend lavorato: sab **o** dom; weekend intero: sab **e** dom; weekend libero: né sab né dom (se disponibile in entrambi).
2. **Opportunità** per persona e tipologia: `opp[p,k]` = numero di occasioni in cui la persona *poteva* ricevere `k`
   (giorni disponibili nel periodo, abilitazioni: chiavi per aperture/chiusure, `wk_disponibile` per i weekend, giorni fissi, presenza
   tra assunzione e cessazione, esclusi ferie/malattie). Le assenze riducono le opportunità, **non** creano debiti.
3. **Valore atteso** (ripartizione del fabbisogno reale, non media semplice):
   `atteso[p,k] = Necessità[k] · (opp[p,k]·q[p]) / Σ_j (opp[j,k]·q[j])`
   con `Necessità[k]` = assegnazioni di tipo k effettivamente servite nel periodo (es. domeniche-persona), `q[p]` = quota contrattuale
   pertinente: per i weekend `giorni_contratto/5` (un 3 giorni lavora proporzionalmente meno weekend se non ha contratto weekend);
   per mattine/pomeriggi/spezzati `giorni_lavorati_settimana` della persona.
4. **Scostamento normalizzato** `z[p,k] = (eff[p,k] − atteso[p,k])`, letto in **fasce di tolleranza** (§16).
5. **Due livelli:**
   - *Settimana* (prioritario per mattine/pomeriggi/spezzati/aperture/chiusure): contatori della settimana **inclusi i turni manuali**
     (costanti), atteso proporzionale ai giorni lavorati; penalità progressiva nel livello 2 (fabbisogno) con peso inferiore a Money Time e copertura.
   - *Anno* (prioritario per sabati/domeniche/weekend liberi/festività): `z` annuale proporzionato (progressivo dell'anno commerciale o solare)
     + finestra mobile delle ultime 8 settimane anche a cavallo d'anno (consecutività); per i turni ordinari il progressivo annuale entra solo
     come termine secondario (peso ¼) nel livello 3.
6. **Penalità progressiva** (lineare a tratti, convessa, facile per CP-SAT):
   `pen(z) = 0` dentro la tolleranza; `1×` nella fascia moderata; `3×` nella significativa; `6×` oltre; più un costo per sequenza
   (es. 3ª domenica consecutiva lavorata, 4° weekend senza weekend libero). Sopra «persistente» (≥4 settimane fuori fascia significativa)
   → **segnalazione** allo Store Manager, non vincolo.
7. **Nuovi assunti:** inizializzazione neutra: `eff = atteso` alla data di assunzione (conta solo da lì); cambi contratto: le settimane
   passate restano valutate con il contratto allora valido (q[p] per settimana).
8. **Turni manuali:** entrano come costanti nei contatori della settimana e nelle opportunità consumate; il solver li vede come già assegnati.

## 16. Margini di tolleranza proposti (da calibrare con il pilota)

| Tipologia | Settimana (comparabili) | Anno: moderata / significativa | Note |
|---|---|---|---|
| Mattine, pomeriggi | ±1 | ±10% / ±20% delle opportunità | annuale solo secondario |
| Spezzati | ±1 | ±5 / ±10 nell'anno (proporzionati) | |
| Aperture, chiusure | ±1 (solo tra chi ha chiavi) | ±10% / ±20% | |
| Sabati, domeniche lavorati | — (secondario) | ±max(1; 6% delle opportunità) / ±12% | 52 domeniche → ±3 / ±6 |
| Weekend liberi | — | ±2 / ±4 nell'anno | + costo se nessun weekend libero in 6 settimane [stima] |
| Festività lavorate | — | ±1 / ±2 | |
| Consecutive | 3ª domenica consecutiva: costo; 4ª: costo alto | | non vincolo, salvo regola contrattuale configurata |

Le tolleranze scalano con le opportunità: un assunto da un mese ha tolleranza ±1, non ±3.

## 17. Database

Nessuna nuova tabella necessaria per partire: `rotation_history.payload` è JSON. Da aggiungere nel payload per settimana/persona:
`mattine, pomeriggi, intermedi, spezzati, aperture, chiusure, sabato, domenica, weekend_intero, weekend_libero, festivi_lavorati,
festivi_disponibili, opportunita{…}, contratto{ore, giorni}` + `classificazione_versione`. In anagrafica: storicità di contratto
(`contratti[{dal, al, ore, giorni}]`) oltre a `data_assunzione/cessazione` già presenti. Ricalcolo dello storico esistente da
`week_archive` con la nuova classificazione (migrazione non distruttiva, copia della versione precedente). Nessuna cancellazione.

## 18. Interfaccia

- Riposo manuale: protetto per impostazione predefinita (oggi richiede il lucchetto).
- Turni manuali: tre stati chiari (Mantieni / Il motore può modificare / Generato) — già presenti come bloccato/preferito/auto, da rendere
  evidenti nella griglia nuova.
- Avviso prima di Colab sui turni manuali non conformi (estendere il controllo fase 9 con `_pattern_break_ok` / riposo 11 h).
- **Cruscotto equità** (Report e storico): per persona settimana + progressivo, atteso, scostamento, colore a 5 stati (equilibrato /
  nella tolleranza / da monitorare / da riequilibrare / giustificato da vincoli), con motivo in chiaro («non ha chiavi», «assunto il …»).
- Regole: tolleranze e pesi per tipologia, con predefiniti; equità HARD rimossa o limitata ai comparabili.

## 19. Export Colab

Aggiungere: contatori della settimana dei turni manuali (oppure lasciarli calcolare al motore dalle righe bloccate — preferibile),
`storico_equita` già aggregato **per anno e per finestra mobile** (non tutte le settimane grezze), opportunità e atteso per persona,
date assunzione/cessazione, contratto valido, festività della settimana (`isFestivo`), parametri tolleranza/pesi, classificazione.
Escludere dallo storico le settimane ≥ settimana in calcolo.

## 20. Motore

- Variabili per tipologia per giorno (`morning[p,d]`, `afternoon[p,d]`, `split[p,d]`, `open[p,d]`, `close[p,d]`) anche nei giorni
  bloccati come **costanti**.
- Termini di equità settimanale nel livello 2 con penalità a tratti; equità annuale weekend nel livello 2 con peso < Money Time;
  equità annuale secondaria nel livello 3. In alternativa: tolleranza del livello 2 (`tolleranza_fabbisogno`) a 1-2% per dare spazio
  all'equità senza perdere copertura (da misurare).
- Eliminare la modalità HARD a coppie o restringerla ai comparabili con tolleranza.
- Turno manuale non conforme: produrre comunque l'orario degli altri (il turno resta, la violazione è segnalata) invece dell'emergenza vuota.

## 21. Impatto sui tempi [stima]

Variabili tipologia: ~5 booleane per persona/giorno (40 persone → 1.400) e ~6 interi di scostamento per persona: aumento atteso del modello
<10%. Le penalità a tratti con 3 segmenti sono lineari: impatto principale sulla qualità della prova di ottimalità, non sulla prima soluzione.
Stima: +5-15% sul tempo al primo orario completo; da misurare con `primo_orario_completo_v91` (D-44) sui benchmark 7/10/15/25/40.

## 22. Piano di sviluppo e collaudo

1. **Correzioni senza modello nuovo (basso rischio):** AE-02 riposo manuale protetto; AE-03 avviso preventivo + orario degli altri;
   AE-04 storico limitato a settimane precedenti e anno/finestra; AE-06 anno della settimana; AE-07 classificazione unica.
2. **Turni manuali nei contatori (AE-01)** + equità settimanale per tipologia con tolleranza ±1 (livello 2). Test: scenari S0-S7 ripetuti
   5 volte con semi diversi, criterio: MARIO con spezzato manuale non riceve il secondo se LUCA/ANNA/MARCO ne hanno 0.
3. **Equità annuale proporzionale** (opportunità, atteso, fasce, consecutività, nuovi assunti neutri).
4. **Simulazioni annuali** 52/53 settimane su 5/10/15/25/40 persone (script `annuale.py` esteso con assunzioni, cessazioni, cambi
   contratto, festività), confronto: senza storico / attuale / proposto. Criteri di accettazione: ≥90% dipendenti entro tolleranza annuale
   sui weekend, nessuna 4ª domenica consecutiva evitabile, copertura e Money Time non inferiori di oltre 1 punto, tempo al primo orario
   completo +15% massimo.
5. **Cruscotto equità** e regole nella pagina (con Codex/PR #9 per l'interfaccia).
6. **Pilota Forlì**: 4 settimane reali su Colab, lettura del cruscotto con lo Store Manager.

Ogni passo su branch e PR dedicati, nessun merge senza approvazione.

## 23. Fase 10 — correzioni fatte (branch `claude/fase10-esiti-manuali`)

| ID | Stato dopo la fase 10 | Dove |
|---|---|---|
| AE-01 | **Parziale.** I turni fissati sono contati una volta in aperture, chiusure, spezzati, sabati e domeniche (storico + tetto settimanale spezzati). I pesi dell'equità non sono cambiati: a livello qualità il riequilibrio resta debole (AE-10). Con «max spezzati a settimana» obbligatorio il tetto include lo spezzato manuale (misurato) | motore `_v93_manual_week_counts`, D-52 |
| AE-02 | **Corretto con una scelta esplicita:** «R» nella cella = riposo deciso, bloccato per Colab; la cella vuota resta un giorno che il calcolo può usare | `ui90-week-model.js`, export, D-51 |
| AE-03 | **Corretto:** turno a mano non conforme segnalato prima di Colab (persona, giorno, fascia, regola) e, se arriva a Colab, esito IMPOSSIBILE con la stessa tabella; nessuna griglia vuota importabile | `feasibility92.js`, `coverage92.js`, motore `_v93_esito`, D-54 |
| AE-04 | **Corretto:** storico solo delle settimane precedenti dello stesso anno di riferimento | motore `_v93_history_week_ok`, D-53 |
| AE-06 | **Corretto:** anno della settimana (giovedì), non del PC | `index.html` `_schCalcolaStoricoAnno` + `rotation93.js` |
| AE-07 | **Corretto:** definizione unica (apertura ≤ apertura+15', chiusura ≥ chiusura−15', spezzato pausa ≥ soglia) per turni manuali e calcolati, programma e motore | `rotation93.js`, `_v93_shift_flags` |
| AE-13 | **Corretto:** il secondo passaggio non si ferma alla sua quota senza orario (tempo di garanzia); nessuna griglia d'emergenza vuota; esiti distinti. Il primo passaggio resta al 35%: a 15 s alcune settimane escono parziali anche se l'orario completo si trova in ~7 s | motore `_v93_solve_first`, D-49 |
| AE-05, 08, 09, 10, 11, 14 | Non toccati (fase equità successiva, criterio C) | — |

Effetti da sapere:
- gli orari calcolati possono cambiare leggermente rispetto alla 91: lo storico è più corto a inizio anno e le chiusure sono riconosciute
  con 15 minuti di tolleranza (prima: solo l'ultimo quarto d'ora);
- a gennaio non c'è storico dell'anno precedente: l'equità annuale riparte;
- la cella «R» oggi si vede come «riposo» (uguale alla cella vuota): la resa grafica distinta è nel file della PR #9 (T-59).

## 24. Checklist Colab reale — fase 10 (5 minuti) — **DA VERIFICARE** (non eseguita)

Usare il notebook di questo branch, una settimana di prova (non pubblicare).
1. Prima cella: titolo/versione caricati senza errori; nel risultato `solver_engine_build` = `v93.0`.
2. Settimana normale: alla fine della cella 4 compare «ESITO A: COMPLETO» (o PARZIALE) con persone con turno, ore e «primo orario
   completo dopo X s»; riga finale «Esito A … importabile nel programma: si».
3. Tempo volutamente basso (es. 5 s) su una settimana grande: l'esito NON è un orario vuoto «con mancanze»; se esce «NESSUNA_PROPOSTA»
   il messaggio invita ad aumentare il tempo (non ad abbassare il presidio) e nello ZIP c'è `esito_A.json`.
4. Un turno a mano non conforme (es. spezzato 9-12 / 14-17 con la regola «nessuno spezzato fino a 6 h»): il programma lo segnala già nel
   «Controllo prima di Colab»; se il file viene creato lo stesso da una versione precedente, Colab stampa «TURNO INSERITO A MANO DA
   CORREGGERE» con persona, giorno, fascia e regola.
5. Importare nel programma il risultato del punto 3 o 4: finestra «L'orario presente non è stato modificato»; chiudere e riaprire il
   programma: l'orario è identico. Una «R» in griglia: nel risultato quella persona non lavora quel giorno.
Riportare in TASKS (T-58) solo l'esito, senza nomi.

## 25. Fase 11 — stato delle anomalie (branch `claude/fase11-prepara-settimana`)

| ID | Stato dopo la fase 11 | Dove |
|---|---|---|
| AE-01, 02, 03, 04, 06, 07 | Invariati rispetto alla fase 10 (corretti o parziali come in §23) | — |
| AE-05 | **Parziale, solo come proposta**: le domeniche/sabati liberi proposti nel programma usano lo storico proporzionale (quota del gruppo × settimane di servizio, nuovo assunto senza debito). Il motore non è cambiato: l'equità del motore resta assoluta | `equity94.js`, D-62 |
| AE-10 | **Aperto**: la preferenza di riposo è al livello qualità con il peso esistente; nel test sintetico non viene rispettata. Il riposo confermato («R») è invece vincolante. Decisione sui pesi: T-63 | motore, D-62 |
| AE-12, AE-13 | **Migliorati**: con tempi brevi l'orario completo ha fino al 60% del tempo (D-55): org10 a 10-15 s 10/10 completi | motore v94.0 |
| AE-08, 09, 11, 14 | Non toccati | — |
| Nuovo AE-15 | **Corretto**: il controllo preliminare del motore escludeva chi ha un turno scritto a mano bloccato e dichiarava INPUT_ERROR (nessun orario completo cercato) su un minimo coperto da quel turno | motore `_diag_precheck_capacity`, D-60 |
| Nuovo AE-16 | **Corretto**: «Verifica e pubblica» rifiutava l'orario con la copertura decisa dal direttore («non abilitato a CASSA») | `week-audit83.js`, D-59 |
| Nuovo AE-17 | **Corretto**: «Crea il file per Colab» entro ~6 s dall'apertura falliva | `prepare94.js`, `index.html` `finish72`, D-61 |

## 26. Checklist collaudo fase 11 — Windows, Edge, Colab reale — **DA VERIFICARE** (non eseguita)

Usare una copia del database (mai quello operativo per le prove che modificano dati) e una settimana futura non pubblicata.
1. Home: in alto il riquadro «Prepara la settimana · <esito>» con «Apri». Aprire: prima le «Decisioni necessarie», i dettagli si aprono con «Dettagli».
2. Su una settimana con ferie in un reparto piccolo: la riga dice giorno, fascia, reparto, minimo, al massimo disponibili e quante persone mancano; nei dettagli la causa con i nomi degli assenti.
3. «Risolvi» → scegliere il direttore (in turno in quella fascia): il riquadro «Prima e dopo» dice «ore lavorate sempre N» e «Nessuna nuova mancanza certa altrove»; scegliere una persona di un altro reparto con «sposta»: compaiono le conseguenze sul reparto di provenienza. Confermare il direttore: l'esito diventa «Nessuna impossibilità evidente» senza ricaricare.
4. Chiudere e riaprire il programma: la decisione è in «Decisioni registrate»; nella settimana successiva non c'è.
5. «Crea il file per Colab» subito dopo la riapertura (entro 10 s): il file si crea.
6. Colab reale (notebook di questo branch): `solver_engine_build` = `v94.0`; esito COMPLETO o PARZIALE; importare: nella griglia il direttore ha lo stesso turno e la cassa nella fascia decisa; «Verifica e pubblica» non segnala «non abilitato».
7. Domeniche: «Lascia come preferenza» non scrive nulla in griglia; «Conferma e blocca» scrive «R» se la copertura resta garantita, altrimenti «Riposo non assegnato» con la causa (la domenica non c'è «Blocca comunque»). Dopo Colab: con «R» la persona non lavora; con la preferenza può lavorare.
7b. Domeniche nel mese (D-64/D-65): per una persona con già 2 domeniche di riposo nel mese nessuna proposta; Colab la fa lavorare la domenica; «Verifica e pubblica» segnala la terza domenica di riposo con persona e date. Chi ha il giorno libero fisso la domenica non viene obbligato. Se la domenica obbligatoria non è pianificabile, «Prepara la settimana» mostra «Domenica obbligatoria non pianificabile» con la causa.
7c. Cassa (D-63): «Risolvi» su una fascia di cassa non offre persone non abilitate alla cassa, nemmeno direttore o vice.
8. Settimana pubblicata: la schermata è in sola lettura.
Riportare in TASKS (T-62) solo l'esito, senza nomi.
