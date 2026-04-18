@echo off
REM Casper AI - Test Runner Script for Windows (cmd.exe)
REM This script helps run tests with real API credentials

setlocal enabledelayedexpansion

echo ========================================
echo   Casper AI - Test Runner Script
echo ========================================
echo.

REM Check if .env file exists
if not exist ".env.development" (
    echo Error: .env.development file not found
    echo Please copy .env.example to .env.development and fill in your API credentials
    echo   copy .env.example .env.development
    exit /b 1
)

REM Load environment variables from .env.development
for /f "tokens=1,* delims==" %%a in (.env.development) do (
    set "%%a=%%b"
)

REM Parse command line arguments
if "%~1"=="" goto :all
if /i "%~1"=="infrastructure" goto :infrastructure
if /i "%~1"=="financial" goto :financial
if /i "%~1"=="bot" goto :bot
if /i "%~1"=="ml" goto :ml
if /i "%~1"=="all" goto :all
if /i "%~1"=="setup" goto :setup
if /i "%~1"=="help" goto :help
goto :help

:infrastructure
echo Phase 1: Infrastructure ^& Security Testing
echo.
call :run_test "Security" "security"
call :run_test "Terraform" "terraform"
call :run_test "Integration" "integration"
goto :eof

:financial
echo Phase 2: Financial Integration Testing
echo.
call :run_test "Plaid" "plaid"
call :run_test "Financial Categorization" "financial/categorization"
call :run_test "Financial Encryption" "financial/encryption"
call :run_test "Financial Dashboard" "financial/dashboard"
goto :eof

:bot
echo Phase 3: Bot Testing
echo.
call :run_test "Bot Commands" "bot"
goto :eof

:ml
echo Phase 4: ML Pipeline Testing
echo.
call :run_test "ML Investment" "ml/investment"
call :run_test "ML NLP" "ml/nlp"
goto :eof

:all
echo Running Full Test Suite
echo.
echo Note: This will run all test phases. Make sure all API credentials are configured.
echo.

echo === Phase 1: Infrastructure ^& Security ===
call :run_test "Security" "security"
call :run_test "Terraform" "terraform"

echo === Phase 2: Financial Integration ===
call :run_test "Plaid" "plaid"
call :run_test "Financial Categorization" "financial/categorization"
call :run_test "Financial Encryption" "financial/encryption"

echo === Phase 3: Bot ===
call :run_test "Bot" "bot"

echo === Phase 4: ML Pipeline ===
call :run_test "ML Investment" "ml/investment"
call :run_test "ML NLP" "ml/nlp"

echo.
echo ========================================
echo   Full Test Suite Completed
echo ========================================
goto :eof

:setup
echo Environment Setup Check
echo.

REM Check Node.js
where node >nul 2>&1
if %errorlevel% equ 0 (
    for /f "tokens=*" %%i in ('node --version') do echo [OK] Node.js installed: %%i
) else (
    echo [FAIL] Node.js not found
)

REM Check npm
where npm >nul 2>&1
if %errorlevel% equ 0 (
    for /f "tokens=*" %%i in ('npm --version') do echo [OK] npm installed: %%i
) else (
    echo [FAIL] npm not found
)

REM Check .env file
if exist ".env.development" (
    echo [OK] .env.development file exists
) else (
    echo [FAIL] .env.development file not found
)

REM Check tests directory
if exist "tests" (
    echo [OK] tests directory exists
) else (
    echo [FAIL] tests directory not found
)

echo.
echo Next steps:
echo   1. Copy .env.example to .env.development
echo   2. Fill in your API credentials
echo   3. Run: scripts\test-runner.bat ^<phase^>
goto :eof

:help
echo Usage: scripts\test-runner.bat [phase]
echo.
echo Available phases:
echo   infrastructure  - Test infrastructure, security, and encryption
echo   financial       - Test Plaid integration and financial features
echo   bot             - Test Telegram bot functionality
echo   ml              - Test ML pipeline and models
echo   all             - Run all test suites
echo   setup           - Check environment setup
echo   help            - Show this help message
goto :eof

:run_test
echo Running %~1 tests...
cd tests
call npm test -- --testPathPattern=%~2
cd ..
echo %~1 tests completed
echo.
goto :eof
