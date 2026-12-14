@echo off
setlocal
title TraceQuery Launcher
echo ============================================
echo   TraceQuery Launcher
echo ============================================
echo.

if not exist "%~dp0.venv\Scripts\python.exe" (
    echo ERROR: The project Python environment is missing. Follow README.md setup first.
    pause
    exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
    echo ERROR: Node.js and npm are missing from PATH. Install Node.js 22 or newer.
    pause
    exit /b 1
)
if not exist "%~dp0frontend\node_modules\vite\bin\vite.js" (
    echo ERROR: Frontend dependencies are missing. Run npm ci in the frontend folder first.
    pause
    exit /b 1
)

rem Reuse running servers when the launcher is clicked again.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0frontend\scripts\open_site.ps1" -CheckBackend
if errorlevel 2 (
    pause
    exit /b 1
)
if errorlevel 1 (
    pushd "%~dp0"
    start "TraceQuery - Backend" cmd /k ".venv\Scripts\python.exe -m uvicorn backend.api:app --reload --reload-dir backend --host 127.0.0.1 --port 8002"
    popd
)
powershell.exe -NoProfile -Command "try { $r = Invoke-WebRequest 'http://localhost:5174/' -UseBasicParsing -TimeoutSec 3; if ($r.Content -match '/@vite/client' -and $r.Content -match '<title>TraceQuery') { exit 0 }; exit 1 } catch { exit 1 }"
if errorlevel 1 (
    pushd "%~dp0frontend"
    rem Use Vite's local API proxy even when .env.local has a different API URL.
    set "VITE_API_URL=/"
    start "TraceQuery - Frontend" cmd /k "npm.cmd run dev -- --host localhost --port 5174 --strictPort"
    popd
)

echo Backend starting in its own window  -^> http://127.0.0.1:8002
echo Frontend starting in its own window -^> http://localhost:5174
echo.
echo Waiting for both servers before opening your default browser...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0frontend\scripts\open_site.ps1"
if errorlevel 1 (
    echo Check the backend and frontend windows for errors.
    pause
    exit /b 1
)
echo Site opened. Keep the backend and frontend windows running while using the app.
exit /b 0
