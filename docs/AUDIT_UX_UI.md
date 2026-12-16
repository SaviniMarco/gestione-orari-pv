# Revisione UX/UI — consegna 1 (blocchi A e B)

Richiesta di Marco del 15/12/2026, confermata con 4 aggiustamenti: prima A+B, poi STOP per valutare le anteprime prima di C–F.
Branch `claude/project-thread-z54xd1` (PR #26). Nessun merge, nessuna run-ci, nessun installer senza autorizzazione.
Motore Colab, notebook e regole aziendali invariati. Database compatibile (nessun campo nuovo obbligatorio).

## 1. Metodo e scenario
- **Scenario sintetico «Ravenna»** (`desktop/tests/fixtures/ravenna_ux_seed.js`): 33 persone (975 h di contratto), 8 reparti
  (CASSA, ACTIVE, SOPPALCO, MAGAZZINO, VISUAL, UOMO-DONNA, ECOMM, DIREZIONE), apertura 9–20 (domenica 10–20), budget dei giorni
  20.822 / 22.048 / 26.681 / 26.129 / 30.373 / 56.238 / 48.367 € (settimana 230.658 €), 3 attività (scarico, riassortimento a
  fasce discontinue, ordini web), ferie di 2 persone, FTE budget non inserito.
- **Percorso reale del direttore** (`desktop/tests/ux/scenario_ravenna.js`): programma A → «Scarica l’Excel unico» → programma B
  appena installato → trascina il file → conferma → file per Colab → **motore reale** (Python OR-Tools del notebook, 600 s sul
  PC di prova, 2 thread) → «Importa il risultato». Esito: 941 h pianificate su 941 dovute, presidio minimo coperto tutti i
  giorni, 3 criticità bloccanti (attività senza persone alle 7:30). Il codice del motore era «PARZIALE» per le attività.
- **Screenshot e misure** (`desktop/tests/ux/cattura.js`): stessa cartella dati, programma PRIMA (commit 265d933, 98.6.0) e
  DOPO; tutte le 15 schermate del menu a 1366×768 e 1920×1080. Misure automatiche: scorrimento orizzontale, persone visibili
  per intero nella prima schermata, carattere più piccolo, testi sotto 11 px, errori JavaScript.

## 2. Blocco A — anomalie (prima della parte grafica)
| # | Anomalia | Riprodotta | Causa | Correzione | Test prima → dopo |
|---|---|---|---|---|---|
| 3.1 | Budget dei giorni sostituito dalla distribuzione del budget settimanale (tutti i giorni 33.385 €, domenica 30.350 €) | Sì, con lo scenario (Excel unico) | `projectBudget` (productivity-ui86) ridistribuiva sempre la settimana sui pesi degli ingressi | Precedenza: giorno esplicito del calendario > valore importato > distribuzione del **solo residuo** sui giorni senza budget. Somma dei giorni sopra la settimana (o tutti espliciti e diversa) = **segnalata**, nessun valore cambiato (D-364) | `test_ux_a_ui` FAIL su 265d933 → PASS |
| 3.2 | Reparto «GRUPPO 1» dell’installazione rimasto accanto ai reparti veri | Sì (9 reparti invece di 8) | Il reparto di partenza non era distinguibile da uno vero | Marcato `_segnaposto` nelle installazioni nuove; tolto all’importazione solo se il file crea reparti veri, non lo elenca e **nessun dato lo usa** (persone, turni, archivio, attività, regole, storico). Un «GRUPPO 1» usato o presente nel file resta; un reparto esistente non è mai cancellato (D-365) | `test_ux_a_master` (5 casi) e `test_ux_a_ui` |
| 3.3 | FTE budget mancante trattato come 0 | Sì (FTE 0 dopo l’import, «Ore disponibili 0 h») | Valore vuoto letto come numero | Messaggio «Inserisci gli FTE a budget per calcolare la copertura prevista.» con collegamento al calendario; i testi «Con le ore a budget…» non compaiono senza FTE. Distinzione mancante / zero voluto / valore (D-366) | `test_ux_a_ui` FAIL → PASS |
| 3.4 | Produttività pianificata con settimana incompleta presentata come definitiva | Sì (2347,7 €/h con 98 h su 941) | Nessuna indicazione di completezza | «(provvisoria)» + ore pianificate su dovute, % completamento, ore mancanti in Pianificazione, Budget e produttività e Home; **formula invariata** (ricavi budget ÷ ore pianificate) (D-367) | `test_ux_a_ui` (formula verificata) |
| 3.5 | Riverifica delle correzioni di coerenza risorse | — | — | Nessuna modifica necessaria | 28/28 test CS/CR/AU verdi |
| UX-A | Excel unico di un’altra installazione rifiutato con 37 errori «Codice att-001 sconosciuto» | Sì, costruendo lo scenario | Il codice attività era valido solo nell’installazione di origine | Codice sconosciuto = attività esistente con lo stesso nome (avviso); nuova attività che conserva il codice **solo se il programma non ha ancora attività** (installazione nuova); con attività proprie un codice sconosciuto con nome nuovo resta un errore (regola di `test_ev_excel`, emersa dalla suite completa); codice non valido = errore chiaro; matrice controllata dopo aver letto le fasce (D-368) | `test_ux_a_master` FAIL su 265d933 → PASS |

## 3. Problemi rilevati nelle schermate (prima)
1. **Pianificazione a 1366×768: solo 7 persone visibili** (18 a 1920×1080): intestazione su 5 righe (7 passi, titolo, viste,
   5 riquadri indicatori, filtro), turni spezzati e reparti su 3–5 righe per cella, griglia limitata a «altezza − 290 px».
2. **Due percorsi diversi** sulla stessa pagina: 7 passi (Configura…Consuntiva) in alto e lettere A–G nello stato; in Home un
   terzo elenco A–G come filtri. Il direttore deve imparare 14 etichette per dire «dove sono».
3. **Home**: 7 indicatori su riquadri alti, criticità e tabella dei giorni affiancate; i giorni non dicono se il presidio è coperto.
4. **Menu**: aree «Configurazione / Pianificazione periodica / Settimana / Controllo di gestione / Amministrazione» miste tra
   cose annuali e settimanali; icone Unicode che cambiano aspetto con il font di Windows.
5. **Testo sotto 11 px** in tutte le schermate (il «small» del browser scendeva a 10,4 px; 14 elementi in Pianificazione).
6. **Vista giorno**: nome della persona coperto dalle ore e dal reparto («PA…»); pulsanti su una riga separata.
7. Calendario annuale: 5 testi a 10 px (fuori da questa consegna: blocco C).

## 4. Due alternative di struttura e scelta
**Alternativa 1 — Menu per aree di lavoro + barra delle 4 fasi** (scelta). Menu fisso: Home · Persone · Fabbisogno · Orari ·
Pubblicazione · Analisi · Impostazioni · Dati e sicurezza. In cima alle pagine della settimana e in Home una sola barra con le
4 fasi Prepara › Pianifica › Controlla › Pubblica, che dice dove si è e porta alla schermata giusta.

**Alternativa 2 — Menu per percorso della settimana.** Voce principale «Settimana» con 4 schede (Prepara, Pianifica, Controlla,
Pubblica) come navigazione; il resto in «Archivi» (persone, fabbisogno), «Analisi», «Impostazioni».

| | Alternativa 1 (scelta) | Alternativa 2 |
|---|---|---|
| Ritrovare una schermata | Sempre nello stesso punto del menu | Dipende dalla fase: la stessa funzione (es. ferie) sta in «Prepara» o in «Archivi» |
| Lavori non settimanali (contratti, calendario annuale, regole) | Aree proprie | Nascosti sotto «Archivi/Impostazioni» |
| Percorso guidato | Barra delle 4 fasi in Home e nelle pagine della settimana | Più forte (è il menu stesso) |
| «Verifica e pubblica» | Una schermata che copre Controlla e Pubblica | Da dividere in due schermate |
| Rischio sul programma | Basso: cambiano gruppi, etichette, icone; id e scorciatoie invariati | Alto: ricostruzione della navigazione e delle schede |

Motivo della scelta: un direttore lavora sulla settimana ma entra spesso per un’operazione puntuale (una ferie, un contratto, il
budget). Con l’alternativa 1 il posto delle cose non cambia mai e il percorso resta visibile nella barra delle fasi; si ottiene
il vantaggio principale della 2 senza spostare le funzioni.

## 5. Blocco B — cosa è cambiato
- **Menu** (D-360): 8 aree, 14 voci, icone SVG monocromatiche disegnate nel programma. «Excel unico» e «Backup» in Dati e
  sicurezza; «Regole e presidi» in Impostazioni. Id delle voci invariati (scorciatoie, Ctrl+K, test).
- **Fasi e stati** (D-361): barra unica Prepara / Pianifica / Controlla / Pubblica (fatta ✓, in corso con lo stato e i
  bloccanti, da fare). Stati senza lettere: Da preparare, In compilazione, Da controllare, Con criticità, Validata,
  Pubblicata, Modificata dopo la pubblicazione (o dopo la validazione, se mai pubblicata). Le lettere A–G restano solo come
  id interni.
- **Home «scrivania del direttore»** (D-362): negozio, settimana, stato e **una sola azione principale** (la prossima da fare);
  barra delle fasi; **7 giorni a colpo d’occhio** (presidio coperto o ore scoperte con simbolo, ore, persone, budget, assenti;
  clic = apre il giorno); indicatori su una riga; criticità raggruppate.
- **Pianificazione** (D-363): titolo e azioni su una riga, viste + filtro + copia su una riga, indicatori su una riga, griglia
  alta quanto lo schermo, righe da 30 px, nome e ore di contratto sulla stessa riga, turno spezzato su due righe (una per fascia),
  reparto effettivo «→ CASSA» accanto alla fascia (fasce e reparto principale nel suggerimento), attività con simbolo ◆,
  **Schermo intero** (nasconde menu, fasi e indicatori; Esc per uscire). Intestazione dei giorni e colonna dei nomi fisse.
  Vista giorno: nome sempre leggibile, azioni secondarie in «Altro».
- **Caratteri**: nessun testo sotto 11 px nelle 15 schermate (regola unica nel design system).

## 6. Misure prima / dopo (stessa cartella dati, settimana pianificata dal motore)
| Schermata | Persone visibili 1366×768 | Persone visibili 1920×1080 | Testi < 11 px | Scorrimento orizzontale |
|---|---|---|---|---|
| Pianificazione settimana | 7 → **15** | 18 → **24** | 14 → 0 | no → no |
| Pianificazione giorno | 3 → 6 | 11 → 11 | 11 → 0 | no → no |
| Home | — | — | 1 → 0 | no → no |
| Altre 12 schermate | invariate | invariate | 1–4 → 0 (Calendario 6 → 5) | no → no |

Screenshot reali affiancati: cartella di progetto `ux-revisione-1512/confronto_*.png` (Home, settimana, giorno × 2 risoluzioni).

## 7. Prova grafica (40 combinazioni × 2 schermate)
`desktop/tests/test_ux_grafica_ui.js`: Home e Pianificazione su 1920×1080, 1600×900, 1536×864, 1366×768, 1280×720, 1024×768,
768×1024, 390×844 × zoom 90/100/110/125/150 %. Controlli: nessuno scorrimento orizzontale della pagina, azione principale
visibile nella prima schermata, nessun testo sotto 11 px, nessun errore JavaScript, intestazione e nomi fissi; in
Pianificazione ≥ 12 persone a 1366×768 e ≥ 20 a 1920×1080. **80/80 PASS** (con la settimana a rotazione del test: 12 e 21
persone; con la settimana del motore: 15 e 24). Al primo giro falliti 3 casi, corretti: pulsante principale troppo largo a
390 px con zoom 125–150 %, 11 persone a 1366×768 (indicatori su due righe, orari di apertura nell’intestazione dei giorni).

## 8. Revisione critica: direttore al primo utilizzo
Fatto bene: capisco in 5 secondi la settimana (7 giorni colorati con simbolo e testo), so cosa fare (un solo pulsante), la
griglia mostra quasi tutto il reparto in una schermata. Resta da migliorare (proposto per C–F, non fatto):
1. «Verifica e pubblica» nel menu e «Controlla/Pubblica» nelle fasi: due nomi per la stessa schermata.
2. In Verifica e pubblica i pulsanti Valida e Pubblica sono visibili anche quando bloccati.
3. Home: «Straordinari / mancanti» va a capo; gli indicatori occupano spazio ma non portano a una schermata.
4. Vista giorno: le barre dei reparti coprono l’orario del turno; il filtro «Mostra» occupa una riga.
5. Lo stato compare due volte (barra in alto e titolo).
6. Calendario annuale ancora con testi a 10 px; schermate di Regole e Dipendenti non ancora ridisegnate.
7. Il turno spezzato lungo (es. «11:30–16:30») con il reparto accanto viene troncato a 1366 px: il dettaglio è nel suggerimento.

## 9. Cosa resta (blocchi C–F, dopo la valutazione di Marco)
C: schermate Persone, Fabbisogno, Impostazioni con lo stesso schema; D: Verifica e pubblica (fasi Controlla/Pubblica);
E: aggiornamenti senza ridisegni completi (§16) e prove A–F (§19); F: diagnosi schermata bianca su Windows (separata).

## 10. Resoconto in 14 punti
1. Anomalie 3.1–3.4 corrette, 3.5 riverificata, 1 anomalia nuova (UX-A) trovata e corretta.
2. Ogni correzione ha un test che fallisce sulla versione precedente (265d933) e passa ora.
3. Formule invariate (produttività, ore disponibili); nessun valore modificato in silenzio.
4. Reparti reali mai cancellati; il segnaposto solo se inutilizzato.
5. Struttura: 2 alternative valutate, scelta la 1 (menu per aree + 4 fasi) con motivazione.
6. Menu a 8 aree con icone SVG; id invariati.
7. 4 fasi e 7 stati senza lettere; id A–G interni invariati.
8. Home con un’azione principale e i 7 giorni.
9. Pianificazione: 15 persone a 1366×768 (prima 7) e 24 a 1920×1080 (prima 18).
10. Nessun testo sotto 11 px nelle schermate di questa consegna.
11. Prova grafica 80/80; 21 test UI collegati verdi; 2 test aggiornati solo nelle etichette (requisito cambiato, nessuna soglia).
12. Suite completa: vedi `TEST_REPORT.md`.
13. Motore, notebook, regole, database: invariati. Nessun merge, run-ci o installer.
14. Prossimo passo: valutazione delle anteprime da parte di Marco, poi C–F.

## 11. Ciclo 2 (16/12): correzione pagina per pagina
Richiesta di Marco: «correggi pagina per pagina, funzione per funzione, layout per layout, in base alla soluzione migliore».
Anteprime prima (fine ciclo 1) / dopo: `/mnt/project-files/ux-revisione-1512/ciclo2/` (12 schermate a 1366×768).

| Schermata | Problema | Correzione | Misura |
|---|---|---|---|
| Home | 7 riquadri ripetevano i dati dei giorni; criticità in fondo con solo un link | criticità in cima, «Correggi» per tipo; sintesi su una riga (D-369) | 1 riga di indicatori a 1366 |
| Pianificazione | 3 righe di comandi | 1 riga; Schermo intero a icona (D-370) | 15 persone a 1366×768, 23 a 1920×1080 |
| Cella turno | «9-12:45 → CASSA 15:45-20…» illeggibile | solo orari, ↔ / attività compatta, dettaglio nel suggerimento (D-372) | — |
| Menu | 7 aree, 14 voci | 5 aree, 13 voci (D-371) | — |
| Vista giorno | reparto copriva l’orario; filtro su una riga | fascia sotto la barra; filtro in barra | 12 persone visibili a 1366 |
| Dipendenti | 2 righe per persona, note tagliate | 1 riga, chiavi A+C unite | 15 righe (prima 10) |
| Ferie e assenze | totali fuori schermo a 1366 | colonne compatte | nessuno scorrimento orizzontale |
| Attività operative | fuori dal design system, scorrimento orizzontale | dentro .u-page, colonne flessibili | — |
| Budget e produttività | «Ore budget 0,0» e Δ = tutte le ore senza FTE | «—» (come 3.3) | — |
| Verifica e pubblica | spiegazione di 8 voci prima delle azioni; Valida/Pubblica sembravano attivi | «Correggi» e casi prima; spiegazione chiusa; pulsanti in attesa con motivo (D-373) | — |
| Excel unico, Backup | titolo piccolo / «1 settimane» | titolo di pagina; singolare corretto | — |
| Calendario annuale | 5 testi a 10 px | 11 px | 0 testi sotto 11 px in tutte le schermate |

Punti §8 risolti: 2, 3, 4, 6 (Calendario). Restano: 1 (nome «Verifica e pubblica» vs fasi), 5 (stato due volte: tenuto perché
richiesto da UX 10/12), Regole e presidi (già coerente, non ridisegnata), blocchi E–F.
