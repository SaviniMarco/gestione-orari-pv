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
| D-15 | 2026-12-05 | «Riepilogo settimana» tolto dal menu: turni, ore, contratto e Δ sono nella griglia; la versione stampabile è una scheda di «Report e storico» | Duplicato della nuova griglia (punto 9 della Fase 6) | ripristinare la voce in `shell89.js` (NAV) |
| D-16 | 2026-12-05 | Livello UI 90: ogni schermata è un modulo `app/ui90-*.js` registrato in `GOPVUI` che disegna sopra il pannello esistente; il contenuto vecchio è nascosto e resta raggiungibile per schermata con «Vista classica» | Ridisegnare tutto senza riscrivere i calcoli né perdere funzioni; reversibile per singola schermata | «Vista classica» (localStorage `gopv90-classic-<id>`) o rimozione degli script `ui90-*` da `index.html` |
| D-17 | 2026-12-05 | Le nuove schermate scrivono solo dai percorsi esistenti (`setMod` via `GOPVUI.commit`, `v73SaveCalendarEvent`, `_prod85Input`, libro annuale 86, `v63SetWeekStatus`); nessun campo nuovo nel database | Compatibilità dei database e dello storico | — |
| D-18 | 2026-12-05 | Valida/Pubblica sempre cliccabili: i blocchi e i messaggi restano solo in `v63SetWeekStatus` (e nel server) | Un solo punto di decisione; l'utente vede il motivo del rifiuto invece di un pulsante spento | — |
| D-19 | 2026-12-05 | Moduli UI 90 come file piatti in `app/` | Il server serve solo file di primo livello; l'installer copia `app\*` | — |
| D-20 | 2026-12-05 | Versione 90.0.0 | Revisione completa dell'interfaccia | `version.js` |
| D-21 | 2026-12-05 | Un solo presidio minimo: `scheduler_cfg.presidio_min_default` (Regole e presidi) è anche la base della distribuzione delle ore budget. `produttivita.presidio_min` resta come copia per i file e le versioni precedenti; il valore diverso eventualmente presente è archiviato in `_presidio_min_v89` | Stesso concetto in due campi con valori diversi (BUG-013); il controllo e Colab usavano già il minimo del negozio | `index.html` `_prod85Min` |
| D-22 | 2026-12-05 | Obiettivo per fascia = valore inviato a Colab: obiettivo impostato (`presidio_bdg`) oppure ore budget distribuite arrotondate a persone, mai sotto il minimo. Colab riceve gli obiettivi ogni volta che ci sono ore budget, non solo con il libro annuale | Produttività, vista giorno, controllo e Colab mostrano lo stesso numero (BUG-011) | `productivity-ui86.js` `slotTable`/`softTargets` |
| D-23 | 2026-12-05 | Una sola barra superiore (`topbar91.js`): settimana ‹ ›, stato, salvataggio, annulla/ripeti, menu «Altro». Le voci già presenti nel menu di sinistra o nelle pagine non sono ripetute. La barra precedente resta richiamabile fino al collaudo | Eliminare i doppioni (Controllo completo, Regole, Backup, Importa, Impostazioni, Richieste, Zucchetti) | `topbar91.js` |
| D-24 | 2026-12-05 | Regole e presidi come elenco di argomenti con riassunto e un solo editor aperto; opzioni rare dietro «Altre impostazioni» | 116 comandi visibili (67 nella prima schermata) non rendevano la pagina più chiara | `ui90-rules.js` |
| D-25 | 2026-12-05 | Orari di apertura: migrazione all'apertura del database senza cambiare lo stato della settimana; le differenze della vecchia copia non vengono applicate da sole ma proposte come eccezioni per data | Nessuna modifica silenziosa del dato usato dal controllo; nessuna perdita (copia archiviata) | `opening90.js` |
| D-26 | 2026-12-05 | Versione 91.0.0 | Completamento della riprogettazione (Fase 7) | `version.js` |
