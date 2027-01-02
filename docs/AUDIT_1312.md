# Audit indipendente del 13/12/2026 sulla 98.3.0 — correzioni nella 98.4.0

Mandato di Marco del 13/12 (5 anomalie riprodotte, regole condivise, scenari A–U, presidio commerciale, generatore locale).
Branch `claude/project-thread-z54xd1`, PR #26. Nessun merge, nessun run-ci senza «run-ci» di Marco. Dati di test solo sintetici.

## 1. Anomalie

| Anomalia | Riprodotta | Causa | Correzione | Test prima | Test dopo | Stato finale |
|---|---|---|---|---|---|---|
| AU-01 Chiavi al primo ingresso e all'ultima uscita (CRITICA) | Sì: scarico 08–09 senza chiavi, apertura al pubblico 09 → nessun errore | Controllo chiavi solo sulla prima/ultima fascia commerciale, in controllo finale, preventivo, motore e verificatore | Momenti chiave = primo ingresso e ultima uscita di ogni blocco continuo di presenza (anche giorni chiusi con inventario); chi fa un'attività che non consente di aprire non conta; stessa regola in controllo finale, preventivo, motore Colab (vincolo su ogni intervallo, anche fuori orario) e verificatore | `test_au_chiavi.js` FAIL, `test_au_chiavi_motore.py` FAIL | 14 + motore PASS | Risolta (6ac05fd) |
| AU-02 Bilancio attività (CRITICA) | Sì: 1 h assegnata su 9 → 39 h disponibili invece di 31 | `balance()` sostituiva in blocco il totale richiesto con l'assegnato appena esisteva un'ora assegnata | Riconciliazione per attività e giorno (monte settimanale per settimana), minuti interi, l'eccedenza di un'attività non copre la mancanza di un'altra | `test_au_bilancio.js` FAIL | PASS | Risolta (2eefeb9) |
| AU-03 Ferie e validità del contratto (ALTA) | Sì: assunto/cessato contato tutta la settimana, direttore ignorato per le chiavi | Simulazione ferie senza validità del contratto per giorno; chiavi, cassa e attività non controllate | Contratto valido giorno per giorno; direttore conta per le chiavi; minimo cassa; attività obbligatorie con abilitati liberi; ore solo sui giorni in contratto | `test_au_ferie.js` FAIL | 11 PASS | Risolta (9ea60d3) |
| AU-04 Copia con contratto terminato (ALTA) | Sì: turno copiato a chi ha finito il contratto | La copia valutava assenze e chiusure ma non il contratto alla data di arrivo; «Applica» non ricontrollava | 4 categorie (copiabile / incompatibile / da rivalutare / saltato) con motivo; ricontrollo riga per riga all'applicazione | `test_au_copia.js` FAIL | PASS | Risolta (936b0ad) |
| AU-05 Arrotondamenti (ALTA) | Sì: 63 punti con `toFixed(1)` o arrotondamenti intermedi | Ore arrotondate a un decimale nei calcoli e nelle viste | Calcoli in minuti interi; arrotondamento solo in visualizzazione a 2 decimali (`GOPVHours.fmt`); motore `ore_presidio` a 2 decimali | `test_au_ore.js` FAIL | PASS (anche scansione del sorgente) | Risolta (942fc25) |
| AU-06 Contratto valido: regola non condivisa (nuova, punto 6) | Sì: turno prima dell'assunzione senza errore; ore dovute 40 h a chi entra giovedì; sostituto non ancora assunto proposto; Colab lo considerava disponibile | Sei funzioni con sei regole diverse (solo `cessato`, solo date, niente) | `contractActive` e `weekContractHours` in `risorse100.js` usate da controllo finale (`FUORI_CONTRATTO`, ore dovute in proporzione), sostituzioni, file per Colab (giorni indisponibili «fuori_contratto», FTE della settimana), blocco attività | `test_au_contratto.js` FAIL | PASS + `test_au_contratto_ui.js` | Risolta (4710dda); calcolo delle ore dovute in attesa di conferma (scheda a Marco, D-307) |
| AU-07 Ore «in vendita» del bilancio (nuova, punto 8) | Sì: 24 h «in vendita» contro 19 h di presidio reale | Contava come vendita l'ingresso prima dell'apertura senza attività e le ore del direttore escluso dal presidio | Vendita solo in orario e solo per chi conta nel presidio; voci separate: attività in apertura, esclusi, fuori orario; 26 = 19 + 1 + 4 + 2 | `test_au_presidio.js` FAIL | PASS | Risolta (50c1817) |
| AU-08 Cambio settimana durante una simulazione (nuova, scenario S) | Sì: la scheda «Sostituzione» restava aperta sulla nuova settimana | Le schede di simulazione non ricordavano la settimana; «Applica» non ricontrollava | La scheda ricorda la settimana e si chiude se cambia; «Applica» ricontrolla settimana e dati | `test_au_scenari_ui.js` FAIL | PASS | Risolta (ed451ea) |
| AU-01 bis Velocità del motore (nuova, dalla suite) | Sì: stabilità turni 84–86% contro 99% | Il nuovo vincolo chiavi creava una variabile per ogni fascia | Fasce con presidio obbligatorio ≥ 1 = presenza certa, nessuna variabile | `test_stabilita91.py` FAIL | 90% / 96% (98.3.0: 92% / 95%) | Risolta (27b459d) |
| AU-09 Orario del giorno per le attività (nuova, punto 6) | Sì: attività generate in un giorno chiuso dal calendario; ore prima di un'apertura speciale contate in apertura | Attività su orario base di Regole, controllo finale su orario effettivo (calendario) | `openFromCfg` usa `effectiveConfig` del controllo finale | `test_au_orario.js` FAIL | PASS | Risolta (bef31f4) |

## 2. Funzioni con regole incoerenti (trovate e allineate)
- **Contratto valido** (AU-06): controllo finale, ore dovute, sostituzioni, file per Colab, blocco attività, ferie, copia. Ora una sola funzione.
- **Momento delle chiavi** (AU-01): controllo finale, controllo preventivo, motore, verificatore, simulazione ferie.
- **Orario del giorno** (AU-09): attività su orario base, resto su orario effettivo. Nota: ferie e copia usano `calendario330.resolveDay` (stessa fonte del calendario).
- **Ore in vendita** (AU-07): bilancio diverso dal presidio del controllo finale.
- **Arrotondamenti** (AU-05): un decimale in 63 punti.
- Coerenti già prima (verificato): presenza fisica e presidio commerciale (`coverage`/`deptCoverage`), abilitazione reparto/cassa (`canCover`), conversione orari (`hours.js`).
- **Non gestite perché non esistono nel database**: variazioni contrattuali con decorrenza (cambio FTE a metà periodo) e sospensioni. Oggi un contratto ha inizio, fine, FTE unico. Non inventate.

## 3. Scenari incrociati A–U (punto 7)
`tests/test_au_scenari.js` (19 scenari, conti rifatti a mano), `tests/test_au_scenari_ui.js` (S), `tests/test_calcoli96_ui.js` (T).

| | Scenario | Esito verificato |
|---|---|---|
| A | Malattia con scarico e vendita | Scarico scoperto (errore), presidio −1 in tutte le fasce, 1 h di attività mancante, ore dovute ridotte |
| B | Malato l'unico con chiavi al pre-apertura | Apertura 08:00 e chiusura scoperte |
| C | Ferie di persona obbligatoria | Errore «assente» con sostituti, nessuna modifica automatica |
| D | Sostituto impegnato sul web | Non conta nel presidio, non proposto come copertura della vendita |
| E | Attività ricorrente cambiata per una settimana | Solo quella settimana cambia |
| F | Attività a cavallo dell'apertura | Chiavi alle 08:30, presidio 2-2-3, 0,5 h fuori orario + 0,5 h in apertura |
| G | Copertura cambiata dopo la pubblicazione | Scopertura segnalata con la nuova regola, turni invariati (preventivo: `test_resoconto99`) |
| H | Copia con contratto terminato | Incompatibile, non scritto |
| I | Ripristino dallo storico dopo cambio contratto | Turno ripristinato, contratto invariato, `FUORI_CONTRATTO` |
| J | Attività in fascia non autorizzata | 0 su 60 min validi (errore); dentro la fascia nessun errore |
| K | Due attività incompatibili | `ATTIVITA_SOVRAPPOSTE`, ore contate una volta |
| L | Direttore escluso dalla vendita che apre e chiude | Chiavi coperte, presenti 3 contati 2 |
| M | Attività obbligatoria non fatta con presidio 100% | Errore attività presente |
| N | Ferie inserite dopo la generazione | `ASSENZA_VIOLATA`, ore dovute ridotte |
| O | Assunto a metà settimana senza storico | `FUORI_CONTRATTO`, contratto della settimana in proporzione, nessuno storico creato |
| P | Domenica R e nuova attività | Errore da decidere, riposo non toccato |
| Q | Fasce non consecutive | 2 h valide, presidio −1 solo nelle due fasce |
| R | Negozio chiuso con inventario | Nessun presidio, chiavi richieste, ore tutte fuori orario |
| S | Cambio settimana durante una simulazione | Simulazione scartata, nessuna scrittura (AU-08) |
| T | Import Colab dopo modifiche | Turni a mano → autorizzazione; nuova assenza → bloccato (`test_calcoli96_ui`) |
| U | Reparti con persone in comune che fanno attività | Mai in due reparti, in nessun reparto durante l'attività |

Interfaccia, salvataggio, riapertura e annulla sono coperti dai test UI delle singole funzioni (sostituzioni, copia, storico, attività, ferie); non per ogni scenario.

## 4. Presidio commerciale (punto 8)
`tests/test_au_presidio.js`: 16 fasce ricontate a mano persona per persona. Mai più contati che presenti; assenti, pause,
attività escluse dalla vendita, esclusi dal presidio non contano; nessuno in due reparti; attività prima dell'apertura senza
presidio; presidio solo in orario commerciale; minimo, obiettivo da budget e pianificato restano valori separati; ore riconciliate.
Grandezze separate nel programma: domanda teorica (`GOPVWeek.demand`), minimo (`required`), budget (`target`), stimato
(controllo preventivo), pianificato (`have`), effettivo (consuntivo, Resoconto settimane).

## 5. Generatore locale: benchmark futuro (punto 9, NON sviluppato)
Il prototipo EV-20 resta spento (`ATTIVO:false`, D-302). Se un giorno si riprende, lo si giudica così, sullo stesso PC, contro Colab:
- **Organici**: 5, 7, 10, 13, 15, 20, 25, 30, 40 persone; per ciascuno una settimana normale, una con 2 assenze e una con attività operative.
- **Criteri**: velocità (secondi al primo orario valido), semplicità (passaggi del direttore), funzionamento offline, % di orari completi
  (verificatore indipendente, zero errori obbligatori), piccole correzioni (sostituzione/estensione senza ricalcolo), qualità come
  soluzione iniziale per Colab (tempo di Colab con e senza partenza).
- **Soglia per proseguire**: completo almeno come Colab fino a 15 persone e mai errori obbligatori; sopra, solo come partenza per Colab.
- Fuori portata: OR-Tools o Python sul PC (vincolo di Marco).

## 6. Prove eseguite, regressioni, prestazioni, compatibilità
Numeri completi in `TEST_REPORT.md` (98.4.0). In sintesi: primo giro 148/153; secondo giro sul motore corretto 39/40;
regressione del motore trovata e corretta (vincolo chiavi, AU-01 bis, 27b459d); intermittenti dichiarati: test_spezzati344,
test_salvataggi97_ui, test_equita96 (quest'ultimo fallisce anche sulla 98.3.0). Compatibilità: nessun cambio di struttura del
database; i nuovi campi (fte_contratto nel file per Colab, voci del bilancio) sono aggiuntivi; migrazione 97→98 e salvataggi PASS.
