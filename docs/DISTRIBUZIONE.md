# Distribuire l’installer senza account GitHub (punto 40, T-163)

Il codice resta nel repository privato. Si distribuisce **solo l’installer**, che non contiene sorgenti di sviluppo,
database o dati di negozi.

## 0. Installer di collaudo con CircleCI (dal 09/12/2026, piano Free)
GitHub Actions non parte (fatturazione dell'account). Test e installer si fanno su **CircleCI**, solo su richiesta.
1. Nella pull request scrivere un commento che contenga **esattamente** `run-ci` (nient'altro). È il trigger impostato
   nel progetto CircleCI «gestione-orari-pv» (organizzazione GestioneOrariPV). Push e modifiche NON avviano nulla.
2. La pipeline **build-and-test** (`.circleci/config.yml`) esegue:
   - `test` (Linux): controllo che il notebook Colab sia allineato al motore, suite completa (`node tests/run_all.js`,
     motore con OR-Tools solo nel job). Artifacts: `risultati-test/`, `notebook/1_APRI_QUESTO_SU_COLAB.ipynb`.
   - `windows-installer` (Windows, solo se i test passano): runtime Node verificato con SHA256, compilazione con
     Inno Setup 6, prova di installazione, aggiornamento con programma aperto, backup e disinstallazione con dati
     conservati. Artifacts: `installer/Gestione-Orari-PV-Setup-<versione>.exe`, `.sha256.txt`, notebook Colab.
3. Scaricare l'installer: CircleCI › progetto › pipeline › job `windows-installer` › scheda **Artifacts**.
   Consumo indicativo: ~600 crediti i test + ~500 l'installer (piano Free: 30.000 al mese).
4. **Diagnosi di un solo test** (senza suite completa né installer): CircleCI › progetto › «Trigger pipeline» sul branch
   della PR, parametri `solo_test` = parte del nome del file (es. `test_curva100.py`) e `ripetizioni` (es. 3). Parte il
   workflow `diagnosi-test`; con `solo_test` vuoto (come da `run-ci`) parte la pipeline completa.
5. Il motore non usa mai più thread delle CPU disponibili (BUG-351). L'executor Docker di CircleCI mostra le CPU dell'host
   e non la quota: il limite è dichiarato con `GOPV_SOLVER_MAX_THREADS: '2'` (risorsa medium = 2 vCPU). Se si cambia
   `resource_class`, aggiornare anche questo valore.
6. I test di prestazione del motore (`GOPV_TEST_PRESTAZIONI` nel job `test`: `test_curva100.py`, `test_equita96.py`,
   `test_copertura180.py`) girano in uno step a parte **non bloccante**: se falliscono l'installer si compila lo stesso e
   l'esito è in Artifacts › `risultati-test/prestazioni/` e nello step «Riepilogo test». Decisione di Marco del 09/12.

## 1. Creare la versione (una volta per versione)
1. Quando una versione è approvata, Marco crea il tag con lo stesso numero di `desktop/app/version.js`
   (es. `v95.0.0`): da GitHub › Releases › «Draft a new release» › «Choose a tag» › `v95.0.0` sul branch approvato,
   oppure con `git tag v95.0.0 && git push origin v95.0.0`.
2. Il workflow **Desktop Windows** compila l’installer, lo prova (installazione, aggiornamento, disinstallazione con
   dati conservati) e crea una **Release in bozza** con:
   - `Gestione-Orari-PV-Setup-95.0.0.exe` (installer completo, runtime incluso);
   - `Gestione-Orari-PV-Setup-95.0.0.sha256.txt` (impronta per verificare che il file non sia stato alterato).
   Se il tag non corrisponde alla versione del programma, la compilazione si ferma.
3. Marco controlla la bozza e la pubblica. Una Release di un repository privato resta visibile solo a chi ha accesso.

## 2. Inviare l’installer ad altre persone autorizzate
Le persone senza account GitHub non possono scaricare da un repository privato. Marco scarica l’`.exe` e lo
condivide da un canale aziendale (OneDrive/SharePoint, cartella di rete, chiavetta). Allegare anche il file `.sha256.txt`.
Verifica sul PC che riceve (facoltativa): `Get-FileHash .\Gestione-Orari-PV-Setup-95.0.0.exe` in PowerShell deve
dare lo stesso codice del file `.sha256.txt`.

## 3. Installare o aggiornare
- Avviare l’installer. Non serve installare Python, OR-Tools o altri programmi: il calcolo avviene su Google Colab.
- Aggiornamento: stesso installer sopra la versione precedente. Se il programma è aperto viene chiuso. Al primo avvio
  della nuova versione viene creata una copia protetta del database
  (`%LOCALAPPDATA%\GestioneOrariPV\backups\PROTETTO_da_<vecchia>_a_<nuova>_*.db`).
- Il notebook Colab corretto per la versione è nella cartella del programma (Genera con Colab › «Cartella del notebook»).

## 4. Disinstallare
Impostazioni di Windows › App, oppure menu Start › Gestione Orari PV › Disinstalla, oppure «File e strumenti ›
Installazione › Disinstalla programma». Database e backup **restano** in `%LOCALAPPDATA%\GestioneOrariPV`;
la cancellazione dei dati richiede due conferme separate.

## Non verificato
La Release viene creata solo al primo tag: il passo `release` del workflow non è ancora stato eseguito su GitHub.
