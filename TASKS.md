# TASKS.md — Attività e prenotazioni

Prima di iniziare: verificare qui e nelle PR aperte che l'attività non sia già in carico all'altro agente (vedi `AGENTS.md`).
Owner: `Claude` · `Codex` · `—` (libera). Stato: Da fare · In corso · In revisione (PR aperta) · Fatto (unito).

| ID | Attività | Owner | Stato | Branch / PR |
|---|---|---|---|---|
| T-01 | Fase 1: linea unica, dock avvisi, CI test (A1–A3) | Claude | In revisione | `claude/fase1-consolidamento` · PR #3 |
| T-02 | Fase 2: calcoli, numeri, FTE, versioni, setup, server (B1, B2, B4–B7, C1, C2, C4, C5, C7) | Claude | In revisione | `claude/fase2-calcoli-dati` · PR #4 |
| T-03 | Fase 4: tre concept grafici navigabili + valutazione | Claude | In revisione | `claude/concept-ui` · PR #5 |
| T-04 | Fase 5: nuova interfaccia (concept scelto), Home, design system, C3 | Claude | In revisione | `claude/nuova-interfaccia` · PR #6 |
| T-05 | B3: estrazione progressiva di `v63BuildMaster` / `_v62PrepareExportData` in un modulo con test | — | Da fare | — |
| T-06 | B3: griglia settimanale in modulo dedicato (sostituisce le patch v65/v68 sulla griglia) | — | Da fare | — |
| T-07 | Collaudo su PC Windows reale: setup, aggiornamento da 88.1 (canale ZIP e Inno), Edge, SmartScreen | Marco | Da fare | — |
| T-08 | Collaudo su Colab reale con l'input generato dalla 89 | Marco | Da fare | — |
| T-09 | Test con CPU rallentata e misure prestazioni sulle schermate principali | Claude | Parziale: misure prima/dopo Fase 5 (CPU ×1 e ×4) in `TEST_REPORT.md`; manca un test automatico con soglie | `claude/nuova-interfaccia` |
| T-11 | Griglia settimanale: vista giorno con presidio pianificato/teorico (da concept B), modifica rapida «9-13 15-20», colonna nomi con ore/Δ | — | Da fare | — |
| T-12 | Rimuovere le attese fisse di 4,2 s dai test browser (non più necessarie dopo BUG-004) | — | Da fare | — |
| T-10 | Firma digitale del setup (riduce SmartScreen) | — | Da valutare | — |
