# Wave 4 · FX Modulares con CV y Oleada 3B (Clásicos Restantes) — Cruce Técnico con Ksoloti

> Borradores de manifiesto en `specs/wave4/*.module.json`. Origen de parámetros/puertos en cabeceras reales de `../ABDShared/Code/DspEffects/` y `../ABDShared/Code/SynthCore/`. Cruce de mapeo contra `specs/ksoloti/ksoloti_index.json` (659 buckets; 558 ids en `bucket.id` exacto por librería: axoloti-factory 399, ksoloti-objects 31, axoloti-contrib 128).

---

## 1. Hotel de origen (clases reales)

### 1.1 Oleada 3B — clásicos restantes

| Módulo | Clase real | Ruta en `ABDShared/Code/` | Estado en este snapshot |
|---|---|---|---|
| `drift_hub` | `DriftEngine` | `SynthCore/DriftEngine.h` | **Disponible** — único clásico restante real. |
| `prophet_vco` | — | — | **No implementable** — no hay clase `ProphetVCO` ni VCO de Prophet en `SynthCore/` este snapshot. Pendiente de fuente externa o reimplementación. |
| `cz_osc` | — | — | **No implementable** — no hay clase COS de Casio CZ en `SynthCore/`. |
| `sid_osc` | — | — | **No implementable** — no hay clase SID/6581 de Commodore en `SynthCore/`. |
| `prophet_vcf` | — | — | **No implementable** — no hay clase VCF de Prophet en `SynthCore/`. |
| `emax_vcf` | — | — | **No implementable** — no hay clase VCF de Emax en `SynthCore/`. |

> **Nota:** `prophet_vco`, `cz_osc`, `sid_osc`, `prophet_vcf` y `emax_vcf` se documentan aquí como **no disponibles en este snapshot**. No se entregan manifiesto porque no existe la clase fuente en `ABDShared/Code/`. Su puesta en marcha depende de una fuente externa o de reimplementación propia; quedarían como pendientes de Oleada 3B.

### 1.2 Oleada 4 — FX con CV (DspEffects/)

| Módulo | Clase real | Ruta | Equivalente ksoloti (`bucket.id`) |
|---|---|---|---|
| `phaser4` | `Phaser4<4,16>` | `DspEffects/Phaser4.h` | Ninguno (no existe id `phaser` o similar en los 558 ids). |
| `ring_mod` | `RingMod<RingModProfile,DiodeBridge>` | `DspEffects/RingMod.h` | Ninguno (no existe id `ringmod`; el escaner por id exacto no lo encontró). |
| `chorus` | `Chorus` | `DspEffects/DspChorus.h` | Existe id `chorus` (axoloti-contrib / drj / fx / chorus.axo) pero **no es equivalente funcional** (8 inlets, 1 outlet; interfaz distinta). |
| `ms2000_ensemble` | `DspMS2000Ensemble` | `DspEffects/DspMS2000Ensemble.h` | Ninguno. |
| `freq_shifter` | `DspFrequencyShifter` | `DspEffects/DspFrequencyShifter.h` | Ninguno. |
| `solina_ensemble` | `DspSolinaEnsemble` | `DspEffects/DspSolinaEnsemble.h` | Ninguno. |
| `shimmer_delay` | `DspShimmerDelay` | `DspEffects/DspShimmerDelay.h` | Ninguno. |
| `reverb_fdn` | `DspFdnReverb` | `DspEffects/DspFdnReverb.h` | Ninguno. |
| `fair_comp` | `DspFairComp` | `DspEffects/DspFairComp.h` | Existe id `comp` (axoloti-factory / dyn / comp.axo) pero **no es equivalente funcional** (comp simple vs Fairchild 670 dual-channel con 6 modos). |
| `wave_shaper` | `DspWaveShaper` | `DspEffects/DspWaveShaper.h` | Ninguno. |
| `vocoder` | `DspVocoderBank<32>` | `DspEffects/DspVocoder.h` | Ninguno. |
| `resonator` | `DspResonator` | `DspEffects/DspResonator.h` | Ninguno (existe id `allpass` y `lowpass`/etc. pero no banco de resonadores). |
| `nimbus_granular` | `DspNimbus` | `DspEffects/DspNimbus.h` | Ninguno (existen `ad loop`/`d loop` pero son enveloppe loops, no granular/cloud). |

> **space_echo y multi_echo no tienen cabecera nominal en `DspEffects/` este snapshot.** No se entregan manifiesto. Los candidatos cercanos por nombre son `DspDelay.h`, `DspMultiTapDelay.h`, `DspStereoDelay.h`, `DspAnalogTapeDelay.h`, `DspAkaiS2000DelayEngine.h`, `DspMS2000Delay.h`, `MultiHeadEcho.h`, etc. Si se desea, un manifiesto de delay simple podría mapearse a `echo fdbk mix` (axoloti-factory / delay / echo fdbk mix.axo; 3 inlets, 1 outlet) en una revisión futura, pero no está en el alcance de estos borradores.

---

## 2. Parámetros y puertos por manifiesto

### 2.1 drift_hub (Oleada 3B — único clásico restante real)

**Origen:** `SynthCore/DriftEngine.h` (`namespace abd::synth`).

**Parámetros (normalizados 0–1, mapeados a `DriftEngine::setDriftParams`):**
| Param | Rango | Default | Referencia en clase |
|---|---|---|---|
| `voice_drift` | 0–1 | 0.25 | `voiceDriftAmount` (escala drift de pitch en cents/semitonos, se aplica a `osc1Pitch`/`osc2Pitch`) |
| `param_drift` | 0–1 | 0.25 | `paramDriftAmount` (escala drift de VCF cutoff, VCF resonance, env time) |
| `drift_rate` | 0–1 | 0.3 | `driftRate` (velocidad del random-walk: `kSlewRatePerSec = 441.0` + `kSlewBasePerSec = 4.41` derivados de 44.1 kHz) |

**Puertos de salida (CV):** `DriftEngine` no tiene puertos de audio ni de entrada; expone 5 valores de drift como CV de control para uso downstream:
| Puerto | Tipo | Referencia |
|---|---|---|
| `osc1_pitch` | cv out | `getOsc1PitchDrift()` — drift de afinación OSC1 (semantemos/cent, signo ± según `voiceDriftAmount`) |
| `osc2_pitch` | cv out | `getOsc2PitchDrift()` — drift de afinación OSC2 (independiente de OSC1) |
| `vcf_cutoff` | cv out | `getVcfCutoffDrift()` — drift de cutoff del filtro (normalizado, se suma al cutoff) |
| `vcf_res` | cv out | `getVcfResonanceDrift()` — drift de resonancia del filtro |
| `env_time` | cv out | `getEnvTimeDrift()` — drift de tiempos de envolvente (escala attack/decay/release) |

**Perfil:** `desktop_only`. No hay equivalente razonable en Ksoloti stock para un generador de inestabilidad analógica aleatoria de browniano; el `noise~` de Pure Data solo aporta ruido blanco, no el random-walk suavizado con slew invariante al sample rate que hace `DriftEngine`. Configuración `export.puredata.object = "noise~"` como placeholder de rudimentario.

**CPU / SDRAM (según §18):** el motor es `float`-only en estado y usa LCG determinista thread-safe sin asignaciones en el audio thread (`nextSample()`). Estado total del motor: 5 × `DriftOsc` × (unos pocos floats + un `double` de intervalo) → muy por debajo de 256 KB de SRAM. No requiere SDRAM. Compatible con `float` estricto de Cortex-M4F (no usa `<vector>`, excepciones ni `<cmath>` pesado en `process()`; `nextRandomFloat` es LCG entero puro). Si se pidiera puerto a `.axo` en Fase 3, sería `abdsynths/drift_engine.axo` con 5 outlets CV (Q27 salida) y 3 inlet params.

---

### 2.2 Phaser 4-Stage

**Origen:** `DspEffects/Phaser4.h` (`Phaser4<4,16>`; 4 etapas de este flan (all-pass first-order) con barrido logarítmico).

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `rate_hz` | 0.001–1000 Hz | 0.5 | `setRateHz` (0.001…1000) |
| `depth` | 0–1 | 0.5 | `setDepth` (0…1, exponente interno) |
| `feedback` | 0–1 | 0 | `setFeedback` (0…1; tope interno 0.90) |
| `min_hz` | 20–5500 Hz | 200 | `setSweepRange` min |
| `max_hz` | 20–5500 Hz | 5500 | `setSweepRange` max |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). El procesamiento opera en frames estéreo (4 canales internamente por las 4 etapas); los puertos Eurorack son el par estéreo de entrada/salida.

**Perfil:** `desktop_only`. No existe id `phaser` ni similar en los 558 ids de `ksoloti_index.json`. Configuración `export.puredata.object = "phaser~"`.

---

### 2.3 Ring Modulator

**Origen:** `DspEffects/RingMod.h` (`RingMod<RingModProfile,DiodeBridge>`).

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `freq_norm` | 0–1 (→ 20–8000 Hz exponencial) | 0.5 | `frequencyNorm` de `RingModProfile` (`minFrequencyHz = 20`, `maxFrequencyHz = 8000`) |
| `lfo_rate` | 0–1 (→ 0.1–10 Hz) | 0.5 | `lfoRateNorm` |
| `lfo_depth` | 0–1 | 0 | `lfoDepthNorm` |
| `waveform` | 0–1 (sine <0.33, saw <0.66, square) | 0 | `waveformNorm` |
| `drive` | 0–1 | 0.8 | `drive` |
| `threshold` | 0–1 | 0.3 | `threshold` (puente de diodos inyectado) |
| `mix` | 0–1 | 0.5 | mix del consumidor del dispositivo |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). El modulador en anillo es eléctrico (diferencial) y produce salida estéreo.

**Perfil:** `desktop_only`. No existe id `ringmod` en el índice ksoloti. Configuración `export.puredata.object = "ringmod~"`.

---

### 2.4 Chorus Stereo

**Origen:** `DspEffects/DspChorus.h` (`Chorus`).

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `rate_hz` | 0–10 Hz | 0.5 | `advance(rateHz)` z</u> (el LFO es `sin(phase)`, `phaseInc = 2π·rateHz/sr`; `DspChorus` no recorta rate, típico 0.5–5 Hz) |
| `depth` | 0–1 | 0.5 | `processSample(input, depth, mix)` |
| `mix` | 0–1 | 0.5 | `processSample(input, depth, mix)` (el motor inyecta `mix*0.5` wet) |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Retardo base 5–30 ms.

**Nota de ksoloti:** existe id `chorus` (axoloti-contrib/drj/fx/chorus.axo) pero su interfaz (8 inlets, 1 outlet) no es equivalente funcional al chorus estéreo de línea retardada con rate/depth/mix de `DspChorus`. Por tanto perfil `desktop_only` salvo que se escriba un `.axo` propio `abdsynths/chorus.axo` en Fase 3.

---

### 2.5 MS2000 Ensemble

**Origen:** `DspEffects/DspMS2000Ensemble.h`.

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `speed` | 0–1 | 0.4 | `setSpeed(0…1)` |
| `depth` | 0–1 | 0.5 | `setDepth(0…1)` |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). LFO lento ≈ 0.35 + 1.25·speed Hz, rápido ≈ 4.5 + 3·speed Hz; retardo base 5 ms ±3.5 ms; entrada mono mezclada `0.35·(L+R)`.

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "ensemble~"`.

---

### 2.6 Frequency Shifter

**Origen:** `DspEffects/DspFrequencyShifter.h`.

| Param | Rango | Default | Referencia (índice) |
|---|---|---|---|
| `mix` | 0–1 | 0.5 | índice 0 |
| `shift_norm` | 0–1 (→ ±2000 Hz) | 0.5 | índice 1 (`shift`; bipolar -2000…+2000 Hz) |
| `lfo_rate` | 0–1 (→ 0.1–10 Hz) | 0.3 | índice 2 |
| `lfo_depth` | 0–1 | 0 | índice 3 |
| `feedback` | 0–1 | 0 | índice 4 |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Desplazamiento inarmónico por transformada de Hilbert (Bode/DeepMind 12 FX Type 46).

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "freqshift~"`.

---

### 2.7 Solina Ensemble

**Origen:** `DspEffects/DspSolinaEnsemble.h`.

| Param | Rango | Default | Referencia (índice) |
|---|---|---|---|
| `rate` | 0–1 | 0.4 | `setRateNorm` |
| `depth` | 0–1 | 0.5 | `setDepthNorm` |
| `feedback` | 0–1 | 0.3 | `setFeedbackNorm` (tope interno 0.85) |
| `spread` | 0–1 | 0.6 | `setSpreadNorm` |
| `mix` | 0–1 | 0.5 | `setMixNorm` |
| `mode` | 0–1 (0=Standard, 1=DualLFO) | 0 | selección de modo |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). 3 BBDs en 0°/120°/240°; retardo base 8 ms, max mod 5 ms; interpolación Hermite cúbica. Estilo Eminent 310 / ARP Solina String Ensemble.

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "solina~"`.

---

### 2.8 Shimmer Delay

**Origen:** `DspEffects/DspShimmerDelay.h`.

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `mix` | 0–1 | 0.35 | `mix` |
| `time_norm` | 0–1 (→ 100–2000 ms) | 0.35 | `time` |
| `feedback` | 0–1 | 0.45 | `feedback` |
| `pitch_norm` | 0–1 (→ 1.0–2.0 octava) | 0.7 | `pitchRatio` (`pitchRatio >= 1.0f && pitchRatio <= 2.0f`) |
| `reverb_mix` | 0–1 | 0.25 | `reverbMix` |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Retardo ambiental shimmer con transposición granular +1 octava y reverb en lazo de retorno (DeepMind 12 FX Type 41 / Eventide Space).

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "shimmer~"`.

---

### 2.9 FDN Reverb

**Origen:** `DspEffects/DspFdnReverb.h`.

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `size` | 0–1 | 0.5 | `size` |
| `decay` | 0–1 | 0.5 | `decay` |
| `diffusion` | 0–1 | 0.5 | `diffusion` |
| `damping` | 0–1 | 0.5 | `damping` |
| `mix` | 0–1 | 0.4 | `mix` |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). FDN 8×8 con matriz Householder + 4 allpasses + damping por canal (DeepMind 12 FX Type 52 / Jot).

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "reverb_fdn~"`.

---

### 2.10 Fairchild 670 Comp

**Origen:** `DspEffects/DspFairComp.h`.

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `input_gain_lm` | 0–1 | 0.5 | canal L channel input gain |
| `threshold_lm` | 0–1 | 0.5 | canal L threshold |
| `time_const_lm` | 0–1 | 0.5 | canal L time constant (6 posiciones internas) |
| `dc_bias_lm` | 0–1 | 0.5 | canal L DC bias |
| `output_gain_lm` | 0–1 | 0.75 | canal L output gain |
| `input_gain_rs` | 0–1 | 0.5 | canal R input gain |
| `threshold_rs` | 0–1 | 0.5 | canal R threshold |
| `time_const_rs` | 0–1 | 0.5 | canal R time constant |
| `dc_bias_rs` | 0–1 | 0.5 | canal R DC bias |
| `output_gain_rs` | 0–1 | 0.75 | canal R output gain |
| `bias_balance` | 0–1 | 0.5 | bias balance entre canales |
| `mode` | 0–3 (Bypass/Stereo/DualMono/MidSide) | 1 (Stereo) | modo de operación |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Compresor/limitador Fairchild 670 Vari-Mu estéreo dual-channel.

**Nota de ksoloti:** existe id `comp` (axoloti-factory/dyn/comp.axo) pero no es equivalente funcional (comp simple vs Fairchild 670 dual-channel con 6 time constants, 4 modos, DC bias). Perfil `desktop_only`. `export.puredata.object = "faircomp~"`.

---

### 2.11 Wave Shaper

**Origen:** `DspEffects/DspWaveShaper.h`.

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `shape` | 0–1 | 0.3 | `shape` (interpolación continua Soft-Clip(tanh)/Foldback/Sine-clip) |
| `symmetry` | 0–1 | 0.5 | `symmetry` (control simetría armónica par/impar) |
| `gain` | 0–1 | 0.5 | `gain` |
| `tone` | 0–1 | 0.5 | `tone` (LP post-saturación) |
| `mix` | 0–1 | 0.4 | `mix` |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Modelador de ondas no lineal.

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "waveshaper~"`.

---

### 2.12 Vocoder

**Origen:** `DspEffects/DspVocoder.h` (`DspVocoderBank<32>`, template `int kMaxBands = 32`).

| Param | Rango | Default | Referencia |
|---|---|---|---|
| `band_count` | 4–32 | 16 | `bandCount` (rango 4…32) |
| `formant_shift` | 0–1 | 0.5 | `formantShift` |
| `attack_sec` | 0.001–1 s | 0.01 | `attack` |
| `release_sec` | 0.001–1 s | 0.05 | `release` |
| `min_hz` | 50–2000 Hz | 100 | `minFrequency` |
| `max_hz` | 2000–15000 Hz | 15000 | `maxFrequency` |
| `use_internal` | 0–1 | 0 | `useInternalModulator` (ruido rosa interno) |

**Puertos:** `carrier_l`/`carrier_r` (audio in), `mod_l`/`mod_r` (audio in), `out_l`/`out_r` (audio out). Vocoder multibanda por bancos de filtros pasabanda (EMS 2000/Roland SVC-350/VP-330/MS2000); análisis modulador → resíntesis portadora + formant shift.

**Perfil:** `desktop_only`. Sin id en ksoloti_index. `export.puredata.object = "vocoder~"`.

---

### 2.13 Resonator Bank

**Origen:** `DspEffects/DspResonator.h` (`DspResonator`, 8 resonadores `kNumResonators = 8`).

| Param | Rango | Default | Referencia (índice) |
|---|---|---|---|
| `mix` | 0–1 | 0.5 | índice 0 |
| `frequency` | 0–1 (→ 50–5000 Hz exponencial) | 0.3 | índice 1 (`paramFrequency`, `exponentialMap(…, 50.0f, 5000.0f)`) |
| `resonance` | 0–1 (→ Q 1–50) | 0.5 | índice 2 (`paramResonance`, `q = 1 + resonance*49`) |
| `damping` | 0–1 | 0.3 | índice 3 (`paramDamping`) |
| `mode` | 0–1 (0=Harmonic, <0.33=armonico, <0.66=inharmonico campana, else=estirado) | 0 | índice 4 (`paramMode`) |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Banco de resonadores bandpass tunados: armónico/inharmonico (ratios campana)/estirado + Q + damping + dry/wet.

**Perfil:** `desktop_only`. Sin id en ksoloti_index (existe `allpass` y filtros pero no banco de resonadores modal). `export.puredata.object = "resonator~"`.

---

### 2.14 Nimbus Granular

**Origen:** `DspEffects/DspNimbus.h` (`DspNimbus`, `kMaxGrains = 16`, `kMaxBufSize = 192000`).

| Param | Rango | Default | Referencia (índice) |
|---|---|---|---|
| `grain_size` | 0–1 | 0.5 | índice 0 (`grainSizeParam`; duración grano 20–200 ms) |
| `density` | 0–1 | 0.5 | índice 1 (`densityParam`; 1…8 granos concurrentes) |
| `feedback` | 0–1 | 0.3 | índice 2 (`feedbackParam`; recircular `fb = feedback*0.4`, saturación `tanh`) |
| `pitch` | 0–1 (→ 0.5–2×) | 0.5 | índice 3 (`pitchParam`; `pitchRatio = pow(2, (pitch-0.5)*2)`) |
| `mix` | 0–1 | 0.4 | índice 4 (`mix`) |

**Puertos:** `in_l`/`in_r` (audio in), `out_l`/`out_r` (audio out). Granular cloud delay & reverb híbrido (Mutable Instruments Clouds / Surge Nimbus Type 54): 16 granos concurrentes, pitch transpose 0.5×–2×, pan espacial, feedback recirculante `tanh`.

**Perfil:** `desktop_only`. Sin id en ksoloti_index (existen `ad loop`/`d loop` pero son enveloppe loops, no granular). `export.puredata.object = "nimbus~"`.

---

## 3. Perfil de exportación y mapeo ksoloti

### 3.1 Resumen de perfiles

| Módulo | Family | Export.profile | `export.axoloti` | `export.puredata.object` | Equivalente ksoloti |
|---|---|---|---|---|---|
| `drift_hub` | utility | desktop_only | — (ausente) | `noise~` | Ninguno |
| `phaser4` | fx | desktop_only | — | `phaser~` | Ninguno |
| `ring_mod` | fx | desktop_only | — | `ringmod~` | Ninguno (no existe id `ringmod`) |
| `chorus` | fx | desktop_only | — | `chorus~` | Id `chorus` existe pero no es equivalente funcional |
| `ms2000_ensemble` | fx | desktop_only | — | `ensemble~` | Ninguno |
| `freq_shifter` | fx | desktop_only | — | `freqshift~` | Ninguno |
| `solina_ensemble` | fx | desktop_only | — | `solina~` | Ninguno |
| `shimmer_delay` | fx | desktop_only | — | `shimmer~` | Ninguno |
| `reverb_fdn` | fx | desktop_only | — | `reverb_fdn~` | Ninguno |
| `fair_comp` | fx | desktop_only | — | `faircomp~` | Id `comp` existe pero no es equivalente funcional |
| `wave_shaper` | fx | desktop_only | — | `waveshaper~` | Ninguno |
| `vocoder` | fx | desktop_only | — | `vocoder~` | Ninguno |
| `resonator` | fx | desktop_only | — | `resonator~` | Ninguno |
| `nimbus_granular` | fx | desktop_only | — | `nimbus~` | Ninguno |

> Todos los manifiestos de Oleada 4 son `desktop_only` porque ninguno tiene un equivalente funcional 1:1 identificable en los 558 ids de `ksoloti_index.json`. Los ids `chorus` y `comp` existen, pero sus interfaces no coinciden con las clases reales de `DspEffects/`; por tanto no se usan como `portable` en estos borradores. Si en Fase 3 se escribieran `.axo` propios `abdsynths/<nombre>.axo` a partir de las cabeceras `float`-only de `ABDShared/Code/DspEffects/`, el perfil podría pasar a `portable` con `export.axoloti.object` y los mapas `paramMap`/`portMap` correspondientes.

### 3.2 Nota sobre delay simple como candidato portable

`echo fdbk mix` (axoloti-factory / delay / echo fdbk mix.axo; 3 inlets, 1 outlet) es el candidato más cercano a un delay simple en stock. No se usa en estos borradores porque `space_echo` y `multi_echo` no tienen cabecera nominal en `DspEffects/` y no se ha creado manifiesto para ellos. Si en una revisión futura se mapea `DspDelay.h` o `DspMultiTapDelay.h` a un manifiesto de delay, podría usarse `echo fdbk mix` como `export.axoloti.object` con `portMap` del par estéreo de entrada/salida.

### 3.3 Contrato de nomenclatura de puertos y params (compartido con `lib/specRules.mjs`)

- `params.*` clave: `^[a-z][a-z0-9_]*$`.
- `ports[].id`: `^[a-z][a-z0-9_]*$`; sin duplicados en el manifiesto.
- `ports[].direction`: `in` | `out`.
- `ports[].type`: `audio` | `cv` | `gate` | `trig`.
- `telemetry[].id`: `^[a-z][a-z0-9_]*$`; `kind`: `scalar` | `led` | `scope_tap`.
- `export.profile`: `portable` | `visual_thru` | `visual_tap` | `desktop_only`.
- `export.axoloti.object`: cadena no vacía (id de objeto `.axo`).
- `export.axoloti.paramMap` / `export.axoloti.portMap`: strings no vacíos cuyas claves existen en el manifiesto.
- `export.puredata.object`: cadena no vacía (nombre de objeto Pure Data).

---

## 4. Notas de memoria SDRAM / CPU (según `docs/18-estrategia-dsp-compartido-pd-ksoloti.md`)

### 4.1 Reglas cruzadas aplicables a estos borradores

1. **Aritmética `float` estricta (32 bits FPU hardware) y topología TPT/SVF:** el STM32F429 tiene FPU de precisión simple pero emula `double` por software con alto consumo de CPU. Los manifiestos de Oleada 4 se alimentan de clases ya en `DspEffects/`; si se portan a `.axo` en Fase 3, hay que verificar que cada clase use `float` (no `double`) y literales con sufijo `f`. De los headers leídos: `DspFdnReverb`, `DspShimmerDelay`, `DspNimbus`, `DspVocoder`, `DspResonator`, `DspFairComp`, `DspWaveShaper`, `DspFrequencyShifter`, `DspChorus`, `Phaser4`, `RingMod`, `DspMS2000Ensemble`, `DspSolinaEnsemble` operan en `float` en `process()`; `DriftEngine` usa `double` para `sampleRate` y `targetIntervalSamples` pero las salidas son `float` y el LCG es entero puro; en una portable .axo habría que revisar si el `double` de intervalo puede reducirse a `float` sin pérdida de resonancia del random-walk.

2. **Sub-bloque de 16 muestras y `k-rate = 3 kHz`:** `PortBus::kSubBlockSize = 16` coincide 1:1 con `BUFSIZE = 16` de Axoloti/Ksoloti (`48000 Hz / 16 = 3000 Hz` de tasa de control). Los lazos DSP y suavizados de control de estos módulos deben operar parametrizados sobre bloques de 16 muestras; `DspNimbus` usa `spawnRate` y `samplesPerGrain` computados sobre `sampleRate` pero no asume buffers fijos de 64. Verificar en Fase 3 que ningún módulo asuma 64 muestras.

3. **Presupuesto SRAM vs SDRAM:**
   - **SRAM compartida (<= 256 KB):** estado de voz, coeficientes de filtro, variables de control. Todos los manifiestos de Oleada 4 tienen estado compacto en `process()` sin `new`/`malloc` en el audio thread. `DspNimbus` tiene `ringBufL/R` como `std::vector<float>` asignado en `prepare()` (no en `process()`), tamaño ≤ 192000 floats (~768 KB a 96 kHz) — esto **excede 256 KB de SRAM** y debe ubicarse en los 8 MB de SDRAM externa si se empaqueta en `.axo`. `DspResonator` tiene 2×8 `ResonatorState` (~200 bytes) → caben en SRAM. `DspVocoderBank<32>` tiene bancos de filtros (8×32 = 256 biquads × estado ~6 floats ≈ 6 KB) + buffers de análisis → verificar en Fase 3. `DriftEngine` es mínimo (5 `DriftOsc` × pocos floats + un `double`) → muy por debajo de 256 KB.
   - **SDRAM (8 MB):** tablas de onda grandes, buffers de delay largos, difusores de reverb. `DspFdnReverb` (FDN 8×8 con buffers de delay de decaimiento), `DspShimmerDelay` (buffer de retardo hasta 2000 ms), `DspNimbus` (buffer ring hasta 192000 floats) → estos tres módulos requieren ubicación en SDRAM en una portable `.axo`.

4. **Puente Q27 ↔ `float` en la frontera `.axo`:** el wrapper XML `.axo` encapsula únicamente la conversión Q27 ↔ `float` en `<code.krate>`/`<code.srate>`. Entradas (inlet/param) → dividir `int32_t` Q27 por `134217728.0f` (`1<<27`) para rango normalizado `[-1.0f,+1.0f)` o por `2097152.0f` (`1<<21`) para `[-64.0f,+64.0f)` físico. Salidas → escalar por `134217728.0f` con `__SSAT((int32_t)(out*134217728.0f), 28)` o clamp antes de escribir en `outlet_*`. Los puertos CV de `drift_hub` (salida) y los params de todos los FX son candidatos a este puente en Fase 3.

5. **Distribución compartida `KsolotiLib/abdsynths/dsp_core/`:** las cabeceras `.hpp` compatibles con embebido se enlazan o sincronizan desde CMake hacia `KsolotiLib/abdsynths/dsp_core/` y el `.axo` las importa con `<includes><include>./dsp_core/...</include></includes>`. Para Oleada 4, los candidatos a promoción a `ABDShared/Code/` (o `dsp_core` compartido) son `DspResonator`, `DspFairComp`, `DspWaveShaper`, `DspFrequencyShifter`, `DspChorus`, `Phaser4`, `RingMod`, `DspMS2000Ensemble`, `DspSolinaEnsemble`, `DspFdnReverb`, `DspShimmerDelay`, `DspVocoderBank`, `DspNimbus` — todos sin dependencias de GUI/JUCE en sus cabeceras.

### 4.2 Fase 3 (`.axo` propios) — módulos candidatos por presupuesto

| Módulo | Ubicación de buffers | Estado SRAM estimado | Nota Fase 3 |
|---|---|---|---|
| `drift_hub` | Ninguno (solo estado flotante) | << 1 KB | LCG entero puro; sálidas CV Q27; revisar `double`→`float` en intervalo de target |
| `phaser4` | Estado 4 etapas (~pocos KB) | < 4 KB | All-pass first-order; tierna a TPT si se quiere preservar fase en graves |
| `ring_mod` | Estado pequeño | < 2 KB | Oscilador tri-wave interno + puente diodos; LFO `float` |
| `chorus` | Buffer de retardo 5–30 ms (~1440–8640 floats a 48 kHz) | < 34 KB | Podría caber en SRAM; verificar tope interno `mix*0.5` |
| `ms2000_ensemble` | 3 BBDs retardo 5 ms ±3.5 ms | < 5 KB | LFO lento+rápido; triple tap 120° |
| `freq_shifter` | Estado Hilbert (two allpass chains) | < 8 KB | ±2000 Hz; verificar que el Hilbert no asuma 64 muestras |
| `solina_ensemble` | 3 BBDs 0/120/240°, retardo base 8 ms | < 6 KB | Hermite cúbica; triple tap |
| `shimmer_delay` | Buffer retardo hasta 2000 ms (~96000 floats a 48 kHz) → **SDRAM** | < 384 KB (SDRAM) | Pitch +1 octava + reverb en lazo |
| `reverb_fdn` | Buffers FDN 8×8 decaimiento → **SDRAM** | < 512 KB (SDRAM) | Householder + 4 allpasses + damping |
| `fair_comp` | Estado dual-channel (6 TC + bias) | < 4 KB | 4 modos; DC bias; verificar que no asuma 64 muestras |
| `wave_shaper` | Estado pequeño (lookup/interp) | < 2 KB | Soft-clip tanh/foldback/sine-clip; interpolación continua |
| `vocoder` | Bancos 32 filtros + buffers análisis → verificar | 6 KB + buffers | `DspVocoderBank<32>`; análisis/ resíntesis; verificar asignación en `prepare` no en `process` |
| `resonator` | 2×8 `ResonatorState` (~200 bytes) | < 1 KB | 8 resonadores; ratios armónico/inharmonico/estirado; Q hasta 50 |
| `nimbus_granular` | `ringBufL/R` hasta 192000 floats → **SDRAM** | < 768 KB (SDRAM) | 16 granos; pitch 0.5×–2×; pan espacial; feedback `tanh` |

---

## 5. Verificación y línea de base

- Borradores: `specs/wave4/*.module.json` (14 manifiestos).
- Test de validación: `scripts/wave4_drafts.test.mjs` (valida reglas de línea/BOM/emoji/<200 líneas y validación semántica contra `lib/validateModuleSpec.mjs` + `lib/specRules.mjs`).
- Índice ksoloti: `specs/ksoloti/ksoloti_index.json` (659 buckets; 558 ids en `bucket.id` exacto por librería).
- Esquema de manifiesto: `specs/schema/module.schema.json` (contrato que deben cumplir los manifiestos).
- Ejecución de línea base: `node --test scripts/*.test.mjs` debe pasar con **0 fallos** (test actual 117 passing, 0 failing incluidas wave2 y wave3; al añadir `scripts/wave4_drafts.test.mjs` se añaden 29 tests más: 14×2 de reglas+esquema + 1 de export de validador).

---

*Fin del cruce técnico de Wave 4 / Oleada 3B.*
