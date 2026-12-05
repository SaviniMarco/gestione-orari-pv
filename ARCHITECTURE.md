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
| Token grafici e componenti | `app/design89.css` | vedi `DESIGN_SYSTEM.md` |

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

## Test
`desktop/tests/run_all.js` esegue tutta la suite; il workflow `Desktop Test` la esegue su ogni PR (vedi `AGENTS.md`).
