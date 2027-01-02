# Piano di evoluzione intelligente (mandato Marco 12/12/2026)

Documento permanente: è il punto di ripartenza. Ogni ripresa parte da §0 e dalla tabella dello stato (§3).
Base: versione 98.0.0 (consolidamento RC, `docs/CONSOLIDAMENTO_RC.md`), branch `claude/project-thread-z54xd1`, PR #26.

## 0. Punto di ripartenza
- **Ultimo stato:** blocchi A–H completati (98.3.0), resoconto `docs/CONSEGNA_98.md`. Prossimo: run-ci di Marco per l'installer finale, poi collaudo.
- **Prossimo passo:** vedi la prima riga «in corso» o «da fare» in §3.
- **Installer:** uno intermedio dopo i blocchi A–C (decisione Marco 12/12, «ok fai come dici tu»), uno finale dopo D–H.
  Run CircleCI solo quando il blocco è finito: «run-ci» lo scrive Marco.
- **Regole che restano:** niente selettore negozi, niente Python/OR-Tools sul PC, Colab resta il motore, niente cloud
  obbligatorio né servizi a pagamento, nessuna nuova importazione dei dipendenti, nessuna perdita di DB/storico/impostazioni,
  nessuna regola aziendale cambiata in autonomia, niente costo del lavoro, niente simulatore assunzioni né suggerimenti di
  contratti, niente nuove schermate se la funzione entra in una esistente, nessun merge su main senza autorizzazione.
- **Senza attività configurate i risultati attuali non cambiano** (test di non regressione obbligatorio per ogni blocco).

## 1. Blocchi e ordine
| Blocco | Contenuto | Fasi del mandato | Dipende da |
|---|---|---|---|
| A | Audit, anomalie matematiche, modello unico del tempo e delle risorse | 1, 2, 20 (parte) | — |
| B | Attività operative, ricorrenze, competenze, integrazione nella pianificazione | 3, 19 (Excel attività) | A |
| C | Presidi, controllo preventivo, risoluzione guidata, mappa delle coperture | 4, 5, 6, 14 | A, B |
| — | **Installer intermedio di collaudo** (run-ci di Marco) | | A–C |
| D | Pre-pianificazione, riposi, domeniche, equità, ferie | 7, 8 | C |
| E | Prototipo generatore locale JS (separabile, disattivabile) e integrazione Colab | 9, 10, 11 | C |
| F | Sostituzione delle assenze, ottimizzazione parziale | 12, 13 | C (E opzionale) |
| G | Qualità dell'orario, storico modifiche e ripristino, copia settimana | 15, 16, 17 | C |
| H | Collaudo completo, benchmark, interfaccia, stampe, installazione | 18, 19, 21, 22 | tutti |

## 2. Richieste numerate e criteri di accettazione
Legenda stato: ✓ completato · ✱ in corso · ○ da fare · ⛔ bloccato (decisione necessaria) · ⊘ non realizzato per scelta motivata.

### Blocco A
- **EV-01 Matrice funzioni** (Fase 1): Funzione | Stato | Dove | Limiti | Intervento | Rischio per le 26 aree elencate. *Accettazione:* documento `docs/MATRICE_FUNZIONI.md` verificato sul codice, non sui soli documenti.
- **EV-02 Anomalie audit 97.0.0 A–E** (Fase 1). *Accettazione:* riprodotte e corrette. **Già fatte** nel consolidamento (RC-01…RC-05, test che falliscono su 746652e). Non si rifanno.
- **EV-03 Modello unico del tempo** (Fase 2): per persona e per fascia di 15' distinguere ore contrattuali, retribuite, lavorate, presenza, attività operative, vendita, reparto, cassa, presidio minimo, fabbisogno, straordinario, non distribuibili, residue. Una persona in un solo impiego per fascia. *Accettazione:* modulo unico (`app/risorse100.js`) usato da produttività, presidi, controllo preventivo, controllo finale, report; esempio Mario 07–15 (3 h scarico, 5 h Calzature, 0 cassa) in test; pause e riposi sull'orario effettivo anche fuori dall'apertura.
- **EV-04 Matrice regole estesa** (Fase 20): colonne Configurazione | DB | Preliminare | Motore locale | Export | Motore A | Motore B | Import | Finale | Server | Report | Test. *Accettazione:* `docs/MATRICE_REGOLE.md` esteso; ogni regola nuova (attività) presente in tutte le colonne che la riguardano.

### Blocco B
- **EV-05 Anagrafica attività** (3.1): crea/modifica/duplica/sospendi/archivia/elimina; campi del mandato (ID stabile, nome, colore, icona, reparto, priorità, obbligatoria, validità, min/desiderato/max persone, durata, competenze, responsabili, persone obbligatorie/preferenziali/abilitate/escluse, sostituibile, divisibile tra persone e nel tempo, presenza fisica, presidio vendita/reparto, cassa, note). Durata ≠ persone ≠ ore-persona (3 h × 3 = 9 h-p). *Accettazione:* dentro una schermata esistente (Configurazione), salvataggio in DB con migrazione, test 2.
- **EV-06 Ricorrenze** (3.2): una tantum, giornaliera, giorni scelti, settimanale, ogni N settimane, mensile, date, periodo; eccezioni (annulla/sposta singola, modifica settimana, modifica serie futura, sospensione). *Accettazione:* nessuna duplicazione al cambio settimana, riapertura o import; modifica della serie futura non tocca settimane consuntivate (test 11, 12).
- **EV-07 Modalità temporali** (3.3): orario fisso, fascia flessibile, monte ore giornaliero, monte ore settimanale; blocco min/max, divisibilità, continuità, giorni/fasce consentiti, scadenza, persone contemporanee, persone diverse; ore complessive vs per persona sempre esplicito.
- **EV-08 Chi può / chi deve** (3.4): obbligatorio, preferenziale, abilitato, escluso, responsabile; un responsabile obbligatorio conta una volta sola; persona obbligatoria assente = incompatibilità con proposte, mai sostituzione automatica (test 3, 4).
- **EV-09 Orario operativo ≠ commerciale** (3.5): attività prima dell'apertura, dopo la chiusura, in giorno di chiusura autorizzato, senza allargare apertura o curva; controlli di chiavi, riposi, pause, ore.
- **EV-10 Impatto sul presidio** (3.6): per attività presenza / operativa / vendita / reparto / cassa / apertura-chiusura; niente percentuali; vale anche per attività inserite a mano dopo il calcolo (test 15).
- **EV-11 Bilancio ore** (3.7): 600 → 552 → 468 riconciliato, nessuna doppia sottrazione; curva del presidio stimato sulla disponibilità commerciale; produttività aziendale (Power BI) invariata e distinta (test 1, 16).
- **EV-12 Excel unico con attività** (19): fogli attività, ricorrenze, persone, eccezioni; tendine, validazioni, errori per riga, anteprima differenze; file vecchi importabili, attività assenti non eliminate, nessuna ricorrenza duplicata (test 10).
- **EV-13 Griglia a tre modalità** (18): Orario / Organizzazione (reparti, cassa, attività) / Copertura nella stessa griglia; «Mario 07–10 Scarico, 10–15 Calzature» leggibile.

### Blocco C
- **EV-14 Controllo preventivo per fascia** (4): disponibilità teorica / effettiva / impegnata / residua / subordinata a decisione; esempi A–I del mandato; esiti ROSSO / ARANCIONE / GIALLO / VERDE (si estendono le 4 categorie esistenti di `prepare94`, non si duplicano); matching / max-flow per risorse condivise (già in `feasibility92`/`presidio101`: da estendere alle attività).
- **EV-15 Risoluzione guidata** (5): per criticità giorno, fascia, reparto/attività, richiesto, disponibile, causa, soluzioni (spostamento, attività flessibile, cambio turno, scambio, direttore/vice, minimo modificato, straordinario, presa d'atto) con tabella PRIMA/DOPO e nuove criticità; decisione circoscritta, reversibile, tracciata, letta da motore locale, Colab e controllo finale; presa d'atto non valida una violazione.
- **EV-16 Incastri obbligati** (6): propagazione fino a stabilità; obbligata / consigliata / preferenza / decisione manuale distinte; mai una deduzione euristica come vincolo rigido.
- **EV-17 Mappa coperture** (14): nella griglia principale; giorno/settimana/reparto/fascia/attività; presenti, in attività, in vendita, minimo, desiderato, stimato, pianificato, mancanti, eccedenti; colori + valori + simboli; controllo a 15' (nessuna media che nasconde una scopertura); clic = dettaglio e «Risolvi». Si estende la matrice reparti esistente (`reparti280`, D-280), non se ne fa un'altra.

### Blocco B2 — Matrice temporale delle attività (richiesta Marco 12/12 14:13, registrata, NON avviata)
Estensione della gestione attività 98.1.0 (stesso catalogo `D.attivita_v100`, stesso modulo `risorse100.js`, stesso blocco per
Colab): nessuna seconda gestione. Si fa dopo il collaudo dell'installer 98.1.0 e prima dei blocchi D–H, solo col via di Marco.
Verifica di cosa c'è già (codice 98.1.0):
- già presente: catalogo, ricorrenze ed eccezioni, ruoli persona (obbligatoria/preferenziale/abilitata/esclusa/responsabile),
  «conta nel presidio vendita», ore-persona, monte ore giorno/settimana, controllo finale e preventivo, export **già per fascia
  di 15'** (`slot_min` = una riga per fascia: nessuna aggregazione), motore con minimi per fascia e monte ore in finestra;
- campi già salvati ma non applicati dal motore: blocco minimo/massimo, continuità, persone diverse, fasce consentite;
- mancante: matrice per giorno × fascia con persone diverse per fascia (oggi una sola fascia dalle/alle con un numero),
  editor tipo Excel, orari relativi all'apertura, attività **fuori dall'orario commerciale nel motore** (oggi a mano),
  continuità nel motore, sezione «Attività abilitate» nella scheda dipendente, esito «parziale» del calcolo se un'attività
  obbligatoria resta scoperta (oggi lo blocca solo il controllo finale), foglio matrice nell'Excel unico.
- **EV-33 Matrice temporale** (punti 1, 3): nuova modalità «matrice» accanto alle 4 esistenti; per giorno e fascia minimo /
  desiderato / massimo (A), celle consentite per il monte ore (B, C); fasce multiple e non consecutive senza limiti; celle vuote =
  nessuna richiesta (il motore non le riempie); granularità configurata. Le occorrenze e le eccezioni restano quelle attuali.
- **EV-34 Editor tipo Excel** (punto 2): si riusa la griglia a 15' del presidio reparti (`ui280-copertura`/presidi95): selezione,
  trascinamento, rettangolo, Ctrl, inserimento massivo, Canc, copia/incolla anche da Excel, copia giorno/settimana, annulla/ripeti
  (`U.commit`), riempimento; totali ore-persona giorno/settimana, persone, incompatibilità, impatto sulle ore di vendita.
- **EV-35 Attività abilitate nella scheda dipendente** (punto 4): stessa fonte (`persone` dell'attività), modificabile dai due
  lati; attività per reparto (es. Riassortimento Calzature/Tessile) = attività distinte con reparto, abilitazione ≠ reparto.
- **EV-36 Preapertura e postchiusura** (punto 5): orari assoluti o relativi («60' prima dell'apertura», «30' dopo la chiusura»)
  ricalcolati sulle aperture speciali e sul calendario; nel motore le fasce fuori apertura diventano lavorabili **solo** per chi
  fa l'attività, con turno continuo (entra prima per il riassortimento e prosegue in vendita, nessuno spezzato artificiale).
  È la modifica più delicata del motore: misurare i tempi (test_curva100, test_copertura180, bench 5–40 persone) prima e dopo.
- **EV-37 Continuità** (punto 6): blocco minimo/massimo, continuità obbligatoria/preferibile, sostituzione, persone diverse
  tra fasce separate; un'attività di 15' dentro un turno non è un turno di 15'.
- **EV-38 Esito del calcolo** (punti 7, 8): un'attività obbligatoria scoperta rende il risultato «parziale / non approvabile»
  con spiegazione (esito_v93 e verificatore), mai «completo»; ore contate una volta sola.
- **EV-39 Excel unico** : foglio «Attività fasce» (attività, giorno, dalle, alle, min, desiderato, max) con le regole del file.
- **EV-40 Test** (punto 9): i 17 casi elencati da Marco, con motore reale e ciclo export → Colab → import → controllo finale.
Collaudabile: nell'installer successivo al 98.1.0 (98.2.0), se il collaudo 98.1.0 non porta correzioni importanti. Ordine
interno: EV-33 + EV-39 (dati) → EV-34 (editor) → EV-36/EV-37 (motore, con misura dei tempi) → EV-38 → EV-35 → EV-40.
Rischio principale: tempi del motore con le fasce fuori apertura (EV-36); se peggiorano oltre la soglia di test_curva100 si
porta a Marco una decisione prima di consegnare.

### Blocco D
- **EV-18 Proposta riposi locale** (7) con indice di priorità domeniche (max 2 libere/mese civile, ferie escluse, nessun obbligo, copertura prima dell'equità); equità mattine/pomeriggi/aperture/chiusure/spezzati/sabati/festività/attività gravose; accetta/rifiuta/sostituisci/blocca/annulla; proposta = preferenza, riposo confermato = vincolo. Non contraddice D-73 (domeniche decise dal calcolo): la proposta locale è un suggerimento al calcolo, da confermare a Marco se cambia il flusso.
- **EV-19 Ferie predittive** (8): simulazione prima dell'approvazione senza toccare il DB; calendario di sostenibilità per settimana (anche future senza orario); periodi alternativi; stati richiesta distinti; mai approvazioni automatiche.

### Blocco E
- **EV-20 Generatore locale JS** (9): prototipo isolato, disattivabile, stesse regole e stessi dati; calcolo fuori dal thread dell'interfaccia (worker), avanzamento, interruzione, migliore risultato, confronto prima di applicare, nessuna sovrascrittura. Obiettivi da **misurare**: pochi secondi casi semplici, ≤30 s ordinario, 60–120 s approfondito. **Si ferma al prototipo se i benchmark non battono Colab** (decisione Marco 12/12).
- **EV-21 Gerarchia comune** (10): livelli 1–4 identici in motore locale, Colab, controllo finale; violazione obbligatoria = mai completa.
- **EV-22 Colab con attività** (11): export/import di attività, ricorrenze, fisse/flessibili, ore-persona, competenze, responsabili, esclusioni, fasce fuori apertura, decisioni, proposte riposo, obbligate, soluzione iniziale (hint); tempi per fase; esiti distinti (già presenti); motore e notebook sincronizzati.

### Blocco F
- **EV-23 Sostituzione assenze** (12): dall'inserimento della malattia: turni e attività scoperte, presidio ricalcolato, proposte ordinate (A/B/C con ore aggiuntive e conseguenze), anteprima/conferma/annulla, nessuna modifica autonoma di turni pubblicati (test 6, 7).
- **EV-24 Ottimizza selezione** (13): giorno/fascia/reparto/attività/persone/weekend/anomalie; minimo cambiamento; fuori selezione invariato; se impossibile motivo e ampliamento minimo da confermare; migliore soluzione precedente conservata (test 8, 19).

### Blocco G
- **EV-25 Punteggio di qualità** (15): formula trasparente e documentata, indicatori separati, NON APPROVABILE con violazioni obbligatorie, nessun 100% con mancanze, suggerimenti concreti. Si parte dagli 8 indicatori v101 esistenti.
- **EV-26 Storico modifiche e ripristino** (16): operazioni logiche (non battute di tasto), filtro, confronto, annulla, ripristino che crea una nuova versione; preventivo / pubblicazioni / corrente / consuntivo distinti (già in `resoconto99`); conservazione controllata; transazioni SQLite (test 9). Si integra con i punti di ripristino UX-21.
- **EV-27 Copia intelligente della settimana** (17): da precedente / selezionata / anno prima / modello / vuota con rivalutazione; niente malattie, deroghe, stati; anteprima; solo se non aggiunge complessità.

### Blocco H
- **EV-28 Flusso unico** (18): CONFIGURA → PREPARA → GENERA → CORREGGI → VERIFICA → PUBBLICA → CONSUNTIVA; «Genera orario» unico punto (Analizza, Risolvi, Modalità rapida/avanzata/manuale, Controlla, Applica, Verifica e pubblica); viewport 1366×768, 1536×864, 1920×1080, 1024, 390.
- **EV-29 Stampe** (19): orario del personale, organizzazione attività, copertura, riepilogo ore; tracciato Zucchetti invariato, nessun codice attività nei flussi aziendali.
- **EV-30 Benchmark** (21): organici 5/7/10/13/15/20/25/30/40, scenari elencati, confronto A (Colab) / B (Colab + preparazione) / C (Colab + soluzione iniziale) / D (solo locale), più seed, verificatore indipendente, test specifici 1–20, settimane consecutive.
- **EV-31 Installazione e dati** (22): migrazione con backup, integrità, rollback, test su DB delle versioni precedenti; offline; kit Colab.
- **EV-32 Consegna** : documenti (CHANGELOG, PROJECT_STATUS, TEST_REPORT, BUGS, TASKS, DECISIONS, motore, regole, piano, **guida operativa del direttore**) e resoconto in 16 punti con verificato nel codice / test / interfaccia / DB / Windows / Colab / non verificato.

## 3. Stato
| ID | Stato | Commit | Test | Note |
|---|---|---|---|---|
| EV-02 | ✓ | f205805 | test_rc_anomalie, test_rc_chiavi, test_resoconto99 | consolidamento RC |
| EV-01 | ✓ | f36a3ac | — | `docs/MATRICE_FUNZIONI.md` |
| EV-03 | ✓ | 09ea6eb | test_ev_risorse | `app/risorse100.js` |
| EV-04 | ✓ | (documenti 98.1.0) | — | `docs/MATRICE_REGOLE.md` § Attività operative |
| EV-05…EV-08 | ✓ | ab879f7 | test_ev_risorse, test_ev_attivita_ui | schermata Attività operative (Configurazione) |
| EV-09 | ✓ | 09ea6eb | test_ev_risorse | prima/dopo l'apertura e giorno chiuso autorizzato; nel motore le parti fuori apertura sono a mano (D-291) |
| EV-10 | ✓ | 09ea6eb, ab879f7 | test_ev_risorse, test_ev_attivita_ui | vale anche per attività aggiunte a mano dopo il calcolo |
| EV-11 | ✓ | f36a3ac | test_ev_risorse, test_curva100_ui | 600 → 552 → 468; produttività aziendale invariata (D-292) |
| EV-12 | ✓ | 350a06a | test_ev_excel | fogli Attività / Attività persone; eccezioni solo da schermata (D-294) |
| EV-13 | ✓ | f81a16d | test_ev_attivita_ui | Orario / Organizzazione / Copertura |
| EV-14 | ✓ | ab940dd | test_ev_controllo (A–I) | teorica/effettiva/impegnata/residua; esiti rosso/arancione/giallo/verde |
| EV-15 | ✓ | 52553a9 | test_ev_controllo (J) | annulla/sposta attività con prima/dopo; restano le soluzioni esistenti (assegna, minimo, presa d'atto) |
| EV-16 | ✓ | c0383f9 | test_ev_controllo (K) | solo informativi (D-293) |
| EV-17 | ✓ | dec3392 | test_ev_controllo (L), test_ev_attivita_ui | righe attività nella matrice reparti, controllo a 15' |
| EV-22 | ✓ (attività) | 2c1cac4 | test_ev_motore | resto di EV-22 (proposte riposo, soluzione iniziale) con i blocchi D–E |
| EV-33 | ✓ | 8646852 | test_ev_matrice | modello matrice: fabbisogno per fascia min/desiderato/max, finestre con monte ore, orari relativi A±/C± |
| EV-39 | ✓ | db4e4aa | test_ev_excel §6 | Excel unico: foglio «Attività fasce», modalità Matrice nel foglio Attività |
| EV-34 | ✓ | (questo commit) | test_ev_matrice_editor, test_ev_matrice_ui | editor stile Excel in Attività operative (app/matrice100.js): selezione/trascina/Ctrl/Maiusc, scrivi in massa, Canc, copia/incolla anche da Excel, copia giorno/settimana/da altra attività, riempi in basso/destra, Annulla/Ripeti, totali e incompatibilità; fasce relative conservate |
| EV-36/EV-37 | ✓ | (questo commit) | test_ev_motore_fuori, test_ev_motore, test_ev_matrice | motore: intervalli fuori orario aperti solo a chi fa l'attività (turno continuo, ore contate una volta), continuità preferita/obbligatoria, blocco min/max; verificatore e diagnosi accettano il fuori orario solo se in attività; Excel colonne Continuità/Blocco. Tempi: nessun costo senza attività (stesso modello) |
| EV-38 | ✓ | (questo commit) | test_ev_motore_fuori | esito motore: attività obbligatoria scoperta → PARZIALE, approvabile=false, attivita_mancanti con giorno/fascia/quante, spiegazione nel messaggio |
| EV-35 | ✓ | (questo commit) | test_ev_matrice_ui §9 | scheda dipendente › «Attività abilitate»: ruolo (abilitata/preferenziale/obbligatoria/esclusa) e responsabile, stessa fonte D.attivita_v100; abilitazione ≠ reparto; sezione assente se il negozio non usa attività |
| EV-40 | ✓ | (commit 98.2.0) | vedi tabella dei 17 casi sotto | versione 98.2.0 / v98.2 / NB-98.2; B2 avviato 12/12 14:15 (Marco: «partire con tutti i nuovi aggiornamenti» mentre collauda la 98.1.0) |

**Quando è collaudabile il blocco B2:** con l'installer 98.2.0, cioè dopo un run-ci verde sulla PR #26 (Marco). Prima serve il log del
run-ci 98.1.0 fallito il 12/12 alle 15:39 per correggere la prova che non passa su CircleCI.

**I 17 casi richiesti (punto 9 della richiesta del 12/12) → prova che li copre**

| Caso | Prova |
|---|---|
| 4 o più fasce in un giorno; vuoti tra le fasce; fascia unica di 15'; persone diverse durante il giorno; giorni diversi | test_ev_matrice §1–2, test_ev_matrice_editor §1, test_ev_motore_fuori (15' il venerdì) |
| Riassortimento prima dell'apertura; attività a cavallo dell'apertura | test_ev_motore_fuori, test_ev_ciclo_colab_ui |
| Monte ore solo nelle celle consentite | test_ev_matrice §4, test_ev_matrice_editor §7 (il motore crea variabili solo sulle celle inviate) |
| Persona obbligatoria indisponibile | test_ev_motore_fuori (LUCA indisponibile → sostituito; solo lui abilitato → PARZIALE con spiegazione) |
| Persona abilitata a più attività; nessuna doppia assegnazione | test_ev_motore_fuori |
| Continuità | test_ev_motore_fuori (obbligatoria, blocco minimo 60') |
| Variazione dell'apertura domenicale | test_ev_matrice §1, test_ev_matrice_editor §5, test_ev_matrice_ui §6 (A-60 con apertura alle 10) |
| Salvataggio e riapertura | test_ev_matrice_ui §8 |
| Ricorrenze ed eccezioni | test_ev_matrice §6 |
| Import/export Excel | test_ev_excel §6 |
| Export → Colab → import → controllo finale | test_ev_ciclo_colab_ui (motore reale) |
| EV-19 | ✓ | (questo commit) | test_ev_ferie, test_ev_ferie_ui | `app/ferie100.js`: simulazione prima di approvare (dettaglio richiesta in attesa e «Simula prima di salvare»), nessuna scrittura nel DB; prossime 8 settimane verde/giallo/rosso; periodi alternativi ±6 settimane; mai approvazione automatica |
| EV-18 | ✓ (parziale, D-73) | (questo commit) | test_domeniche_mese, test_prepara94_ui | già presenti: equità weekend/tipologie nel motore, max 2 domeniche/mese, preferenza vs «R» vincolante, report equità. Aggiunto: indice di precedenza per la domenica libera in Prepara, solo informativo. Marco 12/12: niente proposte da accettare, decide il calcolo (D-301) |
| EV-23 | ✓ | (questo commit) | test_ev_sostituzioni, test_ev_sostituzioni_ui | `app/sostituzioni100.js`: in Pianificazione, quando un turno diventa malattia/ferie/permesso si apre «Sostituzione» (anche «Cerca un sostituto» dalla scheda del giorno); proposte A/B/C (allunga il turno, anche parziale, o chiama chi ha la cella vuota), simulate con il controllo finale; «R» e assenti esclusi; ore in più e conseguenze; Applica = una riga, Ctrl+Z annulla; settimana pubblicata: avviso di ripubblicare. Regole aziendali invariate (ore contrattuali restano segnalate) |
| EV-24 | ✓ | (questo commit) | test_ev_sostituzioni, test_ev_sostituzioni_ui | Pianificazione › Giorno › «Migliora la copertura»: fascia dalle/alle e persone (tutte o un reparto); passi successivi simulati, solo minuti dentro la selezione, solo turni regolari (senza avvisi); se non migliora resta l'orario attuale con i motivi e «Allarga a tutta la giornata / tutte le persone»; Applica con Ctrl+Z. Selezione per attività/weekend: non fatta (il fabbisogno attività è già coperto dal motore) |
| EV-25 | ✓ | (questo commit) | test_indicatori340 | esito NON APPROVABILE / DA MIGLIORARE / BUONO per A e B con motivi e suggerimenti (regola in `docs/MATRICE_REGOLE.md`); mai 100% con mancanze; nessun voto unico (D-340 resta) |
| EV-26 | ✓ | (questo commit) | test_ev_storico, test_ev_storico_ui | `app/storico100.js`: ogni modifica dalle schermate (GOPVUI.commit) registrata come operazioni logiche (turno persona×giorno prima → dopo; persone/assenze/regole/reparti/attività/calendario «modificati»); Backup e ripristino › «Storico delle modifiche» con filtri settimana/tipo/persona; «Ripristina com'era» (turni della settimana aperta) crea una nuova operazione; nel salvataggio SQLite con i dati; ultime 3000. Preventivo/pubblicazioni/consuntivo restano in Resoconto settimane. Modifiche fatte dalle vecchie funzioni (import Colab, legacy) non sono nello storico |
| EV-27 | ✓ | (questo commit) | test_ev_copia, test_ev_sostituzioni_ui | `app/copia100.js`: Pianificazione › Settimana › «Copia orari da un'altra settimana…» (precedente, una salvata, stessa settimana dell'anno prima); solo orari, mai causali/«R»/note/stati; rivalutazione su anagrafica, assenze del calendario, chiusure, celle già scritte; anteprima con motivi; controllo finale prima/dopo; Ctrl+Z. «Modello» e «vuota» non aggiunti (turni standard A/B/C e cella vuota esistono già). La vecchia «Copia settimana…» del menu Altro resta invariata |
| EV-21 | ✓ | (questo commit) | test_ev_gerarchia | `app/gerarchia100.js`: livelli 1 obbligatorie / 2 fabbisogno / 3 equità / 4 qualità, stesso ordine del motore (obj_t1 → obj_t2 → obj_eq → obj_t3, verificato sul sorgente e sul notebook); controllo finale: livello 1 = errori, approvabile solo senza (come il server); esito di qualità e sostituzioni usano la stessa regola. Il motore locale (EV-20) dovrà usare questo elenco |
| EV-20 | ✗ fermato al prototipo | (questo commit) | bench_ev20_generatore (fuori suite) | `app/generatore100.js` disattivato (ATTIVO:false, nessun menu). Benchmark sul negozio sintetico: locale 0,1 s ma 55 regole obbligatorie violate (cassa, chiavi); Colab 0 errori (COMPLETO). Regola di Marco: non batte Colab → si ferma. Dettagli `docs/BENCHMARK_EV20.md` |
| EV-28 | ✓ | (questo commit) | test_ev_flusso_ui | `app/flusso100.js`: barra unica Configura → Prepara → Genera → Correggi → Verifica → Pubblica → Consuntiva in Pianificazione, Genera con Colab, Verifica e pubblica; passo corrente dalla fase A–G (nessuno stato nuovo); clic = schermata; «Genera» resta un solo punto (Colab). Viewport 1366×768, 1536×864, 1920×1080, 1024×768, 390×844 senza scorrimento orizzontale |
| EV-29 | ✓ | (questo commit) | test_stampe98_ui | «Stampa e PDF» con 11 documenti: + Organizzazione delle attività, + Copertura per fascia; orario del personale e riepilogo ore già presenti; CSV Zucchetti invariato, nessun codice attività nei flussi aziendali |
| EV-31 | ✓ | (questo commit) | test_ev_migrazione_ui, test_fase2_dati | già presenti: backup PROTETTO a ogni cambio di versione con integrity_check (aggiornamento sospeso se il DB non è integro), smoke install/update/uninstall su CircleCI, programma offline (Colab solo via file). Aggiunto: prova da un DB 97.0.0 (dati sintetici senza attività/storico) → backup con i dati originali intatti (ritorno indietro), schermate e file per Colab come prima, nuove funzioni attive sui vecchi dati |
| EV-30 | ✓ | ddafe4a | esegui_benchmark (fuori suite) | organici 5–40 a metà tempo, `docs/BENCHMARK_EV30.md`: 8 su 9 completi, org15 A parziale; seed multipli e settimane consecutive non eseguiti |
| EV-32 | ✓ | (questo commit) | suite 137/137 | documenti aggiornati, resoconto in 16 punti `docs/CONSEGNA_98.md`; installer: run-ci di Marco |
| Audit 13/12 | ✓ | 6ac05fd…bef31f4 | test_au_* (12 file) | Audit indipendente sulla 98.3.0 (98.4.0): AU-01…AU-09, scenari A–U, presidio commerciale. Report `docs/AUDIT_1312.md`. EV-20: solo piano di benchmark futuro (§5 del report), nessuno sviluppo. |
| Audit 14/12 | ✓ | 01abd3c…5b1eec8 | test_cr_* (10 file) | Audit coerenza risorse sulla 98.4.0 (98.5.0): CR-01…CR-14; un solo modello della disponibilità (`disponibilita100.js`) per ferie, controllo finale, preventivo, bilancio e sostituti; test di proprietà con seed (1200 combinazioni, 0 anomalie; 5041 sul codice di partenza); percorso Store Manager in 23 passi con motore reale. Report `docs/AUDIT_COERENZA_RISORSE.md`. |

## 4. Decisioni necessarie (aperte)
- D-307 (audit 13/12): ore dovute di chi è assunto o cessa a metà settimana = giorni in contratto × quota (applicata, da confermare).
- Altre: nessuna. EV-18 deciso da Marco 12/12 (D-301: resta D-73).

## 5. Test eseguiti
(aggiornato a ogni blocco)
