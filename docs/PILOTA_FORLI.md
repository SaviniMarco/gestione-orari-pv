# Prova pilota v91.1 — Forlì: orario manuale contro motore v91 su Colab reale

**Stato: da eseguire (T-51). Nessuna di queste verifiche è stata fatta finora su Colab reale né con dati del negozio.**
Tutte le prove fatte fino a oggi usano dati sintetici, in sandbox (vedi `TEST_REPORT.md`).

## Scopo

Su **una settimana futura di Forlì già preparata a mano**, con gli stessi dati di partenza, capire se l'orario
calcolato da Colab (motore `v91.1_PILOTA`) è utilizzabile e quante correzioni richiede, misurando:

| Misura | Dove si legge |
|---|---|
| Minimo del negozio per fascia (rispettato / scoperto, ore-persona mancanti) | `confronto_pilota.md`, colonne `minimo` · `manuale` · `v91` di `confronto_fasce.csv` |
| Minimo di ogni reparto per fascia | colonne `<REPARTO> minimo` · `<REPARTO> manuale` · `<REPARTO> v91` di `confronto_fasce.csv` |
| Copertura Money Time | riga «Copertura Money Time» e colonna `money_time` di `confronto_fasce.csv` |
| Ore extra / ore sotto contratto | righe «Ore oltre contratto», «Ore sotto contratto»; per persona `confronto_persone.csv` |
| Spezzati, giornate in due parti | righe «Spezzati», «Giornate in due parti» |
| Cambi di reparto dentro il turno | riga «Cambi reparto nel turno» |
| Regole violate | riga «Regole violate» (anche per l'orario manuale, solo come confronto) |
| Correzioni manuali necessarie sull'orario v91 | sezione «Correzioni manuali necessarie» di `confronto_pilota.md` e `problemi_e_correzioni.md` |

Il confronto usa **lo stesso file**, **lo stesso verificatore** per i due orari e calcola l'orario v91 **da zero**: i
turni scritti a mano vengono tolti dal calcolo (altrimenti il programma li blocca e il motore li ricopierebbe);
restano ferie, assenze, causali e i turni con il **lucchetto messo esplicitamente**.

## Cosa NON fare

- **Non importare** il risultato nel programma e **non pubblicare**. Lo ZIP si chiama `PILOTA_NON_IMPORTARE_...` e
  non contiene `turni_output.json` né `pianificazione_unificata.json`: il programma lo rifiuta comunque.
- Non distribuire il notebook o il motore agli altri negozi: la PR #10 non è unita.
- Non caricare su GitHub lo ZIP, il file esportato o `confronto_*.csv`: contengono nomi e orari reali.
- Niente altri benchmark sintetici prima di questa prova.

## Prerequisiti

1. Programma di Forlì **come è installato oggi** (nessun aggiornamento necessario: il protocollo con Colab è invariato,
   `v80_COPERTURA_REPARTI`). Con un programma precedente alla Fase 8 mancano nel file le fasce Money Time e le ore
   full time del negozio: il motore ricalcola il Money Time con la stessa regola (≥ 80% del picco ingressi del
   giorno) e usa 40 h come tempo pieno. Se a Forlì il tempo pieno non è 40 h, annotarlo nel resoconto.
2. Notebook della PR #10: `desktop/solver/1_APRI_QUESTO_SU_COLAB.ipynb` dal branch `claude/fase8-motore-colab`
   (su GitHub: apri il file → «Download raw file»). Il titolo nella prima cella deve dire **v91.1 (build `v91.1_PILOTA`)**.
3. Un account Google con Colab (gratuito va bene; annotare se è Colab Pro).
4. **Riposi minimi (novità T-50)**: il motore e la «Verifica e pubblica» ora applicano davvero i riposi minimi
   tempo pieno / part time della pagina Regole (predefiniti 2 / 1, «Obbligatoria»). Se a Forlì c'è un tempo pieno con
   contratto su **6 giorni**, con il valore 2 il motore gli darà al massimo 5 giorni. Prima della prova decidere il
   valore corretto per il negozio (es. 1) e annotarlo: è un'impostazione, non un errore del motore.

## Passi

1. **Copia di sicurezza** del database dal programma (menu a sinistra, Amministrazione → «Backup e ripristino») prima di iniziare.
2. Nel programma apri la **settimana futura già preparata a mano** (tutti i turni scritti, assenze inserite,
   Produttività/ingressi compilati come per una settimana normale). Non modificarla per la prova.
3. *Regole e presidi*: **non cambiare** nulla rispetto a come si lavora di solito. Annota (o fai uno screenshot) di:
   riposi minimi tempo pieno / part time e se sono «Obbligatoria», tempo massimo soluzione A, potenza di calcolo.
   Suggerito per la prova: **tempo A 25 minuti** (valore predefinito), **potenza 2** (Colab gratuito ha 2 CPU).
4. *Genera con Colab* → **Crea il file per Colab**. Il file finisce nella cartella «File creati».
   Il programma non cambia i turni della settimana creando il file.
5. Apri **colab.research.google.com** → File → Carica notebook → scegli il notebook del punto 2 dei prerequisiti.
6. Esegui le celle in ordine. **Nell'ultima cella spunta `CONFRONTO_PILOTA`** (lascia `GENERA_B` spento).
   Quando chiede il file, carica il JSON del punto 4.
7. Il notebook stampa all'inizio «PROVA PILOTA: NON IMPORTARE…» e quanti turni manuali ha letto. Se dice «nel file non
   ci sono turni scritti a mano», hai esportato la settimana sbagliata: fermati.
8. Attendi la fine (fino al tempo A impostato). Il notebook stampa la tabella di confronto e scarica lo ZIP
   `PILOTA_NON_IMPORTARE_<settimana>_....zip`. Salvalo in una cartella locale, **non** nella cartella di importazione.

## Come leggere il risultato

- **«Primo orario completo dopo X s (tempo impostato Y s)»** (stampato dopo la soluzione A e in cima a
  `confronto_pilota.md`): se X è molto sotto Y il tempo impostato è più che sufficiente; se dice «Orario completo NON
  trovato», leggere i motivi prima di aumentare il tempo. Annotare X nel resoconto. Il calcolo può durare fino a circa
  5 s più del tempo impostato.
- **Righe stampate dal motore** (prima della tabella): «Orario completo non possibile: …» dà il motivo se v91 ha
  dovuto lasciare buchi; «Impostazione NON applicata dal motore: …» elenca le opzioni della pagina Regole che il
  motore non usa (es. «Tipo di calcolo» diverso da «Calcolo completo»).
- **`confronto_pilota.md`**: tabella manuale vs v91 e l'elenco delle correzioni che servirebbero per usare l'orario v91.
- **`problemi_e_correzioni.md`** (anche stampato nel notebook): per ogni problema dell'orario v91 **dove** (giorno,
  fascia, reparto o persona), **perché** (causa calcolata sui dati: assenze con i nomi, ore di contratto insufficienti,
  persone abilitate al reparto, chiavi, regola violata) e **dove correggere** (pagina e campo del programma, es.
  «Dipendenti e contratti → Abilitato alla cassa»). Se l'orario è completo dice «Nessun problema».
- **`confronto_fasce.csv`** (apribile con Excel, separatore `;`): una riga per giorno e quarto d'ora, con minimo,
  obiettivo, Money Time, presenti nel manuale e in v91, e per ogni reparto minimo/manuale/v91. Filtra le righe dove
  `v91 < minimo` o `<REPARTO> v91 < <REPARTO> minimo`.
- **`confronto_persone.csv`**: ore di contratto nette, ore assegnate nel manuale e in v91, scarto, giorni diversi.
- `pilota_orario_v91.pdf`: l'orario v91 da guardare (solo consultazione).

## Criteri per giudicare la prova (proposta, da confermare da Marco prima di eseguirla)

| Esito | Condizione |
|---|---|
| **Positivo** | v91 «A_COMPLETA»; minimi di negozio e reparto 100%; 0 regole violate; 0 ore extra; Money Time ≥ manuale − 2 punti; correzioni manuali ≤ 5 e nessuna su minimi |
| **Da approfondire** | tutto rispettato ma Money Time sotto il manuale di più di 2 punti, oppure spezzati / cambi reparto chiaramente peggiori del manuale |
| **Negativo** | minimi scoperti in v91 dove il manuale li copre, regole violate, ore extra non autorizzate |

## Quando calcolare la soluzione B

Solo se la A lascia **una mancanza precisa** (fascia e reparto indicati nelle correzioni) che si vuole coprire con
**straordinario autorizzato**. In quel caso ripeti il passo 6 con `GENERA_B` acceso: la tabella aggiunge la colonna
`v91_B`. Non usare la soglia Money Time 85–90% come segnale automatico per la B.

## Cosa riportare (senza nomi)

Incolla nel resoconto (o in un commento alla PR #10) **solo**:
- la tabella di `confronto_pilota.md` (ha solo numeri);
- il numero di correzioni per tipo (minimo negozio / reparto / regole / ore), **senza i nomi** delle persone;
- secondi del «Primo orario completo», tempo impiegato, tipo di Colab (gratuito / Pro), tempo A e potenza impostati;
- le righe «Orario completo non possibile» e «Impostazione NON applicata», se presenti;
- un giudizio del responsabile: l'orario v91 sarebbe stato utilizzabile? Quanto tempo per correggerlo?

Con questi dati si decide se unire la PR #10 (vedi `TASKS.md`, T-48/T-51). Fino ad allora il motore non va ai negozi.
