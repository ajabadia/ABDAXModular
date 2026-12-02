# 14 · Catálogo de Módulos, Reutilización `ABDShared` y Arquitectura de Build JUCE 9

Documento de inventario técnico y pipeline de compilación de **`ABDAXModular`**, redactado el **2 de diciembre de 2026** tras verificar las cabeceras reales de `ABDShared/Code/{DspCore,SynthCore,DspEffects}` y las reglas de `CALIDAD_Y_ESTANDARES_VST3.md`.

---

## 14.1 Política de Versionado y Origen de Módulos

- **Versionado SemVer en `.module.json` y `.abdmod` (`metadata.version` + `moduleVersion` por instancia):**
  - **`PATCH` (`1.0.x`):** mejoras de DSP o carátula manteniendo idénticos puertos, tipos y rangos (100% compatible).
  - **`MINOR` (`1.x.0`):** añade parámetros nuevos con `default` seguro o puertos opcionales (los `.abdmod` previos cargan sin romperse).
  - **`MAJOR` (`2.0.0`):** renombra o elimina un puerto `id` o altera semántica/rango incompatible; exige migrador explícito al cargar `.abdmod` antiguos.
- **Regla de origen (`Envolver` vs `Incubar y promover`):**
  - **Envolver (`ABDShared/Code`):** si el algoritmo ya existe en `ABDShared/Code/`, se incluye por cabecera (`#include`) tras un adaptador `PortBus` ligero (~50 líneas); prohibido copiar o bifurcar su código.
  - **Incubar y promover:** cualquier algoritmo musical nuevo (`SampleAndHold`, `SlewLimiter`, `MorphOsc3340`, `Wavefolder`, etc.) nace `JUCE-free` y sin `PortBus` en `Source/DSP/Primitives/` para promoverlo después a `ABDShared/Code/`.

---

## 14.2 Orden de Importación en 5 Oleadas (Verificado sobre `ABDShared/Code/`)

### Oleada 1 — Núcleo de Fase 1 (11 módulos: 9 fundadores + 2 de sistema)
Cada módulo de Fase 1 se construye como adaptador ligero (`PortBus` `1..16` ch + `.module.json`) sobre cabeceras reales de `ABDShared/Code/`:

| Sub-grupo | Módulo (`specs/modules/`) | Cabeceras reales en `ABDShared/Code/` | Rol dentro del adaptador |
|---|---|---|---|
| **E/S y Reloj** | `midi_cv` | `SynthCore/VoiceAllocator.h`, `SynthCore/PortamentoGlide.h`, `SynthCore/VelocitySensitivityCurves.h` | Convierte MIDI en `v_oct`, `gate`, `trig`, `vel` y `mod` (`1..16` ch, 1 voz activa en Fase 1) |
| | `audio_out` | `DspEffects/MasterSafetyLimiter.h`, `SynthCore/LinearSmoother.h`, `SynthCore/DiagnosticSignalProbe.h` | Suma a estéreo L/R con DC-blocker 5 Hz, `masterSoftClip` (`0` clips) y sonda 440 Hz |
| | `audio_in` | `SynthCore/LinearSmoother.h` | Expone audio externo del DAW o `getUserMedia` en navegador (`out_l`, `out_r`) |
| | `clock_sync` | `DspCore/DspMath.h` | Genera `clk`, `rst`, `run` y `bpm_cv` desde `AudioPlayHead` o transporte interno |
| **Cadena base** | `vco` | `SynthCore/OscPolyBlep.h`, `SynthCore/PolyBLEP.h`, `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | Oscilador PolyBLEP + sub-oscilador; conversión `V/Oct` vía `fastExp2` sin `libm` |
| | `mixer` | `SynthCore/LinearSmoother.h` | Sumador 4:1 con DC-blocker en modo `Audio` y bypass puro en modo `CV` |
| | `vcf` | `DspCore/MoogLadderVCF.h` (`LP24`), `DspCore/MultiModeFilter.h` (`LP12`/`BP`/`HP`), `SynthCore/LinearSmoother.h` | Filtro resonante con suavizado anti-zipper en `cutoff` y modulación CV bipolar |
| | `adsr` | `SynthCore/ADSREnvelope.h` | Envolvente unipolar `[0..1]` e invertida (`inv_out`) desde `gate` y `retrig` |
| | `vca` | `SynthCore/LinearSmoother.h`, `DspCore/DspMath.h` | Ganancia lineal/exponencial libre de clicks controlada por knob y entrada `cv` |
| **Mod / Scope** | `lfo` | `SynthCore/LFO.h` | Modulación multimodo con `bipolar`, `reset`, `rate_cv` y telemetría `rate_led` |
| | `vu_scope` | `ABDShared/Code/Scope` (`ScopeTap` SPSC lock-free) | Tap passthrough (`in -> thru`) con RMS/clip reales y captura de onda |

---

### Oleadas 2–5 — Expansión Progresiva (Fases 2 y 3)

- **Oleada 2 — Utilidades Eurorack imprescindibles (Fase 2, `4–6 HP`):**
  - `noise_sh` (Ruido Blanco/Rosa + *Sample & Hold*, incubar y promover), `attenuverter` (atenuador/inversor/offset + *multiple*, incubar), `slew_glide` (`SynthCore/PortamentoGlide.h`), `quantizer` (`SynthCore/MusicalScaleTransposer.h`), `env_follower` (`DspCore/DspEnvelopeFollower.h`).
- **Oleada 3 — "Sabores" Clásicos de `ABDShared/Code/` (Fase 2/3):**
  - **Osciladores:** `minmg_vco` (`OscVcoMinMg.h`), `prophet_vco` (`DspProphetOscillator.h`), `cz_osc` (`DspCz1.h`), `sid_osc` (`DspSid.h`).
  - **Filtros:** `juno_vcf` (`JunoVCF_ZDF.h` + `DspJunoHPF.h`), `ms20_vcf` (`KorgMS20VCF.h`), `tb303_vcf` (`DspTb303DiodeLadder.h`), `prophet_vcf` (`DspProphetVCF.h`), `emax_vcf` (`DspEmaxHChipFilter.h`).
  - **Modulación analógica:** `env_analog` (`EnvelopeAnalog.h` / `Envelope5Stage.h`), `lfo_analog` (`LfoAnalog.h`), `drift_hub` (`DriftEngine.h`).
- **Oleada 4 — FX Modulares con CV desde `ABDShared/Code/DspEffects/` (Fase 3):**
  - **Modulación:** `juno_chorus` (`JunoBBD.h`), `solina_ensemble` (`DspSolinaEnsemble.h`), `phaser4` (`Phaser4.h`), `ring_mod` (`RingMod.h`), `freq_shifter` (`DspFrequencyShifter.h`).
  - **Tiempo / Granular:** `space_echo` (`DspRe201Wdf.h`), `multi_echo` (`MultiHeadEcho.h`), `nimbus_granular` (`DspNimbus.h` / `DspGranularDelay.h`), `shimmer_delay` (`DspShimmerDelay.h`), `reverb_fdn` (`DspFdnReverb.h`).
  - **Dinámica / Color / Voz:** `fair_comp` (`DspFairComp.h`), `wave_shaper` (`DspWaveShaper.h` / `DspOversamplingDistortion.h`), `vocoder` (`DspVocoder.h`), `resonator` (`DspResonator.h`).
- **Oleada 5 — Bloque Semimodular (clon Neutron) y West-Coast (Fase 3, primitivos nuevos incubados `JUCE-free`):**
  - **Semimodular:** `MorphOsc3340` (morphing continuo), `SvfMoffatt12dB`, `BbdDelayMn3207`, `AnalogOverdrive`, `AttenuverterSum` + patches con `normalled: true`.
  - **West-Coast:** `Wavefolder` y `LowPassGate` (vactrol).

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
