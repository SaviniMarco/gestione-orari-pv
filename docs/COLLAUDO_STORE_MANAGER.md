# Collaudo Store Manager — revisione UX/UI

Come valutare la consegna A+B (15/12/2026) e, dopo C–F, il collaudo completo. Solo dati sintetici nel repository.

## Valutazione delle anteprime A+B (Marco)
1. Aprire i confronti PRIMA/DOPO (`ux-revisione-1512/confronto_*.png`): Home, Pianificazione settimana, Pianificazione giorno a
   1366×768 e 1920×1080, stessa settimana pianificata dal motore.
2. Rispondere a: menu per aree (alternativa 1) va bene? Le 4 fasi e i nomi degli stati sono quelli giusti? La densità della
   griglia (turno spezzato su due righe, reparto «→ CASSA» accanto) è leggibile in negozio?
3. Indicare cosa cambiare prima di C–F.

## Rifare lo scenario sul proprio PC (facoltativo, sviluppatori)
```
cd desktop
node tests/ux/scenario_ravenna.js <cartella> --genera     # Excel unico A→B, motore reale, importazione
node tests/ux/cattura.js <cartella>/home <uscita> --inventario   # screenshot e misure di tutte le schermate
node tests/test_ux_grafica_ui.js                            # 80 prove grafiche Home e Pianificazione
```
`--genera` richiede Python con OR-Tools (`GOPV_TEST_PYTHON`), solo per i test: il programma Windows usa Colab.

## Percorso del direttore da provare a mano (dopo C–F)
1. Installazione nuova → Excel unico → nessun «GRUPPO 1», budget dei giorni come nel calendario.
2. Home: la settimana in 5 secondi; un solo pulsante principale.
3. Prepara → Genera con Colab → Importa → Pianificazione: correggere 3 turni da tastiera; Schermo intero.
4. Vista giorno: copertura per fascia, Migliora la copertura, sostituzione di un’assenza.
5. Verifica e pubblica: criticità → Correggi → Valida → Pubblica → Zucchetti.
6. Modifica dopo la pubblicazione: stato «Modificata dopo la pubblicazione».
