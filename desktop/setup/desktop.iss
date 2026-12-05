; B4: unico canale ufficiale di installazione, aggiornamento e disinstallazione.
; AppVersion arriva da app/version.js (workflow: ISCC /DAppVersion=...). Valore di riserva solo per build locali.
#ifndef AppVersion
  #define AppVersion "0.0.0-locale"
#endif
[Setup]
AppId=GestioneOrariPVDesktop
AppName=Gestione Orari PV
AppVersion={#AppVersion}
AppVerName=Gestione Orari PV {#AppVersion}
VersionInfoVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\GestioneOrariPVDesktop
DisableDirPage=yes
DefaultGroupName=Gestione Orari PV
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=dist
OutputBaseFilename=Gestione-Orari-PV-Setup
SetupIconFile=..\icon.ico
UninstallDisplayIcon={app}\icon.ico
UninstallDisplayName=Gestione Orari PV
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
[Languages]
Name: "italian"; MessagesFile: "compiler:Languages\Italian.isl"
[InstallDelete]
; Aggiornamento: la cartella programma viene sostituita interamente (niente file di versioni precedenti).
Type: filesandordirs; Name: "{app}\app"
Type: filesandordirs; Name: "{app}\solver"
; Vecchio canale ZIP (88.x): programmi e collegamenti duplicati. I DATI in {localappdata}\GestioneOrariPV NON vengono toccati.
Type: filesandordirs; Name: "{localappdata}\Programs\GestioneOrariPV-versioni"
Type: files; Name: "{userdesktop}\Gestione Orari PV Desktop.lnk"
Type: files; Name: "{userprograms}\Gestione Orari PV\Disinstalla Gestione Orari PV.lnk"
Type: files; Name: "{userprograms}\Gestione Orari PV Desktop\Gestione Orari PV.lnk"
Type: dirifempty; Name: "{userprograms}\Gestione Orari PV Desktop"
[Registry]
; Voce di disinstallazione del vecchio canale ZIP (ora gestita da Inno con AppId GestioneOrariPVDesktop).
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Uninstall\GestioneOrariPV"; ValueType: none; Flags: deletekey dontcreatekey
[Files]
Source: "..\app\*"; DestDir: "{app}\app"; Flags: recursesubdirs ignoreversion
Source: "..\solver\*"; DestDir: "{app}\solver"; Flags: recursesubdirs ignoreversion
Source: "..\icon.ico"; DestDir: "{app}"
Source: "..\runtime_cache\node.exe"; DestDir: "{app}\runtime_cache"
[Icons]
Name: "{group}\Gestione Orari PV"; Filename: "{app}\runtime_cache\node.exe"; Parameters: "--no-warnings ""{app}\app\server.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Flags: runminimized
Name: "{group}\Modalità di emergenza (senza database)"; Filename: "{app}\app\index.html"; IconFilename: "{app}\icon.ico"
Name: "{group}\Disinstalla Gestione Orari PV"; Filename: "{uninstallexe}"
Name: "{userdesktop}\Gestione Orari PV"; Filename: "{app}\runtime_cache\node.exe"; Parameters: "--no-warnings ""{app}\app\server.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Flags: runminimized
[Run]
Filename: "{app}\runtime_cache\node.exe"; Parameters: "--no-warnings ""{app}\app\server.js"" --open"; WorkingDir: "{app}"; Description: "Avvia Gestione Orari PV"; Flags: nowait postinstall skipifsilent runminimized
[Code]
// Chiude un motore locale in esecuzione (qualsiasi versione) prima di sostituire o rimuovere i file.
// Prima chiede la chiusura ordinata (/api/shutdown, versioni >= 89); se non disponibile termina il processo
// verificato tramite /health (stesso PID). SQLite in WAL con synchronous=FULL resta integro.
procedure StopEngine();
var R: Integer; Ps: String;
begin
  Ps := '$ErrorActionPreference=''SilentlyContinue'';$f=Join-Path $env:LOCALAPPDATA ''GestioneOrariPV\server.json'';' +
        'if(Test-Path $f){$i=Get-Content $f -Raw|ConvertFrom-Json;$u=''http://127.0.0.1:''+$i.port;' +
        '$h=Invoke-RestMethod ($u+''/health'') -TimeoutSec 3;if($h.pid -eq $i.pid){' +
        'try{Invoke-RestMethod -Method Post -Uri ($u+''/api/shutdown'') -Headers @{''X-GOPV-Token''=$i.token} -Body ''{}'' -ContentType ''application/json'' -TimeoutSec 5|Out-Null;Start-Sleep -Seconds 2}catch{};' +
        'if(Get-Process -Id $i.pid){Stop-Process -Id $i.pid -Force;Start-Sleep -Seconds 1}}}';
  Exec('powershell.exe', '-NoProfile -ExecutionPolicy Bypass -Command "' + Ps + '"', '', SW_HIDE, ewWaitUntilTerminated, R);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopEngine();
  Result := '';
end;

// La normale disinstallazione conserva database e backup.
// La cancellazione dei dati richiede due conferme esplicite e non avviene mai in modalità silenziosa.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var Data: String;
begin
  if CurUninstallStep = usUninstall then StopEngine();
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent then
  begin
    Data := ExpandConstant('{localappdata}\GestioneOrariPV');
    if DirExists(Data) then
      if MsgBox('Il programma è stato rimosso. Database, orari, dipendenti e backup sono stati CONSERVATI in:' + #13#10 + Data + #13#10#13#10 +
                'Vuoi eliminare DEFINITIVAMENTE anche tutti i dati?', mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        if MsgBox('Conferma definitiva: verranno cancellati database, storico e backup locali. L''operazione non è reversibile.' + #13#10 +
                  'I file in Documenti\Gestione Orari PV (export) non vengono toccati.', mbError, MB_YESNO or MB_DEFBUTTON2) = IDYES then
          DelTree(Data, True, True, True);
  end;
end;
