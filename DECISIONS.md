# DECISIONS.md — Registro delle decisioni

| ID | Data | Decisione | Motivo | Reversibilità |
|---|---|---|---|---|
| D-01 | 2026-12-05 | Linea attiva unica `desktop/`; v0.15 in `legacy/v0.15/`, build solo manuale | Evitare la distribuzione della versione sbagliata (A1) | `git mv` inverso |
| D-02 | 2026-12-05 | Import `.pvdb` v0.15 con stati riportati a "bozza" | Validazione/pubblicazione devono passare dal controllo server attuale | stato originale salvato in `stato_originale_v015` |
| D-03 | 2026-12-05 | Avvisi in un dock laterale che riserva spazio invece di finestre flottanti | Causa di A2: z-index 9999 sopra i comandi | modulo isolato `dock.js` |
| D-04 | 2026-12-05 | Python/OR-Tools solo nei runner CI per testare notebook e motore | Vincolo: nessun runtime di calcolo sul PC | — |
| D-05 | 2026-12-05 | Regola ore unica = regola del controllo server: turni a cavallo di mezzanotte non validi (0 h), fine 24:00 ammessa | Prima 4 formule diverse (B1); il server già bloccava i turni notturni | `hours.js` |
| D-06 | 2026-12-05 | Backup protetto per ogni coppia versione-origine → destinazione | B2: prima solo una volta (pre-v86) | — |
| D-07 | 2026-12-05 | Inno Setup unico canale; il setup rimuove il canale ZIP senza toccare i dati; cancellazione dati con due conferme | B4 | — |
| D-08 | 2026-12-05 | Versione 89.0.0 in `app/version.js` | B7; salto di versione per il consolidamento | modificare `version.js` |
| D-09 | 2026-12-05 | Ore full-time per negozio in `D.ore_full_time` (default 40) | B6; compatibilità storica: dati salvati come FTE e ore, mai derivati | — |
| D-10 | 2026-12-05 | Porta 43178 fissa; in caso di conflitto porta temporanea non salvata | C1: la porta casuale salvata cambiava l'origine del profilo Edge | — |
| D-11 | 2026-12-05 | `/api/settings/*` con elenco chiuso di chiavi e validazione | C7 | — |
| D-12 | 2026-12-05 | Interfaccia: concept A «Aree» + vista giorno (da B) + Ctrl+K e «Da fare» (da C) | Punteggio 30/26/22 e misure in `docs/CONCEPT_UI.md`; introducibile per gradi | rivalutare B se la vista giorno diventa il lavoro principale |
| D-13 | 2026-12-05 | Shell 89 introdotta come modulo sopra le funzioni di schermata esistenti, non come riscrittura | Vincolo «nessuna riscrittura da zero»; ogni schermata resta raggiungibile e testata | rimuovere `design89.css`/`shell89.js`/`home89.js` dal fondo di `index.html` |
| D-14 | 2026-12-05 | Ricostruzione pannelli riapre il pannello visibile (via ultimo `switchTab`) invece della Home | BUG-004 | — |
