# Handoff Document — ABDAXModular

> **Última actualización:** 2026-12-02
> **Repositorio:** `https://github.com/ajabadia/ABDAXModular.git` (rama `main`)
> **Fase actual:** Fase 1 en progreso — **Hitos A, B y C completados y verificados (`a7d2db4`)**; Encargo 7 WebUI-WASM en curso

---

## Qué se ha completado en Fase 1 (Hitos A, B y C)

- [x] **Hito A + B (`DspSources.cmake`, `CMakeLists.txt`, `Source/DSP/`):**
  - Núcleo `JUCE-free` (`Source/DSP/Core/`: `PortBus`, `IModuleDsp`, `CompiledGraph`, `GraphEngine` con swap RCU lock-free, `AbdmWasmBridge` C ABI).
  - Los **11 adaptadores DSP de Oleada 1** (`Source/DSP/Modules/`) sobre `ABDShared/Code/` (`OscPolyBlep`, `DspMoogLadder`, `ADSREnvelope`, `LFO`, `LinearSmoother`, `MasterSafetyLimiter`).
  - **CTest `2/2` en verde** (`ABDAXModular_Tests`: `8/8` pruebas incluyendo render real de `classic_mono_bass` y C ABI end-to-end; `ABDAXModular_Benchmarks`: **`0 allocs`** y **`2.17% CPU`** a 48 kHz).
- [x] **Hito C (WASM + `AudioWorklet` + `WebMIDI`):**
  - `Wasm/CMakeLists.txt` + `Wasm/build_wasm.bat` compilando con `emsdk` a `WebUI/src/wasm/abdm_dsp.{js,wasm}`.
  - `WebUI/src/wasm/abdmWorklet.js` (`MessagePort`, `Float32Array` transferibles, telemetría `rms` + `scope`) y `WebUI/src/bridge/BridgeWasm.mjs` + MIME `.wasm` en `scripts/dev_preview_server.mjs`.
- [x] **Avances en `WebUI/` preview (`7498cc9` + trabajo local Encargo 6):**
  - Generador SSOT en **11 módulos** (`ModuleSpecs.gen.h` y `moduleCatalog.gen.ts`).
  - Hardware `3U` con texturas `.webp` (`oak_wood`, `power_bus`, guías 3-slice), `rackReflow.mjs`, cables SVG interactivos, `HistoryManager` (`Undo/Redo` + `A/B Compare`), `i18n` (`en`/`es`) y paleta de módulos (`modulePalette.mjs` en local).

---

## Qué quedó cerrado en Fase 0 (resumen)

- [x] Nombre definitivo del producto, targets CMake y repositorio: **`ABDAXModular`** (`ajabadia/ABDAXModular`).
- [x] Inicializado repositorio Git local (`main`), remoto `origin`, `.gitattributes` y `.gitignore`.
- [x] Arquitectura unificada aprobada: **JUCE 9.0.3** (`D:/desarrollos/juce`) + C++20 + **`ABDShared/Code`** + UI **100% `WebView2`**.
- [x] Especificación de formatos cerrada (`docs/09-formatos-y-manifiestos.md`):
  - **`.module.json`**: evolución limpia en JSON de `omega-schema-v7` / `.acemm` (`metadata` + `params` + `ports` + `telemetry` + `export` + bloque `ui` opcional compatible con los renderers rescatados). **En Fase 2 se modificará el editor para que genere directamente `.module.json`**, sin conversores YAML → JSON.
  - **`.abdmod`**: patch modular individual en JSON.
  - **`.abdmodbank`**: banco de patches modulares (separado expresamente de `.abdbank` de `ABDNeuModMakr` / `ABDAudioLab` y de los bancos SysEx fijos de `ABDBankManager`).
- [x] Reglas de rack y motor cerradas (`docs/05` y `docs/06`):
  - **Polifonía:** Cables polifónicos estilo VCV (`1..16` canales en el bus y ABI desde el día 1; Fase 1 arranca operando a 1 voz).
  - **Mueble:** **`N` filas Eurorack `3U` homogéneas** que crecen dinámicamente al añadir módulos (eliminada la fila `1U`).
  - **Cableado:** **1 cable máximo por entrada**, *fan-out* libre en salidas + módulo `mixer` de 4 entradas en el set fundador.
  - **Alcance Axoloti / Pure Data:** **Solo exportación de ficheros** (`.axp` y `.pd`) con bypass automático de módulos visuales (`vu_scope`).
  - **Auditoría integrada:** **Monaco Editor oculto (*lazy-load*)** con validación JSON Schema bajo demanda.
- [x] Arquitectura de Skins y relación con `ABDShared` (`docs/10-skins-y-shell-skeuomorfico.md`):
  - Separación `cabinetSkin` (mueble) + `moduleSkin` (herencia por defecto, mezcla Eurorack por módulo y botón global *"Uniformar al mueble"*).
  - Rescate skeuomórfico del antiguo `ABDOmega` (tornillos M3, relieve físico, jacks con LED, fuente `Microgramma`) combinado con los componentes vivos de `ABDShared` (`SynthNavBar`, `WebFrame v2`, `drag-core.js`, `bg_tile512.webp`).
  - Incubación en `WebUI/src/rack-kit/` cumpliendo desde el día 1 las 4 compuertas de `UnitKit` (`< 200` L/fichero, `0` colores literales fuera de tokens, `0` `window.__JUCE__`, `0` emojis) para poder promoverlo limpiamente como `UnitRackShell` a `ABDShared` en Fase 3 sin tocar repos hermanos durante el arranque.
- [x] Cumplimiento de `CALIDAD_Y_ESTANDARES_VST3.md` y política de módulos DSP (`docs/11-estandares-abdshared-y-modularidad-dsp.md`):
  - Separación entre **Primitivo DSP puro** (vive o se promueve a `ABDShared/Code/{DspCore,SynthCore,DspEffects}` cuando tiene valor musical reutilizable en otros sintes) y **Adaptador Eurorack** (`PortBus` + `.module.json` + fontanería de cables, que vive siempre en `ABDAXModular`).
  - Compuertas VST3 obligatorias desde Fase 1: `DspSources.cmake`, swap RCU del grafo sin liberación en hilo de audio, FIFOs `trivially_copyable`, benchmark `0 allocs` (`operator new`), `AutoUpdater`, `HardwareMidiPicker` e inyector de diagnóstico 440 Hz.
- [x] Especificación interna del motor de grafo C++20 (`docs/12-motor-grafo-y-audio.md`): estándar eléctrico normalizado, sub-bloques de 16 muestras (`0.33 ms`), buses polifónicos `1..16` ch, rutas `normalled`, ruptura de ciclos de feedback, RCU por generaciones y envoltorio `ISoundEngine`.
- [x] Especificación del protocolo Bridge C++ ↔ `WebView2` (`docs/13-protocolo-bridge-webview2.md`): *intents*, `stateSnapshot`, `paramEcho`, telemetría `ScopeTap` + `AudioThreadSnapshot` y cajón oculto Monaco con aislamiento QWERTY (`WebFrame v2` + `OverlayFocus`).
- [x] Catálogo DSP y arquitectura de build JUCE 9.0.3 (`docs/14-catalogo-modulos-y-build-juce9.md`): mapeo 1-a-1 de los 9 fundadores + 16 módulos avanzados sobre cabeceras reales de `ABDShared/Code/`, `DspSources.cmake` (`/MT`, `/MP OFF`, `WebView2` estático) y compuerta *Ready-to-Code*.

---

## Siguientes pasos exactos

### En paralelo (LLM secundario — Encargo 7 en `WebUI/` y `scripts/`)
- Conectar `BridgeWasm.mjs` a la preview viva (`wasmSync.mjs`, `audioController.mjs`, teclado QWERTY, WebMIDI, `vu_scope` en tiempo real y sincronización de knobs/cables/Undo/Redo).
- Refactorizar `WebUI/src/preview/app.mjs` por debajo de `200` líneas reutilizando `autoFaceplate.mjs` y arreglar el test de `scripts/module_palette.test.mjs`.

### Hito D (modelo principal — `Source/Plugin/` y `CMakeLists.txt`)
1. Añadir el target nativo **`ABDAXModular`** (**VST3 + Standalone**) en `CMakeLists.txt` enlazando **JUCE 9.0.3** (`D:/desarrollos/juce`) + `DspSources.cmake` + `WebView2` estático (`JUCE_USE_WIN_WEBVIEW2=ON`).
2. `Source/Plugin/PluginProcessor.h/.cpp`: envolver `GraphEngine` (`ISoundEngine`), banco fijo de **16 Macros en `APVTS`** (`macro_1..16`, `master_level`, `pitch_bend`, `mod_wheel`) e idempotencia `.abdmod` en `getStateInformation` / `setStateInformation`.
3. `Source/Plugin/PluginEditor.h/.cpp`: `WebBrowserComponent` (`Backend::webview2`) + `ABDShared::WebView2Bridge` (`NativeFunction`, `stateSnapshot`, `paramEcho`, `ScopeTap`).

### Hito E (Integración final de Fase 1)
1. Alta de `WebUI/` en `pnpm-workspace.yaml`, `SynthNavBar` + `AboutDialog` + `AutoUpdater`, teclado `@abdsynths/midi-keyb` y `workingDirectory` configurable (`SettingsModal`, patrón `ABDMCx0x`).
2. Cajón oculto Monaco (lazy-load) y exportadores `.axp` / `.pd` finales desde C++.
