@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo =======================================================
echo          ABDAXModular - Pipeline de Compilacion
echo =======================================================

taskkill /F /IM "ABDAXModular.exe" /T >nul 2>&1

set "BUILD_MODE=all"
set "NO_PAUSE=0"

if /I "%~1"=="nopause" set "NO_PAUSE=1"
if /I "%~2"=="nopause" set "NO_PAUSE=1"
if /I "%~1"=="headless" set "BUILD_MODE=headless"
if /I "%~1"=="wasm" set "BUILD_MODE=wasm"
if /I "%~1"=="plugin" set "BUILD_MODE=plugin"
if /I "%~2"=="headless" set "BUILD_MODE=headless"
if /I "%~2"=="wasm" set "BUILD_MODE=wasm"
if /I "%~2"=="plugin" set "BUILD_MODE=plugin"

where node >nul 2>&1
if not errorlevel 1 goto node_ok
if exist "%LOCALAPPDATA%\nvm\v24.21.0\node.exe" set "PATH=%LOCALAPPDATA%\nvm\v24.21.0;%PATH%"
if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%"
where node >nul 2>&1
if not errorlevel 1 goto node_ok
echo [ERROR] Node.js no encontrado en PATH ni en rutas estandar.
goto error_exit
:node_ok

set "CMAKE_EXE="
set "CTEST_EXE="
if exist "D:\desarrollos\cmake\bin\cmake.exe" set "CMAKE_EXE=D:\desarrollos\cmake\bin\cmake.exe"
if exist "D:\desarrollos\cmake\bin\ctest.exe" set "CTEST_EXE=D:\desarrollos\cmake\bin\ctest.exe"
if not defined CMAKE_EXE (
    for %%C in (cmake.exe) do set "CMAKE_EXE=%%~$PATH:C"
)
if not defined CTEST_EXE (
    for %%T in (ctest.exe) do set "CTEST_EXE=%%~$PATH:T"
)
if not defined CMAKE_EXE (
    echo [ERROR] CMake no encontrado en D:\desarrollos\cmake\bin ni en PATH.
    goto error_exit
)
if not defined CTEST_EXE (
    echo [ERROR] CTest no encontrado en D:\desarrollos\cmake\bin ni en PATH.
    goto error_exit
)

echo [INFO] Modo: %BUILD_MODE%
echo [INFO] CMake: %CMAKE_EXE%

if /I "%BUILD_MODE%"=="wasm" goto step_wasm
if /I "%BUILD_MODE%"=="plugin" goto step_plugin

:step_ssot
echo [1/5] Regenerando registros SSOT (ModuleSpecs.gen.h / moduleCatalog.gen.ts)...
node scripts/generate_registry.mjs
if errorlevel 1 goto error_ssot
goto step_headless
:error_ssot
echo [ERROR] Fallo en scripts/generate_registry.mjs.
goto error_exit

:step_headless
echo [2/5] Configurando y compilando nucleo C++20 headless + tests...
"%CMAKE_EXE%" -S . -B build-headless
if errorlevel 1 goto error_headless
"%CMAKE_EXE%" --build build-headless --config Release --parallel
if errorlevel 1 goto error_headless
"%CTEST_EXE%" --test-dir build-headless -C Release --output-on-failure
if errorlevel 1 goto error_ctest
if /I "%BUILD_MODE%"=="headless" goto success_exit
goto step_wasm
:error_headless
echo [ERROR] Fallo en configuracion o compilacion de build-headless.
goto error_exit
:error_ctest
echo [ERROR] Fallaron los tests CTest en build-headless.
goto error_exit

:step_wasm
echo [3/5] Compilando modulo WebAssembly WASM...
call Wasm\build_wasm.bat
if errorlevel 1 goto error_wasm
cd /d "%~dp0"
if /I "%BUILD_MODE%"=="wasm" goto success_exit
goto step_plugin
:error_wasm
cd /d "%~dp0"
echo [ERROR] Fallo en la compilacion del modulo WebAssembly.
goto error_exit

:step_plugin
if exist "node_modules\.bin\vite.cmd" goto step_vite_build
goto step_plugin_cfg

:step_vite_build
echo [4/6] Empaquetando bundle WebUI (Vite -> WebUI/dist/)...
call pnpm build
if errorlevel 1 goto error_vite_build
goto step_plugin_cfg
:error_vite_build
echo [ERROR] Fallo en vite build de WebUI.
goto error_exit

:step_plugin_cfg
echo [4/5] Configurando CMake nativo (JUCE 9.0.3 + WebView2)...
"%CMAKE_EXE%" -S . -B build-plugin -DABDM_BUILD_PLUGIN=ON -DBUILD_TESTING=OFF
if errorlevel 1 goto error_plugin_cfg

echo [5/5] Compilando ABDAXModular Standalone y VST3...
"%CMAKE_EXE%" --build build-plugin --config Release --target ABDAXModular_Standalone --parallel
if errorlevel 1 goto error_plugin_build
"%CMAKE_EXE%" --build build-plugin --config Release --target ABDAXModular_VST3 --parallel
if errorlevel 1 goto error_plugin_build
goto success_exit
:error_plugin_cfg
echo [ERROR] Fallo en la configuracion CMake de build-plugin.
goto error_exit
:error_plugin_build
echo [ERROR] Fallo en la compilacion de Standalone / VST3.
goto error_exit

:success_exit
echo =======================================================
echo  [EXITO] Pipeline de build finalizado (%BUILD_MODE%)
if /I "%BUILD_MODE%"=="all" (
    echo  Headless:   build-headless\Release\ABDAXModular_Tests.exe
    echo  WASM DSP:   WebUI\src\wasm\abdm_dsp.wasm
    echo  Standalone: build-plugin\ABDAXModular_artefacts\Release\Standalone\ABDAXModular.exe
    echo  VST3:       build-plugin\ABDAXModular_artefacts\Release\VST3\ABDAXModular.vst3
)
if /I "%BUILD_MODE%"=="headless" (
    echo  Headless:   build-headless\Release\ABDAXModular_Tests.exe
)
if /I "%BUILD_MODE%"=="wasm" (
    echo  WASM DSP:   WebUI\src\wasm\abdm_dsp.wasm
)
if /I "%BUILD_MODE%"=="plugin" (
    echo  Standalone: build-plugin\ABDAXModular_artefacts\Release\Standalone\ABDAXModular.exe
    echo  VST3:       build-plugin\ABDAXModular_artefacts\Release\VST3\ABDAXModular.vst3
)
echo =======================================================
if "%NO_PAUSE%"=="1" exit /b 0
pause
exit /b 0

:error_exit
echo.
echo [ERROR] Fallo el pipeline de build de ABDAXModular.
if "%NO_PAUSE%"=="1" exit /b 1
pause
exit /b 1
