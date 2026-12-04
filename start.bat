@echo off
REM ============================================================
REM start.bat - Servidor de desarrollo local para ABDAXModular WebUI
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
if exist "vite.config.mjs" set "VITE_CONFIG=vite.config.mjs"
if not defined VITE_CONFIG if exist "WebUI\vite.config.ts" set "VITE_CONFIG=WebUI/vite.config.ts"
if not defined VITE_CONFIG if exist "WebUI\vite.config.js" set "VITE_CONFIG=WebUI/vite.config.js"

if defined VITE_CONFIG if exist "node_modules\.bin\vite.cmd" (
    echo ============================================================
    echo  Iniciando Vite Dev Server en Puerto 5315
    echo  URL de Acceso: http://localhost:5315
    echo  NOTA: Si el puerto 5315 sigue ocupado por dev_preview_server,
    echo        cierra esa ventana antes de continuar.
    echo ============================================================
    call "node_modules\.bin\vite.cmd" --config %VITE_CONFIG% --port 5315 --open
    if errorlevel 1 (
        echo.
        echo El servidor Vite no pudo iniciarse ^(revisa si otro proceso usa el puerto 5315^).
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
pause
exit /b 0
