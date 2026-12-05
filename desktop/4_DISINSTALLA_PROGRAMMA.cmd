@echo off
cd /d "%~dp0"
"%~dp0runtime_cache\node.exe" --no-warnings "%~dp0uninstaller.js"
if errorlevel 1 pause
