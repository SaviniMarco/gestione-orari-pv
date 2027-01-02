# Excel unico del negozio (T-269, 11/12/2026)

Richiesta di Marco: un solo file con tutti i dati che oggi si inseriscono a mano, che può compilare anche un'AI, da scaricare e ricaricare.

**Dove:** Configurazione › Excel unico del negozio. Calendario annuale e Budget › Archivio rimandano qui.

## Regole
- Il file si scarica già compilato con i dati del programma. Le celle vuote sono da compilare.
- **Cella vuota** = il dato resta com'è. **«-»** = cancella quel valore.
- Persone e reparti assenti dal file **non** vengono eliminati.
- Il foglio «Anno» indica l'anno dei fogli annuali. Ogni file porta i dati nel suo anno: 2026 e 2027 caricati in momenti diversi restano entrambi.
- Una settimana a cavallo di due anni legge ingressi, eventi e budget giornaliero di ogni giorno dal suo anno di calendario. Il budget settimanale segue l'anno commerciale.
- Si possono trascinare più file insieme. Dal secondo file in poi entrano solo le celle diverse da com'era il programma prima del caricamento, così i valori precompilati non annullano le modifiche dei file precedenti.
- Se un file è stato scaricato prima dell'ultimo caricamento, l'anteprima mostra un avviso.
- Prima di salvare c'è un'anteprima per file con l'anno. Se ci sono reparti nuovi o modificati, serve la conferma. Si salva tutto o niente, dopo un punto di ripristino «prima_excel_unico».
- Il programma accetta anche i file vecchi: anagrafica (Modello_Dipendenti) ed Excel dell'anno.

## Fogli e destinazione

| Foglio | Contenuto | Dove finisce |
|---|---|---|
| Istruzioni | Regole d'uso, anche per un'AI | — |
| Anno | Anno, negozio, modello, data di scarico | Anno di destinazione dei fogli annuali |
| Negozio | Nome, codice, manager, patrono, ore di un tempo pieno | Regole › Negozio |
| Orari negozio | Regola generale per giorno; colonne facoltative pre-apertura/post-chiusura (minuti, persone; D-392) | Regole › Orari |
| Regole | 70 impostazioni con codice fisso: presidio, Money Time, durata, riposi, spezzati e tipologie, cassa e chiavi, turni fissati, equità, calcolo Colab, formato data Zucchetti; argomento «Part time» (D-397): valori e modalità propri, vuoto = invariato, «-» = come il tempo pieno | Regole e presidi, Genera con Colab, Zucchetti |
| Presidio per fascia | Eccezioni orarie al presidio minimo | Regole › Presidio |
| Reparti, Fasce reparto, Regole reparto | Struttura e presidi dei reparti; Fasce reparto: Preferibili, Se avanzano ore, Inderogabile (solo file vecchi), Obbligatorie (D-395; file senza la colonna: «Il minimo è» del foglio Regole) | Reparti e regole di reparto (T-267, D-393, D-395) Regole reparto: colonna «Peso sulla curva (%)» (vuota = automatico). |
| Dipendenti, Turni ABC | Anagrafica e turni fissi | Dipendenti e contratti (T-267) |
| Dipendenti altro | Chi pianifica, solo weekend, limiti per tipologia | Scheda persona |
| Ferie e assenze | Periodi per matricola, tipo (anche Maternità), fascia oraria, ore, stato. Le indisponibilità fisse generate non compaiono | Ferie e assenze |
| Tipologie di turno (D-397) | Tipologie di spezzato: nome, durata da–a, ogni parte da–a, pausa da–a, ampiezza massima (h), Tempo pieno / Part time Sì-No, massimo a settimana. Foglio presente = elenco completo (vuoto = un solo spezzato con le regole); assente = invariato | Regole e presidi › Turni spezzati |
| Indisponibilità fisse (D-391) | Per matricola: giorno, dalle–alle (vuoti = tutto il giorno), motivo, valida dal/al. Foglio presente = elenco completo; assente = invariato | Scheda persona › Disponibilità |
| Attività (EV-12, 98.1) | Catalogo attività operative: modalità, orari, durata/monte ore, ricorrenza, validità, persone min/desiderate/max, obbligatoria, presidio, stato. Codice vuoto = nuova; nessuna eliminazione (Stato = Archiviata) | Attività operative |
| Attività fasce (EV-39, B2) | Fasce della matrice per attività e giorno (orari HH:MM o relativi A-60 / C+30; persone min/desiderate/max per «persone per fascia»). Un giorno presente nel file sostituisce le sue fasce; «-» in Dalle lo svuota | Attività operative › matrice |
| Attività persone (EV-12, 98.1) | Ruolo per matricola (Obbligatoria, Preferenziale, Abilitata, Esclusa) e responsabile; persone non elencate invariate | Attività operative › Chi |
| Giorni, Settimane, Ingressi, Periodi, Festività | Dati dell'anno | Calendario annuale, Budget e produttività (T-268) |

## Restano fuori (si fanno nelle schermate)
- Turni della settimana in griglia.
- Eccezioni delle singole settimane delle attività (annulla/sposta) e assegnazione delle attività ai turni.
- Causali di assenza e codici Zucchetti delle causali.
- Scelte manuali delle singole fasce Money Time.
- Richieste e approvazioni.
- Storico e archivio delle settimane.

Un codice di regola sconosciuto è un errore, così un'AI non può inventare impostazioni.
