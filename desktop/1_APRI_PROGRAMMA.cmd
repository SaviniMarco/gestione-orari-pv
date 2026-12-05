@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Avvio Gestione Orari PV 88.1.0
call "%~dp0VERIFICA_MOTORE.cmd"
if errorlevel 1 (
 pause
 exit /b 1
)
set "NODE=%~dp0runtime_cache\node.exe"
set "SERVER=%~dp0app\server.js"
set "PORTFILE=%LOCALAPPDATA%\GestioneOrariPV\server.json"
set "LOGFILE=%LOCALAPPDATA%\GestioneOrariPV\logs\server.log"

if not exist "%NODE%" (
  echo ERRORE: manca runtime_cache\node.exe
  echo Devi estrarre completamente lo ZIP prima di avviare il programma.
  pause
  exit /b 1
)
if not exist "%SERVER%" (
  echo ERRORE: manca app\server.js
  echo Devi estrarre completamente lo ZIP prima di avviare il programma.
  pause
  exit /b 1
)

echo Avvio del programma in corso...
start "Gestione Orari PV - motore locale" /min "%NODE%" --no-warnings "%SERVER%" --open

for /L %%I in (1,1,20) do (
  if exist "%PORTFILE%" goto :OK
  timeout /t 1 /nobreak >nul
)

echo.
echo ERRORE: il motore locale non si e avviato.
if exist "%LOGFILE%" (
  echo.
  echo Ultime righe del log:
  echo ------------------------------------------------------
  type "%LOGFILE%"
  echo ------------------------------------------------------
)
echo.
echo Esegui 2_AVVIO_CON_DIAGNOSI.cmd e lascia aperta la finestra.
pause
exit /b 1

:OK
echo Programma avviato. Questa finestra si chiudera automaticamente.
timeout /t 2 /nobreak >nul
exit /b 0
