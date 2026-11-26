@echo off
title AI Resume Analyzer Launcher
echo ========================================================
echo Starting AI Resume Analyzer (Backend + Frontend)...
echo ========================================================

echo Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "AI Resume Analyzer - Backend" cmd /k "python -m uvicorn main:app --reload --reload-dir backend --app-dir backend --port 8000 --host 127.0.0.1"

timeout /t 2 /nobreak >nul

echo Starting Vite Frontend on http://localhost:5173 ...
start "AI Resume Analyzer - Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo Both servers have been launched in separate terminal windows!
echo Backend:  http://127.0.0.1:8000
echo Frontend: http://localhost:5173/analyzer
echo ========================================================
pause
