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

### Condizioni di prova

- v91: motore sha256[:16] `e568e547d3723366`, worker 2, seed predefinito CP-SAT, core [0, 1], CPU Intel(R) Xeon(R) Processor @ 2.30GHz, Python 3.13.18, OR-Tools 9.15.6755
- Scenari (sha256[:16]): org07 `bbd9617278339399`, org07_cassa_insufficiente `75afe7e51ccdfeaa`, org10 `de8da62cf2ede546`, org10_blocco_incoerente `8caecd2073a5fec2`, org15 `dc635025f40f2353`, org25 `d1ad874228a433af`, org40 `544be587a9f0cea2`
