$ErrorActionPreference='Stop'
$root=Join-Path $env:RUNNER_TEMP 'pv-install'
$setup=Resolve-Path 'setup/dist/Gestione-Orari-PV-Setup.exe'
function RunSetup { if ((Start-Process $setup -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART `"/DIR=$root`"" -Wait -PassThru).ExitCode) {throw 'Setup fallito'} }
RunSetup
$proc=Start-Process "$root/runtime_cache/node.exe" -ArgumentList "`"$root/app/server.js`"" -PassThru
try {
 $data=Join-Path $env:LOCALAPPDATA 'GestioneOrariPV'
 $health=$null
 for ($i=0;$i -lt 40;$i++) {try {$port=(Get-Content "$data/server.json" -Raw|ConvertFrom-Json).port;$health=Invoke-RestMethod "http://127.0.0.1:$port/health";break}catch{Start-Sleep -Milliseconds 500}}
 if (!$health.ok -or $health.pid -ne $proc.Id) {throw 'Server non disponibile'}
} finally {if (!$proc.HasExited) {$proc.Kill();$proc.WaitForExit()}}
$db=Join-Path $data 'data/gestione_orari.db'
$before=(Get-FileHash $db).Hash
RunSetup
if ((Get-FileHash $db).Hash -ne $before) {throw 'Database modificato dal setup'}
$uninstall=(Get-ChildItem "$root/unins*.exe")[0]
if ((Start-Process $uninstall.FullName -ArgumentList '/VERYSILENT /NORESTART' -PassThru -Wait).ExitCode) {throw 'Rimozione fallita'}
if (Test-Path "$root/app/server.js") {throw 'Programma non rimosso'}
if ((Get-FileHash $db).Hash -ne $before) {throw 'Dati persi dopo disinstallazione'}
