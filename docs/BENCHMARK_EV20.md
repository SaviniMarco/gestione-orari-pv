# EV-20 — Generatore locale JS: benchmark contro Colab (12/12/2026)

Regola di Marco (12/12): il generatore locale resta un prototipo e si ferma se i benchmark non battono Colab.

**Esito: NON batte Colab → si ferma al prototipo.** `app/generatore100.js` resta nel programma disattivato
(`ATTIVO:false`, nessuna voce di menu, nessun pulsante). Colab resta l'unico motore.

## Misura
Script `desktop/tests/bench_ev20_generatore.js` (fuori dalla suite: nome `bench_`). Negozio sintetico `ui90_seed`
(12 persone, 4 reparti, cassa minimo 1, chiavi a 6 persone), settimana vuota. Stesso giudice per i due risultati: il
controllo finale del programma (`GOPVWeekAudit`, gerarchia EV-21). Motore con 2 thread, limite 180 s (CPU del container).

| Risultato | Errori (tutti livello 1) | Presidio minimo scoperto | Tempo |
|---|---|---|---|
| Locale (JS, euristica costruttiva) | 55: REPARTO_MINIMO 52, CHIAVI_CHIUSURA 3 | 0 h | 0,1 s |
| Colab (motore v98.2), 1ª prova | 51 (esito PARZIALE nel tempo dato) | 1,3 h | 169 s |
| Colab (motore v98.2), 2ª prova | 0 (esito COMPLETO) | 0 h | 182 s |

## Lettura
- Il locale è ~1.000 volte più veloce ma lascia scoperto il minimo della cassa (le persone di cassa non bastano senza
  spostare persone abilitate da altri reparti per fascia, cosa che fa solo il motore) e le chiavi di chiusura.
- Una soluzione con regole obbligatorie violate non è utilizzabile: velocità senza correttezza non serve.
- Il motore su questa CPU è al limite del tempo (una prova PARZIALE, una COMPLETA): su Colab (CPU più veloci) il caso
  è COMPLETO. Per la velocità restano le leve esistenti (tempo di calcolo, soluzione iniziale EV-22).

## Cosa resta utile del prototipo
Le parti locali che migliorano senza sostituire Colab sono già nel programma e usano lo stesso giudice:
sostituzione assenze (EV-23), «Migliora la copertura» (EV-24), copia della settimana (EV-27).
