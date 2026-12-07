# Viste classiche: inventario e rimozione (T-160, D-160)

Fino alla 95.0.0 ogni sezione della nuova interfaccia aveva il pulsante «Vista classica», e il menu «Altro» aveva
«Barra della versione precedente». Servivano come rete di sicurezza durante il passaggio alla nuova interfaccia.
Dalla revisione dopo il collaudo v95 sono state tolte. Prima di toglierle è stato fatto l’inventario che segue,
confrontando, schermata per schermata, i comandi e i campi visibili nella vista classica con quelli della nuova
(script di confronto nel browser con dati sintetici, `fixtures/ui90_seed.js`).

| Sezione | Cosa offriva solo la vista classica | Dove si trova ora |
|---|---|---|
| Pianificazione (giorno) | Colonna NOTE della riga | Vista giorno › ✎ accanto al nome › «Nota del turno» |
| Pianificazione (giorno) | Reparto della riga per quel giorno | Vista giorno › ✎ › «Reparto del giorno» (il reparto principale resta nella scheda persona) |
| Pianificazione (giorno) | «Stampa giorno», «+ Vincolo» | Vista giorno, in alto a destra del giorno |
| Pianificazione (giorno) | Griglia a 15/30/60 minuti, righe «totale presidio», terza fascia E3/U3 | Non più necessari: la vista giorno mostra le barre e la copertura alla precisione del calcolo; la griglia accetta fino a 4 fasce («9-13 15-19 …»). Le «righe» sono state sostituite dai presidi per reparto (D-68). |
| Dipendenti | Causali giornaliere e di settimana intera (modifica, nuova, elimina) | Regole e presidi › Causali di assenza |
| Dipendenti | Dati del punto vendita e patrono | Regole e presidi › Negozio (anche dal menu «Impostazioni del negozio») |
| Dipendenti | «Aggiungi ai giorni i dipendenti mancanti» | Non più necessario: la griglia crea la riga quando si scrive il turno |
| Ferie e calendario | Controlla calendario, Allinea calendario e turni, Copia del calendario, Esporta rotazioni | Ferie e calendario › Strumenti ▾ |
| Ferie e calendario | Ore di assenza nel mese e nell’anno per persona («Vista dipendente», H/MESE, H/ANNO) | Colonne «Ore mese» e «Ore anno» del calendario (stessa regola: ore indicate, altrimenti contratto ÷ 7) |
| Regole e presidi | Per reparto: preferisci persone del reparto, prestiti da altri reparti, pochi turni lunghi, blocco minimo, persone ideali/tollerate, priorità, «prima il reparto poi la curva» | Regole e presidi › Reparti › reparto › «Opzioni avanzate del reparto» (stessi campi inviati a Colab) |
| Regole e presidi | «Controlla regole» | Genera con Colab › «Verifica dati e regole» (stessa funzione) |
| Budget e produttività | Editor FTE budget / stima («Da DB»), ferie e straordinari, matrice ingressi della settimana, grafico presidio | Già nella nuova pagina: scheda Settimana (budget, stima «Da contratti», consuntivo) e Ingressi e obiettivi (settimana modificabile con incolla da Excel, grafico per giorno) |
| Genera con Colab, Verifica e pubblica | Nessuna funzione mancante | — |
| Report, Note, Riepilogo, PDA | Erano già il contenuto storico con lo stile nuovo | Invariati |
| Barra superiore precedente | Nessuna funzione mancante (tutti i comandi erano già nella barra nuova o nel menu) | — |

## Cosa resta nel codice
Il contenuto storico delle schede (`index.html`) è ancora generato e nascosto: alcune funzioni lo leggono
(stampa, esportazioni, riepiloghi). Non è più raggiungibile dall’utente. La sua rimozione è un passo di
consolidamento separato (T-41b): va fatto funzione per funzione, con test, per non perdere stampe ed export.

Le preferenze «vista classica» salvate dalle versioni precedenti vengono cancellate all’avvio.

## Test
`desktop/tests/test_viste_classiche160.js`: nessun pulsante o barra classica in 8 sezioni, preferenze vecchie cancellate,
e ogni funzione portata (nota e reparto del giorno, stampa, strumenti calendario, ore di assenza, Negozio, causali,
opzioni avanzate dei reparti) provata nel programma reale. I test che usavano la vista classica della Produttività
(`test_browser85.js`, `test_c4_b6_ui.js`) ora usano la nuova pagina.
