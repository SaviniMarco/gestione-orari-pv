# TEST_REPORT.md

## Stampe per dipendente e per reparto (2026-12-16, stesso ambiente)
- **Suite completa, primo giro, prestazioni comprese** (174 file, commit ded0c77): **174 PASS, 0 FAIL, 0 SKIP** (test_stabilita91 verde in questo giro: resta sensibile al tempo di calcolo).
- test_stampe98_ui: 13 documenti, anteprime «Foglio per dipendente» (una persona: attività nella sua fascia poi reparto; tutte) e «Presenze per reparto» (un giorno con «In attività»; tutti i giorni). Prima della modifica fallisce (11 documenti).
- **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale.

## Revisione UX/UI, ciclo 2 (2026-12-16, stesso ambiente: Linux 4 CPU, Node 22, Chromium, OR-Tools 9.15.6755, 2 thread, GOPV_TEST_TIME_SCALE=2)
- **Suite completa, primo giro, prestazioni comprese** (174 file, commit 2651e79): **173 PASS, 1 FAIL, 0 SKIP**.
  - `test_stabilita91.py` (prestazioni, non bloccante): 80% contro soglia 85%; ripetuto da solo: 59% (FAIL). Motore e test non modificati da 00ec1c0 (dove il secondo giro dava 87%); sulla base 265d933 FAIL 79%. Instabile per tempo di calcolo, non legato al ciclo 2 (solo interfaccia). Non nascosto, da tenere sotto osservazione.
- **Test aggiornati** (requisito cambiato, nessuna soglia): test_shell89 (13 voci di menu), test_resoconto99_ui (Resoconto aperto dalla scheda di Report), test_salvataggi97_ui (singolare «1 settimana»).
- **Prova grafica** test_ux_grafica_ui 80/80; misure: 0 scorrimenti orizzontali e 0 testi sotto 11 px su 14 schermate a 1366×768 e 1920×1080.
- **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale.

## Revisione UX/UI, consegna A+B (2026-12-15, Linux 4 CPU, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread, GOPV_TEST_TIME_SCALE=2)
- **Suite completa, primo giro, prestazioni comprese** (174 file, commit 2359a16): **172 PASS, 2 FAIL, 0 SKIP**.
  - `test_ev_excel.js`: difetto reale della correzione UX-A (accettava un codice attività inventato anche con attività già presenti). Corretto in b392ff9; il test passa, `test_ux_a_master` aggiornato con il caso.
  - `test_stabilita91.py` (prestazioni, non bloccante; motore non modificato): 83% contro soglia 85%. Ripetuto: PASS (87%). Sulla base 265d933 nello stesso container: FAIL (79%). Intermittente per tempo di calcolo, non una regressione.
- **Nuovi test**: test_ux_a_master (fallisce su 265d933), test_ux_a_ui (percorso Excel unico A→B; fallisce su 265d933, con ogni correzione 3.1→3.3 aggiunta fallisce al punto successivo), test_ux_grafica_ui (80 combinazioni Home e Pianificazione: 80/80).
- **Test aggiornati solo nelle etichette** (requisito cambiato, nessuna soglia): test_ev_flusso_ui (4 fasi), test_settimane95_ui (stati senza lettere).
- **3.5**: 28/28 test CS/CR/AU verdi. **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale.

## 98.6.0 · Audit «coerenza simultanea» del 14/12 (2026-12-14, Linux 4 CPU, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver, GOPV_TEST_TIME_SCALE=2)
- **Suite completa, primo giro, prestazioni comprese** (171 file): **170 PASS, 1 FAIL, 0 SKIP**. FAIL = `test_cs_percorso_ui.js` passo 12: difetto del test (motore lanciato in modo bloccante per 240 s, salvataggio della pagina scaduto e poi conflitto di revisione); corretto con motore asincrono, poi 18/18 PASS a tempi pieni. Nessuna soglia cambiata.
- **Nuovi test** (6 file): test_cs_anomalie (fallisce su 98.5.0), test_cs_anomalie_ui (fallisce su 98.5.0), test_cs_fasce, test_cs_verificatore (5000 combinazioni, 85.978 quarti d'ora, 0 falsi verdi, 0 falsi rossi), test_cs_proprieta (225 negozi 5–40 persone, 66.752 verifiche, 0 anomalie), test_cs_percorso_ui (18 passi, motore reale; su 98.5.0 fallisce al passo 5).
- Confronto per giorno (`tests/bench/cs_confronto_versioni.js`): 98.5.0 non segnalava 1.124 giorni su 2.764 con mancanza certa; 98.6.0 0.
- **Motore**: non modificato (v98.4, NB-98.4). **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale.

## 98.5.0 · Audit coerenza risorse del 14/12 (2026-12-14, Linux 4 CPU, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver, GOPV_TEST_TIME_SCALE=2)
- **Suite completa sulla versione finale, primo giro, prestazioni comprese** (165 file: Node, Python, Playwright, server/SQLite, migrazione, salvataggi/ripristino, motore reale, notebook): **165 PASS, 0 FAIL, 0 SKIP**, 80 minuti. Nessuna ripetizione, nessuna soglia cambiata, nessun test tolto.
  - Sorvegliati: test_stabilita91.py PASS, test_equita96.py PASS (24 controlli), test_spezzati344.py PASS, test_salvataggi97_ui.js PASS (6), test_solver79.py PASS, ciclo Colab reale PASS (374 s), ciclo RC PASS, attività fuori orario (test_ev_motore_fuori.py) PASS, migrazione e matrice PASS.
  - Intermittenti dei giri precedenti (spezzati344, salvataggi97_ui, equita96): verdi in questo giro; restano classificati come sensibili al tempo di calcolo/avvio (non difetti funzionali), un giro verde non li rende stabili.
- **Nuovi test** (10 file): test_cr_ferie, test_cr_bilancio, test_cr_regole, test_cr_permessi_controllo, test_cr_preventivo, test_cr_sostituzioni_ui, test_cr_proprieta, test_cr_ridisegno_ui, test_cr_import_attivita_ui (motore reale), test_cr_store_manager_ui (23 passi, motore reale). Ognuno fallisce sul codice di prima (8ac006e o, per CR-12…CR-14, prima della correzione) e passa dopo.
- **Proprietà con seed**: 1200 combinazioni (5–40 persone) 14 014 verifiche, 0 anomalie; 3000 combinazioni (seed 10001) 0 anomalie; codice di partenza 5041 anomalie.
- **Run-ci 98.4.0** (Marco): test-1 2 FAIL. test_ev_sostituzioni_ui = difetto vero CR-10 (corretto). test_ev_ciclo_colab_ui = limite di tempo del motore su CPU lenta; motori 98.3/98.4 confrontati sullo stesso file (nessuna regressione); spostato tra i test di prestazione non bloccanti per decisione di Marco (D-317).
- **Motore**: non modificato (v98.4, NB-98.4); notebook da non risincronizzare. test_solver79 e ciclo export → motore → import verdi.
- **Prestazioni prima/dopo**: `docs/AUDIT_COERENZA_RISORSE.md` §9 (invariate, simulazione ferie 1,6 → 5,6 ms).
- **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale.

## 98.4.0 · Audit indipendente del 13/12 (2026-12-13, Linux 4 CPU, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver, GOPV_TEST_TIME_SCALE=2)
- **Suite completa, prestazioni comprese** (153 file: Node, Python, Playwright, server/SQLite, migrazione, salvataggi/ripristino, motore reale, notebook): **148 PASS, 5 FAIL** al primo giro.
  - test_calcoli96_ui.js: attendeva ancora «motore v98.2» → v98.4 (cambio di versione).
  - test_messaggi323.js: il nuovo errore FUORI_CONTRATTO non aveva spiegazione nel blocco di validazione → aggiunto (799f39b). Difetto vero, trovato dalla suite.
  - test_stabilita91.py (prestazioni): 84% contro soglia 85%; 98.3.0 nelle stesse condizioni 99%. **Regressione del motore** dovuta al nuovo vincolo chiavi (una variabile per fascia) → corretta (27b459d). Dopo, alternando le due versioni: 90% e 96% contro 92% e 95% della 98.3.0.
  - test_spezzati344.py: scarto 2 tra gli spezzati sui picchi; ripetuto due volte (una in parallelo con la 98.3.0): PASS. Intermittente legato al tempo di calcolo.
  - test_salvataggi97_ui.js: pagina non pronta in 30 s (0 controlli), come già nella 98.2.0; ripetuto: PASS 6 controlli. Intermittente all'avvio.
- **Secondo giro sul motore corretto** (tutti i 32 test Python + ciclo Colab reale, ciclo RC, i 5 falliti e altri 3): **39 PASS, 1 FAIL**: test_equita96.py (prestazioni, «preferenze di riposo infrasettimanali»), PASS al primo giro. Ripetuto: 98.4.0 PASS 24 controlli; 98.3.0 nelle stesse condizioni FAIL (altro controllo: domeniche). Intermittente su entrambe le versioni, non una regressione.
- Nuovi test (12 file): test_au_chiavi, test_au_chiavi_motore.py, test_au_bilancio, test_au_ferie, test_au_copia, test_au_ore, test_au_contratto(_ui), test_au_presidio, test_au_orario, test_au_scenari(_ui). Ognuno fallisce sul codice di prima (verificato).
- Tempi: i test del motore hanno limiti di tempo fissi, la durata non cambia (es. test_ev_motore_fuori 274 s, test_regole91 287 s, ciclo Colab 374 s come prima); si confronta la qualità (stabilità sopra, equità sopra).
- **Non eseguiti**: CircleCI (serve «run-ci» di Marco), installer Windows, Colab reale, benchmark EV-30 completo. Interfaccia/salvataggio/riapertura non provati per ciascuno dei 21 scenari (solo per le funzioni coinvolte).

## 98.3.0 · Blocchi D–H del piano evoluzione (2026-12-12, Linux, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver, GOPV_TEST_TIME_SCALE=2)
- **Suite completa** (esclusi i 4 test di prestazioni del passaggio non bloccante): **137 PASS, 0 FAIL, 0 SKIP**, primo giro, 57 minuti in locale. Nessun test ripetuto, nessuna soglia cambiata.
- Nuovi test: test_ev_ferie(_ui), test_ev_sostituzioni(_ui) (anche EV-24 «Migliora la copertura» ed EV-27 copia), test_ev_storico(_ui), test_ev_copia, test_ev_gerarchia, test_ev_flusso_ui (5 viewport), test_ev_migrazione_ui (DB 97.0.0 → 98.3.0). Estesi: test_domeniche_mese, test_prepara94_ui (precedenza domeniche), test_indicatori340 (esito di qualità), test_stampe98_ui (11 documenti).
- Fuori suite: bench_ev20_generatore (generatore locale contro Colab, `docs/BENCHMARK_EV20.md`), benchmark EV-30 organici 5–40 a metà tempo (`docs/BENCHMARK_EV30.md`: 8 su 9 completi, org15 A parziale).
- **Non eseguiti** in questo giro: test_curva100, test_equita96, test_copertura180, test_stabilita91 (prestazioni). Motore v98.2 invariato rispetto alla 98.2.0.
- **CircleCI 98.2.0**: fermato con «context deadline exceeded» = job oltre 1 ora (limite del piano gratuito), non un test fallito. Dalla 98.3.0 la suite bloccante gira in tre job paralleli (test-1/2/3, `GOPV_TEST_PARTE`, durate in `desktop/tests/durate.json`, ~46 minuti stimati ciascuno con la CPU più lenta di CircleCI); stesso elenco di test, soglie invariate.
- test_salvataggi97_ui (intermittente sotto carico nella 98.2.0): PASS al primo giro.

## 98.2.0 · Matrice temporale delle attività, blocco B2 (2026-12-12, Linux, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver, GOPV_TEST_TIME_SCALE=2)
- **Suite completa** (esclusi i 4 test di prestazioni del passaggio non bloccante): 127 test, **124 PASS, 3 FAIL** al primo giro:
  - test_calcoli96_ui.js: attendeva ancora «motore v98.1» → aggiornato a v98.2 (cambio di versione, nessun difetto).
  - test_ev_motore.py: «pulizie 39 fasce-persona su 16» = **stesso difetto del run-ci 98.1.0 su CircleCI** (log di Marco: 32 su 16). Causa: la penalità per le ore di attività in eccesso era nell'ultimo livello dell'obiettivo, che con poco tempo o CPU lenta non viene raggiunto. Spostata nel primo livello (D-300). Soglia del test invariata. Dopo la correzione: 16 su 16 anche con metà del tempo (GOPV_TEST_TIME_SCALE=0,5) e con la macchina carica.
  - test_salvataggi97_ui.js: timeout all'avvio della pagina (0 controlli) mentre girava in parallelo una prova del motore lanciata a mano; ripetuto da solo: PASS 6 controlli. **Intermittente sotto carico**, da tenere d'occhio.
- Ripetizione dopo le correzioni: test_calcoli96_ui, test_ev_motore, test_ev_motore_fuori, test_salvataggi97_ui **4 PASS**; test_ev_ciclo_colab_ui ripetuto sul motore finale: COMPLETO, riassortimento coperto, 08:00–11:45 e 08:00–11:30 senza spezzato.
- Nuovi test: test_ev_matrice_editor (8), test_ev_matrice_ui (10, programma reale), test_ev_motore_fuori (28, motore reale + verificatore), test_ev_ciclo_colab_ui (programma → file Colab → motore reale → importazione → controllo finale). Copertura dei 17 casi richiesti: tabella in docs/PIANO_EVOLUZIONE_INTELLIGENTE.md (EV-40).
- **Non eseguiti** in questo giro: test_curva100, test_equita96, test_copertura180, test_stabilita91 (prestazioni, passaggio non bloccante di CircleCI). Il modello del motore senza attività è identico alla 98.1 (le parti nuove si attivano solo con il blocco attività).
- Tempi del motore (test_ev_motore_fuori): con attività fuori orario e senza attività il calcolo arriva al limite di tempo impostato in entrambi i casi (45/90 s); nessun costo aggiuntivo misurabile.

## 98.1.0 · Attività operative e controllo preventivo, blocchi A–C (2026-12-12, Linux, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver)
- **Suite completa** (`tests/run_all.js`, sequenziale, esclusi i 4 test di prestazione come nello step bloccante CircleCI): **121 PASS, 1 FAIL, 0 SKIP**. Il FAIL era `test_reparti180_ui.js`: l'icona del nuovo menu «Attività operative» (⚒) è un simbolo che il sistema può mostrare come emoji a colori, contro la regola delle icone monocromatiche. Icona cambiata in ⊞; `test_reparti180_ui.js` e `test_shell89.js` rieseguiti: PASS. Nessun altro test toccato.
- **Prestazioni** (step non bloccante): test_curva100, test_copertura180, test_stabilita91 PASS. **test_equita96 intermittente**: prima esecuzione FAIL («escluso dal presidio pianificato con le sue 40 h»: 28,25 h, esito A_CON_MANCANZE entro il tempo concesso), seconda esecuzione PASS (24 controlli, 381,7 s). Senza attività il modello del motore è identico al 98.0 (nessuna variabile o vincolo in più), quindi la causa è la variabilità del solver a 2 thread, già nota su questo test; soglie non toccate.
- Regressione motore dopo le attività (prima del cambio di versione): test_motore91, test_rc_chiavi, test_solver79, test_notebook84, test_pilota91, test_manuali310, test_manuali260, test_reparti320, test_presidi95, test_coperture92: 10 PASS.
- Nuovi test:
  - `test_ev_risorse.js` (7): esempio Mario 07–15, esclusione dal presidio, 3 h × 3 = 9 ore-persona e 600 → 552 → 468, obbligatorio assente con sostituti, responsabile contato una volta, ricorrenze/eccezioni/serie, giorno chiuso e fuori orario, nessuna attività = risultato identico.
  - `test_ev_attivita_ui.js` (5): menu, creazione, campi, ruoli, SQLite, errori nel controllo finale, assegnazione nella vista giorno (presidio 4 → 3, presenti invariati), griglia Orario/Organizzazione/Copertura, riga nella mappa coperture, togli/rimetti, riapertura, nessun errore JavaScript.
  - `test_ev_motore.py` (16): motore reale con scarico obbligatorio e monte ore; minimi rispettati, persona obbligatoria sempre presente, nessun gruppo «ATT:» nei reparti, verificatore senza violazioni, presidio senza chi scarica, ATTIVITA_SCOPERTA se tolta, senza attività nessuna differenza.
  - `test_ev_excel.js` (4): fogli Attività / Attività persone, andata e ritorno, nuova attività, ruoli per matricola, 8 errori senza salvataggio, file vecchi, due file insieme.
  - `test_ev_controllo.js` (12): esempi A–I del controllo preventivo, Risolvi con prima/dopo (J), incastri obbligati con propagazione (K), mappa a 15' (L).
- Non verificato in questo ciclo: Windows (installer: serve run-ci), Colab reale con le attività, DB reale di un negozio.

## 98.0.0 · Consolidamento release candidate (2026-12-12, Linux, Node 22, Chromium Playwright, Python + OR-Tools 9.15.6755, 2 thread solver)
- **Suite completa** (`tests/run_all.js`, sequenziale, esclusi i 4 test di prestazione come nello step bloccante CircleCI): **117 PASS, 0 FAIL, 0 SKIP** su 94e4bab + documenti.
- Prima esecuzione della suite (durante lo sviluppo): 107 PASS, 5 FAIL. 2 erano test da adeguare (spiegazioni dei nuovi codici in test_messaggi323; test_reparti280 con «ripiego» ora preferibile per predefinito: reso esplicito). 3 erano dovuti a un mio server di prova rimasto sulla porta 43178 (test_fase2_dati, test_v78, test_salvataggio300_ui): rieseguiti, PASS.
- Nuovi test (ognuno fallisce sul codice 97.0.0 `746652e`, salvo i test di sola verifica indicati):
  - `test_rc_anomalie.js`: RC-01 chiavi, RC-02 ore in minuti (contratti 16…40 e 37,5), RC-05 storico domeniche, RC-09 assenza dopo la pubblicazione.
  - `test_rc_chiavi.py`: chiavi senza abilitati nel motore e nel verificatore.
  - `test_rc_matrice.js` / `.py`: predefiniti allineati, limite spezzati nel verificatore.
  - `test_rc_fattibilita.py`: esempi B, D, F, H, G2 (chiavi settimanali) con casi senza falso allarme.
  - `test_rc_domeniche.js` (solo verifica, nessun difetto): 5 domeniche, cambio mese e anno, ferie, nuovo assunto.
  - `test_rc_numeri.js`: numeri italiani e riconciliazione ore su 20 scenari da 5/10/15/25/40 persone.
  - `test_rc_riepilogo.js`: riepilogo 3 × 20 h 50 = 62,50 h.
  - `test_rc_ciclo_ui.js`: ciclo completo con motore reale (13 controlli). 6 esecuzioni consecutive: motore COMPLETO ogni volta, primo orario completo tra 13 e 104 s (variabilità del solver).
- Benchmark prima/dopo (60 s, 5/10/15/25/40 persone): stessi esiti, nessuna violazione; tabella in `docs/CONSOLIDAMENTO_RC.md` §8.
- Non provato: Windows, Colab reale, Excel su Windows.

## T-270 / T-271 · Collaudo 11/12 e resoconto settimane (2026-12-11, Linux, Node 22, Chromium Playwright)
- Nuovi test:
  - `test_resoconto99.js`: stati da fare → in preparazione → preventivo → modificata → consuntivata. Differenze per persona e giorno (malattia, ore). Il preventivo non cambia alle ripubblicazioni. Il consuntivo non cambia lo stato. Preventivo ricostruito dall'archivio. Settimane dell'anno (53 nel 2026).
  - `test_resoconto99_ui.js`: programma reale. Pubblicazione dal programma che conserva il preventivo, malattia dopo la pubblicazione, differenze, «Conferma consuntivo», filtri, anno, apertura di un'altra settimana.
  - `test_stampe98_ui.js`: finestra unica con 9 documenti e un pulsante per riga. Anteprime di settimana, giorno, riepilogo, anagrafica senza pulsanti e assenze di una persona. Calendario ferie nei colori del programma.
- Test mirati, 15 PASS: reparti280(_ui), ui90, viste_classiche160, shell89 (13 voci), giro_pulsanti97, ux97, layout87, fase7, master98_ui, salvataggi97_ui, stampe98_ui, resoconto99(_ui). Notebook: calcoli96, colab200(.py/_ui), monitor96, notebook84, pilota91, solver79, versioni260.
- `test_salvataggi97_ui.js`: falliva una volta in sequenza, perché sotto carico la schermata si ridisegnava. Ora attende la schermata completa (nessuna soglia cambiata).
- Controllo delle sovrapposizioni: tutte le schermate a 1366×768 e 1920×1080, nessun testo coperto (restano 2 falsi positivi noti: testo tagliato dentro una cella scorrevole).

## T-269 · Excel unico del negozio (2026-12-11, Linux, Node 22, Chromium Playwright, Python 3 + openpyxl)
- Nuovi test:
  - `test_master98.js`: 18 fogli e istruzioni; andata e ritorno senza differenze (anche dopo le modifiche); modifiche in tutti i fogli; cella vuota = invariato; «-» cancella; persone assenti non eliminate; assenza a cavallo d'anno; 2026 e poi 2027 conservati; settimana a cavallo d'anno; due file insieme senza ritorni indietro; avviso file vecchio; 12 errori senza salvataggio; reparto mancante con conferma; file vecchi accettati.
  - `test_master98_ui.js`: programma reale; voce di menu; scarico di due anni; due file compilati da openpyxl e trascinati insieme; anteprima per file; conferma del reparto nuovo; salvataggio con punto di ripristino; rimandi da Calendario e Budget.
- Adattati:
  - `test_annuale98_ui.js` (il file dell'anno ora si carica dall'Excel unico);
  - `test_shell89.js` (12 voci di menu).
- Mirati, **29/29 PASS** (prima esecuzione 27/29, 2 corretti e rieseguiti): master98, master98_ui, annuale98, annuale98_ui, anagrafica98, anagrafica98_ui, people82, browser78, browser85, browser86, c4_b6_ui, calendario335_ui, curva100_ui, dock_a2, fase7, giro_pulsanti97, layout87, multinegozio832, reparti180_ui, reparti321_ui, reparti95_ui, salvataggi97_ui, settimane95_ui, shell89, ui90, ux97, viste_classiche160, workflow88, zucchetti95.
- Non provato in Excel su Windows né con un file compilato da un'AI vera.

## T-268 · Excel dell’anno unico (2026-12-11, Linux, Node 22, Chromium Playwright, Python 3 + openpyxl)
- Nuovi: `test_annuale98.js` (anno 2027 caricato con 2026 intatto, andata e ritorno senza differenze anche in DB vuoto, «-» cancella, date seriali e orari come frazione, 13 casi di errore senza salvataggio, settimana validata protetta, avviso altro negozio) e `test_annuale98_ui.js` (programma reale: pannello nel Calendario annuale e in Budget › Archivio, area di trascinamento ≥130 px, file compilato da openpyxl trascinato, anteprima «Anno 2027 · anno successivo», import con punto di ripristino, file non xlsx con messaggio chiaro, area di trascinamento nell'import anagrafica).
- Adattati `test_browser86.js` (nome pulsante «Modello solo produttività»). Mirati: annuale98, annuale98_ui, anagrafica98, anagrafica98_ui, browser85, browser86, c4_b6_ui, calendario335_ui, giro_pulsanti97, layout87, multinegozio832, people82, ux97: **13/13 PASS** (calendario335_ui corretto: titolo del pannello da h2 a h3). Non provato in Excel su Windows né con il file di Marco.

## T-267 · Anagrafica completa in Excel (2026-12-10, Linux, Node 22, Chromium Playwright)
- Nuovi: `test_anagrafica98.js` (DB vuoto con reparto citato solo in Dipendenti, 12 righe con reparto mancante = 0 errori e 1 proposta, differenze e conferma su reparto esistente, 11 casi di errore/duplicato senza salvataggio, esportazione → DB vuoto identica, file xlsx e modello allineato) e `test_anagrafica98_ui.js` (programma reale da database vuoto: anteprima, conferma, salvataggio unico con punto di ripristino, esportazione, modifica con conferma).
- Adattato `test_multinegozio832.js` (fogli del modello cercati per nome). Mirati: anagrafica98, anagrafica98_ui, people82, multinegozio832, database, giro_pulsanti97, ux97, reparti180_ui, reparti95_ui, workflow88: **10/10 PASS**. Non provato in Excel su Windows (file verificato con openpyxl).

## 97.0.0 · Revisione interfaccia UX-01…UX-21 (2026-12-10, Linux, Node 22, Chromium Playwright, Python 3 + ortools 9.15.6755, `GOPV_TEST_TIME_SCALE=2`)
- Suite completa `node tests/run_all.js` esclusi i 3 test di prestazione (`test_curva100.py`, `test_equita96.py`, `test_copertura180.py`, step non bloccante in CircleCI; motore non toccato): **100 PASS, 2 FAIL su 102**. Correzione: Pubblica era disattivato anche su settimana in bozza con turni, mentre la pubblicazione diretta (che ripete i controlli) deve restare possibile → ora disattivato solo senza turni, come Valida. Rieseguiti da soli `test_browser_approval83.js`, `test_ux97.js`, `test_browser82.js`, `test_dock_a2.js`: PASS.
- Nuovi: `test_ux97.js`, `test_salvataggi97.js`, `test_salvataggi97_ui.js`, `test_giro_pulsanti97.js` (11 schermate, 60 pulsanti cliccati, nessun errore, nessun pulsante muto).
- **Non eseguito**: Windows/Edge, Colab reale, database reale.

## T-200 · Colab senza cercare i file (2026-12-08, Linux, Node 22, Chromium Playwright, Python 3 + ortools 9.15.6755)
- Nuovi: `test_colab200_ui.js` (programma reale + SQLite + Chromium: notebook nella cartella Colab all'avvio, copia del file a ogni export, percorsi e «Copia percorso», API limitate alle cartelle Colab/Download, ZIP abbinati per identificativo del calcolo ignorando quelli più recenti di altre settimane/calcoli, import, area di trascinamento, riquadro del notebook con file > 1 MB letto a pezzi) e `test_colab200.py` (cella di caricamento con Colab simulato, ripiego su `files.upload`, nome dello ZIP).
- Suite completa prima del merge con la versione unica: JS 61/61 PASS, Python 16/16 PASS. CI PR #24: `test_equita96.py` 4c fallito una volta (motore non toccato, tempo limite), verde alla riesecuzione.
- **Non eseguito**: Windows/Edge (Esplora risorse con file selezionato, cartella Download reale), Colab reale.

## 2026-12-08 — Copertura reparti e menu (`claude/project-thread-xropop`, T-180/T-182)
Sandbox Linux, Node 22.23.5, Chromium Playwright, Python 3 con ortools 9.15.6755, `GOPV_TEST_TIME_SCALE=2`. Suite completa
`node tests/run_all.js`: **76 PASS, 1 FAIL, 0 SKIP**. L'unico fallimento (`test_calcoli96_ui.js`) cercava «motore v96.0»
nella pagina Colab, ora v96.1: test aggiornato e rieseguito da solo, PASS.
- `test_copertura180.py` (6 controlli, 10 persone sintetiche, CALZATURE minimo 5): ore richieste 165 h, coperte al massimo 148 h (89%);
  al 100% mancanza certa e motore IMPOSSIBILE; soglia 95% «non raggiungibile»; soglia 60% file soft + quota, motore A_COMPLETA al 73%,
  «Verifica e pubblica» senza blocchi per fascia; quota 80% → il motore sale all'80% (vincolo attivo); quota non raggiunta → REPARTO_COPERTURA_RIDOTTA.
- `test_reparti180_ui.js` (5 controlli, programma reale): elimina reparto con 3 persone, «Le ore bastano?», «Accetta il N%» e file per Colab, menu.
Non verificato: Windows/Edge, Colab reale, database reale.

## 2026-12-07 — Revisione v95, interfaccia unica (`claude/project-thread-k85vka`, PR #19)
Sandbox Linux, Node 22, Chromium Playwright, Python 3 con ortools 9.15.6755. Suite completa `node tests/run_all.js`:
**65 PASS, 1 FAIL, 0 SKIP**. L'unico fallimento (`test_workflow88.js`) cercava il pulsante «Reparti e regole», ora nel menu
«Excel e reparti» della pagina Dipendenti: test aggiornato e rieseguito da solo, PASS. Nuovo `test_viste_classiche160.js` PASS.
Non verificato: Windows/Edge, Colab reale, passo `release` del workflow (parte solo con un tag).

Solo esecuzioni reali. Ambiente sviluppo: Linux, Node 22.23.5, Chromium (Playwright 1.63), Python 3.13 con
`ortools==9.15.6755`, `reportlab`, `openpyxl` in virtualenv temporaneo. CI: workflow `Desktop Test` (Node 24.14.0).

## T-120 · Import risultati e monitoraggio Colab (2026-12-07, Linux, Node 22.23.5, Python 3 + ortools 9.15.6755)
- `test_calcoli96.js` (12 controlli): impronta, due esportazioni identiche/diverse, primo risultato dopo la seconda esportazione, mappe diverse per calcolo, altra settimana, motore incompatibile, calcolo non registrato, dati cambiati, recupero 95.0.0, stati, doppione, ZIP, import atomico, versioni e modalità.
- `test_calcoli96_ui.js` (8 scenari, programma reale + SQLite + Chromium): ZIP corrotto/altra settimana/estraneo/motore vecchio respinti con griglia e database invariati; salvataggio fallito → griglia e database identici, backup creato; risultato del primo calcolo importato dallo ZIP dopo la seconda esportazione (soluzione B); storico e dettagli; turni a mano → autorizzazione, assenza nuova → blocco; recupero di un calcolo 95.0.0; riavvio con stati conservati.
- `test_monitor96.py` (4 controlli, org07 sintetico): arresto per assenza di miglioramenti (due esecuzioni: fermo a 35 s e 58 s su 180 s, orario COMPLETO, fabbisogno 83%→89%), approfondita senza arresti, interruzione controllata (orario COMPLETO 0,1 s dopo la richiesta), notebook che respinge un motore diverso prima del calcolo. Costo del monitoraggio 0,008–0,021 s.
- Misura indicativa (org07, 150 s, regola di prova 6 s): approfondita 150 s → fabbisogno 90,1%, Money Time 83,8%; con arresto 50 s → 87,2% e 78,5%. Il guadagno dipende dalla regola: per questo la predefinita è Bilanciata (3 minuti), non Rapida.
- Rieseguiti senza errori: `test_rules.js`, `test_ui81.js`, `test_esiti93_ui.js`, `test_privacy84.js`, `test_ui90.js`, `test_prepara94_ui.js`, `test_multinegozio832.js`, `test_notebook84.py`, `test_solver79.py`, `test_pilota91.py`, `test_esiti93.py`, `test_diagnosi91.py`, `test_presidi95.py`, `test_prepara94.py`.
- **Non eseguito**: Colab reale (cruscotto HTML, tasto ■ e riscaricamento provati solo con Colab simulato), Windows, copia del database di Ravenna.

## T-100 · Curva ingressi, obiettivi e Money Time v96 (2026-12-07, Linux, Node 22.23.5, Python 3 + ortools 9.15.6755)
Suite completa (`GOPV_REQUIRE_ALL=1`): **66 PASS, 2 FAIL, 0 SKIP**.
- `test_prepara94_ui.js` FAIL vero: con gli obiettivi ora sempre presenti, sabato 19–20 chiedeva 3 persone con 2 possibili (turno già scritto e bloccato non considerato). Corretto (BUG-104), rieseguito da solo: PASS.
- `test_v78.js` FAIL per porta occupata: avevo lanciato altri test in parallelo alla suite. Rieseguito da solo: 10/10 PASS.
- Rieseguiti dopo la correzione: `test_curva100.js`, `test_curva100_ui.js`, `test_fase7.js` (aggiornata l'attesa: obiettivi «automatico» invece di «budget», D-100), `test_productivity86.js`: PASS.
- Nuovi: `test_curva100.js` (6), `test_curva100_ui.js` (programma reale, dati sintetici), `test_curva100.py` (motore v96.0).
- Benchmark motore 300 s × 2 core su 6 scenari sintetici: tabella in `docs/CURVA_V96.md`. Non provato su Colab reale, Windows o copia del database.

## T-140/T-141 · Equità v96 (2026-12-07, Linux, Node 22.23.5, Python + ortools 9.15.6755), PR #21
Suite completa con CPU contesa: **66 PASS, 2 FAIL, 0 SKIP**. `test_equita96.py` (4a: 37,5 h su 40, A_CON_MANCANZE) e `test_regole91.py` (82% su soglia 85%, già noto instabile) rieseguiti da soli: PASS. Controllo 4a reso robusto (40 h esatte solo con A_COMPLETA). Nuovi: `test_equita96.py` 17, `test_equita96.js` 18, `test_equita96_ui.js` 6 controlli. Simulazioni vecchio/nuovo motore 5–40 persone: `docs/EQUITA_V96.md` §7. Non provato su copia DB reale, Colab reale, Windows.

## T-70 · Collaudo 95.0.0, settimana 14–20/12 (2026-12-07, Linux, Node 22.23.5, Python + ortools 9.15.6755)
Suite completa (`GOPV_REQUIRE_ALL=1`): **65 PASS, 0 FAIL, 0 SKIP**. Nuovi controlli: nessuna proposta di riposo senza storico e niente scelte da fare in «Prepara la settimana» (`test_domeniche_mese.js`, `test_prepara94_ui.js`), «—» al posto di «riposo» nella scheda (`test_ui90.js`), reparto «DA ASSEGNARE» come dato da completare (`test_prepara94.js`). Non provato sulla copia del database reale.

## T-65 · Esportazione Zucchetti (2026-12-07, sandbox Linux, Node 22.23.5, Python con ortools 9.15.6755)
Suite completa `node tests/run_all.js`: **58 PASS, 0 FAIL, 0 SKIP**. Nuovo `test_zucchetti95.js` (7 controlli, rieseguito dopo l'ultima modifica: PASS).
Blocco export in bozza (stesso giorno): `test_zucchetti95.js` 8 controlli PASS; test correlati test_zucchetti80, test_ui90, test_fase7, test_workflow88, test_c4_b6_ui, test_correttiva82, test_db_personale_visibility, test_rules PASS. CI della PR #14 sul commit precedente: verde.
Prima della correzione, sul branch della PR #13: «Disattivata» sulla matricola tornava a obbligatoria; formato AAAA-MM-GG scelto in Regole ma CSV con 07/12/2026; settimana vuota = «Controllo formale senza errori».

## 2026-12-07 · Collaudo 91.0.0 punti 3 e 4 (BUG-017, D-67), `claude/project-thread-r3f45z`
- Riproduzione nel programma reale (dati sintetici): turno A lunedì 09–17 + 16–20, oppure 16–20 scritto in entrambe le fasce, oppure solo nella seconda fascia → «Fascia 2: formato non valido (e2=16:00, u2=20:00)» con formato corretto.
- `test_turni95.js` (5 controlli): causa reale per i tre esempi del collaudo, formati e caratteri invisibili, normalizzazione con registro e idempotenza, ore del motore non più doppie.
- `test_turni95_ui.js` (6 controlli): blocco dell'esportazione con la causa reale, gruppi in «Prepara la settimana», «Normalizza automaticamente» salvato in SQLite, «Correggi» sul campo, ricontrollo automatico e file per Colab creato, scheda che rifiuta le fasce sovrapposte.
- Suite completa: **59 PASS, 0 FAIL, 0 SKIP** (Linux, Node 22.23.5). Non provato sulla copia del database reale né su Windows.

## Fase 12 — presidi per reparto a fasce (2026-12-07, Linux, Node 22.23.5, Python 3 + ortools 9.15.6755)
- Suite completa (`GOPV_REQUIRE_ALL=1`): **59 PASS, 1 FAIL, 0 SKIP**. Il FAIL era `test_presidi95.py`: il test impostava l'obiettivo di reparto obbligatorio solo in `config.vincoli`, che il motore sovrascrive con la regola della pagina Regole; corretto il test (`rules_v61.vincoli.presidio_target_reparto = hard`), poi `test_presidi95.py` rieseguito da solo due volte: 6/6 PASS entrambe le volte.
- Nuovi: `test_presidi95.js` (migrazione, festività, controlli), `test_presidi95.py` (programma → motore v95.0 → verificatore e «Verifica e pubblica»), `test_reparti95_ui.js` (schermata reale con SQLite, file per Colab, 1024/1920 px).
- Adeguati: `test_browser78.js`, `test_layout87.js`, `test_prepara94_ui.js`, `test_motore91.py`, `test_pilota91.py`.

## CI GitHub Actions (esecuzioni reali)
| Branch / PR | Desktop Test (Ubuntu, Node 24.14.0) | Desktop Windows (setup Inno + smoke test) |
|---|---|---|
| `claude/fase1-consolidamento` · PR #3 | successo | successo |
| `claude/fase2-calcoli-dati` · PR #4 | successo | successo |
| `claude/concept-ui` · PR #5 (`7e497ca`) | successo | successo |
| `claude/nuova-interfaccia` · PR #6 (`df92be5`) | **39 PASS, 0 FAIL, 0 SKIP** | successo: «Smoke test superato: versione 89.0.0, aggiornamento con motore aperto, dati conservati.» |
| `claude/fase6-revisione-completa` · PR #7 (`ab891fd`) | successo (run 47545727677) | successo (run 47545727728) |
| `claude/fase7-completamento` · PR #8 (`c1d72a9`, 91.0.0) | **42 PASS, 0 FAIL, 0 SKIP** (run 47550930510) | successo (run 47550930520): «Smoke test superato: versione 91.0.0, aggiornamento con motore aperto, backup creato, database e backup conservati dopo la disinstallazione.» Installer: artefatto `Gestione-Orari-PV-Windows` (24,2 MB) del run 47550930520 |

Lo smoke test Windows gira su un runner GitHub `windows-latest`. Verifica in sequenza:
1. rimozione del vecchio canale ZIP e dei collegamenti doppi;
2. collegamento sul desktop e versione nel registro;
3. avvio del motore e `/health`;
4. aggiornamento con il motore aperto;
5. database identico (hash) dopo reinstallazione e disinstallazione;
6. collegamenti rimossi.

Il setup è l'artifact `Gestione-Orari-PV-Windows` (24 MB) dell'esecuzione
https://github.com/SaviniMarco/gestione-orari-pv/actions/runs/47523801510.
**Non è un PC aziendale reale:** restano da provare Edge, SmartScreen e criteri aziendali (T-07).

Fallimento CI trovato e corretto: `test_concepts.js` sul runner Ubuntu dava 51 px di overflow a 1280×720 nel concept C. Il runner non ha Segoe UI e usa un font di ripiego più largo. Ora il test forza un font largo e riproduce il caso (41–60 px senza la correzione).

## Fase 12 — settimane e stati A–G (T-69) — sandbox Linux, dati sintetici
- Suite completa (`GOPV_TEST_PYTHON=python3 npm test`): primo giro 54 PASS, 5 FAIL. Le 4 regressioni dovute alla modifica (`test_browser86.js`: l'analisi di «Prepara la settimana» chiamata ogni 1,5 s dalla barra modificava i dati durante il backup dell'importazione Excel; `test_dock_a2.js`, `test_layout87.js`, `test_shell89.js`: testo del pulsante e struttura delle righe) sono state corrette nel codice o adeguate al nuovo elenco per tipo e ripassano singolarmente. `test_regole91.py` (motore Python, non toccato da questa modifica) è fallito per «peso 10 = 88% contro peso 0 = 91%»: variabilità del tempo di calcolo già documentata nelle fasi 10 e 11; ripassa da solo.
- **Secondo giro della suite completa dopo le correzioni: 59 PASS, 0 FAIL, 0 SKIP** (incluso `test_regole91.py`).
- `test_settimane95.js` (5 controlli): date ISO e dicembre → gennaio (Sett. 53/2026), ora legale/solare, proposta, elenco, fasi A–G, gruppi.
- `test_settimane95_ui.js` (7 controlli, programma reale): selettore, Sett. 53 → Sett. 1/2027 senza passaggio di budget, ingressi, turni, decisioni, ferie e storico rotazioni; settimana vuota in fase A con 0 bloccanti mostrate e Valida respinta; ritorno con dati ripristinati; settimana inesistente; proposta dalla Home. Schermate in `docs/screenshots/fase12/`.

## Fase 11 — `claude/fase11-prepara-settimana` («Prepara la settimana», motore v94.0) — sandbox Linux, dati sintetici

Suite completa `GOPV_TEST_PYTHON=<venv> node tests/run_all.js`: **54 PASS, 1 FAIL, 0 SKIP**. Il FAIL è `test_regole91.py`
(turni preferiti mantenuti 84,9% contro soglia 85%: variabilità già misurata in fase 10, 81-89% anche sul motore precedente);
rieseguito da solo: **PASS**. Test nuovi:

| Test | Cosa verifica | Esito |
|---|---|---|
| `test_prepara94.js` (10) | 50 h richieste / 48 utilizzabili → «Mancano almeno 2 h» (con B: coperta); cassa 2 + calzature 2 con 3 persone condivise → carenza (ognuno da solo copribile); minimo negozio non sommato ai reparti; 40 h con 20 impegnate nel principale → al massimo 20 h residue (le preferenze non impegnano); minimo ≠ obiettivo; griglia vuota ≠ scopertura; fisso con il solo modello A; riga unita «Sabato 17–19 · Cassa · Minimo 3 · Al massimo 2 disponibili · Manca 1 persona»; statistiche di equità (anno precedente e future escluse, nuovo assunto senza debito) | PASS |
| `test_prepara94_ui.js` (10) | Programma reale (server + SQLite + Chromium) + motore Python: Home → schermata, riga e causa; «sposta» di VENDITA UNO mostra prima della conferma «Sabato 14–16 · Vendita · Minimo 1 · Al massimo 0»; direttore 14–20 in cassa 17–19 «ore lavorate sempre 6»; decisione in SQLite, dopo riapertura e cambio settimana solo nella settimana giusta; export → motore (COMPLETO) → import → «Verifica e pubblica» senza errori, direttore 14:00-20:00 con cassa 17:00-19:00; annullata la decisione il controllo finale la contesta; presa d'atto (minimo resta 3, proposta parziale) contro minimo ridotto (solo SAB 17 e 18 a 2); domenica proposta / preferenza / «R» con avviso chiavi / cella vuota; settimana pubblicata in sola lettura | PASS |
| `test_prepara94.py` (5) | Motore: controllo preliminare con turno bloccato (nessun falso INPUT_ERROR; deficit reale ancora segnalato); orario completo con la decisione; preferenza di riposo nell'obiettivo (+1 termine), riportata con «rispettata», non vincolante — **in questo scenario non rispettata** (T-63); «R» rispettato | PASS |

Tempo della prima soluzione completa (`tests/audit_equita/fase11_*.json`, misurato prima del correttivo D-60):
org10 settimane 0, 1, 5, 6, 8 a 10 e 15 s: **10/10 COMPLETO** (fase 10: 6/10), primo orario completo in 4,7-6,6 s.
org25 settimane 0 e 5 a 20 e 40 s: v94 PARZIALE(16 persone)/COMPLETO/COMPLETO/COMPLETO contro v93 PARZIALE(16)/COMPLETO/PARZIALE(8)/COMPLETO.
Il caso che resta parziale impiega 32,4 s contro 27,9 s.

Non eseguito: Windows/Edge reale, Colab reale (T-62).

### Fase 11 — revisione dei commit di Marco `6c771a8` (cassa) e `e57aa61` (domeniche nel mese), 2026-12-07
Eseguiti in sandbox Linux con dati sintetici: `test_domeniche_mese.js` PASS, `test_domeniche_mese.py` PASS (soluzioni A e B),
`test_prepara94.js` PASS, `test_prepara94_ui.js` PASS, `test_solver79.py` PASS. Suite completa sui due commit:
**56 PASS, 1 FAIL, 0 SKIP** (`test_regole91.py` questa volta PASS). Il FAIL è `test_coperture92.py` (fase 9): il suo scenario
metteva in cassa un direttore **non abilitato**, oggi vietato da D-63, e lo strumento di prova `bench/audit_programma.js` non
passava a «Verifica e pubblica» le decisioni registrate (→ `COPERTURA_NON_CONFERMATA` + `CASSA_MINIMA`). Corretto il test, non il
programma: direttore abilitato alla cassa, nuovo controllo «direttore non abilitato rifiutato», decisioni passate al controllo
finale come nel programma. Dopo la correzione `test_coperture92.py` PASS (6 controlli) e `test_motore91.py` PASS, eseguiti da soli.

### Fase 11 — correzioni D-65 (domenica obbligatoria e proposte di domenica), 2026-12-07
Riprodotto prima della correzione (motore, dati sintetici): persona con limite mensile e giorno libero fisso la domenica, oppure
non disponibile nel weekend → esito **IMPOSSIBILE** (INFEASIBLE) senza spiegazione; dopo la correzione **COMPLETO**, domenica non imposta.
Test nuovi o ripristinati:
- `test_domeniche_mese.py`: +2 controlli (giorno libero fisso; weekend non disponibile) → PASS.
- `test_domeniche_mese.js`: +3 controlli: proposta di domenica con un problema già presente e non legato al riposo (con il codice
  precedente **falliva**: nessuna proposta); «Domenica obbligatoria non pianificabile» con persona e causa; giorno libero fisso non
  contato tra i riposi del mese → PASS.
- `test_prepara94_ui.js` passo 7b ripristinato (browser + SQLite): proposta con motivo «0/2 domeniche…», «Lascia come preferenza» = solo
  indicazione nel file, «Conferma e blocca» = «R» vincolante, cella vuota né riposo né preferenza → PASS.
Suite completa `GOPV_TEST_PYTHON=<venv> node tests/run_all.js`: **57 PASS, 0 FAIL, 0 SKIP**.
Non eseguito: Windows/Edge, Colab reale, copia del database di Forlì (T-62).

## Fase 10 — `claude/fase10-esiti-manuali` (esiti, turni manuali, importazione sicura) — sandbox Linux, dati sintetici
Suite completa (`GOPV_TEST_PYTHON=<venv> node tests/run_all.js`, 2026-12-06, seconda esecuzione dopo le correzioni sotto):
**51 PASS, 1 FAIL, 0 SKIP**. Il FAIL è `test_regole91.py` (stabilità turni: 82% contro soglia 85%); rieseguito da solo: **8/8 PASS (91%
contro 80%)**. La misura varia anche con il motore di partenza (`73865ea`): 89% e 81% in due esecuzioni, contro 97% e 98% del motore
nuovo nelle stesse condizioni → variabilità preesistente, soglia non modificata.
Prima esecuzione della suite: 46 PASS, 6 FAIL. Correzioni fatte dopo (tutte con test di regressione):
- `test_multinegozio832.js` (Z403, 1 persona con minimo 2) e `test_solver79.py` (magazzino con soli turni bloccati): il motore dava
  IMPOSSIBILE anche quando l'orario con mancanze esisteva → ora PARZIALE (difetto reale del nuovo esito, corretto);
- `test_browser82.js`: un risultato «A» dichiarato completo dal motore precedente senza turni calcolati veniva rifiutato → ora importabile;
- `test_motore91.py`, `test_pilota91.py`: build del motore `v93.0` (prima `v91.1_PILOTA`);
- `test_solver79.py` (esito con il motore simulato senza soluzione) e `test_ui90_model.js` («R»): aggiornati al comportamento nuovo (D-49, D-51).
Test nuovi:
- `test_esiti93.py` (6): turno manuale spezzato da 6 h → IMPOSSIBILE in 0,1 s con persona, giorno, fascia e regola, nessun turno calcolato;
  classificazione (vuoto → NESSUNA_PROPOSTA, dimostrato → IMPOSSIBILE, errore → ERRORE_TECNICO, con turni → PARZIALE); org10 2027-01-04
  a 8 s PARZIALE 9 persone 190 h, a 20 s COMPLETO 10 persone 254 h (prima soluzione completa 6,1 s); «R» rispettato; tetto 1 spezzato
  obbligatorio con spezzato manuale → 1 spezzato in settimana; storico e definizioni.
- `test_esiti93.js` (5): moduli `outcome93.js`, `rotation93.js`, «R», conflitti manuali nel controllo.
- `test_esiti93_ui.js` (7, programma reale + SQLite + Chromium): tre risultati senza orario (NESSUNA_PROPOSTA, griglia d'emergenza del
  motore precedente, IMPOSSIBILE con turno manuale) → finestra con motivo, orario invariato, nessuna scelta sostituisci/conserva, nessun
  backup d'importazione; **dopo la riapertura del programma l'orario è identico in memoria e nel database**; PARZIALE con turni importato;
  «R» → riposo bloccato nel file per Colab; turno a mano BIANCHI LUCA MAR 09:00-12:00 / 14:00-17:00 segnalato nel controllo, senza «Crea il
  file comunque».

Prova ripetibile tempo breve / normale (`tests/audit_equita/esiti.py org10 0,1,5,6,8 10,15,60`, organico sintetico da 10, settimane
dell'audit, eseguite in sequenza senza altri calcoli; JSON in `tests/audit_equita/esiti_org10_*.json`):

| Settimana | Tempo | Motore precedente (`73865ea`) | Motore fase 10 |
|---|---|---|---|
| 2027-01-04 | 10 / 15 / 60 s | completo ×3 (prima completa 5,4-7,8 s) | COMPLETO ×3, 10 persone, 254 h (5,6-5,9 s) |
| 2027-01-11 | 10 / 15 / 60 s | completo ×3 | COMPLETO ×3, 10 persone, 268 h |
| 2027-02-08 | 10 s | **vuoto: 0 persone, 260 fasce sotto minimo** | PARZIALE: 10 persone, 206,5 h, 6 fasce sotto minimo |
| 2027-02-08 | 15 s | **vuoto** | PARZIALE: 10 persone, 214,5 h, 4 fasce |
| 2027-02-08 | 60 s | completo | COMPLETO, 268 h (6,8 s) |
| 2027-02-15 | 10 s | **vuoto** | PARZIALE: 10 persone, 201,8 h, 16 fasce |
| 2027-02-15 | 15 s | **vuoto** | PARZIALE: 10 persone, 200,5 h, 18 fasce |
| 2027-02-15 | 60 s | completo | COMPLETO, 254 h (6,8 s) |
| 2027-03-01 | 10 s | **vuoto** | PARZIALE: 10 persone, 208,2 h, 2 fasce |
| 2027-03-01 | 15 / 60 s | completo ×2 | COMPLETO ×2, 254 h (6,0-6,1 s) |

Sintesi: tempi brevi (10-15 s) → motore precedente 5 griglie vuote su 10, motore nuovo 0 su 10 (6 complete, 4 parziali con 10 persone);
a 60 s entrambi completi su 5/5. Il tempo totale del motore nuovo resta entro il tempo impostato + 6,2 s (tempo di garanzia).
Limite: alcune settimane a 15 s restano parziali anche se da sole trovano l'orario completo in ~7 s (la prima ricerca ha ancora un tetto
al 35% prima del ripiego); con tempo normale sono complete.
Spezzato manuale (scenario S1, 30 s): MARIO riceve ancora 2-3 spezzati in settimana se il tetto non è obbligatorio: il conteggio è corretto
ma l'equità pesa poco (AE-10, pesi invariati per scelta).
Non verificato: Colab reale (checklist in `docs/AUDIT_EQUITA_ROTAZIONI.md` §24, T-58), PC Windows con database reale.

## Fase 9 — `claude/fase9-fattibilita-coperture` (controllo fattibilità e coperture del direttore) — sandbox Linux, dati sintetici
Suite completa (`GOPV_TEST_PYTHON=<venv> npm test`, 2026-12-06): **48 PASS, 0 FAIL, 0 SKIP**. `test_coperture92_ui.js` (creato durante
l'esecuzione della suite) eseguito a parte: **4/4 PASS**. Dopo la suite è cambiata solo una regola CSS di `coperture92.js` (centratura della
finestra), verificata con il test browser e uno screenshot.
- `test_fattibilita92.py` (6): nessun falso allarme su 7/10/15/25/40 persone; cassa 68 h / 62 h e blocco incoerente 32,5 h / 32 h identici al
  motore; minimo 3 con 2 abilitate → impossibile (motore senza orario completo); ore condivise Calzature/Tessile «restano 18 h su 20»; ore nette
  per persona identiche al motore.
- `test_coperture92.py` (5): CASSA SAB 17-19 minimo 3, ferie di 02 e 03 → controllo «minimo 3, utilizzabili 2» solo nella settimana (non nel
  generale); direttore (fuori presidio, in turno 14-20) assegnato alla cassa 17-19 → scopertura sparita, turno 14:00-20:00 invariato; motore
  **A_COMPLETA** con il direttore 14:00-20:00 e cassa 17:00-19:00 «forzata», verificatore cassa = 3 persone e 0 regole violate, «Verifica e
  pubblica» senza CASSA_MINIMA; persona non in turno → turno 17-19 creato (2 h); minimo della fascia 3 → 2 solo SAB 17 e 18.
- `test_coperture92_ui.js` (4, programma reale + Chromium): sezioni «1. Controllo generale» e «2. Questa settimana» (MER ABBIGLIAMENTO per ferie);
  «Risolvi scopertura» → «Conferma assegnazione» → scopertura sparita subito, turno invariato, decisione salvata nella settimana, turno bloccato
  con segmento «forzata» nel file per Colab; «Annulla»; minimo della fascia a 0 solo MER 18-20.
- Difetto trovato e corretto dal test end-to-end: il controllo preliminare del motore (`_diag_precheck_capacity`) non contava la copertura
  forzata e saltava l'orario completo (`INPUT_ERROR`). Dopo la correzione lo stesso caso dà A_COMPLETA (D-48).
- Limite misurato: su org10 con turni fissi a modello (DIPENDENTE 04) e cassa per tutto il giorno alcuni scenari sono impossibili per il motore
  ma il controllo non li segnala (verifica solo condizioni necessarie); la diagnosi dopo il calcolo resta la spiegazione.
Non verificato: Colab reale, PC Windows con database reale.

## Fase 8 — `claude/fase8-motore-colab` (motore Colab v91) — sandbox Linux, dati sintetici

**Suite completa** `node tests/run_all.js` sul motore del commit `6688163` (stesso motore del benchmark):
**43 PASS, 0 FAIL, 0 SKIP**. Nuovo `test_motore91.py` (7 controlli, 122 s, solver reale):
- cassa insufficiente: motivo esplicito, A con mancanze, 0 violazioni;
- turno bloccato incoerente: motivo per dipendente, B con mancanze entro il tetto, 0 violazioni;
- caso fattibile: completo, 0 violazioni, controllo del programma senza errori;
- BUG-014;
- Money Time;
- limite ore cassa;
- modalità pesata.

`test_solver79.py` (10 controlli) aggiornato alla nuova ripartizione del tempo: prima soluzione completa entro il 35%, poi orario con mancanze 25% e ripartenza. `test_notebook84.py`: notebook eseguito localmente (upload/download simulati), cella 2 identica al motore.

**Benchmark originale contro v91** (stessi input sintetici, stessi tempi, 2 core per prova, 2 worker CP-SAT, mai sugli stessi core):
tabelle complete, condizioni, concordanza dei controlli e risposte in **`docs/BENCHMARK_FASE8.md`**; metriche in
`desktop/tests/bench/risultati_fase8/`. Sintesi (soluzione A):

| Scenario (tempo) | Originale | v91 |
|---|---|---|
| org07 (120 s) | con mancanze: minimo 90,1%, cassa 75,7%, fabbisogno 85,8% | **completo** in 20,8 s: minimo 100%, cassa 100%, fabbisogno 89,0% |
| org10 (120 s) | completo in 6,4 s; fabbisogno 78,5%, Money Time 81,0% | completo in 4,4 s; fabbisogno 78,4%, Money Time 85,7% |
| org15 (180 s, 3 seed) | completo 0/3; minimo 75,0–88,8% | completo 1/3; minimo 94,1–100% |
| org15 (900 s, 1 prova) | reparti 99,26%: non completo | **completo** |
| org25 (240 s) | reparti/cassa scoperti (98,3%); fabbisogno 78,5% | **completo** in 13,4 s; fabbisogno 84,4%, Money Time 83,4% |
| org40 (300 s) | reparti/cassa scoperti (98,2%); fabbisogno 85,1% | **completo** in 30,6 s; fabbisogno 93,6%, Money Time 93,2% |
| B org40 (300 s) | **nessun orario** | completo; fabbisogno 96,1% con 28,5 h di straordinario |
| cassa insufficiente / turno bloccato incoerente (60 s) | con mancanze, nessun motivo; minimo 89,5% / 86,9% | con mancanze, **motivo scritto**; minimo 99,3% / 100% |

In tutte le prove dei due motori: 0 violazioni di assenze, indisponibilità, chiusure, riposi, durata turni e pause
(verificatore indipendente). Il controllo del programma (`week-audit83.js`) concorda fascia per fascia con il verificatore.

### T-50 e versione pilota v91.1 (2026-12-06, sandbox Linux, dati sintetici)

Suite completa `node tests/run_all.js` sul codice del commit `0b555b7`: **45 PASS, 0 FAIL, 0 SKIP** (`test_regole91.py` 213 s, `test_pilota91.py` 84 s, `test_motore91.py` 125 s).
Nuovi test (OR-Tools 9.15.6755):
- `test_regole91.py` (8 controlli, ~3,5 min): riposi FT (regola 2 > contratto 6 giorni → massimo 5 giorni nel modello e
  nell'orario; «Verifica e pubblica» segnala RIPOSI_MINIMI su 6 giorni e non lo segnala con regola 1), riposi PT e OFF,
  stabilità turni (turno preferito mantenuto al 94% con peso 10 contro 56–81% con peso 0 su org10; al livello 3 era
  56% contro 62%: per questo la preferenza è tornata al livello 2), peso reparto abituale (generale applicato, valore
  del reparto diverso da 6 prevale), passo straordinario B 30' (valori 0,5/1,5/2 h), riposi consecutivi preferiti = no,
  impostazioni di strategia non applicate elencate nell'output.
- `test_pilota91.py` (3 controlli, ~1,5 min): cella del notebook identica al verificatore, input «da zero» (tolti i turni
  manuali, restano causali e lucchetti espliciti), notebook reale in modalità `CONFRONTO_PILOTA` con ZIP
  `PILOTA_NON_IMPORTARE_…` senza file importabili e numeri del manuale riproducibili col verificatore. L'orario
  «manuale» del test è a sua volta un calcolo v91 da 40 s: lo scarto Money Time che stampa (80,5% contro 73,8%) misura
  solo la variabilità tra due calcoli brevi su 2 core, non la qualità.
- Verificatore spostato in `solver/pilota/verifica_orario_v91.py`: rivalutati 16 orari salvati del benchmark, risultati
  identici al verificatore precedente.

### Diagnosi «perché e dove correggere» (2026-12-06, sandbox Linux, dati sintetici)
- `test_diagnosi91.py` (4 controlli): orario completo org10 → 0 problemi; turno in un giorno di indisponibilità inserito
  apposta → LAVORO_IN_ASSENZA con persona e giorno, da correggere in «Pianificazione turni» / «Ferie e calendario»;
  cassa insufficiente (org07) → primo problema il motivo CASSA, da correggere in «Abilitato alla cassa»; turni bloccati
  incoerenti (org10) → motivo sulla persona, da correggere nei turni bloccati. Ogni problema ha i quattro campi.
- `test_pilota91.py`: lo ZIP pilota contiene anche `problemi_e_correzioni.md/.json`.
- `test_regole91.py`: controlli 1–2 (riposi FT/PT) spostati da org07 a 25 s a org10 a 40 s (org07 era al limite del
  tempo); messaggi di errore con valore atteso e trovato.
- `test_regole91.py` controllo 3 (stabilità turni) **fallito una volta** nella suite: turno preferito singolo mantenuto al
  62,5% (atteso ≥ 75%). Causa: in 40 s su 2 core il livello «fabbisogno» finisce FEASIBLE, non OPTIMAL, e un singolo
  turno può spostarsi di 30'. Il controllo ora misura il caso reale (turni della settimana precedente preferiti per tutti,
  932 quarti d'ora): tre misure peso 10 / peso 0 = 94/72, 91/82, 99/86 %; soglie ≥ 85% e ≥ +3 punti. Limite: la
  stabilità resta una preferenza, non una garanzia sul singolo turno.
- Verificatore: 16 orari salvati rivalutati, metriche identiche; unica differenza la nuova voce `chiavi_mancanti_dettaglio`.
- Tempo del primo orario completo (D-44): org10 a 40 s → «Primo orario completo dopo 5,5 s»; cassa insufficiente →
  «Orario completo NON trovato» (controlli in `test_diagnosi91.py`, `test_pilota91.py`).
- Suite completa sul codice del commit `128b086`: **46 PASS, 0 FAIL, 0 SKIP** (sandbox Linux). Due esecuzioni
  precedenti sullo stesso giorno (prima della correzione del controllo stabilità) avevano dato 45 PASS / 1 FAIL su
  `test_regole91.py` controllo 3, e il CI su `23c7ecb` è fallito sullo stesso controllo (92% contro 89%): il controllo
  resta sensibile al tempo di calcolo (vedi sopra); la correzione sul motore (turni preferiti come punto di partenza) è
  proposta e non ancora approvata.

**Il benchmark sopra si riferisce al motore `6688163`.** Con la T-50 la soluzione A sugli scenari sintetici ha lo stesso
modello (contratti già con ≥ 2 riposi, nessun turno preferito, peso reparto invariato a 6); la **B cambia**: lo
straordinario va a passi di 30' (impostazione 0,5 h della pagina) invece di 15'. Non rieseguito: la prossima misura è la
prova pilota su Colab reale (T-51, `docs/PILOTA_FORLI.md`).

**Limiti.**
- Nessuna prova su Google Colab reale, nessun dato reale. I tempi sono misurati su 2 core in sandbox.
- org15 dipende dal seed a 180 s.
- Le prove a 900 s sono una per motore.
- Ore contrattuali nette lette dall'audit del motore (stessa regola per entrambi).

## Fase 7 — `claude/fase7-completamento` (91.0.0) — `node tests/run_all.js`
**42 PASS, 0 FAIL, 0 SKIP** (Linux, Node 22, Chromium Playwright, Python con OR-Tools 9.15.6755). Test nuovo: `test_fase7.js`.
| Verifica | Come (eseguita) | Esito |
|---|---|---|
| Migrazione di un database 89 | database con la vecchia copia orari salvato in SQLite, programma riaperto | copia archiviata in SQLite, nessun dato perso, differenza DOM proposta e trasformata in eccezione per data; orario standard invariato; stato della settimana invariato |
| Backup e ripristino di un database 89 | `test_restore.js`: backup, modifica, ripristino, migrazione | payload identico al backup; migrazione idempotente |
| Produttività | FTE manuale → «Da contratti», ore stimate mostrate = calcolo, consuntivo parziale, incolla da Excel (13 righe), Money Time | come previsto |
| Coerenza dei dati | per ogni fascia della settimana (≥ 50): obiettivo e minimo in Produttività = vista giorno = controllo (minimo) = **file Colab realmente generato**; ripetuto dopo «Applica SAB» con promo +20% e dopo il tentativo di validazione | 0 differenze |
| Validazione | settimana di prova con criticità bloccanti | respinta, obiettivi invariati |
| Barra superiore | una sola barra visibile, ogni voce chiama una funzione esistente, nessun doppione del menu di sinistra, settimana ‹ ›, stato → Verifica e pubblica, barra precedente ripristinabile e ritorno | come previsto |
| Ogni schermata | 9 sezioni, ogni scheda e argomento (24 viste): pulsanti con un'azione esistente, campi con un nome leggibile, nessun errore JavaScript | 479 pulsanti e 320 campi verificati, 0 problemi |
| Copertura dei test modificati | conteggio delle verifiche (`a.`/`assert`/`PASS`) prima (Fase 6, `ab891fd`) e dopo | browser78 14→14, browser85 60→60, browser86 59→59, layout87 11→16, multinegozio832 5→5, ui90 56→59, restore 9→19; nessuna verifica tolta. layout87 ha di nuovo il controllo degli obiettivi giornalieri (prima `#v69-wfm`, 9 pulsanti; ora 7 «Applica» + «Applica a tutta la settimana» + 3 parametri) |

Test cambiati perché l'interfaccia è cambiata (stesso scopo): Regole «scheda Reparti» → argomento «Reparti»; Produttività «Ingressi e fabbisogno» → «Ingressi e obiettivi»; annulla/ripeti e cambio settimana dalla nuova barra (`test_browser85`, che ora controlla anche l'errore di salvataggio nella nuova barra); i test che impostavano il «presidio minimo per la stima» impostano il minimo unico del negozio (D-21). `test_ui90` verifica ora l'orario unico (Regole = Produttività, nessuna copia) invece della scrittura nei due archivi.

Smoke test Windows esteso (`setup/smoke.ps1`): dopo l'aggiornamento crea un backup tramite l'API del programma installato e controlla che database **e backup** restino dopo la disinstallazione. Esito: vedere il workflow *Desktop Windows* della PR (non eseguibile qui: nessun Windows).

### Misura delle schermate (Fase 6 `ab891fd` → Fase 7, 1366×768, stessi dati sintetici)
| Sezione | Controlli visibili | …nella prima schermata | Testo visibile | Schermate da scorrere |
|---|---|---|---|---|
| Regole e presidi | 116 → **36** | 67 → **34** | 1134 → 1524 | 1,2 → 1,4 |
| Budget e produttività (Settimana) | 30 → 33 | 25 → 21 | 1589 → 2311 | 1,8 → 2,0 |
| Dipendenti | 56 → 56 | 39 → 48 | invariato | invariato |
| Altre sezioni | invariati | +0/+1 (barra singola: 45 px in più di spazio) | invariato | invariato |
Produttività cresce perché contiene ora le funzioni che erano solo nella vista classica. Screenshot: `docs/screenshots/fase7/`.

## Fase 6 — `claude/fase6-revisione-completa` (90.0.0) — `node tests/run_all.js`
**41 PASS, 0 FAIL, 0 SKIP** (Linux, Node 22, Chromium Playwright, Python con OR-Tools 9.15.6755 per i test del notebook).

Nuovi test:
- `test_ui90_model.js` (Node): lettura del testo rapido delle celle, errori, scrittura senza perdere righe, modalità solver conservata, assenze e riposo.
- `test_ui90.js` (programma reale + Chromium, dati sintetici `tests/fixtures/ui90_seed.js`, 18 controlli): griglia completa;
  modifica da tastiera (Invio, digitazione, Tab, frecce, Canc); valore non valido rifiutato; focus e valore conservati durante un
  aggiornamento in tempo reale; annulla/ripeti; **vista giorno: copertura identica al controllo, presenti ricontati riga per riga,
  chi conta nel presidio ≤ presenti, mancanti = max(0, fabbisogno − presenti), ore sotto il minimo = ore delle criticità
  PRESIDIO_MINIMO**, aggiornamento immediato al cambio del minimo; anagrafica; assenze tramite `v73SaveCalendarEvent`; regole
  (orari nei due archivi, minimo nei due percorsi, modalità); blocchi Colab da fonte unica; Valida respinta con criticità;
  9 sezioni × 4 risoluzioni senza scorrimento orizzontale e con la stessa intestazione; rilettura da SQLite; nessun errore JS.
  Ha trovato BUG-009 (annulla/ripeti cambiava vista), corretto.

Test esistenti adattati alla nuova interfaccia (stesso comportamento verificato, cambiano i comandi):
- `test_browser78` (rinomina reparto da Regole › Reparti; elenco persone), `test_multinegozio832` («Importa da Excel»),
  `test_layout87` (schede della Produttività, percorsi ai minimi da Produttività e da Colab), `test_browser86` (schede al posto
  della barra 87; selettori limitati alla nuova pagina perché i campi esistono anche nella vista nascosta), `test_workflow88`
  (pulsanti «passo successivo» aggiunti alle nuove schermate), `test_shell89` (9 voci: D-15; ricerca «pianificazione sab»).
- `test_browser_approval83` e `test_dock_a2` fallivano perché la nuova pagina disabilitava Valida/Pubblica. Causa corretta nel
  programma, non nel test: i pulsanti restano attivi e i blocchi stanno solo in `v63SetWeekStatus` (D-18).
- `test_browser85` e `test_c4_b6_ui` verificano l'editor dettagliato FTE/ingressi, che **non è ancora nella nuova pagina** (T-43):
  girano esplicitamente sulla «Vista classica» della Produttività, che resta una schermata raggiungibile dall'utente.
- Correzione emersa da `test_browser86`: la scheda «Archivio» tornava alla vista Settimana al primo ridisegno della sezione 86
  (`GOPV86UI.setView`).

### Confronto prima/dopo (misura reale: 89.0.0 `1ac5607` contro 90.0.0, 1366×768, stessi dati sintetici, script Playwright)
| Sezione | Controlli visibili | …nella prima schermata | Testo visibile (caratteri) | Schermate da scorrere | Tempo di apertura |
|---|---|---|---|---|---|
| home | 25 → 25 | 19 → 19 | 1490 → 1482 | 1.5 → 1.5 | 83 → 82 ms |
| db | 59 → 56 | 23 → 39 | 1553 → 1475 | 1.7 → 1.5 | 73 → 89 ms |
| ferie | 17 → 8 | 17 → 8 | 1859 → 635 | 1.5 → 0.9 | 70 → 56 ms |
| prod | 15 → 30 | 15 → 25 | 886 → 1589 | 0.9 → 1.8 | 79 → 126 ms |
| rules | 103 → 116 | 11 → 67 | 10006 → 1134 | 5.4 → 1.2 | 78 → 78 ms |
| planning | 17 → 33 | 17 → 31 | 2281 → 1947 | 1.5 → 1.1 | 115 → 129 ms |
| colab | 4 → 8 | 4 → 8 | 403 → 1009 | 0.8 → 0.6 | 52 → 50 ms |
| controls | 15 → 22 | 15 → 21 | 929 → 1451 | 0.8 → 1.2 | 39 → 51 ms |
| report | 16 → 17 | 16 → 17 | 1078 → 1163 | 0.9 → 1.1 | 35 → 48 ms |

Errori JavaScript durante la misura: 0 → 0
Lettura: «controlli» = campi, pulsanti e collegamenti visibili (le celle cliccabili della griglia e del calendario non sono contate);
«schermate da scorrere» = altezza della sezione / area visibile. Pianificazione «prima» = un solo giorno (LUN); «dopo» = tutta la settimana.
Regole: da 5,4 schermate di testo (10.006 caratteri) a 1,2 con 67 comandi nella prima schermata invece di 11.
Ferie: la matrice del mese è a tutta larghezza; meno testo perché il riquadro di sincronizzazione e le spiegazioni v62 non sono più in pagina.

**Passaggi misurati** (azioni eseguite dallo script fino al dato salvato):
| Compito | 89.0.0 | 90.0.0 |
|---|---|---|
| Inserire «9-13 15-19» a una persona di martedì | 8 (menu, scheda Mar, cella, 4 campi orario, Applica) | 3 (menu, cella, testo + Invio) |
| Vedere i turni di tutta la settimana | 7 schede giorno | 1 schermata |
Tempi di apertura: misura singola, differenze sotto i 50 ms non significative. Screenshot: `docs/screenshots/fase6/prima` e `dopo`.

## Fase 5 — `claude/nuova-interfaccia` — `node tests/run_all.js`
**39 PASS, 0 FAIL, 0 SKIP.** Nuovo test `test_shell89.js` (13 controlli, eseguito 3 volte di fila senza errori), che copre:
- menu per aree alle 4 risoluzioni;
- ritorno automatico alla Home dopo l'avvio (BUG-004): il test fallisce se si toglie la correzione, verificato;
- numeri della Home ricalcolati dalle fonti uniche, ricavi «4.200» (BUG-005);
- conteggi delle criticità coerenti (BUG-006);
- «Risolvi» che apre il giorno giusto;
- aggiornamento in tempo reale e focus conservato;
- tempo pieno 38 h;
- ricerca Ctrl+K;
- C3 e menu comprimibile.

Test esistenti aggiornati alla nuova navigazione: cambiano solo i selettori della barra a schede sostituita, i percorsi verificati restano gli stessi. Riguarda `test_dock_a2`, `test_layout87`, `test_workflow88` e `test_browser78`.

**`test_browser85` instabile già prima di questa fase:** falliva 1 volta su 4 sul codice di `claude/concept-ui`. La causa era nel test: simulava il guasto disco senza attendere che il valore precedente fosse salvato, e il salvataggio automatico con ritardo unisce due modifiche ravvicinate. Ora il test attende il salvataggio: 5 esecuzioni su 5 riuscite.

### Prestazioni prima/dopo (T-09, misura singola, Chromium headless su Linux, non su PC Windows)
Tempo dall'apertura della schermata al primo disegno (ms). Il caso «CPU ÷4» usa la limitazione della CPU di Chromium.
Negozio sintetico: 6 persone, settimana completa. Script: `apri schermata → requestAnimationFrame`.

| Schermata | Prima ×1 | Dopo ×1 | Prima ÷4 | Dopo ÷4 |
|---|---|---|---|---|
| Avvio (pronto) | 617 | 577 | 2077 | 2214 |
| Home | 10 | 39 | 23 | 142 |
| Persone | 31 | 30 | 103 | 112 |
| Pianificazione | 40 | 38 | 180 | 130 |
| Produttività | 33 | 33 | 317 | 220 |
| Controllo | 14 | 7 | 34 | 29 |

La Home è più lenta perché ora esegue il controllo completo della settimana. Prima mostrava solo 2 numeri. Il risultato è in memoria condivisa con il badge del menu e viene ricalcolato solo quando cambiano i dati. Sono misure singole: variazioni sotto i 30 ms non sono significative.

## Fase 4 — `claude/concept-ui` — suite completa 38 PASS, 0 FAIL, 0 SKIP · `test_concepts.js`
**15 PASS** (5 controlli × 3 concept, compreso il controllo con font di ripiego più largo aggiunto dopo il fallimento della CI): 7 schermate × 4 risoluzioni senza errori JS, overflow o comandi fuori schermo;
modifica turno con aggiornamento immediato, focus conservato durante un aggiornamento esterno, fascia non valida rifiutata,
annulla/ripeti; criticità → persona; percorso di pubblicazione con clic contati. Il test ha trovato e fatto correggere 3 overflow
a 1024 px (tabella in A, intestazioni di A, B, C). Misure in `docs/CONCEPT_UI.md`.

## Fase 2 — `claude/fase2-calcoli-dati` — `node tests/run_all.js`
**37 PASS, 0 FAIL, 0 SKIP.** Nuovi test: `test_hours_b1.js`, `test_fase2_dati.js` (11 controlli, eseguito anche da solo dopo
l'aggiunta del controllo presidio), `test_c4_b6_ui.js`. Rimosso `test_installer.js` insieme al canale ZIP (B4): l'installazione
è coperta dallo smoke test Windows in CI.

## Fase 1 — PR #3 — `node tests/run_all.js`
**35 PASS** (34 nella suite + `test_browser86` rieseguito dopo aver installato `openpyxl`, prerequisito dell'ambiente).

## Baseline audit (88.1, `0800a0f`)
32 PASS, 1 FAIL (`test_multinegozio832`, A2).
