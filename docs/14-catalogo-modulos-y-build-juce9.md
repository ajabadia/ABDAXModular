# 14 · Catálogo de Módulos, Reutilización `ABDShared` y Arquitectura de Build JUCE 9

Documento de inventario técnico y pipeline de compilación de **`ABDAXModular`**, redactado el **2 de diciembre de 2026** tras verificar las cabeceras reales de `ABDShared/Code/{DspCore,SynthCore,DspEffects}` y las reglas de `CALIDAD_Y_ESTANDARES_VST3.md`.

---

## 14.1 Mapeo 1-a-1 de los 9 Módulos Fundadores (Fase 1) a `ABDShared/Code/`

Cada módulo de Fase 1 se construye como un adaptador ligero (`PortBus` `1..16` ch + `.module.json`) sobre bloques C++20 ya probados y libres de JUCE en `ABDShared/Code/`:

| Módulo (`specs/modules/`) | Cabeceras reales en `ABDShared/Code/` | Rol dentro del adaptador |
|---|---|---|
| `midi_cv` | `SynthCore/VoiceAllocator.h`, `SynthCore/PortamentoGlide.h`, `SynthCore/VelocitySensitivityCurves.h` | Convierte eventos MIDI en `v_oct`, `gate`, `trig`, `vel` y `mod` en `1..16` canales (bloqueado a `1` voz en Fase 1) |
| `vco` | `SynthCore/OscPolyBlep.h`, `SynthCore/PolyBLEP.h`, `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | Oscilador PolyBLEP + sub-oscilador; conversión `V/Oct` vía `fastExp2` sin `libm` |
| `vcf` | `DspCore/MoogLadderVCF.h` (`LP24`), `DspCore/MultiModeFilter.h` (`LP12`/`BP`/`HP`), `SynthCore/LinearSmoother.h` | Filtro resonante con suavizado anti-zipper en `cutoff` y modulación CV bipolar |
| `vca` | `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | Ganancia lineal/exponencial libre de clicks controlada por knob y entrada `cv` |
| `adsr` | `SynthCore/ADSREnvelope.h` (y opción analógica con `SynthCore/EnvelopeAnalog.h`) | Genera envolvente unipolar `[0..1]` e invertida (`inv_out`) desde `gate` y `retrig` |
| `lfo` | `SynthCore/LFO.h` | Modulación multimodo con `bipolar`, `reset`, `rate_cv` y telemetría `rate_led` |
| `mixer` | `SynthCore/LinearSmoother.h` | Sumador de 4 entradas con filtro DC-blocker en modo `Audio` y bypass puro en modo `CV` |
| `vu_scope` | `ABDShared/Code/Scope` (`ScopeTap` SPSC lock-free) | Tap passthrough (`in -> thru`) con RMS/clip reales y captura de onda para `@abdsynths/scope` |
| `audio_out` | `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h`, `SynthCore/DiagnosticSignalProbe.h` | Reduce buses polifónicos a estéreo L/R con `masterSoftClip` (`tanh` con bypass) y sonda 440 Hz |

---

## 14.2 Hoja de Ruta del Catálogo Ampliado (Fases 2–3) y Bloque Semimodular

Al auditar `ABDShared/Code/` aparece una ventaja enorme: **decenas de bloques icónicos de la suite ya tienen el 100% del DSP terminado y testado**. Solo requieren su `.module.json` y un adaptador `PortBus` de ~50 líneas.

### A. Módulos listos para envolver sobre DSP existente en `ABDShared/Code/`

| Familia | Módulo previsto | Cabecera real ya disponible en `ABDShared/Code/` |
|---|---|---|
| **Osciladores** | `minmg_vco` | `SynthCore/OscVcoMinMg.h` |
| | `prophet_vco` | `DspCore/DspProphetOscillator.h` |
| | `sid_osc` | `DspCore/DspSid.h` |
| **Filtros** | `juno_vcf` | `DspCore/JunoVCF_ZDF.h` + `DspCore/DspJunoHPF.h` |
| | `ms20_vcf` | `DspCore/KorgMS20VCF.h` |
| | `tb303_vcf` | `DspCore/DspTb303DiodeLadder.h` |
| | `prophet_vcf` | `DspCore/DspProphetVCF.h` |
| **Efectos** | `juno_chorus` | `DspEffects/JunoBBD.h` |
| | `phaser4` | `DspEffects/Phaser4.h` |
| | `ring_mod` | `DspEffects/RingMod.h` |
| | `multi_echo` | `DspEffects/MultiHeadEcho.h` |
| | `reverb_fdn` | `DspEffects/DspFdnReverb.h` |
| **Secuencia y Utilidad** | `step_seq` | `SynthCore/ControlSequencer.h` |
| | `arp` | `SynthCore/GrooveArpeggiator.h` |
| | `quantizer` | `SynthCore/MusicalScaleTransposer.h` |
| | `env_follower` | `DspCore/DspEnvelopeFollower.h` |

### B. Primitivos DSP nuevos (incubar sin JUCE y promover a `ABDShared/Code/`)

Siguiendo `docs/11` §11.1, todo algoritmo musical nuevo se escribe como clase C++ pura (cero JUCE, cero `PortBus`) para que sirva tanto en `ABDAXModular` como en futuros sintetizadores fijos o semimodulares de la suite:

- **Bloque Semimodular (ej. clon Behringer Neutron):** `MorphOsc3340` (morphing continuo de forma de onda), `SvfMoffatt12dB` (filtro Moffatt 12 dB), `SampleAndHold`, `SlewLimiter`, `AnalogOverdrive`, `BbdDelayMn3207`, `AttenuverterSum`.
- **Bloque West-Coast / Eurorack avanzado:** `Wavefolder` y `LowPassGate` (modelado de vactrol).

---

## 14.3 Arquitectura de Build con JUCE 9.0.3 (`CMakeLists.txt` + `DspSources.cmake` + Vite)

- **SDK y compilador:**
  - `JUCE_PATH` apunta por defecto a `D:/desarrollos/juce` (**JUCE 9.0.3** verificado en disco).
  - Estándar **`C++20`** obligatorio (`CMAKE_CXX_STANDARD 20`, `CMAKE_CXX_EXTENSIONS OFF`).
  - **CRT estático en MSVC** (`/MT` en Release, `/MTd` en Debug) para distribuir Standalone y VST3 portables sin depender del redistribuible del sistema.
  - **`/MP` desactivado por defecto** (`ABD_ENABLE_MSVC_MP=OFF`) para evitar colisiones de `.obj` bajo Windows Defender (lección heredada de `ABDEep/CMakeLists.txt`).
- **Integración `WebView2`:**
  - `JUCE_USE_WIN_WEBVIEW2=ON` + `JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1` enlazando `ABDShared::WebView2Bridge`.
- **`DspSources.cmake` único (Anti-Deriva):**
  Declara la lista canónica de fuentes headless (`Source/Core/*.cpp`, `Source/Modules/*.cpp`, `Source/Export/*.cpp`) enlazada idénticamente en tres targets:
  1. `ABDAXModular` (`juce_add_plugin(... FORMATS Standalone VST3)`).
  2. `ABDAXModular_Tests` (tests unitarios y render offline determinista sin JUCE UI).
  3. `ABDAXModular_Benchmarks` (interceptación global de `operator new` exigiendo **`0 allocs`** y `< 50%` de presupuesto CPU en 500 bloques).
- **Pipeline Pre-build y `WebUI` embebida:**
  1. `node scripts/generate_registry.mjs --check` — falla rápido si se modificó un `.module.json` sin regenerar `ModuleSpecs.gen.h` / `moduleCatalog.gen.ts`.
  2. `pnpm --filter abdaxmodular-webui build` — Vite compila `WebUI/` → `WebUI/dist/`, con `monaco-editor` aislado en su propio chunk *lazy-load*, empaquetado como recurso en memoria para `WebView2ResourceProvider`.
  3. Alta limpia en `D:/desarrollos/ABDSynths/pnpm-workspace.yaml` al abrir Fase 1 (sin crear `node_modules` huérfanos en la raíz del proyecto ni junctions NTFS).

---

## 14.4 Compuerta "Ready-to-Code" (Cierre de Fase 0)

Antes de crear el primer `CMakeLists.txt` de Fase 1, la base queda asegurada sobre estas cinco garantías:

1. **Contrato único y generador verificado:** `specs/` + `scripts/generate_registry.mjs` aprobados (`12/12` tests en verde y `ModuleSpecs.gen.h` compilado en local con MSVC C++20 `/W4 /WX`, `EXIT=0`).
2. **Sistema visual skeuomórfico y skins listo:** `WebUI/src/rack-kit/` aprobado (`7/7` tests en verde, `< 200` líneas por fichero, `0` literales en hojas estructurales).
3. **Exportación Axoloti / Pure Data acotada y testeada:** Encargo 3 en validación (`resolveExportGraph` + `emitAxp` + `emitPd` con bypass de `vu_scope` y rutas `normalled`).
4. **Documentación integral cerrada (`docs/01..14`):** Todas las decisiones de hardware, formatos (`.module.json`, `.abdmod`, `.abdmodbank`), skins, estándares VST3, motor RCU, protocolo `WebView2` y build JUCE 9 en `LF` sin BOM.
5. **Repositorio independiente inicializado:** Git local en `main` apuntando a `https://github.com/ajabadia/ABDAXModular.git`, manteniendo intacto `ABDOmegaUnified` (22 cambios sin commitear protegidos).
