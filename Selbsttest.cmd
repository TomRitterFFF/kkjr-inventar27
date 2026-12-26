@echo off
rem Doppelklick: Selbsttest der App (Edge ohne Fenster, eigenes Testprofil – echte Daten bleiben unberuehrt)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0werkzeuge\selbsttest.ps1"
echo.
pause
