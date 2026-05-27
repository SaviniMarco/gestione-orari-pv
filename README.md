# Gestione Orari PV

Programma desktop Windows per gestione orari PV.

Questa versione è pensata per essere costruita da GitHub Actions, quindi sul PC aziendale non serve installare Node.js.

## Cosa crea GitHub

- `Gestione_Orari_PV_Portable_0.6.0.exe` = parte con doppio click, senza installazione.
- `Gestione_Orari_PV_Setup_0.6.0.exe` = installer normale Windows.

## Dove salva i dati

Il programma crea automaticamente questa cartella:

```text
Documenti/Gestione_Orari_PV/
```

Dentro salva:

```text
data/gestione_orari_store.json
backup/
export/
logs/
```

## Modalità consigliata per PC aziendale

Usare prima la versione Portable.

Se Windows aziendale blocca l'eseguibile, serve autorizzazione IT o firma digitale.
