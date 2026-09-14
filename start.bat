@echo off
title Gym Management System - Front Desk Station
cd /d "%~dp0"

echo ======================================================================
echo    STARTING XTREME GYM MANAGEMENT SYSTEM (FRONT DESK STATION)
echo ======================================================================
echo.

:: Launch default web browser to the station
start "" "http://localhost:3000"

:: Start the Node.js server
node server.js
pause
