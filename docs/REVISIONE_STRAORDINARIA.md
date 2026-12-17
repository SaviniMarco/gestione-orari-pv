# Revisione straordinaria (mandato di Marco 17/12/2026)

Base: **98.6.0, commit 46a5bf1** (run-ci verde 16/12 con installer). Branch unico `claude/project-thread-z54xd1`, PR #26.
Vincoli: nessun merge, nessuna run-ci, nessun installer senza autorizzazione; solo dati sintetici; Colab resta il motore
esterno (nessun OR-Tools nel programma Windows); regole aziendali invariate; compatibilità con i database esistenti.

## Punto di ripresa
- **Blocchi A–E fatti** (17/12), **F in corso**: collaudo per dimensione fatto (§6), RS-10 (P0) e RS-11 (P1) trovate e corrette.
- **FATTA 17/12** (8eb014e, 98.7.0): resoconto §6. Pacchetto 17/12 e confronto open source in `docs/CONFRONTO_OPEN_SOURCE.md`. Prossimo: decisioni di Marco (D-375, D-380, proposte) e run-ci.
- Proposte da approvare (non fatte): `docs/PROPOSTE_RS.md`.
- **17/12 pomeriggio** (Marco: «sistema tutto», run-ci dopo): D-375/D-380 confermate, RS-12 risolta (8187563), RS-17 risolta (caso 30 persone). Aggiornamenti al resoconto in §7.

## 1. Classificazione

| ID | Anomalia (audit 98.6.0) | Priorità | Causa primaria | Correzione | Esito |
|---|---|---|---|---|---|
| RS-01 | Settimana pubblicata resta «valida» dopo il ripristino di persone senza chiavi | P0 | Zucchetti e stato guardavano solo lo stato salvato, non il controllo con i dati di adesso | `zucchetti95.exportBlock/readiness` ricontrollano; `weeks95.phase` → «Pubblicata · da ricontrollare» | PASS (node + programma reale) |
| RS-02 | `last_solver_import_v70` (record unico) perde gli straordinari di un'altra settimana | P0 | un solo record globale | mappa `straordinari_v375[settimana]` (id calcolo, soluzione, stato, persone); record unico solo compatibilità | PASS (node + programma reale) |
| RS-03 | Ripristino/cancellazione settimana tiene gli straordinari del calcolo vecchio | P1 | straordinario sommato come ore obbligatorie; riferimenti non tolti | D-375: straordinario = margine; cancella, ripristina, copia turni tolgono i riferimenti | PASS (node + programma reale) |
| RS-04 | Fotografia della settimana pubblicata vs nuove regole generali | P1 | `freeze` saltata a calendario vuoto; `patchConfig` ignorava i valori «regola generale» | fotografia sempre, con valori generali ed eventi della settimana | PASS (node) |
| RS-05 | `validateVersions` ammette la rimozione di una settimana dal registro | P0 | ciclo solo sulle chiavi nuove | controllo su tutte le settimane precedenti; reset/import archivio = reset esplicito | PASS (node) |
| RS-06 | Confronto preventivo/consuntivo ignora il reparto | P2 | confronto sul solo testo orario | differenze organizzative (reparto, fasce in altri reparti, attività, cassa) separate dalle quantitative | PASS (node) |
| RS-07 | `weekBudget` falso allarme −20.000 | P2 | 0 del giorno chiuso contato come ufficiale; completezza errata | completezza sui giorni aperti; quadra/scarto solo a settimana completa; `incoerente` | PASS (node) |
| RS-08 | Settimana cancellata torna «pubblicata» nel resoconto | P1 | archivio assente letto come «uguale al preventivo» | griglia vuota = «modificata», flag `cancellata`, preventivo conservato | PASS (node) |
| RS-09 | Ripristino budget senza `annual86` lascia i dati | P1 | copiato solo se presente nel punto | assente nel punto = tolto anche ora, con avviso in anteprima | PASS (node) |
| RS-10 | (trovata in revisione, §10) `before()` ignorava il salvataggio fallito (`gopvSaveNow` = null); errore del salvataggio finale non gestito | P0 | risultato del salvataggio non controllato; `return saveAndReload` senza `await` | `before` si ferma se salvataggio o punto di ripristino falliscono; ritorno allo stato di prima e copia di recupero tolta; recupero modifiche non parte senza punto di ripristino | PASS (programma reale; FAIL sul codice precedente) |
| RS-11 | (trovata nel collaudo F, 7 persone) motore COMPLETO ma controllo finale bloccante: part time 24 h/4 gg con 1 giorno di ferie pianificato 16 h, dovute 18 h | P1 | il motore ricalcola `ore_assenza_per_giorno` dagli eventi di `calendar_v62/v63` («ore» = 8) e ignora quelle inviate; il controllo usa la quota giornaliera (6 h, RC-09) | all'esportazione le ore di assenza e le «ore» degli eventi della settimana in una COPIA del calendario sono quelle del controllo (`assenze_giorni`); motore e calendario del programma invariati | PASS (FAIL sul codice precedente; collaudo 7 persone 12/12 passi) |
| RS-12 | (trovata nella simulazione dell'anno, F) database 138 MB dopo un anno con 10 persone; salvataggio da 0,8 a 3,9 s | P2 | 30 punti automatici = 30 copie intere dello stato (5 MB); stato cresce con archivio e versioni di ogni settimana | la cronologia interna `snapshots` (mai letta dal programma, separata dai punti di ripristino UX-21) ora è compressa; i database vecchi vengono compressi una volta all'avvio con VACUUM; tetto di 30 copie invariato | PASS (copia 799 kB → 12 kB nel test; database 25 → 2 MB) |
| RS-13 | (pacchetto, anomalia 10) massimo aperture obbligatorio non controllato dal server | P1 | `week-audit83` usava solo `root.GOPV93Rotation`, assente su Node → blocco saltato | caricamento anche su Node (come equita96); regola obbligatoria senza classificatore = errore «non verificabile»; eccezione turni a mano invariata | PASS (FAIL sul codice precedente; HTTP 422) |
| RS-14 | (pacchetto, anomalia 01 lato server) certificazione positiva tenuta dopo un ripristino che rompe la settimana | P1 | il server ricontrollava solo cambi di stato o di turni | `approval83.recheck`: settimana definitiva salvata senza nuovi turni = ricontrollo; con violazioni certificazione negativa (`ricontrollo:true`, data originale conservata), stato e preventivo invariati (D-376, D-380) | PASS (prova del pacchetto: CHECK = esito atteso con D-380) |
| RS-15 | (pacchetto, anomalia 02) straordinari dei database di prima di RS-02 | P2 | record unico sovrascritto | `migrateOvertime` per settimana prima dell'import, all'apertura e da DB Master | PASS |
| RS-16 | (confronto open source) stabilità e preferiti a mano mescolati nel motore | P2 | una sola lista `turni_manual_preferred` con modalità unica (hard se una delle due regole è hard) | l'app scrive `fonte_stabilita` (pubblicata/manuale), il motore applica a ogni fonte la sua regola; righe senza fonte = comportamento di prima | PASS (controprova = comportamento vecchio IMPOSSIBILE) |
| RS-17 | (collaudo 30 persone) Prepara «nessuna impossibilità», Colab nessuna soluzione | P1 | Prepara controllava ore per fascia, giorno e settimana ma non il numero di turni: 11 h di presidio con massimo 8 h a persona = 2 persone al giorno | controllo «Giorni di lavoro insufficienti» per reparto in `feasibility92` (condizione necessaria, solo con max ore/giorno e riposi obbligatori), riga dedicata in Prepara | PASS |

## 2. Decisioni prese (D-375 e D-380 confermate da Marco il 17/12)
- **D-375** Straordinari del calcolo Colab = **margine autorizzato**, non ore obbligatorie: dovute = contratto; corretto fino a contratto + straordinario autorizzato; oltre = eccedenza. Prima il controllo pretendeva le ore di straordinario anche dopo modifiche a mano o ripristini. **Confermata da Marco 17/12.**
- **D-376** Settimana validata/pubblicata con violazioni bloccanti **attuali** = «da ricontrollare»: il documento pubblicato resta com'era, l'esportazione Zucchetti è bloccata finché non torna valida.
- **D-377** Registro versioni: preventivo, ultima pubblicazione e consuntivo non si cancellano con un salvataggio normale; solo «Reset» e «Importa da una versione precedente» (conferma + punto di ripristino) passano come reset esplicito.
- **D-378** Fotografia di settimana definitiva sempre creata (anche a calendario vuoto) con i valori in uso, compresi quelli generali, e gli eventi del libro annuale. Le settimane pubblicate **prima** di questa versione senza fotografia continuano a usare le regole attuali (non si inventa la storia).
- **D-379** Ripristino «Regole, calendario e budget»: il libro annuale segue il punto (assente = tolto, vuoto = vuoto, zero = zero).

- **D-380** Settimana definitiva i cui dati cambiano dopo la certificazione (persone, regole, calendario): il server **non respinge** il salvataggio (i dati sono dell'utente) e **non toglie** lo stato «pubblicata» (preventivo e documento comunicato restano), ma salva una certificazione negativa; Zucchetti resta bloccato finché la settimana non torna valida. Il pacchetto del 17/12 ipotizzava in alternativa il ritorno a uno stato non definitivo: **confermata da Marco 17/12**.

- **D-381** Versione 98.7.0, motore v98.5 / notebook NB-98.5 (RS-16 + opzioni sperimentali spente). Il notebook va ricaricato su Colab insieme al nuovo programma.

## 3. Limiti dichiarati
- Le settimane già pubblicate prima di RS-04 non hanno la fotografia delle regole generali: non è ricostruibile.
- Regole di reparto (minimi per reparto in `gruppi_presidio`) non sono ancora nella fotografia: va nel blocco C (archivio settimanale unico).
- Colab reale: BLOCKED in questo ambiente (si usa il motore Python locale identico al notebook).

## 4. Test
- `tests/test_rs_anomalie.js` (logica, 01–09): sul codice di partenza 02–09 FAIL (01 FAIL su `zucchetti95` originale), dopo le correzioni 9/9 PASS.
- `tests/test_rs_anomalie_ui.js` (programma reale: import Colab su due settimane, Cancella settimana, Zucchetti): PASS.
- Test esistenti adeguati al nuovo comportamento (non soglie): `test_resoconto99` (reset solo esplicito; campo `tipo`), `test_zucchetti95` (verifica del blocco RS-01; per il formato del file il controllo valido è simulato perché lo scenario ha violazioni di proposito).
- Mirati collegati: vedi registro di avanzamento.

## 5. Registro di avanzamento
- 17/12 mattina: blocco A (lettura codice, cause, test di riproduzione).
- 17/12: blocco B, commit 4d98edd (test), 8bf4c0e (RS-05), a53e5b7 (RS-06/08), 4c4fe90 (RS-07), d25ce8b (RS-09), a21d345 (RS-02/03), 3aaaf0d (RS-04), 27cb9de (RS-01), test UI.

## 6. Resoconto finale in 18 punti (17/12, commit 8eb014e)
1. **Versioni**: partenza 98.6.0 (46a5bf1, motore v98.4 / NB-98.4) → arrivo **98.7.0, motore v98.5 / NB-98.5** (8eb014e). Nessun merge, run-ci o installer.
2. **Anomalie**: RS-01…RS-16 (tabella §1). P0: RS-10. P1: RS-01…05, RS-11, RS-13, RS-14. P2: RS-06…09, RS-12, RS-15, RS-16.
3. **Già risolte prima**: nessuna delle 9 iniziali (tutte riprodotte con test che fallisce su 46a5bf1). Del pacchetto 17/12, i casi 03–09 erano già corretti da questa revisione: prova `verifica_pv.cjs` → PASS.
4. **Risolte ora** (verificate, test che fallisce sul codice precedente): RS-01…RS-11, RS-13…RS-16. **Aperta**: RS-12 (P2, crescita database, proposta ST-3).
5. **Trovate in autonomia**: RS-10 (P0), RS-11, RS-12, RS-16; limite di Prepara (30 persone: motore dimostra impossibile con 4 CPU, Prepara «nessuna impossibilità evidente» = controllo solo necessario, non sufficiente).
6. **Cause tecniche**: colonna «causa» della tabella §1.
7. **File modificati**: 17 moduli app (approval83, calendario330, home89, index.html, resoconto99, salvataggi97, server, settimane375 nuovo, ui330-calendario, ui90-colab/core/publish/week-model, version, week-audit83, weeks95, zucchetti95), motore + notebook, 20 test (8 nuovi), documenti.
8. **Funzioni consolidate**: cancella/ripristina settimana in un solo modulo (`GOPVWeekData`, prima tre percorsi); ore di assenza da una sola fonte (controllo finale → file per il motore); classificatore aperture/chiusure caricato allo stesso modo su server e app; straordinari per settimana (`overtimeOf`/`migrateOvertime`).
9. **Funzioni rimosse**: nessuna. Le 13 funzioni ridefinite a strati (`docs/MAPPA_DIPENDENZE.md`) non sono state toccate: consolidarle richiede prova di equivalenza (proposta ST-1).
10. **Test**: suite completa su ffb7328 **180/181**; l'unico FAIL (test_messaggi323: codice nuovo senza spiegazione) corretto e ripassato. Dopo il motore v98.5: rieseguiti tutti i test del motore e del notebook (motore91, pilota91, regole91, copertura180, curva100, colab200, rs16, rc_ciclo_ui, calcoli96_ui, versioni260, rs_anomalie_ui, rs_pacchetto, matrice): PASS. Non rieseguiti dopo v98.5: i test di prestazione non bloccanti (stabilita91, equita96) — percorso senza fonte invariato.
11. **Simulazioni**: negozi 7/10/13/15/20/25 persone percorso 12/12 PASS col motore reale; 30 persone impossibile (dimostrato); 40 persone «Mancanza certa» prevista e validazione bloccata; anno 2026 con 53 settimane (archivi coerenti, ripubblicazione senza doppioni, settimana 53 pubblicata e consuntivata). Simulazione logica: stessa settimana copiata 52 volte, quindi 28 settimane bloccate correttamente dalla regola «massimo 2 domeniche di riposo al mese».
12. **Tempi** (container, 2 thread): prima soluzione completa 7 p. 6–12 s, 13 p. 10–11 s, 20 p. 18 s, 25 p. 22–36 s; import 9,6 s; validazione/pubblicazione < 0,6 s; riapertura 5,2 s; salvataggio a fine anno 3,9 s (10 persone).
13. **Database**: nessuna migrazione irreversibile; campi nuovi facoltativi (`straordinari_v375`, `congelate[w].v:2`, `fonte_stabilita`, certificazione con `ricontrollo`); database vecchi: straordinari migrati in automatico; archivio v0.15 e migrazioni esistenti PASS.
14. **Colab**: protocollo dati PD-3 invariato. Il notebook NB-98.5 va caricato insieme a 98.7.0; con il notebook NB-98.4 il calcolo funziona ma avvisa della versione e ignora la fonte dei turni (comportamento di prima). Colab reale: **BLOCKED** qui (stesso codice Python eseguito in locale).
15. **Rischi residui**: RS-12 crescita database (P2); ricalcolo dopo malattia cambia quasi tutti i turni (usare Sostituzione; proposta MO-2); D-375, D-380 da confermare; prestazioni motore a 30+ persone su PC lento.
16. **Non eseguiti**: Colab reale, EXE Windows/installer, zoom 125/150 % reali (emulati), Zucchetti importato nel gestionale paghe, esperimenti con tempi lunghi (300 s+).
17. **Da approvare**: D-375 (straordinari = margine), D-380 (pubblicata con dati cambiati = certificazione negativa, stato invariato), proposte `docs/PROPOSTE_RS.md` (UI-1…4, ST-1…3, MO-1…3).
18. **Idoneità**: nessun P0/P1 aperto e test essenziali verdi → **pronta per run-ci e collaudo**, non per la distribuzione finché mancano run-ci, prova dell'installer su Windows e un calcolo reale su Colab con NB-98.5.

## 7. Aggiornamento dopo il resoconto (17/12 pomeriggio)
- **D-375 e D-380** confermate da Marco.
- **RS-12 risolta**: cronologia interna compressa (799 kB → 12 kB a copia; database di prova 25 → 2 MB), compattazione automatica dei database esistenti all'avvio. `tests/test_rs12_cronologia.js`.
- **RS-17 risolta** (P1): il caso dei 30 persone ora è segnalato prima del calcolo. Prepara: «Settimana · Magazzino · Servono almeno 14 turni (massimo 8 h a persona al giorno) · Le persone abilitate hanno al massimo 13 giorni di lavoro · Manca almeno 1 turno». Collaudo ripetuto: 30 e 40 persone «Mancanza certa», 7/10/13/15/20/25 «Nessuna impossibilità evidente» (nessun falso allarme). Test `tests/test_rs17_giorni.js` (fallisce sul codice precedente) + controprove (una persona in più, 4 giorni di contratto, 11 h al giorno, regole preferenziali).
- Il controllo resta **necessario, non sufficiente**: Prepara non può dimostrare che ogni settimana senza segnalazioni abbia una soluzione (lo fa il motore).
- **Suite completa su 67d18b4** (con anche i test di prestazione, 2 thread, tempi ×2): **181/184 PASS**. Il primo giro si è fermato per una pausa dell'ambiente al file 30 ed è ripreso dal 31; per un errore mio, per ~40 minuti sono girate due suite in parallelo (una fermata), quindi i tempi di quel tratto sono peggiori del normale.
  - `test_ev_gerarchia.js` FAIL = **difetto del test** introdotto con 98.7.0: leggeva l'ordine dei livelli del motore con il formato di prima (una sola lista). Test aggiornato (stesso controllo: ordine obblighi → fabbisogno → equità → qualità, livello 5 vuoto con le opzioni sperimentali spente). PASS.
  - `test_stabilita91.py` (prestazioni, non bloccante in CI) FAIL nella suite (82% contro soglia 85%); da solo PASS 91% (motore 98.6.0 sulla stessa macchina: 95%).
  - `test_equita96.py` (prestazioni, non bloccante in CI) FAIL nella suite e alla prima ripetizione da solo (MARIO senza domenica di riposo in una delle 6 settimane: livello «fabbisogno» chiuso per tempo, non ottimo); seconda ripetizione PASS; motore 98.6.0 PASS. **Intermittente**, legato al tempo di calcolo: col file di questo test (turni senza fonte) il modello del motore v98.5 è identico a v98.4. Resta tra i rischi: prestazioni del motore su macchina lenta.
- **Proposte decise su delega di Marco (D-382)**. MO-2 fatto nella Sostituzione: per coprire la malattia senza rifare la settimana serve quasi sempre spostare un giorno di riposo; prova col motore (13 persone, malattia MAR–MER, altri giorni bloccati): nessuna soluzione anche con straordinario, mentre il ricalcolo completo copre ma cambia 24 giornate di 10 persone. Ora la Sostituzione propone «C lavora martedì e riposa giovedì» (2 celle) quando togliere il turno del giovedì non apre scoperture; mai giorni passati, mai turni bloccati, mai in «Migliora la copertura». Test `tests/test_mo2_scambio.js` (fallisce sul codice precedente: «6 giorni lavorati, massimo 5») e `tests/test_mo2_scambio_ui.js` (programma reale: scheda, Applica = 2 celle, Ctrl+Z). UI-3 era già risolta (misurata). Non fatte: UI-1/2/4, ST-1/2, MO-1/3 (motivi in `docs/PROPOSTE_RS.md`).
