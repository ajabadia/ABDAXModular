# Arquitectura de Ruteo Multipuerto (MIDI y Audio) — Fase 2

Este documento define el modelo de ruteo multipuerto para **ABDAXModular** (Standalone / VST3 / WebAudio) por instancia de módulo y por superficie de control.

## 1. Principios de diseño

1. **Separación entre puerto físico y parámetro DSP**: los parámetros del grafo (`channel`, `voices`, `gain`) viven en `ModuleSpecs.gen.h`, mientras que el enlace a dispositivos físicos (`portId`, `channelPair`) se almacena en la capa de enrutamiento del patch (`.abdmod`).
2. **Retrocompatibilidad**: si un patch antiguo no define `routing`, todas las instancias `midi_cv` reciben de todos los puertos MIDI activos (`portId: "*"`, `channel: "all"`), `audio_in` lee el par `1-2` y `audio_out` escribe en el par `1-2`.
3. **Resolución tolerante a desconexión**: se persiste tanto `portId` como `portName` para re-vincular automáticamente cuando cambia el identificador USB/OS del dispositivo.

## 2. Esquema en `.abdmod` (`patch.routing`)

```json
{
  "routing": {
    "midiInputs": {
      "inst_midi_1": { "portId": "dev_arturia_keystep", "portName": "KeyStep 37", "channel": 1 },
      "inst_midi_2": { "portId": "*", "portName": "All Inputs", "channel": 2 }
    },
    "midiOutputs": {
      "inst_midi_out_1": { "portId": "dev_ksoloti", "portName": "Ksoloti Core", "channel": 1 }
    },
    "audioInputs": {
      "inst_ain_1": { "channelPair": [0, 1], "label": "In 1-2" }
    },
    "audioOutputs": {
      "inst_aout_1": { "channelPair": [0, 1], "label": "Main 1-2" },
      "inst_aout_2": { "channelPair": [2, 3], "label": "Aux 3-4" }
    },
    "surfaces": {
      "keyboard": { "target": "all", "channel": 0 },
      "pads": { "target": "inst_midi_2", "channel": 9 },
      "seq": { "target": "inst_midi_1", "channel": 0 },
      "midiLearn": { "portId": "*", "channel": "any" }
    }
  }
}
```

## 3. Ruteo MIDI por instancia y superficie

| Origen | Destino | Regla de filtrado |
| :--- | :--- | :--- |
| Hardware WebMIDI (`BridgeWasm`) | `midi_cv` / `midiLearn` | `BridgeWasm` propaga `{ channel, cc, value01, portId, portName }`. El router filtra por `portId` (o `"*"`) y `channel` (1..16 o `"all"`). |
| Hardware Nativo (`BridgeNative` / JUCE) | `midi_cv` / `midiLearn` | `PluginProcessor` / `StandaloneMidiRouter` etiqueta cada `MidiMessage` con `portId` del `MidiInputCallback` y reenvía CCs al WebView (`type: "midiCc"`). |
| Superficies (`keyboard`, `pads`, `seq`, `arp`) | `target` (`"all"` o `instanceId`) | Permite dirigir el secuenciador a una voz (`inst_midi_1`) mientras el teclado toca otra (`inst_midi_2`) en canales distintos. |

## 4. Ruteo Audio multipuerto (`audio_in` / `audio_out`)

- **WASM (`AudioWorklet`)**: limitado por WebAudio estándar a 1 bus estéreo de entrada y 1 de salida (`channelPair: [0, 1]`). Las instancias secundarias con `channelPair` > `[0, 1]` se mezclan o se silencian con aviso en UI.
- **Nativo (JUCE Standalone / VST3)**:
  - `BusesProperties` declara múltiples buses estéreo auxiliares (`Main 1-2`, `Aux 3-4`, `Aux 5-6`, `Aux 7-8`).
  - Cada instancia `audio_in` / `audio_out` recibe un `channelPair: [L, R]` en el mensaje `SYNC_GRAPH` (campo `busPair`).
  - El motor DSP lee/escribe directamente sobre los punteros de canal asignados del `AudioBuffer<float>` del host sin copiar buses no utilizados.

## 5. Plan de implementación incremental

1. **Fase 2A (completada)**: `BridgeWasm` y `BridgeNative` exponen `onMidiCc` con `portId`/`portName`/`channel`, y `.abdmod` persiste `surfaces.midiLearn`.
2. **Fase 2B (completada)**: `routingStore.mjs` (`window.__abdmSurfaces.routing`) y `routingModal.mjs` (`Rack -> Ruteo Multipuerto...`) permiten asignar puerto/canal por `midi_cv`, par estéreo por `audio_in`/`audio_out` y destino/canal por superficie, guardándolo en `.abdmod`.
3. **Fase 2C (pendiente)**: ampliar `SYNC_GRAPH` y `abdm_graph_processor` en C++ / `ModularSession` para aplicar en el motor de audio/MIDI el enrutamiento `instanceKey -> midiPort/channel` y `instanceKey -> audioChannelPair`.
