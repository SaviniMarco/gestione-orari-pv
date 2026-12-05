# DESIGN_SYSTEM.md — Interfaccia Gestione Orari PV

Riferimento per ogni nuova schermata. I token sono in `desktop/app/design89.css`; i componenti nuovi usano solo questi.
Contesto d'uso: PC Windows aziendali, Edge in modalità app, mouse e tastiera. Risoluzioni obbligatorie:
1024×768, 1280×720, 1366×768, 1920×1080 (verificate da `test_shell89.js` e `test_concepts.js`). Non è un'interfaccia mobile.

## Principi
1. **Prima i dati, poi la decorazione.** Ogni pixel della schermata serve a leggere o modificare l'orario.
2. **Mai sovrapporre.** Nessun pannello, avviso o menu copre i comandi necessari. Le aree laterali (menu, avvisi) riservano spazio (`#gopv-nav`, `#gopv-dock`).
3. **Il colore non è mai l'unico segnale.** Lo stato è sempre accompagnato da testo o simbolo (es. «Blocca», «Avviso», ✓).
4. **Valori, non frasi, nei campi numerici.** Se un dato manca si mostra «—» e una riga di aiuto con collegamento (C3).
5. **Una criticità = un collegamento** alla funzione che la risolve.
6. **Contestuale, non a procedura guidata.** Il menu per aree permette di andare direttamente dove serve; il percorso Prepara › Calcola › Controlla › Pubblica è un'indicazione, non un vincolo.

## Token
| Token | Valore | Uso |
|---|---|---|
| `--ds-font` | Segoe UI, system-ui | testo (font di sistema Windows) |
| `--ds-fs-xs` / `-sm` / `fs` / `-md` / `-lg` / `-xl` | 11,5 / 12,5 / **13,5** / 15 / 19 / 22 px | etichette / note / **testo normale** / titoli card / titolo pagina / valori KPI |
| `--ds-sp-1…5` | 4 / 8 / 12 / 16 / 24 px | spaziature |
| `--ds-radius` / `-lg` | 6 / 10 px | controlli e card / dialoghi |
| `--ds-ink` / `--ds-muted` | #1d2733 / #5d6b7a | testo / testo secondario (contrasto AA su bianco) |
| `--ds-line` / `--ds-bg` / `--ds-surface` / `--ds-surface-2` | #dde3ea / #f3f5f8 / #fff / #f8fafc | bordi / sfondo / card / intestazioni |
| `--ds-brand` / `--ds-acc` / `--ds-acc-bg` | #14325c / #1f5fbf / #e8f0fb | intestazione / azioni e selezione / voce attiva |
| `--ds-ok` (+`-bg`) | #177245 | completato, coperto |
| `--ds-warn` (+`-bg`) | #8a5200 | avviso non bloccante, bozza |
| `--ds-bad` (+`-bg`) | #b42318 | blocca, scoperto, fuori target |
| `--ds-focus` | anello 3 px #1f5fbf55 | focus da tastiera (sempre visibile) |
| `--gopv-nav-w` | 220 px (≥1280), 188 px (<1280), 56 px (compatto o <700) | menu laterale |

Testo minimo a schermo 11,5 px (misurato dai test). Testo normale 13,5 px.

## Componenti
| Componente | Classe | Regole |
|---|---|---|
| Pulsante primario / secondario / link | `.ds-btn`, `.ds-btn.sec`, `.ds-btn.link` | un solo primario per area; testo-verbo («Valida», «Risolvi»); frecce decorative con `aria-hidden` |
| Stato settimana | `.ds-pill.bozza/.validata/.pubblicata` | sempre col testo dello stato |
| Indicatore (KPI) | `.gopv-home .kpi` (`.l` etichetta, `.v` valore, `.d` dettaglio) | valore numerico o «—» (`.v.na`); dettaglio con riferimento (target, contratto, fonte) |
| Criticità | `.gopv-home .issue` + `.sev.blocca/.avviso` | area, testo, pulsante «Risolvi» che apre la funzione; intervalli contigui raggruppati |
| Avanzamento | `.gopv-home .steps` | ✓ + colore per completato, colore accento per il passo corrente |
| Tabelle | `table` dentro `.card` | intestazioni `--ds-surface-2`, numeri allineati a destra con cifre tabulari |
| Menu laterale | `#gopv-nav` | aree A–E in maiuscoletto, voce attiva con barra sinistra e `aria-current="page"`, badge rosso con numero per criticità bloccanti |
| Ricerca rapida | `#gopv-palette` (Ctrl+K) | schermate, giorni, persone, azioni; frecce + Invio; Esc chiude |
| Dialogo | `#gopv-settings` | `role="dialog"`, `aria-modal`, focus sul primo campo, Esc annulla, Invio conferma, errore accanto al campo (`role="alert"`) |
| Avvisi | `#gopv-dock` (`dock.js`) | colonna a destra che riserva spazio; mai sopra i comandi |

## Campi numerici
- Formato italiano (virgola decimale, punto migliaia). Il riconoscimento è sempre `GOPV86.numeric` (ricavi: `itMoney`).
- Validazione nel punto in cui si inserisce il dato, con messaggio vicino al campo. Mai ripristino silenzioso di un valore diverso.

## Schermate UI 90 (`ui90.css`, prefisso `u-`)
| Componente | Classe | Uso |
|---|---|---|
| Intestazione di sezione | `.u-head` (titolo, sottotitolo con negozio · settimana · stato, azioni a destra) | tutte le sezioni |
| Schede | `.u-tabs` (`role=tab`, `aria-selected`) | Produttività, Regole, Report |
| Indicatori | `.u-kpis` / `U.kpi()` | valore + riga di confronto; «—» se manca |
| Schede contenuto | `.u-card`, `.u-cols`, `.u-master` (elenco + dettaglio) | |
| Avvisi in pagina | `.u-alert warn/bad`, `.u-issue` con pulsante «Risolvi →» | |
| Passi | `.u-steps` / `.u-step done/cur/block` | Colab, Verifica e pubblica |
| Modalità regola | `.u-mode` Obbligatoria / Preferibile / Disattivata | Regole |
| Griglia | `#u-week`: nomi fissi con contratto, celle «9–13 15–20», assenze come etichetta, ⚠ sulle celle con criticità, totali per giorno, Δ ore | |
| Vista giorno | linea del tempo + banda di copertura (presenti, linea rossa = minimo, tratteggio = fabbisogno) | |
| Barra superiore | `#gopv-top` (`topbar91.js`): nome e versione, settimana ‹ data ›, stato, salvataggio + «Salva», annulla/ripeti, menu «Altro» a gruppi | tutte le schermate |
| Elenco argomenti | `.u-topics` / `.u-topic` (titolo + riassunto, `aria-current`) con editor `.u-topic-ed` | Regole e presidi |
| Strumenti di scheda | `.u-card-tools` (selettore giorno + azioni) | Produttività |
| Grafico per fascia | `.u-chart` (SVG: barre ingressi, Money Time in giallo, linee obiettivo/pianificati/minimo) | Produttività |
Il pulsante principale (pieno) è al massimo uno per intestazione ed è il passo successivo del percorso. Una funzione compare in un solo punto
della barra superiore e del menu di sinistra; le pagine possono avere scorciatoie verso il passo successivo.

## Verifica
- `test_ui90.js`: 9 sezioni × 4 risoluzioni senza scorrimento orizzontale, stessa intestazione, tastiera della griglia, focus.
- `test_shell89.js`: 4 risoluzioni, nessuna sovrapposizione menu/contenuto, Ctrl+K, dialogo, focus, C3.
- `test_concepts.js`: overflow, testo minimo, comandi visibili sui tre concept.
