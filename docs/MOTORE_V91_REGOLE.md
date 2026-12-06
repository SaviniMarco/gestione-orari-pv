# Motore Colab v91 — corrispondenza regole programma → motore → controllo

Verifica eseguita in Fase 8 leggendo il codice: `app/index.html` (`_v61DefaultRules`, `_v61EnsureRules`,
`_schExportJSON`), `app/week-audit83.js` (controllo «Verifica e pubblica») e il motore
`solver/presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py`.
«Letta» significa che il valore cambia il modello CP-SAT; non è una prova che ogni combinazione sia corretta
(per quella vedere i test e il benchmark in `TEST_REPORT.md`).

Legenda livelli: **hard** = vincolo, **soft** = penalità, **off** = ignorato.

## Vincoli (pagina Regole, `rules_v61.vincoli`)

| Regola | Motore | Controllo programma | Note |
|---|---|---|---|
| ore_contrattuali | letta (hard = uguaglianza; soft = penalità livello 1) | sì | v91: se il monte ore non è raggiungibile il motore lo dice subito (`ORE_CONTRATTUALI_IRRAGGIUNGIBILI`) |
| max_ore_giorno, min_ore_turno | lette | sì | |
| riposo_11h | letta (anche con la domenica precedente) | sì | |
| riposi_minimi | letta | sì | T-50: riposi richiesti = il maggiore tra `7 − giorni da contratto` e `min_riposi_ft`/`min_riposi_pt` della pagina (full time = ore contratto ≥ ore full time del negozio). Obbligatoria = vincolo; preferibile = penalità; disattivata = nessun minimo |
| riposi_consecutivi, max_giorni_consecutivi | lette | max_giorni_consecutivi solo se hard; riposi consecutivi no | |
| no_spezzato_sotto_6h, max_spezzati_sett, max_pausa_spezzato, min_parte_spezzato | lette | sì | |
| presidio_min_generale | letta | sì | |
| presidio_max_generale | letta | solo se hard | |
| presidio_target_curva | letta (livello 2 = fabbisogno) | solo se hard | v91: Money Time con peso doppio |
| presidio_min_reparto, presidio_target_reparto | lette | minimo sì; obiettivo solo se hard | |
| fallback_reparto | letta, livello e peso (T-50) | solo se hard | peso `pesi.fallback_reparto` (predefinito 5 → 6 per quarto d'ora fuori reparto, come prima); il valore del reparto prevale solo se diverso dal 6 che il programma esporta sempre |
| cassa_min, cassa_max_ore_persona | lette | sì | v91: vale anche il limite generale `max_ore_cassa_sett_default` (vedi sotto) |
| chiavi_apertura, chiavi_chiusura | lette | sì | |
| indisponibilita, ferie_malattia_permessi, formazione_fuori_pv | **sempre hard** (anche se la pagina dice soft/off) | sì | anche in A con mancanze, B con mancanze ed emergenza |
| turni_manual_locked / preferred | lette | sì (bloccati) | T-50: i turni preferiti sono una preferenza del livello 2 (accanto al fabbisogno), peso `pesi.stabilita_turni` × 3 per quarto d'ora (4 → 12, come prima). Nel livello 3 venivano di fatto ignorati |
| equita_chiusure / weekend / spezzati | lette (livello 3) | solo se hard | |
| stabilita_post_pubblicazione | letta | no | |
| zucchetti_* | non riguardano il motore | sì (export) | |

## Limiti (`rules_v61.limiti`)

| Limite | Motore | Controllo | Decisione Fase 8 |
|---|---|---|---|
| max_ore_giorno, min_ore_turno, min_parte_spezzato_h, pausa_ccnl_min, min/max_pausa_spezzato_h, max_spezzati_sett, max_giorni_consecutivi, presidio_min_default, apertura/chiusura_min_chiavi, straordinario_b_max_h | letti | sì | — |
| **max_ore_cassa_sett_default** | **non letto prima della v91** | **non letto** | ora letto da motore e controllo con la semantica scritta nella pagina: «0 = nessun limite generale; prevale il limite individuale». Valore predefinito 0 → nessun cambiamento per chi non lo usa |
| **min_riposi_ft, min_riposi_pt** | **letti (T-50)** | **letti (T-50)** | applicati come scritto nella pagina. Effetto solo su chi ha un contratto con meno riposi del minimo (es. full time su 6 giorni con minimo 2 → massimo 5 giorni). Con i valori predefiniti (2 FT / 1 PT) e contratti a 5 giorni nessun cambiamento |
| presidio_target_default | solo per inizializzare le fasce | — | nessuna modifica |
| straordinario_b_step_h | **letto (T-50)**: straordinario della B a multipli del passo (predefinito 0,5 h) | — | — |
| riposi_consecutivi_preferiti | **letto (T-50)**: «no» spegne la preferenza dei riposi affiancati | — | — |

## Pesi (`rules_v61.pesi`) e strategia

* Letti: copertura_picchi, presidio_min, presidio_reparto, reparto_nativo, cassa, chiavi, equita_*, microturni.
* `straordinari` arriva come `priorita.straordinari_equi` ed è letto.
* `stabilita_turni` e `fallback_reparto` (peso): **letti dalla T-50** (vedi sopra). I valori effettivamente usati sono
  riportati nell'output in `ottimizzazione_v91.regole_applicate` (insieme ai giorni massimi per persona e al passo dello straordinario).
* Mappatura sospetta (non cambiata, segnalata): il programma copia `pesi.equita_spezzati` in `priorita.spezzati_picchi`,
  che nel motore *premia* gli spezzati nei giorni di picco. Il benchmark misura gli spezzati: vedi `TEST_REPORT.md`.
* `solver_strategy.mode` (se diverso da «calcolo completo»), `use_two_pass`, `pass1/pass2_*_timeout_min`, `prefer_repair_mode`,
  `gran_slot_diagnostico`: **non implementati** nel motore. Dalla T-50 non sono più ignorati in silenzio: compaiono in
  `diagnostics.impostazioni_non_applicate_v91` (`mode` sempre se diverso da «calcolo completo»; le altre chiavi, non a video,
  solo se diverse dal valore predefinito del programma) e il notebook li stampa («Impostazione NON applicata dal motore»).
  La pagina «Regole e presidi» mostra ancora il selettore «Tipo di calcolo»: va tolto o marcato come non attivo
  nell'interfaccia (PR #9, vedi TASKS T-49).
  `tempo_max_a_min`/`tempo_max_b_min` → `tempo_max_a_s`/`tempo_max_b_s`, `n_workers` → letti.
* Nuovi (v91, facoltativi, nessuna interfaccia): `solver_strategy.obiettivo` = `gerarchico` (predefinito) | `pesato`
  (motore precedente); `solver_strategy.tolleranza_fabbisogno` (default 0); `config.peso_continuita_reparto_v91` (default 6).

## Dati inviati dal programma e usati dal motore

`money_time` (nuovo in Fase 8: fasce ≥ 80% del picco ingressi del giorno, stessa regola della Produttività; se
manca, il motore la ricalcola dalla curva), `presidio`/`presidio_min_fasce`, `dipendenti` (contratti, giorni, reparti,
cassa, chiavi, fissi A/B/C, weekend, indisponibilità giornaliere e orarie, ore fuori PV), `turni_esistenti`,
`turni_manual_locked/preferred`, `rotazioni_v62` (storico 8 settimane), `domenica_precedente`, `calendar_v63`.
