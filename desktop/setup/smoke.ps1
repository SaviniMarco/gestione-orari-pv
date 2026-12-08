$ErrorActionPreference='Stop'
$root=Join-Path $env:RUNNER_TEMP 'pv-install'
$setup=Resolve-Path 'setup/dist/Gestione-Orari-PV-Setup.exe'
$version=node -p "require('./app/version').version"
function RunSetup { if ((Start-Process $setup -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART `"/DIR=$root`"" -Wait -PassThru).ExitCode) {throw 'Setup fallito'} }
# B4: simula una vecchia installazione del canale ZIP (programma + collegamenti duplicati + voce di disinstallazione)
$old=Join-Path $env:LOCALAPPDATA 'Programs\GestioneOrariPV-versioni\87-test'
New-Item -ItemType Directory -Force -Path (Join-Path $old 'app') | Out-Null
Set-Content (Join-Path $old 'app\server.js') '// vecchia versione'
$desktop=[Environment]::GetFolderPath('Desktop')
Set-Content (Join-Path $desktop 'Gestione Orari PV Desktop.lnk') 'x'
New-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GestioneOrariPV' -Force | Out-Null
RunSetup
if (Test-Path (Join-Path $env:LOCALAPPDATA 'Programs\GestioneOrariPV-versioni')) {throw 'Vecchio canale ZIP non rimosso'}
if (Test-Path (Join-Path $desktop 'Gestione Orari PV Desktop.lnk')) {throw 'Collegamento duplicato non rimosso'}
if (Test-Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GestioneOrariPV') {throw 'Vecchia voce di disinstallazione non rimossa'}
if (!(Test-Path (Join-Path $desktop 'Gestione Orari PV.lnk'))) {throw 'Collegamento sul desktop mancante'}
$reg=Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GestioneOrariPVDesktop_is1'
if ($reg.DisplayVersion -ne $version) {throw "Versione nel registro $($reg.DisplayVersion) diversa da $version"}
$proc=Start-Process "$root/runtime_cache/node.exe" -ArgumentList "`"$root/app/server.js`"" -PassThru
$data=Join-Path $env:LOCALAPPDATA 'GestioneOrariPV'
try {
 $health=$null
 for ($i=0;$i -lt 40;$i++) {try {$port=(Get-Content "$data/server.json" -Raw|ConvertFrom-Json).port;$health=Invoke-RestMethod "http://127.0.0.1:$port/health";break}catch{Start-Sleep -Milliseconds 500}}
 if (!$health.ok -or $health.pid -ne $proc.Id -or $health.version -ne $version) {throw 'Server non disponibile o versione errata'}
} catch { if (!$proc.HasExited) {$proc.Kill()}; throw }
$db=Join-Path $data 'data/gestione_orari.db'
# Aggiornamento con motore APERTO: il setup deve chiuderlo da solo e conservare il database.
RunSetup
for ($i=0;$i -lt 20 -and !$proc.HasExited;$i++) {Start-Sleep -Milliseconds 500}
if (!$proc.HasExited) {$proc.Kill();throw 'Il setup non ha chiuso il motore in esecuzione'}
$before=(Get-FileHash $db).Hash
RunSetup
if ((Get-FileHash $db).Hash -ne $before) {throw 'Database modificato dal setup'}
# Fase 7: backup creato dal programma installato (stessa API dell'interfaccia), poi chiusura ordinata del motore.
$proc=Start-Process "$root/runtime_cache/node.exe" -ArgumentList "`"$root/app/server.js`"" -PassThru
try {
 $port=$null;for ($i=0;$i -lt 40;$i++) {try {$port=(Get-Content "$data/server.json" -Raw|ConvertFrom-Json).port;Invoke-RestMethod "http://127.0.0.1:$port/health"|Out-Null;break}catch{Start-Sleep -Milliseconds 500}}
 $html=(Invoke-WebRequest "http://127.0.0.1:$port/" -UseBasicParsing).Content
 if ($html -notmatch '__GOPV_LOCAL_TOKEN__=("[^"]+")') {throw 'Token locale non trovato'}
 $headers=@{'X-GOPV-Token'=($Matches[1]|ConvertFrom-Json)}
 Invoke-RestMethod -Method Post "http://127.0.0.1:$port/api/backup/create" -Headers $headers -ContentType 'application/json' -Body '{"reason":"smoke","includeDrive":false}'|Out-Null
 Invoke-RestMethod -Method Post "http://127.0.0.1:$port/api/shutdown" -Headers $headers -ContentType 'application/json' -Body '{}'|Out-Null
} catch { if (!$proc.HasExited) {$proc.Kill()}; throw }
for ($i=0;$i -lt 20 -and !$proc.HasExited;$i++) {Start-Sleep -Milliseconds 500}
if (!$proc.HasExited) {$proc.Kill();throw 'Il motore non si è chiuso'}
$backups=@(Get-ChildItem (Join-Path $data 'backups') -Recurse -File)
if ($backups.Count -lt 1) {throw 'Backup non creato'}
$before=(Get-FileHash $db).Hash
$uninstall=(Get-ChildItem "$root/unins*.exe")[0]
if ((Start-Process $uninstall.FullName -ArgumentList '/VERYSILENT /NORESTART' -PassThru -Wait).ExitCode) {throw 'Rimozione fallita'}
Start-Sleep -Seconds 2
if (Test-Path "$root/app/server.js") {throw 'Programma non rimosso'}
if ((Get-FileHash $db).Hash -ne $before) {throw 'Dati persi dopo disinstallazione'}
if (@(Get-ChildItem (Join-Path $data 'backups') -Recurse -File).Count -lt $backups.Count) {throw 'Backup persi dopo disinstallazione'}
if (Test-Path (Join-Path $desktop 'Gestione Orari PV.lnk')) {throw 'Collegamento non rimosso'}
Write-Host "Smoke test superato: versione $version, aggiornamento con motore aperto, backup creato, database e backup conservati dopo la disinstallazione."
