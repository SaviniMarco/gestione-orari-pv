# AUDIT_CLAUDE — Gestione Orari PV

**Data audit:** 2026-12-05 · **Autore:** Claude Code · **Tipo:** audit indipendente, solo lettura (nessun file sorgente modificato)

> Il report contiene solo verifiche eseguite davvero in questa sessione. Quello che non è stato verificato è elencato nella sezione 7.

---

## 1. Sintesi

| Voce | Esito |
|---|---|
| Ultima versione disponibile | **Desktop 88.1.0**: branch `desktop/windows-setup-layout-88`, commit `0800a0f` (2026-12-05), PR #1 aperta e **non unita** |
| Versione su `main` | v0.15.0 Electron (`f3d6f90`, 2026-05-27): renderer "v40", notebook solver v57 |
| Issue aperte | Nessuna, a parte la PR #1 |
| Test eseguiti | 33 file (31 JS + 2 Python): **32 superati, 1 fallito** |
| Regressione confermata | Il pannello "Alert" copre il pulsante **Pubblica** a 1280×720 (test `test_multinegozio832.js`, riprodotta 2 volte su 2) |
| CI Windows della PR #1 | Run `47501945819`: **success** (build Inno, smoke test di installazione, reinstallazione e disinstallazione). La CI **non esegue** i 33 test |
| Rischio principale | Due linee di prodotto (v0.15 e 88.1) con archivi, installer e workflow diversi. Dopo il merge, il push su `main` ricompila la **v0.15** e la pubblica con lo stesso nome di artifact della 88.1 |

**Raccomandazione:** prima di unire la PR #1 risolvere A1, A2 e A3. Gli altri punti possono seguire in PR separate.

---

## 2. Perimetro e metodo

- **Repository:** `SaviniMarco/gestione-orari-pv`. Branch analizzati: `main`, `desktop/windows-setup-layout-88`. PR #1, issue, release (nessuna), tag (nessuno) e run Actions letti via API.
- **Codice 88.1 analizzato:** `desktop/app/server.js` (SQLite, API, backup, ripristino, lock), `approval83.js`, `productivity86.js`, `realtime85.js`, `desktop-api.js`, `privacy84.js` (parziale), `index.html` (20.239 righe, analisi mirata), installer (`install-core.js`, `installer.js`, `uninstaller.js`, `setup/desktop.iss`, `setup/smoke.ps1`, `*.cmd`), workflow `desktop-windows.yml` e `build-windows.yml`, notebook Colab e motore solver.
- **Codice v0.15 (`main`):** `electron/main.js` e `preload.js` (impostazioni di sicurezza), `renderer/index.html` (solo identificazione della versione).
- **Ambiente di test:** Linux, Node 22.23.5 (il runtime distribuito è Node 24.14.0 win-x64), Chromium e Playwright preinstallati, Python 3.13.
- **Riproduzione dell'ambiente Colab:** per eseguire i test solver, OR-Tools `9.15.6755` (la stessa versione fissata nel notebook) e `reportlab` sono stati installati in un **virtualenv temporaneo della sessione**, fuori dal repository. Nessuna integrazione OR-Tools nel prodotto.
- **Runtime per `test_installer.js`:** `node.exe` v24.14.0 scaricato da nodejs.org. SHA256 `63c259c8…9048088`, identico a quello atteso dal programma. Copiato in `runtime_cache/` (cartella ignorata da git).

---

## 3. Risultati test (branch `desktop/windows-setup-layout-88`, `0800a0f`)

| Esito | Test |
|---|---|
| ✅ PASS (29) | `test_bridge78`, `test_browser78`, `test_browser82`, `test_browser85`, `test_browser86`, `test_browser_approval83`, `test_correttiva82`, `test_database` (16 controlli), `test_db_personale_visibility`, `test_dialog78`, `test_groups77`, `test_issues78`, `test_layout87`, `test_lock82`, `test_metrics79`, `test_migration86`, `test_patch861`, `test_people82`, `test_privacy84`, `test_productivity86` (500 scenari casuali), `test_realtime85`, `test_restore`, `test_rules` (27 controlli), `test_separators871`, `test_timing86`, `test_ui81`, `test_v78`, `test_workflow88`, `test_zucchetti80` |
| ✅ PASS con prerequisiti | `test_installer.js`: richiede `runtime_cache/node.exe`, senza fallisce con "Manca runtime_cache/node.exe". `test_solver79.py` (10 controlli, solver reale). `test_notebook84.py`: richiede `reportlab`, senza fallisce con `KeyError solver_report.pdf` |
| ❌ FAIL | `test_multinegozio832.js`: X201, Y302 e Q410 passano; **Z403 (caso PARTIAL) fallisce**, il click su "Pubblica" è intercettato da `#alert-panel-main`. Vedi A2 |
| Non eseguiti | `compare_capacity86.js`, `compare_v84_v85.js`, `reproduce_v84.js`: sono strumenti di confronto tra versioni che richiedono come argomento i percorsi di versioni precedenti, non disponibili nel repository |

Su `main` (v0.15) non esistono test.

---

## 4. Anomalie per priorità

Legenda: **P1** = blocca il merge o la distribuzione · **P2** = correggere a breve · **P3** = miglioramento

### P1 — Alta

#### A1. Due linee di prodotto parallele e build di `main` non allineata
- **Evidenza:** la PR #1 aggiunge `desktop/` (88.1) senza toccare la v0.15. Su `main`, `.github/workflows/build-windows.yml` si attiva a ogni push e compila la **v0.15 Electron** (renderer "v40", notebook `solver/presidio_colab_v57…`). Il suo artifact si chiama `Gestione-Orari-PV-Windows`, **lo stesso nome** usato da `desktop-windows.yml` per la 88.1.
- **Archivi incompatibili:** la v0.15 salva in `Documenti/Gestione_Orari_PV/archivio_orari.pvdb`, la 88.1 in SQLite `%LOCALAPPDATA%/GestioneOrariPV/data/gestione_orari.db`. In `desktop/app/` non c'è alcun riferimento a `.pvdb` (`grep pvdb` = 0 risultati). Esiste un import `db_master` JSON (`index.html:7140` e seguenti). Il passaggio dei dati v0.15 → 88.1 **non è stato verificato**.
- **Documentazione disallineata:** `README.md`, `package.json` (0.15.0), `ISTRUZIONI_MARCO_GITHUB.txt` e `docs/ROADMAP_SEMPLICE.txt` descrivono ancora la v0.15.
- **Impatto:** dopo il merge si rischia di scaricare e installare la versione sbagliata, e i dati storici v0.15 potrebbero non arrivare nella 88.1.
- **File:** `.github/workflows/build-windows.yml`, `README.md`, `package.json`, `desktop/README.md`.
- **Soluzione proposta:**
  1. Decidere formalmente che la 88.1 è la linea attiva.
  2. Conservare la v0.15 con un tag (es. `v0.15-legacy`) senza cancellarla.
  3. Disattivare il trigger `push` di `build-windows.yml` o rinominarne l'artifact (es. `Legacy-v015-Windows`).
  4. Aggiornare il README principale.
  5. Aggiungere un test che importi un archivio v0.15 sintetico nella 88.1.

#### A2. Regressione UI: il pannello Alert copre "Pubblica"
- **Evidenza:** a viewport 1280×720 e settimana PARTIAL, `#alert-panel-main` (`position:fixed`, `z-index:9999`, box x=842 y=348 420×312) si sovrappone al pulsante "Pubblica" (x=825–905, y=375–410). Si aggiungono i toast `#gopv82-toasts` in basso a destra. Riprodotta 2 volte su 2. Nello screenshot si vedono anche testi troncati nelle schede KPI ("Servono ore di…", "Inserisci il bud…").
- **Nota:** la logica di blocco è corretta. La settimana resta in `bozza` e la validazione è bloccata. Il problema è solo l'interazione con l'interfaccia: l'utente deve chiudere l'Alert per raggiungere i pulsanti.
- **Causa probabile:** il nuovo layout 88.x con navigazione laterale ha spostato la scheda "Valida e pubblica" nella zona dove compare il pannello flottante. La PR dichiara verifiche a tre larghezze, ma non il percorso PARTIAL con alert aperto.
- **File:** `desktop/app/index.html` (pannello alert), `desktop/app/correttiva82.css` e `correttiva82.js` (toast), `desktop/tests/test_multinegozio832.js`.
- **Soluzione proposta:** ancorare il pannello Alert in una colonna o drawer che non copra l'area azioni, oppure chiuderlo automaticamente quando si apre "Verifica e pubblica". Poi far tornare verde `test_multinegozio832` senza forzare il click.

#### A3. La CI non esegue i test applicativi
- **Evidenza:** `desktop-windows.yml` compila l'installer ed esegue solo `smoke.ps1`. I 33 test non girano in CI. La PR dichiara "16 test API/database", ma la suite reale è più ampia e contiene un fallimento (A2).
- **Impatto:** con due agenti (Claude e ChatGPT/Codex) che modificano lo stesso codice, le regressioni passano inosservate.
- **Soluzione proposta:** aggiungere un job Linux su ogni PR che esegua tutti i `node tests/test_*.js` con Playwright e `python tests/test_solver79.py` e `tests/test_notebook84.py`, con prerequisiti espliciti (`ortools==9.15.6755`, `reportlab`, runtime per `test_installer`).
- ⚠️ **Decisione per Marco:** installare OR-Tools **solo nel runner CI** per testare il notebook Colab non è un'integrazione nel prodotto. Va però confermato, dato il vincolo "nessuna integrazione OR-Tools locale". In alternativa, i test solver si eseguono manualmente su Colab.

### P2 — Media

#### B1. Quattro calcoli delle ore diversi in `index.html`
- **Evidenza:** test eseguito estraendo le funzioni reali dal file.

| Riga turno | v60 (`index.html:17591`) | v68 (`:18673`) | v69 (`:18780`) |
|---|---|---|---|
| 4 fasce 08–10, 11–13, 14–16, 17–19 | **6 h** (ignora la 4ª fascia) | 8 h | 8 h |
| Notturno 22:00–02:00 | **0 h** | **0 h** | 4 h |
| 18:00–24:00 | **0 h** | **0 h** | 6 h |
| Standard 09–13, 14–18 | 8 h | 8 h | 8 h |

- Una quarta versione (`:17300`) delega a `oreGG()`. Il motore di validazione `week-audit83.js` accetta `24:00` = 1440.
- **Impatto:** nei casi standard il risultato è coerente. Con 4 fasce, chiusura alle 24:00 o turni a cavallo di mezzanotte, dashboard, statistiche e validazione mostrano totali diversi. La v60 alimenta l'analizzatore Zucchetti v60, oggi sovrascritto da `esportaZucchetti` v63 (`:18120`, vedi C5).
- **Soluzione proposta:** un'unica funzione `rowHours` condivisa (in `week-audit83.js` o in un nuovo modulo), più un test con i 4 casi della tabella.

#### B2. Il backup protetto pre-aggiornamento viene creato una sola volta
- **Evidenza:** `server.js:272` crea `PROTETTO_prima_v86_*.db` solo se `!setting('backup_pre_v86')`. Dopo il primo aggiornamento, le versioni successive (es. 88.1 → 89) non creano più una copia protetta. Il backup giornaliero (`daily()`) avviene una volta al giorno e può precedere l'aggiornamento.
- **Soluzione proposta:** una chiave per versione (`backup_pre_<VERSION>`) e un backup protetto a ogni cambio di `app_version`.

#### B3. Architettura a patch sovrapposte (rischio alto nello sviluppo condiviso)
- **Evidenza:** `index.html` ha 20.239 righe e 35 blocchi `<script>`, a cui si aggiungono 16 moduli JS esterni. Diverse funzioni globali sono ridefinite più volte:

| Funzione | Ridefinizioni |
|---|---|
| `window.buildTabs` | 10 |
| `window._v62PrepareExportData` | 8 |
| `window.switchTab` | 7 |
| `window.v63BuildMaster` | 7 |
| `window.v63ApplyMaster` | 5 |
| `window.setMod` | 5 |
| `window._schExportJSON` | 5 |
| `window.salvaMaster` | 4 |
| `window.renderDashboard` | 4 |
| `window.esportaZucchetti` | 3 |

- In tutto, 16 nomi di funzione sono definiti più volte (es. `rowHours` ×4, `esc` ×8).
- **Impatto:** il comportamento effettivo dipende dall'ordine di caricamento. Due agenti che toccano lo stesso override generano conflitti silenziosi.
- **Soluzione proposta:**
  1. Nessuna nuova patch "vNN" dentro `index.html`.
  2. Il nuovo codice va in moduli dedicati con test.
  3. Estrazione incrementale, una funzione alla volta, con test di non regressione.
  4. Tabella di ownership (sezione 6).

#### B4. Due canali di installazione nella 88.1
- **Evidenza:**

| Canale | Cartella | Collegamento |
|---|---|---|
| Inno Setup (`setup/desktop.iss`) | `%LOCALAPPDATA%\Programs\GestioneOrariPVDesktop` | "Gestione Orari PV Desktop" |
| ZIP + `installer.js` | `%LOCALAPPDATA%\Programs\GestioneOrariPV-versioni\87-*` | "Gestione Orari PV", con chiave di disinstallazione HKCU propria |

- Il messaggio `server.js:246` rimanda a `0_INSTALLA_SU_PC.cmd`, che il setup Inno non installa.
- **Impatto:** possibili doppie installazioni con doppi collegamenti e istruzioni non coerenti. Il database è condiviso (stessa cartella dati), quindi non c'è perdita di dati.
- **Soluzione proposta:** un solo canale ufficiale (Inno, già collaudato in CI), messaggi aggiornati e istruzioni di rimozione del canale ZIP.

#### B5. Due parser numerici con risultati diversi
- **Evidenza:** `GOPV85.parse('1.420')` = **1,42**, mentre `GOPV86.numeric('1.420','itMoney')` = **1420**.
  - Gli input della produttività usano correttamente `GOPV86.numeric` (`index.html:14171`).
  - `_prod85Derived` (`index.html:5078-5079`) ri-normalizza `ricavi_bdg` e `ricavi_cons` con `GOPV85.parse`.
  - `GOPV85.parse` è usato anche in onboarding (`:1566`), anagrafica ore (`:4515`), calendario (`:5014`), curva ingressi (`:5703`) e permessi (`:6617`, `:6664`).
- **Rischio:** valori legacy salvati come stringa con il punto delle migliaia (es. ricavi `"1.420"`) verrebbero letti 1.000 volte più piccoli. **Non verificato su dati reali.** Inoltre `||80` (`:1566`) e `||oreQuota` (`:6617`) trattano uno 0 inserito come "vuoto".
- **Soluzione proposta:** un solo parser (`GOPV86.numeric` con il `kind` corretto) e `??` al posto di `||` dove 0 è un valore valido.

#### B6. FTE = 40 h fisso e campo `fte` ambiguo
- **Evidenza:** il valore 40 è scritto direttamente in `productivity86.js` (`budgetHours`), `productivity-ui86.js`, `index.html:5025`, `:5037`, `:9932` e in `_fteConsPresidioAttivo` (`/40`).
- In anagrafica il campo `turni_db[x].fte` contiene **ore settimanali** (`index.html:4515`, "rawHours"), non la frazione FTE.
- **Impatto:** se il contratto di riferimento cambia (es. 38 h), si sbagliano ore disponibili, FTE consuntivo e produttività €/h. Il nome del campo induce errori a chi sviluppa.
- **Soluzione proposta:** un parametro di negozio `ore_full_time` (default 40) letto da un'unica funzione. Rinominare il campo è rischioso per lo storico: meglio un alias documentato.

#### B7. Numerazione delle versioni incoerente
- **Evidenza:**

| Dove | Versione indicata |
|---|---|
| App | 88.1.0, scritto in ≥6 punti: `server.js`, `desktop-api.js`, `desktop.iss`, `installer.js`, `*.cmd` |
| Notebook (titolo) | "Gestione Orari PV 80" |
| File motore | `…_v74_…` |
| `LEGGIMI_SOLVER.txt` | "v74" |
| `2_GUIDA_COLAB_PASSO_PASSO.txt` | "V84" |
| `solver_engine_expected` | `v80_COPERTURA_REPARTI` |
| Prefisso cartella installer | `87-` |
| Root del repository | 0.15.0 |

- Il test `test_solver79` conferma che il notebook è **identico** al file motore: il contenuto è coerente, le etichette no.
- **Soluzione proposta:** un file `VERSION` unico, più un test che verifichi la coerenza delle etichette.

### P3 — Bassa

| ID | Anomalia | File | Soluzione |
|---|---|---|---|
| C1 | Se la porta 43178 è occupata, il server usa una porta casuale e la salva come preferita. L'origin cambia e i dati `localStorage` del profilo Edge (non il DB) restano su quello vecchio | `server.js:278-280` | Salvare la porta solo se è quella di default, oppure provare un piccolo intervallo fisso |
| C2 | Il backup giornaliero usa la data UTC (`toISOString`): tra 00:00 e 01:00/02:00 ora italiana conta il giorno precedente | `server.js:225` | Usare la data locale |
| C3 | Testi troncati nelle schede KPI a 1280 px | `index.html` (schede "Verifica e pubblica") | Testi brevi o tooltip |
| C4 | Il controllo `plausible()` con `confirm()` scatta sull'evento `input`, cioè a ogni tasto: può comparire su valori intermedi (es. FTE > 60). **Non verificato nel browser** | `index.html:~14173` | Spostare la conferma su `change` o `blur` |
| C5 | Codice morto: analizzatore Zucchetti v60 (3 fasce) sovrascritto da v63 | `index.html:17533-17700` | Rimuovere dopo una verifica di raggiungibilità |
| C6 | Test non autosufficienti: prerequisiti non documentati (node.exe, OR-Tools, reportlab, `GOPV_TEST_PYTHON`) | `desktop/tests/` | `desktop/tests/README.md` con i comandi |
| C7 | `/api/settings/set` accetta qualsiasi chiave, incluso `drive_backup_path`. Serve il token ed è solo locale | `server.js:171` | Whitelist delle chiavi |

---

## 5. Verifiche con esito positivo

- **Server locale:** ascolta su `127.0.0.1`, con token per sessione e controllo Host/Origin contro DNS rebinding (`server.js:169,175`).
- **SQLite:** WAL, `synchronous=FULL`, transazioni `BEGIN IMMEDIATE`, revisione ottimistica con copia di recupero in caso di conflitto (`server.js:87-119`), snapshot (ultimi 30) e audit log (90 giorni).
- **Pubblicazione:** il server ricalcola in modo indipendente il controllo orario prima di Valida o Pubblica e ne salva l'impronta SHA-256 (`approval83.js`). Una settimana PARTIAL resta in bozza (confermato dal test Z403).
- **Ripristino:** `integrity_check`, rifiuto del DB attivo, backup prima del ripristino e invalidazione del token (`test_restore` e `test_dialog78` verdi).
- **Setup e disinstallazione:** conservano il database. Lo smoke test in CI verifica l'hash del DB dopo reinstallazione e disinstallazione (run `47501945819` success).
- **Solver Colab:** il notebook è identico al motore, rifiuta input senza versione o upload multipli e produce un solo ZIP A o A/B. Copertura ricontata sui vincoli originali. Casi PARTIAL coerenti (10 controlli `test_solver79`).
- **Privacy dell'input Colab:** nomi ed ID reali sostituiti da codici `I00000`, mappa conservata in locale (`test_privacy84`, `test_multinegozio832` per 4 negozi sintetici).
- **Calendario commerciale:** ISO e "marzo" con 52/53 settimane coerenti (2025–2030 verificati: es. 2026 ISO = 53 settimane, 2027 marzo = 53).
- **Produttività:** `test_productivity86` supera 500 scenari casuali deterministici (cap, ore, determinismo).
- **Fixture di test:** nomi sintetici ("PERSONA TEST 01…", "ANNA TEST"). Il modello Excel non contiene stringhe con dati. Non sono stati trovati dati personali o aziendali reali nei file controllati, ma lo storico git di `main` non è stato analizzato.
- **Electron v0.15:** `contextIsolation:true`, `nodeIntegration:false` (`electron/main.js:586`).

---

## 6. Proposta di collaborazione Claude ↔ ChatGPT/Codex

1. **Fonte unica:** GitHub. Ogni modifica passa da un branch e da una PR. Nessun push diretto su `main` e nessun merge senza approvazione di Marco.
2. **Branch:** `claude/<tema>` per Claude, `codex/<tema>` per ChatGPT/Codex. Una PR per tema, con riferimento agli ID di questo audit (es. "Risolve A2").
3. **Prenotazione:** chi prende un ID lo dichiara nella PR o in una issue dedicata, così l'altro agente non lavora sugli stessi file.
4. **Ownership proposta**, da confermare con Marco:

| Area | File | Owner proposto |
|---|---|---|
| Server, database, backup | `server.js` | Claude |
| Installer e workflow | `install*.js`, `setup/`, `.github/` | Claude |
| Interfaccia e layout | `index.html` (zone UI), CSS | ChatGPT/Codex |
| Calcoli | `productivity86.js`, `realtime85.js`, `week-audit83.js` | da assegnare, **una sola** owner alla volta |
| Solver e notebook | `desktop/solver/` | modifiche solo con `test_solver79` e `test_notebook84` verdi |

5. **Prima di ogni PR:** tutti i test indicati sotto devono essere verdi, e i fallimenti preesistenti vanno citati con il loro ID.
6. **Ordine consigliato:** A1 (decisione) → A3 (CI con test) → A2 → B1 → B2 → B5/B6 → resto.

```bash
cd desktop && for f in tests/test_*.js; do node --no-warnings "$f" || echo "FAIL $f"; done
```

```bash
cd desktop && python tests/test_solver79.py && python tests/test_notebook84.py
```

---

## 7. Non verificato in questa sessione

- Installazione reale su Windows 10/11, Edge, policy aziendali e SmartScreen. È stato letto solo l'esito della CI Windows.
- Esecuzione reale su Google Colab. Il notebook è stato eseguito in locale con la stessa versione di OR-Tools, simulando solo upload e download.
- Migrazione dei dati da un archivio `.pvdb` v0.15 alla 88.1.
- Prestazioni con dati reali (numero di dipendenti e storico pluriennale).
- Import del CSV Zucchetti nel gestionale paghe reale.
- Comportamento di C4 (`confirm` durante la digitazione) nel browser.
- Analisi completa di tutte le 20.239 righe di `index.html`: l'analisi è stata mirata su calcoli, salvataggio, pubblicazione e override.
