@echo off
setlocal
cd /d "%~dp0" || exit /b 1

if exist ".venv\Scripts\python.exe" (
    set "PY=.venv\Scripts\python.exe"
) else (
    set "PY=python"
)

if /i "%~1"=="--test" (
    shift
    "%PY%" -m pytest -v %*
    exit /b %ERRORLEVEL%
)

"%PY%" app.py %*
