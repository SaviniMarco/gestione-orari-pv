# Gestione Orari PV — Desktop (linea attiva)

Versione: vedi `app/version.js` (fonte unica). Database SQLite e backup non fanno parte dei sorgenti.

## Struttura
| Cartella | Contenuto |
|---|---|
| `app/` | server locale (`server.js`), interfaccia (`index.html` + moduli `*.js`/`*.css`), moduli di calcolo |
| `solver/` | notebook Google Colab e motore (identici, verificato da `test_solver79.py`) |
| `setup/` | setup Windows Inno (`desktop.iss`) e smoke test (`smoke.ps1`) |
| `tests/` | suite completa: `npm test` (vedi `AGENTS.md` nella radice) |

## Windows
Un solo canale ufficiale: **`Gestione-Orari-PV-Setup.exe`** (Inno Setup, per utente, senza amministratore).
- Installazione e aggiornamento: avviare il setup. Un programma aperto viene chiuso automaticamente; prima dell'avvio
  della nuova versione il server crea una copia protetta del database (`backups/PROTETTO_da_<vecchia>_a_<nuova>_*.db`).
- Il setup rimuove le installazioni del vecchio canale ZIP (cartella `GestioneOrariPV-versioni`, collegamenti duplicati) **senza toccare i dati**.
- Disinstallazione: Impostazioni di Windows › App, oppure menu Start › Gestione Orari PV › Disinstalla.
  Database e backup restano in `%LOCALAPPDATA%\GestioneOrariPV`; la cancellazione dei dati richiede due conferme separate.
- Il setup non è firmato digitalmente: al primo avvio Windows SmartScreen può chiedere conferma.

## Generazione orari
Solo su Google Colab, con il notebook incluso (`solver/1_APRI_QUESTO_SU_COLAB.ipynb`). Sul PC non servono Python né OR-Tools.
