# Migrazione dalla v0.15 (Electron, `.pvdb`) alla linea Desktop

**Verificato con test automatico** (`desktop/tests/test_migration015.js`, archivio sintetico `tests/fixtures/archivio_v015_sintetico.pvdb`).
Non è stato verificato su archivi reali: fare sempre prima un backup.

## Procedura
1. Nella v0.15: *File › Backup* (copia di sicurezza del `.pvdb`). Chiudere la v0.15.
2. Installare e aprire Gestione Orari PV Desktop.
3. *File e strumenti › Apri dati JSON* e selezionare `Documenti/Gestione_Orari_PV/archivio_orari.pvdb`.
4. Il programma salva una copia di sicurezza del database attuale, poi importa.

## Cosa viene importato
| Dato v0.15 | Destinazione Desktop |
|---|---|
| `master` (dipendenti, contratti, calendario/ferie, reparti, regole, produttività) | stato principale |
| Settimana `last_week_start` (o la più recente) | settimana aperta |
| Altre settimane in `weeks` | archivio settimane (`week_archive`) |
| Stato settimana (validata/pubblicata) | **riportato a "bozza"**; l'originale resta in `stato_originale_v015` |

Gli stati definitivi non vengono importati come tali perché la linea Desktop richiede che validazione e pubblicazione
passino dal controllo bloccante lato server (`approval83.js`): le settimane vanno ricontrollate con le regole attuali.

## Limiti noti
- I file singoli `orario_*.json` / `master_*.json` della v0.15 si importano già (stato completo con `entries` e `turni_db`).
- Il campo `fte` dei dipendenti v0.15 contiene ore settimanali, come nella linea Desktop: nessuna conversione necessaria.
