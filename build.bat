@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "BUMP_TYPE=patch"
set "DRY_RUN=0"

for %%A in (%*) do (
  if /I "%%~A"=="--dry-run" (
    set "DRY_RUN=1"
  ) else if /I "%%~A"=="patch" (
    set "BUMP_TYPE=patch"
  ) else if /I "%%~A"=="minor" (
    set "BUMP_TYPE=minor"
  ) else if /I "%%~A"=="major" (
    set "BUMP_TYPE=major"
  ) else (
    echo Unbekanntes Argument: %%~A
    echo Verwendung: build.bat [patch^|minor^|major] [--dry-run]
    set "EXIT_CODE=1"
    goto :end
  )
)

echo.
echo === Punkter Build (%BUMP_TYPE%) ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Fehler: Node.js wurde nicht im PATH gefunden.
  set "EXIT_CODE=1"
  goto :end
)

where npx.cmd >nul 2>nul
if errorlevel 1 (
  echo Fehler: npx.cmd wurde nicht im PATH gefunden.
  set "EXIT_CODE=1"
  goto :end
)

if "%DRY_RUN%"=="1" (
  node scripts\bump-version.mjs %BUMP_TYPE% --dry-run
) else (
  node scripts\bump-version.mjs %BUMP_TYPE%
)
if errorlevel 1 (
  echo.
  echo Fehler beim Aktualisieren der Version.
  set "EXIT_CODE=1"
  goto :end
)

echo.
echo Fuehre Core-Tests aus...
node tests\core.test.js
if errorlevel 1 (
  echo.
  echo Fehler: Tests fehlgeschlagen!
  set "EXIT_CODE=1"
  goto :end
)

if "%DRY_RUN%"=="1" (
  echo.
  echo [Dry-Run] Vite wird nicht gestartet.
  set "EXIT_CODE=0"
  goto :end
)

echo.
echo Starte lokalen Vite-Server... (Beenden mit Strg+C)
echo.
call npx.cmd vite
set "EXIT_CODE=%ERRORLEVEL%"

:end
echo.
if "%~1"=="" pause
exit /b %EXIT_CODE%
