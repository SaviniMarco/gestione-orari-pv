# Gestione Orari PV v0.15

Versione desktop con logica da programma vero:

- Menu **File** stile Excel.
- Archivio unico `.pvdb`.
- Salvataggio unico: DB + dipendenti + calendario + regole + settimana aperta.
- Auto-caricamento dell’ultima settimana alla riapertura.
- Nuova settimana mantenendo DB/regole.
- Copia settimana su nuova data.
- Apri settimana salvata con tabella, non numeri manuali.
- Rinomina, duplica, elimina ed esporta settimane.
- Backup manuale e ripristino backup.
- Autosave ogni 60 secondi.
- Esporta file Solver/Colab.
- Esporta PDF della schermata corrente.
- Setup con icona Desktop e cartella dati in Documenti.

## File principali

- `Gestione_Orari_PV_Setup_0.15.0.exe`: installer consigliato.
- `Gestione_Orari_PV_Portable_0.15.0.exe`: piano B senza installazione.

## Cartella dati predefinita

`Documenti/Gestione_Orari_PV`

Il file principale sarà:

`Documenti/Gestione_Orari_PV/archivio_orari.pvdb`

Non cancellare questa cartella se vuoi mantenere DB, settimane, storico e backup.


NOVITÀ v0.15
- File > Importa vecchi file JSON: importa master_*.json, db_master.json, orario_*.json, gestione_orari_store.json e vecchi .pvdb.
- File > Importa cartella vecchi salvataggi: importa tutti i salvataggi vecchi trovati in una cartella.
