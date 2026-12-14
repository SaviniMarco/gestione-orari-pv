# Audit «coerenza simultanea» — 98.6.0 (14/12/2026)

Mandato di Marco del 14/12 pomeriggio sulla 98.5.0 (10630c9). Branch dedicato `claude/coerenza-simultanea`, PR verso
`claude/project-thread-z54xd1` **senza merge**. Motore v98.4 e notebook NB-98.4 **invariati** (nessuna modifica al motore).
Dati di test solo sintetici.

Identificativi: CS-01 (A1), CS-02 (A2), CS-03 (A3), CS-04 (A4), CS-05 (Prepara: persona obbligatoria e testo), CS-06
(copertura del direttore con assenza successiva), CS-07 (importazione), CS-08 (codice nuovo, verificatore). Decisioni
D-319…D-322.

## 1. Problema in una riga
Le sezioni controllavano ogni richiesta (presidio, cassa, ogni attività, chiavi) **da sola** contro tutte le persone libere:
la stessa persona poteva contare insieme per lo scarico, per gli ordini web, per la vendita e per aprire il negozio.

## 2. Anomalie riprodotte (98.5.0 → 98.6.0)
Scenari sintetici in `desktop/tests/fixtures/cs_scenari.js`; stessi dati nelle tre fasi del programma reale
(`tests/test_cs_anomalie_ui.js`).

| Caso | Simulazione ferie 98.5.0 | Prepara 98.5.0 | Controllo finale | Simulazione ferie 98.6.0 | Prepara 98.6.0 |
|---|---|---|---|---|---|
| A1 Scarico + Ordini web 10–12, abilitati Mario e Luca, Mario in ferie | VERDE | mancanza, testo «necessarie nel presidio» | 0/1 | ROSSO: 2 attività, servono 2, utilizzabile solo LUCA, MARIO in ferie, manca 1 persona per 2 h (2 ore-persona) | mancanza, «impegnate alla stessa ora in: LUCA (attività «Scarico merce»)» |
| A2 presidio 3 + scarico 10–12, 4 persone, 1 in ferie | GIALLO senza problemi | mancanza | presidio 2/3 | ROSSO: presidio vendita 2/3 10–12, 2 ore-persona | invariato (già corretto) |
| A3 CALZATURE / TESSILE / reparto personalizzato | VERDE (solo CASSA controllata) | mancanza | 0/1 | ROSSO, manca 1 persona per 6 h; con un abilitato secondario VERDE | invariato |
| A4 chiavi: unico titolare obbligato nello scarico 09–12 con apertura/chiusura = no | VERDE | **nessuna impossibilità** | chiavi 0/1 | ROSSO «chiavi per l'apertura 0 su 1: LUCA deve fare Scarico merce…» | mancanza «Chiavi apertura impossibili … LUCA (obbligatoria in attività «Scarico merce»)» |
| A4 chiusura (scarico 12–15) | VERDE | nessuna | chiavi 0/1 | ROSSO | mancanza |
| A4 controprova apertura_chiusura = sì | VERDE | nessuna | nessun errore | VERDE | nessuna |

## 3. Cause tecniche
1. `ferie100.weekCheck`: presidio contato con tutte le persone libere, comprese quelle in attività non di vendita (A2).
2. `ferie100.weekCheck`: controllo dei reparti solo per i gruppi chiamati CASSA o «solo cassa» (A3).
3. `ferie100.activityIssues`: ogni attività confrontata da sola con i suoi abilitati liberi (A1).
4. Chiavi (`ferie100` e `feasibility92`): titolari contati se presenti, senza guardare se sono obbligati in un'attività che
   non consente l'apertura/chiusura (A4). Il controllo finale e il motore lo sapevano già (AU-01, `no_key_groups_v99`).
5. `feasibility92`: il flusso c'era già, ma la persona obbligatoria non era vincolata alla sua attività e il testo chiamava
   «presidio» un'altra attività.
6. Copertura decisa dal direttore e assenza registrata dopo (trovata con il percorso §12): la copertura restava nel file
   per Colab come turno bloccato e contava nel controllo preventivo, anche con la persona in permesso.
7. Importazione del risultato Colab (trovata con il percorso §12): su una riga già presente e bloccata la copertura forzata
   del direttore restituita dal motore non veniva riportata (stesso schema di CR-13): il controllo finale vedeva la cassa
   scoperta.
8. Trovata dal verificatore indipendente nel codice nuovo (prima del commit finale): chi è in un'attività di vendita oltre
   il minimo non era contato in vendita (falso rosso). Corretta.

## 4. Correzione strutturale
Un solo controllo simultaneo nel modello condiviso `desktop/app/disponibilita100.js`:
- `GOPVDisp.Flow` (Dinic, lo stesso algoritmo che `feasibility92` usava già: ora lo prende da qui) e
  `GOPVDisp.slotFlow(spec)`: per un quarto d'ora assegna ogni persona a **una sola** richiesta.
- Compatibilità ammesse (le stesse del controllo finale `week-audit83`): reparti «di vendita» (curva) e attività di vendita
  sono parte del presidio vendita; reparti fuori curva (es. cassa) e attività non di vendita sono richieste separate; chi ha
  le chiavi può aprire/chiudere anche mentre vende o fa un'attività compatibile, non se l'attività ha
  `apertura_chiusura=false`; la persona obbligatoria fa solo la sua attività.
- Spiegazione: insieme in conflitto (Hall/König) = richieste che si contendono le stesse persone, persone utilizzabili,
  persone non disponibili con il motivo, persone mancanti, ore-persona (persone × durata). Fasce consecutive con la stessa
  causa unite.
- Due passate: solo regole obbligatorie (errore, ROSSO) e poi anche le preferenziali (avviso, GIALLO). Regole disattivate:
  nessun controllo.
- Chiavi: si cerca un insieme di titolari tenuti fuori dalle attività incompatibili senza perdere copertura (esatto fino a
  400 combinazioni; oltre, risultato marcato «non esatto»).

Usato da: simulazione ferie (`ferie100.simDay`), Prepara la settimana (`feasibility92`: chiavi e persone obbligate, testi),
sostituzioni (`sostituzioni100.newGaps`: scoperture nuove altrove, dal controllo finale prima/dopo).

## 5. Matrice: dove si applica ogni regola

Legenda: **S** = controllo simultaneo (una persona una cosa per quarto d'ora); **O** = sull'orario reale (per costruzione
una persona ha un ruolo per fascia); **M** = modello del motore (assegnazione); **C** = capacità (ore) e non per fascia;
**—** = non applicabile; **stima** = senza orario.

| Regola | Ferie (stima) | Prepara settimana | Sostituzioni | Bilancio ore | Motore | Importazione | Controllo finale | Server |
|---|---|---|---|---|---|---|---|---|
| Presidio vendita minimo | S | S (flusso) | O (prima/dopo) | O | M | conserva | O | stesso controllo finale |
| Reparti (tutti, non solo cassa) | S | S | O | O | M | conserva | O | idem |
| Cassa (indennità o abilitazione) | S | S | O | O | M | conserva | O | idem |
| Reparti secondari («Può coprire anche») | S | S | O | O | M | conserva | O | idem |
| Reparti esclusi / minimo disattivato | nessun controllo | idem | idem | idem | idem | — | idem | idem |
| Attività fisse e a matrice (fasce discontinue) | S | S | O | O per fascia | M (slot_min) | CR-13 | O | idem |
| Attività fascia flessibile / monte ore | C | C (giorno, settimana) | O | O | M | conserva | O | idem |
| Attività simultanee | S | S | O | O | M | conserva | O | idem |
| Chiavi apertura/chiusura (conteggio) | sì | sì | O | — | M | — | O | idem |
| Chiavi + attività senza apertura/chiusura | S | S | O | — | M (`no_key_groups_v99`) | — | O (AU-01) | idem |
| Persona obbligatoria in attività | S | S | O | O | M | conserva | O | idem |
| Copertura manuale del direttore | — (stima) | fissata, conflitto se assente | O | O | turno bloccato | conservata | O | idem |
| Assenza dopo la copertura | — | conflitto, non inviata | — | — | non riceve la copertura | — | O | idem |
| Permessi a ore | per fascia | per fascia | O | O | M | — | O | idem |
| Regole preferenziali | avviso | obiettivi | — | — | morbide | — | avviso | idem |
| Ore contrattuali, riposi, domeniche, equità | C (stima) | C | O | O | M | — | O | idem |

## 6. Test
| Test | Cosa verifica | Prima (98.5.0) | Dopo |
|---|---|---|---|
| `test_cs_anomalie.js` | A1–A4 nella simulazione ferie: numeri, cause, persone, controprove; prima/dopo (nuovo, aggravato, esistente) | FAIL (A1 verde) | PASS |
| `test_cs_anomalie_ui.js` | A1–A4 su programma reale: ferie, Prepara e controllo finale concordano | FAIL (ferie verde in A1, A3, A4; Prepara «nessuna impossibilità» in A4) | PASS |
| `test_cs_fasce.js` | riassortimento 07:30–08:15 ×3, 08:45–09:30 ×2, 14:15–14:45 ×1, 17:00–18:00 ×2 = 6,25 ore-persona in occorrenze e file per Colab; chi finisce alle 09:30 vende dalle 09:30 | — | PASS |
| `test_cs_verificatore.js` | 5000 combinazioni (2–7 persone), 85.978 quarti d'ora, verificatore per enumerazione indipendente: falsi verdi, falsi rossi, persone mancanti | 98.5.0 (per giorno, `tests/bench/cs_confronto_versioni.js`): 1.124 giorni su 2.764 con mancanza certa non segnalati | 0 / 0 / 0 |
| `test_cs_proprieta.js` | 225 negozi da 5, 7, 10, 13, 15, 20, 25, 30, 40 persone: monotonia, nessun doppio conteggio, mancanze dimostrate, mattino ≠ pomeriggio, ore-persona riconciliate, regole off/preferenziali | — | 0 anomalie |
| `test_cs_percorso_ui.js` | 18 passi con server, SQLite e motore reale: configurazione, direttore, attività simultanee, ferie simulate e approvate, Prepara, copertura del direttore, permesso successivo, Colab, importazione, controllo finale, sostituzione, validazione, pubblicazione, riapertura | FAIL al passo 5 (ferie «sostenibile, nessun problema nuovo» con Scarico e Ordini web contemporanei e un solo abilitato libero) | PASS 18/18 |

Test esistenti aggiornati solo nel **testo** atteso (stessi numeri): `test_cr_ferie`, `test_ev_ferie`, `test_au_ferie`,
`test_cr_proprieta` (P7: un'attività scoperta da sola resta segnalata; una coperta da sola può essere segnalata solo dentro
un conflitto con altre richieste).

## 7. Differenze residue e limiti (dichiarati)
1. Il controllo per quarto d'ora è **necessario, non sufficiente**: VERDE vuol dire «nessuna mancanza certa nei controlli
   eseguiti», non che esista un orario (ore di contratto, riposi, turni minimi li verifica il motore).
2. Attività in fascia flessibile o a monte ore: nella simulazione ferie solo capacità, non per quarto d'ora.
3. Attività che contano anche nel reparto o in cassa (`presidio_reparto`/`cassa` = sì): il loro conflitto è un avviso
   (controllo incompleto), mai un errore.
4. Chiavi prima dell'apertura o dopo la chiusura per un'attività: controllo del numero di titolari abilitati (AU-01), non
   simultaneo con le altre attività dello stesso minuto.
5. La simulazione ferie resta una stima senza orario: non legge i turni a mano né le coperture del direttore (le legge
   Prepara la settimana).

## 8. Numeri prima/dopo
- Prestazioni (programma reale, 40 persone, 3 anni di storico, mediana di 5): simulazione ferie 6 → 38 ms; tutto il resto
  entro il rumore (griglia 60/55 ms, cambio settimana 224/218 ms, controllo completo 68/60 ms, salvataggio 325/311 ms,
  riapertura con storico 1510/1192 ms). CPU a riposo invariata. Nessun timer aggiunto.
- Verificatore: 98.5.0 lasciava senza segnalazione il 40,7% dei giorni con mancanza certa (1.124 su 2.764); 98.6.0: 0.

## 9. Commit (branch `claude/coerenza-simultanea`, base 10630c9)
f45c89d controllo simultaneo + ferie · 6aa4e6d Prepara (chiavi, persone obbligate) · a9c55a2 sostituzioni (scoperture
nuove altrove) · bdb8215 test A1–A4 · 05c4e13 fasce discontinue e prima/dopo ferie · 5dc095a verificatore e proprietà ·
445d02c direttore e importazione, percorso 18 passi · bab9b7d versione 98.6.0 e documenti · commit finale: test percorso
con motore asincrono, durate, questo resoconto.

## 10. Suite completa (primo giro, 14/12, Linux 4 CPU, 2 thread solver, GOPV_TEST_TIME_SCALE=2, prestazioni comprese)
**170 PASS, 1 FAIL, 0 SKIP** (171 file, ~95 minuti). Nessuna soglia cambiata, nessun test tolto o ripetuto per farlo passare.
- FAIL `test_cs_percorso_ui.js` al passo 12 (importazione non salvata in 30 s). Riprodotto da solo. Causa: **difetto del
  test**, non del programma: il test lanciava il motore reale (240 s) in modo bloccante (`execFileSync`); per 4 minuti il
  processo che pilota Chromium non rispondeva, il salvataggio in corso nella pagina scadeva (limite 2 minuti) mentre il
  server lo registrava, e il salvataggio successivo veniva rifiutato come «un'altra finestra ha già salvato» (protezione
  corretta). A tempi ridotti (30 s) non succedeva. Correzione: motore in un processo asincrono, come negli altri percorsi.
  Dopo: **18/18 PASS a tempi pieni** (motore COMPLETO in 242 s).
- Il programma reale non ha questo blocco; resta vero che un salvataggio la cui risposta arriva dopo 2 minuti porta al
  rifiuto del successivo, con copia di recupero e barra rossa (comportamento già esistente, non modificato).
- Intermittenti storici (spezzati344, salvataggi97_ui, equita96, stabilita91): verdi in questo giro; restano sensibili ai
  tempi, un giro verde non li rende stabili.
- Test toccati dalle ultime modifiche (coverage92, importazione): test_prepara94_ui, test_cr_import_attivita_ui,
  test_cr_store_manager_ui (24 controlli), test_coperture92(_ui) PASS nella suite.


## 11. Resoconto in 12 punti
1. **Anomalie confermate**: A1, A2, A3, A4 (apertura e chiusura), tutte riprodotte sul programma reale (tabella §2).
2. **Nuove anomalie**: CS-05 (Prepara: persona obbligatoria non vincolata, testo «presidio» sbagliato), CS-06 (copertura
   del direttore con assenza successiva inviata a Colab), CS-07 (importazione: copertura forzata persa sulla riga bloccata),
   CS-08 (nel codice nuovo, trovata dal verificatore prima del commit).
3. **Causa**: ogni richiesta controllata da sola contro tutte le persone libere (§3).
4. **Correzione**: un controllo simultaneo per quarto d'ora nel modello condiviso, usato da ferie, Prepara e sostituzioni (§4).
5. **Numeri**: A1/A3/A4 da VERDE a ROSSO, A2 da GIALLO a ROSSO, controprove invariate; giorni con mancanza certa non
   segnalati 1.124/2.764 → 0; simulazione ferie 6 → 38 ms, resto invariato.
6. **Test eseguiti**: §6 e §10 (suite 170/171 al primo giro, il fallito era un difetto del test, poi 18/18).
7. **Non eseguiti**: CircleCI, installer Windows, Colab reale, Windows/Edge.
8. **Differenze con Colab**: motore invariato; il motore assegna già una persona a un solo gruppo per quarto d'ora e blocca le
   chiavi nelle attività senza apertura/chiusura. Il controllo del PC resta necessario, non sufficiente (§7).
9. **Rischi**: §7 (attività con presidio_reparto/cassa solo avviso; chiavi fuori orario non simultanee; flessibili per
   capacità); falsi rossi possibili se i dati delle attività sono incompleti (abilitati mancanti).
10. **Pronta per il collaudo**: sì, dopo run-ci di Marco e unione nella PR #26 (decisione di Marco).
11. **Pronta per la distribuzione ai negozi**: no, finché non c'è il collaudo su Windows con dati veri.
12. **Decisioni per Marco**: unione nella PR #26; D-320 (attività che contano anche nel reparto/cassa: avviso o errore);
    run-ci (il percorso a tempi pieni dura ~5 minuti in locale).

## 12. run-ci sulla PR 27 (777e589, 14/12 sera)
test-1, test-3 e prestazioni verdi; test-2 54/55: `test_browser86.js` in attesa per 60 s dopo «Conferma importazione».
Causa (riprodotta): l'import confronta i dati prima/dopo il backup; nei primi secondi dopo l'avvio i livelli storici
riscrivono `_app_version` (branding74, 7,2 s), su CPU lenta proprio durante il backup → «I dati sono cambiati durante il
backup» e nessun import. Già presente in 98.5.0 (in 97 era stato visto come attesa di 20 s e l'attesa era stata portata a
60 s: sintomo, non causa). Correzione CS-09: il confronto esclude le marche di versione. Test: riscrittura forzata durante il
backup (fallisce prima, passa dopo). Nessun legame con il controllo simultaneo.

Secondo run-ci su 4bde1cc: **tutto verde** (test-1, test-2, test-3, prestazioni, windows-installer 14/12 20:12 UTC).
PR #27 unita nel branch della PR #26 per decisione di Marco; D-320 confermata (avviso).
