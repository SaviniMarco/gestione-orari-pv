# Concept UI — tre prototipi e scelta (Fase 4)

Prototipi navigabili in `desktop/concepts/`. Si aprono con doppio clic su `desktop/concepts/index.html`, senza server e senza installazione.
Tutti e tre usano **gli stessi dati sintetici e gli stessi calcoli** (`desktop/concepts/shared/kit.js`): cambia solo l'interfaccia.
Nessun dato reale. Il punto vendita, le persone e le cifre sono inventati.

Ogni concept copre Home, Anagrafica dipendenti, Produttività, Calendario/assenze, Pianificazione settimanale, Generazione (Colab) e Controllo/pubblicazione. Ogni concept permette di:
- modificare un turno, con totali, presidi e criticità aggiornati subito;
- annullare e ripetere (Ctrl+Z / Ctrl+Y);
- rifiutare le fasce non valide con un messaggio;
- aprire, da una criticità della Home, la pianificazione sulla persona da correggere;
- applicare una soluzione Colab (A/B), validare e pubblicare.

| Concept | Idea | File |
|---|---|---|
| **A · Aree** | Menu laterale fisso con le 5 aree (A Configurazione, B Pianificazione periodica, C Settimana, D Controllo di gestione, E Amministrazione). Barra superiore con settimana, stato, annulla/ripeti e «Prossima azione». Griglia settimanale tabellare densa con intestazioni e nomi fissi | `concepts/a-aree/` |
| **B · Settimana al centro** | La settimana è sempre a schermo come timeline giornaliera (Gantt) con riga presidio. Percorso a passi in alto (Panoramica › Pianifica › Genera › Controlla e pubblica). Pannello contestuale a destra che cambia con il passo; si allarga per Persone e Produttività | `concepts/b-settimana/` |
| **C · Attività** | Home come elenco «Da fare» con azione principale in evidenza. Menu a tendina per area, palette comandi Ctrl+K (schermate, persone, azioni). Griglia a celle con mini-timeline e mappa di calore del presidio | `concepts/c-attivita/` |

## Misure (eseguite da `desktop/tests/test_concepts.js`, Chromium headless)
Valori uguali alle 4 risoluzioni salvo dove indicato. I dati grezzi sono in `tests/results/concepts_metrics.json`.

| Misura | A | B | C |
|---|---|---|---|
| Schermate × risoluzioni (1024×768, 1280×720, 1366×768, 1920×1080) senza errori JS, overflow orizzontale o comandi fuori schermo | 28/28 | 28/28 | 28/28 |
| Clic per «Home → applica soluzione Colab → valida → pubblica» | **5** | **5** | 6 |
| Clic per «criticità in Home → cella della persona da correggere» | 2 | 2 | 2 |
| Indicatori in Home visibili senza scorrere | 7 | 6 | 7 |
| Criticità in Home visibili senza scorrere (1024 / 1366 / 1920) | 9 / 9 / 9 | 4 / 5 / 9 | 4 / 7 / 9 |
| Righe dipendenti visibili nella griglia senza scorrere (1280×720 / 1366×768) | 13 / 14 | 14 / 14 | 7 / 8 |
| Testo più piccolo a schermo (px) | 11 | 11 | 11,5 |
| Testo normale (px) | 13,5 | 13,5 | 14 |

## Valutazione (1–5)
Righe *misura* = derivate dalla tabella sopra. Righe *giudizio* = valutazione del team, non misurabile in automatico.

| Criterio | A | B | C | Base |
|---|---|---|---|---|
| Semplicità | 4 | 3 | 3 | giudizio: A ha un solo livello di navigazione; B ne ha tre (passi, dati, pannello); C nasconde le voci nei menu a tendina |
| Velocità, numero di passi | 4 | 5 | 3 | misura (clic), più giudizio: in B griglia e presidio orario sono visibili insieme senza cambiare schermata |
| Leggibilità | 4 | 4 | 3 | misura (righe visibili), più giudizio: B mostra un solo giorno alla volta; C ha celle su due righe |
| Informazioni utili visibili | 5 | 4 | 3 | misura (indicatori, criticità, righe griglia) |
| Facilità di apprendimento | 5 | 3 | 3 | giudizio: il menu di A ricalca le 5 aree del flusso di lavoro; Ctrl+K in C è uno strumento da esperti |
| Monitor aziendali 1024–1920 | 4 | 3 | 3 | misura e screenshot: a 1024 px A scorre la griglia in orizzontale da sabato; B comprime la timeline; C mostra 7–8 righe |
| Coerenza estetica | 4 | 4 | 4 | giudizio |
| **Totale** | **30** | **26** | **22** | |
| Rischio di migrazione nel codice attuale (extra) | basso | alto | medio | il menu di A sostituisce `buildTabs`/`switchTab` e le schermate corrispondono ai pannelli esistenti; B richiede una nuova griglia come superficie principale |

## Scelta: Concept A · Aree, con tre elementi presi da B e C
**Motivazione.**
- A ottiene il punteggio più alto: più informazioni utili a schermo, il percorso di pubblicazione più breve (insieme a B) e la griglia più densa alle risoluzioni dei PC aziendali.
- È anche il più facile da imparare, perché il menu coincide con le cinque aree del lavoro.
- È il concept introducibile per gradi nel programma esistente senza riscriverlo (vincolo del progetto).

**Elementi da integrare:**
1. **Da B — vista giorno.** Nella Pianificazione, accanto alla griglia settimanale, una vista timeline del giorno con la riga presidio (pianificato/teorico) e la tabella delle 5 misure di presidio per fascia. Serve a correggere un buco orario senza uscire dalla schermata.
2. **Da C — Ctrl+K.** Ricerca rapida di schermate, persone e azioni, come scorciatoia per utenti esperti, mai come unico accesso.
3. **Da C — elenco «Da fare».** Criticità con un pulsante «Risolvi» per riga e l'avanzamento della settimana (Risorse › Pianifica › Genera › Valida › Pubblica).

**Da correggere nell'implementazione (emerso dai prototipi):**
- A 1024 px il menu laterale va reso comprimibile, così la griglia mostra tutti i giorni senza scorrimento orizzontale.

I tre concept restano consultabili in `desktop/concepts/` e i loro test restano in suite.

## Screenshot
In `desktop/concepts/screenshots/`:
- tutte le schermate a 1366×768;
- Home e Pianificazione anche a 1024×768, 1280×720 e 1920×1080.

Si rigenerano con:
```bash
cd desktop && GOPV_CONCEPT_SHOTS=concepts/screenshots node tests/test_concepts.js
```
