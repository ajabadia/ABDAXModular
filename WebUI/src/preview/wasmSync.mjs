export const MODULE_ID_TO_ENUM = Object.freeze({
  adsr: 0, ahd_delayed: 1, allpass_cv: 2, allpass_section: 3, ana_kick: 4, analog_overdrive: 5, attenuverter: 6, audio_in: 7, audio_out: 8, auto_pan: 9, bandpass: 10, bbd_delay_mn3207: 11, bernoulli_gate: 12, bitcrusher: 13, bitrazer_vcf: 14, blank_panel: 15, braids_macro: 16, brds_feedbackfm: 17,
  brds_fm: 18, brds_plucked: 19, brds_saw: 20, brds_sawswarm: 21, brds_struckbell: 22, brds_vosim: 23, burst_gate: 24, cabinet_dist: 25, chaos_lfo: 26, chord_gen: 27, chorus: 28, chorus_d: 29, clock_divider: 30, clock_multiplier: 31, clock_sync: 32, combulator: 33, comparator_logic: 34, const_cv: 35,
  convolution: 36, crossfader: 37, cv_accumulator: 38, cv_meter: 39, cv_scenes: 40, cv_wrap: 41, cz_env8: 42, decim_delay: 43, delta: 44, demux_8: 45, drift_hub: 46, drj_multi_lfo: 47, drum_synth: 48, dual_multi_wave: 49, dual_scope: 50, ducking_delay: 51, dwgs_osc: 52, edrum_kick: 53,
  enhancer: 54, env_4l4t: 55, env_ad: 56, env_ahd: 57, env_analog: 58, env_follower: 59, env_line2: 60, euclidean_seq: 61, fair_comp: 62, fft_analyzer: 63, filter_bank: 64, flanger: 65, freq_shifter: 66, gate_and: 67, gate_decoder: 68, gate_delay: 69, gate_or: 70, gate_xor: 71,
  graphic_eq: 72, hd_env: 73, highpass: 74, impulse: 75, juno_vcf: 76, karplus_string: 77, keyb_split: 78, leaky_integrator: 79, lfo: 80, lfo_analog: 81, lfo_sine: 82, lfsr_burst: 83, lfsr_seq: 84, loop_env: 85, low_pass_gate: 86, macro_osc: 87, master_limiter: 88, math_ops: 89,
  matrix_mixer_4x4: 90, mi_blades: 91, mi_grids: 92, mi_marbles: 93, mi_plaits: 94, mi_ripples: 95, mi_stages: 96, mi_streams: 97, mi_tides: 98, mi_warps: 99, midas_eq: 100, midi_cv: 101, midi_monitor: 102, midi_out: 103, minmg_vco: 104, mixer: 105, mixer_8: 106, mod_seq_16: 107,
  morph_osc_3340: 108, ms2000_ensemble: 109, ms20_vcf: 110, mseg: 111, multiladder: 112, multimode_svf: 113, mux8: 114, mux_4: 115, nimbus_granular: 116, noise_gate: 117, noise_gauss: 118, noise_sh: 119, notch_filter: 120, note_detect: 121, note_to_hz: 122, octave_switch: 123, pan_cv: 124, para_eq: 125,
  partial_gen: 126, pattern_freeze: 127, pattern_gen: 128, peak_hold: 129, phaser4: 130, phasor: 131, physical_bar: 132, ping_pong_delay: 133, pink_noise: 134, pitch_shifter: 135, pm_sine: 136, polarizer: 137, poly_merge: 138, poly_split: 139, poly_spread: 140, poly_sum: 141, ppq2resolution: 142, precision_adder: 143,
  pulse_stretch: 144, pulse_timer: 145, quad_sine: 146, quad_vca: 147, quantizer: 148, rand_cv: 149, rectifier: 150, resonator: 151, reverb_fdn: 152, ring_mod: 153, rngs_reverb: 154, rotary_speaker: 155, sample_and_hold: 156, sample_player: 157, schmitt_trigger: 158, seq_switch_1_4: 159, seq_switch_4_1: 160, shimmer_delay: 161,
  signal_conv: 162, sine_harmonics: 163, slew_glide: 164, slew_limiter: 165, solina_ensemble: 166, spectral_delay: 167, step_counter: 168, step_seq_16: 169, stereo_lp: 170, stereo_vol: 171, stereo_width: 172, stomp_drive: 173, sub_octave: 174, supersaw: 175, supersquare: 176, svf_moffatt_12db: 177, sync_saw: 178, sync_square: 179,
  tape_delay: 180, tb303_vcf: 181, tiar_selfpm: 182, toggle_ff: 183, tri_vco: 184, triggered_buffer: 185, tuner: 186, turing_seq: 187, user_sampler: 188, vca: 189, vcf: 190, vco: 191, vocal_filter: 192, vocoder: 193, vox_osc: 194, vu_scope: 195, wave_shaper: 196, wavefolder: 197,
  wavetable_osc: 198, window_shape: 199, xy_pad: 200
});

export const PARAM_KEY_TO_ID = Object.freeze({
  adsr_attack: 1, adsr_decay: 2, adsr_release: 3, adsr_sustain: 4, ahd_delayed_a: 5, ahd_delayed_d: 6, ahd_delayed_delay: 7, allpass_cv_delay: 8, allpass_section_delay: 9, allpass_section_g: 10, ana_kick_decay: 11, ana_kick_drive: 12, ana_kick_punch: 13, ana_kick_sat: 14, ana_kick_tune: 15, analog_overdrive_drive: 16, analog_overdrive_mix: 17, analog_overdrive_symmetry: 18,
  analog_overdrive_tone: 19, attenuverter_atten: 20, attenuverter_mode: 21, attenuverter_offset: 22, audio_in_gain: 23, audio_in_monitor: 24, audio_out_level: 25, audio_out_limiter: 26, audio_out_pan: 27, auto_pan_attack: 28, auto_pan_depth: 29, auto_pan_env_depth: 30, auto_pan_env_spd: 31, auto_pan_hold: 32, auto_pan_release: 33, auto_pan_speed: 34, auto_pan_wave: 35, bandpass_pitch: 36,
  bandpass_reso: 37, bbd_delay_mn3207_feedback: 38, bbd_delay_mn3207_mix: 39, bbd_delay_mn3207_mod_depth: 40, bbd_delay_mn3207_time: 41, bernoulli_gate_prob: 42, bitcrusher_bits: 43, bitcrusher_rate: 44, bitrazer_vcf_cutoff: 45, bitrazer_vcf_drive: 46, bitrazer_vcf_resonance: 47, braids_macro_color: 48, braids_macro_pitch: 49, braids_macro_shape: 50, braids_macro_timbre: 51, brds_feedbackfm_color: 52, brds_feedbackfm_pitch: 53, brds_feedbackfm_timbre: 54,
  brds_fm_color: 55, brds_fm_pitch: 56, brds_fm_timbre: 57, brds_plucked_color: 58, brds_plucked_pitch: 59, brds_plucked_timbre: 60, brds_saw_pitch: 61, brds_sawswarm_color: 62, brds_sawswarm_pitch: 63, brds_sawswarm_timbre: 64, brds_struckbell_color: 65, brds_struckbell_pitch: 66, brds_struckbell_timbre: 67, brds_vosim_color: 68, brds_vosim_pitch: 69, brds_vosim_timbre: 70, cabinet_dist_drive: 71, cabinet_dist_mix: 72,
  chaos_lfo_chaos: 73, chaos_lfo_damp: 74, chaos_lfo_rate: 75, chord_gen_chord_type: 76, chorus_depth: 77, chorus_mix: 78, chorus_rate_hz: 79, chorus_d_mix: 80, chorus_d_mode: 81, clock_divider_div: 82, clock_multiplier_mult: 83, clock_multiplier_swing: 84, clock_sync_bpm: 85, clock_sync_div: 86, clock_sync_sync_host: 87, combulator_damping: 88, combulator_delay_l: 89, combulator_delay_r: 90,
  combulator_feedback: 91, combulator_mix: 92, comparator_logic_flipflop_mode: 93, comparator_logic_threshold: 94, const_cv_mode: 95, const_cv_value: 96, convolution_attenuation: 97, convolution_decay: 98, convolution_length: 99, crossfader_amount: 100, cv_meter_mode: 101, cv_scenes_preset_1: 102, cv_scenes_preset_2: 103, cv_scenes_preset_3: 104, cv_scenes_preset_4: 105, cv_scenes_preset_5: 106, cv_scenes_preset_6: 107, cv_scenes_preset_7: 108,
  cv_scenes_preset_8: 109, cv_wrap_bits: 110, cz_env8_end: 111, cz_env8_level1: 112, cz_env8_level2: 113, cz_env8_level3: 114, cz_env8_level4: 115, cz_env8_level5: 116, cz_env8_level6: 117, cz_env8_level7: 118, cz_env8_level8: 119, cz_env8_rate1: 120, cz_env8_rate2: 121, cz_env8_rate3: 122, cz_env8_rate4: 123, cz_env8_rate5: 124, cz_env8_rate6: 125, cz_env8_rate7: 126,
  cz_env8_rate8: 127, cz_env8_sustain: 128, decim_delay_bit_reduce: 129, decim_delay_cutoff: 130, decim_delay_decimate_pre: 131, decim_delay_downsample: 132, decim_delay_factor_l: 133, decim_delay_factor_r: 134, decim_delay_feed_l: 135, decim_delay_feed_r: 136, decim_delay_filter_type: 137, decim_delay_mix: 138, decim_delay_resonance: 139, decim_delay_time: 140, demux_8_fall: 141, demux_8_rise: 142, drift_hub_drift_rate: 143, drift_hub_param_drift: 144,
  drift_hub_voice_drift: 145, drj_multi_lfo_phase: 146, drj_multi_lfo_rate: 147, drj_multi_lfo_shape: 148, drum_synth_m_decay: 149, drum_synth_m_tune: 150, drum_synth_mix: 151, drum_synth_s_decay: 152, drum_synth_s_tune: 153, dual_multi_wave_amp: 154, dual_multi_wave_pitch: 155, dual_multi_wave_pw: 156, dual_multi_wave_unipolar: 157, dual_multi_wave_wave: 158, dual_scope_gain: 159, dual_scope_mode: 160, ducking_delay_feedback: 161, ducking_delay_mix: 162,
  ducking_delay_ratio: 163, ducking_delay_threshold: 164, ducking_delay_time: 165, dwgs_osc_coarse: 166, dwgs_osc_fine: 167, dwgs_osc_wave: 168, edrum_kick_decay: 169, edrum_kick_drive: 170, edrum_kick_punch: 171, edrum_kick_tune: 172, enhancer_bass_freq: 173, enhancer_bass_gain: 174, enhancer_hi_freq: 175, enhancer_hi_gain: 176, enhancer_mid_gain: 177, enhancer_mid_q: 178, enhancer_out_gain: 179, enhancer_solo: 180,
  enhancer_spread: 181, env_4l4t_level1: 182, env_4l4t_level2: 183, env_4l4t_level3: 184, env_4l4t_level4: 185, env_4l4t_repeat: 186, env_4l4t_time1: 187, env_4l4t_time2: 188, env_4l4t_time3: 189, env_4l4t_time4: 190, env_ad_attack: 191, env_ad_decay: 192, env_ahd_attack: 193, env_ahd_decay: 194, env_ahd_hold: 195, env_analog_attack: 196, env_analog_decay: 197, env_analog_release: 198,
  env_analog_sustain: 199, env_follower_attack: 200, env_follower_mode: 201, env_follower_release: 202, env_line2_level0: 203, env_line2_level1: 204, env_line2_level2: 205, env_line2_time_a: 206, env_line2_time_b: 207, euclidean_seq_pulses: 208, euclidean_seq_rotation: 209, euclidean_seq_steps: 210, fair_comp_bias_balance: 211, fair_comp_dc_bias_lm: 212, fair_comp_dc_bias_rs: 213, fair_comp_input_gain_lm: 214, fair_comp_input_gain_rs: 215, fair_comp_mode: 216,
  fair_comp_output_gain_lm: 217, fair_comp_output_gain_rs: 218, fair_comp_threshold_lm: 219, fair_comp_threshold_rs: 220, fair_comp_time_const_lm: 221, fair_comp_time_const_rs: 222, fft_analyzer_gain: 223, filter_bank_b110: 224, filter_bank_b1300: 225, filter_bank_b170: 226, filter_bank_b1900: 227, filter_bank_b250: 228, filter_bank_b2900: 229, filter_bank_b380: 230, filter_bank_b4200: 231, filter_bank_b50: 232, filter_bank_b570: 233, filter_bank_b6400: 234,
  filter_bank_b75: 235, filter_bank_b8300: 236, filter_bank_b850: 237, filter_bank_bypass: 238, flanger_base_delay: 239, flanger_depth_l: 240, flanger_depth_r: 241, flanger_feedback: 242, flanger_phase: 243, flanger_rate: 244, freq_shifter_feedback: 245, freq_shifter_lfo_depth: 246, freq_shifter_lfo_rate: 247, freq_shifter_mix: 248, freq_shifter_shift_norm: 249, gate_delay_delay: 250, gate_delay_length: 251, graphic_eq_high: 252,
  graphic_eq_high_mid: 253, graphic_eq_low: 254, graphic_eq_low_mid: 255, graphic_eq_mid: 256, hd_env_decay: 257, highpass_pitch: 258, highpass_reso: 259, juno_vcf_cutoff: 260, juno_vcf_drive: 261, juno_vcf_mode: 262, juno_vcf_resonance: 263, karplus_string_brightness: 264, karplus_string_damping: 265, karplus_string_decay: 266, karplus_string_tune: 267, keyb_split_lower: 268, keyb_split_upper: 269, lfo_bipolar: 270,
  lfo_phase: 271, lfo_pw: 272, lfo_rate: 273, lfo_waveform: 274, lfo_analog_bipolar: 275, lfo_analog_delay: 276, lfo_analog_depth: 277, lfo_analog_rate: 278, lfo_analog_slew: 279, lfo_analog_waveform: 280, lfo_sine_rate: 281, loop_env_attack: 282, loop_env_decay: 283, loop_env_release: 284, loop_env_sustain: 285, low_pass_gate_attack: 286, low_pass_gate_mode: 287, low_pass_gate_ping: 288,
  low_pass_gate_release: 289, low_pass_gate_resonance: 290, macro_osc_fund: 291, macro_osc_h2: 292, macro_osc_h3: 293, macro_osc_h4: 294, macro_osc_h5: 295, macro_osc_h6: 296, macro_osc_h7: 297, macro_osc_sub: 298, master_limiter_ceiling: 299, master_limiter_enabled: 300, master_limiter_release: 301, math_ops_div_floor: 302, math_ops_invert_b: 303, matrix_mixer_4x4_g11: 304, matrix_mixer_4x4_g12: 305, matrix_mixer_4x4_g13: 306,
  matrix_mixer_4x4_g14: 307, matrix_mixer_4x4_g21: 308, matrix_mixer_4x4_g22: 309, matrix_mixer_4x4_g23: 310, matrix_mixer_4x4_g24: 311, matrix_mixer_4x4_g31: 312, matrix_mixer_4x4_g32: 313, matrix_mixer_4x4_g33: 314, matrix_mixer_4x4_g34: 315, matrix_mixer_4x4_g41: 316, matrix_mixer_4x4_g42: 317, matrix_mixer_4x4_g43: 318, matrix_mixer_4x4_g44: 319, mi_blades_crossfade: 320, mi_blades_drive: 321, mi_blades_fold: 322, mi_blades_freq: 323, mi_blades_mode: 324,
  mi_blades_morph: 325, mi_blades_res: 326, mi_grids_chaos: 327, mi_grids_dens_1: 328, mi_grids_dens_2: 329, mi_grids_dens_3: 330, mi_grids_x: 331, mi_grids_y: 332, mi_marbles_bias: 333, mi_marbles_deja_vu: 334, mi_marbles_rate: 335, mi_marbles_spread: 336, mi_marbles_steps: 337, mi_plaits_harmonics: 338, mi_plaits_lpg_decay: 339, mi_plaits_model: 340, mi_plaits_morph: 341, mi_plaits_timbre: 342,
  mi_plaits_voices: 343, mi_ripples_cutoff: 344, mi_ripples_drive: 345, mi_ripples_resonance: 346, mi_stages_level: 347, mi_stages_mode: 348, mi_stages_segments: 349, mi_stages_shape: 350, mi_stages_time: 351, mi_stages_type_1: 352, mi_stages_type_2: 353, mi_stages_type_3: 354, mi_stages_type_4: 355, mi_stages_type_5: 356, mi_stages_type_6: 357, mi_streams_level: 358, mi_streams_mod: 359, mi_streams_mode: 360,
  mi_streams_shape: 361, mi_tides_frequency: 362, mi_tides_mode: 363, mi_tides_range: 364, mi_tides_shape: 365, mi_tides_shift: 366, mi_tides_slope: 367, mi_tides_smoothness: 368, mi_warps_algorithm: 369, mi_warps_level_1: 370, mi_warps_level_2: 371, mi_warps_timbre: 372, midas_eq_eq_in: 373, midas_eq_high_mid_freq: 374, midas_eq_high_mid_gain: 375, midas_eq_high_mid_q: 376, midas_eq_high_shelf_freq: 377, midas_eq_high_shelf_gain: 378,
  midas_eq_low_freq: 379, midas_eq_low_gain: 380, midas_eq_low_mid_freq: 381, midas_eq_low_mid_gain: 382, midas_eq_low_mid_q: 383, midi_cv_bend_range: 384, midi_cv_channel: 385, midi_cv_voices: 386, midi_out_cc_num: 387, midi_out_channel: 388, minmg_vco_coarse: 389, minmg_vco_current: 390, minmg_vco_fine: 391, minmg_vco_fm_amount: 392, minmg_vco_pulse_width: 393, mixer_dc_coupling: 394, mixer_gain_1: 395, mixer_gain_2: 396,
  mixer_gain_3: 397, mixer_gain_4: 398, mixer_master: 399, mixer_8_gain_1: 400, mixer_8_gain_2: 401, mixer_8_gain_3: 402, mixer_8_gain_4: 403, mixer_8_gain_5: 404, mixer_8_gain_6: 405, mixer_8_gain_7: 406, mixer_8_gain_8: 407, mod_seq_16_length: 408, mod_seq_16_mode: 409, mod_seq_16_motion: 410, mod_seq_16_rate: 411, mod_seq_16_step1: 412, mod_seq_16_step10: 413, mod_seq_16_step11: 414,
  mod_seq_16_step12: 415, mod_seq_16_step13: 416, mod_seq_16_step14: 417, mod_seq_16_step15: 418, mod_seq_16_step16: 419, mod_seq_16_step2: 420, mod_seq_16_step3: 421, mod_seq_16_step4: 422, mod_seq_16_step5: 423, mod_seq_16_step6: 424, mod_seq_16_step7: 425, mod_seq_16_step8: 426, mod_seq_16_step9: 427, morph_osc_3340_coarse: 428, morph_osc_3340_fine: 429, morph_osc_3340_fm_amount: 430, morph_osc_3340_morph: 431, morph_osc_3340_pulse_width: 432,
  morph_osc_3340_sub_ratio: 433, ms2000_ensemble_depth: 434, ms2000_ensemble_speed: 435, ms20_vcf_cutoff: 436, ms20_vcf_drive: 437, ms20_vcf_mode: 438, ms20_vcf_resonance: 439, mseg_mode: 440, mseg_rate_hz: 441, multiladder_cutoff: 442, multiladder_resonance: 443, multiladder_spread: 444, multimode_svf_cutoff: 445, multimode_svf_resonance: 446, mux_4_select: 447, nimbus_granular_density: 448, nimbus_granular_feedback: 449, nimbus_granular_grain_size: 450,
  nimbus_granular_mix: 451, nimbus_granular_pitch: 452, noise_gate_attack: 453, noise_gate_hold: 454, noise_gate_mode: 455, noise_gate_punch: 456, noise_gate_range: 457, noise_gate_release: 458, noise_gate_threshold: 459, noise_sh_mode: 460, notch_filter_pitch: 461, notch_filter_reso: 462, note_detect_note: 463, octave_switch_down: 464, octave_switch_smooth: 465, octave_switch_up: 466, pan_cv_pan: 467, para_eq_fx2: 468,
  para_eq_gain: 469, para_eq_on: 470, para_eq_pitch: 471, para_eq_reso: 472, partial_gen_partials: 473, pattern_freeze_feedback: 474, pattern_freeze_length: 475, pattern_freeze_mix: 476, pattern_freeze_regenerate: 477, pattern_gen_bank: 478, pattern_gen_low_delta: 479, pattern_gen_mono: 480, pattern_gen_pattern: 481, pattern_gen_step: 482, peak_hold_decay: 483, peak_hold_threshold: 484, phaser4_depth: 485, phaser4_feedback: 486,
  phaser4_max_hz: 487, phaser4_min_hz: 488, phaser4_rate_hz: 489, phasor_pitch: 490, physical_bar_damping: 491, physical_bar_decay: 492, physical_bar_material: 493, physical_bar_tune: 494, ping_pong_delay_feedback: 495, ping_pong_delay_mix: 496, ping_pong_delay_time: 497, ping_pong_delay_tone: 498, pitch_shifter_fine: 499, pitch_shifter_mix: 500, pitch_shifter_semitones: 501, pm_sine_freq: 502, polarizer_inv: 503, poly_merge_channels: 504,
  poly_spread_channels: 505, poly_spread_mode: 506, poly_spread_spread: 507, poly_sum_level: 508, poly_sum_norm: 509, precision_adder_gain_a: 510, precision_adder_gain_b: 511, precision_adder_gain_c: 512, precision_adder_offset: 513, pulse_stretch_length: 514, quad_sine_pitch: 515, quad_vca_level_1: 516, quad_vca_level_2: 517, quad_vca_level_3: 518, quad_vca_level_4: 519, quad_vca_response: 520, quantizer_scale: 521, quantizer_tonic: 522,
  rand_cv_range: 523, rand_cv_slew: 524, rectifier_mode: 525, resonator_damping: 526, resonator_frequency: 527, resonator_mix: 528, resonator_mode: 529, resonator_resonance: 530, reverb_fdn_damping: 531, reverb_fdn_decay: 532, reverb_fdn_diffusion: 533, reverb_fdn_mix: 534, reverb_fdn_size: 535, ring_mod_drive: 536, ring_mod_freq_norm: 537, ring_mod_lfo_depth: 538, ring_mod_lfo_rate: 539, ring_mod_mix: 540,
  ring_mod_threshold: 541, ring_mod_waveform: 542, rngs_reverb_amount: 543, rngs_reverb_diffusion: 544, rngs_reverb_gain: 545, rngs_reverb_lowpass: 546, rngs_reverb_time: 547, rotary_speaker_accel: 548, rotary_speaker_balance: 549, rotary_speaker_distance: 550, rotary_speaker_fast: 551, rotary_speaker_hi_speed: 552, rotary_speaker_lo_speed: 553, sample_and_hold_slew: 554, sample_and_hold_threshold: 555, sample_player_bank: 556, sample_player_decay: 557, sample_player_pitch: 558,
  sample_player_reverse: 559, sample_player_start: 560, schmitt_trigger_hysteresis: 561, seq_switch_1_4_steps: 562, seq_switch_4_1_steps: 563, shimmer_delay_feedback: 564, shimmer_delay_mix: 565, shimmer_delay_pitch_norm: 566, shimmer_delay_reverb_mix: 567, shimmer_delay_time_norm: 568, signal_conv_mode: 569, sine_harmonics_fifth: 570, sine_harmonics_fourth: 571, sine_harmonics_fund: 572, sine_harmonics_second: 573, sine_harmonics_seventh: 574, sine_harmonics_sixth: 575, sine_harmonics_sub: 576,
  sine_harmonics_third: 577, slew_glide_fall: 578, slew_glide_mode: 579, slew_glide_rise: 580, slew_limiter_slew: 581, solina_ensemble_depth: 582, solina_ensemble_feedback: 583, solina_ensemble_mix: 584, solina_ensemble_mode: 585, solina_ensemble_rate: 586, solina_ensemble_spread: 587, spectral_delay_bandwidth: 588, spectral_delay_diffusion: 589, spectral_delay_feedback: 590, spectral_delay_mix: 591, spectral_delay_time: 592, step_counter_maximum: 593, step_seq_16_step1: 594,
  step_seq_16_step10: 595, step_seq_16_step11: 596, step_seq_16_step12: 597, step_seq_16_step13: 598, step_seq_16_step14: 599, step_seq_16_step15: 600, step_seq_16_step16: 601, step_seq_16_step2: 602, step_seq_16_step3: 603, step_seq_16_step4: 604, step_seq_16_step5: 605, step_seq_16_step6: 606, step_seq_16_step7: 607, step_seq_16_step8: 608, step_seq_16_step9: 609, stereo_lp_cutoff: 610, stereo_lp_fx2: 611, stereo_lp_resonance: 612,
  stereo_width_bass_mono: 613, stereo_width_level: 614, stereo_width_width: 615, stomp_drive_drive: 616, stomp_drive_level: 617, stomp_drive_tone: 618, sub_octave_blend: 619, supersaw_detune: 620, supersaw_pitch: 621, supersquare_pitch: 622, svf_moffatt_12db_cutoff: 623, svf_moffatt_12db_mode: 624, svf_moffatt_12db_resonance: 625, sync_saw_pitch: 626, sync_square_pitch: 627, tape_delay_feedback: 628, tape_delay_mix: 629, tape_delay_saturation: 630,
  tape_delay_time: 631, tape_delay_tone: 632, tape_delay_wobble: 633, tb303_vcf_cutoff: 634, tb303_vcf_resonance: 635, tiar_selfpm_coarse: 636, tiar_selfpm_fb_amt: 637, tri_vco_pitch: 638, tuner_ref_a4: 639, turing_seq_length: 640, turing_seq_prob: 641, turing_seq_range: 642, turing_seq_scale: 643, vca_curve: 644, vca_cv_amount: 645, vca_gain: 646, vcf_cutoff: 647, vcf_cv_amount: 648,
  vcf_drive: 649, vcf_keytrack: 650, vcf_mode: 651, vcf_resonance: 652, vco_coarse: 653, vco_fine: 654, vco_fm_amount: 655, vco_pulse_width: 656, vco_waveform: 657, vocal_filter_freq: 658, vocal_filter_freq_mod: 659, vocal_filter_in_gain: 660, vocal_filter_resonance: 661, vocal_filter_vowel_l: 662, vocal_filter_vowel_m: 663, vocal_filter_vowel_mod: 664, vocal_filter_vowel_r: 665, vocal_filter_vowel_sel: 666,
  vocoder_attack_sec: 667, vocoder_band_count: 668, vocoder_formant_shift: 669, vocoder_max_hz: 670, vocoder_min_hz: 671, vocoder_release_sec: 672, vocoder_use_internal: 673, vox_osc_fine: 674, vox_osc_formant: 675, vox_osc_vowel: 676, vu_scope_gain: 677, vu_scope_timebase: 678, wave_shaper_gain: 679, wave_shaper_mix: 680, wave_shaper_shape: 681, wave_shaper_symmetry: 682, wave_shaper_tone: 683, wavefolder_drive: 684,
  wavefolder_symmetry: 685, wavefolder_tone: 686, wavefolder_tune: 687, wavetable_osc_bank: 688, wavetable_osc_coarse: 689, wavetable_osc_timbre: 690, xy_pad_gate: 691, xy_pad_x: 692, xy_pad_y: 693
});

export function getModuleEnumId(moduleId) {
  return Object.hasOwn(MODULE_ID_TO_ENUM, moduleId) ? MODULE_ID_TO_ENUM[moduleId] : -1;
}

export function getParamEnumId(moduleId, paramId) {
  const key = `${moduleId}_${paramId}`;
  return Object.hasOwn(PARAM_KEY_TO_ID, key) ? PARAM_KEY_TO_ID[key] : 0;
}

export function getParamNameFromEnum(moduleId, paramEnum) {
  const prefix = `${moduleId}_`;
  for (const [k, id] of Object.entries(PARAM_KEY_TO_ID)) {
    if (id === paramEnum && k.startsWith(prefix)) return k.slice(prefix.length);
  }
  return '';
}

export function getPortLocalIndex(spec, portId, direction) {
  if (!spec || !Array.isArray(spec.ports)) return -1;
  let idx = 0;
  for (const p of spec.ports) {
    if (p.direction !== direction) continue;
    if (p.id === portId) return idx;
    idx += 1;
  }
  return -1;
}

export function createInstanceKeyRegistry() {
  const keys = new Map();
  const reverse = new Map();
  let nextKey = 1;
  return {
    get(instanceId) { return keys.get(instanceId) ?? 0; },
    findByKey(instanceKey) { return reverse.get(instanceKey) ?? ''; },
    getOrAssign(instanceId) {
      if (!instanceId) return 0;
      const existing = keys.get(instanceId);
      if (existing) return existing;
      const assigned = nextKey++;
      keys.set(instanceId, assigned);
      reverse.set(assigned, instanceId);
      return assigned;
    },
    size() { return keys.size; },
  };
}

export function buildSyncGraphPayload({
  modules = [],
  cables = [],
  specsById,
  keyRegistry = createInstanceKeyRegistry(),
  includeNormalled = true,
  macroMap = {},
  getNorm01 = null,
  routing = null,
}) {
  const nodes = [];
  const moduleByInstance = new Map();
  let audioInKey = 0;
  let audioOutKey = 0;

  for (const inst of modules) {
    const moduleIdEnum = getModuleEnumId(inst.moduleId);
    if (moduleIdEnum < 0) continue;
    const instanceKey = keyRegistry.getOrAssign(inst.instanceId);
    if (!instanceKey) continue;
    nodes.push({ instanceKey, instanceId: inst.instanceId, moduleIdEnum, bypassed: Boolean(inst.bypassed) });
    moduleByInstance.set(inst.instanceId, inst);
    if (!audioInKey && inst.moduleId === 'audio_in') audioInKey = instanceKey;
    if (!audioOutKey && inst.moduleId === 'audio_out') audioOutKey = instanceKey;
  }

  const manualTargets = new Set();
  for (const c of cables) {
    if (!c?.normalled && c?.to?.instance && c?.to?.port) {
      manualTargets.add(`${c.to.instance}.${c.to.port}`);
    }
  }

  const wires = [];
  for (const c of cables) {
    const isNormalled = Boolean(c?.normalled);
    if (isNormalled && !includeNormalled) continue;
    const fromInst = moduleByInstance.get(c?.from?.instance);
    const toInst = moduleByInstance.get(c?.to?.instance);
    if (!fromInst || !toInst) continue;
    const targetId = `${toInst.instanceId}.${c.to.port}`;
    if (isNormalled && manualTargets.has(targetId)) continue;

    const fromKey = keyRegistry.get(fromInst.instanceId);
    const toKey = keyRegistry.get(toInst.instanceId);
    const fromPort = getPortLocalIndex(specsById?.get(fromInst.moduleId), c.from.port, 'out');
    const toPort = getPortLocalIndex(specsById?.get(toInst.moduleId), c.to.port, 'in');
    if (fromKey > 0 && toKey > 0 && fromPort >= 0 && toPort >= 0) {
      wires.push({ fromKey, fromPort, toKey, toPort, normalled: isNormalled });
    }
  }

  const params = [];
  for (const inst of modules) {
    const instanceKey = keyRegistry.get(inst.instanceId);
    if (!instanceKey || !inst.params) continue;
    for (const [paramName, rawVal] of Object.entries(inst.params)) {
      const paramId = getParamEnumId(inst.moduleId, paramName);
      const val = Number(rawVal);
      if (paramId > 0 && Number.isFinite(val)) {
        params.push({ instanceKey, paramId, value: val });
      }
    }
  }

  const macros = [];
  for (const [k, target] of Object.entries(macroMap ?? {})) {
    const macroIndex = Number(String(k).replace(/^macro_/, ''));
    const inst = moduleByInstance.get(target?.instanceId);
    if (!inst || !(macroIndex >= 1 && macroIndex <= 16)) continue;
    const instanceKey = keyRegistry.get(inst.instanceId);
    const paramId = getParamEnumId(inst.moduleId, target.paramId);
    if (instanceKey > 0 && paramId > 0) {
      const def = specsById?.get(inst.moduleId)?.params?.[target.paramId];
      const val = inst.params?.[target.paramId] ?? def?.default;
      const norm01 = getNorm01 && def ? getNorm01(def, val) : -1;
      macros.push({ macroIndex, instanceKey, paramId, norm01 });
    }
  }

  return { nodes, wires, params, macros, routing, audioInKey, audioOutKey };
}
