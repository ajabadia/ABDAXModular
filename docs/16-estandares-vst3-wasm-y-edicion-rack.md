# Estándares VST3, Puente Dual WASM, Módulos de Sistema y Auditoría de Suite

> Consolida las mejores prácticas arquitectónicas para la Fase 1 y recoge los estándares normativos verificados en **`ABDShared/docs`**, **`ABDMCx0x`** y **`ABDOmegaUnified`** para no tropezar al iniciar la implementación C++/WASM.

---

## 1. Automatización DAW (VST3) mediante 16 Macros Fijas

El estándar VST3 prohíbe añadir o eliminar parámetros de `AudioProcessorValueTreeState` (*APVTS*) en caliente cuando el usuario inserta o borra módulos del rack. La solución estándar de la industria (VCV Pro, Voltage Modular, Softube) es:

1. **Banco fijo en `APVTS` declarado al arrancar:**
   - `macro_1` .. `macro_16` (continuos `0..1`, enlazables a cualquier knob de cualquier módulo del rack mediante clic derecho *"Assign to DAW Macro"* o desde `PerformanceDeck`).
   - `master_level` (`0..1`), `pitch_bend` (`-1..1`), `mod_wheel` (`0..1`).
2. **Serialización atómica del patch completo:**
   - `getStateInformation` / `setStateInformation` guardan y restauran el `.abdmod` JSON íntegro (módulos, parámetros por instancia, cables, asignaciones `macro_1..16`, MIDI Learn y estado `A/B`).
   - **Test obligatorio de idempotencia DAW** (siguiendo `ABDMCx0x`): serializar → deserializar → re-serializar produce un árbol idéntico sin mutar valores.

---

## 2. Contrato Dual `ModularHostBridge` (Nativo `WebView2` + Navegador WASM)

Ambos objetivos consumen **exactamente la misma lista de fuentes C++20 `JUCE-free`** declarada en `DspSources.cmake` (patrón *Single-Source Anti-Drift* de `ABDMCx0x/DOCS/PHASE5_WASM_AND_RESILIENCE.md`):

- **Pipeline WASM (`Wasm/CMakeLists.txt` + `build_wasm.bat`):**
  - Detección de `emsdk` (`D:\desarrollos\emsdk`), Ninja + `Emscripten.cmake`.
  - Flags: `-O3 -DNDEBUG -std=c++20 -s ALLOW_MEMORY_GROWTH=1 -s MALLOC=emmalloc -s SINGLE_FILE=0`.
  - Salida: `WebUI/src/wasm/abdm_dsp.js` + `abdm_dsp.wasm` + `abdmWorklet.js`.
- **ABI C plana compartida (`Source/DSP/AbdmWasmBridge.h`):**
  - `abdm_create(sampleRate, maxBlockSize)`, `abdm_destroy(ctx)`
  - `abdm_process(ctx, inL, inR, outL, outR, numFrames)`
  - `abdm_note_on(ctx, ch, note, vel)`, `abdm_note_off(ctx, ch, note)`
  - `abdm_set_param(ctx, instanceId, paramId, value)`
  - `abdm_apply_intent_json(ctx, jsonPtr)` (añadir/borrar módulos, cablear, cargar `.abdmod`)
  - `abdm_read_scope(ctx, outPtr, maxSamples)`
- **Transporte navegador sin fricción:** `BridgeWasm.ts` usa `AudioWorkletNode` vía **`MessagePort`** + buffers `Float32Array` transferibles (sin exigir `SharedArrayBuffer` ni cabeceras COOP/COEP en `start.bat`), complementado con **WebMIDI API** y entrada de audio `getUserMedia`.

---

## 3. Contratos de Módulos de Sistema: `audio_in` y `clock_sync`

| Módulo | Puertos | Parámetros | Comportamiento Host / Exportación |
|---|---|---|---|
| **`audio_in`** (`6 HP`) | `out_l` (`audio`), `out_r` (`audio`) | `gain` (`0..2`), `monitor` (`Off/On`) | Expone entrada del DAW (*sidechain*/efecto) o `getUserMedia` en navegador. Exporta a `audio/in stereo` (`.axp`) y `adc~` (`.pd`). |
| **`clock_sync`** (`6 HP`) | `clk` (`trig`), `rst` (`trig`), `run` (`gate`), `bpm_cv` (`cv`) | `bpm` (`30..240`), `div` (`1/1..1/32`), `sync_host` (`Host/Int`) | Esclavo de `AudioPlayHead` en VST3 o transporte interno en Standalone/WASM. Exporta pulso equivalente (`clock` / `metro`) en `.pd`. |

---

## 4. Flujo de Edición del Rack (`HistoryManager`, Paleta, `PatchbayMatrix`, A/B)

1. **`HistoryManager` (patrón `ABDMCx0x/McxHistoryManager.ts`):**
   - *Coalescing* por gesto al arrastrar knobs (un drag entero genera 1 sola entrada de Undo).
   - Al borrar un módulo, la entrada de historial captura el módulo **junto con todos sus cables conectados** para que `Ctrl+Z` lo restaure recableado en su sitio.
2. **Paleta / Drawer "Añadir módulo" (referencia UX `ABDOmegaUnified/ModuleBrowser.ts`):**
   - Buscador por texto y filtro por familia (`Osc`, `Filter`, `Env`, `LFO`, `Utility`, `FX`, `I/O`), mostrando HP e insignia de compatibilidad Axoloti/Pd.
3. **Vista matricial `PatchbayMatrix` (Fase 2, rescate limpio desde `ABDOmegaUnified/host/ui/src/Components/patchbay/`):**
   - Modo alternativo opcional sobre el mismo grafo de cables para auditar o editar patches densos (> 30 cables) mediante matriz `Output x Input` sin oclusiones visuales.
4. **A/B Compare, Panic (`Esc`) y Plantillas (*Init Patches*):**
   - Dos snapshots en memoria (`A` / `B` + `Copy A->B`), silenciador inmediato `Panic` (`Esc`) y apertura inicial con `Classic Mono Bass` sonando desde el primer instante.
5. **Directorio de trabajo configurable (`workingDirectory`, patrón `ABDMCx0x`):**
   - Configurable desde `SettingsModal` (`Ctrl+,` + botón nativo `Explorar...` en JUCE vía `McxSettingsModalView.ts` / `FileChooser`), organizando de forma limpia: `Patches/` (`.abdmod`), `Banks/` (`.abdmodbank`), `Modules/` (`.module.json` locales), `Exports/` (`.axp` / `.pd`) y `MidiLearn/`.

---

## 5. Cumplimiento Normativo Auditado (`ABDShared`, `ABDMCx0x`, `ABDOmegaUnified`)

### A) Normas obligatorias de `ABDShared/docs`
- **Internacionalización en 2 capas (`I18N_MULTI_LANGUAGE_STANDARD.md`):**
  - Capa 1: `SHARED_EN` / `SHARED_ES` de `@abdsynths/shared/i18n` (`common`, `navbar`, `settings`, `midiLearn`).
  - Capa 2: `WebUI/src/i18n/locales/{en,es}.ts` con paridad 1:1 para términos propios (`rack`, `normalled`, `bypass`, etc.).
  - **Regla de oro:** acrónimos universales de panel y unidades (`VCO`, `VCF`, `VCA`, `LFO`, `ADSR`, `CUTOFF`, `RESO`, `PWM`, `FM`, `Hz`, `dB`, `ms`, `st`) **jamás se traducen**.
- **Estándar Dual-Host y `WebFrame v2` (`SYNTH_SUITE_KIT_AND_DUAL_HOST_STANDARD.md`):**
  - Toda modal flotante (`AboutDialog`, `ModuleBrowser`, `Pads`, `PerformanceDeck`, `PatchbayMatrix`) se monta con `createModalDialog` (`WebFrame v2`, modo `modal` o `modeless`, cierre `Escape` LIFO).
  - En `syncTheme()` usar `removeAttribute('data-theme')` en las modales para heredar cambios de tema Dark/Light en caliente desde `<html>` y `<body>`.
  - Los estilos propios del host deben excluir los componentes compartidos mediante `:not([class*="abd-"]):not([class*="nav-"])`.

### B) Estándares DSP aprendidos de `ABDMCx0x` (`PHASE5_WASM_AND_RESILIENCE.md`)
- Filtro **DC-blocker pasa-altos a 5 Hz** en la etapa final antes de `masterSoftClip` (`audio_out`).
- Suite automática de resiliencia DSP C++ (`ABDAXModular_Tests`): invarianza de frecuencia de muestreo (`44.1 / 48 / 88.2 / 96 / 192 kHz`), invarianza de tamaño de bloque (`32..4096` muestras), inmunidad frente a `NaN` / `Inf`, techo `< 0 dBFS` con `0` muestras clipeadas e idempotencia DAW.

### C) Inventario definitivo de aprovechamiento desde `ABDOmegaUnified`
- **Aprovechado / a rescatar limpiamente (`<200 L`, `0 hex`, `0 __JUCE__`):** texturas WebP (`oak_wood`, `power_bus`, `rail_{left,center,right}`), librería `cables/`, UX de `ModuleBrowser` y `PresetBrowser`, y vista matricial `PatchbayMatrix` (Fase 2).
- **Descartado definitivamente:** `RackRouter` (`1U/3U`), `ControlBinder`, `SchemaStore` YAML y `AudioTrackInfo`.
