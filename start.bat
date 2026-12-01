@echo off
title Gymnast Front Desk
cd /d "%~dp0"

echo Starting Gymnast Front Desk...
echo.

:: Development launcher. The packaged portable .exe is the customer version.
call npm run desktop
