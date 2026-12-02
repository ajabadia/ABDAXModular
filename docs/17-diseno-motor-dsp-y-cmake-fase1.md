# 17 · Diseño Técnico de Fase 1.1 + 1.2: Motor DSP `JUCE-free`, RCU y CMake Dual

> Plano de implementación de C++20 previo a escribir la primera línea de código nativo/WASM. Todos los nombres de clases, cabeceras, `.cpp` acompañantes y enums (`abd::axmod::spec`) han sido verificados contra `ABDShared/Code/` y [`ModuleSpecs.gen.h`](../Source/Generated/ModuleSpecs.gen.h).

---

## 17.1 Estructura de Carpetas y Frontera `JUCE-free`

Regla estructural: **todo lo que vive bajo `Source/DSP/` y `Source/Generated/` compila sin JUCE** (`0` `#include <juce_...>`), garantizando portabilidad 1:1 hacia **VST3/Standalone**, **Emscripten WASM** y **CTest headless**.

```text
ABDModular/
├── CMakeLists.txt                   # Root CMake: ABDAXModular (JUCE 9.0.3), Tests, Benchmarks
├── DspSources.cmake                 # Lista unica de fuentes C++20 JUCE-free + fuentes ABDShared
├── Source/
│   ├── Generated/
│   │   └── ModuleSpecs.gen.h        # SSOT generado por scripts/generate_registry.mjs
│   ├── DSP/
│   │   ├── Core/
│   │   │   ├── PortBus.h            # Bus polifonico de 16 ch x 16 muestras (sin heap)
│   │   │   ├── IModuleDsp.h         # Interfaz base de los modulos + ModuleFactory
│   │   │   ├── CompiledGraph.h/.cpp # Plan topologico + WireOp + feedback 1 sub-bloque
│   │   │   ├── GraphEngine.h/.cpp   # RCU atomic swap, FIFOs SPSC, ISoundEngine, ABI C
│   │   │   └── AbdmWasmBridge.h/.cpp# Capa C plana para Emscripten y tests C++
│   │   ├── Modules/                 # 11 adaptadores ligeros de Oleada 1 (~50-80 L c/u)
│   │   └── Primitives/              # Futuros algoritmos puros promovibles a ABDShared/Code/
│   └── Plugin/                      # Capa JUCE 9.0.3 + WebView2 (solo Desktop)
│       ├── PluginProcessor.h/.cpp   # AudioProcessor, APVTS (16 macros), BridgeNative
│       └── PluginEditor.h/.cpp      # WebBrowserComponent (Backend::webview2) + Resources
├── Wasm/
│   ├── CMakeLists.txt               # Emscripten target abdm_dsp.wasm
│   └── build_wasm.bat               # Autodetecta D:\desarrollos\emsdk + Ninja
└── Tests/
    ├── AbdmPhase1Tests.cpp          # Render classic_mono_bass, SR/block/NaN/DAW idempotency
    └── AbdmBenchmarks.cpp           # Operator new interceptado: 0 allocs + < 50% CPU
```

---

## 17.2 Diseño del Núcleo de Grafo RCU (`Source/DSP/Core/`)

### A. `PortBus` (Estándar Eléctrico y Sub-bloques de 16 Muestras)
- `static constexpr std::size_t kSubBlockSize = 16;` (`0.33 ms` a `48 kHz`)
- `static constexpr std::size_t kMaxPolyVoices = 16;`
- Estructura `trivially_copyable`, alineada para auto-vectorización SIMD, **cero asignaciones en heap**:

```cpp
struct PortBus
{
    alignas(32) float data[kMaxPolyVoices][kSubBlockSize]{};
    std::uint8_t activeChannels{1};
};
```

- **Convención eléctrica compartida por todos los módulos:**
  - `audio`: nominal `[-1.0f, +1.0f]` (clipeado solo en salida maestra).
  - `cv` (*pitch* `V/Oct`): `0.0f` = `C4` (`261.6256 Hz`), `1.0f` = `+1` octava.
  - `cv` (*modulación*): `[-1.0f, +1.0f]` bipolar o `[0.0f, +1.0f]` unipolar (ADSR).
  - `gate` / `trig`: `> 0.5f` = alto; `trig` dura 1 muestra (`0.0f -> 1.0f`).

### B. Interfaz `IModuleDsp` y Despacho por `ModuleSpecs.gen.h`
Cada módulo de `Source/DSP/Modules/` implementa:

```cpp
class IModuleDsp
{
public:
    virtual ~IModuleDsp() = default;
    virtual abd::axmod::spec::ModuleId id() const noexcept = 0;
    virtual void prepare(double sampleRate, std::uint32_t maxBlock) noexcept = 0;
    virtual void reset() noexcept = 0;
    virtual void setParam(abd::axmod::spec::ParamId param, float value) noexcept = 0;
    virtual void process(const ProcessContext& ctx,
                         const PortBus* inputs,
                         PortBus* outputs) noexcept = 0;
};
```

- La resolución de nombres de instancia/puerto/parámetro (`string_view` → `ModuleId` / `ParamId` / índice de puerto) se hace **fuera del hilo de audio** usando las tablas `constexpr` de [`ModuleSpecs.gen.h`](../Source/Generated/ModuleSpecs.gen.h). En tiempo real solo circulan índices enteros por una **FIFO SPSC `trivially_copyable`**.

### C. `CompiledGraph` y RCU Lock-Free (`GraphEngine`)
- **Compilación topológica (en hilo de control/mensajes, nunca en audio):**
  1. Instancia solo los módulos del patch (reutilizando nodos existentes por `instanceId` en un **cambio incremental** para no reiniciar fases/envolventes al enchufar o desenchufar un cable).
  2. Ordena los nodos con algoritmo de Kahn; si hay ciclos (p. ej. feedback `VCF -> Mixer`), los marca como `WireOp` de **1 sub-bloque de retardo (`16` muestras)** leyendo del buffer `prev` y manteniendo el grafo acíclico y determinista.
  3. Empaqueta una tabla plana `std::vector<WireOp>` respetando **1 cable por entrada** (si existe manual, expulsa al `normalled`).
- **Swap atómico RCU:** `std::atomic<const CompiledGraph*> activeGraph_` con `std::memory_order_acquire` en audio y `release` al publicar; el grafo saliente se retira a una lista de recolección diferida en el hilo de mensajes una vez que el contador de época de audio avanza (`epoch_`), garantizando **`0` locks, `0` `free`/`delete` y `0` `new` en el hilo de audio**.
- **Etapa Maestra Final (en `audio_out`):**
  1. Reducción polifónica (`activeChannels -> stereo L/R` con escalado `1/sqrt(N)` suave).
  2. **DC-blocker pasa-altos a 5 Hz** (lección `ABDMCx0x`).
  3. **`abd::dsp::MasterSafetyLimiter`** (`ceilingDb = -0.2f`, latencia `0`, `0` clips digitales).
  4. **`abd::synth::DiagnosticSignalProbe`** (inyector 440 Hz bajo demanda desde `SynthNavBar`).

---

## 17.3 Tabla Exacta de los 11 Adaptadores de Oleada 1 (`ABDShared/Code/`)

Verificado directamente en `D:\desarrollos\ABDSynths\ABDShared\Code\CMakeLists.txt` y sus cabeceras: algunas clases son *header-only* y tres requieren compilar su `.cpp` acompañante dentro de `DspSources.cmake`.

| Módulo (`specs/modules/`) | Namespace / Clase real en `ABDShared/Code/` | Cabecera | `.cpp` en `DspSources.cmake` |
|---|---|---|---|
| `midi_cv` | `abd::synth::VoiceAllocator`, `PortamentoGlide`, `VelocitySensitivityCurves` | `SynthCore/{VoiceAllocator,PortamentoGlide,VelocitySensitivityCurves}.h` | `SynthCore/PortamentoGlide.cpp` |
| `vco` | `abd::synth::OscPolyBlep`, `LinearSmoother`, `abd::dsp::DspMath` | `SynthCore/OscPolyBlep.h`, `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | *(header-only)* |
| `vcf` | `abd::dsp::MoogLadderVCF` (`LP24`), `MultiModeFilter` (`LP12/BP/HP`), `LinearSmoother` | `DspCore/MoogLadderVCF.h`, `DspCore/MultiModeFilter.h` | *(header-only)* |
| `vca` | `abd::synth::LinearSmoother` + curva lin/exp | `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | *(header-only)* |
| `adsr` | `abd::synth::ADSREnvelope` | `SynthCore/ADSREnvelope.h` | `SynthCore/ADSREnvelope.cpp` |
| `lfo` | `abd::synth::LFO` | `SynthCore/LFO.h` | `SynthCore/LFO.cpp` |
| `mixer` | `abd::synth::LinearSmoother` + DC-blocker opcional | `SynthCore/LinearSmoother.h` | *(header-only)* |
| `vu_scope` | `ScopeTap` (tap SPSC passthrough `in -> thru`) | `Scope/...` | vía `ABDShared` / SPSC local |
| `audio_out` | `abd::dsp::MasterSafetyLimiter`, `DiagnosticSignalProbe` | `DspEffects/MasterSafetyLimiter.h`, `SynthCore/DiagnosticSignalProbe.h` | *(header-only)* |
| `audio_in` | `abd::synth::LinearSmoother` + detector de pico | `SynthCore/LinearSmoother.h` | *(header-only)* |
| `clock_sync` | Generador PPQN esclavo de `ProcessContext` / BPM interno | `DspCore/DspMath.h` | *(header-only)* |

---

## 17.4 `DspSources.cmake` Único y los 4 Targets de Compilación

1. **`DspSources.cmake`** exporta `ABDM_CORE_DSP_SOURCES` con:
   - Todos los `.cpp` de `Source/DSP/Core/`, `Source/DSP/Modules/`, `Source/DSP/Primitives/`.
   - Solo los `.cpp` estrictamente usados de `ABDShared/Code/` (`ADSREnvelope.cpp`, `LFO.cpp`, `PortamentoGlide.cpp`), evitando arrastrar dependencias innecesarias a WASM (patrón exacto de `ABDMCx0x/DspSources.cmake`).
   - `INCLUDE_DIRS`: `Source/`, `../ABDShared/Code/DspCore`, `../ABDShared/Code/SynthCore`, `../ABDShared/Code/DspEffects`, `../ABDShared/Code/Scope`.
2. **Los 4 targets:**
   - **`ABDAXModular`** (`CMakeLists.txt`): `juce_add_plugin(ABDAXModular FORMATS Standalone VST3 ...)`, JUCE `9.0.3` (`D:/desarrollos/juce`), C++20, MSVC `/MT`/`/MTd`, `ABD_ENABLE_MSVC_MP=OFF`, `JUCE_USE_WIN_WEBVIEW2=ON`, `JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1`, `APVTS` con **16 Macros fijas** (`macro_1..16`, `master_level`, `pitch_bend`, `mod_wheel`).
   - **`ABDAXModular_Tests`** (`CTest`): enlaza `ABDM_CORE_DSP_SOURCES` + `Tests/AbdmPhase1Tests.cpp` (render de `classic_mono_bass.abdmod`, invarianza `44.1..192 kHz` y `32..4096`, `NaN/Inf`, `0` clips, reglas `normalled` y ciclos de feedback).
   - **`ABDAXModular_Benchmarks`**: reemplaza `::operator new` durante 500 bloques de audio exigiendo **`0` asignaciones** y `< 50%` del presupuesto de tiempo real.
   - **`abdm_dsp`** (`Wasm/CMakeLists.txt` + `build_wasm.bat`): enlaza `ABDM_CORE_DSP_SOURCES` con `Emscripten.cmake` generando `WebUI/src/wasm/abdm_dsp.{js,wasm}`.

---

## 17.5 Secuencia Incremental de Implementación (Fase 1.1 → 1.2)

1. **Hito A (`Scaffold CMake + Primer Test Verde`) `[COMPLETADO]`:** `DspSources.cmake`, `CMakeLists.txt` (targets headless + `ABDAXModular_Tests`), `PortBus.h`, `IModuleDsp.h`, `CompiledGraph` y `GraphEngine` con RCU swap.
2. **Hito B (`Los 11 adaptadores de Oleada 1`) `[COMPLETADO — CTest 2/2, 0 allocs, 2.17% CPU]`:** los 11 módulos sobre `ABDShared/Code/` verificados con `AbdmPhase1Tests` (`classic_mono_bass.abdmod`, DC-blocker activo, `0` clips) y `AbdmBenchmarks` (`0 allocs`, `2.17% CPU` a 48 kHz).
3. **Hito C (`Target WASM`) `[COMPLETADO — abdm_dsp.wasm + abdmWorklet.js + BridgeWasm.mjs; integración UI en Encargo 7]`:** `Wasm/CMakeLists.txt` + `build_wasm.bat` + `abdmWorklet.js` + `BridgeWasm.mjs` → el motor suena vía WASM al conectar con la preview en `start.bat`.
4. **Hito D (`Plugin VST3 + Standalone JUCE 9.0.3`) `[SIGUIENTE]`:** `Source/Plugin/` (`PluginProcessor` con 16 Macros `APVTS` + `PluginEditor` con `WebView2` y `ABDShared::WebView2Bridge`).
5. **Hito E (`Shell WebUI + Monaco + Exportadores C++`) `[PENDIENTE]`:** alta en `pnpm-workspace.yaml`, `SynthNavBar`, `@abdsynths/midi-keyb`, `HistoryManager`, cajón Monaco y paridad total de `.axp`/`.pd`.
