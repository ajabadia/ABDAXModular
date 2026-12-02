# 12 · Motor de Grafo Modular C++20, Estándar Eléctrico y Tiempo Real

Especificación interna del motor de audio de **`ABDAXModular`** (`Source/Core/`), redactada el **2 de diciembre de 2026** cumpliendo íntegramente `CALIDAD_Y_ESTANDARES_VST3.md` (`docs/11`) e `ISoundEngine.h` de `ABDShared`.

---

## 12.1 Estándar eléctrico interno (`ABDAXModular`)

Para que cualquier módulo nuevo o primitivo de `ABDShared` encaje sin sorpresas al parchear, todas las señales en los cables siguen una escala normalizada única en `float`:

| Tipo de puerto (`PortType`) | Rango nominal | Equivalencia Eurorack | Reglas de interpretación |
|---|---|---|---|
| `audio` | `[-1.0f, +1.0f]` | `±5 V` | Headroom interno sin recorte hasta `±4.0f`; `audio_out` aplica `masterSoftClip` (`tanh`, con bypass) al final |
| `cv` (Tono `V/Oct`) | `[-5.0f, +5.0f]` | `1 V / octava` | `0.0f = C4 (261.6256 Hz, MIDI 60)`. Conversión vía `DspMath::fastExp2` (sin `libm`): `f = 261.6256f * fastExp2(v_oct)` |
| `cv` (Modulación) | `[-1.0f, +1.0f]` o `[0.0f, +1.0f]` | `±5 V` / `0..+5 V` | LFO bipolar en `[-1, +1]`; envolventes (`adsr`) y velocidad (`vel`) en `[0, +1]` |
| `gate` | `0.0f` / `1.0f` | `0 V` / `+5 V` | Histéresis *Schmitt-trigger*: sube en `>= 0.5f`, baja en `<= 0.1f` (inmune a ruido) |
| `trig` | `0.0f` / `1.0f` | Pulso `+5 V` | Pulso de `1.0 ms` (`max(1, round(0.001 * sr))` muestras); detección por flanco de subida `>= 0.5f` |

---

## 12.2 Procesado por sub-bloques de `16` muestras y Buses Polifónicos (`1..16` ch)

### Por qué sub-bloques fijos de `kSubBlockSize = 16` muestras
El DAW puede llamar a `processBlock()` con cualquier tamaño de bloque (`0`, `37`, `64`, `512`, `4096` muestras). Internamente, el motor trocea cada llamada en **sub-bloques de como máximo `16` muestras** (`0.33 ms` a 48 kHz — exactamente el mismo `BUFSIZE = 16` que Axoloti Core):

1. **Cero redimensionados en tiempo real:** Los buffers de `PortBus` tienen tamaño fijo `kMaxPolyChannels × kSubBlockSize` (`16 × 16` floats = **1 KB por puerto**), reservado una sola vez fuera del hilo de audio.
2. **Alineación con caché L1:** Un patch entero de 20 módulos cabe cómodamente en caché L1.
3. **Realimentación (*feedback*) musical y determinista:** Un bucle cerrado entre módulos introduce exactamente `1` sub-bloque (`0.33 ms`) de retardo, igual que en el hardware Axoloti.

### Propagación de canales polifónicos (Estilo VCV Rack)
```cpp
namespace abd::axmod {

inline constexpr int kMaxPolyChannels = 16;
inline constexpr int kSubBlockSize    = 16;

struct PortBus
{
    alignas(32) float data[kMaxPolyChannels][kSubBlockSize] {};
    int numChannels = 1; // 1..kMaxPolyChannels
};

}
```
- **Fuentes (`midi_cv`):** Escriben `voices` canales (`1` en Fase 1; `1..16` al activar polifonía en Fase 2).
- **Procesadores (`vco`, `vcf`, `vca`, `adsr`, `mixer`):** Sus canales activos son `max(inBus.numChannels)` entre sus entradas conectadas (o `1` si no tienen entradas).
- **Broadcast automático mono → poli:** Si un módulo procesa `N` voces y una entrada de modulación (p. ej. `lfo` en `vcf.cutoff_cv`) trae `1` canal, ese canal `0` modula a las `N` voces sin que el usuario tenga que duplicar LFOs.
- **Reducción en `audio_out`:** Suma los `N` canales activos a `outL` / `outR` con control de ganancia y limitador suave `masterSoftClip`.

---

## 12.3 Compilador Topológico, Bucles de Realimentación y Rutas `normalled`

Cada vez que el usuario añade/borra un módulo o conecta/desconecta un cable (en el hilo de mensaje), `GraphCompiler::compile()` construye un **`const CompiledPatchPlan`** inmutable en 4 pasos:

1. **Resolución estática de entradas (regla 1 cable/entrada + `normalled`):**
   Para cada puerto de entrada `(instancia, portId)`, el compilador elige su buffer fuente **una sola vez al compilar**:
   - **Prioridad 1:** Cable manual activo (`normalled == false`).
   - **Prioridad 2:** Cable normalizado trasero (`normalled == true`, para presets semimodulares tipo Neutron/MS-20).
   - **Prioridad 3:** Puntero al bus constante `kZeroBus` (silencio `0.0f`, `numChannels = 1`).
   > En el hilo de audio **no existe ningún `if` de enrutado ni búsqueda en mapas**: cada paso lee directamente sus punteros `const PortBus*`.
2. **Ordenación topológica (Algoritmo de Kahn):**
   Calcula el grado de entrada de cada instancia y emite el orden de ejecución óptimo de fuentes hacia `audio_out`.
3. **Ruptura determinista de ciclos (*Feedback Loops*):**
   Si el patch contiene un bucle cerrado (p. ej. `vcf → mixer → vcf` o FM cruzada `vco1 ↔ vco2`), el compilador **no falla ni bloquea**: rompe el ciclo eligiendo la arista añadida más recientemente, la marca como `isFeedbackEdge = true` y le asigna el buffer del sub-bloque anterior (`16` muestras = `0.33 ms`), protegido con DC-blocker y clamp `[-4.0f, +4.0f]` para impedir divergencias a `NaN`/`Inf`.
4. **Preservación de estado DSP vivo + Micro-rampa:**
   Las instancias de módulos que siguen presentes entre el plan antiguo y el nuevo **mantienen su estado interno DSP** (fase de osciladores, filtros y envolventes) para que añadir un módulo nuevo o conectar un cable en otro punto no corte el sonido en curso. Al cambiar el plan, las entradas cuyo cable haya cambiado aplican una micro-rampa de `5 ms` para evitar chasquidos.

---

## 12.4 Publicación Lock-Free (RCU por Generaciones — `0 allocs` en Audio)

Cumpliendo `CALIDAD_Y_ESTANDARES_VST3.md` §1.2.3, el hilo de audio jamás toma locks ni ejecuta `delete`:

```mermaid
sequenceDiagram
    participant UI as "Hilo de Mensaje (UI / Bridge)"
    participant Atom as "Atomics (livePlan_ / consumedGen_)"
    participant Audio as "Hilo de Audio (processBlock)"

    UI->>UI: "Compila const CompiledPatchPlan (gen = N)"
    UI->>Atom: "livePlan_.store(planN, release)"
    UI->>UI: "Encola planAnterior en retiredPlans_ (retirado en gen N)"
    Audio->>Atom: "plan = livePlan_.load(acquire)"
    Audio->>Audio: "Procesa sub-bloques de 16 muestras (0 allocs)"
    Audio->>Atom: "consumedGen_.store(plan.gen, release)"
    Note over UI: "Timer 20 Hz en hilo de mensaje"
    UI->>Atom: "g = consumedGen_.load(acquire)"
    UI->>UI: "Destruye solo planes retirados con gen <= g"
```

- **Micro-rampa de transición:** Al detectar que `plan->generation != lastGeneration_`, el motor aplica una rampa de seguridad de `5 ms` en las entradas cuyo cable haya cambiado, evitando chasquidos audibles al enchufar o desenchufar cables en vivo.

---

## 12.5 Colas Lock-Free, Diagnóstico 440 Hz y Telemetría

1. **UI → Audio (100% `trivially_copyable`, verificado con `static_assert`):**
   - `MidiFifo` (`juce::AbstractFifo`, `QueuedMidiPacket { uint8_t data[256]; int32_t numBytes; int32_t sampleOffset; }`).
   - `ParamFifo` (`juce::AbstractFifo`, `ParamChangeCommand { uint32_t instanceSlot; uint16_t paramLocalIdx; float value; }`).
   - `std::atomic<uint32_t> controlFlags_`: `kFlagPanic` (`1 << 0`), `kFlagAllNotesOff` (`1 << 1`), `kFlagDiag440Hz` (`1 << 2` — inyector de tono de diagnóstico 440 Hz en salida para verificar cadena de audio independientemente del patch).
2. **Audio → UI (Sin locks):**
   - `ABDShared::ScopeCore::ScopeTap` para `vu_scope` y salida maestra.
   - `abd::synth::AudioThreadSnapshot<RackTelemetrySnapshot>` (doble buffer SPSC) con RMS L/R, flags de clip, LEDs de puerta/LFO y carga real de CPU medida en microsegundos sobre presupuesto de bloque.

---

## 12.6 Envoltorio `ISoundEngine` (`ABDShared/Code/SynthEngines/ISoundEngine.h`)

El núcleo `AxModularEngine` no incluye ninguna cabecera de JUCE y se expone mediante `AxModularSoundEngine : public abd::engines::ISoundEngine` (`ABDShared/Code/SynthEngines/ISoundEngine.h`):

| Método de `ISoundEngine` | Implementación en `AxModularSoundEngine` |
|---|---|
| `prepare(sr, maxBlock)` / `reset()` | Pre-reserva todos los `PortBus`, inicializa los primitivos `ABDShared` y `ScopedNoDenormals` |
| `noteOn` / `noteOff` / `allNotesOff` / `setSustainPedal` | Inyecta eventos al módulo `midi_cv` activo del patch |
| `setTransportContext(ctx)` | Propaga `bpm`, `pitchBendSemitones`, `modWheel01` y `aftertouch01` a `midi_cv` y LFOs sincronizados |
| `serializeStateJson()` / `deserializeStateJson()` | Lee y escribe directamente el formato **`.abdmod`** (`docs/09`) |
| `renderBlock(outL, outR, numSamples)` | Ejecuta el plan RCU vigente en sub-bloques de 16 muestras y escribe el par estéreo maestro |

Esto garantiza que el **mismo código exacto** (`DspSources.cmake`) corra en el plugin **VST3/Standalone de JUCE 9**, en `ABDAXModular_Tests`, en `ABDAXModular_Benchmarks` (`0 allocs` interceptando `operator new`) y como instrumento embebible en **`ABDMCX0X`**.
