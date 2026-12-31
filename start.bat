@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 20 or newer from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules call npm install
set OPEN_BROWSER=1
node server.js
pause
