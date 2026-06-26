@echo off
:: JobSeeker Local Dev Launcher (Windows)
:: Requires: Node.js 20, Python 3.11, MongoDB running locally, Redis running locally

echo ==========================================================
echo   JobSeeker Auto-Apply — Local Development Launcher
echo ==========================================================
echo.
echo Make sure MongoDB and Redis are running before starting!
echo.

:: Check prerequisites
node -v >nul 2>&1 || (echo [ERROR] Node.js not found. Install from https://nodejs.org/ && exit /b 1)
python --version >nul 2>&1 || (echo [ERROR] Python not found. Install from https://python.org/ && exit /b 1)

:: Create .env if missing
if not exist .env (
    echo [WARN] .env not found! Creating from .env.example...
    copy .env.example .env
    echo [WARN] Please edit .env with your real credentials before re-running.
    exit /b 1
)

:: Install dependencies if node_modules missing
if not exist services\api-gateway\node_modules (
    echo [INSTALL] api-gateway dependencies...
    cd services\api-gateway && npm install && cd ..\..
)
if not exist services\email-service\node_modules (
    echo [INSTALL] email-service dependencies...
    cd services\email-service && npm install && cd ..\..
)
if not exist services\notification-service\node_modules (
    echo [INSTALL] notification-service dependencies...
    cd services\notification-service && npm install && cd ..\..
)
if not exist client\node_modules (
    echo [INSTALL] client dependencies...
    cd client && npm install && cd ..
)

:: Install Python dependencies
echo [INSTALL] Python dependencies (scraper-service)...
pip install -r services\scraper-service\requirements.txt
echo [INSTALL] Python dependencies (ai-service)...
pip install -r services\ai-service\requirements.txt

:: Install Playwright browser
echo [INSTALL] Playwright Chromium...
playwright install chromium

:: Start everything in separate windows
echo.
echo [START] Launching services in new windows...
echo.

start "API Gateway P:3000" cmd /k "cd services\api-gateway && npm start"
timeout /t 2 >nul

start "Scraper P:8000" cmd /k "cd services\scraper-service && uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload"
timeout /t 2 >nul

start "Email Svc P:3001" cmd /k "cd services\email-service && npm start"
timeout /t 2 >nul

start "AI Svc P:8001" cmd /k "cd services\ai-service && uvicorn src.main:app --host 0.0.0.0 --port 8001 --reload"
timeout /t 2 >nul

start "Notify P:3002" cmd /k "cd services\notification-service && npm start"
timeout /t 2 >nul

start "Client P:5173" cmd /k "cd client && npm run dev"

echo.
echo ==========================================================
echo   All services launched! Press any key to close this window.
echo ==========================================================
pause >nul
