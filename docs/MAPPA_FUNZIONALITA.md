# Mappa delle funzionalità (revisione UX/UI 15/12/2026)

Inventario rilevato sul programma reale (`desktop/tests/ux/cattura.js --inventario`, scenario sintetico Ravenna). Per ogni voce
del menu: schermata, schede, azioni principali e dove stava prima. Nessuna funzione è stata tolta: cambiano gruppo ed etichetta.

**Aggiornamento 19/12/2026 (D-387).** Menu: *La settimana* = Prepara la settimana (`p-prepara94`, ora voce di menu con
Giorni speciali, Assenze, Budget e produttività, Lavori) · Lavori della settimana (`p-lav101`: griglia attività × giorni, annulla/
ripristina, lavoro una tantum, bilancio ore) · Genera orario · Pianificazione turni · Verifica e pubblica (con controllo produttività).
*Il negozio* (impostazioni una tantum) = Calendario annuale (pannello giorno: ore dei dipendenti nei giorni chiusi, «Ingressi rispetto
al solito %») · Catalogo attività (`p-att100`, senza bilancio: sta nei Lavori; scheda corta con Chi: Tutti/Un reparto/Scelgo io, «Opzioni avanzate» e «Dettaglio per persona» chiusi, D-389) · Budget e produttività (senza pulsanti «Applica») ·
Regole e presidi (obiettivo produttività €/ora in Negozio, regola giorni chiusi e pre-apertura/post-chiusura in Orari, D-392). La tabella sotto è quella del 15–16/12.

| Area (nuova) | Voce | Schermata / pannello | Schede e sezioni | Azioni principali | Prima |
|---|---|---|---|---|---|
| Home | Home | `p-dashboard` | Fasi, 7 giorni, indicatori, criticità o «Cosa manca» | Azione principale contestuale (es. «Risolvi N criticità bloccanti»), apri un giorno | «Settimana in corso» |
| Persone | Dipendenti e contratti | `p-db` | Elenco, scheda: contratto, disponibilità, competenze e chiavi, attività abilitate, pianificazione e presidio, limiti personali, turni standard A/B/C, note; indisponibilità fisse per giorno e fascia (D-391); nome e cognome modificabili (D-390: niente più finestra «Modifica dipendente») | Nuovo dipendente, Excel e reparti, ordina, elimina | Configurazione |
| Persone | Reparti e regole di reparto | `p-rep393` | Quadro dei reparti; «Zone seguite insieme» (D-445); scheda: fasce con obbligatorie, preferibili e se avanzano ore (D-395), orari a tendina, chi ci lavora, come la tratta Colab, «le ore bastano?» (D-393, prima in Regole e presidi) | Aggiungi, archivia, elimina, copia fasce | Configurazione Peso % sulla curva ingressi per reparto (D-396). |
| Persone | Ferie e assenze | `p-ferie` | Calendario mensile delle assenze (anche Maternità e indisponibilità fisse generate dalla scheda, D-391) | Nuova assenza, richieste e strumenti, griglia dei turni | Pianificazione periodica |
| Fabbisogno | Budget e produttività | `p-prod` | Settimana · Ingressi e obiettivi · Obiettivi giornalieri · Archivio annuale ed Excel | Budget/FTE nel calendario, consuntivo | Pianificazione periodica |
| Fabbisogno | Attività operative | `p-att100` | Cosa · Quando · Chi · Come conta nel presidio · Questa settimana · Bilancio ore | Duplica, sospendi, archivia, elimina, sposta, cambia da questa settimana | Configurazione |
| Fabbisogno | Calendario annuale | `p-cal330` | Anno · Mese · Settimana; orari, budget ricavi, ingressi e Money Time, presidio generale; periodi, festività | Copia sull’anno dopo, Excel unico | Configurazione |
| Orari | Pianificazione turni | `p-LUN…p-DOM` | Settimana / Giorno; Orario · Organizzazione · Copertura; Presidio generale / per reparto (con TOTALE NEGOZIO) | Inserimento da tastiera, Copia…, Migliora la copertura, sostituzioni (colleghi, attività da spostare, direzione in copertura), confronto prima/dopo di ogni modifica (D-402), + Vincolo, Stampa giorno, Schermo intero | Settimana |
| Orari | Genera orario (calcolo su Google Colab) | `p-colab` | Prepara il file · Calcola su Colab · Importa e rivedi · Calcoli della settimana | Crea il file, apri Colab, importa il risultato | Settimana |
| Pubblicazione | Verifica e pubblica | `p-controls` | Esito del controllo, stato della settimana, Zucchetti, stampa e backup | Correggi, Valida, Pubblica, anteprima e CSV Zucchetti, Stampa/PDF | Settimana |
| Analisi | Resoconto settimane | `p-res99` | Filtri per stato (da fare, preventivate, modificate dopo la pubblicazione, consuntivate…) | Apri settimana | Controllo di gestione |
| Analisi | Report e storico | `p-report` | Equità e storico turni · Note della settimana · Riepilogo stampabile | Esporta, soglie del conteggio | Controllo di gestione |
| Impostazioni | Regole e presidi | `p-rules` | Negozio, orari, presidio minimo, Money Time, reparti, durata turni, riposi, spezzati (tipologie di spezzato e regole di pausa, D-397), valori propri del part time, cassa e chiavi, assenze, equità, Colab, Zucchetti | Valori consigliati, come funziona | Configurazione |
| Dati e sicurezza | Excel unico del negozio | `p-master98` | Scarica / trascina l’Excel unico (più anni) | Anteprima e conferma | Configurazione |
| Dati e sicurezza | Backup e ripristino | `p-backup97` | Punti di ripristino, Google Drive, copie su file, storico modifiche, zona protetta | Crea punto, ripristina, importa da versione precedente | Amministrazione |

Sempre disponibili: barra in alto (settimana, stato, salva, annulla/ripeti, Altro), **Cerca… Ctrl K** (schermate, persone, giorni,
azioni), **Riduci menu**, **Prepara la settimana** (finestra, dalla fase Prepara e dalla Home).

## Percorso della settimana (4 fasi)
| Fase | Passi interni | Schermata | Fatta quando |
|---|---|---|---|
| Prepara | configura, prepara | Prepara la settimana; Persone, Fabbisogno | dati e decisioni completi (stato non più «Da preparare») |
| Pianifica | genera, correggi | Genera orario finché non ci sono turni, poi Pianificazione | nessuna criticità bloccante |
| Controlla | verifica | Verifica e pubblica | settimana validata |
| Pubblica | pubblica, consuntiva | Verifica e pubblica; Resoconto settimane | settimana pubblicata (poi consuntivo) |
