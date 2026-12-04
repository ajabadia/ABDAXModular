# Fase 2 — Contrato de superficies de interpretación MIDI

> Estado: contrato de integración, 2026-12-03.
> Fuentes auditadas: `../ABDShared/Components/` (`Pads/MpcPadModal.js`, `Arpeggiator/GrooveArpeggiatorModal.js`, `PerformanceDeck/performanceDeck.js`, `PianoRoll/pianoRollModal.js`, `ChordMemory/index.js` y sus contratos auxiliares), `WebUI/src/preview/audioController.mjs`, `WebUI/src/bridge/BridgeNative.mjs`, `WebUI/src/bridge/BridgeWasm.mjs`, `WebUI/src/preview/rackState.mjs`, `WebUI/src/ui/macroContextMenu.mjs`, `Source/Plugin/PluginEditor.cpp`, `Source/Plugin/PluginProcessor.cpp`, `Source/DSP/Core/ModularSession.h/.cpp` y `Source/Core/AbdmMacroMapping.h`.
> Este documento no modifica código: fija qué hay que conectar, con qué firmas reales y qué falta.

## 1. Resumen

| Superficie | Genera notas | Controla parámetros | Estado real |
| --- | --- | --- | --- |
| `MpcPadModal` (16 pads) | Sí, pads y rolls | Timbre vía 16-Levels (no está en el bus) | Lista para conectar al bus |
| `GrooveArpeggiatorModal` | No: solo estado | No | Sin motor de arpegio; no conectar al bus todavía |
| `PerformanceDeck` | No | Sí, 10 slots + XY | Lista; macros solo en nativo |
| `PianoRollModal` | Notas grabadas y preview | Motion (sin mensaje en el bus) | Requiere adaptador de transporte y de bridge |
| `ChordMemory` (`ChordModal`) | No: UI de estado | Sí, estado de acorde | Requiere expansión de intervalos en el adaptador |

Decisiones de este contrato:

1. Ninguna superficie llama al bridge: todas hablan con un `SurfaceMidiAdapter` que envuelve `audioController`.
2. El bus es **monofónico por instancia** (un solo `MidiCvModule` primario): no hay canal, aftertouch ni MPE.
3. Las 16 macros se usan desde `PerformanceDeck` en dos páginas de 10 + 6 slots; el resto de superficies nunca escribe macros.
4. En navegador (WASM) las macros son **no-op**: el deck debe degradar a `setParam` directo.

## 2. Cadena real hasta el DSP

```
MpcPadModal ──────┐
GrooveArp (estado) ┤
PianoRoll ────────┼─> SurfaceMidiAdapter ─> audioController ─┬─> BridgeNative ─> PluginEditor ─> ModularSession ─> MidiCvModule
ChordMemory ──────┤                                          └─> BridgeWasm ──> AudioWorklet ──> DSP WASM
PerformanceDeck ──┴─> macro_1..16 (APVTS nativo) ──────────────────────────────> MacroTargetTable ─> setParam
```

### 2.1. Nativo (VST3 / standalone)

1. `createAudioController()` elige `BridgeNative` si `BridgeNative.isAvailable()` detecta `window.__JUCE__.backend.emitEvent` o `window.chrome.webview.postMessage`; en caso contrario usa `BridgeWasm`.
2. `audioCtrl.noteOn(note, vel01)` solo emite si `state === 'running'` y `bridge.ready`. `BridgeNative.noteOn` publica `{ type: 'noteOn', note, velocity }` por `_post`.
3. `PluginEditor::handleJsEvent` enruta `noteOn` a `processor_.enqueueUiNoteOn(note, vel)`; si la velocidad llega > 1 la divide entre 127 (el contrato del adaptador es enviar **0..1**).
4. `ModularSession::enqueueNoteOn` valida y empuja un `SessionControlEvent` en una cola SPSC de 256 eventos. El callback de audio la vacía (`drainControlEvents`) y llama a `MidiCvModule::noteOn(note, vel)`.
5. `noteOff`, `allNotesOff` (panic), `pitchBend` y `modWheel` siguen el mismo camino. El MIDI externo del host entra por `processBlock(buffer, midiMessages)` y usa `dispatchRealtime*`, que salta la cola y escribe directo en el hilo de audio.

### 2.2. Navegador (WASM)

`BridgeWasm` envía `NOTE_ON`, `NOTE_OFF`, `ALL_NOTES_OFF`, `SET_PARAM`, `SET_TRANSPORT` y `SYNC_GRAPH` al `AudioWorkletNode`. `assignMacro`, `setMacroValue` y `onMacroValues` son **stubs vacíos**: el bus de notas funciona, el de macros no.

La entrada WebMIDI solo está implementada en `BridgeWasm._handleMidiBytes`: note on/off y CC 120/123 (panic). **No** traduce pitch bend ni CC1; el pitch bend y la modulación tienen que venir de la UI.

### 2.3. Mensajes disponibles en el bus

| Llamada de `audioController` | Rango | Nativo | WASM |
| --- | --- | --- | --- |
| `noteOn(note, vel01)` | nota 0..127, vel 0..1 | Sí | Sí |
| `noteOff(note)` | 0..127 | Sí | Sí |
| `pitchBend(v)` | −1..+1 | Sí | Stub |
| `modWheel(v)` | 0..1 | Sí | Stub |
| `panic()` | — | Sí | Sí |
| `setParam(instanceId, moduleId, paramId, value)` | valor real del parámetro | Sí | Sí |
| `setTransport(bpm, playing)` | — | Solo en `bridge`, no expuesto por `audioController` | Stub |
| `assignMacro(i, instanceId, moduleId, paramId, norm01)` | i 1..16 | Sí | Stub |
| `setMacroValue(i, norm01)` | i 1..16, norm 0..1 | Sí | Stub |
| `onMacroValues(cb)` | updates nativos | Sí | Nunca dispara |

Consecuencia: el contrato de las superficies se limita a notas + parámetros. Transporte, reloj y motion necesitan una extensión explícita del controlador (sección 8).

## 3. Inventario de APIs reales

### 3.1. `Pads/MpcPadModal.js`

- Exporta `class MpcPadModal`; importa `MpcPadMatrix`, `DEFAULT_DRUM_KIT`, `ROLL_DIVISIONS`, `resolveRollIntervalMs`, `LEVEL16_TYPES` y `level16Label`.
- Constructor: `new MpcPadModal({ partIndex, locale, inputQuantize, level16Type, bpm, mode, fullLevel, drumKit, scale, rootNote, baseOctave, ... })`.
- Callbacks: `onPadTrigger(part, padIndex, note, velocity0to127, meta, inputQuantize)`, `onPadRelease(part, padIndex, note, meta)`, `onPadParamPreview(part, { note, modKey, modNorm, vel })`, `onInputQuantizeChange(q)`, `onOpen(part)`, `onClose()`.
- Métodos: `open(part)`, `close()`, `toggle(part)`, `isOpen()`, `getPart()`, `syncPart(part, partState)`, `highlightNote(note, active)`, `setBpm(bpm)`, `get/setInputQuantize(q)`, `get/setLevel16Type(t)`, `setLocale(locale)`, `destroy()`.
- El roll (Note Repeat) se genera **dentro** del modal con `setInterval` y pares `onPadTrigger`/`onPadRelease`; el adaptador no debe re-muestrear.
- En modo `chords`, cada pad dispara varias notas (`meta.notes`), y `MpcPadMatrix` emite un trigger y un release por cada una.

### 3.2. `Arpeggiator/GrooveArpeggiatorModal.js`

- Exporta `class GrooveArpeggiatorModal`.
- Constructor: `{ partIndex, locale, stepCount (8|16|32), initialState, motifs, onPrintToSeq, onLoadPreset, onSavePreset, onStepChange, onParamChange, onReset, onOpen, onClose }`.
- `onParamChange(part, key, value)` con `key` en `enabled`, `keySync`, `velGate`, `motif`, `pattern`, `rate`, `octaves`, `gate`, `swing`, `latch`, `steps`.
- `onStepChange(part, stepIndex, on)` solo al editar la rejilla; no hay reloj ni disparo de notas.
- Métodos: `open/close/toggle/isOpen/getPart/syncPart(part, statePatch)/setActiveStep(i)/reset()/setModeOptions(patch)/setLocale/destroy`.
- Estado canónico: `DEFAULT_ARP_STATE` (32 pasos), `ARP_MOTIFS` (12), `ARP_RATES` (6), `ARP_PATTERNS` (64 + none), `ARP_LATCH_MODES` (3).

### 3.3. `PerformanceDeck/performanceDeck.js`

- Exporta `class PerformanceDeck`; el mapa vive en `performanceMapStore.js` (`PERF_MACRO_COUNT = 10`).
- Constructor: `new PerformanceDeck(container, { spec, map, values, layout: 'overlay'|'modeless', pinned, pinLabel, accentColorVar, domPrefix, inlineEdit, hasStickToolbar, hasFooterSlot, hasPinToggle, hasVoiceLimit, voiceLimit, maxVoices, ... })`.
- Callbacks relevantes: `onParamChange(paramId, curvedValue, slotIndex, text)`, `onMacroChange(slotId, raw, text)`, `onControllerDepthChange(slotId, raw)`, `onStickChange(layer, { x, y })`, `onMapChange(map, reason)`, `onPresetAction(action, map)`, `onClose`, `onVoiceLimitChange`.
- Slots: 10. Con `map`, los 10 son destinos de parámetro y emiten `onParamChange`. Sin `map` (modo legado): slots 0..3 emiten `onMacroChange(slot.id, raw, txt)` y 4..9 `onControllerDepthChange(slot.id, raw)` (raw −1..+1).
- El XY emite `onParamChange` para sus dos ejes **y** `onStickChange`; coordenadas 0..1.
- Métodos: `open/close/toggle/destroy`, `setEngineContext({ spec, map, values, badge, title, ... })`, `setSlotValue(i, norm01, text)`, `updateMacro(macroId, rawValue)` (solo slots 0..3), `updateControllerDepth(id, depth)`, `setStickPosition/setStickLabels/setStickLayer`, `setVoiceLimit`, `setPinned`, `setAutomationOverride`, `setEditMode`, `setLearnTarget`, `completeLearn(paramId)`, `syncTheme`.

### 3.4. `PianoRoll/pianoRollModal.js`

- Exporta `class PianoRollModal`.
- Constructor: `{ partIndex, bridge, onPatternChange, onMotionPlayback, onNotePreview, onExportMidi, onClose, onNotice, locale, bars, ppq (96), mode, initialNotes, playableRange, drumMap, automationTargets, swing, recordMode, onOpenGroove }`.
- `bridge` es duck-typed y el modal llama a: `noteOn(channel, midi, vel01)`, `togglePlay()`, `stop()`, `setRecording(bool)`, `setBars(n)`, `setSwing(v)`, `recordMotion(paramId, tick, value)`.
- Métodos: `open/close/toggle/isOpen`, `setLocale`, `setPartIndex`, `setPlayhead(tick)`, `setPlaying`, `isRecording/setRecording/setRecordMode`, `recordNoteOn(midi, vel0to127, quantizeGrid)`, `recordNoteOff(midi)`, `setZoom`, `setMode`, `setDrumMap`, `setPlayableRange`, `setWavePeaks`, `setAutomationTargets`, `setNotes/getNotes`, `getSequence()`, `loadSequence(seq)`, `destroy()`.
- `onPatternChange(sequence)` se dispara en cada edición y grabación; `sequence = { bars, ppq, mode, notes, motion }`.
- Desajustes reales: el preview llama `bridge.noteOn(0, midi, vel/127)` con **tres argumentos** (canal 0) y `audioController.noteOn` acepta dos; el modal usa `this.inputQuantize` sin inicializar en el constructor, así que la grabación debe pasar siempre el tercer argumento.

### 3.5. `ChordMemory/index.js`

- Reexporta `ChordModal` y el contrato `CHORD_ROOT_KEYS` (12), `CHORD_TYPES` (12), `DEFAULT_CHORD_STATE`, `createDefaultPolyMap`.
- `ChordModal({ locale, container, initialState, onLoadFromHw, onSendToHw(state), onParamChange(key, value), onPolyChange(key, { root, type }), onOpen, onClose })`.
- Con `container` funciona embebido; sin él crea un diálogo modeless.
- Métodos: `open(mode)`, `close()`, `toggle(mode)`, `isOpen()`, `setMode('chord'|'poly')`, `syncState(patch)`, `setLocale`, `destroy()`.
- El modal **no genera notas**: solo publica `chordEnabled`, `chordRoot`, `chordType`, `polyEnabled`, `polyMap[12]` y el modo. La expansión de intervalos es responsabilidad del adaptador.

## 4. Contrato de conexión por superficie

### 4.1. Adaptador común

```js
// SurfaceMidiAdapter: una instancia por parte; nunca llama al bridge directamente.
const midi = {
  noteOn(note, vel01) { if (vel01 > 0) audioCtrl.noteOn(note, Math.min(1, Math.max(0, vel01))); },
  noteOff(note) { audioCtrl.noteOff(note); },
  panic() { audioCtrl.panic(); owned.clear(); },
  owned: new Set(),
};
```

Reglas:

- Velocidad normalizada 0..1; los pads entregan 0..127 y el adaptador divide.
- Llevar un registro de notas activas por superficie para no enviar note-off huérfanos y para liberar todo al cerrar el modal, cambiar de parte o perder foco.
- `audioController` descarta eventos si `state !== 'running'`; la UI debe abrir el audio antes de mostrar las superficies o indicar el estado.
- El bus no tiene canal: dos partes que suenen a la vez necesitan dos grafos/instancias, no dos canales MIDI.

### 4.2. Pads

```js
const pads = new MpcPadModal({
  partIndex, locale, bpm: transport.bpm,
  onPadTrigger: (part, idx, note, vel, meta) => {
    midi.noteOn(note, vel / 127);
    midi.owned.add(note);
    if (meta?.modKey && meta.modKey !== 'velocity') {
      applyLevel16(meta.modKey, meta.modNorm); // setParam, no hay mensaje de bus para timbre
    }
  },
  onPadRelease: (part, idx, note) => { midi.noteOff(note); midi.owned.delete(note); },
  onInputQuantizeChange: (q) => pianoRoll.setInputQuantize?.(q),
});
```

- El roll ya emite pares trigger/release: conectarlo tal cual.
- `syncPart(part, partState)` al cambiar de parte; `setBpm` cuando cambie el transporte.
- `highlightNote(note, active)` para reflejar MIDI externo.
- Al cerrar: `pads.close()` detiene los rolls y emite los releases pendientes; aun así, `midi.panic()` como red de seguridad.

### 4.3. Arpegiador

Hoy es **solo interfaz + estado**. No existe scheduler ni motor que convierta `steps` en notas, y el bus no transporta reloj. Contrato propuesto antes de conectarlo:

1. El host expone `transport: { bpm, playing, ppq, tick }` (nativo ya lo tiene en `processBlock`; WASM necesita `SET_TRANSPORT` y un contador de bloques).
2. El adaptador mantiene el conjunto de notas retenidas por el teclado/pads y, en cada división (`rate`), calcula el siguiente paso activo (`steps`, `octaves`, `gate`, `swing`, `latch`).
3. Cada paso emite `noteOn` y programa `noteOff` con `gate%` de la división; `latch` retiene las notas base hasta el siguiente acorde.
4. `setActiveStep(i)` se llama desde el reloj para pintar el paso.
5. `onPrintToSeq(part, state)` vuelca el patrón al `PianoRollModal` como notas (misma rejilla de 32 pasos), sin pasar por el bus.

Mientras (2) no exista, el modal solo debe persistir su estado por parte y no conectarse a `audioCtrl`.

### 4.4. Piano Roll

El modal espera un objeto con más superficie que `audioController`; hay que envolverlo:

```js
const pianoBridge = {
  noteOn: (_channel, midiNote, vel01) => midi.noteOn(midiNote, vel01),
  togglePlay: () => transport.toggle(),
  stop: () => { transport.stop(); midi.panic(); piano.setPlaying(false); },
  setRecording: (on) => transport.setRecording(on),
  setBars: (bars) => transport.setBars(bars),
  setSwing: (swing) => transport.setSwing(swing),
  recordMotion: (paramId, tick, value) => motionQueue.push({ paramId, tick, value }),
};
```

- `togglePlay`/`stop` deben gobernar el transporte real y llamar `piano.setPlaying(...)`; `setPlayhead(tick)` se alimenta del reloj a `ppq = 96`.
- Grabación: el adaptador escucha el MIDI de entrada y llama `recordNoteOn(note, vel0to127, pads.getInputQuantize())` / `recordNoteOff(note)` mientras `isRecording()`. El modal no se auto-alimenta.
- `onPatternChange(sequence)` → persistir el patrón de la parte; `onExportMidi(sequence)` → exportador.
- `onMotionPlayback` y `recordMotion` no tienen mensaje en el bus: quedan como cola local hasta que exista `setMotion`/automatización por parámetro.
- Al cambiar de parte: `setPartIndex(part)` **no** recarga datos; hay que llamar `loadSequence(secuenciaDeLaParte)`.

### 4.5. Chord Memory

```js
const chord = new ChordModal({
  locale,
  initialState: chordStateByPart[part],
  onParamChange: (key, value) => { chordStateByPart[part][key] = value; },
  onPolyChange: (key, entry) => { chordStateByPart[part].polyMap[key] = entry; },
  onSendToHw: (state) => sysex.sendChordState(state),
  onLoadFromHw: () => sysex.requestChordState(),
});
```

Expansión en el adaptador (no en el modal):

- `chordEnabled`: al recibir `noteOn(base)`, `notas = [base + i for i in CHORD_TYPES[chordType].intervals]`, limitadas a 0..127; guardar `base → notas` para emitir los note-off exactos.
- `polyEnabled`: usar `polyMap[base % 12]` (`root`, `type`) para elegir intervalos; `type 0` ("Memory") equivale a la nota raíz sola.
- `chordRoot`/`chordType` son estado, no transposición automática de lo que llega del teclado: el adaptador decide si el pad/teclado ya trae la fundamental.
- El modal no gestiona note-off: el registro de notas activas sigue siendo del adaptador.

### 4.6. Performance Deck

Dos modos excluyentes:

- **Parámetros directos (WASM y nativo sin macros):** `onParamChange(paramId, raw, slotIndex)` → `audioCtrl.setParam(instancia, modulo, paramId, raw)`. Es el modo que ya usa `rackState` para knobs.
- **Macros (solo nativo):** sección 5. El deck no debe llamar `setParam` para un slot ligado a macro, o el valor se aplica dos veces (una por APVTS y otra directa).

El XY puede quedarse siempre en parámetros directos: mueve dos destinos a la vez y no consume canales de macro.

## 5. PerformanceDeck ↔ 16 macros VST3

### 5.1. Mapa de páginas

`PERF_MACRO_COUNT = 10`, así que las 16 macros se reparten en dos mapas del deck:

| Página | Slot del deck | Macro APVTS | Uso |
| --- | --- | --- | --- |
| A | 0..9 | `macro_1`..`macro_10` | 10 knobs visibles |
| B | 0..5 | `macro_11`..`macro_16` | segunda página vía `setEngineContext({ map })` |
| B | 6..9 | — | deshabilitados (`enabled: false`) |

El cambio de página no es una API del deck: se construye un segundo `map` con `buildDefaultPerformanceMap(spec)` y se cambian los `targets`/etiquetas, luego `deck.setEngineContext({ map, values })`. Los knobs se remontan y `updateMacro` deja de servir para la página B (solo busca slots 0..3); para feedback usar `setSlotValue`.

### 5.2. Asignación (una vez por cambio de mapa)

```js
const PAGE_SIZE = 10;
const base = page === 'B' ? 10 : 0;

function syncDeckMacros(map) {
  for (let slot = 0; slot < 10; slot++) {
    const macro = base + slot + 1;
    const target = map.macros[slot]?.enabled ? map.macros[slot].targets?.[0] : null;
    if (!target) { audioCtrl.assignMacro(macro, '', '', '', -1); delete macroMap[`macro_${macro}`]; continue; }
    const inst = findInstanceForParam(target.paramId);
    const def = specsById.get(inst.moduleId)?.params?.[target.paramId];
    const norm = deck.values[target.paramId] ?? 0;
    audioCtrl.assignMacro(macro, inst.instanceId, inst.moduleId, target.paramId, norm);
    macroMap[`macro_${macro}`] = { instanceId: inst.instanceId, paramId: target.paramId };
  }
}
```

`audioController.assignMacro` traduce `instanceId → instanceKey` y `paramId → enum` y llama `bridge.assignMacro`. En nativo eso llega a `assignMacroTarget`, que registra el destino en `MacroTargetTable` y aplica el `norm01` inicial. `macroMap` debe mantenerse sincronizado porque `buildSyncGraphPayload` lo usa para reenviar las macros al grafo.

### 5.3. Giro y automatización

1. El usuario mueve un knob. `PerformanceDeck` actualiza `deck.values[paramId] = norm` y llama `onParamChange(paramId, raw, slot)`.
2. El adaptador calcula `macro = base + slot + 1` y llama `audioCtrl.setMacroValue(macro, deck.values[paramId])` (no `setParam`).
3. Nativo: `setMacroValueFromUi` hace `setValueNotifyingHost` sobre `macro_N`; el host graba automatización. `parameterChanged` lee `MacroTargetTable`, denormaliza con la spec y llama `session_.setParam`. Si el cambio no vino de la UI, marca la macro sucia.
4. El editor drena las macros sucias y emite `macroValues` con `{ macroIndex, instanceKey, paramId, value, norm01 }`.
5. `BridgeNative` lo entrega a `onMacroValues`; `audioController` lo traduce de vuelta a `instanceId`/`paramId`. El adaptador busca el slot de la macro y hace `deck.setSlotValue(slot, norm01)` + actualiza `inst.params` sin reenviar `setMacroValue`.

Reglas para evitar bucles y dobles escrituras:

- `setMacroValue` nunca se llama desde el feedback de `onMacroValues`.
- Un slot con macro asignada no llama `setParam`; uno sin macro, sí.
- Al desasignar: `assignMacro(macro, '', '', '', -1)`, borrar `macroMap[macro_N]` y deshabilitar el slot.
- El feedback nativo llega también cuando el host automatiza: el deck debe reflejarlo con `setSlotValue` (no `updateMacro`, que exige `slot.index < 4` y valor denormalizado).
- En WASM no hay feedback ni `assignMacro` real: Feature-detect con `audioCtrl.isNative()`; si es falso, usar el modo de parámetros directos y no mostrar la página de macros como funcional.

### 5.4. Persistencia

`macroMap` (`macro_1`..`macro_16` con `{ instanceId, paramId }`) es la fuente para `syncGraph` y para el estado del patch (`rackState.cloneState`). El mapa visual del deck (`map`) es independiente: guarda etiquetas, rangos e inversión. Al cargar un patch hay que reconstruir ambos y reasignar con `syncDeckMacros`.

## 6. Transporte, reloj y grabación

- **Nativo:** `processBlock` lee `getPlayHead()` y llama `session_.setTransport(bpm, playing)` en cada bloque; el BPM del host manda. La UI no necesita enviarlo, pero `audioController` no lo expone para las superficies.
- **WASM:** `BridgeWasm.setTransport` existe, pero nadie lo llama desde `audioController`; no hay playhead. El arp y el piano roll necesitan un reloj propio (contador de bloques o `performance.now()` corregido) y enviar `SET_TRANSPORT`.
- **Grabación del piano roll:** requiere que el adaptador alimente `recordNoteOn/Off` desde el MIDI de entrada, con `currentTick` actualizado por `setPlayhead`.
- **Pads → piano roll:** `onPadTrigger` puede alimentar la grabación si `pianoRoll.isRecording()`; usar la cuantización del pad (`inputQuantize`) como tercer argumento.

## 7. Ciclo de vida y seguridad de notas

1. Una instancia de cada modal por parte; reutilizarla y llamar `syncPart`/`loadSequence` al cambiar, no recrear en cada click.
2. El adaptador mantiene `owned: Set<number>` por superficie. `noteOff` solo si la nota está en el set; `panic()` lo vacía.
3. Cerrar un modal: primero detener rolls/transporte, luego liberar notas, luego `destroy()`.
4. `window.blur`, `Escape` y `panic` del transporte llaman `midi.panic()`; el `MpcPadModal` ya detiene rolls en `close()`.
5. Cambio de patch o de grafo: `panic()` antes de `syncRack`, para que el `MidiCvModule` nuevo no herede notas activas.
6. Pads en modo `chords` y ChordMemory pueden solapar notas: el set debe contar referencias o guardar `base → [notas]` para no apagar una nota que otro pad sigue usando.

## 8. Huecos y decisiones pendientes

| # | Hueco | Impacto | Decisión |
| --- | --- | --- | --- |
| 1 | No hay motor de arpegio ni reloj en el bus | `GrooveArpeggiatorModal` no suena | No conectarlo hasta definir `transport.tick` |
| 2 | `PianoRoll` llama `bridge.noteOn(canal, nota, vel)` y `audioController.noteOn(nota, vel)` | Preview con argumentos corridos | Adaptador de 3 argumentos en el contrato |
| 3 | `recordMotion` no existe en el bus | Motion del piano roll no se reproduce | Cola local; futuro `setMotion` |
| 4 | Macros WASM no-op | Deck sin macros en navegador | Degradar a `setParam` |
| 5 | `audioController` no expone `setTransport` | Sin BPM/transporte para arp/roll | Extender el controlador o usar `bridge` |
| 6 | Bus sin canal/aftertouch/MPE | Parts simultáneas y expresividad limitadas | Una instancia de grafo por parte |
| 7 | `PianoRoll` no inicializa `inputQuantize` | Grabación sin cuantización | Pasar siempre el tercer argumento |
| 8 | `updateMacro` solo cubre slots 0..3 | Feedback de página B | Usar `setSlotValue` |
| 9 | 16-Levels de pads no tiene mensaje de bus | Tune/Cut/Dec/Att no llegan al DSP | Mapear a `setParam` del módulo destino |

## 9. Verificación del contrato

`scripts/fase2_surfaces_contract.test.mjs` comprueba, sin importar los módulos (evita depender del DOM):

- que existen los cinco ficheros de superficie y sus contratos auxiliares;
- que cada uno exporta los símbolos esperados (`MpcPadModal`, `GrooveArpeggiatorModal`, `PerformanceDeck`, `PianoRollModal`, `ChordModal` y las constantes de sus contratos);
- que siguen presentes los hooks usados por este documento (`onPadTrigger`, `onPadRelease`, `onParamChange`, `onMacroChange`, `onControllerDepthChange`, `recordNoteOn`, `recordNoteOff`, `getSequence`, `onSendToHw`);
- que `PERF_MACRO_COUNT` sigue siendo 10 y el contrato de acordes mantiene 12 raíces y 12 tipos;
- que este documento menciona la cadena completa, las 16 macros y los métodos de asignación;
- la higiene de ambos ficheros nuevos (< 200 líneas, LF, sin BOM).

Comando:

```bash
node --test scripts/fase2_surfaces_contract.test.mjs
```

Resultado esperado: todos los tests en verde y 0 fallos. Los desajustes de las secciones 4.4 y 8 se documentan como contrato pendiente, no como fallo del test.
