@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Diagnosi Gestione Orari PV 88.1.0
call "%~dp0VERIFICA_MOTORE.cmd"
if errorlevel 1 (
 pause
 exit /b 1
)
set "NODE=%~dp0runtime_cache\node.exe"
set "SERVER=%~dp0app\server.js"
echo Questa finestra deve restare aperta durante la diagnosi.
echo Gli eventuali errori compariranno qui sotto.
echo.
"%NODE%" --no-warnings "%SERVER%" --open
echo.
echo Il motore si e chiuso. Codice uscita: %errorlevel%
pause
