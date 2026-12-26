# Consegna del piano evoluzione intelligente (blocchi A–H) — 98.3.0

Mandato di Marco del 12/12/2026. Piano e stato riga per riga: `docs/PIANO_EVOLUZIONE_INTELLIGENTE.md`.
Guida per il negozio: `docs/GUIDA_DIRETTORE.md`.

Legenda della verifica: **[C]** nel codice · **[T]** test automatico · **[UI]** interfaccia (test Playwright sul programma
vero) · **[DB]** database SQLite · **[W]** Windows · **[Colab]** Colab reale · **[NV]** non ancora verificato.

## 1. Versione e commit di partenza
98.0.0 (consolidamento RC), motore v98.0, notebook NB-98.0, commit `4efea07` sul branch `claude/project-thread-z54xd1`.

## 2. Versione e commit finali
98.3.0, motore v98.2, notebook NB-98.2. Commit funzionale `ddafe4a`; CircleCI diviso in tre job `3b40494`; questo
resoconto nel commit successivo. Tappe: 98.1.0 (`6429958`, blocchi A–C), 98.2.0 (`63f9249`, matrice attività B2).

## 3. Funzioni già esistenti riutilizzate (nessun algoritmo duplicato)
- Controllo finale `GOPVWeekAudit` [C][T]: lo usano sostituzioni, «Migliora la copertura», copia settimana, ferie predittive
  ed esito di qualità per simulare prima di applicare.
- Scrittura della cella `GOPVWeek.writeCell` e annulla globale `GOPVUI.commit` [C][T]: ogni applicazione è una sola
  operazione annullabile con Ctrl+Z e finisce nello storico.
- Controllo preventivo `feasibility92`/`prepare94`, equità domeniche `equity94` (D-73 invariata), indicatori `indicatori340`
  (nessun voto unico, D-340), fasi settimana A–G `weeks95`, stampe `stampe98`, backup e punti di ripristino `salvataggi97`,
  Excel unico `master98`, motore Colab con obiettivo lessicografico già esistente [C].

## 4. Anomalie corrette
EV-B1 attività a monte ore raddoppiata con CPU lenta (D-300) [T]; EV-B2 fasce relative verificate su orario tipo [T];
EV-B3 CircleCI oltre l'ora del piano gratuito [C], prova reale con il prossimo run-ci [NV]; Annulla/Ripeti che riportava
alla home da Attività, Excel unico e Resoconto [T][UI]. Dettagli in `BUGS.md`.

## 5. Nuove funzionalità
| Blocco | Funzione | Verifica |
|---|---|---|
| A | Modello unico del tempo: contrattuali → assenze → lavorabili → attività → ore commerciali | [C][T] |
| B | Attività operative (ricorrenze, eccezioni, competenze, obbligatorie/preferenziali) nella vista giorno e nel motore | [T][UI][Colab*] |
| B2 | Matrice temporale delle attività, editor stile Excel, orari relativi, fasce fuori apertura nel motore | [T][UI][Colab*] |
| C | Controllo preventivo con attività, risoluzione guidata, incastri obbligati, mappa coperture a 15' | [T][UI] |
| D | Ferie predittive (8 settimane, periodi alternativi); precedenza domeniche solo informativa | [T][UI] |
| E | Gerarchia comune delle regole; generatore locale **fermato al prototipo** | [T] |
| F | Sostituzione delle assenze A/B/C; «Migliora la copertura» di una fascia | [T][UI] |
| G | Esito di qualità A/B; storico delle modifiche con ripristino; copia orari da altra settimana | [T][UI][DB] |
| H | Barra del flusso, 2 nuove stampe, prova di aggiornamento da DB 97, benchmark 5–40, guida | [T][UI][DB] |

\* Colab = motore reale (stesso codice del notebook) eseguito in container Linux, **non** su Google Colab.

## 6. Funzionalità ancora incomplete
- Generatore locale JS (EV-20): disattivato, non batte Colab (D-302).
- «Migliora la copertura» per attività o weekend; copia da «modello» o «settimana vuota» (già coperti da A/B/C e cella vuota).
- Storico: le modifiche fatte da import Colab e funzioni vecchie non compaiono come operazioni.
- Benchmark: più seed, settimane consecutive, «Colab + preparazione» non eseguiti.
- M-09/M-10 (comandi di tre regole tecniche) in attesa di decisione.

## 7. Test eseguiti e risultati effettivi
Suite locale 98.3.0: **137 PASS, 0 FAIL, 0 SKIP** al primo giro (57 min) [T]. Non eseguiti i 4 test di prestazioni
(passaggio non bloccante). CircleCI: ultimo run 98.2.0 fermato per tempo, non per un test; 98.3.0 da eseguire. `TEST_REPORT.md`.

## 8. Confronto prima e dopo
| | 98.0.0 | 98.3.0 |
|---|---|---|
| Attività non vendita | a mano, fuori dal presidio solo a occhio | catalogo, motore, controllo finale, Excel |
| Assenza improvvisa | si riscrive la griglia | proposte A/B/C simulate, Applica + Ctrl+Z |
| Ferie | si approva e si scopre dopo | simulazione 8 settimane prima di approvare |
| Scelta A/B | 8 indicatori | indicatori + esito NON APPROVABILE/DA MIGLIORARE/BUONO con motivi |
| Modifiche | punti di ripristino | + storico per persona/giorno con ripristino |
| Negozio senza attività | — | risultati identici (test di non regressione in ogni blocco) [T] |

## 9. Benchmark motore locale e Colab
Locale (EV-20) 0,1 s ma 55 regole obbligatorie violate; Colab 0 errori (`docs/BENCHMARK_EV20.md`). Motore v98.2 su organici
5–40 a metà tempo: 8 su 9 completi, prima soluzione entro 40 s con 40 persone; org15 A parziale (`docs/BENCHMARK_EV30.md`). [T]

## 10. Limiti residui
Tempi misurati in container Linux, non su Colab gratuito [NV]; CircleCI ~2,4 volte più lento (prestazioni non bloccanti per
decisione di Marco 09/12); attività fuori apertura modellate solo per chi fa l'attività.

## 11. Rischi di regressione
Motore con fasce fuori apertura (EV-36): attivo solo con attività configurate. Hook di storico in `GOPVUI.commit`: protetto da
try/catch, un errore non blocca la modifica. Chiavi obbligatorie anche senza abilitati (RC-01): un negozio senza chiavi in
anagrafica resta bloccato finché non le assegna.

## 12. Compatibilità con i database esistenti
Da DB 97.0.0: backup PROTETTO automatico con integrity_check, dati originali intatti, tutte le schermate funzionano senza
attività e senza storico [T][DB] (`test_ev_migrazione_ui`). Copia del DB reale del negozio [NV].

## 13. Stato dell'installer Windows
Non ancora compilato per la 98.3.0: serve il commento «run-ci» di Marco sulla PR #26. Smoke install/update/uninstall gira nel
job windows-installer di CircleCI [W] solo dopo i tre job di test verdi.

## 14. Link alle PR
PR #26 (questo lavoro): https://github.com/SaviniMarco/gestione-orari-pv/pull/26 → PR #18 → main. Nessun merge su main
senza autorizzazione.

## 15. Istruzioni di collaudo operativo
Su una copia del DB: (1) installare e verificare che il backup PROTETTO compaia; (2) creare un'attività (es. scarico martedì
08–10) e una a monte ore in matrice; (3) Prepara la settimana → mancanze e Risolvi; (4) export per Colab, calcolo, import,
esito A/B; (5) scrivere una malattia su un turno → Sostituzione → Applica → Ctrl+Z; (6) Migliora la copertura su una fascia
scoperta; (7) simulare una ferie in attesa; (8) Copia orari dalla settimana precedente; (9) Storico › Ripristina; (10) stampe
attività e copertura; (11) pubblicare. Dettagli passo per passo in `docs/GUIDA_DIRETTORE.md`.

## 16. Pacchetto installabile
Disponibile negli Artifacts di CircleCI (EXE + sha256 + notebook NB-98.2) dopo un run-ci verde sul commit finale [NV].
