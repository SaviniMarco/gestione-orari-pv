# ARCHITECTURE.md — Linea Desktop

## Componenti
```
Edge (modalità app) ──HTTP 127.0.0.1 + token──▶ desktop/app/server.js (Node 24, runtime incluso nel setup)
   │  index.html + moduli app/*.js                     │  SQLite  %LOCALAPPDATA%\GestioneOrariPV\data\gestione_orari.db
   │                                                   │  backup  %LOCALAPPDATA%\GestioneOrariPV\backups\
   └── file input.json ──▶ Google Colab (notebook)     └── export %USERPROFILE%\Documents\Gestione Orari PV\
         ◀── risultato_….zip / pianificazione_unificata.json
```
- **Server** (`server.js`): una sola istanza per utente (lock + `/health`), API con token per sessione e controllo Host/Origin,
  stato applicativo in `app_state` (JSON unico, revisione ottimistica), tabelle derivate (dipendenti, settimane, calendario,
  produttività, rotazioni) ricostruite a ogni salvataggio, snapshot (30) e audit (90 giorni), backup giornaliero e per versione.
- **Validazione definitiva lato server** (`approval83.js` + `week-audit83.js`): Valida/Pubblica sono accettate solo se il
  controllo bloccante ricalcolato sul server è superato. Il client non è mai considerato affidabile.
- **Solver**: solo Google Colab. Il programma esporta un input pseudonimizzato (`privacy84.js`), importa il risultato in modo
  atomico verificando settimana, `solver_input_id` e versione motore (`v72ValidateSolverIdentity`, `solver79.js`).
- **Motore Colab v91** (`solver/presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py`, identico alla cella 2 del notebook):
  CP-SAT con obiettivi gerarchici (1 obblighi → 2 fabbisogno commerciale e Money Time → 3 qualità), ciascun livello ottimizzato e
  bloccato. Percorso per la soluzione A: controllo di capacità (motivo in chiaro se l'orario completo è impossibile) → ricerca completa
  (prima soluzione entro il 35% del tempo) → se non arriva, orario con mancanze (25%) e nuova ricerca completa partendo da esso →
  altrimenti orario con mancanze. B parte dalla A e ha un ripiego «B con mancanze». Assenze, indisponibilità e chiusure sono vincoli
  in tutti i percorsi. Protocollo con il programma invariato (`v80_COPERTURA_REPARTI`); build in `solver_engine_build`.
  Mappa regole programma → motore: `docs/MOTORE_V91_REGOLE.md`. Benchmark sintetici: `tests/bench/`. Verificatore indipendente (fonte unica, anche cella 4 del notebook) e confronto pilota con l'orario manuale: `solver/pilota/verifica_orario_v91.py`. Build `v91.1_PILOTA`.

## Fonti autorevoli (una per calcolo/informazione)
| Informazione | Fonte unica | Note |
|---|---|---|
| Versione prodotto, runtime, motore atteso | `app/version.js` | server, interfaccia, setup (`/DAppVersion`), CI |
| Ore di un turno / fasce valide | `app/hours.js` (`GOPVHours`) | regola identica al controllo server: 4 fasce, 24:00 ammesso, fine ≤ inizio = non valida |
| Riconoscimento numeri | `GOPV86.numeric` (`productivity86.js`) | `GOPV85.parse` è un alias; ricavi con `kind:'itMoney'` |
| Ore full-time (FTE) | `GOPV86.fullTimeHours(D)` | default 40, `D.ore_full_time` per negozio |
| Ore contrattuali dipendente | `GOPV86.contractHours(persona)` | il campo storico `turni_db[x].fte` contiene **ore settimanali** |
| Calendario commerciale (ISO / marzo) | `GOPV86.weeks/year` | |
| Controllo bloccante settimana | `week-audit83.js` | eseguito sia nel browser sia nel server |
| Distribuzione ore su fasce (presidio stimato) | `GOPV86.staffed` (flusso massimo) | non supera le persone presenti nella fascia |
| Migrazione archivi v0.15 | `app/migration015.js` | |
| Avvisi e pannello Alert | `app/dock.js` (`GOPVDock`) | area laterale che riserva spazio: nessun avviso copre i comandi |
| Navigazione principale (aree A–E), ricerca Ctrl+K, impostazioni avanzate | `app/shell89.js` (`GOPVShell`) | chiama le funzioni di schermata esistenti (`v68Show*`); `#tabs` resta nel DOM, nascosta |
| Home e indicatori della settimana | `app/home89.js` (`GOPVHome.current`) | un solo modello per Home e badge del menu, ricalcolato solo se cambiano i dati; criticità da `week-audit83.js` raggruppate per intervallo |
| Token grafici e componenti | `app/design89.css`, `app/ui90.css` | vedi `DESIGN_SYSTEM.md` |
| Schermate (livello UI 90) | `app/ui90-core.js` (`GOPVUI`) + un modulo per sezione | vedi sotto |
| Testo rapido delle celle e scrittura di un turno | `app/ui90-week-model.js` (`GOPVWeek.parse/writeCell`) | unica funzione che modifica una cella dalla griglia e dalla vista giorno |
| Copertura per fascia (presenti, minimo, target) | `week-audit83.js` `forState(D).coverage(g)` | stessa regola di `auditSchedule`; la vista giorno aggiunge il fabbisogno teorico della Produttività |
| Ore dovute per persona | `week-audit83.js` `auditSchedule(...).due` | griglia, anagrafica e Home |
| Blocchi prima del calcolo Colab | `GOPVColab.blockers` (`ui90-colab.js`) | usata anche da `renderColab` della vista classica |
| Orari di apertura (standard e migrazione) | `app/opening90.js` (`GOPVOpening.base/effective/set/migrate`) | standard in `scheduler_cfg.apertura_gg/chiusura_gg/chiuso_gg`, eccezioni per data negli eventi del libro annuale; `produttivita.orari_apertura_gg` non è più letto (archiviato in `_orari_apertura_gg_v89`) |
| Copertura pianificata per reparto e fascia (persone assegnate, esito, ore-persona), spostamento di reparto per una fascia, filtri della griglia | `week-audit83.js` `forState(D).deptCoverage(g)` + `app/reparti280.js` (`GOPVReparti`) | interfaccia `app/ui280-copertura.js`; non confondere con `GOPV92Feasibility.groupCoverage` (massimo ottenibile prima di Colab) |
| Minimo e desiderato di reparto per fascia | `GOPV95Presidi` (`presidi95.js`): `weekFasce`, `reqAt`, `modeOf` | motore: `_group_min_for_slot` / `_group_target_for_slot` sulle `fasce_v95` già risolte |
| Festività | `GOPVFestivi` (`festivi95.js`) | calendario, fasce «Festivi», controllo sul server |
| Presidio minimo | `_prod85Min()` = `scheduler_cfg.presidio_min_default` | anche base della distribuzione delle ore budget (D-21) |
| Obiettivo per fascia (persone), presidio stimato, Money Time, fotografia del calcolo | `GOPV100Curve` (`app/curva100.js`): `compute`, `moneyTime`, `snapshot`, `compare` | v96 (D-100…D-104): obiettivo automatico dalla disponibilità effettiva anche senza budget, manuali con origine; `GOPV86UI.slotTable/softTargets`, `_schMoneyTimeExport`, vista giorno e grafici leggono da qui |
| Grafici della curva, confronto prima/dopo, editor Money Time | `GOPV100UI` (`app/ui100-curve.js`) | Produttività › Ingressi e obiettivi; Regole e presidi › Money Time |
| Indicatori del risultato | motore `_v100_indicatori` (`indicatori_v100`) | notebook `_metrics` e finestra A/B li riportano; None = «non disponibile» (D-105) |
| Settimane (lunedì, numero ISO, etichette, elenco, proposta) e fasi A–G, criticità per tipo | `app/weeks95.js` (`GOPVWeeks`) | fasi dal modello della Home; cambio settimana solo via `onWkChange`; usato da barra, Home, Verifica e pubblica, menu, Prepara la settimana |
| Barra superiore | `app/topbar91.js` (`GOPVTop`) | chiama le funzioni esistenti; testata storica e `#v75-tools` nascoste ma presenti |
| Formato data, controlli fissi e stato «pronto» dell’esportazione Zucchetti | `app/zucchetti95.js` (`GOPV95Zuc`) | formato in `scheduler_cfg.zucchetti_profile.date_format` (letto da `analyzeZ63`); `rules_v61.zucchetti.data_format` è solo una copia; matricola/causale/orari e regole delle assenze sempre obbligatorie (D-66) |
| Registro dei calcoli Colab, impronta dei dati, controllo di identità di un risultato, mappa dei nomi del calcolo, stati dello storico, ZIP, import atomico, versioni e durata del calcolo | `app/calcoli96.js` (`GOPV96Runs`) | `v72ValidateSolverIdentity` delega a `GOPV96Runs.validate`; motore: monitoraggio e arresto in `_V96` (D-124/D-125) |
| Cartella Colab (notebook + file della settimana), percorsi copiabili, ultimo ZIP scaricato, area di trascinamento | `app/colab200.js` (`GOPVColabFiles`), server `colabStage`/`colabReveal`/`colabResults` | pagina Genera con Colab; import sempre tramite `gopvImportSolverFile` |
| Classificazione dei turni (mattina, pomeriggio, intermedio, spezzato, apertura, chiusura) | `app/rotation93.js` (`GOPV93Rotation.classify`) | identica nel motore (`_v96_shift_type`, `_v93_shift_flags`); casi in `tests/fixtures/classificazione96.json` (D-142) |
| Equità: misure nello storico, persone da pianificare, report comparativo | `app/equita96.js` (`GOPV96Equita`) | stesso algoritmo del motore (`_v96_history_stats`, `_v96_equity_targets`); verificato da `test_equita96.py` (D-140…D-147) |

## Stato del codice dell'interfaccia (B3)
`index.html` (≈20.100 righe, 36 blocchi `<script>`) è cresciuto per **patch successive** che ridefiniscono funzioni globali
(es. `buildTabs` ×10, `switchTab` ×7, `_v62PrepareExportData` ×8, `v63BuildMaster` ×7) e decorano il DOM con `MutationObserver`.
Interventi già fatti: calcolo ore unico (B1), parser unico (B5), FTE unico (B6), versione unica (B7), rimozione degli
analizzatori Zucchetti v59/v60 sovrascritti (C5), titoli finestra da `GOPVVersion`.

### Regole per ridurre la stratificazione
1. Nessuna nuova patch "vNN" in `index.html`. Nuovo codice = modulo `app/<area>.js` con test.
2. Quando si tocca una funzione ridefinita più volte, si consolida **l'ultima definizione effettiva** in un modulo e si
   rimuovono le precedenti, con test che dimostri lo stesso comportamento.
3. Ordine di estrazione proposto (dipendenze crescenti): navigazione e shell (**fatto**, Fase 5: `shell89.js`, `home89.js`; rimosse le Home v68 `renderHome`/`homeIssues` e ux76 `home`/`summary`) →
   salvataggio/export master (`v63BuildMaster`, `_v62PrepareExportData`) → dashboard → griglia settimanale.

## Livello UI 90 (Fase 6)
```
shell89.js (menu, Ctrl+K)  →  v68Show*/switchTab (pannelli esistenti)  →  GOPVUI.mount()
GOPVUI.mount: trova il pannello attivo, inserisce <section class="ui90"> e nasconde il resto (classe ui90-on;
              ui90-wrap per Report/Note: contenuto esistente restilizzato); ridisegna solo se cambia la firma dei dati;
              morph del DOM che conserva focus, selezione e scorrimento.
Scritture:    GOPVUI.commit(fn) → setMod() (storico annulla/ripeti, salvataggio, settimana modificata) → ridisegno
```
| Modulo | Pannelli | Contenuto |
|---|---|---|
| `ui90-planning.js` | LUN…DOM | griglia settimanale e vista giorno |
| `ui90-people.js` | db | elenco + scheda dipendente |
| `ui90-absences.js` | ferie | matrice del mese, inserimento, approvazione |
| `ui95-reparti.js` | rules › Reparti | elenco reparti + pannello (fasce, persone, opzioni) + settimana grafica (Fase 12) |
| `ui90-rules.js` | rules | elenco argomenti con riassunto + un editor (orari, presidio, reparti, durata, riposi, spezzati, cassa, assenze, equità, calcolo, Zucchetti) |
| `ui90-productivity.js` | prod | Settimana (con stima FTE), Ingressi e obiettivi (confronto per fascia, grafico, incolla), Obiettivi giornalieri (v69), Archivio (sezione 86) |
| `ui90-colab.js` | colab | 3 passi e storico calcoli |
| `ui90-publish.js` | controls | stato, esito del controllo, Valida/Pubblica, uscite |
| `ui90-report.js` | report, pda, note, riep | intestazione e schede sopra i report esistenti |
Ogni schermata ha «Vista classica» (per schermata, salvata nel browser). Le vecchie schermate sono ancora disegnate
quando il loro pannello si apre: rimuoverle è T-41.

## Test
`desktop/tests/run_all.js` esegue tutta la suite; il workflow `Desktop Test` la esegue su ogni PR (vedi `AGENTS.md`).
