# TASKS.md — Attività e prenotazioni

Prima di iniziare: verificare qui e nelle PR aperte che l'attività non sia già in carico all'altro agente (vedi `AGENTS.md`).
Owner: `Claude` · `Codex` · `—` (libera). Stato: Da fare · In corso · In revisione (PR aperta) · Fatto (unito).

| ID | Attività | Owner | Stato | Branch / PR |
|---|---|---|---|---|
| T-01 | Fase 1: linea unica, dock avvisi, CI test (A1–A3) | Claude | In revisione | `claude/fase1-consolidamento` · PR #3 |
| T-02 | Fase 2: calcoli, numeri, FTE, versioni, setup, server (B1, B2, B4–B7, C1, C2, C4, C5, C7) | Claude | In revisione | `claude/fase2-calcoli-dati` · PR #4 |
| T-03 | Fase 4: tre concept grafici navigabili + valutazione | Claude | In revisione | `claude/concept-ui` · PR #5 |
| T-04 | Fase 5: nuova interfaccia (concept scelto), Home, design system, C3 | Claude | In revisione | `claude/nuova-interfaccia` · PR #6 |
| T-05 | B3: estrazione progressiva di `v63BuildMaster` / `_v62PrepareExportData` in un modulo con test | — | Da fare | — |
| T-06 | B3: griglia settimanale in modulo dedicato (sostituisce le patch v65/v68 sulla griglia) | Claude | In revisione: nuova griglia in `ui90-planning.js` + `ui90-week-model.js`; resta la rimozione del codice vecchio (T-41) | `claude/fase6-revisione-completa` |
| T-07 | Collaudo su PC Windows reale: setup, aggiornamento da 88.1 (canale ZIP e Inno), Edge, SmartScreen | Marco | Da fare | — |
| T-08 | Collaudo su Colab reale con l'input generato dalla 89 | Marco | Da fare | — |
| T-09 | Test con CPU rallentata e misure prestazioni sulle schermate principali | Claude | Parziale: misure prima/dopo Fase 5 (CPU ×1 e ×4) in `TEST_REPORT.md`; manca un test automatico con soglie | `claude/nuova-interfaccia` |
| T-11 | Griglia settimanale: vista giorno con presidio pianificato/teorico (da concept B), modifica rapida «9-13 15-20», colonna nomi con ore/Δ | Claude | In revisione | `claude/fase6-revisione-completa` |
| T-12 | Rimuovere le attese fisse di 4,2 s dai test browser (non più necessarie dopo BUG-004) | — | Da fare | — |
| T-10 | Firma digitale del setup (riduce SmartScreen) | — | Da valutare | — |
| T-40 | Fase 6: revisione completa di tutte le sezioni (UI 90), test, confronto prima/dopo, installer 90.0.0 | Claude | In revisione | `claude/fase6-revisione-completa` · PR #7 |
| T-41 | Rimuovere i renderer legacy nascosti (griglia v65/v68, liste persone/assenze/regole) dopo il collaudo della 90 | — | Da fare | — |
| T-42 | Orari di apertura in un solo archivio (oggi `scheduler_cfg.*_gg` e `produttivita.orari_apertura_gg`, BUG-007) con migrazione | Claude | In revisione | `claude/fase7-completamento` |
| T-43 | Produttività: portare nella nuova pagina l'editor dettagliato (FTE consolidato «Da DB», ferie/straordinari settimana, grafico presidio, obiettivi giornalieri) | Claude | In revisione | `claude/fase7-completamento` |
| T-44 | Barra superiore storica (Salva, Controllo completo, stato) nel design system; eliminare il doppione «Controllo completo» / «Verifica e pubblica» | Claude | In revisione | `claude/fase7-completamento` |
| T-45 | Collaudo della 90.0.0 su PC Windows reale (griglia, vista giorno, assenze, regole, pubblicazione) | Marco | Da fare | — |
| T-46 | Collaudo della 91.0.0 su PC Windows reale (Produttività, orari e minimo unici, barra superiore, database reale 89/90) | Marco | Da fare | — |
| T-47 | Fase 7: completamento della riprogettazione (Produttività, orari, barra, Regole, coerenza dati, test, installer 91.0.0) | Claude | In revisione | `claude/fase7-completamento` |
| T-48 | Fase 8: revisione del motore Colab (v91 gerarchico), benchmark sintetici 7/10/15/25/40, diagnostica, B con mancanze, Money Time, mappa regole | Claude | In revisione | `claude/fase8-motore-colab` · PR #10 |
| T-49 | PR #9 (Codex, interfaccia, base `claude/fase8-motore-colab`). Ordine: 1) PR #8 → 2) PR #10 (motore, T-48/T-50) → 3) PR #9 ribasata dopo l'unione della #10. Prima dell'unione della #9: ripristinare D-18 (Valida/Pubblica sempre cliccabili, blocco solo in `v63SetWeekStatus`); togliere o marcare come «non attivo» il selettore «Tipo di calcolo» (`solver_strategy.mode`, non implementato nel motore, D-39); i pesi «stabilità turni» e «reparto abituale» oggi non sono a video: se vengono mostrati, sono applicati dal motore (D-37/D-38) | Codex | Da fare (dopo PR #10) | PR #9 |
| T-50 | Regole della pagina rese effettive: riposi minimi FT/PT (motore + controllo), turni preferiti/stabilità al livello 2, peso reparto abituale, passo straordinario B, riposi consecutivi preferiti; opzioni di strategia non implementate dichiarate nell'output. Test `desktop/tests/test_regole91.py` (D-36…D-40) | Claude | In revisione | `claude/fase8-motore-colab` · PR #10 |
| T-52 | Diagnosi «perché e dove correggere» dopo ogni calcolo (notebook + `problemi_e_correzioni.md` nello ZIP), D-43; test `test_diagnosi91.py` | Claude | In revisione | `claude/fase8-motore-colab` · PR #10 |
| T-53 | Tempo del primo orario completo registrato dal motore e stampato dal notebook / confronto pilota (D-44) | Claude | In revisione | `claude/fase8-motore-colab` · PR #10 |
| T-54 | Controllo di fattibilità prima di Colab, generale e della settimana (D-45, D-46); test `test_fattibilita92.py` | Claude | In revisione | `claude/fase9-fattibilita-coperture` |
| T-55 | «Risolvi» su una scopertura: assegna copertura (anche direttore/fuori presidio), modifica richiesta/turno, minimo della fascia; vincolante per Colab e riconosciuto da motore, verificatore e «Verifica e pubblica» (D-47, D-48); test `test_coperture92.py` | Claude | In revisione | `claude/fase9-fattibilita-coperture` |
| T-56 | Collaudo dell'interfaccia «Controllo» / «Risolvi» sul PC con un database reale e una settimana con ferie; prova su Colab reale con una copertura del direttore | Marco | Da fare | — |
| T-51 | Prova pilota su Colab reale, Forlì: una settimana futura preparata a mano, `CONFRONTO_PILOTA` con il notebook della PR #10, nessuna importazione né pubblicazione. Istruzioni e criteri in `docs/PILOTA_FORLI.md`; riportare solo i numeri senza nomi. Preparazione (build v91.1, confronto, test `test_pilota91.py`) fatta da Claude | Marco | Da fare | PR #10 |
| T-57 | Fase 10: esiti del calcolo, importazione sicura, riposo «R», turni manuali nei contatori e nel controllo, storico per anno di riferimento (D-49…D-54); test `test_esiti93.py/.js`, `test_esiti93_ui.js`, `tests/audit_equita/esiti.py` | Claude | In revisione | `claude/fase10-esiti-manuali` · PR #12 |
| T-58 | Checklist Colab reale fase 10 (5 minuti, `docs/AUDIT_EQUITA_ROTAZIONI.md` §23): esito stampato, `esito_A.json` se A non valida, importazione rifiutata senza modifiche, «R» rispettato | Marco | Da fare | `claude/fase10-esiti-manuali` |
| T-59 | Resa grafica della cella «R» (riposo deciso) diversa dalla cella vuota in `ui90-planning.js` (file della PR #9) | Codex | Da fare (dopo PR #9) | — |
| T-60 | Equità proporzionale ai giorni di contratto (criterio C: domeniche, sabati, chiusure, spezzati) e pesi dell'equità; misura con `tests/audit_equita` | Claude | Da fare (fase successiva) | — |
| T-61 | Fase 11: «Prepara la settimana» (controllo copertura, «Risolvi» con prima/dopo, presa d'atto, minimo della fascia, proposte di riposo e domeniche), tempo della prima soluzione completa, correzioni del controllo preliminare del motore, del controllo finale e dell'esportazione subito dopo l'apertura (D-55…D-62); test `test_prepara94.js`, `test_prepara94_ui.js`, `test_prepara94.py` | Claude | In revisione | `claude/fase11-prepara-settimana` · PR #13 |
| T-62 | Collaudo fase 11 su Windows/Edge con il database reale (copia) e su Colab reale: checklist `docs/AUDIT_EQUITA_ROTAZIONI.md` §26 | Marco | Da fare | `claude/fase11-prepara-settimana` |
| T-63 | Preferenza di riposo spesso non rispettata con il peso attuale (equità weekend al livello qualità): decidere se alzarne il peso o spostarla prima degli altri criteri di qualità (oggi vietato cambiare i pesi) | Marco (decisione) → Claude | Da decidere | — |
| T-67 | Fase 12: presidi per reparto a fasce (schermata elenco + pannello, migrazione, motore v95, controlli), D-68; test `test_presidi95.js`, `test_presidi95.py`, `test_reparti95_ui.js` | Claude | In revisione | `claude/project-thread-ifnu2d` |
| T-68 | Collaudo fase 12 con una copia del database: verificare la migrazione dei reparti reali (fasce, target) e un calcolo Colab | Marco | Da fare | `claude/project-thread-ifnu2d` |
| T-64 | Domeniche (D-64): 1) includere il vincolo «domenica lavorata per limite mensile» nel controllo di fattibilità del programma; 2) ripristinare nel test con browser i tre comportamenti della proposta domenicale (preferenza / «R» / cella vuota) con uno scenario in cui la proposta esiste (oggi il test verifica solo che non ci sia proposta per l'unico con le chiavi); 3) valutare se `canOffer` debba bloccare tutte le proposte di domenica quando la domenica ha già un problema non legato al riposo | Claude | Fatto (D-65) | `claude/fase11-prepara-settimana` |
| T-65 | Collaudo 91.0.0 punto 1 e 5 (Esportazione Zucchetti): controlli fissi spiegati, formato data applicato e persistente, stato «pronto» dell’esportazione (D-66) | Claude | In revisione | `claude/project-thread-exp6l1` |
| T-66 | Collaudo punti 3-4: causa del blocco turni A/B/C (BUG-017), normalizzazione sicura, errori di «Prepara la settimana» raggruppati con «Correggi» (D-67); test `test_turni95.js`, `test_turni95_ui.js` | Claude | In revisione | `claude/project-thread-r3f45z` |
| T-69 | Collaudo 91.0.0 punti 5 e 7: selettore settimane con stato e proposta, fasi A–G, criticità per tipo con «Correggi», settimana vuota senza errori bloccanti (test `test_settimane95.js`, `test_settimane95_ui.js`) | Claude | In revisione | `claude/project-thread-oj7tj0` · PR #17 |
| T-70 | Collaudo 95.0.0 (settimana 14–20/12): domeniche decise da Colab senza proposte da scegliere, «—» al posto di «riposo» nella scheda, reparto da assegnare segnalato (D-73); test `test_domeniche_mese.js`, `test_prepara94.js`, `test_prepara94_ui.js`, `test_ui90.js` | Claude | In revisione | `claude/project-thread-fkjob5` |
| T-160 | Revisione v95 punto 35: inventario e rimozione delle viste classiche, funzioni mancanti portate nella nuova interfaccia (D-160); test `test_viste_classiche160.js` | Claude | In revisione | `claude/project-thread-k85vka` |
| T-161 | Revisione v95 punto 30: ore di un tempo pieno e dati del negozio in Regole › Negozio (D-161) | Claude | In revisione | `claude/project-thread-k85vka` |
| T-41b | Rimozione progressiva del contenuto storico nascosto delle schede (renderer v62–v75) funzione per funzione, con test su stampe ed export | — | Da fare | — |
| T-162 | Recupero PR #9: menu contestuali «Altro», Colab con tutti i problemi, disinstallazione separata, ore contratto con decimali | Claude | In revisione | `claude/project-thread-k85vka` |
| T-163 | Punto 40: Release in bozza dal tag con installer versionato e SHA256, guida `docs/DISTRIBUZIONE.md` | Claude | In revisione | `claude/project-thread-k85vka` |
| T-164 | Revisione v95 punti 15–16: diagnostica scoperture di reparto (obbligo/preferenza/impossibile/migliorabile) con apertura della fascia | Claude | Da fare | — |
| T-165 | Revisione v95 punti 25–29, 31–32: verifica Prepara la settimana, turni A/B/C, stati, settimane, Zucchetti, produttività, aggiornamento automatico | Claude | Da fare | — |
