@echo off
setlocal
cd /d "%~dp0"
title Installa Gestione Orari PV 88.1.0
call "%~dp0VERIFICA_MOTORE.cmd"
if errorlevel 1 (
 pause
 exit /b 1
)
if not exist "%~dp0runtime_cache\node.exe" (
 echo Estrai completamente lo ZIP prima di installare.
 pause
 exit /b 1
)
"%~dp0runtime_cache\node.exe" --no-warnings "%~dp0installer.js"
if errorlevel 1 pause
