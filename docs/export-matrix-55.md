# Matriz de exportacion .axp / .pd de los 57 modulos

Auditoria de `scripts/export_matrix_audit.mjs` sobre `specs/modules/*.module.json`.
Cada modulo se monta en un mini-patch sintetico `midi_cv -> modulo -> audio_out`, se resuelve con
`resolveExport` y se emiten `.axp` (Ksoloti 1.1.0) y `.pd` (Pure Data). Los objetos, inlets y outlets
del XML se contrastan con `specs/ksoloti/ksoloti_index.json` resolviendo el `type` por ruta de
`sourcePath`, id exacto y basename (el indice indexa por nombre de fichero).

## Resumen

| Metrica | Resultado |
| --- | --- |
| Modulos auditados | 57 |
| Perfiles | portable 30, desktop_only 25, visual_thru 2 |
| Excepciones | 0 |
| Objeto .axp emitido | 30/57 |
| Objeto .pd emitido | 21/57 |
| Avisos desktop_only | 25/25 |
| Modulos portable con incidencia de indice | 0 |

Los 9 portable sin objeto Pure Data en su manifiesto son: `brds_saw`, `clock_divider`, `crossfader`, `edrum_kick`, `macro_osc`, `pan_cv`, `rand_cv`, `step_seq_16`, `stomp_drive`.
Los 2 visual_thru (`midi_monitor`, `vu_scope`) se puentean y no aportan objeto propio a ningun formato.

## Hallazgos

Sin incidencias: los 57 manifiestos resuelven su objeto, inlets y outlets contra `ksoloti_index.json`.

Todos los objetos emitidos resuelven contra el indice, incluidos los que comparten basename
(`saw`, `samplehold`, `xfade`) y los indexados bajo otra ruta (`cpwitz/osc/sine harmonics`).

154 de las 659 entradas del indice no declaran inlets ni outlets; cuando el objeto emitido cae en
una de ellas (p. ej. `midi/in/keyb mod` o `noise/uniform`) la comprobacion de puertos se registra
como nota, no como fallo, porque el indice no ofrece datos que contrastar.

## Matriz

| Modulo | Profile | Objeto .axp | Objeto .pd | Warnings |
| --- | --- | --- | --- | --- |
| `adsr` | portable | `env/adsr` | `vline~` | 0 |
| `analog_overdrive` | portable | `soft` | `softclip~` | 2 |
| `attenuverter` | portable | `mix/mix 2` | `mix/mix 2` | 2 |
| `audio_in` | portable | `audio/in stereo` | `adc~` | 1 |
| `audio_out` | portable | `audio/out stereo` | `dac~` | 0 |
| `bbd_delay_mn3207` | portable | `echo fdbk mix` | `delay~` | 3 |
| `brds_saw` | portable | `osc/brds/saw` | sin objeto puredata | 0 |
| `chorus` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `clock_divider` | portable | `logic/counter` | sin objeto puredata | 0 |
| `clock_sync` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `comparator_logic` | portable | `math/GT` | `>~` | 2 |
| `convolution` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `crossfader` | portable | `mix/xfade` | sin objeto puredata | 0 |
| `drift_hub` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `edrum_kick` | portable | `osc/sine` | sin objeto puredata | 0 |
| `env_analog` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `env_follower` | portable | `env/follower` | `env/follower` | 2 |
| `fair_comp` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `freq_shifter` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `juno_vcf` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `lfo` | portable | `lfo/saw` | `osc~` | 0 |
| `lfo_analog` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `low_pass_gate` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `macro_osc` | portable | `osc/sine harmonics` | sin objeto puredata | 0 |
| `math_ops` | portable | `math/*` | `*~` | 2 |
| `midi_cv` | portable | `midi/in/keyb mod` | `notein` | 1 |
| `midi_monitor` | visual_thru | visual_thru (puenteado) | visual_thru | 1 |
| `minmg_vco` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `mixer` | portable | `mix/mix 4` | `+~` | 0 |
| `morph_osc_3340` | portable | `pwm` | `osc~` | 2 |
| `ms2000_ensemble` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `ms20_vcf` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `nimbus_granular` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `noise_sh` | portable | `noise/uniform` | `noise/uniform` | 3 |
| `pan_cv` | portable | `spat/pan m` | sin objeto puredata | 0 |
| `phaser4` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `quantizer` | portable | `harmony/note scale` | `harmony/note scale` | 2 |
| `rand_cv` | portable | `rand/uniform f trig` | sin objeto puredata | 0 |
| `rectifier` | portable | `dist/rectifier` | `abs~` | 2 |
| `resonator` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `reverb_fdn` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `ring_mod` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `sample_and_hold` | portable | `samplehold` | `shold~` | 2 |
| `shimmer_delay` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `slew_glide` | portable | `math/glide` | `math/glide` | 2 |
| `solina_ensemble` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `step_seq_16` | portable | `sel/sel fp 16` | sin objeto puredata | 1 |
| `stomp_drive` | portable | `dist/soft` | sin objeto puredata | 0 |
| `svf_moffatt_12db` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `tb303_vcf` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `vca` | portable | `gain/vca` | `*~` | 0 |
| `vcf` | portable | `filter/vcf` | `vcf~` | 0 |
| `vco` | portable | `osc/brds/saw` | `osc~` | 0 |
| `vocoder` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `vu_scope` | visual_thru | visual_thru (puenteado) | visual_thru | 1 |
| `wave_shaper` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |
| `wavefolder` | desktop_only | desktop_only (no emitido) | desktop_only | 1 |

## Uso

```
node scripts/export_matrix_audit.mjs
node --test scripts/export_matrix_audit.test.mjs
```
