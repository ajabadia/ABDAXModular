@echo off
echo =======================================================
echo   ABDAXModular - Compilacion WebAssembly (WASM)
echo =======================================================

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

if exist "D:\desarrollos\emsdk\emsdk_env.bat" call "D:\desarrollos\emsdk\emsdk_env.bat"
if defined EMSDK if exist "%EMSDK%\emsdk_env.bat" call "%EMSDK%\emsdk_env.bat"
if exist "C:\emsdk\emsdk_env.bat" call "C:\emsdk\emsdk_env.bat"

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

if exist "D:\desarrollos\emsdk\upstream\emscripten\emcmake.bat" (
    set "PATH=D:\desarrollos\emsdk;D:\desarrollos\emsdk\upstream\emscripten;%PATH%"
    goto :EMSDK_OK
)
if exist "C:\emsdk\upstream\emscripten\emcmake.bat" (
    set "PATH=C:\emsdk;C:\emsdk\upstream\emscripten;%PATH%"
    goto :EMSDK_OK
)

echo [ERROR] Emscripten SDK (emcmake) no encontrado en PATH, D:\desarrollos\emsdk ni C:\emsdk.
exit /b 1

:EMSDK_OK
cd /d "%~dp0"
if not exist build_wasm mkdir build_wasm

echo [1/3] Configurando CMake con Emscripten (Ninja)...
call emcmake cmake -G Ninja -S . -B build_wasm -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O2 -DNDEBUG -ffp-contract=off"
if errorlevel 1 goto :ERROR

echo [2/3] Compilando modulo abdm_dsp...
cmake --build build_wasm --target abdm_dsp
if errorlevel 1 goto :ERROR

echo [3/3] Copiando artefactos a WebUI/src/wasm/...
if not exist ..\WebUI\src\wasm mkdir ..\WebUI\src\wasm
copy /Y build_wasm\abdm_dsp.js ..\WebUI\src\wasm\ >nul
copy /Y build_wasm\abdm_dsp.wasm ..\WebUI\src\wasm\ >nul

echo =======================================================
echo   Compilacion WebAssembly finalizada con exito!
echo =======================================================
exit /b 0

:ERROR
echo [ERROR] Fallo en la compilacion WASM.
exit /b 1
