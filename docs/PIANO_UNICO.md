# PIANO UNICO DI SVILUPPO — Gestione Orari PV

Documento di riferimento permanente (deciso da Marco l'8/12/2026). Sostituisce come elenco di lavoro i piani sparsi nei thread.
I dettagli tecnici restano in `TASKS.md`, `DECISIONS.md`, `BUGS.md`, `TEST_REPORT.md` e nei documenti di `docs/` citati.
Ultimo aggiornamento: 08/12/2026 sera.

## 0. Regole di lavoro (vincolanti)

- Un solo sviluppo, sequenziale, per priorità. Nessun thread parallelo, nessun agente in parallelo.
- Nuove segnalazioni di Marco: si registrano qui (§7), si verifica se già presenti, si assegna priorità. Si sviluppano solo quando Marco lo chiede.
- Test mirati durante lo sviluppo; suite completa solo prima della consegna.
- Un solo installer, un solo notebook, un solo report a fine ciclo. Nessuna versione intermedia.
- Nessun merge su `main` senza autorizzazione esplicita di Marco.
- Vincoli permanenti di prodotto: generazione solo su Google Colab (niente OR-Tools sul PC), un negozio per installazione, nessun dato reale nei test pubblicati, preservare DB e storico, non perdere correzioni già fatte.

## 1. Stato dell'integrazione

| Elemento | Stato |
|---|---|
| Versione unica di collaudo | Branch `claude/project-thread-z54xd1` → PR verso `claude/project-thread-fkjob5` (PR #18 → `main`) |
| PR #18 (base) | Contiene #13–#17, #19–#23. App 95.0.0, motore v96.1. Aperta, non unita su main |
| PR #24 Colab cartella unica / trascinamento (T-200) | **Integrata** l'8/12 sera. 2 test PASS |
| PR #25 Copertura per reparto in Pianificazione (T-280) | **Integrata** l'8/12 sera. 2 test PASS |
| Branch rotazioni/versioni (T-260…T-263, `1mb3p3`) | **Integrato**. Protocollo dati PD-3. 2 test JS PASS |
| Branch calendario annuale (T-330, `fjqqyz`) | **Integrato solo il motore a strati** (`calendario330.js`). Manca l'interfaccia. Test PASS |
| Indicatori / presidio ottenibile (T-220, `wmeaa0`) | **Perso**: il branch non era stato pubblicato prima del blocco. Da rifare (punto P2-6) |
| Fix «Failed to fetch» (ID 300–309) | **Perso** (lavoro non pubblicato). Causa nota. Da rifare (P0-1) |
| Turni manuali / pausa 1 h (ID 310–329) | **Perso** (solo analisi). Da rifare (P0-2) |
| Motore qualità (ID 240–259) | Mai pubblicato. Da fare (P2) |
| PR #1–#17 | Superate dalla #18: da chiudere senza merge dopo l'unione della #18. #2 (audit) e #9 (Codex) restano fuori |
| Notebook | NB-96.2 (motore v96.1, protocollo dati 3) |

## 2. Fatto e dentro la versione unica (da collaudare da Marco)

| Area | Cosa | Rif. |
|---|---|---|
| Domeniche | Motore v94: domenica obbligatoria/IMPOSSIBILE spiegato; domeniche e sabati liberi decisi dal motore senza proposte; «—» invece di «riposo»; max 2 domeniche/mese | T-61, T-64, T-70, D-73 |
| Zucchetti | Controlli fissi spiegati, formato data unico, export solo da settimana validata/pubblicata | T-65, D-66 |
| Turni A/B/C | Errori e2/u2 = ordine fasce (non formato); errori raggruppati con «Correggi»; «Normalizza» solo su richiesta | T-66, BUG-017 |
| Presidi per reparto | Schermata elenco + pannello, fasce minimo/desiderato per tipo giorno, copia, migrazione; motore v95 | T-67, D-68 |
| Settimane | Selettore, fasi A–G, criticità per tipo, settimana vuota senza falsi bloccanti | T-69 |
| Interfaccia | Viste classiche rimosse, tempo pieno in Regole › Negozio, menu «Altro», Release da tag | T-160…T-163 |
| Colab import | Registro calcoli, ZIP diretto, import tutto-o-niente, monitoraggio e arresto intelligente | T-120 |
| Curva / Money Time | Obiettivi per fascia dalla curva anche senza budget, Money Time unico, grafici e confronto prima/dopo, motore v96.0 | T-100 |
| Equità | Pianificato ≠ presidio, equità proporzionale, preferenze riposo, cambio anno, report equità | T-140, T-141 |
| Reparti | Elimina reparto con spostamento persone, «Le ore bastano?», copertura ridotta % per reparto (motore v96.1), menu ripulito | T-180, T-182 |
| Colab file | Cartella unica, «Copia percorso», trascinamento, risultato riconosciuto dall'id del calcolo | T-200, D-200…D-204 |
| Copertura per reparto | Presidio generale/per reparto, matrice giorno 15 min, dettaglio reparto, sposta per fascia, matrice settimanale, filtri griglia, reparto effettivo | T-280, D-280/281 |
| Rotazioni | Catena multi-settimana testata, turni manuali nel motore (36/36), protocollo dati numerato e controllo compatibilità | T-260…T-263 |
| Calendario | Motore a strati generale→periodo→settimana→festività→giorno, budget giornaliero, settimane validate fissate (solo logica) | T-330 |

## 3. Piano residuo in ordine di priorità

Stato: ☐ da fare · ◐ in corso · ☑ fatto (in attesa di collaudo).
Origine: R1 = report collaudo 07/12 mattina; R2 = revisione v95 07/12 (45 punti); R3 = secondo collaudo 08/12 (25 punti); R4 = integrazione 08/12 (17 punti); M = messaggi brevi 08/12.

### P0 — Bloccanti

| ID | Requisito | Origine | Stato |
|---|---|---|---|
| P0-1 | **Salvataggio e integrità DB.** Causa nota: il processo locale (node) si chiude con la finestra aperta (spegnimento dopo 5 min senza segnali/standby, finestra nera chiusa). Interventi: server che non si spegne con la finestra aperta; «salvato/validato/pubblicato» mostrato solo dopo conferma di scrittura, altrimenti si torna allo stato precedente; copia di recupero delle modifiche non salvate e ricollegamento automatico; barra rossa con cosa fare; nessuna richiesta persa con richieste simultanee/timeout; backup, cambio settimana, storico. Test: salva, chiudi, riapri, server spento | R4.1, M | ☑ |
| P0-2 | **Turni manuali = decisione del direttore.** Mai errori bloccanti per preferenze; Colab distribuisce solo le ore residue (riposi, mattine/pomeriggi, spezzati, aperture/chiusure, presidi). Distinguere: inderogabile / obbligatoria configurata / preferenza / decisione manuale. Caso RISPOLI (32,8 h > 32 → «impossibile») nel programma e nel motore. Non modificare turni manuali bloccati | R4.10, R3.15, M | ☑ |
| P0-3 | **Pausa di 1 h ≠ spezzato.** (fatto: classificazione e regola; nelle proposte generate da Colab il «turno con pausa» resta da abilitare in P1-2) Classificazione unica continuato / pausa breve / pausa 1 h / spezzato con soglia esplicita e configurabile; durata minima delle singole fasce (3 h) preferibile con casella quando la pausa è ≤ 1 h; non confondere durata giornaliera e del segmento. Stessa classificazione in programma, motore, controlli, storico, report | R4.11, R3.10–11, M | ☑ |
| P0-4 | **«Mancanza certa» solo se dimostrabile** rispetto ai vincoli effettivi; mai per preferenze o turni manuali. Falsi blocchi di generazione eliminati | R4.13, M | ☑ |

### P1 — Funzionalità fondamentali

| ID | Requisito | Origine | Stato |
|---|---|---|---|
| P1-1 | **Messaggi d'errore chiari**: cosa, perché, dati interessati, se blocca davvero, dove, come, conseguenze; pulsante diretto; ricontrollo automatico dopo la correzione | R4.13, R1.4, M | ☑ schede per gruppo in «Verifica e pubblica» (T-69) + «Blocca?» e «Se resta così», tutti i 41 codici spiegati, blocco di validazione spiegato per gruppo (D-323, test_messaggi323) |
| P1-2 | **Regole turni configurabili**: durata min/max giornaliera e per fascia, pause min/max, definizioni mattina/pomeriggio/spezzato/continuato, min/max tipologie settimanali, aperture, chiusure, riposi, giorni consecutivi; generali / contrattuali / individuali; Obbligatoria/Preferibile/Disattivata solo dove ha senso; inderogabili non disattivabili; solo regole che il motore legge | R4.12, M | ◐ pausa breve anche nei turni generati (D-324), riposo 11 h sempre obbligatorio (D-326), massimo chiusure/aperture/mattine/pomeriggi per persona generale + scheda (D-325). Restano: durata massima per parte, minimi per tipologia, livello «contratto» |
| P1-3 | **Copertura reparti**: presidio ideale/minimo, fasce obbligatorie/preferenziali, soglia accettabile configurabile (nessun valore predefinito imposto), % su ore-persona senza compensare tra fasce, fasce inderogabili al 100% anche con soglia più bassa, fabbisogno originale sempre visibile | R4.6, M | ☑ (soglia % per reparto T-180, senza compensazione tra fasce — verificato; fasce «Sempre 100%» D-320) |
| P1-4 | **Controllo preventivo reparti prima di Colab**: per reparto ore richieste/disponibili, deficit, copertura massima, soglia, fasce critiche, esito; persona non contata in due reparti; mancanza certa ≠ rischio; alternative confrontabili (fasce, minimi, abilitazioni, soglia, straordinari, eccezione di settimana); nessuna riduzione automatica | R4.7, R2.15–16 (T-164) | ☑ «Le ore bastano?» in Regole (T-180) + tabella per reparto e alternative in «Prepara la settimana» (D-322, test_reparti322) |
| P1-5 | **Elimina / archivia reparto**: verificare elimina (anagrafica, competenze, regole, turni futuri, storico, report); storico non perso; funzione «Archivia reparto» | R4.9, M | ☑ elimina (T-180) + «Archivia…» / «Ripristina» (D-321, test_reparti321_ui) |
| P1-6 | **Calendario annuale unico** (architettura comune generale→periodo→settimana→giorno, provenienza del valore visibile, settimane validate/pubblicate congelate) per: **aperture** (viste settimana/mese/anno, straordinarie, festività mobili, stagioni, copia, replica anno successivo), **budget giornaliero** (mese/anno, incolla da Excel, import/export, totali, quadratura, ufficiale vs stimato, calendario commerciale vs solare), **ingressi**, **Money Time** (profili mensili/stagionali, giorno, eccezioni, eventi, promo, auto/manuale/misto, ereditato vs personalizzato), **presidio generale** e **per reparto** per periodo | R4.2–5, R4.16, M | ◐ schermata «Calendario annuale» (D-335…D-339): aperture, festività, budget giornaliero, Money Time, presidio generale per periodo/settimana/giorno. Restano: presidio per reparto per periodo, importazione Excel completa (oggi incolla + esporta CSV), profili ingressi modificabili da qui |
| P1-7 | **Pulizia vecchie funzionalità**: audit completo menu generale, «Altro», pulsanti/impostazioni duplicati, finestre avanzate, funzioni senza implementazione; spostare il necessario nella nuova interfaccia. Decisioni punti A–H di `docs/MENU_E_SCHERMATE_VECCHIE.md` | R4.15, M, R2.35 | ☑ D-349: A, B, D, F, G applicati; C in parte (etichetta); E, H residui (docs/MENU_E_SCHERMATE_VECCHIE.md) |

### P2 — Qualità degli orari e indicatori

| ID | Requisito | Origine | Stato |
|---|---|---|---|
| P2-1 | Distribuzione commerciale: spostare ore verso il weekend dove i vincoli lo permettono; scomposizione dello scostamento per causa | R3.7 | ◐ D-346: scomposizione per causa fatta (minimi, persone e ore disponibili, obiettivi a mano, calcolo Colab); spostamento verso il weekend: l'obiettivo ora resta entro il massimo ottenibile (P2-2). Resta da misurare sul collaudo reale se il weekend è ancora sotto quota per scelta del motore |
| P2-2 | Presidio realisticamente ottenibile (6 livelli: ideale, budget, stimato, massimo ottenibile, inviato al motore, pianificato); non soddisfabile vs migliorabile | R3.8 | ◐ D-342: livelli ideale/budget/stimato/obiettivo/pianificato già presenti (T-100); aggiunto massimo ottenibile per giorno e per fascia, stimato che rispetta le ore massime al giorno, mancanze divise in migliorabili e non ottenibili. Resta: quota «persa per preferenze» (serve un secondo calcolo) |
| P2-3 | Confronto grafico ingressi/presidi (media, giorno, settimana, confronto giorni; due scale; snapshot del calcolo; media solo giorni aperti) | R3.9 | ☑ verificato (T-100): 4 modalità (settimana, media, giorno, confronto tra giorni), due scale, fotografia del calcolo, media sui soli giorni aperti; test_curva100_ui |
| P2-4 | Equità settimanale tipologie (mattine, pomeriggi, spezzati, continuati, aperture, chiusure) tra comparabili; categoria principale + attributi | R3.10 | ☑ D-343: già in v96 mattine/pomeriggi/spezzati/aperture/chiusure tra confrontabili; aggiunti i continuati intermedi nel motore; indicatore con la stessa classificazione e dettaglio di chi ne fa di più/di meno |
| P2-5 | Spezzati lunghi solo se servono e distribuiti equamente; verificare incentivi nel motore | R3.11 | ☑ D-344: verificati gli incentivi (nessun premio con l'obiettivo gerarchico); trovato che uno spezzato lungo costava 2 contro 40 di una persona in più nel reparto, quindi il motore spezzava pur di usare meno persone. Costo portato a 50. Equità spezzati tra confrontabili già attiva |
| P2-6 | Indicatori distinti al posto del punteggio unico (vincoli, commerciale, Money Time, reparti, equità sett./annuale, continuità, preferenze); indisponibile ≠ 0/100; reparti non controllati ≠ 100%; verificatore indipendente pct_ccnl | R3.17–18 | ☑ D-340: 10 indicatori distinti nel motore e nella scelta A/B, nessun voto unico. Il presidio ottenibile per fascia resta in P2-2 |
| P2-7 | Compattezza reparti calibrata su apertura, presidio, durata turni (es. Cassa 22 h con max 2 persone impossibile) | R3.16 | ☑ D-345: «massimo persone preferite» alzato per giorno al numero necessario (ore richieste del reparto ÷ ore massime al giorno), dichiarato nel risultato (compattezza_calibrata_v97) |
| P2-8 | Preferenze di riposo: distinguere vincolo / preferenza / suggerito; peso maggiore se non peggiora la copertura; motivazione dei non rispettati | R3.14, T-63 | ☑ D-347: tre tipi già distinti (R = vincolo, preferenza, nessuna proposta automatica per decisione di Marco 07/12); peso già al livello del fabbisogno (T-140); aggiunto il motivo di ogni preferenza non rispettata (turno a mano, chiavi, minimo di presidio con fascia, giorni di contratto, scelta per l'obiettivo) nel risultato e nell'indicatore |
| P2-9 | Scelta della soluzione finale: conservare i migliori intermedi, gerarchia/tolleranze tra fasi, eventuali alternative commerciale vs equilibrio senza nuovi calcoli lunghi | R3.19 | ◐ verificato: l'obiettivo gerarchico conserva sempre la soluzione migliore del livello precedente (un livello successivo non può peggiorarlo; se non trova nulla resta la precedente); tolleranza sul fabbisogno già configurabile (0–5%). Da decidere con Marco: proporre anche l'alternativa «solo commerciale» (soluzione del livello fabbisogno) accanto a quella finale |
| P2-10 | Monitoraggio: copertura reparti, equità, preferenze, spezzati, miglioramento per fase; provvisorio vs verificato; niente dashboard duplicata | R3.20 | ◐ (T-120) |
| P2-11 | Rotazioni annuali e weekend: memoria annuale compensa le settimane pesanti; nuovi assunti proporzionati; storico anni precedenti separato | R3.12–13 | ◐ (T-260/T-262: simulazione da completare) |
| P2-12 | Test comparativi su organici sintetici (traffico weekend/mattina/pomeriggio/uniforme, multicompetenza, esclusi, fissi, manuali, ferie, nuovi assunti, cambio anno); catena input→…→storico | R3.22 | ☐ (T-264) |
| P2-13 | Produttività e budget: Excel annuale, FTE/ferie/ricavi budget e consuntivo, zero ≠ vuoto, virgola/punto, formato italiano | R2.31 (T-165) | ☑ verifica D-348: vuoto ≠ zero, virgola/punto, migliaia italiane per ingressi e importi (ambiguità «1.234» segnalata come errore negli importi generici), aggiunto «€ 2.500» incollato da Excel |
| P2-14 | Aggiornamento automatico di tutte le schermate dopo ogni modifica (indicatori, grafici, presidi, criticità) senza perdere il focus | R2.32, R3.6 (T-165) | ◐ |

### P3 — Rifiniture

| ID | Requisito | Origine | Stato |
|---|---|---|---|
| P3-1 | Verifica finale punti R2.25–29 (Prepara la settimana, turni A/B/C, stati, settimane, Zucchetti) | R2 (T-165) | ☐ |
| P3-2 | Test instabile `test_regole91` (soglia motore) | interno | ☐ |
| P3-3 | Rimozione codice legacy nascosto (renderer v62–v75) con test su stampe ed export | T-41, T-41b | ☐ |
| P3-4 | Firma digitale dell'installer (serve certificato o Azure di Marco) | T-10 | in attesa di Marco |
| P3-5 | Usabilità generale e coerenza grafica (R1.8, R2.35) | R1, R2 | ◐ |

### Chiusura del ciclo

Un installer Windows, un notebook Colab, un report delle modifiche, un elenco criticità residue, un riepilogo dei test (suite completa + prove operative). Poi collaudo di Marco e, solo con il suo ok, merge della PR #18 su `main`.

## 4. Collaudi a carico di Marco (dopo la consegna del ciclo)

**Primo punto del collaudo 97 (decisione Marco 09/12): velocità del motore su Colab con l'organico di Ravenna.** Su
CircleCI (CPU ~2,4 volte più lenta di GitHub Actions: `test_solver79` 11,3 s contro 4,7 s) lo scenario sintetico Ravenna
(33 persone) non trova l'orario completo in 120 s e il ripiego «con mancanze» esce quasi vuoto (minimi 0,3%). Misurato
anche qui su CPU rallentata: stesso esito con il motore di inizio ciclo (5698f72^, minimi 3,6%) → non è una regressione
del ciclo, è sensibilità alla velocità della CPU. Su CPU veloce il primo orario completo arriva tra 29 e 112 s (2 thread).
Da misurare su Colab gratuito (2 CPU): tempo al primo orario completo con il tempo massimo realmente usato; se resta
lento, intervento sul motore (ripiego con mancanze che non deve uscire quasi vuoto; ricerca della prima soluzione).
Fino ad allora i test di prestazione del motore (`test_curva100.py`, `test_equita96.py`, `test_copertura180.py`) su
CircleCI girano in uno step separato **non bloccante** (soglie invariate, esito in Artifacts `risultati-test/prestazioni`).

T-62 domeniche · T-68 migrazione reparti · T-101 curva su copia DB Ravenna · T-142 taratura equità · T-181 soglia reparto · T-281 matrice reparti dopo import · prova Colab reale del notebook con trascinamento · decisioni A–H del menu vecchio.

## 5. Test eseguiti

| Data | Cosa | Esito |
|---|---|---|
| 08/12 (CI PR #18, 7400e4e) | Suite completa | 75/75 PASS |
| 08/12 (PR #23) | Suite completa | verde, installer run 48037501300 |
| 08/12 sera, P0-2/3/4 | `test_manuali310.py`, `test_rules.js`, `test_esiti93_ui.js`, `test_esiti93.js/.py`, `test_prepara94.js`, `test_prepara94_ui.js`, `test_ui90_model.js`, `test_fattibilita92.py`, `test_diagnosi91.py`, `test_manuali260.py`, `test_notebook84.py`, `test_motore91.py`, `test_presidi95.py`, `test_copertura180.py`, `test_solver79.py` | 15/15 PASS (2 test aggiornati: si aspettavano il vecchio blocco) |
| 08/12 sera, P1-3/P1-5/P1-4/P1-1 | `test_reparti320.py`, `test_reparti321_ui.js`, `test_reparti322.js`, `test_messaggi323.js` (nuovi) + `test_presidi95.js`, `test_reparti95_ui.js`, `test_reparti180_ui.js`, `test_prepara94.js`, `test_prepara94_ui.js`, `test_esiti93_ui.js`, `test_salvataggio300_ui.js`, `test_turni95_ui.js`, `test_zucchetti95.js`, `test_groups77.js`, `test_multinegozio832.js`, `test_dock_a2.js`, `test_settimane95*.js` | tutti PASS (test_presidi95: corretto il contratto di `reqAt`) |
| 08/12 sera, P1-2 parte 1 | `test_pausa324.py` (nuovo) + `test_manuali310.py`, `test_esiti93.py`, `test_manuali260.py`, `test_pilota91.py`, `test_rules.js`, `test_esiti93_ui.js` | PASS. `test_equita96.py` fallisce anche sul commit precedente in questo ambiente (4 CPU, sensibile ai tempi: «MARIO non lavora la domenica»): da ricontrollare nella suite completa in CI |
| 08/12 sera, P1-2 parte 2 | `test_regole325.py` (nuovo), `test_rules.js` (32), `test_ui90.js`, `test_ui90_model.js`, `test_people82.js`, `test_reparti95_ui.js`, `test_curva100.js`, `test_zucchetti95.js`, `test_prepara94.js`, `test_messaggi323.js`, `test_manuali310.py`, `test_pausa324.py`, `test_notebook84.py`, `test_fattibilita92.py` | tutti PASS |
| 08/12 sera, P1-6 | `test_calendario335_ui.js` (nuovo), `test_calendario330.js`, `test_reparti180_ui.js`, `test_ui90.js`, `test_shell89.js` (aggiornato: 10 voci) | tutti PASS |
| 08/12 notte, P2-3/P2-13 | `test_productivity86.js` (+3), `test_separators871.js`, `test_fase2_dati.js` | PASS |
| 08/12 notte, P2-8 | `test_preferenze347.py` (nuovo), `test_indicatori340.py`, `test_equita96.py` (1 fallimento di tempi «MARIO domenica», già noto, ripassato), `test_curva100.py`, `test_notebook84.py` | PASS |
| 08/12 notte, P2-1 + test CI | `test_curva100.js` (+1), `test_curva100_ui.js` (+1); `test_presidi95.py`, `test_curva100.py` con tempo scalato | tutti PASS |
| 08/12 notte, P2-5/P2-7 | `test_spezzati344.py` (nuovo) + regressione motore: `test_curva100.py`, `test_equita96.py`, `test_indicatori340.py`, `test_pausa324.py`, `test_reparti320.py`, `test_copertura180.py`, `test_solver79.py`, `test_motore91.py`, `test_presidi95.py`, `test_manuali310.py`, `test_regole325.py`, `test_notebook84.py` | 13/13 PASS |
| 08/12 notte, P2-4 | `test_indicatori340.py` (+2), `test_equita96.py` (ora PASS anche in questo ambiente), `test_curva100.py`, `test_regole325.py`, `test_pausa324.py`, `test_manuali260.py` | tutti PASS |
| 08/12 notte, P2-2 | `test_curva100.js` (+3), `test_curva100_ui.js` (+1), `test_productivity86.js`, `test_calendario330.js`, `test_fase2_dati.js`, `test_prepara94.js`, `test_prepara94_ui.js`, `test_reparti322.js` | tutti PASS |
| 08/12 notte, P2-6 + correzione prestazioni | `test_indicatori340.py`, `test_indicatori340.js` (nuovi), `test_curva100.py` (corretto: fixture con vecchio protocollo; nuova guardia minimi ≥ 50% in 60 s), `test_pausa324.py`, `test_manuali310.py`, `test_regole325.py`, `test_reparti320.py`, `test_calcoli96_ui.js`, `test_curva100.js`, `test_curva100_ui.js`, `test_notebook84.py`, `test_pilota91.py`, `test_solver79.py` | tutti PASS |
| 08/12 sera, P0-1 | `test_salvataggio300_ui.js` + regressione mirata (`test_browser_approval83`, `test_lock82`, `test_restore`, `test_settimane95_ui`, `test_bridge78`, `test_database`, `test_fase7`) | 8/8 PASS |
| 08/12 sera, dopo l'integrazione | Test mirati: `test_colab200.py`, `test_colab200_ui.js`, `test_reparti280.js`, `test_reparti280_ui.js`, `test_versioni260.js`, `test_memoria260_ui.js`, `test_calendario330.js`, `test_calcoli96.js`, `test_curva100.js` | 9/9 PASS |

La suite completa si esegue solo prima della consegna del ciclo.

## 6. Modifiche fatte in questo ciclo (sviluppo unico)

- 08/12 sera: integrati nella versione unica PR #24, PR #25, T-260…T-263, motore calendario T-330. Creato questo piano.
- 08/12 sera, P0-1 (salvataggio): server avviato in background senza finestra «node» (chiuderla spegneva tutto); niente più chiusura dopo 5 min senza segnali (standby/Edge): ora 8 h e l'attesa riparte dopo uno standby; richiesta troppo grande = messaggio 413 invece di connessione chiusa; «Failed to fetch» tradotto in «il programma in background non risponde»; barra rossa fissa con cosa fare e «Riprova ora»; copia di recupero (IndexedDB) delle modifiche non salvate, proposta alla riapertura con backup prima del ripristino; ricollegamento = salvataggio automatico di quanto rimasto indietro; validazione/pubblicazione: finestra bloccata finché il database conferma, altrimenti stato precedente e messaggio, e la validazione annullata non viene mai salvata dopo. Test `test_salvataggio300_ui.js` (6 controlli).

- 08/12 sera, P0-2/3/4 (turni a mano, motore **v97 in sviluppo**): il turno scritto a mano è una decisione del direttore. Motore: le regole organizzative (spezzato fino a 6 h, pause, parti minime, durata min/max) sui turni bloccati diventano avvisi; resta bloccante solo il blocco oltre 6 h senza pausa (legge) e l'11 h di riposo se attivo; le ore residue sotto il turno minimo restano non pianificate con avviso (prima: «impossibile dimostrato»). Classificazione unica continuato / turno con pausa (≤ 60', configurabile) / spezzato / spezzato lungo (≥ 120'); nuova regola «Turno con pausa breve» in Regole › Spezzati (parti minime preferibili, «Obbligatoria» per renderle vincolanti), letta dal motore e dai controlli. Programma: «Prepara la settimana» e il controllo prima di Colab mostrano questi casi come «Avviso · turno a mano» che non blocca; «Verifica e pubblica» li riporta tra gli avvisi; scrivere un turno in griglia lo segna come manuale anche se era di Colab. Strumento `tools/sync_notebook.py` (motore e verificatore copiati nel notebook). Test: `test_manuali310.py` (9), `test_rules.js` (+4), `test_esiti93_ui.js` aggiornato al nuovo comportamento.
- 08/12 sera, P1-3: fasce «Sempre 100%» per reparto (colonna nella tabella fasce di Regole › Reparti): con copertura ridotta accettata quella fascia resta al minimo pieno, nel motore (vincolo) e in «Verifica e pubblica» (blocco). La percentuale era già calcolata senza compensare tra fasce (min(persone, minimo) per quarto d'ora): verificato. Test `test_reparti320.py` (senza la casella il mattino scende a 1/3, con la casella resta 3/3).
- 08/12 sera, P1-5: «Archivia…» accanto a «Elimina reparto…» (Regole › Reparti). Il reparto esce da regole, presidio e Colab ma resta in `reparti_archiviati` con fasce, opzioni, persone principali (spostate nel reparto scelto) e abilitazioni sospese; «Reparti archiviati» → «Ripristina» riporta fasce e abilitazioni (rifiuta se esiste già un reparto con lo stesso nome). Settimane passate e report non cambiano. Test `test_reparti321_ui.js` (anche dopo salvataggio e riapertura).
- 08/12 sera, P1-4: «Prepara la settimana» mostra prima di Colab la tabella «Reparti: le ore bastano per i minimi?» (richieste, coperte al massimo, mancanti, % massima, soglia accettata, esito Coperto / Entro la soglia / Mancanza certa / A rischio). Per ogni reparto scoperto: alternative confrontabili con l'effetto in ore (copertura ridotta, minimi o fasce, abilitare altre persone, straordinario B, eccezione di settimana) e pulsante alle regole del reparto. Nessuna riduzione automatica. Test `test_reparti322.js`.
- 08/12 sera, P1-1: ogni gruppo di criticità in «Verifica e pubblica» dice anche se blocca davvero (sì/no, quanti casi) e cosa succede se resta così. Il messaggio «Validazione/Pubblicazione bloccata» non è più un elenco di righe: per ogni gruppo titolo, perché, esempio, cosa fare, dove, e il rimando al pulsante «Correggi»; dichiara che nessun dato è stato modificato. Il codice REPARTO_SOTTO_MINIMO_ACCETTATO ora ha la sua spiegazione. Test `test_messaggi323.js` (verifica che nessun codice del controllo resti senza spiegazione).
- 08/12 sera, P1-2 (parte 1): «turno con pausa» anche nei turni generati da Colab (motore: una pausa fino a «pausa breve» non è uno spezzato, la regola «niente spezzato fino a 6 h» non vale, ogni parte almeno 2 h salvo «parti obbligatorie», leggera preferenza per il turno continuo); stessa regola nel controllo finale del motore, nel verificatore Colab (cella 3) e in «Verifica e pubblica»; regola «Disattivata» = comportamento precedente. BUG-324: un turno solo «preferito» che violava una regola rendeva IMPOSSIBILE la settimana: ora è un avviso e Colab lo adatta. Test `test_pausa324.py` (09-11 / 12-15 generato; disattivata e parti obbligatorie: non generato; preferito non conforme: orario prodotto). Notebook sincronizzato.
- 08/12 sera, P1-2 (parte 2): riposo di 11 h sempre obbligatorio (Regole lo mostra «Sempre obbligatoria»; motore, controllo preventivo e «Verifica e pubblica» ignorano un vecchio «Disattivata»); ferie, indisponibilità e formazione lo erano già. Nuova regola «Massimo per tipologia di turno» (Regole › Spezzati): massimo per persona a settimana di chiusure, aperture, mattine, pomeriggi (0 = nessun limite), Obbligatoria/Preferibile/Disattivata; valore personale nella scheda (Dipendenti › «Limiti personali per tipologia di turno», vuoto = regola generale); motore (vincolo o penalità, mai sotto i turni già scritti a mano), «Verifica e pubblica» (TIPOLOGIA_OLTRE_MASSIMO con spiegazione). Test `test_regole325.py`, `test_rules.js` (+2).
- 08/12 sera, P1-6: nuova voce A · Configurazione › «Calendario annuale» sul modello a strati già integrato (T-330), come nel mockup approvato. Viste Anno / Mese / Settimana; schede Orari, Budget ricavi, Ingressi e Money Time, Presidio generale, Tutto; ogni valore mostra la provenienza (G, P periodo, F festività, S settimana, D giorno, E evento del giorno) e «Senza: …». Giorno: apertura/chiusura (evento del libro annuale, quindi letto da controllo, Colab e produttività), budget ufficiale, presidio minimo e desiderato, Money Time; «Ripristina ereditato». Periodi: crea/modifica/elimina/ordina, orari per giorno, presidio, desiderato, Money Time; sovrapposti: vince il più corto (o l'ordine). Festività per nome (chiuso / orario speciale, Pasqua compresa). Budget: incolla da Excel (date in una settimana validata o righe non valide: nulla salvato), totali mese solare, commerciale e anno, esporta CSV; vista settimana con ufficiale vs stimato e quadratura. Copia sull'anno successivo con conferma delle eccezioni del giorno. Settimane validate/pubblicate: 🔒 sola lettura (valori fotografati). Corretto `parsePaste`: una data scritta male non viene più letta come valore. Test `test_calendario335_ui.js`; `test_shell89.js` aggiornato (10 voci).
- 08/12 notte, P2-6 (D-340): la scelta A/B non mostra più il punteggio /100. Mostra 10 indicatori separati per A e B con la differenza: regole obbligatorie rispettate (solo turni generati; gli scostamenti nei turni a mano sono contati a parte come decisione del direttore), presidio minimo, obiettivo commerciale, Money Time, minimi di reparto, ore di contratto, equità della settimana tra persone confrontabili (scarto massimo), equità annuale, riposi preferiti, turni senza cambio reparto. «Non disponibile» con il motivo quando il dato non si calcola (mai 0% o 100% di comodo). Risultati di versioni precedenti: si mostrano gli indicatori che contengono. Verificatore Colab (cella 3): nuovo «Persone senza violazioni di regole obbligatorie (%)». Test `test_indicatori340.py/.js`.
- 08/12 notte, correzione P1-2 (BUG-341): il turno con pausa nei turni generati creava variabili per ogni persona e giorno; sul negozio sintetico da 33 persone il calcolo di 60 s scendeva dal 85% allo 0% dei minimi. Ora il turno con pausa si valuta solo nei giorni in cui la persona ha un'indisponibilità oraria (il caso reale: «non posso 11-12»); `turno_con_pausa_generati: 'sempre'` lo estende a tutti. Minimi tornati all'84%. Trovato anche: `test_curva100.py` falliva dall'integrazione T-260 (fixture con vecchio protocollo), corretto.

- 08/12 notte, P2-2 (D-342): presidio realisticamente ottenibile. Trovato nel test: con le ore massime al giorno (8 h) il sabato chiedeva 155 h di obiettivo ma con le persone presenti se ne possono ottenere al massimo 136 h; Colab non poteva raggiungerlo. Ora il presidio stimato (e quindi l'obiettivo automatico) rispetta anche le ore massime al giorno di ciascuno. Nella curva: nuova riga «Ore massime ottenibili» per giorno (in arancio se l'obiettivo la supera, es. per un valore scritto a mano) e criticità OBIETTIVO_OLTRE_OTTENIBILE prima del file per Colab. Nel confronto prima/dopo: le ore-persona mancanti sono divise in «migliorabili» (c'erano persone presenti) e «non ottenibili» (oltre le persone presenti); fotografie vecchie: non calcolabile.
- 08/12 notte, P2-4 (D-343): l'equità della settimana tra persone confrontabili (stesso contratto, giorni, disponibilità weekend e chiavi) ora comprende anche i continuati intermedi, oltre a mattine, pomeriggi, spezzati (categoria principale) e aperture, chiusure (attributi). L'indicatore «Equità della settimana» usa la stessa classificazione del motore e dice quali tipologie superano lo scarto di 1 e chi ne fa di più o di meno. Nota: sul negozio sintetico con 20 s di calcolo lo scarto arriva a 3; con 60 s è 1 (100%). Il tempo di calcolo conta.
- 08/12 notte, P2-5/P2-7 (D-344, D-345): sul negozio sintetico (6 persone, 60 s) gli spezzati lunghi passano da 11 a 7 a parità di copertura (minimi 100%, reparti 100%, obiettivo commerciale 97,4% → 96,9%). Causa: nel livello «qualità» uno spezzato lungo costava 2, una persona in più nel reparto 40; ora lo spezzato costa 50 e si usa solo se serve davvero. Compattezza dei reparti calibrata: se le ore richieste dal reparto in un giorno non si coprono con il numero di persone preferito (es. 22 h con massimo 8 h a testa e «massimo 2 persone»), il motore usa il numero necessario (3) e lo dichiara nel risultato invece di spezzare i turni o lasciare scoperto.
- 08/12 notte, P2-1 (D-346): nella curva, sotto le quote, «Perché le ore non seguono gli ingressi»: per ogni giorno lo scostamento tra quota ore e quota ingressi diviso per causa (minimi di presidio, persone e ore disponibili, obiettivi a mano e arrotondamento, calcolo Colab), in punti di quota con il valore in ore di un punto; le voci sommano esattamente allo scostamento. CI GitHub: su c991fac 94/96; i 2 test restanti (test_curva100, test_copertura180) avevano tempi fissi troppo corti per 2 CPU (anche il motore precedente oscillava tra 3% e 91% dei minimi in 60 s): ora usano GOPV_TEST_TIME_SCALE come gli altri. Le esecuzioni su fe5ff13 non sono partite per un problema di fatturazione GitHub Actions (da sistemare da Marco).
- 08/12 notte, P2-8 (D-347): per ogni riposo preferito non rispettato il risultato di Colab dice il motivo, verificato sull'orario: turno scritto a mano, unica persona con le chiavi, minimo di presidio (fascia e persone rimaste), giorni disponibili pari ai giorni di contratto, oppure scelta del calcolo per l'obiettivo commerciale/equità con il minimo già garantito. Il motivo compare nella nota dell'indicatore «Riposi preferiti rispettati» nella scelta A/B (senza nomi: il file Colab usa pseudonimi).
## 7. Registro nuove richieste di Marco

| Data | Richiesta | Già presente? | Priorità | Stato |
|---|---|---|---|---|
| 09/12 | Configurazione CircleCI di partenza (functions, Smarter Testing) su branch separato `circleci-project-setup`, pipeline che passa | No (oggi CI su GitHub Actions, bloccato dalla fatturazione) | Richiesta esplicita, fuori dal piano P | Superata dalla richiesta successiva: CircleCI integrato nella PR #26 (`.circleci/config.yml`, trigger `run-ci`) |
| 09/12 | CircleCI: unico FAIL `test_curva100.py` (minimi 0%); analizzare stato del solver, thread 2 vs 4, stabilità; non abbassare la soglia; modalità diagnostica per un solo test | No | P0 (blocca l'installer) | Fatto: BUG-351 thread limitati alle CPU, workflow `diagnosi-test` |
| 09/12 | CircleCI terzo run: 3 FAIL di prestazione (curva100, equita96, copertura180) anche con 2 thread. Decisione Marco (opzione A): sbloccare l'installer, test di prestazione non bloccanti, velocità del motore su Colab = primo punto del collaudo 97 | No | P0 | Fatto (v. §4) |
| 10/12 | Revisione completa dell'interfaccia (layout, bottoni, funzioni, semplicità) | In parte (§8 Versione definitiva) | v. §9 | Approvata da Marco e **fatta** (UX-01…UX-21, §9), in attesa dell'installer e del collaudo |
| 10/12 | Export per Colab: se manca «Potenza di calcolo» scrive `n_workers` 8 (`index.html:15606`, `cfg.n_workers||8`) invece del predefinito 2; il motore lo riduce comunque alle CPU disponibili (BUG-351) | No | P3 | Corretto nell'intervento UX (fallback 2; predefinito B unificato a 12 min) |
| 09/12 | Valutazione post-97 di Marco (v. §8): non distribuire ancora; prima collaudo 97, raccolta anomalie, poi un unico intervento consolidato | In parte (P2-9…P2-14, P3-3, P3-4) | v. §8 | Registrato, nessuno sviluppo avviato |
| 10/12 | Excel anagrafica: foglio «Reparti» (nome, presidio minimo/desiderato, fasce per giorno, regole obbligatorie/preferenziali, copertura minima accettata, esclusione dal presidio commerciale, impostazioni del reparto); import nell'ordine reparti → dipendenti → abilitazioni secondarie → turni A/B/C; reparti sconosciuti nell'anagrafica = proposta di creazione con conferma (oggi `people82.js` dà un errore «Reparto non configurato» per ogni riga); export che ricostruisce tutta l'anagrafica del negozio; anteprima, duplicati, salvataggio atomico, test su DB vuoto | In parte (prima solo fogli «Dipendenti» e «Turni ABC») | Via di Marco 10/12 («fallo») | **Fatta** (T-267): `app/anagrafica98.js`, fogli «Reparti», «Fasce reparto», «Regole reparto» nel modello (`tools/genera_modello_anagrafica.js`) e in «Esporta anagrafica in Excel»; reparti mancanti = un avviso + conferma; reparti esistenti = differenze + conferma; nome reparto = chiave (si rinomina nel programma). Test `test_anagrafica98.js`, `test_anagrafica98_ui.js` (DB vuoto) |
| 10/12 | CircleCI su e589fbf: 100 PASS, 1 FAIL `test_regole91.py` (stabilità turni peso 10: 75% contro soglia 85%; motore e test non toccati, passato nel run precedente). Decisione Marco (scheda): la quota di turni mantenuti va tra i test di prestazione non bloccanti | Sì | P0 (blocca l'installer) | **Fatto**: nuovo `test_stabilita91.py` (soglie invariate: ≥ 85% e +3 punti) in `GOPV_TEST_PRESTAZIONI`; in `test_regole91.py` resta bloccante il controllo funzionale (peso nel modello, orario completo). In sandbox: 92% contro 80% |
| 11/12 | Dati annuali: l'import di ingressi/produttività non funziona come atteso; il trascinamento del file non va e l'area è piccola. Vuole **un unico Excel annuale «totale»** (aperture e chiusure, budget settimanale/giornaliero, ingressi per fascia, produttività/obiettivi, Money Time, eventi e festività, presidi per periodo, ecc.) compilabile anche da un'AI e reimportabile in un colpo solo (anteprima, conferma, salvataggio unico), come l'anagrafica T-267; di conseguenza rivedere menu e impostazioni (dove si scarica/importa, schermate doppie Budget/Calendario) | In parte (modello «Produttività annuale» GOPV86 con Budget, Consuntivo, Ingressi mese×fascia×giorno, Eventi; calendario annuale con incolla budget; nessun file unico) | Marco: «ok parti rifai tutto» | **Fatto (T-268)**: Excel dell’anno unico `app/annuale98.js` (Giorni, Settimane, Ingressi, Periodi, Festività), anno letto dal file, anteprima e salvataggio unico, trascinamento in area grande; pannello in Calendario annuale e Budget › Archivio. File di Marco non disponibile: import verificato con file sintetici |
| 11/12 | **File Excel master unico** (precisazione di Marco): un solo file con fogli per argomento che unisca anagrafica (dipendenti, contratti, reparti, fasce e regole reparto, abilitazioni, turni A/B/C) ed Excel dell'anno (orari negozio, ingressi, budget ricavi, produttività, periodi, festività). Si scarica, lo compila Marco o un'AI, si ricarica: il programma importa quello che trova; celle e fogli vuoti lasciano invariato il dato esistente; più file (anche di anni futuri) riconosciuti e assorbiti ognuno nel suo anno; l'inserimento manuale nelle schermate resta | In parte: due file separati, anagrafica (T-267) ed Excel dell'anno (T-268), stesso motore di lettura e anteprima | Marco: «ok fallo aggiorna tutto» | **Fatto (T-269)**: `app/master98.js`, `docs/EXCEL_UNICO.md`; Configurazione › Excel unico del negozio, 18 fogli, più file/anni, istruzioni per l'AI |
| 11/12 | Collaudo 97 in corso: alcuni menu e pannelli vengono coperti da altre parti dell'interfaccia e diventano illeggibili (sovrapposizioni / livelli) | Da riprodurre: servono schermata e risoluzione | Da decidere con Marco | **Fatto** 11/12 (T-270): Ferie e assenze, avviso finestra bloccata, legenda presidio; controllo automatico di tutte le schermate |
| 11/12 | Colab: caricamento del file e monitoraggio stanno in fondo alla pagina, bisogna scorrere tutto: spostarli all'inizio | Notebook NB-97.0 | Da decidere con Marco | **Fatto** 11/12 (T-270): istruzioni in cima, celle ①–⑤ con codice nascosto, caricamento e cruscotto nella cella ④, note in fondo |
| 11/12 | Pianificazione turni › Giorno › Presidio per reparto: la griglia con i numeri per fascia di 15 minuti è troppo piccola, va ingrandita. Nello screenshot la legenda si sovrappone alla scritta «persone assegnate per fascia di 15 min», che è un caso concreto della segnalazione sui pannelli coperti. Visto anche: il messaggio «Il browser ha bloccato la nuova finestra. Apri manualmente colab.research.google.com» resta sopra il pannello di destra | Screenshot di Marco (Ravenna, 16/12/2026, 1920 px) | Da decidere con Marco | **Fatto** 11/12 (T-270): griglia a tutta larghezza con righe e numeri più grandi, legenda su una riga sua, dettaglio sotto; falso avviso «finestra bloccata» tolto |
| 11/12 | Stampe: la finestra «Stampa / Esporta PDF» (Verifica e pubblica) è da rendere più intuitiva, e va rivisto tutto ciò che si stampa nel programma. Nello screenshot: ogni voce ha due pulsanti (Stampa + PDF), i colori sono incoerenti (viola, verde, blu, grigio) e la grafica è quella vecchia (v6x). Le voci sono: fogli giornalieri, tutti i giorni, riepilogo, note turni, produttività, calendario ferie del mese, PDF per dipendente, DB dipendenti. Anche qui l'avviso «browser ha bloccato la nuova finestra» resta sopra il resto | Screenshot di Marco | Da decidere con Marco | **Fatto** 11/12 (T-270): finestra unica «Stampa e PDF» (`app/stampe98.js`), un pulsante per documento, anagrafica pulita; inventario `docs/STAMPE.md` |
| 11/12 | **Resoconto settimane**: una vista d'insieme con lo stato di ogni settimana: da fare, in lavorazione, pubblicata (preventivo) o consuntivata. Dopo la pubblicazione Marco deve poter modificare e salvare l'orario (malattie, richieste dell'ultimo minuto) senza perdere la versione pubblicata. Così il programma conosce lo storico reale (versione finale = consuntivo) e mostra le differenze tra pubblicato e consuntivo | In parte: fasi A–G per settimana (weeks95), archivio settimane, storico turni, «modificata» dopo la validazione, Report e storico. Mancano la vista d'insieme e la coppia pubblicato/consuntivo per ogni settimana | Da decidere con Marco | **Fatto** 11/12 (T-271): Controllo di gestione › Resoconto settimane (`app/resoconto99.js`), preventivo conservato, conferma consuntivo, differenze |
| 11/12 | **Alternativa reale a Colab**: calcolo del motore OR-Tools in locale sul PC, dentro il programma (pulsante «Calcola», nessun file da caricare né scaricare). Prima una prova dei tempi sul PC di Marco (stesso scenario del collaudo, es. Ravenna). In alternativa valutare un server cloud a noleggio | No (oggi solo Colab; il motore è Python + OR-Tools) | Da decidere con Marco dopo la prova dei tempi | Registrata, **non avviata**: dopo le modifiche del collaudo 11/12 in corso |
| 11/12 | **Ferie e PAR a budget per mese fiscale** (totale negozio, non per persona né per reparto): ore a budget inseribili per mese e, se serve, per settimana commerciale, sia nell'Excel unico sia a mano nel programma. Nell'Excel unico, un foglio con le ore di ferie/PAR a budget da smaltire per mese fiscale (date di inizio e fine configurabili, es. 1–31 marzo). Il programma le confronta con ferie e PAR inseriti nel calendario e mostra il delta positivo o negativo con un alert sulle ore che mancano o restano da pianificare. Opzionale: ripartire il budget ferie dell'anno fiscale sui mesi e sulle settimane commerciali, dividendo in proporzione ai giorni le settimane a cavallo tra due mesi fiscali | No (oggi ferie solo nel calendario, nessun budget ferie per mese) | Da decidere con Marco | Registrata, **non avviata**: attende il via di Marco |
| 13/12 | **Giorni non retribuiti con spunta manuale, riposi compresi** (es. aspettativa): voce da spuntare a mano sui giorni del periodo. Proposta: tipo di assenza «Non retribuito» in Ferie e assenze con periodo dal–al (spunta giorno per giorno per le eccezioni); nel periodo la persona non è disponibile e le ore dovute scendono con la stessa regola dei giorni fuori contratto (AU-06, D-307), riposi compresi senza contarli due volte; non conta come ferie né nell'equità; causale propria nel CSV Zucchetti. | Sì: il tipo «Assenza non retribuita» si registra su tutti i giorni del periodo, riposi compresi; storico come le ferie (scelta Marco 13/12: nessun debito) | — | **Fatto 13/12**: corretto il conto del giorno chiuso dentro il periodo (programma lo toglieva due volte, motore mai); `test_nr_riposi.js`, `test_nr_riposi_motore.py`. Nessun tipo nuovo: si usa «Assenza non retribuita» (causale Zucchetti ANR) |
| 14/12 | **Audit coerenza risorse su 98.4.0** (8ac006e): 1 permessi orari contati come giornata intera (ferie100); 2 attività controllate solo all'inizio; 3 attività nei giorni chiusi ignorate; 4 regole chiavi «off» ancora applicate (stato regole da centralizzare per tutte le regole); 5 bilancio che compensa tra fasce della matrice. Poi modello condiviso della disponibilità, test di proprietà e ≥1000 combinazioni, Playwright store manager, suite completa, prestazioni prima/dopo. Nessuna funzione nuova | No (difetti di calcolo) | P0 | **Fatto** 14/12 (98.5.0): CR-01…CR-14 corrette, modello condiviso `disponibilita100.js`, test di proprietà, percorso Store Manager in 23 passi; report `docs/AUDIT_COERENZA_RISORSE.md`. Da fare: run-ci (Marco), collaudo |
| 14/12 | **Audit «coerenza simultanea» su 98.5.0** (10630c9): A1 attività simultanee, A2 attività + presidio, A3 reparti ≠ cassa, A4 chiavi + attività senza apertura/chiusura; flusso per quarto d'ora condiviso, fasce discontinue, direttore, prima/dopo ferie e sostituzioni, verificatore 5000 combinazioni, proprietà, Playwright 18 passi. Branch dedicato, PR senza merge | No (difetti di calcolo) | P0 | **Fatto** 14/12 (98.6.0): CS-01…CS-08, report `docs/AUDIT_COERENZA_SIMULTANEA.md`. Da fare: decisione merge nella PR #26, run-ci (Marco), collaudo |
| 14/12 | **Anno solo fino al 2028** (Configurazione › Excel unico del negozio, 98.5.0): il selettore Anno mostra una finestra fissa anno corrente −1…+2 (2025–2028), in `master98.panelHtml` e uguale in `annuale98.panelHtml` (Excel dell'anno). Il resto del programma non ha limiti (import Excel accetta 2000–2100, calendario per data) | No (limite di interfaccia) | P3 | **Non da fare** (Marco 14/12: «va bene così»): la finestra avanza da sola ogni anno |
| 15/12 | **Totale negozio nel Presidio per reparto** (vista Giorno): riga con le persone presenti per fascia di 15 minuti, «la somma dei reparti» | Sì (piccola) | P2 | **Fatto** 15/12 (T-291): riga TOTALE NEGOZIO = persone fisiche in turno, contate una volta (chi è in un'attività fuori reparto è presente; il dettaglio lo dice); `test_reparti280_ui` |
| 15/12 | **Revisione completa UX/UI e semplificazione** (blocchi A–F): A audit, anomalie 3.1 budget giornaliero, 3.2 reparto segnaposto, 3.3 FTE budget mancante, 3.4 produttività provvisoria, 3.5 coerenza risorse, mappa funzioni, architettura, design system; B Home, menu, percorso 4 fasi, Pianificazione settimana/giorno, coperture integrate; C–F dopo la valutazione delle anteprime | Sì (autorizzata) | P0 | **A+B consegnati** 15/12 (bdece14, 936919f, docs): anteprime a Marco; C–F in attesa della sua valutazione. Niente merge/run-ci/installer senza ok |
| 16/12 | Stampa degli orari con il dettaglio per dipendente (cosa fa e quando: orario, reparto per fascia, attività) e stampa per reparto | In parte: «Un giorno»/«Tutti i giorni» (persone raggruppate per reparto principale, solo orari) e «Organizzazione delle attività» (per giorno). Mancano: foglio per persona con reparto per fascia e attività; stampa per reparto con chi c'è fascia per fascia (anche chi arriva da altri reparti) | Marco 16/12 «vai» | Fatto (stampe98.js: Foglio per dipendente, Presenze per reparto) |
| 17/12 | **Revisione straordinaria** (blocchi A–F, 9 anomalie su 98.6.0/46a5bf1, consegna in 18 punti) | Sì | P0–P2 | **Fatta 17/12** (RS-01…RS-16, 98.7.0 / motore v98.5): registro `docs/REVISIONE_STRAORDINARIA.md`, proposte `docs/PROPOSTE_RS.md` |
| 17/12 | **Pacchetto «Confronto_Orari_PV»** (anomalia 10, 6 progetti open source, esperimenti A/B) | Sì | P1–P3 | Anomalia 10 = RS-13; 01/02 lato server/dati vecchi = RS-14/15; confronto e licenze `docs/CONFRONTO_OPEN_SOURCE.md`; RS-16 dal confronto; esperimenti A/B dietro opzioni spente (risultati nello stesso documento) |
| 17/12 | **Verifica esterna 98.7.0**: Annulla dopo l'importazione dell'Excel unico → 0 dipendenti salvati | Sì | P0 | **Fatta 17/12** (RS-18): riprodotta (33 → 0 anche nel database), corretta, `test_rs18_annulla_ui.js` |
| 17/12 | Verifica esterna: produttività provvisoria con 4 h su 941 mostra «57.664,5 €/h · 0%»: mostrare la % di completamento (0,4%) e rimandare il valore €/h finché non è significativo | No | P2 | Verificata vera (Home, Budget e produttività, Pianificazione). Da fare su richiesta |
| 17/12 | Verifica esterna: Home ancora «a checklist» → indicatori grandi (ore contratto/pianificate/residue, produttività, copertura vendita, criticità) + grafico fabbisogno vs ore pianificate | No | P3 | Registrata, proposta grafica da approvare |
| 17/12 | Verifica esterna: Pianificazione, alcuni nomi troncati, indicatori in alto piccoli, copertura commerciale e dei reparti direttamente nella griglia | No | P3 | Registrata, proposta grafica da approvare |
| 17/12 | Verifica esterna: smartphone, testata taglia pulsanti, settimana non leggibile | No | P3 | Registrata (PC prioritario) |

## 8. Valutazione post-97 e prossimo ciclo (registrato 09/12, nessuno sviluppo avviato)
Decisione di Marco: niente nuove richieste di sviluppo finché la 97 non è collaudata; poi **un unico intervento consolidato**.
Obiettivo del prodotto: ciclo settimanale semplice e affidabile = configurazione annuale → preparazione settimana → controllo
preventivo → generazione Colab → verifica/pubblicazione/Zucchetti → memoria storica.

**Ordine dei cicli**
1. **97 – Stabilizzazione**: CircleCI verde, installer, collaudo reale delle correzioni (P0 di questo ciclo).
2. **Completamento funzionale** (versione successiva):
   - Calendario annuale: presidi dei singoli reparti per periodo; import/export Excel completo dei dati annuali; modifica dei
     profili ingressi dal calendario; verifica integrazione budget ↔ ingressi ↔ FTE ↔ presidi ↔ Money Time (nuovo).
   - Money Time: da completare (copertura massimizzata nelle fasce strategiche, coerente col calendario).
   - Regole turni: durata massima della singola fascia di lavoro; minimo di turni per tipologia; **regole per tipo di contratto**
     (FT, PT 30/24/20 h) senza configurare ogni persona (nuovo).
   - Aggiornamento automatico di tutte le schermate e indicatori dopo ogni modifica (= P2-14, da certificare con test).
   - Monitoraggio con tutti gli indicatori durante il calcolo (= P2-10).
3. **Certificazione del motore**:
   - Simulazione automatica su 52 settimane (= P2-11, nuovo test): sabati/domeniche lavorati e di riposo, weekend liberi, WTT,
     mattine/pomeriggi/aperture/chiusure/spezzati, riproporzione per contratto/disponibilità/data di assunzione, ferie, cambio
     anno senza perdita di storico, turni manuali contabilizzati; dimostrare che la memoria migliora le settimane successive
     senza compensazioni eccessive.
   - Scenari sintetici per dimensione/organizzazione nei test automatici (= P2-12): piccolo e poco flessibile (tipo Lugo),
     risorse ridotte (Ferrara), multicompetenza e reparti (Forlì), weekend commerciale (Rimini), stagionalità (Savignano),
     produttività vs copertura (Pesaro), organico numeroso (Ravenna). DB reali solo in copia locale per 2–3 negozi, mai su GitHub.
   - Prestazioni: tempo per arrivare all'orario completo su Colab gratuito (2 CPU) con l'organico di Ravenna, misurato e
     dichiarato (dopo BUG-351 i thread non superano le CPU).
   - Qualità: distribuzione commerciale sugli ingressi, weekend non sottodimensionati, spezzati solo se utili, equità tra
     confrontabili, costo in copertura delle preferenze (già misurato in P2-8: da rendere visibile).
   - P2-9: **terza soluzione rimandata** (decisione Marco 09/12: restano solo A e B).
4. **Versione definitiva**: pulizia grafica (storico turni per persona, backup e ripristino, finestre secondarie, orari in
   formato 24 h ovunque), rimozione codice legacy (= P3-3), controllo di tutti i pulsanti/menu/collegamenti, guida operativa per
   i direttori, firma digitale dell'installer (= P3-4, serve certificato di Marco), compatibilità con i PC aziendali,
   **report diagnostico esportabile senza dati personali** per segnalare malfunzionamenti (nuovo), distribuzione dell'EXE
   senza account GitHub.

## 9. Revisione dell'interfaccia 97.0.0 (richiesta Marco 10/12; ok di Marco 10/12; fatta 10/12)
Dettaglio con screenshot: `docs/AUDIT_UI_97.md` (immagini in project files `audit-ui-97/`). Marco ha risposto «ok» alle proposte UX-01…UX-20 il 10/12 (nell'ordine del §3). Nessuna modifica al codice
prima dell'ok anche sul modello dei salvataggi (UX-21); poi un unico intervento consolidato nell'ordine del §3 di quel documento.

| ID | Sintesi | Priorità |
|---|---|---|
| UX-16 | Pianificazione su settimana vuota: «riposo» ovunque e 74 criticità (difetto) | Alta |
| UX-18 | Valida/Pubblica/CSV Zucchetti attivi su settimana vuota (difetto) | Alta |
| UX-06 | Ore e date in formato italiano ovunque (niente AM/PM) | Alta |
| UX-01, UX-10 | Stato della settimana unico (A–G) e riquadro «Prossimo passo» in Home | Alta |
| UX-02, UX-03 | Un solo posto per ogni dato: aperture/budget/presidio per data nel Calendario annuale; impostazioni del calcolo in Genera con Colab | Alta |
| UX-04 | Azioni distruttive fuori da «Altro», in Backup › Zona pericolosa | Alta |
| UX-19, UX-20 | Report e storico, Backup e ripristino con la grafica nuova | Alta / Media |
| UX-21 | Salvataggi (richiesta Marco 10/12): salvataggio automatico unico, punti di ripristino automatici, ripristino selettivo (settimana, anagrafica, ferie, regole/calendario), cancella settimana e reset totale sicuri in Backup › Zona pericolosa, togliere import/export vecchi. Modello proposto a Marco, in attesa di ok; si fa con UX-04/UX-20 | Alta |
| UX-05, 07, 08, 09, 11–15, 17 | Selettore settimana, gergo, doppioni, test «giro dei pulsanti», schede Dipendenti/Reparti/Budget/Ferie/Colab più semplici | Media / Bassa |

**Stato 10/12: tutte fatte** sul branch `claude/project-thread-z54xd1` (PR #26), commit 5efdd61, a748e0f, 4d43cec, 4a2e826,
9894fe4, 554ea8b, f185917. Test nuovi: `test_ux97.js`, `test_salvataggi97.js`, `test_salvataggi97_ui.js`,
`test_giro_pulsanti97.js` (UX-09). Scelte e differenze rispetto alla proposta (da confermare al collaudo):
- UX-18: «Valida» è disattivato solo quando la settimana **non ha turni**; un orario scritto a mano in fase A–C resta
  validabile (il server ripete i controlli). Anche «Pubblica» è disattivato solo senza turni: la pubblicazione diretta
  (valida e pubblica, con i controlli ripetuti) resta possibile come prima. CSV Zucchetti solo da settimana validata/pubblicata.
- UX-02: il budget della settimana (ricavi, FTE, ferie, straordinari) si inserisce nel Calendario annuale › Settimana
  (anche per settimane diverse da quella aperta); Budget e produttività lo mostra in sola lettura con «Modifica nel
  Calendario annuale». La variazione degli ingressi di una data resta in Budget › Ingressi e obiettivi («Variazione
  ingressi»): il calendario non ha quel dato. Le 4 schede di Budget restano (le due «di inserimento» ora sono di analisi).
- UX-21: punti di ripristino = copie del database (file `.json` accanto con data, motivo, contenuto); conservati ultimi 30 +
  1 al mese per 12 mesi; ripristino selettivo con differenze e punto di ripristino prima; una settimana validata/pubblicata
  va riaperta prima di ripristinarla o cancellarla; dal punto una settimana validata torna in bozza. Reset «tutto tranne
  persone, regole, calendario e budget» oppure «tutto»; conferma scritta (data della settimana / RESET).
- UX-05: un solo selettore (l'etichetta della settimana in alto); nell'elenco solo «aperta» e «da pianificare».
- UX-13: provenienza dei valori nel calendario con simboli (▬ periodo, ★ festività, ◧ settimana, ● giorno, ◆ evento).
- Rinominata «Ferie e calendario» → «Ferie e assenze» anche nei messaggi del verificatore Colab (`verifica_orario_v91.py`,
  cella 3 del notebook): solo testo, nessun cambio di calcolo.

## 10. Consolidamento release candidate 98.0.0 (mandato Marco 12/12; fatto 12/12)
Fasi 1–8 sul branch `claude/consolidamento-rc` (PR verso `claude/project-thread-z54xd1`). Report completo:
`docs/CONSOLIDAMENTO_RC.md`. Anomalie RC-01…RC-09 corrette, RC-09 secondo la scelta di Marco (assenza dopo la
pubblicazione = ore del turno pubblicato). Aperte e registrate, non avviate: M-09, M-10 (T-284). Restano: run-ci e
collaudo di Marco; nessun merge su main senza autorizzazione.

