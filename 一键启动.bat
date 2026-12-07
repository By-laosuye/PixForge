@echo off
title PixForge

echo ============================================
echo   PixForge - checking dependencies
echo ============================================
echo.

cd /d "%~dp0backend"

if not exist ".venv\Scripts\python.exe" (
    echo [setup] Python venv not found, creating...
    python -m venv .venv
)

echo [setup] Checking backend dependencies...
.venv\Scripts\python.exe -c "import fastapi, uvicorn, httpx, pydantic_settings" 2>nul
if errorlevel 1 (
    echo [setup] Installing backend dependencies...
    .venv\Scripts\python.exe -m pip install -r requirements.txt
)

cd /d "%~dp0frontend"

if not exist "node_modules" (
    echo [setup] Installing frontend dependencies...
    call npm install
)

echo.
echo ============================================
echo   Starting PixForge
echo   Backend : http://127.0.0.1:8000
echo   Frontend: http://127.0.0.1:5173
echo   Close this window to stop both services
echo ============================================
echo.

start /b "PixForge Frontend" cmd /c "npm run dev >nul 2>&1"

cd /d "%~dp0backend"
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
