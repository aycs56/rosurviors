@echo off
cd /d "%~dp0"
"var\runtime\python\python.exe" -X utf8 scripts\windows-service.py stop
if errorlevel 1 pause
