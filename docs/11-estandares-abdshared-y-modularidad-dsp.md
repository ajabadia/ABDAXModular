# 11 · Cumplimiento de Estándares `ABDShared` y Política de Módulos DSP

Documento normativo de ingeniería de **`ABDAXModular`**, redactado el **2 de diciembre de 2026** cruzando el diseño del sintetizador con los tres documentos rectores de `ABDShared/Docs/architecture/`:
- `GUIA_CREACION_SINTETIZADORES.md`
- `CALIDAD_Y_ESTANDARES_VST3.md`
- `MODULE_CATALOG.md` y `SYNTH_SUITE_KIT_AND_DUAL_HOST_STANDARD.md`

---

## 11.1 Regla de Reutilización: Los Módulos Musicales Viven en `ABDShared`

Para que cualquier bloque creado durante el desarrollo de `ABDAXModular` pueda aprovecharse en otros sintetizadores de la suite (tanto de arquitectura fija como **semimodulares** tipo Behringer Neutron, Korg MS-20, ARP 2600 o Mother-32), cada módulo se diseña dividido en **dos capas estrictas**:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Capa B (Local en ABDAXModular/Source/Modules/): Adaptador Eurorack (~50L)│
│   - Conecta PortBus (1..16 ch) y parámetros generados (.module.json)     │
│   - Declara anchura en HP y mapeo de exportación a .axp / .pd            │
├──────────────────────────────────────────────────────────────────────────┤
│ Capa A (En ABDShared/Code/): Módulo DSP Independiente (100% reutilizable)│
│   - Vive en DspCore / SynthCore / DspEffects libre de JUCE y de Eurorack │
│   - Cualquier otro sinte de la suite lo usa con un simple #include       │
└──────────────────────────────────────────────────────────────────────────┘
```

### Política obligatoria para cada módulo:

1. **Todo algoritmo musical o de control vive en `ABDShared/Code` como clase C++ independiente:**
   - **Lo que ya está en `ABDShared`:** `OscPolyBlep`, `OscVcoMinMg`, `MoogLadderVCF`, `Tb303DiodeLadder`, `JunoVCF_ZDF`, `KorgMS20VCF`, `ADSREnvelope`, `EnvelopeAnalog`, `LFO`, `LfoAnalog`, `PortamentoGlide`, `JunoBBD`, `Phaser4`, `RingMod`, delays, reverbs y `ScopeTap`.
   - **Todo bloque nuevo que creemos** (por ejemplo: oscilador tipo `CEM3340` con morphing continuo de forma de onda, filtro `Moffatt 12dB`, *Sample & Hold*, *Slew Limiter*, *Wavefolder*, *Low-Pass Gate*, *Quantizer* o *Attenuverter/Sumador CV*) **debe escribirse como módulo C++ autónomo para `ABDShared/Code/{DspCore,SynthCore,DspEffects}`**, sin acoplarlo al mueble Eurorack.
   - *(Flujo práctico de trabajo: durante un sprint puede incubarse en una carpeta aislada con el mismo namespace `abd::synth` / `abd::dsp` y tests cero-JUCE para no romper otros sintes a mitad de cambio, promoviéndose a `ABDShared/Code` en cuanto pasa sus tests).*
2. **Qué se queda exclusivamente en `ABDAXModular`:**
   - Únicamente el adaptador fino de `PortBus` + `.module.json` (`HP` y traducción a `.axp`/`.pd`) y la fontanería exclusiva de un rack abierto (`audio_out` maestro del mueble).

---

## 11.2 Caso de Estudio: Cómo construir Semimodulares en la Suite (ej. Clon de Behringer Neutron, MS-20 o ARP 2600)

Un sintetizador **semimodular** (como un Behringer Neutron) tiene tres características técnicas precisas:
1. Un conjunto **fijo** de bloques de síntesis (en el Neutron: `2× VCO CEM3340 morph`, `VCF Moffatt 12dB`, `2× ADSR`, `LFO`, `S&H`, `Slew`, `Overdrive`, `BBD Delay`, `VCA`, `2× Attenuators`, `Sum`).
2. **Rutas internas normalizadas (*Normalled / Switching Jacks*):** Suena de fábrica sin poner ningún cable porque las conexiones van por detrás de la placa; al insertar un cable físico en un jack de entrada, esa ruta normalizada se abre/sustituye por el cable.
3. **Un frontal monolítico único con bahía lateral de parcheo (*Patchbay* de 56 jacks en el Neutron)**, distinto estéticamente de tener 11 módulos Eurorack separados en filas.

### Qué piezas adicionales nos conviene compartir en `ABDShared` pensando en futuros Semimodulares:

| Pieza | Ubicación objetivo en `ABDShared` | Por qué multiplica el valor en toda la suite |
|---|---|---|
| **1. Primitivos DSP de bloques analógicos/CV** (`MorphOsc3340`, `SvfMoffatt`, `SampleAndHold`, `SlewLimiter`, `AnalogOverdrive`, `Attenuverter`) | `ABDShared/Code/{DspCore,SynthCore,DspEffects}` | Sirven como módulos individuales en `ABDAXModular` **y** como las tripas exactas de un `ABDNeutron` / `ABDMS20` / `ABD2600`. |
| **2. Soporte de "Rutas Normalizadas" (`normalledSource`) en el núcleo de ruteo** | Incubado en `ABDAXModular/Source/Core/` → promovible a `ABDShared/Code/ModularCore/` | Es un único campo opcional por puerto de entrada: si no hay cable externo conectado, lee de su fuente normalizada; si hay cable externo, lee del cable. Resuelve en C++ el comportamiento eléctrico real de cualquier semimodular. |
| **3. Capa visual desacoplada de Jacks + Latiguillos SVG (`PortSocket` + `PatchCableManager` + `JackRegistry`)** | Incubada en `WebUI/src/cables/` → promovible a `ABDShared/Components/PatchCables/` | Como `JackRegistry` localiza cualquier `[data-jack-id]` en el DOM sin importar dónde esté colocado, **el mismo motor de cables sirve tanto para unir módulos en filas `3U` (`ABDAXModular`) como para cablear la bahía derecha de 56 jacks sobre el panel rojo fijo de un `ABDNeutron`**. |

### La estrategia óptima en dos pasos ("Prototipar como Preset → Vestir como Sinte Propio"):

1. **Paso 1 — Prototipar y calibrar dentro de `ABDAXModular` como Preset Semimodular (`.abdmod`):**
   - Creamos los bloques DSP en la capa compartible, montamos la arquitectura del Neutron dentro de `ABDAXModular` y guardamos sus conexiones internas como **cables normalizados traseros (`"normalled": true` en `.abdmod`)**.
   - Ventaja inmediata: en horas puedes tocarlo, medirlo contra el hardware real, probar su comportamiento al romper rutas normalizadas con cables nuevos y ofrecerlo ya como preset estrella en `ABDAXModular` **sin una maraña de 18 cables tapando los mandos**.
2. **Paso 2 — Si merece ser un plugin icónico independiente (ej. `ABDNeutron` VST3/Standalone):**
   - No reescribes ni una línea de DSP, ni de ruteo normalizado, ni de física de cables SVG: todo vive ya en `ABDShared`.
   - Creas un proyecto ligero que solo aporta **su carcasa frontal roja única** (mandos fijos a la izquierda, matriz de 56 `PortSocket` a la derecha conectada al `PatchCableManager` de `ABDShared`) y su implementación SysEx/MIDI específica del Neutron hardware.

---

## 11.3 Checklist obligatorio de `CALIDAD_Y_ESTANDARES_VST3.md` y `GUIA_CREACION_SINTETIZADORES.md`

Todo el código C++ y WebUI de `ABDAXModular` nace sujeto a las compuertas oficiales de la suite:

### A. Seguridad en Tiempo Real (Real-Time Audio Thread)
1. **Cero asignaciones en `processBlock()` (`0 allocs` verificados):**
   - Pre-reserva total de buffers de puerto (`PortBus` `16 ch × maxBlockSize`) y estados de módulos en `prepare(sampleRate, maxBlockSize)`.
   - Prohibido `new`, `delete`, `malloc`, `std::vector::push_back`, `std::string`, `juce::String` o logging síncrono (`DBG`, `std::cout`) en el hilo de audio.
   - **Benchmark obligatorio (`ABDAXModular_Benchmarks`):** Reemplazo global de `operator new` con contador atómico durante 500 bloques con patch polifónico completo en marcha, exigiendo **`0 allocs` y `< 50%` del presupuesto de tiempo**.
2. **Intercambio de grafo sin locks mediante RCU / Generaciones (§1.2.3):**
   - Cuando el usuario añade un módulo o tira un cable en la UI, el hilo de mensaje construye un `const CompiledPatchPlan` nuevo y lo publica en un `std::atomic<const CompiledPatchPlan*>` (`memory_order_release`).
   - **El hilo de audio jamás destruye ni libera el plan antiguo:** publica un contador atómico `consumedGeneration` al cerrar el bloque, y un `juce::Timer` en el hilo de mensaje destruye los planes retirados.
3. **Colas SPSC `trivially_copyable` y flags unidireccionales (§1.2.1–1.2.2):**
   - Toda estructura en un `juce::AbstractFifo` (`QueuedMidiPacket`, `ParamChangeCommand`) lleva buffers inline de tamaño fijo y verifica `static_assert(std::is_trivially_copyable_v<T>)`.
   - Comandos globales (`panic`, `allNotesOff`) viajan por un `std::atomic<uint32_t>` de flags sin locks.

### B. Precisión Numérica, Portabilidad y Anti-Zipper
1. **`DspSources.cmake` único:** Lista canónica de fuentes DSP puras compartida entre el plugin JUCE 9, `ABDAXModular_Tests`, `ABDAXModular_Benchmarks` y futuros targets WASM/embebidos (anti-deriva).
2. **`DspMath.h` determinista (sin `libm` dependiente de plataforma)** cuando se escriban primitivos DSP nuevos, garantizando paridad bit a bit y compatibilidad con el Cortex-M4F (`float32`) de Axoloti Core.
3. **`juce::ScopedNoDenormals` (FTZ/DAZ)** activo a la entrada del motor, independencia de `sampleRate` (`44.1 kHz – 192 kHz`), tolerancia a bloques variables (`0 .. 4096+` muestras), suavizado muestra a muestra contra *zipper noise* y etapa final `masterSoftClip` (`tanh` con opción de bypass).
4. **Cero números mágicos:** Todos los IDs de parámetros, puertos y telemetría provienen exclusivamente de `Source/Generated/ModuleSpecs.gen.h`.

### C. Contratos Transversales de Integración `ABDShared` (WebUI y Host)
1. **Límite estricto `< 200` líneas** por fichero `.js`, `.ts` o `.css` en la WebUI (y modularidad estricta también en scripts de herramientas).
2. **Cascada de 3 niveles sin colores literales (`0 #hex`, `0 rgb/rgba` fuera de hojas de tokens/temas)** y fondos tileables vía `bg_tile512.webp` (`backgrounds.css`).
3. **Separación estricta de pantallas LCD:** Uso exclusivo de `--color-lcd-bg`, `--color-lcd-text` y `--color-lcd-border` (`createDisplayStateBus` + `mountUniversalLcd`), nunca `--color-text-main`.
4. **Frontera del puente:** `0` accesos directos a `window.__JUCE__` fuera del adaptador de puente; escrituras protegidas por `safeSetBridgeParam` (bloquea `NaN`/`Infinity`) y vistas protegidas por `runUnitBoundary`.
5. **Cabecera y servicios estándar de la suite desde Fase 1:**
   - `createSynthNavBar` con selector real de canal MIDI (`Ch 1..16`), `HardwareMidiPicker` (`ABDShared::HardwareMidiDetect`), polaridad `Dark / Light` independiente de la familia de skin, **Inyector de Diagnóstico 440 Hz** + `ScopeTap`, y `createAboutDialog` conectado a `ABDShared::AutoUpdater` (`ajabadia/ABDAXModular`).
   - Modales y cajones (incluido el cajón oculto de Monaco y el futuro gestor `.abdmodbank`) montados sobre `WebFrame v2` (`createModalDialog` / `createDrawer` + `OverlayFocus`, sin congelar `data-theme`).
   - Teclado musical inferior con `@abdsynths/midi-keyb` (`HOLD`, `RETRIG`, Glissando, QWERTY inhibido automáticamente cuando un modal o Monaco tiene el foco).
