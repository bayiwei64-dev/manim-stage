@echo off
setlocal
chcp 65001 >nul
title ManimStage

echo ======================================================
echo   ManimStage - Local Visual Workbench for Manim CE
echo ======================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\dev.ps1" -OpenBrowser %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [ERROR] ManimStage stopped with exit code %EXIT_CODE%.
    echo Please review the messages above before closing this window.
    pause
)

endlocal
exit /b %EXIT_CODE%
