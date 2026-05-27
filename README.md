# Gestione Orari PV - Desktop v0.10

Versione desktop con salvataggio persistente, gestione settimane e icona desktop.

## Logica corretta

1. Apri il programma.
2. Scegli o crea una cartella di salvataggio.
3. Compili DB, dipendenti, calendario, regole e reparti.
4. Crei la settimana orari.
5. Premi **Salva orari**.
6. Il programma salva:
   - DB Master
   - regole
   - calendario
   - dipendenti
   - file della settimana
   - archivio settimane
   - backup
7. Alla riapertura carica da solo l'ultima settimana salvata.
8. Con **Nuova settimana** mantiene DB e regole e svuota solo gli orari.
9. Con **Copia settimana** ricopia gli orari su una nuova data.

## Icona desktop

La versione v0.10 crea/aggiorna automaticamente il collegamento sul desktop:

**Gestione Orari PV**

È presente anche il pulsante **Icona desktop** per ricrearlo manualmente.

## File prodotti da GitHub Actions

Scaricare prima il portable:

- `Gestione_Orari_PV_Portable_0.10.0.exe`

Oppure usare l'installer:

- `Gestione_Orari_PV_Setup_0.10.0.exe`

L'installer crea anche collegamento desktop e menu Start.
