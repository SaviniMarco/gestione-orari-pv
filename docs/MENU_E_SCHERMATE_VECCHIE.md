# Menu e schermate vecchie — inventario (T-182, 8 dicembre 2026)

Verifica fatta aprendo ogni voce del menu, il menu «Altro» e le finestre collegate nel programma 95.0.0 (branch della
versione unica di collaudo), con dati sintetici (`tests/fixtures/ui90_seed.js`).

## Corretto in questa versione
| # | Dove | Problema | Correzione |
|---|---|---|---|
| 1 | Regole e presidi › Reparti | «Elimina reparto» disattivato quando il reparto ha persone; il motivo era solo un suggerimento al passaggio del mouse (BUG-180) | Sempre attivo: chiede dove spostare le persone, toglie le abilitazioni, sposta i turni già scritti, cancella le fasce (restano nei backup) |
| 2 | Menu › E · Amministrazione | «Importa dati» apriva un file che **sostituisce tutto il database**, senza dirlo | Ora «Apri archivio dati…»: spiega cosa sostituisce, che prima crea un backup, e dove si importano Excel e risultati Colab; chiede conferma |
| 3 | Menu | Icone miste: metà emoji a colori (👥 📊 📅 📈 💾 ⚡), metà simboli | Tutte monocromatiche, stesso colore |
| 4 | Menu | Il numero rosso di «Verifica e pubblica» veniva ricostruito a ogni aggiornamento (una riga di codice finita dentro un commento) | Corretto |
| 5 | Backup e ripristino | Riquadro «Solver esterno» con «Vai allo Scheduler» (apriva la vecchia scheda Scheduler) e «📥 SCEGLI FILE SOLVER E IMPORTA» | «Calcolo su Google Colab», «Vai a Genera con Colab», «Importa risultato Colab» |

## Da decidere (non modificato)
| # | Dove | Cosa si vede | Proposta |
|---|---|---|---|
| A | Menu, lettere A–E delle sezioni | Le lettere A–E delle sezioni si confondono con gli stati A–G della settimana (es. «E · Amministrazione» e «E · Con criticità») | Togliere le lettere dalle sezioni del menu |
| B | Menu › «Impostazioni del negozio» | Apre Regole e presidi › Negozio (scorciatoia decisa in D-161): due voci per la stessa schermata | Togliere dal menu (resta in Regole e in Cerca Ctrl+K) oppure tenerla |
| C | Backup e ripristino | Finestra del vecchio stile (v64): «Dipendenti 0» nel riquadro database nella prova (conta il database salvato, non i dati aperti: da verificare), cartelle tecniche, esportazioni | Trasformarla in una pagina della nuova interfaccia |
| D | Verifica e pubblica › «Controllo completo (dettaglio)» | Finestra vecchia: intestazioni della tabella illeggibili (bianco su azzurro), data «2026-12-07», conteggio diverso dalla pagina (84 contro 83) | Toglierla (la pagina ha già il dettaglio per gruppo) o rifarla |
| E | Report e storico › Storico turni per persona | Layout vecchio: tabella con carattere da macchina da scrivere, orari in formato inglese (AM/PM) nei campi apertura/chiusura, Stampa/PDF/CSV doppi rispetto al pulsante in alto | Rifare con lo stile delle altre pagine |
| F | Altro › «Archivio settimane…» | Nella prova non apre nulla di visibile; esiste già «Settimane ▾» in alto | Togliere o collegare al selettore «Settimane ▾» |
| G | Altro › «Esporta settimana (file JSON)…», «Esporta anagrafica e impostazioni» | Comandi tecnici accanto a stampa ed export per il direttore | Spostarli in Backup e ripristino |
| H | Codice nascosto | Vecchie schede (Scheduler, regole v61 «Precheck solver») ancora nel file principale, non raggiungibili dal menu | Rimozione progressiva già prevista (T-41b) |
