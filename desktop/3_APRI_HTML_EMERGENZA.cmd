@echo off
cd /d "%~dp0"
echo Modalita di emergenza: non usa il database locale. Importa un JSON e salva un file prima di chiudere.
pause
start "" "%~dp0app\index.html"
