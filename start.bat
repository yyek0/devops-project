@echo off
chcp 65001 >nul
color 0A
echo ===================================================
echo      АВТОМАТИЧЕСКИЙ ЗАПУСК ПРОЕКТА "ДОМОБЕТОН"
echo ===================================================
echo.

:: 1. ПРОВЕРКА NODE.JS
echo [*] Проверка наличия Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ВНИМАНИЕ] Node.js не найден на этом компьютере!
    echo Начинаю автоматическую установку...
    winget install OpenJS.NodeJS -e --source winget
    echo.
    echo [!] Установка завершена. Пожалуйста, ЗАКРОЙТЕ это окно и запустите start.bat заново.
    pause
    exit
) else (
    echo [+] Node.js установлен.
)

:: 2. ПРОВЕРКА GO (GOLANG)
echo [*] Проверка наличия языка Go...
go version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ВНИМАНИЕ] Go не найден на этом компьютере!
    echo Начинаю автоматическую установку...
    winget install GoLang.Go -e --source winget
    echo.
    echo [!] Установка завершена. Пожалуйста, ЗАКРОЙТЕ это окно и запустите start.bat заново.
    pause
    exit
) else (
    echo [+] Go установлен.
)

echo.
echo ===================================================
echo ЗАПУСК СЕРВЕРОВ...
echo ===================================================

:: 3. ЗАПУСК БЭКЕНДА
echo [*] Запускаю Backend (Go)...
start "Domobeton Backend" cmd /k "cd backend && echo Запуск Go-сервера... && go run main.go"

:: 4. ЗАПУСК ФРОНТЕНДА
echo [*] Устанавливаю пакеты и запускаю Frontend (React/Vite)...
start "Domobeton Frontend" cmd /k "cd frontend && echo Установка зависимостей (это займет пару минут)... && npm install && echo Запуск локального сервера... && npm run dev"

echo.
echo ===================================================
echo ВСЕ УСПЕШНО ЗАПУЩЕНО!
echo.
echo Сайт доступен по ссылке: http://localhost:5173
echo API Бэкенда работает на: http://localhost:8080
echo.
echo Чтобы остановить серверы, просто закройте черные окна.
echo ===================================================
pause