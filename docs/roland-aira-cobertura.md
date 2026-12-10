# Cobertura de contratos Roland AIRA Modular

Generado por `scripts/audit_aira_contracts.mjs` (solo lectura). No editar a mano:
los cambios van en `AIRA_MAP` / `UNIT_MAP` del script y se regenera.

## Fuentes

- `ABDShared/Contracts/roland_aira_submodules.json`: 31 submodulos del motor universal.
- `ABDShared/Contracts/roland_aira_{bitrazer,demora,scooper,torcido}.json`: 4 unidades.
- `ABDSharedCode/LutDSP/models/*.json`: respuestas medidas con ABDAudioLab.
- `specs/modules/*.module.json`: catalogo activo (234 modulos).

## Resumen

| Metrica | Valor |
| --- | --- |
| Submodulos auditados | 31 |
| Presentes en el contrato | 31/31 |
| Cubiertos con moduleId exacto | 28 (90%) |
| Listos para portar | 1 |
| Pendientes de medicion o DSP | 2 |
| Unidades hardware | 4 |
| LUTs medidas | 6 |

Estados: `cubierto` = modulo ABD con moduleId exacto; `listo` = contrato completo y activo reutilizable;
`medicion` = falta medir el hardware con `abdaudiolab`; `dsp` = falta DSP nuevo. Fidelidad: `medido` (LUT
AIRA real) frente a `funcional` (equivalente sin medicion).

## Los 31 submodulos

| # | Submodulo | ID | BlockType | Controles | Estado | Modulo ABD | Fidelidad | LUT | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Ladder Low-Pass Filter (-24dB/Oct) | filter_24db | SpectrumFilter | Cutoff Frequency, Resonance Amount | cubierto | bitrazer_vcf | medido | lut_roland_aira_bitrazer_filter | Unica respuesta AIRA medida. |
| 02 | Resonant Filter (-18dB/Oct) | filter_18db | SpectrumFilter | Cutoff Frequency, Resonance Amount | cubierto | tb303_vcf | funcional | - | Ladder de diodos de 3 polos; falta LUT AIRA. |
| 03 | High-Pass Filter (-12dB/Oct) | filter_12db_hpf | SpectrumFilter | Cutoff Frequency, Resonance Amount | cubierto | highpass | funcional | - | Pendiente comparar la pendiente real a 12 dB/oct. |
| 04 | Band-Pass Filter (BPF) | filter_bpf | SpectrumFilter | Center Frequency, Bandwidth (Q) | cubierto | bandpass | funcional | - | Sin Q medido del contrato. |
| 05 | Formant Vocal Filter | formant_filter | SpectrumFilter | Vowel Morph, Formant Shift | medicion | - | - | - | No hay filtro de formantes vocal; medir A-E-I-O-U con abdaudiolab. |
| 06 | State Variable Filter (SVF Multi-Mode) | svf_filter | SpectrumFilter | Cutoff Frequency, Mode Morph, Resonance (Q) | cubierto | multimode_svf | funcional | - | Falta la morfologia continua de modo del contrato. |
| 07 | Vacuum Tube Warmth & Clipper | tube_clip | WaveShaper | Drive Gain, Bias / Warmth | cubierto | analog_overdrive | funcional | - | Curva de valvula y bias sin medir. |
| 08 | Soft Overdrive & Asymmetric Saturator | overdrive | WaveShaper | Drive Level, Tone / Tilt | cubierto | stomp_drive | funcional | - | Tono y drive portables; falta curva AIRA. |
| 09 | Hard Diode Clipper & Distortion | distortion_hard | WaveShaper | Gain / Distortion, Clip Threshold | cubierto | wave_shaper | funcional | - | Clipper de diodos duro; validar umbral. |
| 10 | Lo-Fi Bit Crusher & Downsampler | bit_crusher | WaveShaper | Bit Depth, Sample Rate Decimate | cubierto | bitcrusher | funcional | - | Bits y decimacion ya portados. |
| 11 | Germanium Transistor Fuzz | fuzz_germanium | WaveShaper | Fuzz Intensity, Bias Voltage | dsp | - | - | - | Sin topologia de fuzz ni bias de germanio en el catalogo. |
| 12 | ADSR Envelope Generator | adsr_envelope | TimeDynamic | Attack Time, Decay Time, Sustain Level, Release Time | cubierto | adsr | funcional | - | Curvas por etapa pendientes de medicion. |
| 13 | AR Attack-Release Envelope | ar_envelope | TimeDynamic | Attack Time, Release Time | cubierto | env_ad | funcional | - | Equivalente directo. |
| 14 | Multi-Wave LFO Modulator | lfo_modulator | CyclicModulator | LFO Rate / Speed, Waveform Select | cubierto | lfo | funcional | - | Formas y rango del contrato cubiertos. |
| 15 | Dual Cross-Modulated LFO | dual_lfo | CyclicModulator | LFO 1 Rate, LFO 2 Rate, Cross Mod Depth | listo | lfo | funcional | - | Portar como lfo x2 + cross-mod con vca/math_ops. |
| 16 | Short Space Delay / Echo | short_delay | TimeDynamic | Delay Time, Feedback | cubierto | bbd_delay_mn3207 | funcional | - | Delay corto BBD con vibrato. |
| 17 | Analogue Tape Delay & Wow/Flutter | long_tape_delay | TimeDynamic | Tape Speed / Time, Feedback Repeats, Tape Age / Damping | cubierto | tape_delay | funcional | - | Wow/flutter y saturacion ya implementados. |
| 18 | Stereo BBD Chorus / Ensemble | chorus_ensemble | CyclicModulator | Chorus Rate, Chorus Depth, Dry/Wet Mix | cubierto | chorus | funcional | - | Falta el modo ensemble estereo BBD. |
| 19 | Resonant BBD Flanger | flanger_bbd | CyclicModulator | Speed, Manual Delay, Regeneration (Resonance) | cubierto | flanger | funcional | - | Regeneracion y delay manual cubiertos. |
| 20 | 4-Stage Analog Phaser | phaser_4stage | CyclicModulator | LFO Speed, Sweep Range, Feedback | cubierto | phaser4 | funcional | - | Barrido logaritmico ya implementado. |
| 21 | Ring Modulator & Four-Quadrant Multiplier | ring_modulator | WaveShaper | Internal Carrier Freq, Modulation Mix | cubierto | ring_mod | funcional | - | Portadora interna de tres formas. |
| 22 | Dynamic Compressor / Limiter | compressor | WaveShaper | Threshold, Ratio, Attack Time, Release Time | cubierto | fair_comp | funcional | - | Falta medir ratio y release reales. |
| 23 | Multi-Color Noise Generator | noise_generator | SpectrumFilter | Noise Color Morph, Output Level | cubierto | pink_noise | funcional | - | Morfologia blanco-rosa-marron del contrato. |
| 24 | Sample & Hold (S&H) Circuit | sample_and_hold | TimeDynamic | Clock Rate, Glide / Slew | cubierto | sample_and_hold | funcional | - | Slew y salida de vactrol cubiertos. |
| 25 | Slew Limiter / Portamento Glide | slew_limiter | TimeDynamic | Rise Time (Slew Up), Fall Time (Slew Down) | cubierto | slew_limiter | funcional | - | Rise y fall independientes. |
| 26 | Linear / Exponential VCA | vca_linear_exp | WaveShaper | Gain / Initial Level, Response Curve (Lin/Exp) | cubierto | vca | funcional | - | Respuesta lin/exp seleccionable. |
| 27 | 4-Channel DC-Coupled Audio/CV Mixer | mixer_4ch | SpectrumFilter | Channel 1 Gain, Master Output Trim | cubierto | mixer | funcional | - | Cuatro canales DC-coupled. |
| 28 | Stereo Constant-Power Panner | stereo_panner | CyclicModulator | Pan Position (L-R), Auto-Pan LFO Depth | cubierto | auto_pan | funcional | - | Paneo constante con LFO de profundidad. |
| 29 | Phase Inverter & Polarizer | phase_inverter | WaveShaper | Scale / Inversion (-1 to +1) | cubierto | polarizer | funcional | - | Escala -1 a +1 con CV. |
| 30 | Octave Shifter & Pitch Transposer | pitch_transposer | SpectrumFilter | Interval Transpose, Direct / Shifted Mix | cubierto | pitch_shifter | funcional | - | Micro-granos con mezcla directa. |
| 31 | Non-Linear Polynomial Waveshaper | custom_waveshaper | WaveShaper | Polynomial Order / Drive, Even/Odd Harmonic Balance | cubierto | wavefolder | funcional | - | Falta el orden polinomico par/impar del contrato. |

## Las 4 unidades hardware

| Unidad | Model ID | Funcion | BlockType | Controles | Estado | Modulos ABD | Fidelidad | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Roland AIRA Bitrazer Modular (SysEx) | 15 | Bit & Sample Rate Crusher | WaveShaper | Sample Rate (GRF 1), Bit Depth (GRF 2), Filter Cutoff (GRF 3), Resonance (GRF 4), Dry/Wet (GRF 5), Master Volume (GRF 6) | cubierto | bitrazer_vcf, bitcrusher | medido | Filtro medido y crusher portados; quedan GRF 5/6. |
| Roland AIRA Demora Modular (SysEx) | 16 | High-Res Modular Delay | TimeDynamic | Delay Time (GRF 1), Feedback (GRF 2), Modulation (GRF 3), Color Filter (GRF 4), Dry/Wet (GRF 5), Master Output (GRF 6) | cubierto | tape_delay, bbd_delay_mn3207 | funcional | Delay de alta resolucion; falta LUT de color. |
| Roland AIRA Scooper Modular (SysEx) | 18 | Scatter & Granular Looper | SpectrumFilter | Scatter Type (GRF 1), Scatter Depth (GRF 2), Pitch Shift (GRF 3), Filter Cutoff (GRF 4), Dry/Wet (GRF 5), Master Level (GRF 6) | dsp | - | - | Scatter y looper granular sin equivalente directo. |
| Roland AIRA Torcido Modular (SysEx) | 17 | Classic Distortion & Overdrive | WaveShaper | Distortion (GRF 1), Tone Control (GRF 2), Warmth Bass (GRF 3), Low-Pass Filter (GRF 4), Dry/Wet (GRF 5), Master Volume (GRF 6) | medicion | stomp_drive, analog_overdrive | funcional | Curva de distorsion y tone del hardware sin medir. |

## LUTs y modelos medidos

| Modelo | Hardware | Uso en AIRA |
| --- | --- | --- |
| lut_behringer_pro800_cem3320_vcf | Behringer PRO-800 | - |
| lut_casio_cz101_phase_distortion_resonant | Casio CZ-101 | - |
| lut_manual_eurorack_vcf_diode_ladder | Eurorack Modular System | - |
| lut_mock_va_synth_moog_ladder | Mock Virtual Analogue Synthesizer | - |
| lut_roland_aira_bitrazer_filter | Roland AIRA Bitrazer | filter_24db / BITRAZER |
| lut_roland_juno106_ir3109_vcf | Roland Juno-106 | - |

## Hoja de ruta ejecutable

### AIRA-0 Auditoria viva (hecho)

- Regenerar con `node scripts/audit_aira_contracts.mjs` y validar con `node --test scripts/audit_aira_contracts.test.mjs`.
- Cada oleada actualiza `AIRA_MAP` del script, nunca el documento.

### AIRA-1 Portar lo que ya tiene activo (sin hardware)

- dual_lfo: Portar como lfo x2 + cross-mod con vca/math_ops. Base: lfo.

### AIRA-2 Medicion con abdaudiolab

- formant_filter (05. Formant Vocal Filter): No hay filtro de formantes vocal; medir A-E-I-O-U con abdaudiolab.
- Guardar cada barrido como `lut_roland_aira_<bloque>.json` y anadir su `.h` a `OfficialLutModels.h`.
- Regenerar: la fila pasa a `cubierto` en cuanto exista modulo con ese moduleId.

### AIRA-3 DSP nuevo

- fuzz_germanium (11. Germanium Transistor Fuzz): Sin topologia de fuzz ni bias de germanio en el catalogo.
- Crear `specs/modules/<id>.module.json` con los controles del contrato y su test de humo DSP.

### AIRA-4 Unidades y paridad SysEx

- Roland AIRA Bitrazer Modular (SysEx) (bitrazer): cubierto, Filtro medido y crusher portados; quedan GRF 5/6.
- Roland AIRA Demora Modular (SysEx) (demora): cubierto, Delay de alta resolucion; falta LUT de color.
- Roland AIRA Scooper Modular (SysEx) (scooper): dsp, Scatter y looper granular sin equivalente directo.
- Roland AIRA Torcido Modular (SysEx) (torcido): medicion, Curva de distorsion y tone del hardware sin medir.
- Cerrar los 6 GRF por unidad y el protocolo RQ1/DT1 antes de marcar la unidad como completa.

## Regenerar

```bash
node scripts/audit_aira_contracts.mjs
node --test scripts/audit_aira_contracts.test.mjs
git diff --check -- scripts docs
```
