# Cobertura del catalogo de modulos

Generado con `node scripts/audit_catalog_coverage.mjs` sobre `specs/modules/*.module.json`.
Fuentes cruzadas: `Source/Generated/ModuleSpecs.gen.h`, `WebUI/src/preview/wasmSyncTables.mjs`,
`specs/docs/{modules,wave3_5_6,wave4_7,ported}_help.json` y `../ABDShared/Assets/modules/<id>.webp`.

## Resumen

| Categoria | Cobertura | Estado |
| --- | --- | --- |
| ModuleSpecs.gen.h (modulos) | 234/234 | ok |
| ModuleSpecs.gen.h (ParamId) | 798/798 | ok |
| wasmSync.mjs (MODULE_ID_TO_ENUM) | 234/234 | ok |
| wasmSync.mjs (PARAM_KEY_TO_ID) | 798/798 | ok |
| Fichas tecnicas ES/EN | 234/234 | ok |
| Miniaturas WebP | 234/234 | ok |

Catalogo: 234 modulos, 798 parametros numericos y 1 parametro de texto
(`expr_audio.formula`, que vive en `TextParamId`/`kTextParams` y no cuenta como `ParamId`).

Codigo, fichas y miniaturas al 100%.

## Estado por modulo

| Modulo | Familia | Params | ModuleSpecs.gen.h | wasmSync.mjs | Ficha ES/EN | WebP |
| --- | --- | --- | --- | --- | --- | --- |
| `adsr` | env | 4 | ok | ok | ok | ok |
| `ahd_delayed` | env | 3 | ok | ok | ok | ok |
| `allpass_cv` | fx | 1 | ok | ok | ok | ok |
| `allpass_section` | fx | 2 | ok | ok | ok | ok |
| `ana_kick` | osc | 5 | ok | ok | ok | ok |
| `analog_overdrive` | fx | 4 | ok | ok | ok | ok |
| `attenuverter` | utility | 3 | ok | ok | ok | ok |
| `audio_in` | io | 2 | ok | ok | ok | ok |
| `audio_in_8` | io | 1 | ok | ok | ok | ok |
| `audio_out` | io | 3 | ok | ok | ok | ok |
| `audio_out_8` | io | 2 | ok | ok | ok | ok |
| `auto_pan` | fx | 8 | ok | ok | ok | ok |
| `bandpass` | filter | 2 | ok | ok | ok | ok |
| `bbd_delay_mn3207` | fx | 4 | ok | ok | ok | ok |
| `bernoulli_gate` | utility | 1 | ok | ok | ok | ok |
| `bitcrusher` | fx | 2 | ok | ok | ok | ok |
| `bitrazer_vcf` | filter | 3 | ok | ok | ok | ok |
| `blank_panel` | utility | 0 | ok | ok | ok | ok |
| `bonk` | utility | 3 | ok | ok | ok | ok |
| `braids_macro` | osc | 4 | ok | ok | ok | ok |
| `brds_blown` | osc | 3 | ok | ok | ok | ok |
| `brds_bowed` | osc | 3 | ok | ok | ok | ok |
| `brds_csaw` | osc | 3 | ok | ok | ok | ok |
| `brds_feedbackfm` | osc | 3 | ok | ok | ok | ok |
| `brds_fluted` | osc | 3 | ok | ok | ok | ok |
| `brds_fm` | osc | 3 | ok | ok | ok | ok |
| `brds_plucked` | osc | 3 | ok | ok | ok | ok |
| `brds_saw` | osc | 1 | ok | ok | ok | ok |
| `brds_sawswarm` | osc | 3 | ok | ok | ok | ok |
| `brds_struckbell` | osc | 3 | ok | ok | ok | ok |
| `brds_vosim` | osc | 3 | ok | ok | ok | ok |
| `brds_vowel` | osc | 3 | ok | ok | ok | ok |
| `brds_wavetables` | osc | 3 | ok | ok | ok | ok |
| `burst_gate` | sequencer | 0 | ok | ok | ok | ok |
| `buttercoef3` | utility | 0 | ok | ok | ok | ok |
| `cabinet_dist` | fx | 2 | ok | ok | ok | ok |
| `chaos_lfo` | lfo | 3 | ok | ok | ok | ok |
| `chord_gen` | utility | 1 | ok | ok | ok | ok |
| `chorus` | fx | 3 | ok | ok | ok | ok |
| `chorus_d` | fx | 2 | ok | ok | ok | ok |
| `clds` | fx | 14 | ok | ok | ok | ok |
| `clock_divider` | sequencer | 1 | ok | ok | ok | ok |
| `clock_multiplier` | sequencer | 2 | ok | ok | ok | ok |
| `clock_sync` | sequencer | 3 | ok | ok | ok | ok |
| `combulator` | fx | 5 | ok | ok | ok | ok |
| `comparator_logic` | utility | 2 | ok | ok | ok | ok |
| `complex_mod` | utility | 1 | ok | ok | ok | ok |
| `const_cv` | utility | 2 | ok | ok | ok | ok |
| `convolution` | fx | 3 | ok | ok | ok | ok |
| `crossfader` | utility | 1 | ok | ok | ok | ok |
| `cv_accumulator` | utility | 0 | ok | ok | ok | ok |
| `cv_meter` | telemetry | 1 | ok | ok | ok | ok |
| `cv_scenes` | utility | 8 | ok | ok | ok | ok |
| `cv_wrap` | utility | 1 | ok | ok | ok | ok |
| `cz_env8` | env | 18 | ok | ok | ok | ok |
| `decim_delay` | fx | 12 | ok | ok | ok | ok |
| `delta` | filter | 0 | ok | ok | ok | ok |
| `demux_8` | utility | 2 | ok | ok | ok | ok |
| `drift_hub` | utility | 3 | ok | ok | ok | ok |
| `drj_glide_fast` | utility | 1 | ok | ok | ok | ok |
| `drj_multi_lfo` | lfo | 3 | ok | ok | ok | ok |
| `drj_sin_ph_b` | lfo | 1 | ok | ok | ok | ok |
| `drum_synth` | osc | 5 | ok | ok | ok | ok |
| `dual_multi_wave` | lfo | 5 | ok | ok | ok | ok |
| `dual_scope` | telemetry | 2 | ok | ok | ok | ok |
| `ducking_delay` | fx | 5 | ok | ok | ok | ok |
| `dwgs_osc` | osc | 3 | ok | ok | ok | ok |
| `edrum_kick` | osc | 4 | ok | ok | ok | ok |
| `enhancer` | fx | 9 | ok | ok | ok | ok |
| `env_4l4t` | env | 9 | ok | ok | ok | ok |
| `env_ad` | env | 2 | ok | ok | ok | ok |
| `env_ahd` | env | 3 | ok | ok | ok | ok |
| `env_analog` | env | 4 | ok | ok | ok | ok |
| `env_follower` | env | 3 | ok | ok | ok | ok |
| `env_line2` | env | 5 | ok | ok | ok | ok |
| `euclidean_seq` | sequencer | 3 | ok | ok | ok | ok |
| `expr_audio` | utility | 0 | ok | ok | ok | ok |
| `fair_comp` | fx | 12 | ok | ok | ok | ok |
| `fft_analyzer` | telemetry | 1 | ok | ok | ok | ok |
| `fft_complex` | utility | 1 | ok | ok | ok | ok |
| `fft_filter` | filter | 5 | ok | ok | ok | ok |
| `filter_bank` | filter | 15 | ok | ok | ok | ok |
| `flanger` | fx | 6 | ok | ok | ok | ok |
| `freq_shifter` | fx | 5 | ok | ok | ok | ok |
| `gate_and` | utility | 0 | ok | ok | ok | ok |
| `gate_decoder` | utility | 0 | ok | ok | ok | ok |
| `gate_delay` | utility | 2 | ok | ok | ok | ok |
| `gate_or` | utility | 0 | ok | ok | ok | ok |
| `gate_xor` | utility | 0 | ok | ok | ok | ok |
| `graphic_eq` | filter | 5 | ok | ok | ok | ok |
| `hd_env` | env | 1 | ok | ok | ok | ok |
| `highpass` | filter | 2 | ok | ok | ok | ok |
| `hilbert` | filter | 0 | ok | ok | ok | ok |
| `ifft_complex` | utility | 2 | ok | ok | ok | ok |
| `impulse` | utility | 0 | ok | ok | ok | ok |
| `juno_vcf` | filter | 4 | ok | ok | ok | ok |
| `karplus_string` | osc | 4 | ok | ok | ok | ok |
| `keyb_split` | utility | 2 | ok | ok | ok | ok |
| `leaky_integrator` | utility | 0 | ok | ok | ok | ok |
| `lfo` | lfo | 5 | ok | ok | ok | ok |
| `lfo_analog` | lfo | 6 | ok | ok | ok | ok |
| `lfo_sine` | lfo | 1 | ok | ok | ok | ok |
| `lfsr_burst` | utility | 0 | ok | ok | ok | ok |
| `lfsr_seq` | sequencer | 0 | ok | ok | ok | ok |
| `loop_env` | env | 4 | ok | ok | ok | ok |
| `low_pass_gate` | fx | 5 | ok | ok | ok | ok |
| `macro_osc` | osc | 8 | ok | ok | ok | ok |
| `master_limiter` | fx | 3 | ok | ok | ok | ok |
| `math_ops` | utility | 2 | ok | ok | ok | ok |
| `matrix_mixer_4x4` | utility | 16 | ok | ok | ok | ok |
| `mi_beads` | fx | 8 | ok | ok | ok | ok |
| `mi_blades` | filter | 7 | ok | ok | ok | ok |
| `mi_edges` | osc | 8 | ok | ok | ok | ok |
| `mi_elements` | osc | 8 | ok | ok | ok | ok |
| `mi_frames` | utility | 7 | ok | ok | ok | ok |
| `mi_grids` | sequencer | 6 | ok | ok | ok | ok |
| `mi_marbles` | sequencer | 5 | ok | ok | ok | ok |
| `mi_peaks` | utility | 5 | ok | ok | ok | ok |
| `mi_plaits` | osc | 6 | ok | ok | ok | ok |
| `mi_ripples` | filter | 3 | ok | ok | ok | ok |
| `mi_stages` | env | 11 | ok | ok | ok | ok |
| `mi_streams` | utility | 4 | ok | ok | ok | ok |
| `mi_tides` | lfo | 7 | ok | ok | ok | ok |
| `mi_warps` | fx | 4 | ok | ok | ok | ok |
| `midas_eq` | fx | 11 | ok | ok | ok | ok |
| `midi_cv` | io | 3 | ok | ok | ok | ok |
| `midi_monitor` | telemetry | 0 | ok | ok | ok | ok |
| `midi_out` | io | 2 | ok | ok | ok | ok |
| `minmg_vco` | osc | 5 | ok | ok | ok | ok |
| `mixer` | utility | 6 | ok | ok | ok | ok |
| `mixer_8` | utility | 8 | ok | ok | ok | ok |
| `mod_seq_16` | sequencer | 20 | ok | ok | ok | ok |
| `morph_osc_3340` | osc | 6 | ok | ok | ok | ok |
| `ms2000_ensemble` | fx | 2 | ok | ok | ok | ok |
| `ms20_vcf` | filter | 4 | ok | ok | ok | ok |
| `mseg` | env | 2 | ok | ok | ok | ok |
| `multi_tap_delay` | fx | 6 | ok | ok | ok | ok |
| `multiladder` | filter | 3 | ok | ok | ok | ok |
| `multimode_svf` | filter | 2 | ok | ok | ok | ok |
| `mux8` | utility | 0 | ok | ok | ok | ok |
| `mux_4` | utility | 1 | ok | ok | ok | ok |
| `nimbus_granular` | fx | 5 | ok | ok | ok | ok |
| `noise_gate` | fx | 7 | ok | ok | ok | ok |
| `noise_gauss` | utility | 0 | ok | ok | ok | ok |
| `noise_sh` | utility | 1 | ok | ok | ok | ok |
| `notch_filter` | filter | 2 | ok | ok | ok | ok |
| `note_detect` | utility | 1 | ok | ok | ok | ok |
| `note_to_hz` | utility | 0 | ok | ok | ok | ok |
| `octave_switch` | utility | 3 | ok | ok | ok | ok |
| `pan_cv` | utility | 1 | ok | ok | ok | ok |
| `para_eq` | filter | 5 | ok | ok | ok | ok |
| `partial_gen` | utility | 1 | ok | ok | ok | ok |
| `pattern_freeze` | fx | 4 | ok | ok | ok | ok |
| `pattern_gen` | sequencer | 5 | ok | ok | ok | ok |
| `peak_hold` | utility | 2 | ok | ok | ok | ok |
| `phaser4` | fx | 5 | ok | ok | ok | ok |
| `phasor` | osc | 1 | ok | ok | ok | ok |
| `physical_bar` | osc | 4 | ok | ok | ok | ok |
| `ping_pong_delay` | fx | 4 | ok | ok | ok | ok |
| `pink_noise` | utility | 0 | ok | ok | ok | ok |
| `pitch_shifter` | fx | 3 | ok | ok | ok | ok |
| `pm_sine` | osc | 1 | ok | ok | ok | ok |
| `polarizer` | utility | 1 | ok | ok | ok | ok |
| `pole_zero` | filter | 2 | ok | ok | ok | ok |
| `pole_zero_c` | filter | 3 | ok | ok | ok | ok |
| `poly_merge` | utility | 1 | ok | ok | ok | ok |
| `poly_split` | utility | 0 | ok | ok | ok | ok |
| `poly_spread` | utility | 3 | ok | ok | ok | ok |
| `poly_sum` | utility | 2 | ok | ok | ok | ok |
| `ppq2resolution` | utility | 0 | ok | ok | ok | ok |
| `precision_adder` | utility | 4 | ok | ok | ok | ok |
| `pulse_stretch` | sequencer | 1 | ok | ok | ok | ok |
| `pulse_timer` | utility | 0 | ok | ok | ok | ok |
| `quad_sine` | osc | 1 | ok | ok | ok | ok |
| `quad_vca` | utility | 5 | ok | ok | ok | ok |
| `quantizer` | utility | 2 | ok | ok | ok | ok |
| `rand_cv` | utility | 2 | ok | ok | ok | ok |
| `rectifier` | fx | 1 | ok | ok | ok | ok |
| `resonator` | fx | 5 | ok | ok | ok | ok |
| `reverb_fdn` | fx | 5 | ok | ok | ok | ok |
| `rfft` | utility | 1 | ok | ok | ok | ok |
| `rifft` | utility | 2 | ok | ok | ok | ok |
| `ring_mod` | fx | 7 | ok | ok | ok | ok |
| `rngs_chorus` | fx | 2 | ok | ok | ok | ok |
| `rngs_ensemble` | fx | 2 | ok | ok | ok | ok |
| `rngs_reverb` | fx | 5 | ok | ok | ok | ok |
| `rotary_speaker` | fx | 6 | ok | ok | ok | ok |
| `sample_and_hold` | utility | 2 | ok | ok | ok | ok |
| `sample_player` | osc | 5 | ok | ok | ok | ok |
| `schmitt_trigger` | utility | 1 | ok | ok | ok | ok |
| `seq_switch_1_4` | utility | 1 | ok | ok | ok | ok |
| `seq_switch_4_1` | utility | 1 | ok | ok | ok | ok |
| `shimmer_delay` | fx | 5 | ok | ok | ok | ok |
| `signal_conv` | utility | 1 | ok | ok | ok | ok |
| `sine_harmonics` | osc | 8 | ok | ok | ok | ok |
| `slew_glide` | utility | 3 | ok | ok | ok | ok |
| `slew_limiter` | fx | 1 | ok | ok | ok | ok |
| `solina_ensemble` | fx | 6 | ok | ok | ok | ok |
| `spectral_delay` | fx | 5 | ok | ok | ok | ok |
| `step_counter` | sequencer | 1 | ok | ok | ok | ok |
| `step_seq_16` | sequencer | 16 | ok | ok | ok | ok |
| `stereo_lp` | filter | 3 | ok | ok | ok | ok |
| `stereo_vol` | utility | 0 | ok | ok | ok | ok |
| `stereo_width` | fx | 3 | ok | ok | ok | ok |
| `stomp_drive` | fx | 3 | ok | ok | ok | ok |
| `sub_octave` | osc | 1 | ok | ok | ok | ok |
| `supersaw` | osc | 2 | ok | ok | ok | ok |
| `supersquare` | osc | 1 | ok | ok | ok | ok |
| `svf_moffatt_12db` | filter | 3 | ok | ok | ok | ok |
| `sync_saw` | osc | 1 | ok | ok | ok | ok |
| `sync_square` | osc | 1 | ok | ok | ok | ok |
| `tape_delay` | fx | 6 | ok | ok | ok | ok |
| `tb303_vcf` | filter | 2 | ok | ok | ok | ok |
| `tiar_fold` | fx | 1 | ok | ok | ok | ok |
| `tiar_lphp1` | filter | 1 | ok | ok | ok | ok |
| `tiar_selfpm` | osc | 2 | ok | ok | ok | ok |
| `toggle_ff` | sequencer | 0 | ok | ok | ok | ok |
| `tri_vco` | osc | 1 | ok | ok | ok | ok |
| `triggered_buffer` | utility | 0 | ok | ok | ok | ok |
| `tuner` | telemetry | 1 | ok | ok | ok | ok |
| `turing_seq` | sequencer | 4 | ok | ok | ok | ok |
| `user_sampler` | osc | 0 | ok | ok | ok | ok |
| `vca` | vca | 3 | ok | ok | ok | ok |
| `vcf` | filter | 6 | ok | ok | ok | ok |
| `vco` | osc | 5 | ok | ok | ok | ok |
| `vocal_filter` | filter | 9 | ok | ok | ok | ok |
| `vocoder` | fx | 7 | ok | ok | ok | ok |
| `vox_osc` | osc | 3 | ok | ok | ok | ok |
| `vu_scope` | telemetry | 2 | ok | ok | ok | ok |
| `wave_shaper` | fx | 5 | ok | ok | ok | ok |
| `wavefolder` | fx | 4 | ok | ok | ok | ok |
| `wavetable_osc` | osc | 3 | ok | ok | ok | ok |
| `window_shape` | utility | 0 | ok | ok | ok | ok |
| `xy_pad` | utility | 3 | ok | ok | ok | ok |

## Uso

```
node scripts/audit_catalog_coverage.mjs
node --test scripts/audit_catalog_coverage.test.mjs
```
