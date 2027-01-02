# Revisione dell'interfaccia — versione 97.0.0 (10/12/2026)

Richiesta di Marco (10/12): rivedere layout, bottoni, funzioni, semplicità e intuitività di tutto il programma.
**Solo analisi: nessuna modifica al codice.** Le correzioni si fanno in un unico intervento consolidato dopo l'ok di Marco
sulle proposte (ID UX-01…UX-20, registrati in `docs/PIANO_UNICO.md` §9).

Metodo: programma reale (server + SQLite + Chromium) a 1366×768 con lo scenario sintetico Ravenna (33 persone fittizie,
`tests/fixtures/curva100_seed.js`), settimana 14–20 dic 2026 non ancora generata. Screenshot in
`/mnt/project-files/audit-ui-97/` (fuori dal repository). Nessun dato reale.

## 1. Problemi trasversali (valgono per tutto il programma)

| ID | Problema | Dove si vede | Proposta | Priorità |
|---|---|---|---|---|
| UX-01 | Lo **stato della settimana** compare in 4 forme diverse: chip «A · Non iniziata» in alto, etichetta «bozza» in Pianificazione e Verifica, pulsanti A–G in Home e Verifica, schede «Prepara · Calcola · Controlla · Pubblica» in Home | Home, Pianificazione, Verifica | Un solo indicatore (fasi A–G) ovunque, stesso colore e testo; togliere «bozza» e le 4 schede «Avanzamento» (o farle coincidere con A–G) | Alta |
| UX-02 | **Stesso dato modificabile in più schermate**: orari di apertura (Regole › Orari, Calendario annuale, «Eventi della settimana»); budget ricavi (Calendario annuale, Budget e produttività › Settimana / Obiettivi giornalieri / Archivio Excel, Home); presidio (Regole › Presidio e Reparti, Calendario › Presidio generale, Budget › «Minimi di presidio», Pianificazione › «Presidio per reparto») | più schermate | Regola unica: **Regole** = valori generali del negozio; **Calendario annuale** = unico posto per tutto ciò che cambia per data/periodo (aperture, budget, ingressi, Money Time, presidio per periodo); **Budget e produttività** = analisi e consuntivo (budget solo in lettura con link «modifica nel calendario») | Alta |
| UX-03 | **Impostazioni del calcolo in due posti**: Regole › Calcolo con Colab (tempi A/B, potenza) e Genera con Colab (Rapida/Bilanciata/Approfondita/Personalizzata). Nella riga dei tempi l'etichetta è ripetuta due volte. Predefinito B incoerente: 3 min nei valori di fabbrica, 12 min nella schermata | Regole › Calcolo, Genera con Colab | Tutto in Genera con Colab (riquadro «Impostazioni avanzate» chiuso); un solo predefinito per B; etichetta una volta | Alta |
| UX-04 | **Azioni distruttive nel menu «Altro»** accanto a stampa e guida: Svuota giorno, Svuota settimana, Reset completo dei dati, Disinstalla programma | Altro ▾ | Spostarle in Backup e ripristino › «Zona pericolosa», con backup automatico e conferma scritta; «Altro» solo per stampa, guida, informazioni | Alta |
| UX-05 | **Tre modi per cambiare settimana** (frecce, «Settimane ▾», link «Cambia settimana») e nel selettore «Settimana corrente» (7–13 dic) non è la settimana aperta (14–20 dic); etichette «corrente / prossima / da pianificare / aperta» insieme | barra in alto, Home | Frecce + un solo selettore; nel selettore evidenziare solo «aperta» e «da pianificare» | Media |
| UX-06 | **Ore e date in formato americano** (10:00 AM, 12/14/2026) nei campi che dipendono dalle impostazioni del PC | Report e storico, selettore settimana | Campi ora HH:MM 24 h e data GG/MM/AAAA del programma, indipendenti da Windows | Alta |
| UX-07 | **Gergo tecnico nei testi**: «BDG: minimo non raggiungibile in 76 fasce», «protocollo v80_COPERTURA_REPARTI (dati PD-3)», «SQLite», percorsi di cartella | Budget, Genera con Colab, Backup | Frasi in italiano operativo; versioni e percorsi solo in Altro › Informazioni | Media |
| UX-08 | **Annulla/Ripeti doppi** (barra in alto e Pianificazione) | Pianificazione | Solo in alto | Bassa |
| UX-09 | **Controllo generale dei pulsanti**: non esiste un test che clicchi ogni pulsante e verifichi che faccia qualcosa | tutto | Test automatico «giro dei pulsanti» su tutte le schermate (nessun errore, nessun pulsante muto o duplicato) | Media |

## 2. Schermata per schermata

### Settimana in corso (Home) — `01_home.png`
- Confuso: 7 riquadri numerici, l'ultimo va a capo da solo; «Straordinari / mancanti +0,0 / −754,0 h» su una settimana
  vuota sembra un allarme; «Inserisci i ricavi budget» compare 4 volte (pulsante, 2 link, lista «Cosa manca»);
  banner «Prepara la settimana» e lista «Cosa manca» dicono cose simili.
- **UX-10** (Alta): un solo riquadro **«Prossimo passo»** con un pulsante (cambia per fase A–G); 6 indicatori su una riga;
  a settimana vuota indicatori «—» invece di −754 h; lista «Cosa manca» unica.

### Dipendenti e contratti — `02_db.png`
- Ok: elenco + scheda a destra. Confuso: scheda lunga con 12+ caselle in fila, «Scheda completa» e scheda laterale
  sembrano due cose diverse, frecce ↑↓ in ogni riga per l'ordine.
- **UX-11** (Media): scheda in sezioni richiudibili (Contratto · Disponibilità · Competenze e chiavi · Presidio · Limiti
  personali); regole per **tipo di contratto** (FT, PT 30/24/20) già nel piano §8; ordine con trascinamento o «Ordina per».

### Regole e presidi — `03_rules.png`, `rules_Reparti…png`, `rules_Calcolo…png`
- Ok: elenco a sinistra con riassunto, dettaglio a destra.
- Confuso (Reparti): troppi livelli sullo stesso schermo: regola generale (Obbligatoria/Preferibile/Disattivata), per
  reparto «Se manca il minimo» (Obbligatoria/Preferibile/Generale), «Regola attiva/Spenta per ora», «Conta nel presidio»,
  «Pianificato da Colab», «Se le ore non bastano» (100…50%).
- **UX-12** (Media): per ogni reparto 3 domande in chiaro (Quante persone servono e quando? · Se non bastano le ore,
  cosa accetti? · Conta nel presidio di sala?) e il resto in «Avanzate»; togliere «Calcolo con Colab» (v. UX-03).

### Calendario annuale — `04_cal330.png`
- Ok: viste anno/mese/settimana, legenda G/P/F/S/D/E, periodi e festività.
- Confuso: la legenda a lettere si confonde con le fasi A–G; il pannello «Scegli un giorno» vuoto occupa spazio.
- **UX-13** (Media): legenda a colori/icone senza lettere; diventa l'unico posto per i dati per data (UX-02), con
  import/export Excel annuale (piano §8).

### Budget e produttività — `05_prod.png`
- Confuso: «Ore disponibili 0,0 h — 0,00 FTE × 40 h» con 22,85 FTE in anagrafica (manca l'FTE budget, ma non lo dice);
  pulsanti in alto fuori contesto («Minimi di presidio», «Assenze e richieste»); 4 schede di cui 2 per inserire budget.
- **UX-14** (Media): dire da dove viene l'FTE («FTE budget non inserito · inserisci») ; schede «Settimana» (analisi +
  consuntivo) e «Anno» (archivio, Excel); inserimento budget nel calendario (UX-02).

### Ferie e calendario — `06_ferie.png`
- Ok: griglia mensile chiara. Confuso: il nome «Ferie e calendario» si confonde con «Calendario annuale»; colonne
  «Ore mese / Ore anno» tagliate a 1366 px.
- **UX-15** (Bassa): rinominare **«Ferie e assenze»**; colonne finali sempre visibili.

### Pianificazione turni — `07_planning.png`
- **Errore**: su una settimana vuota tutte le celle dicono «riposo» (decisione del 07/12: giorno vuoto «—», «riposo» solo
  con R) e compaiono «74 criticità bloccanti» e un «!» rosso su ogni venerdì, mentre Home e Verifica dicono che i controlli
  partono a orario generato.
- **UX-16** (Alta, è un difetto): celle «—»; in fase A–C criticità nascoste come nel badge del menu; il «!» spiegato al
  passaggio del mouse.

### Genera con Colab — `08_colab.png`
- Ok: 3 passi chiari. Confuso: 8 pulsanti secondari (Verifica dati e regole, Apri Google Colab, Cartella Colab, File
  creati, Cerca di nuovo, Importa il risultato, Regole del calcolo…) con lo stesso peso; testo versioni tecnico.
- **UX-17** (Media): un pulsante principale per passo (Crea il file · Apri Colab · Importa), il resto in «Altre azioni»;
  durata e tempi qui (UX-03).

### Verifica e pubblica — `09_controls.png`
- **Errore**: «Valida», «Pubblica» e «Scarica CSV» Zucchetti cliccabili su una settimana vuota (il CSV va solo da
  settimana validata, decisione 07/12). La lista «Prima della generazione» ripete quella della Home.
- **UX-18** (Alta): pulsanti disattivati con il motivo scritto finché non servono; lista unica condivisa con la Home.

### Report e storico — `10_report_it.png`
- Grafica vecchia: riquadri colorati con numeri a spaziatura fissa, «0.00h» con il punto, ore AM/PM, date MM/GG/AAAA,
  pulsanti piccoli (Analizza · Settimana · Tutto storico · Stampa · PDF · CSV), due blocchi (Equità e rotazioni +
  Storico turni) con filtri diversi.
- **UX-19** (Alta, già nel piano §8): nuova grafica come le altre schermate, un filtro unico (persona, periodo), formato
  italiano, esportazioni in un menu.

### Backup e ripristino — `20_backup.png`
- Grafica vecchia (finestra sopra la schermata, pulsanti verdi/blu), termini tecnici, una sezione «Calcolo su Google
  Colab» che duplica Genera con Colab, esportazioni JSON tecniche.
- **UX-20** (Media): schermata normale con 3 blocchi (Salvataggi e ripristino · Copia su Google Drive · Esportazioni);
  togliere la parte Colab; qui la «Zona pericolosa» (UX-04).

## 3. Ordine proposto per l'intervento consolidato
1. **Difetti** (UX-16, UX-18) e **formato italiano** (UX-06).
2. **Un posto per ogni dato** (UX-02, UX-03) e **stato unico** (UX-01, UX-10).
3. **Sicurezza** (UX-04) e **schermate vecchie** (UX-19, UX-20).
4. **Semplificazione** schede e pulsanti (UX-05, UX-07, UX-08, UX-11…UX-15, UX-17) e test «giro dei pulsanti» (UX-09).

Ogni punto con test di regressione (Playwright) sul programma reale, dati sintetici, a 1366×768 e 1920×1080.
