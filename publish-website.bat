@echo off
cd /d "%~dp0"
echo Updating the public website on GitHub...
node export.js || goto fail
git add docs || goto fail
git diff --cached --quiet -- docs && goto push
git commit -m "Update website" -- docs || goto fail
:push
git push || goto fail
echo.
echo Sent. The website updates in a minute or two.
pause
exit /b 0
:fail
echo.
echo The website was NOT updated. Read the message above.
pause
exit /b 1
