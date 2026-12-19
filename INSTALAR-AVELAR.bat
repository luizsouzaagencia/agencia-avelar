@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -File "%~dp0instalar-windows.ps1"
if errorlevel 1 (pause & exit /b 1)
pause
