# Curva ingressi, obiettivi per fascia e Money Time (v96, T-100)

Collaudo reale v95 (Ravenna), punti 2, 3, 4, 5, 6, 33, 34, 37. Branch `claude/project-thread-5m1uqf`, base PR #18.
Tutti i numeri di questo documento vengono da **dati sintetici** (`desktop/tests/fixtures/curva100_seed.js`,
33 persone inventate, ingressi giornalieri uguali nel totale a quelli del collaudo: 49.802 nella settimana).
Nessun dato reale è stato usato o caricato.

## 1. Causa del problema (BUG-100)
Nel collaudo l'FTE a budget era 0. Gli obiettivi per fascia venivano calcolati **solo** dalle ore budget:
senza budget Colab ha ricevuto in ogni fascia soltanto il minimo (3 persone) e ha distribuito le altre ore
senza sapere dove entrano i clienti. Risultato: presenze piatte, weekend sottocoperto, Money Time scoperto.

## 2. Regola nuova (D-100)
L'obiettivo automatico di ogni fascia = **presidio stimato sulla disponibilità effettiva**:
1. ore di contratto delle persone che contano nel presidio commerciale, meno ferie e assenze;
2. si parte dal minimo di ogni fascia;
3. le ore restanti vanno sulle fasce aperte in proporzione agli ingressi;
4. limite: persone presenti in quella fascia e ore di ciascuno; chi ha già un turno scritto e bloccato conta solo nelle fasce di quel turno (nessun obiettivo impossibile, BUG-104);
5. arrotondamento a persone intere giorno per giorno, senza perdere ore.

Il budget non serve più. Se c'è, resta visibile come riferimento.

### I livelli di presidio, dal più basso al più alto
| Livello | Da dove viene | Va a Colab? |
|---|---|---|
| Minimo di negozio | Regole › presidio minimo | Sì, obbligatorio |
| Minimo di reparto | Regole › Reparti (fasce) | Sì, secondo la modalità del reparto |
| Stimato (automatico) | Curva ingressi × ore disponibili | Sì, come obiettivo, se non c'è un manuale |
| Manuale | Scritto dal direttore, evento, obiettivi giornalieri | Sì, al posto dell'automatico |
| Budget | Ore budget distribuite sulla curva | No, solo riferimento |
| Pianificato | Turni della settimana (persone del presidio commerciale) | — (si confronta) |

## 3. Automatici e manuali (D-101)
- Automatici: ricalcolati sempre (ingressi, contratti, ferie, assenze, orari, eventi, Money Time).
- Manuali: si scrivono nella colonna **Obiettivo** della vista giorno; vuoto = automatico. Ogni manuale ha l'origine
  (direttore, evento, settimana, obiettivi giornalieri, «storico» se scritto da versioni precedenti).
- Se l'automatico cambia dopo un manuale, la fascia è segnalata «superato».
- **Ripristina il calcolo automatico**: per il giorno o per la settimana.
- Non previsto: un obiettivo manuale valido per tutte le settimane.

## 4. Grafici e confronto (punti 4 e 5, D-104)
- Produttività › Ingressi e obiettivi: grafico della **settimana intera** (predefinito), **media per ora**, **giorno**, **confronto**.
  Serie accendibili: ingressi, obiettivo, minimo, stimato, budget, pianificato, Money Time.
  Tabella: quota ingressi vs quota ore obiettivo per giorno e weekend.
- Quando si crea il file per Colab il programma salva una **fotografia** (ultime 30). All'importazione aggiunge il presidio generato.
  Il confronto mostra fotografia vs presidio attuale, con indicatori per giorno.

## 5. Money Time unico (punto 6, D-102)
Una sola regola per vista giorno, vista settimana, file Colab e motore (prima vista settimana e vista giorno usavano picchi diversi).
Regole › Money Time: automatico (predefinito) / misto / manuale; soglia feriali (80%) e soglia weekend; picco del giorno
(predefinito) o della settimana; griglia cliccabile; Maiusc+clic = eccezione solo per questa settimana.
Il criterio «picco della settimana» sposta quasi tutte le fasce nel weekend (scenario sintetico: da 28 a 8 fasce): non è predefinito.

## 6. Indicatori del motore (punto 33, D-105, BUG-101/102)
Ogni indicatore ha una formula oppure dice **«Non disponibile»** (mai 0% o 100% inventati):
copertura minimi, copertura curva (non dichiarata se l'obiettivo coincide col minimo), copertura Money Time,
minimi di reparto, ore esatte, CCNL. `pct_ccnl` ora conta le persone senza violazioni individuali obbligatorie
(prima contava le fasce di reparto scoperte e dava 0% senza violazioni). Il punteggio usa solo gli indicatori disponibili.

## 7. Pesi del motore e benchmark (punti 34 e 37, D-106)
Pesi e gerarchia **invariati** (obblighi → fabbisogno e Money Time → qualità). Motore `v96.0` solo per i nuovi indicatori
e per l'opzione `peso_giorno_v100` (premio alle ore di ogni giorno fino all'obiettivo del giorno), **spenta** perché peggiora.
Tolleranza sulla qualità commerciale per favorire l'equità (punto 34): non introdotta; va decisa con il benchmark dell'equità (altro thread).

Benchmark: motore reale (ortools 9.15), 300 s per calcolo, 2 core, stessa settimana sintetica (754 ore disponibili).
«Prima» = file come lo produceva la v95 senza budget (solo minimi). «Dopo» = obiettivi v96.

| Scenario | Variante | Esito | Ore nel weekend | Ingressi nel weekend | Correlazione oraria presenze/ingressi | Copertura obiettivo | Copertura Money Time |
|---|---|---|---:|---:|---:|---:|---:|
| R — come il collaudo (picco pomeriggio, weekend forte) | prima (v95) | COMPLETO | 27,6% | 44,4% | 0,03 | 81,9% | 77,0% |
| R — come il collaudo (picco pomeriggio, weekend forte) | dopo (v96) | COMPLETO | 33,6% | 44,4% | 0,888 | 94,1% | 96,3% |
| R — come il collaudo (picco pomeriggio, weekend forte) | prova con peso_giorno_v100 = 3 (scartata) | COMPLETO | 31,3% | 44,4% | 0,753 | 90,8% | 95,1% |
| A — traffico al mattino | prima (v95) | COMPLETO | 28,7% | 44,4% | 0,453 | 86,4% | 82,4% |
| A — traffico al mattino | dopo (v96) | COMPLETO | 32,7% | 44,4% | 0,799 | 92,9% | 91,0% |
| B — traffico al pomeriggio | prima (v95) | COMPLETO | 26,6% | 44,4% | -0,44 | 77,2% | 53,9% |
| B — traffico al pomeriggio | dopo (v96) | COMPLETO | 32,8% | 44,4% | 0,759 | 90,8% | 87,7% |
| C — traffico uniforme | prima (v95) | COMPLETO | 27,4% | 28,6% | 0,039 | 90,0% | 90,0% |
| C — traffico uniforme | dopo (v96) | COMPLETO | 26,5% | 28,6% | -0,066 | 96,2% | 96,2% |
| D — 60% degli ingressi nel weekend | prima (v95) | COMPLETO | 26,5% | 60,0% | -0,048 | 73,8% | 66,1% |
| D — 60% degli ingressi nel weekend | dopo (v96) | COMPLETO | 38,2% | 60,0% | 0,837 | 87,7% | 89,6% |
| D — 60% degli ingressi nel weekend | prova con peso_giorno_v100 = 3 (scartata) | COMPLETO | 35,7% | 60,0% | 0,776 | 85,4% | 87,9% |
| F — evento straordinario il giovedì | prima (v95) | COMPLETO | 31,5% | 39,1% | 0,212 | 83,2% | 76,0% |
| F — evento straordinario il giovedì | dopo (v96) | COMPLETO | 31,7% | 39,1% | 0,857 | 93,0% | 96,4% |

Scenario C: con ingressi uguali in ogni ora la correlazione non ha significato (circa 0 in entrambi i casi); conta la copertura, salita da 90% a 96%. Scenario E (due picchi): file generato ma non eseguito nel benchmark per mancanza di tempo. Copertura obiettivo e Money Time sono misurate in entrambe le varianti sugli obiettivi v96 (stessa misura).

Lettura: con gli obiettivi giusti il motore segue la curva (correlazione oraria presenze/ingressi da circa 0 a 0,8–0,9).
La quota di ore nel weekend sale ma resta sotto la quota di ingressi: lo impediscono i vincoli individuali
(giorni di riposo, domeniche, ore massime) e la capacità per fascia. Non è un errore di calcolo.

## 8. Limiti dichiarati
- Non provato su Colab reale, né su Windows, né sulla copia del database di Ravenna.
- Ferie inserite solo come causale di riga potrebbero non ridurre le ore disponibili della settimana.
- Le 8 persone escluse dal presidio commerciale ricevono 0 ore dal motore (33 → 25 a Ravenna): è il tema del thread equità/esclusioni, non corretto qui.
- I benchmark girano su una macchina condivisa: i valori possono variare di qualche punto tra esecuzioni.

## 9. Collaudo per Marco (T-101), sulla copia del database
1. Produttività › Ingressi e obiettivi: grafico «Settimana». Gli obiettivi seguono gli ingressi anche con budget 0?
2. Vista giorno sabato: colonne Stimato / Obiettivo / Origine / Budget. Scrivi un obiettivo, poi «Ripristina il calcolo automatico».
3. Regole › Money Time: prova automatico e misto; clic su una fascia; Maiusc+clic per un'eccezione della sola settimana.
4. Pagina Colab: riepilogo ore (contratto, escluse, ferie, disponibili, minimi). Crea il file, calcola su Colab, importa.
5. Produttività › Confronto: fotografia del file vs presidio importato. La quota weekend è salita rispetto al collaudo?
6. Finestra di scelta A/B: nessun indicatore a 0% o 100% senza motivo; dove manca il dato c'è «Non disponibile».

## Schermate (dati sintetici)
`docs/screenshots/v96/`: 1_settimana, 2_media, 2_confronto, 3_giorno_sab, 4_moneytime, 5_colab.

## File
`desktop/app/curva100.js` (fonte unica: calcolo, manuali, Money Time, fotografie, esportazione),
`desktop/app/ui100-curve.js` + `ui100.css` (grafici, confronto, editor Money Time),
`productivity-ui86.js`, `realtime85.js`, `ui90-*.js`, `index.html` (collegamenti),
motore `presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py` + notebook (cella 2 identica, cella 4 `_metrics`).
Test: `test_curva100.js`, `test_curva100_ui.js`, `test_curva100.py`.
