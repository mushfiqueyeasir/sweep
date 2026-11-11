@echo off
REM ============================================================
REM  Windows 11 Developer Cleanup Utility - Launcher
REM  Re-launches PowerShell as Administrator and runs cleanup.ps1
REM  Pass-through args: any args you give to this .bat are forwarded.
REM     Example:  cleanup.bat -DryRun
REM              cleanup.bat -IncludeNodeModules -SkipConfirmation
REM ============================================================

setlocal enableextensions

REM Resolve the directory containing this batch file (works with spaces).
set "SCRIPT_DIR=%~dp0"
set "PS1=%SCRIPT_DIR%cleanup.ps1"

if not exist "%PS1%" (
    echo [X] cleanup.ps1 not found next to this launcher.
    echo     Expected: "%PS1%"
    pause
    exit /b 1
)

REM Forward any arguments passed to the .bat into the PowerShell script.
set "FWD_ARGS=%*"

REM Build the inner PowerShell command. -NoProfile keeps startup fast and
REM clean; -ExecutionPolicy Bypass avoids prompting on locked-down systems.
set "PS_CMD=Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','%PS1%' %FWD_ARGS%)"

REM Use a non-elevated PowerShell to spawn the elevated PowerShell so the
REM UAC prompt is shown to the user.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "%PS_CMD%"

if errorlevel 1 (
    echo.
    echo [X] Failed to launch elevated PowerShell.
    pause
    exit /b 1
)

endlocal
exit /b 0
