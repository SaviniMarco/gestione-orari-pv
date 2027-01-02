# PROJECT_STATUS.md

**Aggiornato:** 2026-12-31 · **Versione in sviluppo:** 99.7.1 (`desktop/app/version.js`, motore v99.7 e notebook NB-99.7 invariati) · **Ultimo installer consegnato:** 99.7.1 (31/12, run GitHub 52960271841, 243 PASS 0 FAIL, prova Windows superata) · **Linea attiva:** `desktop/`

**99.8.0, prima i minimi fissi (02/01, D-451):** motore v99.8 / NB-99.8 sul branch, installer da autorizzare. Misure in DECISIONS e CHANGELOG.

**99.7.1, tabella unica dei reparti (31/12, D-450, ok di Marco 11:14):** stessa tabella in «Reparti» e «Ore e copertura»; `tests/test_tabella452.js` prova su 20.000 modifiche a caso che cambia solo la riga toccata. Installer consegnato il 31/12 (ok di Marco).

**99.7.1 (31/12, Marco «io voglio editare le fasce orarie da qui»):** inizio, fine, «+ fascia» e «✕» nella tabella di «Ore e copertura», solo per la settimana aperta (`presidio_v95.settimane`). Prove dei file toccati: 17 verdi su 17; suite completa non ripetuta (gira prima dell'installer). `tests/durate.json` aggiornato con i tempi veri di GitHub.

**Misure 99.7.0 (file vero 11–17/1, 25 minuti, da griglia vuota, 2 processori; una corsa per caso, tra due corse uguali il risultato può variare di qualche ora):**

| Caso | Motore | Ore mancanti | Sabato (servono 195) | Ore con un reparto di sala vuoto (somma dei 4) | Un reparto con 5+ e un altro con 0–1 | Turni con pausa | Riposi attaccati | Domeniche | Cambi di reparto |
|---|---|---|---|---|---|---|---|---|---|
| Minimi come arrivano dal file | v99.6 (minimi spenti) | 5,2 | 203 | 73 | 16 h | 77 | 7/15 | 24 | 0 |
| Gli stessi, riaccesi «se possibile» | v99.7 | **0,8** | 208 | **31** | **0** | 72 | 7/15 | 23 | 31 (massimo 1 al giorno) |
| Minimo 1 fisso nei 4 reparti di sala | v99.6 | 39,2 | 189 | 0 | 2,75 h | 60 | 5/15 | 24 | 12 |
| Lo stesso | v99.7 | **6,0** | 198 | 0 | **0,25 h** | 72 | 6/15 | 22 | 11 |

Strade scartate, stesso file: «vorrei» dentro la ricerca 73–90 ore mancanti; minimi «se possibile» tra gli obblighi 80. Se tutti i minimi scritti nel file fossero fissi, minimi e curva chiederebbero 976 ore su 945: 31 mancherebbero di sicuro (dimostrato, ora lo dice «Ore e copertura»). Negozio inventato di 10 persone, sotto organico: con i minimi «se possibile» le ore con un reparto vuoto salgono da 15,5 a 22 e quelle mancanti alla curva scendono da 65,75 a 64,25; chi vuole il reparto sempre coperto mette il minimo fisso o in percentuale.

**Installer 99.7.0:** autorizzato da Marco il 29/12, run GitHub 52537789471 (commit 7b4139d) verde, 242 PASS, 0 FAIL, prova di installazione su Windows superata. In attesa della prova di Marco su Ravenna 11–17/1 con NB-99.7. La parte 2/3 è durata 54 minuti su un limite di 60: ribilanciare `tests/durate.json` prima del prossimo installer.

**Suite 99.7.0 (29/12, a gruppi, container 4 CPU):** calcolo, dati e schermate 199 su 199; motore 49 su 49 (alcune prove del motore girate prima delle ultime due modifiche, che agiscono solo con i «vorrei» nel file; ripetute dopo: quote448, cambi424, peso396, regole2312, reparti395). Rosse in parallelo e verdi da sole: `test_peso396_motore` (verde dopo l'ultima modifica alla divisione), `test_regole2312_motore` (fermata a 500 s, verde in 530 s), `test_salvataggio300_ui` (proposta di ripristino alla riapertura, intermittente già nota dalla 99.5.0; verde 2 su 2 da sola). Nessuna soglia cambiata.

**Misure 99.6.0 (file vero 11–17/1, 25 minuti, da griglia vuota, 2 processori):** con gli obiettivi del file e i minimi come nel file, ore mancanti 38 (calcolo di Marco) → 6,8 (motore prima di D-446) → **0**, sabato 17–18 da 18 a 25 persone, turni con pausa 46 → 64. Con minimo 1 in ogni reparto di sala 35,5 → **7,8** ore mancanti, nessun reparto vuoto, 69 turni con pausa. Con le ore del giorno a budget (D-447, obiettivi ricostruiti fuori dal programma dai dati del file): minimi del file 5,2 ore mancanti, sabato 17–18 27 persone su 30, 77 turni con pausa; minimo 1 per reparto 39,2 ore mancanti (calcolo fatto con altre prove in corso), 27,5 ripartendo dall'orario trovato con altri 15 minuti: non è dimostrato che si possa arrivare a zero. Limite dimostrato dal motore (con i minimi del file, obiettivi del file): valore raggiunto al 99,97%.

**Installer 99.6.0:** run GitHub 52477272630 (commit 7ad1a3d) verde il 29/12, 238 PASS, 0 FAIL, prova di installazione su Windows superata. In attesa della prova di Marco su Ravenna 11–17/1.

**Suite 99.6.0 (28/12, a gruppi, container 4 CPU):** calcolo e dati 126/126; schermate 73/73 (test_settimane95_ui rosso due volte a computer carico, verde due volte da solo: il test scrive uno stato che il server rifiuta e il nuovo tentativo di salvataggio può coprire il pulsante); motore 47/48 sulla versione finale (test_equita96 a 300 secondi, test_regole2312_motore da solo con più tempo). Rosso intermittente test_curva100.py (primo orario entro 60–120 secondi su 33 persone): a confronto diretto il motore della 99.5.0 è rosso negli stessi casi, quindi non è un peggioramento

**Suite 99.5.0 (28/12, a gruppi, container 4 CPU):** 124 prove di calcolo e dati, 71 d'interfaccia e 12 del motore che leggono codice del programma: verdi. Le altre 33 del motore non ripetute (motore identico alla 99.4.0). Adeguate `test_browser85` e `test_viste_classiche160` (che divideva il contratto per 7): una giornata di ferie vale la quota del contratto (8 h), non le 7,5 h scritte nel modulo, come già nelle ore dovute. `test_salvataggio300_ui` rossa una volta in parallelo (domanda di ripristino all'avvio), verde 3 su 3 da sola: intermittente, non collegata alle modifiche.

**Suite completa 99.4.0 (27/12, a gruppi, container 4 CPU):** 236 file, 235 verdi. Adeguate 3 prove (il negozio sintetico ora ha una mancanza vera in più; numeri di versione); `test_v78` rossa in parallelo per una porta occupata da un'altra prova, verde 3 su 3 da sola. Resta ROSSA `test_equita96` (chi ha lavorato 10 domeniche su 10 deve riposare): a 120 s non sempre, a 300 s rispettata 2 su 2; a quei tempi la parte nuova del motore non si attiva, soglia e tempo della prova non toccati. Le 70 prove d'interfaccia sono state eseguite prima del cambio di motore; ripetute dopo quelle che lo usano o ne leggono la versione (`ev_ciclo_colab_ui`, `rs_anomalie_ui`, `calcoli96_ui`). Installer 99.4.0 VERDE 28/12 (run 52257597535, commit 93be50e, 229 PASS 0 FAIL, prova Windows superata).

**Suite completa 99.3.0 (26/12, due metà in parallelo, container 4 CPU; motore invariato rispetto alla 99.2.0):** 233 file. 8 rossi al primo giro: 4 prove da adeguare (nome di un pulsante, controllo d'identità tolto da index.html e ora letto da calcoli96.js), corrette e verdi; 3 prove del motore legate al tempo (`curva100`, `stabilita91`, `giro2412_motore`), verdi ripetute da sole; `test_equita96` resta ROSSA sulle preferenze di riposo (2 volte su 2 qui, verde sulla 99.2.0 con lo stesso motore). Causa misurata: a 80 s il livello «equità» non si chiude (preferenza violata in 2 semi su 3), a 200 s si chiude sempre (3 semi su 3, preferenze rispettate). Soglia e tempo della prova non toccati. La conferma d'importazione ora riapre l'importazione anche dal percorso unico.

**Suite completa 99.2.0 (26/12, container 4 CPU, in più riprese per un riavvio del container):** 232 file, tutti verdi all'ultimo giro. Rossi al primo giro: quasi tutti per attese da aggiornare (ore in h:mm, numero di versione, regola nuova nella matrice, tempo massimo dello script); un difetto vero corretto in Pianificazione (indicatori su due righe). Cambi di reparto, prove sintetiche con massimo 1: 33 persone 168 → 5, 25 persone 174 → 4, 10 persone 11 → 3; reparti coperti 100%, curva invariata.

**Suite completa 99.1.0 (24/12, due metà, container 4 CPU):** 230 test, 227 verdi al primo giro. `test_giro2412_motore` (nuovo) misurava male il Money Time: ora legge i valori finali dal motore, verde. `test_spezzati344` verde ripetuto (D-323, intermittente). `test_equita96` rosso sulle preferenze di riposo, rosso anche col motore v99.0 in 2 prove su 2 (una sulla stessa verifica, una sulla domenica di chi ne ha già lavorate 10): non è una regressione, ma il motore non garantisce quelle due preferenze a tempo breve; da guardare a parte. Dopo il giro è cambiato solo il rapporto del motore (valori D-419): ripetuti 8 test del motore, tutti verdi.

**Suite completa 99.0.0 (23/12, a gruppi, container 4 CPU):** 228 test eseguiti. 6 rossi iniziali per aspettative o dati di prova superati dal nuovo comportamento, adeguati e rieseguiti verdi (nessuna soglia cambiata); `test_cr_import_attivita_motore_ui` rosso nel gruppo e verde da solo (tempo di calcolo); `test_spezzati344` intermittente (equità degli spezzati: 2 verdi e 2 rossi sul motore v99.0, 1 e 1 sul v98.9), già tra le prove di prestazione (D-323).

## Revisione UX/UI — consegna A+B (15/12/2026, PR #26, in revisione)
Anomalie 3.1–3.4 e UX-A corrette con test (falliscono su 265d933), 3.5 riverificata; menu per aree, 4 fasi, stati senza
lettere, Home «scrivania», Pianificazione compatta; prova grafica 80/80. Report `docs/AUDIT_UX_UI.md`, mappa
`docs/MAPPA_FUNZIONALITA.md`. STOP: Marco valuta le anteprime prima dei blocchi C–F. Nessun merge, run-ci o installer.

## 98.6.0 — audit «coerenza simultanea» (14/12/2026, branch `claude/coerenza-simultanea`, PR senza merge)
Una persona conta per una sola richiesta per quarto d'ora (presidio, reparti, cassa, attività, chiavi) nella simulazione
ferie, in Prepara la settimana e nelle sostituzioni (CS-01…CS-05); copertura del direttore con assenza successiva (CS-06) e
importazione che perdeva la copertura forzata (CS-07). Motore e notebook invariati. Report: `docs/AUDIT_COERENZA_SIMULTANEA.md`.
PR #27 unita nel branch della PR #26 (14/12, avanzamento rapido, stesso commit 4bde1cc); run-ci 4bde1cc VERDE (test-1/2/3, prestazioni, windows-installer). D-320 confermata. Da riprendere: collaudo; nessun merge su main.

## 98.5.0 — audit coerenza delle risorse del 14/12 (14/12/2026, PR #26)
Corrette le 5 anomalie dell'audit (CR-01…CR-05) e 9 trovate durante il lavoro (CR-06…CR-14, tre dal percorso Store Manager
in 23 passi). Un solo modello della disponibilità (`desktop/app/disponibilita100.js`) per simulazione ferie, controllo finale,
controllo preventivo, bilancio e sostituti. Motore e notebook invariati. Report e differenze residue:
`docs/AUDIT_COERENZA_RISORSE.md`. Da riprendere: run-ci (Marco) per l'installer, collaudo su Windows e Colab reale.

## 98.4.0 — audit indipendente del 13/12 (13/12/2026, PR #26)
Corrette le 5 anomalie dell'audit (AU-01…AU-05) e 4 trovate durante la verifica (AU-06…AU-09); scenari A–U e presidio
commerciale verificati con conti indipendenti. Report: `docs/AUDIT_1312.md`. Da riprendere: conferma di D-307 (ore dovute di
chi entra/esce a metà settimana), run-ci (Marco) per l'installer, collaudo.

## 98.3.0 — blocchi D–H del piano evoluzione (12/12/2026, PR #26)
EV-18…EV-21, EV-23…EV-32 (`docs/PIANO_EVOLUZIONE_INTELLIGENTE.md`, guida `docs/GUIDA_DIRETTORE.md`). Motore e notebook invariati.
Suite locale 137/137 PASS. Resoconto in 16 punti `docs/CONSEGNA_98.md`. CircleCI: suite bloccante in tre job paralleli (limite 1 ora del piano gratuito).
Da riprendere: run-ci (Marco) per l'installer, collaudo su Windows e Colab reale.

## 98.2.0 — matrice temporale delle attività (12/12/2026, PR #26, blocco B2)
EV-33…EV-40 del piano `docs/PIANO_EVOLUZIONE_INTELLIGENTE.md`: matrice per fasce, editor stile Excel, fasce fuori orario e continuità nel
motore Colab, esito parziale con attività obbligatoria scoperta, attività abilitate nella scheda dipendente, Excel «Attività fasce».
Da riprendere: log del run-ci 98.1.0 fallito (Marco), nuovo run-ci, collaudo; poi blocchi D–H.

## 98.1.0 — attività operative e controllo preventivo (12/12/2026, PR #26, installer intermedio)
Blocchi A–C del piano `docs/PIANO_EVOLUZIONE_INTELLIGENTE.md` (EV-01…EV-17, EV-22). Da riprendere: run-ci (Marco) per
l'installer intermedio, collaudo su Windows e Colab reale; poi blocchi D–H e installer finale.

## 98.0.0 — consolidamento release candidate (12/12/2026, branch `claude/consolidamento-rc`, PR verso `claude/project-thread-z54xd1`)
Nessuna funzione nuova. Corrette le 5 anomalie dell'audit (RC-01…RC-05) e quelle trovate durante il lavoro (RC-06…RC-09,
M-03…M-08); matrice delle regole; ciclo completo con motore reale. Report: `docs/CONSOLIDAMENTO_RC.md`. Da riprendere:
run-ci (Marco) per l'installer, collaudo su Windows con copia del DB e su Colab reale; M-09/M-10 (T-284) da decidere.

## 97.0.0 — revisione interfaccia UX-01…UX-21 (10/12/2026, branch `claude/project-thread-z54xd1`, PR #26)
Tutte le 21 proposte approvate da Marco sono fatte (commit 5efdd61…f185917 e successivi). Suite completa in sandbox con i soli test di prestazione esclusi (step non bloccante in CircleCI). Da riprendere: un solo run-ci (Marco) per l'installer, collaudo di Marco su Windows con copia del DB. Non provato su Windows/Edge né su Colab reale.


## Catena di branch (PR impilate, nessuna unita)
`main` ← PR #1 `desktop/windows-setup-layout-88` (88.1) ← PR #3 `claude/fase1-consolidamento` ← PR #4 `claude/fase2-calcoli-dati`
← PR #5 `claude/concept-ui` ← PR #6 `claude/nuova-interfaccia` ← PR #7 `claude/fase6-revisione-completa` (90.0.0)
← PR Fase 7 `claude/fase7-completamento` (91.0.0).
Il branch più avanzato contiene tutto il lavoro precedente.

## Copertura per reparto in Pianificazione turni (T-280, branch `claude/project-thread-lexp78`, PR verso il branch della PR #18)
Secondo collaudo Ravenna, punti 2–6: presidio generale/per reparto, matrice giorno a 15 min, dettaglio reparto, spostamento per fascia, matrice settimanale, filtri, reparto effettivo per fascia (D-280, D-281, BUG-280, BUG-281). Verificato con dati sintetici (`test_reparti280.js`, `test_reparti280_ui.js`). Da riprendere: collaudo di Marco su copia DB (T-281), riallineamento con la PR #24 se unita prima (conflitto atteso solo nelle righe `<script>` di `index.html`). Non provato su Windows né sul risultato Colab reale.
## Colab senza cercare i file (T-200, branch `claude/project-thread-acxycu`, PR verso il branch della PR #18)
Cartella unica Colab (notebook + file della settimana), percorsi copiabili, «Mostra il file», ultimo ZIP dei Download importabile con un clic, area di trascinamento nel programma e nel notebook NB-96.2 (include anche il motore v96.1) (D-200…D-203). Da riprendere: prova di Marco su Windows/Edge e Colab reale (il riquadro del notebook è provato solo in Chromium e con Colab simulato).

## Copertura dei reparti e menu (T-180, T-182, branch `claude/project-thread-xropop`, unito nella PR #18)
Elimina reparto con persone (BUG-180, D-181), «Le ore bastano per i minimi?» e copertura ridotta accettata per reparto (D-180, motore v96.1, notebook NB-96.1), menu ripulito e inventario `docs/MENU_E_SCHERMATE_VECCHIE.md`. Verificato con dati sintetici (`test_copertura180.py`, `test_reparti180_ui.js`). Da riprendere: collaudo di Marco (T-181) e decisioni sui punti A–H dell'inventario. Non provato su Colab reale né Windows.

## Collaudo reale 95.0.0 — import risultati e Colab (T-120, impilata sulla PR #18)
Registro dei calcoli (`app/calcoli96.js`), recupero dei calcoli 95.0.0, ZIP diretto, import atomico, storico con stati, monitoraggio e arresto nel motore (`_V96`), notebook NB-96.0. Da riprendere: prova su Colab reale e sullo ZIP di Ravenna (copia del database), poi unione nella PR #18.

## v96 — curva ingressi, obiettivi e Money Time (T-100, PR verso il branch della PR #18)
Branch `claude/project-thread-5m1uqf`. Obiettivi per fascia dalla curva senza budget, automatici/manuali, grafici 4 modalità, confronto prima/dopo, Money Time unico, indicatori «Non disponibile», motore v96.0 con pesi invariati (`docs/CURVA_V96.md`). Da riprendere: collaudo di Marco sulla copia del database (T-101), poi integrazione nella versione unica di collaudo. Non provato su Colab reale né Windows.

## Equità v96 — punti 14, 17–24, 38 (PR #21, impilata sulla #18)
Pianificato distinto dal presidio («Chi pianifica»: Colab / a mano / non disponibile), equità weekend proporzionale, tipologie settimanali, preferenze riposo, storico e report equità, livello «equità» nel motore (D-140…D-147, T-140…T-142). Simulazioni vecchio/nuovo motore in `docs/EQUITA_V96.md` §7: miglioramento misurabile ma non uniforme. Da riprendere: revisione di Marco, taratura T-142 su copia DB in locale; attenzione a chi era «escluso dal presidio» nei DB esistenti (ora riceve l'orario: va messo «A mano» se scrive i turni da sé).

## Fase 12 — presidi per reparto (PR #16, impilata su #13)
Schermata Reparti a elenco + pannello con fasce (minimo/desiderato, feriali/sabato/domenica/festivi), migrazione automatica, motore v95.0, festività corrette (D-68, T-67). Da riprendere: collaudo di Marco con copia del database (T-68), in particolare la migrazione dei reparti reali e l'effetto della rimozione di «Righe = target».

## Revisione dopo il collaudo reale v95 (Ravenna) — interfaccia unica (branch `claude/project-thread-k85vka`, base PR #18)
- **Viste classiche rimosse** (T-160, D-160): inventario in `docs/VISTE_CLASSICHE.md`; le funzioni che c'erano solo lì sono nella nuova interfaccia. Il contenuto storico resta nel DOM nascosto (stampe/export): rimozione progressiva in T-41b.
- **Impostazioni del negozio** (T-161, D-161): Regole › Negozio con dati del negozio e ore del tempo pieno (con conferma e spiegazione).
- **PR #9 recuperata in parte** (T-162): menu contestuali, Colab con tutti i problemi, disinstallazione separata. Non ripresi: modifiche a Verifica e pubblica e alla tabella per fascia (superate dalle fasi A–G e in carico al lavoro sulla curva).
- Test nuovo `test_viste_classiche160.js`; `test_browser85.js`, `test_c4_b6_ui.js`, `test_fase7.js`, `test_shell89.js`, `test_multinegozio832.js` aggiornati alla nuova interfaccia. Esito suite: `TEST_REPORT.md`.
- Residui dei punti 15, 16, 25–29, 31, 32, 36, 40 della revisione: vedi `TASKS.md` (T-163…).

## Completato e verificato (test eseguiti in questa sessione, Linux)
- Fase 1 (A1–A3): 35/35 test.
- Fase 2 (B1, B2, B4–B7, C1, C2, C4, C5, C7): suite completa 37/37 (`TEST_REPORT.md`).
- Fase 4: tre concept navigabili in `desktop/concepts/` (dati sintetici), valutazione e scelta in `docs/CONCEPT_UI.md` (concept A). PR #5.
- Fase 5: shell per aree, Home 89, design system, C3, BUG-004/005/006 (`claude/nuova-interfaccia`). Screenshot prima/dopo in `docs/screenshots/fase5/`.
- **Fase 6 (90.0.0, `claude/fase6-revisione-completa`)**: tutte le sezioni ridisegnate con lo stesso design system (livello UI 90, `app/ui90-*.js`):
  griglia settimanale a modifica rapida, vista giorno con presidi e copertura per fascia, Produttività a schede, anagrafica a elenco+scheda,
  ferie/assenze in matrice mensile, regole/reparti/vincoli in 4 schede, Colab in 3 passi, Verifica e pubblica, Report e storico.
  Suite completa **41 PASS, 0 FAIL, 0 SKIP** (2 test nuovi: `test_ui90.js`, `test_ui90_model.js`). Confronto misurato in `TEST_REPORT.md`,
  screenshot in `docs/screenshots/fase6/{prima,dopo}`.

- **Fase 7 (91.0.0, `claude/fase7-completamento`)**: Produttività completa nella nuova pagina (stima FTE, confronto per fascia con grafico e incolla da Excel, obiettivi giornalieri), orari di apertura e presidio minimo in un solo punto con migrazione dei database esistenti, obiettivo per fascia identico in Produttività / vista giorno / controllo / Colab, barra superiore unica senza doppioni, Regole e presidi come elenco di argomenti. Corrette BUG-007, 010, 011, 012, 013.
  Suite completa **42 PASS, 0 FAIL, 0 SKIP** (nuovo `test_fase7.js`: migrazione, coerenza fascia per fascia con il file Colab generato, barra, verifica di 24 viste / 479 pulsanti / 320 campi). Dettagli in `TEST_REPORT.md`.
  CI della PR #8 su `c1d72a9`: Desktop Test verde (42 PASS) e smoke Windows verde (installazione, aggiornamento con motore aperto, backup creato, database e backup conservati dopo la disinstallazione). Installer 91.0.0: artefatto `Gestione-Orari-PV-Windows` del run https://github.com/SaviniMarco/gestione-orari-pv/actions/runs/47550930520. In attesa del collaudo dell'utente; nessun merge.

- **Fase 8 (motore Colab v91, `claude/fase8-motore-colab`)**: obiettivi gerarchici, diagnostica di capacità con motivo in chiaro, ripartenza dall'orario con mancanze, B con mancanze, Money Time esportato, continuità di reparto, BUG-014/015/016, mappa regole (`docs/MOTORE_V91_REGOLE.md`).
  **T-50 e pilota (2026-12-06, commit `0b555b7`)**: riposi minimi FT/PT, turni preferiti/stabilità, peso reparto abituale, passo straordinario e riposi consecutivi preferiti applicati; opzioni di strategia non implementate dichiarate nell'output; build `v91.1_PILOTA` con opzione `CONFRONTO_PILOTA` (manuale contro v91 da zero, ZIP non importabile), istruzioni `docs/PILOTA_FORLI.md`. Suite **45 PASS, 0 FAIL, 0 SKIP** in sandbox (nuovi `test_regole91.py`, `test_pilota91.py`).
  **Diagnosi «perché e dove correggere» (T-52, D-43)**: dopo ogni calcolo il notebook stampa e salva `problemi_e_correzioni.md` con dove, perché e pagina/campo da correggere; test `test_diagnosi91.py`; test riposi FT/PT stabilizzati su org10. Esito suite: vedi `TEST_REPORT.md`.
  Benchmark sintetici 7/10/15/25/40 contro il motore originale: v91 migliore su 7, 15, 25, 40 e sui casi impossibili, equivalente su 10 (`docs/BENCHMARK_FASE8.md`). Suite **43 PASS, 0 FAIL, 0 SKIP** in sandbox. Interfaccia non modificata (PR #9 dell'altro agente non toccata).

- **Fase 9 (`claude/fase9-fattibilita-coperture`, base `claude/fase8-motore-colab`)**: controllo di fattibilità nel programma prima di Colab, prima generale (tutti presenti) poi della settimana (ferie, malattie, permessi, indisponibilità), con ore condivise tra reparti senza doppi conteggi (D-45, D-46); «Risolvi scopertura» con tre azioni: assegna copertura (anche direttore/fuori presidio), modifica richiesta o turno, minimo della fascia solo per la settimana (D-47); motore, verificatore e «Verifica e pubblica» riconoscono la copertura forzata; corretto il controllo preliminare del motore che la ignorava (D-48). Test nuovi: `test_fattibilita92.py`, `test_coperture92.py` (direttore in cassa SAB 17-19: scopertura sparita, turno 14-20 invariato, motore A_COMPLETA con il direttore in cassa 17-19, verificatore e «Verifica e pubblica» senza mancanze), `test_coperture92_ui.js` (finestra reale nel browser). Solo dati sintetici; non provato su Colab reale né sul PC di Marco (T-56).
- **Fase 10 (`claude/fase10-esiti-manuali`, base `claude/fase9-fattibilita-coperture`)**: esito esplicito del calcolo (COMPLETO / PARZIALE / NESSUNA_PROPOSTA / IMPOSSIBILE / ERRORE_TECNICO) nel motore v93.0 e nel notebook; un risultato senza orario non modifica l'orario presente (verificato anche dopo la riapertura del programma); niente più griglia d'emergenza vuota; «R» = riposo deciso; turni manuali nei contatori settimanali e controllati prima di Colab con persona, giorno, fascia e regola; obiettivi commerciali separati dai minimi; storico per anno di riferimento con definizione unica di apertura/chiusura/spezzato (D-49…D-54). Suite 51 PASS + `test_regole91.py` PASS da solo (variabilità preesistente, vedi `TEST_REPORT.md`). Benchmark org10 a 10-15 s: griglie vuote 5/10 → 0/10. Non toccati i file della PR #9; pesi dell'equità invariati. Non verificato su Colab reale (T-58).

- **Fase 11 (`claude/fase11-prepara-settimana`, base `claude/fase10-esiti-manuali`)**: schermata «Prepara la settimana» (Home e percorso Colab) con esiti a quattro livelli, «Risolvi» con prima/dopo e conseguenze, presa d'atto, minimo della fascia, proposte di domeniche e sabati liberi (preferenza o «R»); motore v94.0 (fino al 60% del tempo all'orario completo con tempi brevi; controllo preliminare corretto per i turni bloccati); «Verifica e pubblica» accetta la copertura solo se decisa; export subito dopo l'apertura corretto (D-55…D-62). Prova decisiva automatizzata end-to-end con dati sintetici (`test_prepara94_ui.js`). Suite 54 PASS + `test_regole91.py` PASS da solo. Limite: la preferenza di riposo con il peso attuale può non essere rispettata (T-63). Non verificato su Windows/Edge e Colab reale (T-62). Aggiunti i commit di Marco: cassa solo con abilitazione (D-63) e massimo 2 domeniche di riposo nel mese, vincolo rigido nel motore (D-64); casi limite della domenica obbligatoria corretti (D-65, T-64 chiuso); suite completa 57 PASS, 0 FAIL. Pronta per il collaudo T-62.

- **Collaudo 91.0.0, punti 3 e 4 (`claude/project-thread-r3f45z`, base `claude/fase11-prepara-settimana`)**: causa del blocco «formato non valido (e2=…, u2=…)» trovata e corretta (BUG-017, D-67): controllo unico dei turni A/B/C (`turni95.js`), «Normalizza automaticamente» con registro prima/dopo, errori di «Prepara la settimana» raggruppati con spiegazione, «Correggi» e ricontrollo automatico. Riprodotto e verificato solo con dati sintetici: non provato sulla copia del database di Forlì (T-66). Suite completa 59 PASS, 0 FAIL, 0 SKIP (Linux).
- **Fase 12, settimane e stati (`claude/project-thread-oj7tj0`, base `claude/fase11-prepara-settimana`, T-69)**: selettore delle settimane (corrente, prossima, prima da pianificare, calendario, numero ISO, elenco con fase), fasi A–G in barra/Home/Verifica e pubblica, criticità per tipo con «Correggi», settimana vuota senza criticità bloccanti mostrate (controlli «in attesa»), blocco di Valida/Pubblica invariato (D-70…D-72). Test nuovi `test_settimane95.js`, `test_settimane95_ui.js`. Suite completa 59 PASS, 0 FAIL, 0 SKIP (sandbox Linux). Non verificato su Windows/Edge.

## Verificato in CI (GitHub Actions)
- Suite completa su Ubuntu: 39/39 su PR #6. Per la PR della Fase 6 vedere l'esito del workflow sulla PR (non ancora riportato qui).
- Setup Inno su runner Windows: installazione, rimozione del canale ZIP, aggiornamento con il motore aperto, dati conservati dopo la disinstallazione. Artifact `Gestione-Orari-PV-Windows` (vedi `TEST_REPORT.md`).

## Non verificato
- PC Windows aziendale reale: Edge in modalità app, SmartScreen, criteri di gruppo, aggiornamento da un'installazione 88.1 esistente con dati veri (T-07).
- Esecuzione su Google Colab reale. Il notebook è eseguito localmente con OR-Tools 9.15.6755; upload e download sono simulati (T-08).

## Residui (non fatti, dichiarati)
- **Viste classiche**: rimosse (T-160). Resta il contenuto storico nascosto nel DOM (T-41b).
- Nella **vista classica** della Produttività il campo «Presidio min» è ora solo lettura (minimo unico); il campo «presidio minimo» delle regole semplificate classiche scrive ancora solo `rules_v61` (BUG-008, solo vista classica).
- **Report e storico / Note / Riepilogo stampabile**: intestazione nuova, contenuto esistente restilizzato.
- **Smoke test Windows esteso** (backup conservati dopo la disinstallazione): scritto ma eseguibile solo sul runner Windows di GitHub; esito nella PR.

## Da dove riprendere (in ordine)
000. **Fase 11**: revisione della PR della fase 11; collaudo T-62 (checklist `docs/AUDIT_EQUITA_ROTAZIONI.md` §26); decisione T-63 sul peso della preferenza di riposo.
00. **Fase 9**: revisione della PR della Fase 9 (base PR #10); collaudo T-56: nel programma «Verifica dati e regole» su una settimana reale con ferie, prova di «Risolvi scopertura» e un calcolo su Colab con una copertura del direttore. Limite noto: il controllo trova solo impossibilità certe (condizioni necessarie); combinazioni come turni fissi a modello + cassa tutto il giorno restano spiegate solo dalla diagnosi dopo il calcolo.
0. **Fase 8**: prova pilota di Marco a Forlì su Colab reale seguendo `docs/PILOTA_FORLI.md` (T-51; prima decidere i riposi minimi tempo pieno se ci sono contratti su 6 giorni); con i numeri decidere l'unione della PR #10. Poi PR #9 ribasata con D-18 ripristinata e selettore «Tipo di calcolo» corretto (T-49). Niente nuovi benchmark sintetici prima del pilota.
1. **Collaudo di Marco** sul PC Windows con l'installer 91.0.0 (artifact *Desktop Windows* della PR Fase 7): Produttività (quattro schede), orari e minimo in Regole, barra superiore, un database reale della 89/90 (verificare la proposta di eccezioni orari) (T-46, T-07); un calcolo reale su Colab (T-08).
2. Dopo il collaudo: **T-41** rimuovere viste classiche e renderer legacy nascosti, con `test_ui90.js` e `test_fase7.js` come rete.
3. **B3**: estrazione di `v63BuildMaster` / `_v62PrepareExportData` (T-05); rimozione delle attese fisse nei test (T-12); T-09 soglie prestazioni.
Le PR sono impilate: #1 → #3 → #4 → #5 → #6 → #7 → Fase 7. Nessuna è stata unita.
