@echo off
title PixForge

cd /d "%~dp0frontend"
start /b "PixForge Frontend" cmd /c "npm run dev >nul 2>&1"

cd /d "%~dp0backend"
echo ============================================
echo   PixForge
echo   Backend : http://127.0.0.1:8000
echo   Frontend: http://127.0.0.1:5173
echo   Close this window to stop both services
echo ============================================
echo.
.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
