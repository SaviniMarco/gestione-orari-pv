# Gestione Orari PV

Programma per Store Manager: anagrafica e contratti, calendario assenze, produttività e presidi,
pianificazione settimanale degli orari, generazione su Google Colab, controllo, pubblicazione ed export Zucchetti.

## Linea attiva: `desktop/`
L'unica linea sviluppata e distribuita è **Gestione Orari PV Desktop** (cartella `desktop/`):
server locale Node + SQLite, interfaccia nel browser Edge in modalità app, setup Windows Inno per utente.
La generazione degli orari avviene **solo su Google Colab** (notebook in `desktop/solver/`): sul PC non servono Python né OR-Tools.

| Cosa | Dove |
|---|---|
| Codice applicazione | `desktop/app/` |
| Notebook Colab e motore | `desktop/solver/` |
| Test (unitari, database, browser, solver) | `desktop/tests/` — `cd desktop && npm install && npm test` |
| Installer Windows | `desktop/setup/` (workflow "Desktop Windows") |
| Stato progetto e collaborazione | `PROJECT_STATUS.md`, `AGENTS.md`, `TASKS.md` |

## Installare
Scaricare l'artifact **Gestione-Orari-PV-Windows** del workflow "Desktop Windows" e avviare `Gestione-Orari-PV-Setup.exe`.
Installazione per utente, senza privilegi di amministratore. Dati in `%LOCALAPPDATA%\GestioneOrariPV` (conservati anche dopo la disinstallazione).

## Linea storica v0.15 (Electron)
Conservata in `legacy/v0.15/` solo come riferimento. Non si compila più automaticamente.
Per portare un archivio `archivio_orari.pvdb` nella linea Desktop: vedi `docs/MIGRAZIONE_V015.md`.
