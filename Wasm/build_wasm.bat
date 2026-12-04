@echo off
setlocal enabledelayedexpansion
echo =======================================================
echo   ABDAXModular - Compilacion WebAssembly (WASM)
echo =======================================================

set "EMSDK_ROOT="
if defined EMSDK if exist "%EMSDK%\emsdk_env.bat" set "EMSDK_ROOT=%EMSDK%"
if not defined EMSDK_ROOT if exist "D:\desarrollos\emsdk\emsdk_env.bat" set "EMSDK_ROOT=D:\desarrollos\emsdk"
if not defined EMSDK_ROOT if exist "C:\emsdk\emsdk_env.bat" set "EMSDK_ROOT=C:\emsdk"

if defined EMSDK_ROOT (
    echo [env] Emscripten SDK: !EMSDK_ROOT!
    call "!EMSDK_ROOT!\emsdk_env.bat" >nul 2>&1
) else (
    echo [env] EMSDK no encontrado; se intentara usar emcmake del PATH.
)

set "EMCMAKE_BIN="
for /f "delims=" %%I in ('where emcmake 2^>nul') do if not defined EMCMAKE_BIN set "EMCMAKE_BIN=%%I"
if not defined EMCMAKE_BIN if defined EMSDK_ROOT if exist "!EMSDK_ROOT!\upstream\emscripten\emcmake.bat" set "EMCMAKE_BIN=!EMSDK_ROOT!\upstream\emscripten\emcmake.bat"
if not defined EMCMAKE_BIN if defined EMSDK_ROOT if exist "!EMSDK_ROOT!\upstream\emscripten\emcmake.exe" set "EMCMAKE_BIN=!EMSDK_ROOT!\upstream\emscripten\emcmake.exe"
if not defined EMCMAKE_BIN (
    echo [ERROR] No se encontro emcmake.bat ni emcmake.exe.
    exit /b 1
)

set "CMAKE_BIN="
for /f "delims=" %%I in ('where cmake 2^>nul') do if not defined CMAKE_BIN set "CMAKE_BIN=%%I"
if not defined CMAKE_BIN if exist "D:\desarrollos\cmake\bin\cmake.exe" set "CMAKE_BIN=D:\desarrollos\cmake\bin\cmake.exe"
if not defined CMAKE_BIN if exist "C:\Program Files\CMake\bin\cmake.exe" set "CMAKE_BIN=C:\Program Files\CMake\bin\cmake.exe"
if not defined CMAKE_BIN (
    echo [ERROR] No se encontro cmake.exe ni en PATH ni en D:\desarrollos\cmake\bin.
    exit /b 1
)
for %%I in ("!CMAKE_BIN!") do set "CMAKE_DIR=%%~dpI"
set "PATH=!CMAKE_DIR!;!PATH!"

set "NINJA_BIN="
for /f "delims=" %%I in ('where ninja 2^>nul') do if not defined NINJA_BIN set "NINJA_BIN=%%I"
if not defined NINJA_BIN if defined EMSDK_ROOT if exist "!EMSDK_ROOT!\upstream\emscripten\ninja.exe" set "NINJA_BIN=!EMSDK_ROOT!\upstream\emscripten\ninja.exe"
if not defined NINJA_BIN if defined EMSDK_ROOT if exist "!EMSDK_ROOT!\ninja\ninja.exe" set "NINJA_BIN=!EMSDK_ROOT!\ninja\ninja.exe"
if not defined NINJA_BIN (
    echo [ERROR] No se encontro ninja.exe.
    exit /b 1
)
for %%I in ("!NINJA_BIN!") do set "NINJA_DIR=%%~dpI"
set "PATH=!NINJA_DIR!;!PATH!"

echo [env] emcmake: !EMCMAKE_BIN!
echo [env] cmake:   !CMAKE_BIN!
echo [env] ninja:   !NINJA_BIN!

cd /d "%~dp0"
if not exist build_wasm mkdir build_wasm

echo [1/3] Configurando CMake con Emscripten (Ninja)...
call "!EMCMAKE_BIN!" "!CMAKE_BIN!" -G Ninja -S . -B build_wasm -DCMAKE_BUILD_TYPE=Release -DCMAKE_MAKE_PROGRAM="!NINJA_BIN!" -DCMAKE_CXX_FLAGS_RELEASE="-O2 -DNDEBUG -ffp-contract=off"
if errorlevel 1 goto :ERROR

echo [2/3] Compilando modulo abdm_dsp...
"!CMAKE_BIN!" --build build_wasm --target abdm_dsp
if errorlevel 1 goto :ERROR

echo [3/3] Copiando artefactos a WebUI/src/wasm/...
if not exist ..\WebUI\src\wasm mkdir ..\WebUI\src\wasm
copy /Y build_wasm\abdm_dsp.js ..\WebUI\src\wasm\ >nul
if errorlevel 1 goto :ERROR
copy /Y build_wasm\abdm_dsp.wasm ..\WebUI\src\wasm\ >nul
if errorlevel 1 goto :ERROR

echo =======================================================
echo   Compilacion WebAssembly finalizada con exito!
echo =======================================================
exit /b 0

:ERROR
echo [ERROR] Fallo en la compilacion WASM.
exit /b 1
