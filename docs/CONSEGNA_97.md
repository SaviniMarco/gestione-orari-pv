# Consegna versione di collaudo 97.0.0 (sviluppo unico 08–09/12/2026)

Programma **97.0.0** · motore **v97.0** · notebook Colab **NB-97.0** · protocollo dati PD-3 (accetta PD-2).
Branch `claude/project-thread-z54xd1` → PR #26 → PR #18. Nessun merge su `main`.
Dettaglio di ogni punto, ID e test: `docs/PIANO_UNICO.md` (§3 stato, §5 test, §6 modifiche).

## 1. Come ottenere l'installer (unico)
1. Nella PR #26 scrivere un commento con il solo testo `run-ci`.
2. CircleCI › progetto gestione-orari-pv › pipeline **build-and-test**: job `test` (suite completa + notebook allineato),
   poi `windows-installer` (solo se i test passano).
3. Job `windows-installer` › **Artifacts**: `Gestione-Orari-PV-Setup-97.0.0.exe`, `…sha256.txt`, notebook
   `1_APRI_QUESTO_SU_COLAB.ipynb`. Il notebook è anche nella cartella del programma installato.

## 2. Modifiche (cosa cambia per il direttore)
**Salvataggio e dati (P0)**
- Niente più «Failed to fetch»: il motore locale resta attivo anche dopo standby; barra rossa con «Riprova ora»; copia di
  recupero delle modifiche non salvate; validazione/pubblicazione confermate solo quando il database ha salvato.
- Turni scritti a mano = decisione del direttore: avvisi, non blocchi (resta bloccante solo la legge: oltre 6 h senza pausa).
  Pausa fino a 60' = «turno con pausa», non spezzato.
- Calcolo Colab: il motore non usa più thread delle CPU della sessione (es. «Potenza di calcolo» 8 su Colab gratuito con
  2 CPU → 2). Con troppi thread l'orario completo poteva non arrivare nel tempo massimo (BUG-351). Il risultato dice
  thread richiesti e usati (`thread_cpu_v97`).

**Reparti, controlli, regole (P1)**
- Fasce di reparto «Sempre 100%» anche con copertura ridotta accettata; «Archivia» reparto con ripristino.
- «Prepara la settimana»: tabella «Le ore bastano per i minimi?» con alternative in ore (nessuna riduzione automatica).
- «Verifica e pubblica»: per ogni gruppo dice se blocca davvero e cosa succede se resta così; messaggio di blocco leggibile.
- Riposo 11 h sempre obbligatorio; nuovo massimo per persona di chiusure/aperture/mattine/pomeriggi (regola e scheda persona).
- Nuova schermata **Calendario annuale**: aperture, festività, budget giornaliero, Money Time, presidio per periodo/settimana/giorno,
  con provenienza del valore; settimane validate congelate.
- Menu: sezioni senza lettere, tolti doppioni, export tecnici in Backup e ripristino.

**Qualità dell'orario e lettura dei risultati (P2)**
- Scelta A/B: 10 indicatori separati al posto del punteggio /100; «Non disponibile» con il motivo.
- Presidio ottenibile: l'obiettivo non chiede più ore di quante le persone presenti possano fare (es. sabato 155 → 136 h);
  mancanze divise in migliorabili / non ottenibili.
- Spezzati lunghi solo se servono (negozio di prova: 11 → 7 a parità di copertura); compattezza reparti calibrata sulle ore
  richieste; turni preferiti (settimana precedente) non penalizzati.
- Equità della settimana anche sui continuati; motivo di ogni riposo preferito non rispettato.
- Curva: «Perché le ore non seguono gli ingressi» per causa (minimi, persone, manuali, calcolo).
- Importi incollati da Excel con «€».

**Infrastruttura**
- CircleCI (piano Free) su richiesta; GitHub Actions solo manuale (bloccato dalla fatturazione).

## 3. Problemi residui (non bloccanti per il collaudo)
| # | Cosa | Perché resta |
|---|---|---|
| 1 | Alternativa «solo commerciale» accanto ad A/B (P2-9) | Da decidere (consigliato: dopo il collaudo) |
| 2 | Presidio per reparto per periodo nel Calendario; import Excel completo; profili ingressi modificabili lì (P1-6) | Seconda fase del calendario |
| 3 | Durata massima per parte, minimi per tipologia, livello di contratto (P1-2) | Regole non ancora richieste in dettaglio |
| 4 | Quota di presidio «persa per preferenze» (P2-2) | Richiede un secondo calcolo |
| 5 | Monitoraggio per fase, rotazioni annuali/nuovi assunti, test comparativi su organici sintetici, aggiornamento automatico di tutte le schermate (P2-10…P2-12, P2-14) | Parzialmente presenti (T-120, T-260); da verificare nel collaudo |
| 6 | Storico turni per persona (stile vecchio, AM/PM dipende da Windows); finestra Backup vecchio stile; codice vecchio nascosto (P1-7 C/E/H, P3-3) | Estetica / pulizia, nessun effetto sui dati |
| 7 | Firma digitale dell'installer (P3-4) | Serve un certificato |
| 8 | Qualità del calcolo sui negozi grandi con tempi brevi | Con 60 s su 2 CPU il negozio sintetico da 33 persone oscilla; usare il tempo predefinito |
| 9 | CircleCI CLI non installabile nell'ambiente di sviluppo | Configurazione validata con lo schema ufficiale; conferma al primo `run-ci` |

## 4. Riepilogo test
- **Suite completa locale** (09/12, container 4 CPU, `GOPV_REQUIRE_ALL=1`, 98 file): 95 PASS, 3 FAIL.
  - `test_calcoli96_ui.js`: attendeva ancora «motore v96.1» → aggiornato a v97.0, PASS.
  - `test_viste_classiche160.js`: usava la voce di menu «Impostazioni del negozio» tolta in P1-7 → apre la stessa schermata, PASS.
  - `test_equita96.py`: livello equità non concluso nei tempi durante un'esecuzione parallela; dopo aver riportato il
    livello equità del modello come prima (continuati solo nell'indicatore): PASS 2 volte su 2.
- Dopo l'ultima modifica al motore: `test_regole91`, `test_indicatori340`, `test_spezzati344`, `test_colab200`, `test_notebook84` PASS.
- Notebook Colab allineato al motore e al verificatore (`tools/sync_notebook.py --check`).
- CircleCI, primo `run-ci` su f1e7838 (09/12): 97 PASS, 1 FAIL (`test_curva100.py`, minimi 0%). Causa (BUG-351): 4 thread
  del motore su 2 CPU; il primo orario completo non arrivava in 120 s e restava l'orario «con mancanze». Riprodotto qui su
  2 CPU con il motore precedente: 3 esecuzioni su 3 PARZIALE (minimi 84–88%). Correzione: il motore limita i thread alle
  CPU disponibili (anche con quota del contenitore). Dopo: 6 esecuzioni su 6 COMPLETO, minimi 100%, copertura obiettivo
  80–88%, primo orario completo ~45 s. La soglia del test resta ≥ 50%; il test ora verifica anche i thread usati.
- CircleCI, secondo `run-ci` su 529ff68: 95 PASS, 3 FAIL (`test_curva100` minimi 0,3%, `test_equita96` 24 h su 40 con
  A_CON_MANCANZE, `test_browser86` attesa di 20 s superata). Causa dei primi due: l'executor Docker di CircleCI mostra le CPU
  dell'host (nproc) e non espone la quota, quindi il limite di BUG-351 non scattava (4 thread su 2 CPU). Correzione: limite
  dichiarato `GOPV_SOLVER_MAX_THREADS=2` nella configurazione e letto dal motore; dopo, su 2 CPU, entrambi PASS (minimi 100%).
  `test_browser86`: attesa dell'import annuale portata a 60 s (è un'attesa dell'interfaccia, non una soglia di qualità).
- CircleCI, terzo `run-ci` su d8f93ae: limite attivo (2 thread su 2 CPU, cpu.max visibile), ma 3 FAIL di prestazione:
  `test_curva100` (minimi 0,3%, PARZIALE), `test_copertura180` (quota 80%: CALZATURE 0%), `test_equita96` (24 h su 40).
  Causa misurata: CPU di CircleCI medium ~2,4 volte più lenta (stesso esito qui su CPU rallentata, anche con il motore di
  inizio ciclo). Decisione di Marco: questi 3 test in uno step separato non bloccante (soglie invariate); velocità del motore
  su Colab con Ravenna = primo punto del collaudo (PIANO_UNICO §4).
- Conferma finale: nuovo `run-ci`; installer se il resto della suite passa.
- Non verificato qui: compilazione e prova Windows (solo CircleCI); `circleci config validate` (CLI non installabile:
  validato con lo schema ufficiale).
