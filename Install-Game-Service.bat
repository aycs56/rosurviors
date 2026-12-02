@echo off
cd /d "%~dp0"
echo Install automatic Windows service: YaoROPrivateService
echo Run this file as administrator. The game starts before Windows sign-in.
if not exist "var\logs" mkdir "var\logs"
if exist "var\runtime\python\python.exe" (
    "var\runtime\python\python.exe" -X utf8 scripts\windows-service.py install > "var\logs\install-service.log" 2>&1
) else (
    py -3 -X utf8 scripts\windows-service.py install > "var\logs\install-service.log" 2>&1
)
set "yaoInstallExit=%errorlevel%"
type "var\logs\install-service.log"
echo.
echo Installer exit code: %yaoInstallExit% (0 = success)
pause
