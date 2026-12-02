@echo off
REM ============================================================
REM start.bat - Servidor de desarrollo local para ABDAXModular WebUI
REM Resuelve modulos ESM y bare imports (@abdsynths/shared, etc.)
REM Puerto: 5315
REM ============================================================

cd /d "%~dp0"

echo ============================================================
echo  Verificando y regenerando registro de modulos...
echo ============================================================
node scripts/generate_registry.mjs
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Error al generar el registro de modulos.
    pause
    exit /b 1
)

set "VITE_CONFIG="
if exist "WebUI\vite.config.ts" set "VITE_CONFIG=WebUI/vite.config.ts"
if not defined VITE_CONFIG if exist "WebUI\vite.config.js" set "VITE_CONFIG=WebUI/vite.config.js"

if defined VITE_CONFIG (
    echo ============================================================
    echo  Iniciando Vite Dev Server en Puerto 5315
    echo  URL de Acceso: http://localhost:5315
    echo ============================================================
    cmd /c npx vite --config %VITE_CONFIG% --port 5315 --open
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo El servidor se ha detenido o no se pudo iniciar.
        pause
        exit /b 1
    )
    exit /b 0
)

if exist "scripts\dev_preview_server.mjs" if exist "WebUI\index.html" (
    echo ============================================================
    echo  Iniciando ABDAXModular Preview Server en Puerto 5315
    echo  URL de Acceso: http://localhost:5315
    echo ============================================================
    start "" "http://localhost:5315"
    node scripts/dev_preview_server.mjs --port 5315
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo El servidor se ha detenido o no se pudo iniciar.
        pause
        exit /b 1
    )
    exit /b 0
)

echo.
echo Registro regenerado correctamente.
echo Aviso: WebUI/vite.config.ts e index.html aun no estan creados.
pause
exit /b 0
