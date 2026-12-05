[Setup]
AppId=GestioneOrariPVDesktop
AppName=Gestione Orari PV
AppVersion=88.1.0
DefaultDirName={localappdata}\Programs\GestioneOrariPVDesktop
DefaultGroupName=Gestione Orari PV Desktop
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
OutputDir=dist
OutputBaseFilename=Gestione-Orari-PV-Setup
SetupIconFile=..\icon.ico
UninstallDisplayIcon={app}\icon.ico
Compression=lzma2
SolidCompression=yes
CloseApplications=yes
[Languages]
Name: "italian"; MessagesFile: "compiler:Languages\Italian.isl"
[Files]
Source: "..\app\*"; DestDir: "{app}\app"; Flags: recursesubdirs ignoreversion
Source: "..\solver\*"; DestDir: "{app}\solver"; Flags: recursesubdirs ignoreversion
Source: "..\icon.ico"; DestDir: "{app}"
Source: "..\runtime_cache\node.exe"; DestDir: "{app}\runtime_cache"
[Icons]
Name: "{group}\Gestione Orari PV"; Filename: "{app}\runtime_cache\node.exe"; Parameters: """{app}\app\server.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Flags: runminimized
Name: "{userdesktop}\Gestione Orari PV Desktop"; Filename: "{app}\runtime_cache\node.exe"; Parameters: """{app}\app\server.js"" --open"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Flags: runminimized
