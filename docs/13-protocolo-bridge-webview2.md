# 13 · Protocolo Bridge C++ ↔ `WebView2`, Telemetría y Cajón Monaco

Especificación del canal bidireccional entre el motor C++20 (**JUCE 9.0.3**) y la interfaz gráfica **`WebView2`** de **`ABDAXModular`**, redactada el **2 de diciembre de 2026** cumpliendo `ABDShared::WebView2Bridge`, `WebFrame v2` y `CALIDAD_Y_ESTANDARES_VST3.md`.

---

## 13.1 Arquitectura del Puente (`abd::webview2::JuceWebView2Component` + Asepsia UI)

- **Lado nativo C++:** El editor del plugin/standalone aloja un único `abd::webview2::JuceWebView2Component` (`ABDShared/Code/WebView2Bridge/JuceWebView2Component.h`), sirviendo el bundle Vite desde memoria en producción vía `WebView2ResourceProvider` (con soporte opcional de dev-server en debug) y perfil aislado mediante `webView2UserDataFolder("ABDAXModular")`.
- **Regla de asepsia `ABDShared`:** Ningún componente UI (`rack-kit`, `cables`, `audit-drawer`, `SynthNavBar`) puede llamar a `window.__JUCE__` directamente. Toda comunicación pasa por un adaptador único tipado **`WebUI/src/bridge/axBridge.ts`** que expone `sendIntent`, `request`, `onSnapshot` y `onTelemetry`, valida escrituras con **`safeSetBridgeParam`** (rechaza `NaN` / `Infinity`) y permite inyectar un *mock* determinista en tests Vitest/JSDOM.
- **Handshake determinista de arranque (0 FOUC):**
  1. Al montar el DOM y suscribir los listeners, `axBridge.ts` emite `uiReady`.
  2. C++ responde inmediatamente con el `stateSnapshot` inicial completo (catálogo + patch `.abdmod` activo + skins + estado de exportación + MIDI).
  3. La interfaz no pinta valores ficticios ni parpadeos `0.5 → default`: muestra el rack directamente con el estado real del motor.

---

## 13.2 Tabla canónica de *Intents* (UI → C++)

Se separan los **eventos *fire-and-forget*** (baja latencia, sin respuesta individual) de las **NativeFunctions con promesa** (operaciones de disco, exportación, auditoría y actualizaciones):

| Dominio | Intent / NativeFunction | Payload | Tipo | Efecto en C++ |
|---|---|---|---|---|
| **Ciclo de vida y audio** | `uiReady` | `{}` | Evento | Dispara envío del `stateSnapshot` inicial |
| | `panic` | `{}` | Evento | Activa `kFlagPanic` en `controlFlags_` (sin locks) |
| | `allNotesOff` | `{}` | Evento | Activa `kFlagAllNotesOff` en `controlFlags_` |
| | `setDiag440Hz` | `{ enabled: boolean }` | Evento | Activa/desactiva `kFlagDiag440Hz` en salida maestra |
| **Topología `3U` (RCU)** | `addModule` | `{ moduleId, row, hpPos }` | Evento | Instancia módulo, recompila plan RCU, emite `stateSnapshot` |
| | `removeModule` | `{ instanceId }` | Evento | Desconecta cables asociados, recompila plan RCU, emite `stateSnapshot` |
| | `moveModule` | `{ instanceId, row, hpPos }` | Evento | Reubica en el `.abdmod` (reordena filas `3U` dinámicas) y emite `stateSnapshot` |
| | `connectCable` | `{ fromInstance, fromPort, toInstance, toPort, color?, normalled? }` | Evento | Aplica regla 1-cable-por-entrada (sustituye previo si existe), recompila RCU, emite `stateSnapshot` |
| | `disconnectCable` | `{ cableId }` | Evento | Elimina cable, reactiva ruta `normalled` si existía, recompila RCU, emite `stateSnapshot` |
| | `setCableColor` | `{ cableId, color }` | Evento | Actualiza color en el `.abdmod` sin recompilar audio |
| **Parámetros y DAW** | `paramBeginGesture` | `{ instanceId, paramId }` | Evento | Abre gesto de automatización en el host DAW |
| | `setParam` | `{ instanceId, paramId, value }` | Evento | Validado con `safeSetBridgeParam`; encola en `ParamFifo` (rampa anti-click en C++) |
| | `paramEndGesture` | `{ instanceId, paramId }` | Evento | Cierra gesto de automatización en el host DAW |
| | `setPolyphony` | `{ voices }` | Evento | Fija voces `1..16` (en Fase 1 bloqueado a `1`) y emite `stateSnapshot` |
| **Skins y tema** | `setCabinetSkin` | `{ skin }` | Evento | Cambia `cabinetSkin` (`moog` / `doepfer` / `industrial`) y emite `stateSnapshot` |
| | `setForceCabinetSkin` | `{ forced: boolean }` | Evento | Activa/desactiva modo uniforme global |
| | `setModuleSkin` | `{ instanceId, skin }` | Evento | Override por módulo (`inherit` / `moog` / `doepfer` / `industrial`) |
| | `setPolarity` | `{ polarity: "dark"\|"light" }` | Evento | Sincroniza polaridad de `SynthNavBar` / `WebFrame` |
| **MIDI** | `midiNoteOn` / `midiNoteOff` | `{ note, velocity? }` | Evento | Encola en `MidiFifo` (`trivially_copyable`) desde `@abdsynths/midi-keyb` |
| | `setMidiChannel` | `{ channel }` | Evento | Selecciona canal MIDI global (`0 = Omni`, `1..16`) |
| | `openMidiDevicePicker` | `{}` | NativeFn | Abre el selector `ABDShared::HardwareMidiPicker` |
| **Persistencia, Export y Auditoría** | `undo` / `redo` / `newPatch` | `{}` | NativeFn | Muta historial de patch en C++, recompila RCU y responde `stateSnapshot` |
| | `loadPatchDialog` / `savePatchDialog` | `{}` | NativeFn | Abre diálogo nativo `.abdmod`, lee/escribe disco en hilo de mensaje |
| | `exportAxpDialog` / `exportPdDialog` | `{}` | NativeFn | Ejecuta `AxpExporter` / `PdExporter` con bypass `visual_thru` y devuelve informe |
| | `getAuditPreview` | `{ target: "abdmod"\|"axp"\|"pd"\|"diag" }` | NativeFn | Devuelve texto vivo + avisos de exportación para el cajón Monaco |
| | `checkForUpdates` / `getUpdateStatus` / `openBrowserUrl` | `{}` / `{ url }` | NativeFn | Estándar `ABDShared::AutoUpdater` hacia `ajabadia/ABDAXModular` |

---

## 13.3 Formato del *Snapshot* de Estado (C++ → UI)

C++ es la **única fuente de verdad** del estado del patch (`docs/07` §7.4).

- **`stateSnapshot` (al arrancar y tras cualquier cambio estructural, skin o undo/redo):**
  ```json
  {
    "revision": 42,
    "patch": { "...documento .abdmod completo..." : "..." },
    "skins": { "cabinet": "moog", "forceCabinet": false, "polarity": "dark" },
    "history": { "canUndo": true, "canRedo": false },
    "exportStatus": {
      "axoloti": "visual_bypass",
      "puredata": "compatible",
      "warnings": ["vu_scope_1 puenteado automaticamente (in -> thru)"]
    },
    "midi": { "channel": 0, "deviceName": "Arturia KeyStep 37" }
  }
  ```
- **`paramEcho` (optimización para automatización y MIDI Learn a 60 Hz):**
  Cuando el usuario arrastra un knob en la UI, **no se reenvía `stateSnapshot`** (evitando re-renderizar el rack); únicamente si el parámetro cambia desde fuera (automatización VST3, MIDI Learn o carga de preset), C++ emite un mensaje mínimo `paramEcho { instanceId, paramId, value }` para sincronizar la aguja del knob en pantalla.

---

## 13.4 Telemetría en Tiempo Real (`ScopeTap` + `AudioThreadSnapshot`, 30–60 Hz)

Un único `juce::Timer` en el hilo de mensaje de C++ (`30 Hz` en reposo, `60 Hz` cuando hay un `vu_scope` visible) drena las estructuras lock-free de audio sin tocar el hilo en tiempo real:

1. **`AudioThreadSnapshot<RackTelemetrySnapshot>` (`telemetryFrame`):**
   - Niveles RMS L/R y `clip` maestro.
   - Estados discretos de LEDs por instancia (`gate_led`, `env_led`, `rate_led`, `vu_scope.clip`).
   - Actividad normalizada por jack (`0..1`) para modular el brillo del micro-LED interior en cada `PortSocket`.
   - Carga real de CPU medida en microsegundos sobre el presupuesto del bloque (`cpuPercent`, jamás estimaciones ficticias).
2. **`ABDShared::ScopeCore::ScopeTap` (`scopeSamples`):**
   - Extrae los últimos bloques del ring buffer lock-free (`vu_scope` y tap maestro) y alimenta `@abdsynths/scope` (`pushScopeSamples`).
3. **Suspensión inteligente en reposo:**
   - Si la ventana del plugin está oculta/minimizada en el DAW, o no existe ningún `vu_scope` en el patch ni el panel de diagnóstico abierto, el envío de muestras de onda se pausa automáticamente (`0%` CPU de renderizado UI).

---

## 13.5 Cajón Oculto de Auditoría Monaco (*Lazy-Load*) y Aislamiento QWERTY

- **Contenedor estándar `WebFrame v2`:** Montado mediante `createDrawer` (`z-index: 50..100`) y registrado en `OverlayFocus`, heredando el tema del documento sin congelar `data-theme` propio.
- **Carga diferida real (*0 ms de coste al abrir el sintetizador*):** El módulo `monaco-editor` **no entra en el bundle inicial**; se carga una sola vez bajo demanda (`import()`) cuando el usuario abre el cajón (*View → Auditoría / Código* o atajo `Ctrl+Shift+M`).
- **Cuatro pestañas del cajón de auditoría:**
  1. **`Patch (.abdmod)`** — JSON vivo del patch actual validado frente a esquema.
  2. **`Módulo (.module.json)`** — Spec del módulo seleccionado en el rack, validada en vivo contra `specs/schema/module.schema.json`.
  3. **`Export .axp / .pd`** — Previsualización en tiempo real del XML de Ksoloti o texto Pure Data obtenido vía `getAuditPreview`, mostrando los bypass aplicados.
  4. **`Diagnóstico`** — Orden topológico del `CompiledPatchPlan`, aristas marcadas como `isFeedbackEdge`, canales polifónicos activos por bus y generación RCU.
- **Regla de aislamiento QWERTY (`OverlayFocus`):**
  1. Mientras el foco pertenezca a `.monaco-editor`, `<input>`, `<textarea>`, `<select>` o cualquier modal/cajón abierto en `OverlayFocus`, `@abdsynths/midi-keyb` **inhibe por completo la captura de teclado QWERTY** (escribir en Monaco jamás dispara notas MIDI) y los atajos del rack (`[H]` ocultar cables, `Del` borrar módulo) quedan silenciados.
  2. La tecla `Escape` actúa estrictamente en orden **LIFO**: si Monaco tiene abierto un widget interno (búsqueda o autocompletado), el primer `Escape` cierra ese widget; el siguiente cierra el cajón y devuelve el foco limpio al rack.

---

## 13.6 Diagrama de flujo completo C++ ↔ `WebView2`

```mermaid
flowchart LR
    subgraph WebView2["WebView2 (UI 100% Aseptica)"]
        Nav["SynthNavBar + WebFrame v2"]
        Rack["Rack 3U + Auto-Faceplate + Cables SVG"]
        Keyb["@abdsynths/midi-keyb"]
        Monaco["Cajon Oculto Monaco (lazy-load)"]
        BridgeJS["axBridge.ts (safeSetBridgeParam)"]
        Nav --> BridgeJS
        Rack --> BridgeJS
        Keyb --> BridgeJS
        Monaco --> BridgeJS
    end

    subgraph CppMsg["Hilo de Mensaje C++ (JUCE 9)"]
        WV["JuceWebView2Component + ResourceProvider"]
        Ctrl["GraphCompiler + Serializer (.abdmod) + Axp/PdExporter"]
        Timer["Timer 30/60 Hz + GC RCU (20 Hz)"]
        WV <--> Ctrl
        Timer --> WV
    end

    subgraph CppAudio["Hilo de Audio C++ (0 allocs)"]
        Queues["MidiFifo + ParamFifo + controlFlags_"]
        Engine["AxModularSoundEngine (ISoundEngine, 16 muestras/sub-bloque)"]
        RCU["livePlan_ (acquire) / consumedGen_ (release)"]
        Telemetry["ScopeTap + AudioThreadSnapshot"]
        Queues --> Engine
        RCU --> Engine
        Engine --> Telemetry
    end

    BridgeJS <-->|"Intents / NativeFn / stateSnapshot / paramEcho"| WV
    Ctrl -->|"Publica const CompiledPatchPlan*"| RCU
    Ctrl -->|"Encola comandos lock-free"| Queues
    Telemetry -->|"Drena sin locks"| Timer
```
