@echo off
cd /d "%~dp0"
if exist "var\runtime\python\python.exe" (
    "var\runtime\python\python.exe" -X utf8 scripts\access_admin.py
) else (
    py -3 -X utf8 scripts\access_admin.py
)
if errorlevel 1 pause
