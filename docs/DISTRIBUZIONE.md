# Distribuire l’installer senza account GitHub (punto 40, T-163)

Il codice resta nel repository privato. Si distribuisce **solo l’installer**, che non contiene sorgenti di sviluppo,
database o dati di negozi.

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
