# Matrice delle regole (consolidamento RC, 12/12/2026)

Fonte: codice del branch `claude/consolidamento-rc`. Le regole sono in `D.scheduler_cfg.rules_v61`:
`vincoli` = modalità (obbligatoria `hard` / preferibile `soft` / disattivata `off`), `limiti` = valori numerici.
Predefiniti in `index.html` (`_v61DefaultRules`), uniti a ogni avvio da `_v61EnsureRules`.

Componenti:
- **Regole**: schermata Regole attuale (`ui90-rules.js`).
- **Excel**: Excel unico del negozio, foglio Regole (`master98.js`).
- **Finale**: controllo finale `week-audit83.js`. È lo stesso che il server usa per accettare validazione e pubblicazione.
- **Pre-Colab**: controllo «le ore bastano?» prima del calcolo (`feasibility92.js`).
- **Motore**: motore Colab, cella 2 del notebook.
- **Verif.**: verificatore, cella 3 del notebook (`verifica_orario_v91.py`).

«fissa» = sempre obbligatoria, la modalità non si può cambiare (decisioni D-326 e D-66).

## Modalità

| Regola | Predef. | Regole | Excel | Finale | Pre-Colab | Motore | Verif. |
|---|---|---|---|---|---|---|---|
| ore_contrattuali | hard | sì | sì | sì, in minuti (RC-02); soft = avviso; assenza dopo la pubblicazione = ore del turno pubblicato (RC-09, D-289) | sì | sì | sì (ore sotto/oltre contratto) |
| max_ore_giorno | hard | sì | sì | sì | sì | sì | sì |
| min_ore_turno | hard | sì | sì | sì | sì | sì | sì |
| riposo_11h | fissa | fissa | — | sempre | — | fissa | sempre |
| riposi_minimi | hard | sì | sì | sì | sì | sì | sì |
| riposi_consecutivi | soft | sì | sì | — (solo preferenza) | — | sì | — |
| max_giorni_consecutivi | soft | sì | sì | sì se hard | — | sì | sì se hard |
| no_spezzato_sotto_6h | hard | sì | sì | sì | — | sì | sì |
| max_spezzati_sett | soft | sì | sì | sì se hard (**corretto**) | — | sì | sì se hard (**aggiunto**) |
| max_pausa_spezzato | hard | sì | sì | sì | sì | sì | sì |
| min_parte_spezzato | hard | sì | sì | sì | sì | sì | sì |
| parti_turno_con_pausa | soft | sì | sì | sì | — | sì | sì |
| presidio_min_generale | hard | sì | sì | sì | sì | sì | sì |
| presidio_max_generale | soft | — | — | sì se hard | — | sì | — |
| presidio_target_curva | soft | sì | sì | avviso | — | sì | indicatori |
| presidio_min_reparto | hard | sì | sì | sì (anche % ridotta per reparto) | sì | sì | sì |
| presidio_target_reparto | soft | sì | — | avviso | — | sì | indicatori |
| fallback_reparto | soft | — | — | sì se hard (**corretto**) | — | sì (peso) | — |
| cassa_min | hard | sì | sì | sì | sì | sì | sì |
| cassa_max_ore_persona | soft | sì | sì | sì se hard | — | sì | — |
| chiavi_apertura / chiavi_chiusura | hard | sì | sì | sì (RC-01) | sì (RC-01) | sì (RC-01) | sì (RC-01) |
| indisponibilita | fissa | fissa | — | sempre | sì | fissa | sempre |
| ferie_malattia_permessi | fissa | fissa | — | sempre | sì | fissa | sempre |
| formazione_fuori_pv | fissa | fissa | — | sempre (conta giorni e ore) | sì | fissa | sì |
| turni_manual_locked | hard | sì | sì | — | sì | sì | sì |
| turni_manual_preferred | soft | sì | sì | — | — | sì | sì |
| equita_chiusure / weekend / spezzati | soft | sì | sì | avviso | — | sì | indicatori |
| stabilita_post_pubblicazione | soft | sì | sì | — | — | sì | — |
| zucchetti_matricola | fissa | fissa | — | sì | — | — | — |
| zucchetti_causale | fissa | fissa | — | controllo esportazione | — | — | — |
| zucchetti_orari | fissa | fissa | — | controllo esportazione | — | — | — |

## Limiti

| Limite | Predef. | Usato da |
|---|---|---|
| max_ore_giorno 8 · min_ore_turno 3 · min_parte_spezzato_h 3 · pausa_breve_max_min 60 · min/max_pausa_spezzato_h 0,5/3 | — | tutti |
| pausa_ccnl_min 30 | — | tutti, non nell'Excel |
| min_riposi_ft 2 · min_riposi_pt 1 | — | tutti |
| max_spezzati_sett 3 | — | Finale, Motore, Verif. (aggiunto) |
| max_giorni_consecutivi 5 | — | Finale, Motore, Verif.: valore di riserva 6 → **5** |
| presidio_min_default 3 | — | tutti |
| apertura_min_chiavi / chiusura_min_chiavi 1 | — | tutti. Lo 0 ora è rispettato ovunque: prima l'export e il verificatore lo trasformavano in 1 |
| max_ore_cassa_sett_default 0 (nessun limite) | — | Finale, Pre-Colab, Motore |
| straordinario_b_max_h 2 · straordinario_b_step_h 0,5 | — | Motore (soluzione B), Verif. |
| riposi_consecutivi_preferiti | — | solo Motore |
| presidio_target_default 4 | — | **nessun calcolo** (vedi sotto) |

## Incoerenze trovate e stato

| # | Incoerenza | Tipo | Stato |
|---|---|---|---|
| M-01 | Chiavi: controllo saltato se nessuno ha le chiavi, in tutti e quattro i controlli | interpretata diversamente | corretta (RC-01) |
| M-02 | Ore contrattuali: tolleranza 0,26 h nel controllo finale, 0,25 h nel motore | interpretata diversamente | corretta nel controllo finale (RC-02, in minuti). Nel motore resta ≥ 0,25 h, cioè una fascia da 15 minuti: è coerente perché il motore lavora a fasce da 15 |
| M-03 | max_spezzati_sett e fallback_reparto: senza modalità salvata il controllo finale usava «obbligatoria», programma e motore «preferibile» | predefiniti diversi | corretta (test_rc_matrice.js) |
| M-04 | max_giorni_consecutivi: valore di riserva 6 in controllo finale, motore e verificatore, 5 nel programma | predefiniti diversi | corretta |
| M-05 | Limite spezzati obbligatorio non controllato dal verificatore di Colab | ignorata | corretta (test_rc_matrice.py) |
| M-06 | «Obiettivo persone nelle fasce di punta» (presidio_target_default): modificabile in Regole ed Excel ma non letto da nessun calcolo. L'obiettivo per fascia viene dagli ingressi e dal Money Time | presente ma senza effetto | tolto il campo numerico da Regole, con la spiegazione. Nell'Excel il codice resta accettato, marcato «non usato nei calcoli», per non rompere i file esistenti |
| M-07 | Scheda motore (vecchia): «Min. persone con chiavi» scriveva in un campo che le Regole sovrascrivono a ogni avvio | presente ma senza effetto | corretta: scrive anche nelle Regole |
| M-08 | Minimo chiavi 0 trasformato in 1 dall'export verso Colab e dal verificatore | interpretata diversamente | corretta (Fase 1) |
| M-09 | presidio_max_generale e fallback_reparto: nessun comando in Regole né nell'Excel | non configurabile | **non corretta**: aggiungere comandi sarebbe una funzione nuova. Restano preferibili con il predefinito, documentato |
| M-10 | presidio_target_reparto non è nell'Excel unico | incompleta | registrata, non corretta (stessa ragione) |
| M-11 | zucchetti_causale e zucchetti_orari: fisse, applicate dal controllo dell'esportazione Zucchetti e non dal controllo finale | duplicato apparente | nessuna azione: è la regola concordata (CSV solo da settimana validata) |
| M-12 | turni_manual_locked non è nel controllo finale | per costruzione | nessuna azione: chi modifica a mano un turno bloccato lo sta modificando di proposito |

Test: `tests/test_rc_anomalie.js`, `tests/test_rc_chiavi.py`, `tests/test_rc_matrice.js`, `tests/test_rc_matrice.py`.

## Attività operative (98.1.0, EV-04)
Configurazione = schermata Attività operative (`ui100-attivita.js`); DB = `D.attivita_v100` + `row.attivita`; Preliminare =
Prepara la settimana (`feasibility92.js`/`prepare94.js`); Export/Import = file per Colab (`attivita_v100` = `GOPVRisorse.solverBlock`)
e righe di uscita con `attivita`; Motore A e B = stesso modello (gruppi `ATT:`); Server = stesso controllo finale; Report = mappa
coperture e bilancio ore. Motore locale JS: non esiste ancora (blocco E).

| Regola | Config. | DB | Preliminare | Export | Motore A/B | Import | Finale | Server | Report | Test |
|---|---|---|---|---|---|---|---|---|---|---|
| Persone minime per fascia (orario fisso) | sì | sì | sì (flusso condiviso, obbligatorie per prime) | sì (`slot_min`, al netto dei turni bloccati) | sì, morbido, peso ×50 se obbligatoria | sì | ATTIVITA_PERSONE_MANCANTI | sì | sì (15') | test_ev_risorse, test_ev_controllo, test_ev_motore |
| Massimo persone | sì | sì | — | sì | sì | sì | ATTIVITA_PERSONE_ECCEDENTI | sì | eccedenti | test_ev_motore |
| Ore-persona (fascia flessibile, monte giorno/settimana) | sì | sì | sì (settimana) | sì (`totali`) | sì, morbido + penalità eccesso | sì | ATTIVITA_ORE_MANCANTI | sì | sì | test_ev_risorse, test_ev_controllo, test_ev_motore |
| Persona obbligatoria | sì | sì | assente = segnalata | sì (`obbligatori`, assenti a parte) | sì, morbido | sì | ATTIVITA_OBBLIGATORIO_ASSENTE (sostituti proposti, nessuna sostituzione automatica) | sì | — | test_ev_risorse, test_ev_motore |
| Abilitate / escluse | sì | sì | sì | sì (`abilitati`) | sì | sì | ATTIVITA_NON_ABILITATO / PERSONA_ESCLUSA | sì | — | test_ev_risorse, test_ev_motore |
| Responsabili minimi | sì | sì | — | sì | sì, morbido | sì | ATTIVITA_RESPONSABILE_MANCANTE | sì | — | test_ev_risorse |
| Conta nel presidio vendita | sì | sì | sì | sì (`vendita`) | sì (non sottratto dal presidio) | sì | presidio e reparti | sì | sì | test_ev_controllo, test_ev_attivita_ui |
| Fuori orario (prima dell'apertura / dopo la chiusura) | sì | sì | — (solo nell'orario) | sì (`slot_min`/`totali` fuori orario) | sì (v98.2): intervalli solo per chi fa l'attività, turno continuo | sì | FUORI_APERTURA se non in attività | sì | sì | test_ev_matrice, test_ev_motore_fuori, test_ev_ciclo_colab_ui |
| Giorno chiuso | sì | sì | — | `fuori_chiuso_min` | non modellato (a mano) | sì | TURNO_GIORNO_CHIUSO coperto dall'attività | sì | — | test_ev_risorse |
| Matrice per fasce (min/desiderato/max, monte nelle celle) | sì (editor) | sì | sì | sì | sì | sì | ATTIVITA_FUORI_FASCIA, ATTIVITA_PERSONE_*, ATTIVITA_ORE_MANCANTI | sì | sì | test_ev_matrice, test_ev_matrice_editor, test_ev_matrice_ui |
| Continuità / blocco minimo e massimo | sì | sì | — | sì | sì (preferita morbida sulle fasce, obbligatoria e blocchi come vincoli) | sì | — | sì | — | test_ev_motore_fuori |
| Attività obbligatoria scoperta nell'esito | — | — | — | — | esito PARZIALE, `attivita_mancanti` | sì | ATTIVITA_PERSONE_MANCANTI | sì | — | test_ev_motore_fuori, test_ev_ciclo_colab_ui |
| Eccezioni settimana (annulla/sposta) | sì | sì | sì (Risolvi) | sì | sì | — | sì | sì | — | test_ev_risorse, test_ev_controllo |

## Esito di qualità della soluzione (EV-25, 98.3)
Nessun voto unico (D-340 invariata). Nella scelta A/B ogni soluzione ha un esito con regola fissa (`app/indicatori340.js`, `verdict`):
- **NON APPROVABILE**: regole obbligatorie < 100% nei turni generati, presidio minimo < 100%, minimi di reparto < 100%, attività obbligatorie scoperte (`esito_v93.attivita_mancanti`), oppure esito del calcolo non approvabile.
- **DA MIGLIORARE**: approvabile, ma almeno un indicatore misurato (commerciale, Money Time, ore, equità, preferenze, continuità) è sotto il 95%.
- **BUONO**: nessuno dei casi sopra. Gli indicatori non disponibili non contano.
- Un valore sotto il 100% non si mostra mai come 100% (99,96 → 99,9). Ogni motivo ha un suggerimento con la schermata dove intervenire.

## Controllo simultaneo (98.6.0, D-319)
Dalla 98.6.0 presidio vendita, reparti (tutti), cassa, attività e chiavi si controllano **insieme**: per ogni quarto d'ora
una persona copre una sola richiesta. Matrice regola × sezione (ferie, Prepara, sostituzioni, bilancio, motore,
importazione, controllo finale, server): `docs/AUDIT_COERENZA_SIMULTANEA.md` §5.
