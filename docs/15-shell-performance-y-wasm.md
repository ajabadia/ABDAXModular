# Arquitectura de Shell, Superficies de Interpretación y Audio Dual (Nativo + WASM)

> Documento de diseño previo a Fase 1. Define cómo integra `ABDAXModular` los servicios estándar de `ABDShared`, las superficies externas de interpretación (siguiendo el patrón probado de `ABDMCx0x`) y la compilación dual del motor C++20 hacia **VST3/Standalone** y **navegador (WASM + AudioWorklet)**.

---

## 1. Shell Estándar de la Suite (`@abdsynths/shared`)

En cuanto `WebUI/` entre en el workspace `pnpm` de `ABDSynths` (Fase 1.1), el contenedor externo del rack adopta sin duplicaciones los componentes canónicos de `ABDShared/Components/`:

- **`SynthNavBar`** (`ABDShared/Components/SynthNavBar`):
  - Menús unificados (`Patch`, `Mueble`, `Ver`, `Herramientas`).
  - Selector de **canal MIDI `1..16` / Omni** + **`HardwareMidiPicker`** (`WebMIDI` en navegador / puertos JUCE en nativo).
  - Conmutador de polaridad del shell (**Dark / Light**).
  - Botón rápido de **Diagnóstico 440 Hz** (inyector de tono de prueba para verificar audio sin tocar un patch).
  - Controles globales en barra: **Undo / Redo**, **A/B Compare**, **Panic (`Esc`)**, acceso a **Audit Drawer (Monaco)** y apertura de modales de interpretación.
- **`AboutDialog` + `AutoUpdater`** (`ABDShared/Components/AboutDialog`, atajo `F1`):
  - Acerca de estándar de `ABDSynths`, versión, licencia y comprobación de actualizaciones.
- **`WebFrame v2` + `OverlayFocus`** (`ABDShared/Components/WebFrame`, `OverlayFocus`):
  - Aíslan el teclado QWERTY cada vez que el foco entra en el buscador de módulos, inputs numéricos, modales o el cajón Monaco.

---

## 2. Caja Única de Hardware vs. Carátulas por Módulo

Para evitar redundancias visuales y ruido en la barra principal:

- **Caja hardware fija:** un único mueble oficial compuesto por laterales de madera de roble (`oak_wood.webp`), fondo hundido de madera + placa `power_bus.webp`, raíles metálicos 3-slice (`rail_{left,center,right}.webp`) y tornillos Phillips M3 metálicos.
- **Sin selector de cambio de carátula en la barra principal ni en cada módulo:** cada módulo luce su carátula propia declarada en `.module.json` (`moog`, `doepfer`, `industrial` o futuras). Si más adelante se necesita reasignar o uniformar carátulas de forma masiva o puntual, vivirá en una **utilidad de administración de skins** dedicada en **Fase 2**.
- **Reflow responsive de filas `3U`:** `ResizeObserver` recalcula cuántos `HP` caben en el ancho útil y redistribuye los módulos entre `N` filas `3U`, con el campo `pinned` preparado para fijar módulos concretos en una fila/posición en Fase 2.

---

## 3. Superficies Externas de Interpretación (Patrón `ABDMCx0x`)

El teclado, los pads, el arpegiador, los acordes y el secuenciador **no son módulos del rack**, sino **superficies externas del shell** conectadas a un bus MIDI unificado, siguiendo exactamente la arquitectura de `ABDMCx0x` (`McxInputAndTelemetry.ts` + `McxPerformanceModal.ts`):

```text
[DAW Host VST3 / Hardware MIDI / WebMIDI] ──┐
[Dock @abdsynths/midi-keyb + QWERTY]      ──┼──► [MIDI FX: ChordMemory -> Arpeggiator] ──► Bus MIDI ──► midi_cv / clock_sync
[Modal 16 Pads (ABDShared/Pads)]          ──┤
[PianoRoll / Step Seq / Transporte BPM]   ──┘
```

1. **Dock inferior plegable (`@abdsynths/midi-keyb`):** teclado interactivo + ruedas `Pitch` / `Mod` + octava +/- + `Live Transpose` + mapeo QWERTY protegido por `OverlayFocus`.
2. **Modal flotante de 16 Pads (`ABDShared/Components/Pads`):** disparo por clic/táctil/MIDI con iluminación sincronizada con el teclado y el secuenciador.
3. **Cadena MIDI FX previa al rack (`ChordMemory` -> `Arpeggiator`):** expande notas a acordes y patrones arpegiados antes de emitir `noteOn` / `noteOff` hacia `ModularHostBridge`.
4. **PianoRoll / Secuenciador y Transporte (`ABDShared/Components/PianoRoll` / `ControlSequencer`):** botones `Play / Stop / Pause / Rec`, BPM manual (Standalone/Navegador) o esclavo del host (VST3), y grabación directa de notas y velocidad.
5. **`PerformanceDeck` (`ABDShared/Components/PerformanceDeck`):** modal *modeless* con 10 knobs macro + Joystick XY asignables mediante MIDI Learn a cualquier parámetro de cualquier módulo del rack.

---

## 4. Entradas/Salidas de Audio y Sincronización de Reloj

Además de los 9 módulos fundadores iniciales, el flujo completo de estudio requiere dos puntos de E/S y reloj de sistema:

- **`audio_out` (salida maestra estéreo):** suma final con `masterSoftClip` + telemetría `ScopeTap` enviada hacia el driver de audio (VST3/Standalone o `AudioWorklet`).
- **`audio_in` (entrada de audio externo, Fase 1.3/1.6):** expone en el rack el audio entrante del DAW (pista/instrumento o bus *sidechain*) o la entrada de línea/micrófono del navegador (`getUserMedia`), habilitando a `ABDAXModular` como **rack modular de efectos/procesamiento**.
- **`clock_sync` (o puertos `CLK` / `RST` / `RUN` en `midi_cv`):** distribuye pulsos PPQN, reset de compás y estado de transporte desde el host DAW o el transporte interno del shell hacia LFOs, delays y secuenciadores.

---

## 5. Compilación Dual Nativo (JUCE 9.0.3) y Navegador (WASM + `AudioWorklet`)

El motor de grafo modular C++20 (`Source/DSP/` + `ABDShared/Code/`) debe mantenerse **estrictamente libre de JUCE** (`JUCE-free`) para compilarse desde una única base de código hacia dos binarios equivalentes:

| Objetivo | Toolchain | Puente UI (`ModularHostBridge`) | E/S Audio y MIDI |
|---|---|---|---|
| **Nativo (VST3 + Standalone)** | CMake + MSVC + JUCE 9.0.3 + `WebView2` | `BridgeNative.ts` (`window.__JUCE__`) | Host DAW / WASAPI / ASIO / MIDI nativo |
| **Navegador (Preview vivo en `start.bat`)** | `Wasm/CMakeLists.txt` + `build_wasm.bat` (Emscripten) -> `abdm_dsp.wasm` + `abdmWorklet.js` | `BridgeWasm.ts` (`AudioWorkletNode` + `SharedArrayBuffer`/mensajes) | `WebAudio` + `WebMIDI` + `getUserMedia` |

La UI nunca conoce si corre dentro del DAW o en Chrome/Edge: instancia `BridgeNative` si detecta `window.__JUCE__`, y si no, levanta automáticamente `BridgeWasm` al abrir `start.bat`.

---

## 6. Usabilidad y Flujo Diario

- **Paleta / Drawer "Añadir módulo":** buscador lateral filtrable por familia (`Osc`, `Filter`, `Env`, `LFO`, `Utility`, `FX`, `I/O`), insignia visual de portabilidad hardware (Axoloti/Pd) y borrado limpio de módulos desconectando sus cables.
- **Historial global (`HistoryManager`):** `Undo / Redo` unificado cubriendo cambios de parámetros, inserción/borrado/movimiento de módulos y cableado, más **A/B Compare**.
- **MIDI Learn universal (`ABDShared/Components/MidiLearn`):** asignación directa en cualquier knob o macro de `PerformanceDeck`, guardada dentro del `.abdmod`.
- **Plantillas de arranque (*Init Patches*) y Drag & Drop:** el plugin arranca con un patch útil listo para sonar (p. ej. `Classic Mono Bass` o `Init Synth`) y permite arrastrar `.abdmod` / `.abdmodbank` directamente sobre la ventana.
