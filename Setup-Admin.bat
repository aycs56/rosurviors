@echo off
cd /d "%~dp0"
if exist "var\runtime\python\python.exe" (
    "var\runtime\python\python.exe" -X utf8 scripts\setup-admin.py %*
) else (
    py -3 -X utf8 scripts\setup-admin.py %*
)
pause
