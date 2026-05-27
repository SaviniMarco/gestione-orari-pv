!macro customInstall
  ; Cartella archivio dati creata durante l'installazione, stile programma vero.
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\data"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\data\weeks"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\backup"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\export"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\export\json"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\export\pdf"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\solver"
  CreateDirectory "$DOCUMENTS\Gestione_Orari_PV\logs"
  FileOpen $0 "$DOCUMENTS\Gestione_Orari_PV\LEGGIMI_CARTELLA_ORARI.txt" w
  FileWrite $0 "Questa cartella contiene l'archivio, le settimane salvate, i backup e gli export di Gestione Orari PV.\r\n"
  FileWrite $0 "Il file principale e' archivio_orari.pvdb. Non cancellarlo se vuoi mantenere DB e storico.\r\n"
  FileWrite $0 "Usa il menu File del programma per aprire, salvare, fare backup o cambiare archivio.\r\n"
  FileClose $0
!macroend

!macro customUnInstall
  ; Non cancello volutamente Documenti\Gestione_Orari_PV.
  ; I dati dell'utente devono restare anche dopo la disinstallazione del programma.
!macroend
