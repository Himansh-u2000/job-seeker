@echo off
:: JobSeeker Local Dev Launcher (Windows)
:: Requires: Node.js >= 16, Python 3.11, MongoDB running locally, Redis running locally

echo ==========================================================
echo   JobSeeker Auto-Apply — Local Development Launcher
echo ==========================================================
echo.

:: Check Node.js version (must be >= 16)
for /f "tokens=1,2 delims=v." %%a in ('node -v') do (
    set "NODE_MAJOR=%%a"
    set "NODE_MINOR=%%b"
)
if %NODE_MAJOR% LSS 16 (
    echo [ERROR] Node.js version must be >= 16. Current: v%NODE_MAJOR%.%NODE_MINOR%
    echo [HINT] Use nvm-windows to switch: nvm install 20 && nvm use 20
    exit /b 1
)
echo [OK] Node.js v%NODE_MAJOR%.%NODE_MINOR% detected.

:: Check Python
python --version >nul 2>&1 || (echo [ERROR] Python not found. Install from https://python.org/ && exit /b 1)
echo [OK] Python detected.

:: Create .env if missing
if not exist .env (
    echo [WARN] .env not found! Creating from .env.example...
    copy .env.example .env
    echo [WARN] Please edit .env with your real credentials before re-running.
    exit /b 1
)

:: Install dependencies if node_modules missing
echo [INSTALL] Checking Node dependencies...
if not exist services\api-gateway\node_modules (
    echo   - api-gateway
    cd services\api-gateway && call npm install && cd ..\..
)
if not exist services\email-service\node_modules (
    echo   - email-service
    cd services\email-service && call npm install && cd ..\..
)
if not exist services\notification-service\node_modules (
    echo   - notification-service
    cd services\notification-service && call npm install && cd ..\..
)
if not exist client\node_modules (
    echo   - client
    cd client && call npm install && cd ..
)

:: Install Python dependencies
echo [INSTALL] Python dependencies (scraper-service)...
call pip install -r services\scraper-service\requirements.txt >nul 2>&1
echo [INSTALL] Python dependencies (ai-service)...
call pip install -r services\ai-service\requirements.txt >nul 2>&1

:: Install Playwright browser (optional, skip if fails)
echo [INSTALL] Playwright Chromium...
playwright install chromium >nul 2>&1 && echo [OK] Chromium installed || echo [SKIP] Playwright install skipped (run manual if needed)

:: Start everything in separate windows
echo.
echo [START] Launching services in new windows...
echo.

start "API Gateway - P3000" cmd /k "cd services\api-gateway && npm start"
timeout /t 2 >nul

start "Scraper - P8000" cmd /k "cd services\scraper-service && uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload"
timeout /t 2 >nul

start "Email Svc - P3001" cmd /k "cd services\email-service && npm start"
timeout /t 2 >nul

start "AI Svc - P8001" cmd /k "cd services\ai-service && uvicorn src.main:app --host 0.0.0.0 --port 8001 --reload"
timeout /t 2 >nul

start "Notify - P3002" cmd /k "cd services\notification-service && npm start"
timeout /t 2 >nul

start "Client - P5173" cmd /k "cd client && npm run dev"

echo ==========================================================
echo   All services launched!
echo   - API:      http://localhost:3000
echo   - Scraper:  http://localhost:8000
echo   - Email:    http://localhost:3001
echo   - AI:       http://localhost:8001
echo   - Notify:   http://localhost:3002
echo   - Client:   http://localhost:5173
echo ==========================================================
pause
