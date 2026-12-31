@echo off
cd /d "%~dp0"
echo Updating the public website on GitHub...
node lib\live.js
if errorlevel 1 echo The website was NOT updated. Read the message above.
pause
