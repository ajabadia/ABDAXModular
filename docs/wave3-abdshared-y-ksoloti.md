# Wave 3A · ABDShared/Code ↔ Ksoloti index (ksoloti_index.json)

Este documento cruza los seis módulos borrador de **Oleada 3A** (`specs/wave3/*.module.json`) con su origen real en `../ABDShared/Code/` y con el inventario de objetos stock que existe en `specs/ksoloti/ksoloti_index.json`.

El objetivo es dejar claro, antes de cualquier envoltorio modular, qué clase de `ABDShared` alimenta cada manifiesto, qué puertos y parámetros se toman de la cabecera real, y qué perfil de exportación merecen (`desktop_only` o mapeo aproximado a stock Axoloti/Ksoloti), con la nota de `float`-only del contrato de `docs/18`.

## 1 · Origen de cada módulo

| Módulo (spec) | Clase ABDShared | Archivo real | Namespace | Observación |
|---|---|---|---|---|
| `minmg_vco` | `OscVcoMinMg` | `../ABDShared/Code/SynthCore/OscVcoMinMg.h` + `.cpp` y `OscVcoMinMgProfile.h` | `abd::synth` | VCO de rampa, circuito, sierra/triángulo/rectángulo, sin seno. |
| `juno_vcf` | `JunoVCF_ZDF` | `../ABDShared/Code/DspCore/JunoVCF_ZDF.h` | `abd::dsp` | Filtro 4-polo OTA ZDF con compensación HF y saturación de entrada. |
| `tb303_vcf` | `Tb303DiodeLadderFilter` | `../ABDShared/Code/DspCore/DspTb303DiodeLadder.h` | `abd::dsp` | Ladder de diodos TB-303, 2x oversampling y post-HP/notch. |
| `ms20_vcf` | `KorgMS20VCF` | `../ABDShared/Code/DspCore/KorgMS20VCF.h` | `abd::dsp` | Filtro Sallen-Key estilo MS-20, agresivo y con hard-clip opcional. |
| `env_analog` | `EnvelopeAnalog` | `../ABDShared/Code/SynthCore/EnvelopeAnalog.h` + `.cpp` | `abd::synth` | Envolvente ADSR con curvatura por etapa, loop y drift de tiempo. |
| `lfo_analog` | `LfoAnalog` | `../ABDShared/Code/SynthCore/LfoAnalog.h` + `.cpp` | `abd::synth` | LFO multishape, sincronización BPM, delay, slew, S&H, bypass. |

Para `tb303_vcf`, `env_analog` y `lfo_analog` los headers están en `DspCore/DspTb303DiodeLadder.h` y `SynthCore/EnvelopeAnalog.h` / `SynthCore/LfoAnalog.h`. Por la estructura del repositorio compartido, el catálogo de DSP está en `DspCore/` y el de sintetizadores en `SynthCore/`, no en una carpeta única `DspCore` que contenga las cuatro clases de filtro `JunoVCF_ZDF`, `Tb303DiodeLadder`, `KorgMS20VCF` a la vez.

## 2 · Parámetros y puertos de cada manifiesto

Los valores de `min`/`max`/`default`/`exponent` y las unidades se eligen para reflejar fielmente la API que expone la clase real en su cabecera, no valores genéricos de plantilla.

### minmg_vco

Parámetros:
- `coarse`: `-24..24`, step `1`, `0` (octavas).
- `fine`: `-100..100`, `0` (centavos).
- `pulse_width`: `0.05..0.95`, `0.5`.
- `fm_amount`: `0..1`, `0`, exponent `2`.
- `current`: `0..1`, `0`, unidades `A` (mapping de la corriente de temporización del perfil).

Puertos:
- `v_oct` (in, cv), `fm` (in, cv), `sync` (in, gate).
- `saw`, `tri`, `pulse` (out, audio).

Clase real expone `setFrequency` / `getFrequency`, `setPulseWidth` / `getPulseWidth`, `setWaveform` / `getWaveform`, `setTimingCurrent` / `getTimingCurrent`, `processSample`, `getPhase`, `getRampVoltage`. No soporta seno. Por eso los tres outputs del manifiesto son sierra, triángulo y pulso.

### juno_vcf

Parámetros:
- `mode`: `0..3`, `0`, choices `LP / HP / BP / Notch` (coincide con `JunoVCFMode`).
- `cutoff`: `20..20000 Hz`, `800`, exponent `3`.
- `resonance`: `0..1`, `0.35`, step `0.001`.
- `drive`: `0..1`, `0`.

Puertos:
- `in` (audio), `cutoff_cv` (cv), `res_cv` (cv), `out` (audio).

La cabecera expone `JunoVCFConfig` con `frequency`, `resonance`, `drive`, `mode`, `usePhaseComp`. Los parámetros del manifiesto se acercan a ese modelo completo, con `resonance` y `drive` como controles continuos.

### tb303_vcf

Parámetros:
- `cutoff`: `20..20000 Hz`, `900`, exponent `3`.
- `resonance`: `0..1`, `0.5`.

Puertos:
- `in` (audio), `cutoff_cv` (cv), `res_cv` (cv), `out` (audio).

El filtro real es mono-modo `LowPass` (`Tb303DiodeLadderFilter::supportsMode` solo lo admite). Por eso no se añade `mode` en este borrador.

### ms20_vcf

Parámetros:
- `mode`: `0..2`, `0`, choices `LP / HP / BP`.
- `cutoff`: `20..20000 Hz`, `1000`, exponent `3`.
- `resonance`: `0..1`, `0.5`.
- `drive`: `0..1`, `0`.

Puertos:
- `in` (audio), `cutoff_cv` (cv), `res_cv` (cv), `out` (audio).

La clase expone `KorgMS20Config` con `frequency`, `resonance`, `drive`, `mode`, `hardClip`. El manifiesto deja `drive` aunque el header lo trate como sobre-distorsión de entrada.

### env_analog

Parámetros:
- `attack`: `0.001..10 s`, `0.01`, exponent `3`.
- `decay`: `0.001..10 s`, `0.3`, exponent `3`.
- `sustain`: `0..1`, `0.7`.
- `release`: `0.001..15 s`, `0.4`, exponent `3`.

Puertos:
- `gate` (in, gate), `env_out` (out, cv).

La clase expone `setParameters(float attack, float decay, float sustain, float release)`, curvatura por etapa, offset de sustain, modulation de curva, time scale, loop, bypass y `nextSample` / `getCurrentLevel`. El manifiesto deja solo el ADSR básico, porque la interfaz Eurorack más natural es gate + envolvente CV.

### lfo_analog

Parámetros:
- `waveform`: `0..6`, `0`, choices `Sine / Triangle / Square / RampUp / RampDown / S&H / S&G`.
- `rate`: `0.02..40 Hz`, `1`, exponent `3`.
- `bipolar`: `0..1`, `1`.
- `depth`: `0..1`, `1`.
- `delay`: `0..5 s`, `0`, exponent `2`.
- `slew`: `0..10 s`, `0`, exponent `2`.

Puertos:
- `v_oct` (in, cv), `fm` (in, cv), `reset` (in, gate), `out` (out, cv).

La clase expone `setRate` / `setWaveform` / `setBipolar` / `setDepth` / `setDelay` / `setSlew` y sincronización BPM y por voz. El manifiesto prioriza el shaping y la envolvente de salida CV.

## 3 · Perfil de exportación y relación con ksoloti_index.json

- Todos los seis borradores llevan `profile: "desktop_only"`.
- `minmg_vco` incluye `export.axoloti` de ejemplo con objeto stock `osc/brds/saw` y `portMap v_oct → pitch, out → saw`, pero esto se marca como mapeo aproximado, no como paridad real. La clase `OscVcoMinMg` no tiene equivalente 1:1 en los objetos indexados: no existe un VCO de rampa con triángulo y rectángulo, sin seno, en `specs/ksoloti/ksoloti_index.json` en este snapshot.
- Los cuatro filtros (`juno_vcf`, `tb303_vcf`, `ms20_vcf`) apuntan a `filter/lowpass` solamente como referencia de mapeo más débil. Ninguno tiene un ladder de diodos ni una respuesta Sallen-Key MS-20 ni un filtro 4-polo ZDF Juno dentro del stock indexado. Para estos tres, el perfil realista es `desktop_only` con nota de diferencia.
- `env_analog` apunta a `env/envelope` como referencia débil. La envolvente real tiene curvatura, offset y loop; el objeto stock indexado no trae esa familia de controles.
- `lfo_analog` apunta a `lfo/square` como referencia débil. El LFO real es multishape, con BPM, delay y slew; el stock no cubre eso.

El procedimiento de decisión es el que dice `docs/wave2-y-ksoloti-mapping.md` (heredado de la estrategia de Oleada 3): si no hay equivalente cercano en el índice y no hay camino claro de reimplementación `float`-only, el manifiesto queda `desktop_only`. Si más adelante se porta la pieza como `.axo` propio en `abdsynths/`, se puede cambiar el perfil a `portable` con mapeo propio.

## 4 · Nota sobre `float`-only y `docs/18`

- La estrategia de `docs/18` dice que las clases existentes en `ABDShared/Code` que dependen de `double` no se reescriben sin necesidad, y que en Oleada 3 se evalúa caso a caso si tienen mapeo stock, versión `desktop_only`, o reimplementación `float` dedicada para `.axo`.
- `minmg_vco` usa `double` en su núcleo y perfil (ver `OscVcoMinMg.h`, `OscVcoMinMgProfile.h`). El objeto resultante no entra en las restricciones de `float`-only de `Source/DSP/Core/PortBus.h` ni de los requisitos del STM32F429 sin más trabajo.
- `juno_vcf`, `tb303_vcf` y `ms20_vcf` están escritos sobre `float` en sus cabeceras de DSP, lo que los pone en mejor posición para un futuro envoltorio `.axo`, pero el mapeo a stock no existe en este snapshot. Seguirían `desktop_only` por ahora.
- `env_analog` y `lfo_analog` viven en `SynthCore` y tienen estado, parametrización y curvas que no encajan en un objeto stock simple; por eso también permanecen `desktop_only` en estos borradores.

## 5 · Notas de puertos y convención

- Los puertos siguen la convención Eurorack usada por los manifiestos de `specs/modules/`: `v_oct`, `fm`, `cutoff_cv`, `res_cv`, `gate`, `env_out`, `out`, etc.
- Los tipos de puerto usan el vocabulario del schema: `audio`, `cv`, `gate`. No se inventa `trig` para estos seis módulos.
- Los parámetros exponenciales usan `exponent: 3` en frecuencia/periodo (cutoff, rate, tiempos de envolvente), igual que los ejemplos de `specs/modules/`.
- No se añade `ui` en ninguno de los seis: están destinados a Auto-Faceplate.

## 6 · Verificación de este borrador

- Los seis manifiestos pasan `scripts/wave3_drafts.test.mjs` y también el verificador completo `scripts/*.test.mjs`, sin tocar `Source/`, `WebUI/`, `specs/modules/`, `ROADMAP.md` ni `scripts/generate_registry.mjs`.
- Cada manifesto cumple: `< 200` líneas, LF puro, sin BOM, sin emoji, y validación semántica contra `specs/schema/module.schema.json` mediante `validateModuleSpec`.
