# 18. Inventario de Compatibilidad Axoloti / Ksoloti (`ABDShared` y Catálogo ABD)

Este documento clasifica los **82 módulos** actuales de `ABDAXModular` (`specs/modules/*.module.json`) según su perfil de exportación hacia **Ksoloti 1.1.0 / Axoloti Core rev1.2** (`BUFSIZE = 16`, `k-rate = 3 kHz`, `float`-only + wrapper Q27 `frac32`, `8 MB` SDRAM).

## 1. Perfiles de exportación

| Perfil | Cantidad | Comportamiento al exportar `.axp` |
| :--- | :---: | :--- |
| **`portable`** | 36 | Exporta directamente a objetos *stock* de Axoloti/Ksoloti (sin avisos bloqueantes). |
| **`visual_thru`** | 2 | Bypass automático en `.axp` (`vu_scope`, `midi_monitor`): no bloquea el patch ni consume DSP en hardware. |
| **`desktop_only`** | 44 | Módulos basados en `ABDShared/Code` o arquitecturas desktop (`clock_sync`, FX avanzados, filtros/osciladores propietarios). Bloquean la exportación `.axp` *stock* hasta disponer del pack `abdsynths/*.axo` custom (Fase 3). |

## 2. Módulos `portable` (36) y `visual_thru` (2)

- **E/S y control**: `midi_cv` (`midi/in/keyb mod`), `midi_out`, `audio_in` (`audio/in stereo`), `audio_out` (`audio/out stereo`), `vu_scope` (`visual_thru`), `midi_monitor` (`visual_thru`).
- **Osciladores y envolventes**: `vco` (`osc/brds/saw`), `brds_saw` (`osc/brds/saw`), `morph_osc_3340` (`pwm`), `macro_osc` (`osc/sine harmonics`), `wavetable_osc`, `edrum_kick` (`osc/sine`), `adsr` (`env/adsr m`), `env_follower` (`env/follower`), `lfo` (`lfo/saw`), `drj_multi_lfo`, `tiar_selfpm`.

> **CV de etapa del `adsr`.** El modulo se exporta con `env/adsr m`, la variante de fabrica que añade los inlets `a`, `d`, `s` y `r` al `gate`. `attack_cv`, `decay_cv` y `release_cv` se suman al tiempo del mando en la misma escala (cada unidad de CV dobla o parte a la mitad el tiempo) y `sustain_cv` se suma al nivel con saturacion, asi que los cuatro CV viajan al `.axp` sin perder cables. Dos limites conviene tenerlos presentes: `retrig` no existe en `env/adsr m` y se omite con el aviso `cable ...: sin equivalente Axoloti (retrig -> ...); se omite`, y en `.pd` el objeto es `vline~`, que solo tiene dos inlets, de modo que los cuatro CV se omiten con el aviso `cable ...: Pure Data no representa attack_cv -> ...; se omite`.
- **Filtros, VCA y FX básicos**: `vcf` (`filter/vcf`), `vca` (`gain/vca`), `analog_overdrive` (`soft`), `stomp_drive` (`dist/soft`), `bbd_delay_mn3207` (`echo fdbk mix`), `rectifier` (`dist/rectifier`).
- **Utilidades y fontanería CV**: `mixer` (`mix/mix 4`), `attenuverter` (`mix/mix 2`), `crossfader` (`mix/xfade`), `pan_cv` (`spat/pan m`), `slew_glide` (`math/glide`), `quantizer` (`harmony/note scale`), `noise_sh` (`noise/uniform`), `rand_cv` (`rand/uniform f trig`), `sample_and_hold` (`samplehold`), `math_ops` (`math/*`), `comparator_logic` (`math/GT`), `mux_4` (`mux/mux 4`), `signal_conv` (`conv/bipolar2unipolar`), `clock_divider` (`logic/counter`), `step_seq_16` (`sel/sel fp 16`).

## 3. Módulos `desktop_only` (`ABDShared/Code` y equivalentes Ksoloti) (44)

| Módulo ABD | Familia | Equivalente *stock* cercano (con aviso) | Estrategia `.axo` custom (Fase 3) |
| :--- | :--- | :--- | :--- |
| `minmg_vco` | `osc` | `osc/brds/saw` | Wrapper Q27 sobre `MorphOsc3340` / PolyBLEP `float`. |
| `juno_vcf`, `tb303_vcf`, `ms20_vcf` | `filter` | `filter/lowpass` | Núcleos ZDF/TPT en `float` (`BUFSIZE = 16`). |
| `svf_moffatt_12db` | `filter` | — | Portar `SvfMoffatt12dB` (`ABDShared/Code/DspPrimitives`). |
| `bitrazer_vcf`, `midas_eq` | `filter` | — | Filtros/EQ de `ABDShared` con tablas portables para WASM. |
| `env_analog` | `env` | `env/envelope` | Envolvente RC exponencial en `k-rate 3 kHz`. |
| `env_4l4t` | `env` | `env/envelope` | `DspNeuronShaper4T4L` (4 niveles/4 tiempos) con trigger y release por gate. |
| `lfo_analog` | `lfo` | `lfo/square` | LFO multi-forma `k-rate`. |
| `clock_sync` | `sequencer` | `midi/in/clock` (parcial) | Sin equivalente DAW host sync en standalone Ksoloti. |
| `drift_hub` | `utility` | — | Matriz de deriva analógica multi-voz (desktop/poly). |
| `chorus`, `solina_ensemble`, `ms2000_ensemble` | `fx` | `fx/chorus` (mono) | BBD / líneas moduladas en SDRAM (`8 MB`). |
| `chorus_d`, `flanger`, `tape_delay`, `rotary_speaker`, `auto_pan` | `fx` | `fx/chorus`, `delay/*` | Adaptadores `float` sobre `Dsp*` de `ABDShared/Code/DspEffects`. |
| `phaser4`, `ring_mod`, `freq_shifter`, `wave_shaper`, `wavefolder`, `low_pass_gate` | `fx` | `dist/*` / `filter/*` | Primitivas `ABDShared/Code/DspPrimitives` en `.axo`. |
| `cabinet_dist` | `fx` | `dist/soft` | `DspRackAmp` estéreo (dos estados L/R) + `DspMS2000VoiceDistortion`. |
| `noise_gate` | `fx` | `env/follower` | `DspNoiseGate` con detección y hold; 7 parámetros. |
| `ducking_delay` | `fx` | `delay/echo` | `DspDuckingDelay` con ducking por envolvente y mezcla seco/húmedo. |
| `decim_delay` | `fx` | `delay/echo` | `DspDecimDelay`: decimación, bit-reduce, SVF y factores rítmicos L/R; 12 parámetros. |
| `enhancer` | `fx` | — | `DspEnhancer`: excitador de tres bandas con graves, medios, agudos y spread estéreo. |
| `combulator` | `fx` | — | `DspCombulator`: dos combs cruzados con delays independientes, feedback y damping. |
| `master_limiter` | `utility` | — | `MasterSafetyLimiter` con techo y release; pensado para el final de cadena. |
| `shimmer_delay`, `reverb_fdn`, `nimbus_granular`, `convolution`, `resonator`, `vocoder`, `fair_comp` | `fx` | `filter/convolution` (parcial) | Buffers grandes en **SDRAM** (`sdram_malloc`) y CPU STM32F4 limitada; mantener como `desktop_only` salvo versiones ligeras. |
| `pitch_shifter`, `spectral_delay`, `pattern_freeze` | `fx` | — | Algoritmos espectrales/FFT: fuera del presupuesto STM32F4 para este lote. |
| `sample_player` | `sampler` | — | Tablas deterministas de 48 kHz; requiere SDRAM y no entra en el lote custom actual. |

Los ocho módulos de los lotes Wave 12 y 13 (`noise_gate`, `cabinet_dist`, `ducking_delay`, `env_4l4t`, `master_limiter`, `decim_delay`, `enhancer`, `combulator`) exportan además su `.axo` en `KsolotiLib/abdsynths/` mediante el perfil `Pack ABD Custom`; sus cabeceras se copian a `KsolotiLib/abdsynths/dsp_core/` y el pack SSOT queda en **15 objetos**.
