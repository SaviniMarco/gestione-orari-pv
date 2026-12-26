# Matrice delle funzioni (EV-01, 12/12/2026, verificata sul codice della 98.0.0)

Rischio = rischio di regressione se si interviene. «Intervento» rimanda alle richieste EV del piano
(`docs/PIANO_EVOLUZIONE_INTELLIGENTE.md`).

| Funzione | Stato attuale | Dove viene eseguita | Limiti | Intervento | Rischio |
|---|---|---|---|---|---|
| Struttura del programma | Server Node + SQLite locale, interfaccia nel browser, moduli `app/*.js` con fonti uniche (ore, apertura, presidi, calendario). `index.html` contiene ancora molto codice storico | `server.js`, `index.html`, `ui90-*.js` | renderer storici ancora caricati (T-41) | nessuno nuovo; i moduli nuovi sono file separati | medio |
| Database e salvataggi | Stato unico salvato in SQLite, autosalvataggio, punti di ripristino (30 + 12 mensili), ripristino selettivo | `server.js`, `salvataggi97.js` | lo stato è un unico JSON: nessuna storia delle singole operazioni | EV-26 (storico operazioni), EV-31 (migrazioni) | medio |
| Anagrafica e contratti | Scheda persona, Excel anagrafica e Excel unico (18 fogli), turni A/B/C, chiavi, reparti abilitati | `ui90-people.js`, `people82.js`, `anagrafica98.js`, `master98.js`, `turni95.js` | competenze per attività non esistono | EV-08 (campo competenze della persona, opzionale) | basso |
| Calendario | Modello a strati generale → periodo → settimana → giorno, festività, Excel dell'anno | `calendario330.js`, `annuale98.js`, `festivi95.js` | — | nessuno | basso |
| Ferie e richieste | Calendario annuale per persona, stati in attesa / approvata / respinta, permessi orari | `ui90-absences.js`, `D.ferie_annuali` | nessuna simulazione dell'impatto prima dell'approvazione | EV-19 | medio |
| Riposi | Giorni di contratto, minimo riposi FT/PT, «R» deciso a mano vincolante | `week-audit83.js`, motore | proposta locale dei riposi assente (decide Colab, D-73) | EV-18 | medio |
| Rotazioni ed equità | Storico per settimana validata, equità proporzionale annuale, tipologie, domeniche max 2/mese | `rotation93.js`, `equita96.js`, `equity94.js`, motore | attività gravose non misurate | EV-18 | medio |
| Produttività | Budget, ore, KPI, produttività pianificata; produttività aziendale (Power BI) | `productivity86.js`, `ui90-productivity.js`, `home89.js` | ore lavorate = presenza: non distingue vendita/attività | EV-03: produttività aziendale invariata, disponibilità commerciale separata (fatto nello stimato) | alto (confronto Power BI) |
| Ingressi e curva | Curva ingressi, obiettivi per fascia, stimato, pianificato | `curva100.js`, `ui100-curve.js` | stimato usava tutte le ore | EV-11: stimato sulla disponibilità commerciale, pianificato senza attività escluse (fatto) | medio |
| Money Time | Fasce MT dal calendario, peso nel motore, indicatore | `curva100.js`, motore | — | nessuno | basso |
| Presidi | Presidio generale per fascia, presidi per reparto a fasce, cassa, minimi modificati per fascia | `presidi95.js`, `week-audit83.js` | contava chi era presente anche se impegnato in altro | EV-10: chi è in attività esclusa non conta (fatto nel controllo finale e nella copertura) | alto |
| Reparti | Reparto principale, abilitazioni, reparto per fascia (`reparti_assegnati`), copertura per reparto | `reparti280.js`, `ui280-copertura.js`, `ui95-reparti.js` | — | EV-13/EV-17: modalità Organizzazione e mappa | medio |
| Fattibilità | Controllo prima di Colab sul file per Colab: ore, persone, chiavi (anche settimanali), reparti, cassa; categorie Mancanza certa / Dati da completare / Obiettivo a rischio / Nessuna impossibilità | `feasibility92.js`, `prepare94.js`, `coverage92.js` | non conosce le attività; esito per fascia non esposto come disponibilità teorica/effettiva/impegnata | EV-14, EV-16 | alto |
| Generazione | Solo Colab (nessun calcolo locale) | `ui90-colab.js`, `calcoli96.js` | richiede connessione e passaggio file | EV-20 (prototipo locale, disattivabile) | alto |
| Motore Python | CP-SAT a livelli (obblighi → fabbisogno/MT → equità → qualità), esiti distinti, arresto, monitor | `solver/presidio_scheduler_engine_v74_*.py` | non conosce le attività | EV-22 | alto |
| Notebook Colab | Celle 2 e 3 = motore e verificatore, caricamento file, cruscotto | `solver/1_APRI_QUESTO_SU_COLAB.ipynb`, `tools/sync_notebook.py` | — | sincronizzare a ogni modifica del motore | medio |
| Importazione | ZIP/JSON, identità del calcolo, versione, pseudonimi, importazione atomica, esito non importabile se vuoto | `outcome93.js`, `calcoli96.js`, `privacy84.js` | attività non importate | EV-22 | alto |
| Validazione | Controllo finale unico client + server (stesso codice), prese d'atto non validano violazioni | `week-audit83.js`, `approval83.js` | — | esteso alle attività (fatto) | alto |
| Pubblicazione | Valida/pubblica dal server, preventivo conservato | `approval83.js`, `resoconto99.js` | — | nessuno | medio |
| Consuntivi | Consuntivo dal lunedì successivo, differenze al minuto | `resoconto99.js` | — | nessuno | basso |
| Stampe | Finestra unica «Stampa e PDF» (9 documenti) | `stampe98.js` | nessuna stampa organizzazione/copertura | EV-29 | basso |
| Esportazioni | CSV Zucchetti (solo da settimana validata/pubblicata), file per Colab, Excel | `zucchetti95.js`, `index.html` | — | Zucchetti invariato; nessun codice attività nel tracciato | medio |
| Installazione e disinstallazione | Inno Setup, Node incluso, smoke install/update/uninstall su CircleCI | `setup/desktop.iss`, `.circleci/config.yml` | verificabile solo su Windows/CircleCI | EV-31 | medio |
| Attività operative | **Nuovo**: anagrafica, ricorrenze, assegnazione nei turni, impatto su presidio, bilancio ore | `risorse100.js` (fonte unica), `week-audit83.js` | interfaccia, Excel, motore: in corso (blocco B) | EV-05…EV-13 | — |

## Duplicazioni e funzioni ignorate trovate
- Già corrette nel consolidamento: M-03…M-08 (`docs/MATRICE_REGOLE.md`).
- `coverage92.js` e `feasibility92.js` calcolano entrambi coperture prima di Colab (il primo usa il secondo): nessuna duplicazione di algoritmo.
- `home89.js` calcola le ore pianificate per conto suo (somma dei turni): coerente con `GOPVHours`, non distingue le attività (va bene: è «ore pianificate», non presidio).
