# Roadmap — ABDAXModular

Hoja de ruta por fases de **`ABDAXModular`** (`https://github.com/ajabadia/ABDAXModular.git`) con criterios de aceptación verificables (*Definition of Done*).

---

## Fase 0: Investigación, Especificación, SSOT y Prototipo Visual (COMPLETADA)

- [x] Verificación de hardware Axoloti Core rev1.2 (8 MB SDRAM) y toolchain Ksoloti 1.1.0 (`docs/01`).
- [x] Medición del contrato de ficheros `.axp` y `.axo` sobre 3.168 objetos reales (`docs/02`).
- [x] Postmortem de `ABDOmegaUnified` (`docs/03`) y auditoría cuantitativa de 106.506 líneas aislando código limpio para rescate (`docs/08`).
- [x] Definición de stack C++20 (`JUCE-free` en `Source/DSP/`) + **JUCE 9.0.3** (`D:/desarrollos/juce`) + **`WebView2`** + `ABDShared` + `ISoundEngine` + compilación dual **WASM / AudioWorklet** (`docs/07`, `docs/15`).
- [x] Cierre de visión y formatos (`docs/05`, `docs/09`–`docs/15`):
  - **`.module.json`** (evolución de `omega-schema-v7`/`.acemm`), **`.abdmod`** (con soporte `normalled: true`) y **`.abdmodbank`**.
  - Polifonía por cables estilo VCV (`1..16` canales; 1 voz activa en Fase 1), **1 cable máximo por entrada**, *fan-out* libre en salidas + `mixer`.
  - Mueble Eurorack de **`N` filas `3U` homogéneas responsive** (eliminada la fila `1U`) sobre caja fija única de roble + guías 3-slice + `power_bus`.
- [x] Primeros bloques mecánicos operativos y testeados:
  - [x] Registro único SSOT (`specs/schema/module.schema.json`, **11 manifiestos de Oleada 1** incluyendo `audio_in` y `clock_sync`, y `scripts/generate_registry.mjs`).
  - [x] Base CSS `WebUI/src/rack-kit/` (`<200 L`, `0` colores literales, `0 !important`) y skins `moog`, `doepfer`, `industrial`.
  - [x] Exportadores a fichero `.axp` (Ksoloti 1.1.0) y `.pd` (`scripts/export_patch.mjs`) con bypass automático de `vu_scope`.
  - [x] Vista previa visual en `start.bat` con reflow responsive, librería de cables SVG interactivos, `HistoryManager`, diccionarios base `i18n` (`en`/`es`) y texturas `.webp`.

---

## Fase 1: Motor C++20 Dual (VST3 + WASM Navegador), Shell `ABDShared` y Patching Vivo (EN PROGRESO — Hitos A, B y C completados)

**Definition of Done:** `ABDAXModular` suena en tiempo real tanto en **VST3/Standalone (JUCE 9.0.3 + `WebView2`)** como en el **navegador vía `start.bat` (WASM + `AudioWorklet` + WebMIDI)** usando el mismo grafo C++20, con el shell estándar `ABDShared` (`SynthNavBar`, `AboutDialog`, teclado `@abdsynths/midi-keyb`, `OverlayFocus`), paleta para añadir/borrar módulos, Undo/Redo, guardado `.abdmod` y exportación `.axp` / `.pd`.

- [ ] **1.1 Infraestructura Dual (`CMake` Nativo + `Wasm` + Workspace `pnpm` + i18n):**
  - [x] `DspSources.cmake` + `CMakeLists.txt` completo (`ABDAXModular_Core`, `ABDAXModular_Tests`, `ABDAXModular_Benchmarks`, y target nativo `ABDAXModular` **VST3 + Standalone** con **JUCE 9.0.3** + `WebView2` estático + `ABDAXModular_WebUI` `BinaryData` desde `WebUI/dist`).
  - [x] Alta de `ABDModular` en `pnpm-workspace.yaml` + `package.json` + `vite.config.mjs` consumiendo `@abdsynths/shared` y `@abdsynths/midi-keyb` (falta completar i18n en 2 capas con `@abdsynths/shared/i18n`).
  - [x] Objetivo `Wasm/CMakeLists.txt` + `Wasm/build_wasm.bat` (`emsdk`) compilando `WebUI/src/wasm/abdm_dsp.{js,wasm}` + `WebUI/src/wasm/abdmWorklet.js` + `WebUI/src/bridge/BridgeWasm.mjs`.
- [ ] **1.2 Motor de Grafo Modular C++20 (RCU Lock-Free, Macros VST3, Resiliencia `ABDMCx0x`):**
  - [x] Compilador topológico RCU con destrucción diferida fuera del hilo de audio (`GraphEngine` / `CompiledGraph` / `ModularSession`), FIFOs `trivially_copyable`, `ScopedNoDenormals`, rampas anti-click, **DC-blocker pasa-altos 5 Hz** + `MasterSafetyLimiter` (`AbdmWasmBridge` C ABI).
  - [x] Esqueleto `APVTS` de **16 Macros fijas** (`macro_1..16`, `master_level`, `pitch_bend`, `mod_wheel`, `diagnostic_440`) + serialización `.abdmod` en `getStateInformation` / `setStateInformation` (pendiente enlazar asignación dinámica UI <-> Macros VST3).
  - [x] Implementación de la **Oleada 1 (11 módulos nucleares)** (`Source/DSP/Modules/{OscFilterModules,ModEnvModules,IoUtilityModules}.cpp`) sobre `ABDShared/Code/`: `midi_cv`, `audio_out`, `audio_in`, `clock_sync`, `vco`, `mixer`, `vcf`, `adsr`, `vca`, `lfo` y `vu_scope`.
  - [x] Suites `ABDAXModular_Tests` (8/8 casos incluyendo render real `classic_mono_bass` y C ABI end-to-end) y `ABDAXModular_Benchmarks` (`0 allocs`, `2.17% CPU` a 48 kHz; `2/2` en CTest).
- [ ] **1.3 Puente Unificado (`BridgeNative` + `BridgeWasm`), Shell `ABDShared` y Teclado:**
  - [x] Puentes duales operativos en vivo: `BridgeWasm.mjs` (`AudioWorklet` + `WebMIDI`) y `BridgeNative.mjs` (`window.__JUCE__` `abdmEvent` / `onNativeTelemetry` + detección automática en `audioController.mjs`, telemetría `vu_scope` y QWERTY).
  - [x] Integración de `SynthNavBar` colapsable (`Archivo`/`Edición`/`Rack`/`Ayuda` + marca a la derecha + `AboutDialog` `F1` + Diagnóstico 440 Hz + Panic `Esc` + Abrir/Guardar `.abdmod` + Exportar `.axp`/`.pd`); pendiente `HardwareMidiPicker`, `AutoUpdater` y `OverlayFocus` sobre modales.
  - [ ] Dock inferior plegable `@abdsynths/midi-keyb` (teclado + Pitch/Mod wheels + Octava + Live Transpose + QWERTY) alimentando el bus MIDI del rack.
- [ ] **1.4 Hardware del Rack, Paleta de Módulos, Cables e Historial:**
  - [x] Caja hardware única definitiva (`oak_wood.webp`, guías 3-slice, `power_bus.webp`, tornillos Phillips) + reflow responsive 3U + cables SVG interactivos + `vu_scope` recibiendo onda y dBFS reales desde C++/WASM.
  - [x] `HistoryManager` (**Undo / Redo** con *coalescing* en knobs, captura de cables al borrar módulo y **A/B Compare**) + paleta `<dialog>` (`WebFrame v2`) `modulePalette.mjs` + borrado de módulos + *Drag & Drop* e Init Patch de `.abdmod`.
  - [x] Protección de interacción UI (`user-select: none` global + excepción en `input`/`textarea`/Monaco) y auditar/bloquear menú contextual nativo del navegador fuera de campos editables para que no interfiera con knobs ni cables.
- [ ] **1.5 Cajón Oculto Monaco, Directorio de Trabajo, `.abdmod` y Exportación `.axp` / `.pd`:**
  - [ ] **Directorio de trabajo configurable (`workingDirectory`)** en `SettingsModal` (`Ctrl+,` + selector nativo `Explorar...` en JUCE, patrón `ABDMCx0x`): estructura `Patches/` (`.abdmod`), `Banks/` (`.abdmodbank`), `Modules/` (`.module.json` de usuario), `Exports/` (`.axp`/`.pd`) y `MidiLearn/`.
  - [ ] Cajón oculto lazy-load con Monaco Editor + validación JSON Schema para auditar `.module.json`, `.abdmod` y código `.axp` / `.pd` generado.
  - [x] Carga/guardado `.abdmod` completo y descarga `.axp` / `.pd` integrados en `SynthNavBar` y Drag & Drop (`WebUI/src/io/patchSerializer.mjs`); pendiente validación abriendo `.axp` en `Ksoloti.exe`.

---

## Fase 2: Superficies Externas de Interpretación (`ABDMCx0x`), Ruteo Multipuerto, Editor JSON Nativo, Pin y Bancos (PLANIFICADO)

- [ ] **Estudio y arquitectura de ruteo multipuerto MIDI y Audio (puertos físicos, buses y superficies):**
  - [ ] **Asignación de puertos MIDI IN / OUT:** definir cómo asignar múltiples puertos MIDI físicos (ej. varios teclados/controladores) o buses/canales (`1..16`) hacia módulos `midi_cv` específicos y futuras salidas MIDI (`midi_out`), evitando que `ModularSession` dependa solo de un `primaryMidi_` fijo.
  - [ ] **Enrutamiento y suma de superficies integradas (`ABDShared`):** definir a qué destino MIDI del rack se suma cada superficie externa al integrarla (**Keyboard `@abdsynths/midi-keyb`**, **16 Pads**, **PianoRoll / Secuenciador**, **ChordMemory**, **Arpeggiator**): bus MIDI maestro vs. módulo foco/seleccionado vs. selector de destino/canal por superficie y si hay mezcla o prioridad entre ellas.
  - [ ] **Asignación de puertos de Audio IN / OUT multipuerto:** estudiar el mapeo de pares/canales de entrada y salida de audio (más allá del estéreo 1/2 en Standalone y buses auxiliares/sidechain/stems en VST3) para instancias múltiples o seleccionables de `audio_in` y `audio_out`.
- [ ] **Superficies externas de interpretación (`ABDShared` / patrón `ABDMCx0x`):**
  - [ ] Integración de modales *modeless* sobre el bus MIDI unificado: **16 Pads** (`Pads`), **ChordMemory** y **Arpeggiator** encadenados antes de `midi_cv`.
  - [ ] Integración de **`PianoRoll` / Secuenciador** con transporte (`Play / Stop / Rec / BPM`) y grabación de notas/velocidad sobre el rack.
  - [ ] Integración de **`PerformanceDeck`** (10 knobs macro + Joystick XY enlazados directamente a las 16 Macros VST3 del host DAW) y **MIDI Learn** universal persistido en `.abdmod`.
- [ ] **Administración de carátulas, Pin de módulos, PatchbayMatrix y Editor JSON nativo:**
  - [ ] Adaptar el editor de carátulas/manifiestos para que lea, valide y genere directamente JSON canónico (`.module.json`) contra `module.schema.json` sobre el mismo DOM `3U` (sin YAML).
  - [ ] Utilidad dedicada de administración de skins/carátulas (para reasignar o uniformar faceplates de forma global o por módulo cuando sea necesario, sin recargar la barra principal).
  - [ ] Fijación (*pin*) de módulos en una fila/posición concreta dentro del reflow responsive del rack `3U`.
  - [ ] Vista matricial opcional **`PatchbayMatrix`** (rescate limpio desde `ABDOmegaUnified`) para auditar y editar patches densos (> 30 cables) sin cables superpuestos.
- [ ] **Catálogo de Módulos — Oleada 2 (Utilidades Eurorack) + inicio Oleada 3 (Clásicos `ABDShared`):**
  - [ ] **Oleada 2:** `noise_sh` (Ruido + S&H), `attenuverter` (+ multiple), `slew_glide` (`PortamentoGlide.h`), `quantizer` (`MusicalScaleTransposer.h`) y `env_follower` (`DspEnvelopeFollower.h`).
  - [ ] **Oleada 3 (parte A, envueltos sin copiar DSP):** `minmg_vco`, `juno_vcf`, `tb303_vcf`, `ms20_vcf`, `env_analog` y `lfo_analog`.
- [ ] **Bancos `.abdmodbank`, importación Ksoloti y polifonía activa:**
  - [ ] Gestor de bancos modulares propio **`.abdmodbank`** (categorías, búsqueda, favoritos, tags, SHA-256 e indicador Axoloti).
  - [ ] **Lectura e importación de archivos Ksoloti / Axoloti (`.axp`, `.axs` y `.axo`):** parser XML de patches `.axp` y subpatches `.axs` para importarlos como `.abdmod` (mapeando objetos conocidos al catálogo ABD y avisando los no soportados) + lector/analizador de metadatos de objetos `.axo` (`inlets`, `outlets`, `params`, `attribs`).
  - [ ] Activación del selector de voces (`1..16` canales) en `midi_cv` y visualización de cables polifónicos.

---

## Fase 3: Catálogo Ampliado ABD (Oleadas 3B, 4 y 5), Promoción a `ABDShared` y Objetos `.axo` (PLANIFICADO)

- [ ] **Oleada 3B y Oleada 4 — Clásicos restantes y FX Modulares con CV (`ABDShared/Code/DspEffects/`):**
  - [ ] Resto de clásicos: `prophet_vco`, `cz_osc`, `sid_osc`, `prophet_vcf`, `emax_vcf`, `drift_hub`.
  - [ ] FX con CV: `juno_chorus`, `solina_ensemble`, `phaser4`, `ring_mod`, `freq_shifter`, `space_echo`, `multi_echo`, `nimbus_granular`, `shimmer_delay`, `reverb_fdn`, `fair_comp`, `wave_shaper`, `vocoder`, `resonator` + skins temáticas (`juno`, `ms2000`, `cz101`, `deepmind`).
- [ ] **Oleada 5 y Promoción a `ABDShared` (Semimodulares Neutron / MS-20 / West-Coast):**
  - [ ] Incubar sin JUCE y promover a `ABDShared/Code/`: `SampleAndHold`, `MorphOsc3340`, `SvfMoffatt12dB`, `BbdDelayMn3207`, `AnalogOverdrive`, `Wavefolder` y `LowPassGate`.
  - [ ] Promover `PatchCableManager` + `PortSocket` (`ABDShared/Components/PatchCables/`), el núcleo de ruteo con `normalled: true` y `UnitRackShell`.
- [ ] Objetos `.axo` propios en C para módulos ABD clave y validación con `pluginval`.
- [ ] *(Opcional, baja prioridad)* Explorar conexión/subida directa al hardware Axoloti si sobra tiempo.
