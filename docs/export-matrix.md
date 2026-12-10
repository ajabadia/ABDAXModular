# Matriz de exportacion .axp / .pd de los 234 modulos

Auditoria de `scripts/export_matrix_audit.mjs` sobre `specs/modules/*.module.json`.
Cada modulo se monta en un mini-patch sintetico `midi_cv -> modulo -> audio_out`, se resuelve con
`resolveExport` y se emiten `.axp` (Ksoloti 1.1.0) y `.pd` (Pure Data). Los objetos, inlets y outlets
del XML se contrastan con `specs/ksoloti/ksoloti_index.json` resolviendo el `type` por ruta de
`sourcePath`, id exacto y basename (el indice indexa por nombre de fichero).

## Resumen

| Metrica | Resultado |
| --- | --- |
| Modulos auditados | 234 |
| Perfiles | portable 115, desktop_only 113, visual_thru 6 |
| Excepciones | 0 |
| Objeto .axp emitido | 113/234 |
| Objeto .pd emitido | 27/234 |
| Avisos desktop_only | 113/113 |
| Modulos portable con incidencia de indice | 0 |

## Hallazgos

Sin incidencias: los 234 manifiestos resuelven su objeto, inlets y outlets contra `ksoloti_index.json`.

Nota: el indice no declara inlets ni outlets en 0 modulos emitidos; ahi la comprobacion de puertos queda como nota, no como fallo.

## Matriz (portable y visual_thru)

| Modulo | Profile | Objeto .axp | Objeto .pd | Warnings |
| --- | --- | --- | --- | --- |
| `adsr` | portable | env/adsr m | vline~ | 1 |
| `ahd_delayed` | portable | cpwitz/env/ahd-delayed | sin objeto puredata | 1 |
| `allpass_cv` | portable | jho/filter/allpass m | sin objeto puredata | 1 |
| `allpass_section` | portable | filter/allpass | sin objeto puredata | 0 |
| `analog_overdrive` | portable | soft | softclip~ | 1 |
| `attenuverter` | portable | mix/mix 2 | mix/mix 2 | 0 |
| `audio_in` | portable | audio/in stereo | adc~ | 0 |
| `audio_out` | portable | audio/out stereo | dac~ | 0 |
| `bandpass` | portable | filter/bp m | sin objeto puredata | 0 |
| `bbd_delay_mn3207` | portable | echo fdbk mix | delay~ | 1 |
| `bitcrusher` | portable | jho/filter/downsample | sin objeto puredata | 2 |
| `brds_blown` | portable | osc/brds/blown | sin objeto puredata | 1 |
| `brds_bowed` | portable | osc/brds/bowed | sin objeto puredata | 1 |
| `brds_csaw` | portable | osc/brds/csaw | sin objeto puredata | 1 |
| `brds_feedbackfm` | portable | osc/brds/feedbackfm | sin objeto puredata | 1 |
| `brds_fluted` | portable | osc/brds/fluted | sin objeto puredata | 1 |
| `brds_fm` | portable | osc/brds/fm | sin objeto puredata | 1 |
| `brds_plucked` | portable | osc/brds/plucked | sin objeto puredata | 1 |
| `brds_saw` | portable | osc/brds/saw | sin objeto puredata | 1 |
| `brds_sawswarm` | portable | osc/brds/sawswarm | sin objeto puredata | 1 |
| `brds_struckbell` | portable | osc/brds/struckbell | sin objeto puredata | 1 |
| `brds_vosim` | portable | osc/brds/vosim | sin objeto puredata | 1 |
| `brds_vowel` | portable | osc/brds/vowel | sin objeto puredata | 1 |
| `brds_wavetables` | portable | osc/brds/wavetables | sin objeto puredata | 1 |
| `burst_gate` | portable | logic/until | sin objeto puredata | 0 |
| `clds` | portable | fx/clds/clds | sin objeto puredata | 1 |
| `clock_divider` | portable | logic/counter | sin objeto puredata | 0 |
| `comparator_logic` | portable | math/GT | >~ | 0 |
| `crossfader` | portable | mix/xfade | sin objeto puredata | 0 |
| `cv_accumulator` | portable | math/accu_sat | sin objeto puredata | 1 |
| `cv_meter` | visual_thru | visual_thru (puenteado) | snapshot~ | 1 |
| `cv_scenes` | portable | sel/sel dial 8 | sin objeto puredata | 0 |
| `cv_wrap` | portable | math/wrap | sin objeto puredata | 0 |
| `delta` | portable | filter/delta | sin objeto puredata | 1 |
| `demux_8` | portable | cpwitz/demux/demux smooth 8 | sin objeto puredata | 1 |
| `drj_glide_fast` | portable | drj/math/glide_fast | sin objeto puredata | 1 |
| `drj_multi_lfo` | portable | drj/lfo/multi_wave | osc~ | 0 |
| `drj_sin_ph_b` | portable | drj/lfo/phase_sine | sin objeto puredata | 1 |
| `dual_multi_wave` | portable | drj/lfo/multi_wave | sin objeto puredata | 1 |
| `dual_scope` | visual_thru | visual_thru (puenteado) | tabwrite~ | 1 |
| `edrum_kick` | portable | osc/sine | sin objeto puredata | 0 |
| `env_ad` | portable | env/ad | sin objeto puredata | 1 |
| `env_ahd` | portable | env/ahd lin m | sin objeto puredata | 0 |
| `env_follower` | portable | env/follower | env/follower | 0 |
| `env_line2` | portable | env/line 2 | sin objeto puredata | 1 |
| `fft_analyzer` | visual_thru | visual_thru (puenteado) | visual_thru | 1 |
| `gate_and` | portable | logic/and 2 | sin objeto puredata | 1 |
| `gate_decoder` | portable | logic/decode/int 8 | sin objeto puredata | 0 |
| `gate_delay` | portable | timer/delayedpulsedurationm | sin objeto puredata | 0 |
| `gate_or` | portable | logic/or 2 | sin objeto puredata | 0 |
| `gate_xor` | portable | logic/xor 2 | sin objeto puredata | 1 |
| `graphic_eq` | portable | filter/eq5hq | sin objeto puredata | 0 |
| `hd_env` | portable | env/hd lin m | sin objeto puredata | 1 |
| `highpass` | portable | filter/hp m | sin objeto puredata | 0 |
| `impulse` | portable | pulse/dirac | sin objeto puredata | 1 |
| `leaky_integrator` | portable | filter/integrator leaky | sin objeto puredata | 1 |
| `lfo` | portable | lfo/saw | osc~ | 0 |
| `lfo_sine` | portable | lfo/sine r | sin objeto puredata | 0 |
| `lfsr_burst` | portable | pulse/lfsrburst 8 | sin objeto puredata | 0 |
| `lfsr_seq` | portable | seq/lfsrseq | sin objeto puredata | 0 |
| `loop_env` | portable | ksoloti/env/adsr loop | sin objeto puredata | 0 |
| `macro_osc` | portable | osc/sine harmonics | sin objeto puredata | 0 |
| `math_ops` | portable | math/* | *~ | 0 |
| `midi_cv` | portable | midi/in/keyb mod | notein | 1 |
| `midi_monitor` | visual_thru | visual_thru (puenteado) | midi_monitor | 1 |
| `midi_out` | portable | midi/out/note | noteout | 0 |
| `mixer` | portable | mix/mix 4 | +~ | 0 |
| `mixer_8` | portable | mix/mix 8 g | sin objeto puredata | 0 |
| `morph_osc_3340` | portable | osc/pwm | osc~ | 0 |
| `multimode_svf` | portable | filter/multimode svf m | vcf~ | 0 |
| `mux8` | portable | mux/mux 8 | sin objeto puredata | 1 |
| `mux_4` | portable | mux/mux 4 | sin objeto puredata | 0 |
| `noise_gauss` | portable | noise/gaussian | sin objeto puredata | 0 |
| `noise_sh` | portable | noise/uniform | noise/uniform | 1 |
| `notch_filter` | portable | jho/filter/notch | sin objeto puredata | 0 |
| `note_to_hz` | portable | conv/mtof | sin objeto puredata | 0 |
| `pan_cv` | portable | spat/pan m | sin objeto puredata | 0 |
| `para_eq` | portable | jho/filter/para x2 | sin objeto puredata | 0 |
| `phasor` | portable | osc/phasor | sin objeto puredata | 0 |
| `pink_noise` | portable | noise/pink | sin objeto puredata | 0 |
| `pm_sine` | portable | osc/sine lin | sin objeto puredata | 0 |
| `polarizer` | portable | phi/mix/inv cf1cv | sin objeto puredata | 1 |
| `ppq2resolution` | portable | phi/clock/ppq2quant | sin objeto puredata | 1 |
| `pulse_stretch` | portable | timer/pulselength | sin objeto puredata | 1 |
| `pulse_timer` | portable | timer/timeri | sin objeto puredata | 1 |
| `quad_sine` | portable | drj/osc/quad_sine | sin objeto puredata | 0 |
| `quantizer` | portable | harmony/note scale | harmony/note scale | 0 |
| `rand_cv` | portable | rand/uniform f trig | sin objeto puredata | 0 |
| `rectifier` | portable | dist/rectifier | abs~ | 0 |
| `rngs_chorus` | portable | fx/rngs/chorus | sin objeto puredata | 1 |
| `rngs_ensemble` | portable | fx/rngs/ensemble | sin objeto puredata | 1 |
| `rngs_reverb` | portable | fx/rngs/reverb | sin objeto puredata | 1 |
| `sample_and_hold` | portable | samplehold | shold~ | 0 |
| `schmitt_trigger` | portable | dist/schmitttrigger | sin objeto puredata | 0 |
| `signal_conv` | portable | conv/bipolar2unipolar | sin objeto puredata | 0 |
| `sine_harmonics` | portable | cpwitz/osc/sine harmonics | sin objeto puredata | 0 |
| `slew_glide` | portable | math/glide | math/glide | 0 |
| `slew_limiter` | portable | dist/slew | sin objeto puredata | 0 |
| `step_counter` | portable | logic/counter2 | sin objeto puredata | 0 |
| `step_seq_16` | portable | sel/sel fp 16 | sin objeto puredata | 1 |
| `stereo_lp` | portable | jho/filter/lp x2 | sin objeto puredata | 1 |
| `stereo_vol` | portable | drj/audio/stereo_vol | sin objeto puredata | 1 |
| `stomp_drive` | portable | dist/soft | sin objeto puredata | 0 |
| `supersaw` | portable | osc/supersaw | sin objeto puredata | 0 |
| `supersquare` | portable | osc/supersquare | sin objeto puredata | 1 |
| `sync_saw` | portable | osc/saw sync | sin objeto puredata | 0 |
| `sync_square` | portable | osc/square sync | sin objeto puredata | 0 |
| `tiar_fold` | portable | tiar/dist/fold | sin objeto puredata | 1 |
| `tiar_lphp1` | portable | tiar/filter/lphp1 | sin objeto puredata | 1 |
| `tiar_selfpm` | portable | sin objeto .axp | osc~ | 0 |
| `toggle_ff` | portable | logic/flipflop toggle | sin objeto puredata | 1 |
| `tri_vco` | portable | osc/tri | sin objeto puredata | 0 |
| `triggered_buffer` | portable | cpwitz/delay/triggered buffer | sin objeto puredata | 1 |
| `tuner` | visual_thru | visual_thru (puenteado) | sigmund~ | 1 |
| `user_sampler` | portable | wave/play fn stereo | readsf~ | 0 |
| `vca` | portable | gain/vca | *~ | 0 |
| `vcf` | portable | filter/vcf | vcf~ | 0 |
| `vco` | portable | osc/brds/saw | osc~ | 0 |
| `vu_scope` | visual_thru | visual_thru (puenteado) | vu | 1 |
| `wavetable_osc` | portable | sin objeto .axp | tabosc4~ | 0 |
| `window_shape` | portable | math/window | sin objeto puredata | 0 |

## desktop_only

Los 113 modulos `desktop_only` no emiten objeto a ningun formato: `ana_kick`, `audio_in_8`, `audio_out_8`, `auto_pan`, `bernoulli_gate`, `bitrazer_vcf`, `blank_panel`, `bonk`, `braids_macro`, `buttercoef3`, `cabinet_dist`, `chaos_lfo`, `chord_gen`, `chorus`, `chorus_d`, `clock_multiplier`, `clock_sync`, `combulator`, `complex_mod`, `const_cv`, `convolution`, `cz_env8`, `decim_delay`, `drift_hub`, `drum_synth`, `ducking_delay`, `dwgs_osc`, `enhancer`, `env_4l4t`, `env_analog`, `euclidean_seq`, `expr_audio`, `fair_comp`, `fft_complex`, `fft_filter`, `filter_bank`, `flanger`, `freq_shifter`, `hilbert`, `ifft_complex`, `juno_vcf`, `karplus_string`, `keyb_split`, `lfo_analog`, `low_pass_gate`, `master_limiter`, `matrix_mixer_4x4`, `mi_beads`, `mi_blades`, `mi_edges`, `mi_elements`, `mi_frames`, `mi_grids`, `mi_marbles`, `mi_peaks`, `mi_plaits`, `mi_ripples`, `mi_stages`, `mi_streams`, `mi_tides`, `mi_warps`, `midas_eq`, `minmg_vco`, `mod_seq_16`, `ms2000_ensemble`, `ms20_vcf`, `mseg`, `multi_tap_delay`, `multiladder`, `nimbus_granular`, `noise_gate`, `note_detect`, `octave_switch`, `partial_gen`, `pattern_freeze`, `pattern_gen`, `peak_hold`, `phaser4`, `physical_bar`, `ping_pong_delay`, `pitch_shifter`, `pole_zero`, `pole_zero_c`, `poly_merge`, `poly_split`, `poly_spread`, `poly_sum`, `precision_adder`, `quad_vca`, `resonator`, `reverb_fdn`, `rfft`, `rifft`, `ring_mod`, `rotary_speaker`, `sample_player`, `seq_switch_1_4`, `seq_switch_4_1`, `shimmer_delay`, `solina_ensemble`, `spectral_delay`, `stereo_width`, `sub_octave`, `svf_moffatt_12db`, `tape_delay`, `tb303_vcf`, `turing_seq`, `vocal_filter`, `vocoder`, `vox_osc`, `wave_shaper`, `wavefolder`, `xy_pad`.

## Uso

```
node scripts/export_matrix_audit.mjs
node --test scripts/export_matrix_audit.test.mjs
```
