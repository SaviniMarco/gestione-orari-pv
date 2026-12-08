# AGENTS.md — Regole per gli agenti (Claude Code e ChatGPT/Codex)

Questo file è la fonte unica delle regole di collaborazione. `CLAUDE.md` rimanda qui.

## Fonte di verità
- GitHub è l'unica fonte ufficiale di codice, documentazione e stato.
- Stato corrente: `PROJECT_STATUS.md`. Attività e prenotazioni: `TASKS.md`. Anomalie: `BUGS.md`. Decisioni: `DECISIONS.md`.
- Linea attiva: **solo `desktop/`**. `legacy/v0.15/` è archivio storico: non modificarlo.

## Prima di iniziare un'attività
1. `git fetch origin` e leggere `TASKS.md` sul branch più avanzato (vedi `PROJECT_STATUS.md`) e le PR aperte.
2. Se l'attività è già prenotata da un altro agente (colonna *Owner* in `TASKS.md` o PR aperta sugli stessi file): **non iniziare**.
3. Prenotare l'attività in `TASKS.md` nello stesso branch/PR in cui la si sviluppa.

## Branch e pull request
- Branch: `claude/<tema>` per Claude, `codex/<tema>` per ChatGPT/Codex. Mai commit diretti su `main`.
- Una PR per intervento principale. Nel titolo o nella descrizione citare gli ID (`A2`, `B1`, `BUG-012`, `T-05`).
- PR impilate: indicare la base corretta (es. `claude/fase1-consolidamento`). **Nessun merge senza approvazione di Marco.**
- Non riscrivere la storia di branch altrui, non forzare push, non sovrascrivere il lavoro dell'altro agente:
  per modificare un file in carico all'altro agente, aprire una issue o commentare la PR.

## Vincoli permanenti del prodotto
- Generazione orari **solo su Google Colab**. Nessun OR-Tools, Python o altro runtime di calcolo nel programma installato.
  Python/OR-Tools sono ammessi solo in ambienti di sviluppo temporanei e nei runner CI per testare solver e notebook.
- Nessun selettore dei punti vendita (un'installazione = un negozio).
- Preservare database, storico e funzionalità esistenti. Ogni aggiornamento di versione crea un backup protetto.
- Mai dati reali di dipendenti, database operativi, informazioni aziendali o credenziali nel repository: solo dati sintetici.
- Documentare solo verifiche realmente eseguite.

## Regole tecniche
- Nessuna nuova patch "vNN" dentro `desktop/app/index.html`: il nuovo codice va in moduli dedicati (vedi `ARCHITECTURE.md`).
- Ogni calcolo ha una sola fonte autorevole (tabella in `ARCHITECTURE.md`). Non duplicare formule.
- Ogni correzione o refactoring ha un test di regressione in `desktop/tests/`.
- Testi utente in italiano semplice, senza termini tecnici. Stile grafico: `DESIGN_SYSTEM.md`.

## Test
```bash
cd desktop && npm install && npx playwright install chromium
```
```bash
cd desktop && GOPV_TEST_PYTHON=python3 npm test
```
Il comando scrive `desktop/tests/results/summary.md`. In CI (`Desktop Test`) un test saltato equivale a un fallimento.
Prerequisiti: Node ≥ 22.5 (runtime distribuito 24.14.0), Python con `ortools==9.15.6755`, `reportlab` e `openpyxl` per i test solver.
Il runtime Windows distribuito (versione e SHA256) è dichiarato in `desktop/app/version.js`.

## Al termine di una sessione
Aggiornare `PROJECT_STATUS.md` (cosa è completato, cosa è verificato, da dove riprendere), `TASKS.md`, `CHANGELOG.md` e `TEST_REPORT.md`.
