# Benchmark Fase 8 — motore originale contro motore v91

Tutte le prove sono state eseguite in **sandbox Linux** (non su Google Colab reale) su **dati sintetici** generati da
`desktop/tests/bench/genera_scenari.py` (nessun dato reale). Ogni orario prodotto è stato riletto da due controlli esterni
al motore: il **verificatore indipendente** (`bench_motore.py evaluate`) e il **controllo del programma** usato prima della
pubblicazione (`app/week-audit83.js`, tramite `audit_programma.js`). Rigenerare: vedi «Come ripetere» in fondo.

> **Versione misurata: motore `6688163`** (prima della T-50). Dopo la T-50 (`v91.1_PILOTA`) la soluzione A sugli stessi
> scenari ha lo stesso modello; la soluzione B no (straordinario a passi di 30' invece di 15'). Non rieseguito, per scelta:
> la prossima misura è la prova pilota su Colab reale (`docs/PILOTA_FORLI.md`). Il verificatore ora è
> `desktop/solver/pilota/verifica_orario_v91.py` (stessi risultati sui 16 orari salvati).

## Condizioni

| | Motore originale | Motore v91 |
|---|---|---|
| Codice | commit `85b3a36` (base della Fase 8), sha256[:16] `fbb99c0b21b57c8d` | commit `6688163`, sha256[:16] `e568e547d3723366` |
| Tempo massimo | org07/org10 120 s, org15 180 s, org25 240 s, org40 300 s, varianti diagnostiche 60 s; stesso valore per A e per B | idem |
| CPU | Intel Xeon @ 2,30 GHz; ogni prova vincolata a **2 core** con `taskset` (come Colab gratuito, 2 vCPU); al massimo 2 prove alla volta su core diversi, mai i due motori sugli stessi core | idem |
| Worker CP-SAT | 2 | 2 |
| Seed | predefinito CP-SAT; org15 A ripetuto con seed 7 e 13 per entrambi | idem |
| Software | Python 3.13, OR-Tools 9.15.6755 (stessa versione del notebook) | idem |
| Soluzione B | calcolata da sola (il motore originale non usa la A) | **parte dalla A dello stesso motore** (`--warm-from`, la A salvata della stessa serie): suggerimento, non vincolo |

Gli scenari (sha256[:16]) sono identici per i due motori: org07 `bbd9617278339399`, org10 `de8da62cf2ede546`,
org15 `dc635025f40f2353`, org25 `d1ad874228a433af`, org40 `544be587a9f0cea2`, org07_cassa_insufficiente `75afe7e51ccdfeaa`,
org10_blocco_incoerente `8caecd2073a5fec2`. Contengono contratti misti (16–40 h), turni fissi A/B/C, ferie, malattia,
permessi a ore, indisponibilità orarie e giornaliere, formazione fuori PV, chiusura straordinaria (GIO in org10/org25),
picchi di sabato con minimo +1, turno bloccato, storico rotazioni di 8 settimane, domenica precedente.

**Definizioni.** *Prima proposta*: primo orario restituito da CP-SAT in qualunque fase (anche con mancanze).
*Prima completa*: primo orario del modello con tutti i vincoli richiesti, confermato dal verificatore (0 violazioni,
minimi di negozio e di reparto in ogni fascia). Nel modello completo ogni soluzione rispetta tutti i vincoli, quindi la
prima soluzione di quel modello è già completa. *Ore-persona mancanti*: se servono 3 persone e ce n'è 1 per un'ora,
1 h di fascia scoperta e 2 ore-persona mancanti. «Non trovato entro il tempo» non significa impossibile.

### Esito e tempi

| Scenario | Sol. | Motore | Esito | Modo | Orario completo | 1ª proposta s | 1ª completa s | Totale s | A+B s |
|---|---|---|---|---|---|---|---|---|---|
| org07 | A | base | PARTIAL | A_CON_MANCANZE | no | 100.4 | non trovato entro il tempo | 120.8 | — |
| org07 | A | v91 | FEASIBLE | A_COMPLETA | sì | 20.8 | 20.8 | 120.8 | — |
| org07 | B | base | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 33.8 | 33.8 | 120.7 | 241.6 |
| org07 | B | v91 | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 3.4 | 3.4 | 120.8 | 241.6 |
| org07_cassa_insufficiente | A | base | PARTIAL | A_CON_MANCANZE | no | 5.1 | non trovato entro il tempo | 14.4 | — |
| org07_cassa_insufficiente | A | v91 | PARTIAL | A_CON_MANCANZE | no | 3.9 | non trovato entro il tempo | 60.9 | — |
| org10 | A | base | FEASIBLE | A_COMPLETA | sì | 6.4 | 6.4 | 97.2 | — |
| org10 | A | v91 | FEASIBLE | A_COMPLETA | sì | 4.4 | 4.4 | 121.2 | — |
| org10 | B | base | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 6.8 | 6.8 | 121.1 | 218.2 |
| org10 | B | v91 | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 3.9 | 3.9 | 121.1 | 242.3 |
| org10_blocco_incoerente | A | base | PARTIAL | A_CON_MANCANZE | no | 5.5 | non trovato entro il tempo | 14.5 | — |
| org10_blocco_incoerente | A | v91 | PARTIAL | A_CON_MANCANZE | no | 4.8 | non trovato entro il tempo | 61.1 | — |
| org15 | A | base | PARTIAL | A_CON_MANCANZE | no | 152.4 | non trovato entro il tempo | 181.5 | — |
| org15 | A | v91 | PARTIAL | A_CON_MANCANZE | no | 70.6 | non trovato entro il tempo | 167.8 | — |
| org15 | B | base | PARTIAL | B_STRAORDINARIO_EQUO | no | 121.2 | non trovato entro il tempo | 181.4 | 362.9 |
| org15 | B | v91 | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 25.6 | 25.6 | 181.8 | 349.5 |
| org25 | A | base | PARTIAL | A_COMPLETA | no | 33.7 | non trovato entro il tempo | 194.5 | — |
| org25 | A | v91 | FEASIBLE | A_COMPLETA | sì | 13.4 | 13.4 | 242.8 | — |
| org25 | B | base | PARTIAL | B_STRAORDINARIO_EQUO | no | 231.9 | non trovato entro il tempo | 242.6 | 437.0 |
| org25 | B | v91 | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 10.3 | 10.3 | 242.8 | 485.6 |
| org40 | A | base | PARTIAL | A_COMPLETA | no | 211.4 | non trovato entro il tempo | 244.5 | — |
| org40 | A | v91 | FEASIBLE | A_COMPLETA | sì | 30.6 | 30.6 | 305.1 | — |
| org40 | B | base | UNKNOWN | B_STRAORDINARIO_EQUO | no | — | non trovato entro il tempo | 304.3 | 548.8 |
| org40 | B | v91 | FEASIBLE | B_STRAORDINARIO_EQUO | sì | 19.7 | 19.7 | 305.0 | 610.1 |

### Coperture (verificatore indipendente)

| Scenario | Sol. | Motore | Minimo negozio % | Fasce scoperte h | Ore-persona mancanti (minimo) | Reparti % | Ore-persona mancanti per reparto | Cassa % | Fabbisogno % | Ore-persona mancanti (fabbisogno) | Money Time % | Ore-persona mancanti (Money Time) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| org07 | A | base | 90.13 | 7.50 | 8.00 | 75.66 | CASSA 18.5 | 75.66 | 85.75 | 28.50 | 80.69 | 19.50 |
| org07 | A | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 89.00 | 22.00 | 82.67 | 17.50 |
| org07 | B | base | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 92.00 | 16.00 | 88.37 | 11.75 |
| org07 | B | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 93.88 | 12.25 | 89.85 | 10.25 |
| org07_cassa_insufficiente | A | base | 89.47 | 8.00 | 9.50 | 79.61 | CASSA 15.5 | 79.61 | 84.12 | 31.75 | 79.21 | 21.00 |
| org07_cassa_insufficiente | A | v91 | 99.34 | 0.50 | 0.50 | 83.55 | CASSA 12.5 | 83.55 | 89.75 | 20.50 | 86.14 | 14.00 |
| org10 | A | base | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 78.47 | 63.50 | 81.00 | 28.50 |
| org10 | A | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 78.39 | 63.75 | 85.67 | 21.50 |
| org10 | B | base | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 82.37 | 52.00 | 81.67 | 27.50 |
| org10 | B | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 83.73 | 48.00 | 90.50 | 14.25 |
| org10_blocco_incoerente | A | base | 86.92 | 8.50 | 11.50 | 75.77 | CASSA 15.75 | 75.77 | 65.68 | 101.25 | 58.17 | 62.75 |
| org10_blocco_incoerente | A | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 78.39 | 63.75 | 85.83 | 21.25 |
| org15 | A | base | 88.82 | 8.50 | 16.50 | 75.00 | ABBIGLIAMENTO 18.25, ATTREZZI 18.5, CALZATURE 9.75, CASSA 29.5 | 61.18 | 69.20 | 128.75 | 61.47 | 79.75 |
| org15 | A | v91 | 97.70 | 1.75 | 2.50 | 83.96 | ABBIGLIAMENTO 16.75, ATTREZZI 6.0, CALZATURE 8.75, CASSA 17.25 | 77.30 | 86.54 | 56.25 | 83.45 | 34.25 |
| org15 | B | base | 100.00 | 0.00 | 0.00 | 98.52 | ABBIGLIAMENTO 4.5 | 100.00 | 86.00 | 58.50 | 77.42 | 46.75 |
| org15 | B | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 90.55 | 39.50 | 88.65 | 23.50 |
| org25 | A | base | 100.00 | 0.00 | 0.00 | 98.28 | ABBIGLIAMENTO 1.5, CALZATURE 3.25, CASSA 1.25 | 98.08 | 78.50 | 136.75 | 70.25 | 95.50 |
| org25 | A | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 84.43 | 99.00 | 83.41 | 53.25 |
| org25 | B | base | 99.62 | 0.25 | 0.25 | 95.62 | ABBIGLIAMENTO 8.25, ATTREZZI 1.75, CALZATURE 1.75, CASSA 3.5 | 94.62 | 78.26 | 138.25 | 69.78 | 97.00 |
| org25 | B | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 89.31 | 68.00 | 89.41 | 34.00 |
| org40 | A | base | 99.67 | 0.25 | 0.25 | 98.19 | ABBIGLIAMENTO 1.25, BAMBINO 2.5, CASSA 5.25 | 93.42 | 85.06 | 153.25 | 77.51 | 114.00 |
| org40 | A | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 93.57 | 66.00 | 93.15 | 34.75 |
| org40 | B | base | 0.00 | 76.00 | 612.00 | 0.00 | ABBIGLIAMENTO 76.0, ATTREZZI 76.0, BAMBINO 76.0, CALZATURE 76.0, CASSA 152.0, MAGAZZINO 27.0, TECNICO 76.0 | 0.00 | 0.00 | 1026.00 | 0.00 | 507.00 |
| org40 | B | v91 | 100.00 | 0.00 | 0.00 | 100.00 | 0 | 100.00 | 96.13 | 39.75 | 95.27 | 24.00 |

### Ore, straordinari, qualità dei turni, controlli

| Scenario | Sol. | Motore | Ore esatte % | Entro tetto % | Ore mancanti h | Straord. h | Oltre tetto h | Spezzati (pausa ≥2h) | Giorni in 2 parti | Riposi non consecutivi (persone) | Cambi reparto | σ chiusure | σ aperture | σ weekend cum. | Violazioni (verificatore) | Errori controllo programma |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| org07 | A | base | 85.7 | 85.7 | 2.00 | 0.00 | 0.00 | 3 | 17 | 5 | 0 | 0.238 | 0.330 | 0.141 | 0 | CASSA_MINIMA 74, CHIAVI_CHIUSURA 3, ORE_CONTRATTUALI 1, PRESIDIO_MINIMO 30 |
| org07 | A | v91 | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 4 | 19 | 5 | 8 | 0.324 | 0.274 | 0.142 | 0 | 0 |
| org07 | B | base | 28.6 | 100.0 | 0.00 | 8.25 | 0.00 | 6 | 19 | 4 | 11 | 0.337 | 0.321 | 0.140 | 0 | 0 |
| org07 | B | v91 | 28.6 | 100.0 | 0.00 | 8.75 | 0.00 | 5 | 19 | 7 | 11 | 0.395 | 0.345 | 0.154 | 0 | 0 |
| org07_cassa_insufficiente | A | base | 85.7 | 85.7 | 1.00 | 0.00 | 0.00 | 4 | 17 | 5 | 0 | 0.205 | 0.328 | 0.141 | 0 | CASSA_MINIMA 62, CHIAVI_CHIUSURA 5, ORE_CONTRATTUALI 1, PRESIDIO_MINIMO 32 |
| org07_cassa_insufficiente | A | v91 | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 7 | 16 | 5 | 0 | 0.331 | 0.312 | 0.142 | 0 | CASSA_MINIMA 50, CHIAVI_APERTURA 1, CHIAVI_CHIUSURA 1, PRESIDIO_MINIMO 2 |
| org10 | A | base | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 9 | 21 | 4 | 6 | 0.351 | 0.221 | 0.096 | 0 | 0 |
| org10 | A | v91 | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 7 | 20 | 5 | 11 | 0.293 | 0.248 | 0.096 | 0 | 0 |
| org10 | B | base | 30.0 | 100.0 | 0.00 | 12.00 | 0.00 | 5 | 23 | 5 | 9 | 0.358 | 0.159 | 0.096 | 0 | 0 |
| org10 | B | v91 | 30.0 | 100.0 | 0.00 | 14.00 | 0.00 | 9 | 22 | 5 | 7 | 0.327 | 0.294 | 0.096 | 0 | 0 |
| org10_blocco_incoerente | A | base | 50.0 | 50.0 | 36.00 | 0.00 | 0.00 | 4 | 13 | 5 | 0 | 0.191 | 0.322 | 0.097 | 0 | CASSA_MINIMA 63, CHIAVI_APERTURA 1, CHIAVI_CHIUSURA 3, ORE_CONTRATTUALI 5, PRESIDIO_MINIMO 34 |
| org10_blocco_incoerente | A | v91 | 90.0 | 90.0 | 0.50 | 0.00 | 0.00 | 5 | 21 | 5 | 13 | 0.255 | 0.271 | 0.091 | 0 | ORE_CONTRATTUALI 1 |
| org15 | A | base | 50.0 | 50.0 | 71.50 | 0.00 | 0.00 | 5 | 21 | 10 | 0 | 0.329 | 0.206 | 0.103 | 0 | CASSA_MINIMA 118, CHIAVI_APERTURA 3, CHIAVI_CHIUSURA 1, ORE_CONTRATTUALI 7, PRESIDIO_MINIMO 34, REPARTO_MINIMO 186 |
| org15 | A | v91 | 92.9 | 92.9 | 1.75 | 0.00 | 0.00 | 6 | 31 | 10 | 34 | 0.315 | 0.329 | 0.106 | 0 | CASSA_MINIMA 69, ORE_CONTRATTUALI 1, PRESIDIO_MINIMO 7, REPARTO_MINIMO 126 |
| org15 | B | base | 42.9 | 100.0 | 0.00 | 14.75 | 0.00 | 12 | 35 | 11 | 19 | 0.280 | 0.303 | 0.116 | 0 | REPARTO_MINIMO 18 |
| org15 | B | v91 | 28.6 | 100.0 | 0.00 | 20.00 | 0.00 | 14 | 37 | 10 | 12 | 0.336 | 0.356 | 0.105 | 0 | 0 |
| org25 | A | base | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 16 | 47 | 10 | 60 | 0.304 | 0.353 | 0.100 | 0 | CASSA_MINIMA 5, REPARTO_MINIMO 19 |
| org25 | A | v91 | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 17 | 52 | 10 | 54 | 0.342 | 0.321 | 0.104 | 0 | 0 |
| org25 | B | base | 60.9 | 100.0 | 0.00 | 15.00 | 0.00 | 17 | 47 | 7 | 116 | 0.294 | 0.317 | 0.101 | 0 | CASSA_MINIMA 14, PRESIDIO_MINIMO 1, REPARTO_MINIMO 47 |
| org25 | B | v91 | 34.8 | 100.0 | 0.00 | 30.00 | 0.00 | 16 | 56 | 8 | 43 | 0.296 | 0.335 | 0.106 | 0 | 0 |
| org40 | A | base | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 31 | 89 | 28 | 216 | 0.289 | 0.323 | 0.113 | 0 | CASSA_MINIMA 20, PRESIDIO_MINIMO 1, REPARTO_MINIMO 15 |
| org40 | A | v91 | 100.0 | 100.0 | 0.00 | 0.00 | 0.00 | 31 | 95 | 29 | 70 | 0.307 | 0.325 | 0.110 | 0 | 0 |
| org40 | B | base | 0.0 | 0.0 | 987.00 | 0.00 | 0.00 | 0 | 0 | 0 | 0 | 0.000 | 0.000 | 0.000 | 0 | CASSA_MINIMA 304, CHIAVI_APERTURA 7, CHIAVI_CHIUSURA 7, ORE_CONTRATTUALI 37, PRESIDIO_MINIMO 304, REPARTO_MINIMO 1628 |
| org40 | B | v91 | 48.6 | 100.0 | 0.00 | 28.50 | 0.00 | 32 | 101 | 29 | 74 | 0.334 | 0.371 | 0.110 | 0 | 0 |

### Soluzione B rispetto ad A (stesso motore)

| Scenario | Motore | Straordinario B h | Ore-persona fabbisogno coperte in più | di cui Money Time | Ore-persona minimo recuperate | Tempo B s | A+B s |
|---|---|---|---|---|---|---|---|
| org07 | base | 8.25 | 12.50 | 7.75 | 8.00 | 120.7 | 241.6 |
| org07 | v91 | 8.75 | 9.75 | 7.25 | 0 | 120.8 | 241.6 |
| org10 | base | 12.00 | 11.50 | 1.00 | 0 | 121.1 | 218.2 |
| org10 | v91 | 14.00 | 15.75 | 7.25 | 0 | 121.1 | 242.3 |
| org15 | base | 14.75 | 70.25 | 33.00 | 16.50 | 181.4 | 362.9 |
| org15 | v91 | 20.00 | 16.75 | 10.75 | 2.50 | 181.8 | 349.5 |
| org25 | base | 15.00 | -1.50 | -1.50 | -0.25 | 242.6 | 437.0 |
| org25 | v91 | 30.00 | 31.00 | 19.25 | 0 | 242.8 | 485.6 |
| org40 | base | 0.00 | -872.75 | -393.00 | -611.75 | 304.3 | 548.8 |
| org40 | v91 | 28.50 | 26.25 | 10.75 | 0 | 305.0 | 610.1 |


## Concordanza tra i due controlli esterni

Per ogni orario il verificatore indipendente e il controllo del programma danno lo stesso quadro. Esempi controllati uno a uno
(il programma conta fasce di 15', il verificatore ore-persona: 1 ora-persona = 4 fasce con 1 persona mancante):

| Orario | Verificatore | Controllo del programma |
|---|---|---|
| org15 A originale | minimo: 8,5 h di fasce scoperte (= 34 fasce); reparti escluso cassa 46,5 ore-persona (= 186); cassa 29,5 (= 118); 7 persone sotto contratto | PRESIDIO_MINIMO 34, REPARTO_MINIMO 186, CASSA_MINIMA 118, ORE_CONTRATTUALI 7 |
| org15 A v91 (con mancanze) | minimo 1,75 h (= 7 fasce); reparti escluso cassa 31,5 ore-persona (= 126); cassa 17,25 (= 69); 1 persona sotto contratto | PRESIDIO_MINIMO 7, REPARTO_MINIMO 126, CASSA_MINIMA 69, ORE_CONTRATTUALI 1 |
| org07 cassa insufficiente v91 | minimo 0,5 h (= 2 fasce); cassa 12,5 ore-persona (= 50) | PRESIDIO_MINIMO 2, CASSA_MINIMA 50 (+ 2 chiavi, che il verificatore conta a parte) |
| tutti gli orari completi v91 | 0 violazioni | 0 errori |

Nessuna violazione di assenze, indisponibilità, giorni di chiusura, riposi, durata turni o pause in **nessun** orario dei
due motori, nemmeno in quelli con mancanze (il verificatore le controlla tutte).

**Caso da segnalare (motore originale).** org25 A e org40 A sono dichiarati «A_COMPLETA» dal motore originale ma il suo
stesso ricontrollo li marca PARTIAL e i due controlli esterni trovano fasce di reparto/cassa scoperte (org25: CASSA_MINIMA 5,
REPARTO_MINIMO 19; org40: CASSA_MINIMA 20, PRESIDIO_MINIMO 1, REPARTO_MINIMO 15). La causa più probabile è BUG-014
(fasce di reparto troncate a due nell'output: il modello le copriva, il file che arriva al programma no). Non è dimostrato
caso per caso.

## org15 A — che cosa è stato misurato davvero

* Prima serie (motore v91 intermedio, prima delle modifiche D-35 e della ripartenza): orario completo con prima soluzione a
  **135,3 s** su 180. Dal log delle chiamate CP-SAT: la prima chiamata era il modello completo (OPTIMAL sul livello 1 in 134,3 s),
  quindi 135,3 s è **la prima proposta ed era già completa**. Ripetuta con altri seed sullo stesso motore: completa con seed 7
  (137,1 s), **non trovata** con seed predefinito (ripetizione) e seed 13, né con 360 s. Era quindi un risultato fortunato,
  non stabile.
* Che cosa mancava nell'orario originale (seed predefinito, 180 s): minimo di negozio scoperto per 8,5 h di fasce
  (16,5 ore-persona); reparti ABBIGLIAMENTO 18,25, ATTREZZI 18,5, CALZATURE 9,75, CASSA 29,5 ore-persona; 7 dipendenti su 14
  sotto contratto per 71,5 h in totale.
* Motore v91 definitivo, 180 s, tre seed: completo 1 volta su 3 (seed 7, prima proposta completa a 62,6 s); negli altri due
  orario con mancanze con minimo di negozio 94,1–97,7%. Motore originale, stessi seed: completo 0 volte su 3, minimo 75,0–88,8%.
* Con **900 s** (1 prova per motore, core separati): v91 **completo** (minimo 100%, reparti 100%, fabbisogno 85,8%, Money Time
  83,3%). Percorso: nessuna soluzione completa entro il 35% (315 s), orario con mancanze (prima proposta a 322 s), poi
  ricerca completa ripartendo da esso: livello 1 chiuso in 63 s, quindi prima soluzione completa **entro circa 603 s**
  (l'istante esatto dentro quella chiamata non è misurato). Originale: prima soluzione del modello completo a 522 s, ma i
  controlli esterni trovano reparti al 99,26% (non completo).
* Lo scenario a 15 persone è più vincolato di quelli a 25 e 40 (stessi tipi di regole, meno margine sulla cassa e sui reparti):
  la difficoltà dipende dal margine tra persone abilitate e minimi richiesti, non solo dal numero di persone.

## Soluzione B: che cosa si ottiene

Nel v91 ogni ora di straordinario recupera circa un'ora-persona di copertura commerciale (0,9–1,1):

| Scenario | Straordinario B | Copertura del fabbisogno recuperata | di cui Money Time | Valutazione |
|---|---|---|---|---|
| org07 | 8,75 h | +9,75 ore-persona | +7,25 | conviene se le ore sono a budget |
| org10 | 14,0 h | +15,75 | +7,25 | conviene se le ore sono a budget |
| org15 | 20,0 h | +16,75, e porta l'orario da «con mancanze» a **completo** (minimo +2,5 ore-persona, reparti 84% → 100%) | +10,75 | **conviene**: è l'unico orario completo entro 180 s |
| org25 | 30,0 h | +31,0 | +19,25 | conviene se le ore sono a budget |
| org40 | 28,5 h | +26,25 | +10,75 | rapporto più basso (0,92): valutare il costo |

Nel motore originale la B era inaffidabile: org25 B peggiore della A (−1,5 ore-persona con 15 h di straordinario),
org40 B **senza alcun orario** in 300 s. Lo straordinario del v91 è sempre entro il tetto (0 h oltre il tetto in tutte le prove).
Tempo: la B usa di nuovo tutto il tempo impostato; il direttore aspetta A+B (es. org40: 610 s).

## Risposte

**Per quali dimensioni il v91 è migliore, equivalente o peggiore** (sandbox, dati sintetici, stessi input e tempi):

| Negozio | Esito A | Qualità | Giudizio |
|---|---|---|---|
| 7 persone | v91 completo (originale con mancanze) | fabbisogno 89,0% contro 85,8%; cassa 100% contro 75,7% | **migliore** |
| 10 persone | entrambi completi | fabbisogno pari (78,4% / 78,5%); Money Time 85,7% contro 81,0%; prima proposta 4,4 s contro 6,4 s; cambi reparto 11 contro 6 (coperture di cassa) | **equivalente o leggermente migliore**; più cambi reparto |
| 15 persone | nessuno dei due affidabile a 180 s; con mancanze il v91 copre molto di più; a 900 s v91 completo | minimo 94–98% contro 75–89% a 180 s | **migliore**, ma serve più tempo |
| 25 persone | v91 completo; originale con fasce di reparto scoperte | fabbisogno 84,4% contro 78,5%; Money Time 83,4% contro 70,3% | **migliore** |
| 40 persone | v91 completo; originale con scoperture; B originale senza orario | fabbisogno 93,6% contro 85,1%; Money Time 93,2% contro 77,5%; cambi reparto 70 contro 216 | **migliore** |
| Casi impossibili (cassa insufficiente, turno bloccato incoerente) | entrambi con mancanze; solo v91 spiega il motivo | v91: minimo 99,3–100% contro 86,9–89,5% | **migliore** |

Peggioramenti misurati da tenere d'occhio: più cambi di reparto su org10 (11 contro 6) e org07 (8 contro 0, ma l'originale
non copriva la cassa); spezzati simili o leggermente superiori (org40 31/31, org25 17/16, org10 7/9).

**Quando fermarsi ad A e quando calcolare B.** Fermarsi ad A quando è completa e le fasce Money Time sono coperte oltre
l'85–90%. Calcolare B quando A è «con mancanze» (B può chiuderle: org15) o quando il Money Time resta scoperto e ci sono ore
di straordinario a budget: ogni ora rende circa un'ora-persona di copertura. Non calcolarla se lo straordinario non è a budget.

**Tempo da impostare (misurato in sandbox su 2 core; Colab reale non provato).**

| Persone | Misurato | Suggerimento |
|---|---|---|
| 7–10 | prima soluzione completa entro 21 s su 120 s | 2–5 minuti |
| 15 | 180 s: completo 1 volta su 3; 360 s: 1 su 2; 900 s: completo (1 prova) | **15 minuti**; non garantito: se esce «con mancanze», leggere il motivo e rilanciare con 25 minuti (valore predefinito del programma) |
| 25 | prima completa a 13 s su 240 s | 5 minuti |
| 40 | prima completa a 31 s su 300 s | 5–10 minuti |

Il programma propone già 25 minuti per A e 12 per B: sono sufficienti in tutti i casi misurati, a costo di attesa.

**Pronto per un pilota su una settimana futura di un negozio reale?** Sì, **in affiancamento**: calcolare la settimana con il
v91 su Colab, importarla, passarla da «Verifica e pubblica» e confrontarla con l'orario fatto a mano, senza pubblicarla
automaticamente. Non ancora come sostituto. Cosa blocca il rilascio:
1. nessuna prova su **Colab reale** (tempi e memoria su vCPU vere) — T-51/T-08;
2. nessuna prova su **dati reali** di un negozio (solo sintetici);
3. casi stretti come org15 richiedono 15–25 minuti per l'orario completo;
4. regole della pagina non lette dal motore da decidere (`min_riposi_ft/pt`, `stabilita_turni`, peso `fallback_reparto`) — T-50;
5. le PR precedenti (#1…#8) e la PR #9 non sono ancora unite.

## Come ripetere

```bash
python desktop/tests/bench/genera_scenari.py /tmp/scenari
python desktop/tests/bench/esegui_benchmark.py <motore.py> <etichetta> /tmp/scenari /tmp/ris   # [--seed N] [--primo-core 2]
python desktop/tests/bench/report_fase8.py /tmp/scenari /tmp/ris_base base /tmp/ris_v91 v91 > tabelle.md
```
Le metriche delle prove riportate sono in `desktop/tests/bench/risultati_fase8/` (gli orari completi non sono salvati nel repository).
