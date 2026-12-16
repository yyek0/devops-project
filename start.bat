@echo off
color 0A
echo ===================================================
echo      AUTO-START SCRIPT FOR "DOMOBETON"
echo ===================================================
echo.

:: 1. CHECK NODE.JS
echo [*] Checking Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARNING] Node.js is not installed!
    echo Starting automatic installation...
    winget install OpenJS.NodeJS -e --source winget
    echo.
    echo [!] Installation complete. Please CLOSE this window and run start.bat again.
    pause
    exit
) else (
    echo [+] Node.js is installed.
)

:: 2. CHECK GO (GOLANG)
echo [*] Checking Go...
go version >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARNING] Go is not installed!
    echo Starting automatic installation...
    winget install GoLang.Go -e --source winget
    echo.
    echo [!] Installation complete. Please CLOSE this window and run start.bat again.
    pause
    exit
) else (
    echo [+] Go is installed.
)

echo.
echo ===================================================
echo STARTING SERVERS...
echo ===================================================

:: 3. START BACKEND
echo [*] Starting Backend (Go)...
start "Domobeton Backend" cmd /k "cd backend && echo Starting Go server... && ./cmd/app/main.go"

:: 4. START FRONTEND
echo [*] Installing packages and starting Frontend (React/Vite)...
start "Domobeton Frontend" cmd /k "cd frontend && echo Installing dependencies... && npm install && echo Starting local server... && npm run dev"

echo.
echo ===================================================
echo EVERYTHING STARTED SUCCESSFULLY!
echo.
echo Frontend website: http://localhost:5173
echo Backend API: http://localhost:8080
echo.
echo Close the black terminal windows to stop the servers.
echo ===================================================
pause
