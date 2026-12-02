@echo off
cd /d "%~dp0"
if exist "var\runtime\python\python.exe" (
    "var\runtime\python\python.exe" -X utf8 scripts\windows-service.py start --open
) else (
    py -3 -X utf8 scripts\windows-service.py start --open
)
if errorlevel 1 pause
