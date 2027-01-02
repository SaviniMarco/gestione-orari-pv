# Matrice delle regole: dove ogni regola è applicata (blocco D, 17/12/2026)

Generata da `desktop/tests/test_matrice_regole.js` (stessa scansione) sul codice del branch. «X» = la regola è letta in quel modulo;
la colonna Note riporta la verifica a mano dove il nome della regola non compare ma il controllo esiste (regole di sicurezza sempre bloccanti).
Motore = `solver/presidio_scheduler_engine_v74…py` (identico al notebook Colab). Controllo = controllo finale (`week-audit83.js`, usato anche dal server alla validazione).
Prepara = `feasibility92.js` + `prepare94.js`. Ferie = simulazione ferie (`ferie100.js` + `disponibilita100.js`). Sostituzioni = `sostituzioni100.js` (usa il controllo finale).

## vincoli

| Regola | Predefinita | Motore | Controllo | Prepara | Ferie | Note |
|---|---|---|---|---|---|---|
| `ore_contrattuali` | hard | X | X | X | X |  |
| `max_ore_giorno` | hard | X | X | X | X |  |
| `min_ore_turno` | hard | X | X | X | X |  |
| `riposo_11h` | hard | X | X | X | X | D-408: valore (`limiti.riposo_tra_turni_h`, 11) e livello modificabili, con conferma se si allenta. Controllo RIPOSO_11H. |
| `max_ore_continue` | hard | X | X | X | X | D-408: ore di fila senza pausa (`limiti.max_ore_continue_h`, 6), modificabile con conferma. Controllo SEGMENTO_OLTRE_6H. |
| `domeniche_riposo` | hard | X | X | X | — | D-408: domeniche di riposo nel mese (`limiti.domeniche_riposo_mese`, 2). Controllo DOMENICHE_RIPOSO_MESE. |
| `regole_pausa` | soft | X | X | — | — | D-409: regole di pausa per durata (`regole_pausa_v397`); nascono preferibili, non bloccanti. Controllo PAUSA_FUORI_REGOLA. |
| `riposi_minimi` | hard | X | X | X | X |  |
| `riposi_consecutivi` | soft | X | X | — | X |  |
| `max_giorni_consecutivi` | soft | X | X | — | X |  |
| `no_spezzato_sotto_6h` | hard | X | X | X | X |  |
| `max_spezzati_sett` | soft | X | X | — | X |  |
| `max_pausa_spezzato` | hard | X | X | X | X |  |
| `min_parte_spezzato` | hard | X | X | X | X |  |
| `parti_turno_con_pausa` | soft | X | X | X | X |  |
| `presidio_min_generale` | hard | X | X | X | X |  |
| `presidio_max_generale` | soft | X | X | — | X |  |
| `presidio_target_curva` | soft | X | X | — | X |  |
| `presidio_min_reparto` | hard | X | X | X | X |  |
| `presidio_target_reparto` | soft | X | X | — | X |  |
| `fallback_reparto` | soft | X | X | — | X |  |
| `cambi_reparto` | soft | X | X | — | X | massimo cambi al giorno, dopo il calcolo si riassegna solo il reparto (D-424) |
| `cassa_min` | hard | X | X | — | X |  |
| `cassa_max_ore_persona` | soft | X | X | — | X |  |
| `chiavi_apertura` | hard | X | X | X | X |  |
| `chiavi_chiusura` | hard | X | X | X | X |  |
| `indisponibilita` | hard | X | — | X | X | Controllo finale: INDISPONIBILITA_ORARIA e assenze sempre bloccanti (regole di sicurezza). |
| `ferie_malattia_permessi` | hard | X | — | — | X | Controllo finale: righe con causale di assenza (ABS) e calendario ferie; sempre bloccante. |
| `formazione_fuori_pv` | hard | X | — | — | X | Controllo finale: ore di formazione fuori dal presidio (conteggio contratto); sempre bloccante. |
| `turni_manual_locked` | hard | X | — | X | X | Vincolo del motore (turni bloccati restano). Nel controllo finale il turno è già in griglia. |
| `turni_manual_preferred` | soft | X | — | — | X | Solo motore (preferenza). |
| `equita_chiusure` | soft | X | X | — | X |  |
| `equita_weekend` | soft | X | X | — | X |  |
| `equita_spezzati` | soft | X | X | — | X |  |
| `stabilita_post_pubblicazione` | soft | X | — | — | X | Solo motore (peso stabilità rispetto al pubblicato). |
| `zucchetti_matricola` | hard | — | X | — | X | Esportazione Zucchetti (zucchetti95/v63AnalyzeZucchetti) e MATRICOLA_MANCANTE nel controllo finale. |
| `zucchetti_causale` | hard | — | — | — | — | Solo esportazione Zucchetti (codice causale), sempre obbligatoria. |
| `zucchetti_orari` | hard | — | — | — | — | Solo esportazione Zucchetti (fasce valide), sempre obbligatoria. |

## limiti

| Regola | Predefinita | Motore | Controllo | Prepara | Ferie | Note |
|---|---|---|---|---|---|---|
| `max_ore_giorno` | 8 | X | X | X | X |  |
| `min_ore_turno` | 3 | X | X | X | X |  |
| `min_parte_spezzato_h` | 3 | X | X | X | — |  |
| `pausa_breve_max_min` | 60 | X | X | X | — |  |
| `pausa_ccnl_min` | 30 | X | X | X | — |  |
| `min_pausa_spezzato_h` | 0.5 | X | X | X | — |  |
| `max_pausa_spezzato_h` | 3 | X | X | X | — |  |
| `max_spezzati_sett` | 3 | X | X | — | X |  |
| `max_cambi_reparto_giorno` | 1 | X | X | — | X | 0 = nessun cambio (D-424) |
| `riposo_tra_turni_h` | 11 | X | X | X | X | D-408 |
| `max_ore_continue_h` | 6 | X | X | X | X | D-408 |
| `domeniche_riposo_mese` | 2 | X | X | X | — | D-408 |
| `spezzato_min_ore_giorno` | 6 | X | X | X | X | D-409: sotto queste ore niente spezzato (con `no_spezzato_sotto_6h`). |
| `min_riposi_ft` | 2 | X | X | X | — |  |
| `min_riposi_pt` | 1 | X | X | X | — |  |
| `max_giorni_consecutivi` | 5 | X | X | — | X |  |
| `riposi_consecutivi_preferiti` | true | X | — | — | — | Solo motore (preferenza). |
| `presidio_min_default` | 3 | X | X | X | X |  |
| `presidio_target_default` | 4 | — | — | — | — | Non usato nei calcoli (dichiarato in Excel unico): l’obiettivo viene dagli ingressi/curva. |
| `apertura_min_chiavi` | 1 | X | X | X | X |  |
| `chiusura_min_chiavi` | 1 | X | X | X | X |  |
| `max_ore_cassa_sett_default` | 0 | X | X | X | — |  |
| `straordinario_b_max_h` | 2 | X | — | X | — | Motore (soluzione B) e Prepara; nel controllo finale vale lo straordinario autorizzato dal calcolo (D-375). |
| `straordinario_b_step_h` | 0.5 | X | — | — | — | Solo motore (passo dello straordinario). |

## Esito
- Ogni vincolo predefinito «obbligatorio» è applicato dal motore e dal controllo finale, salvo quelli che per natura sono solo del motore (turni bloccati) o solo dell’esportazione (Zucchetti): nessuna regola obbligatoria scoperta.
- `presidio_target_default` non entra nei calcoli (già dichiarato in Excel unico).
- Il controllo finale non dipende dai pesi del motore: le preferenze (soft) diventano avvisi, mai blocchi.
