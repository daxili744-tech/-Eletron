@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22.12 or newer, then open this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First start: installing dependencies...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Bridge Doctor: open http://localhost:5173 in your browser.
echo Keep this window open. Press Ctrl+C to stop both services.
call npm run dev
pause
