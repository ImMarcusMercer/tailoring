@echo off
setlocal
cd /d "%~dp0"

where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install it, then run start.bat again.
  goto failed
)
if not exist "node_modules\next\dist\bin\next" (
  echo Installing project dependencies...
  call npm ci
  if errorlevel 1 goto failed
)
if /I "%~1"=="check" goto checkonly
if /I "%~1"=="migrate" goto migrateonly

node scripts\start-local.mjs
if errorlevel 1 goto failed
exit /b %errorlevel%

:checkonly
node scripts\local-db.mjs status
exit /b %errorlevel%

:migrateonly
node scripts\local-db.mjs migrate
exit /b %errorlevel%

:failed
echo.
echo Local startup failed. Review the error above.
pause
exit /b 1
