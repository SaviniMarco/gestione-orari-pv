@echo off
setlocal
set "GOPV_RUNTIME=%~dp0runtime_cache\node.exe"
if not exist "%GOPV_RUNTIME%" (
 echo Manca il motore del programma. Estrai tutto lo ZIP.
 exit /b 1
)
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop';try{$h=(Get-FileHash -LiteralPath $env:GOPV_RUNTIME -Algorithm SHA256).Hash;if($h -ne '63c259c81e5d472b5f11c8d506070130cb04a1ecf84b80377a34ed6ec9048088'){Write-Host 'Motore incompleto o danneggiato. Estrai nuovamente tutto lo ZIP.';exit 1}}catch{Write-Host ('Controllo motore non riuscito: '+$_.Exception.Message);exit 1}"
if errorlevel 1 exit /b 1
exit /b 0
