export const MODULE_ID_TO_ENUM = Object.freeze({
  adsr: 0, ahd_delayed: 1, allpass_cv: 2, allpass_section: 3, ana_kick: 4, analog_overdrive: 5, attenuverter: 6, audio_in: 7, audio_out: 8, auto_pan: 9, bandpass: 10, bbd_delay_mn3207: 11, bernoulli_gate: 12, bitcrusher: 13, bitrazer_vcf: 14, braids_macro: 15, brds_saw: 16, burst_gate: 17, cabinet_dist: 18, chaos_lfo: 19,
  chorus: 20, chorus_d: 21, clock_divider: 22, clock_multiplier: 23, clock_sync: 24, combulator: 25, comparator_logic: 26, const_cv: 27, convolution: 28, crossfader: 29, cv_accumulator: 30, cv_scenes: 31, cv_wrap: 32, cz_env8: 33, decim_delay: 34, delta: 35, demux_8: 36, drift_hub: 37, drj_multi_lfo: 38, drum_synth: 39,
  dual_multi_wave: 40, ducking_delay: 41, dwgs_osc: 42, edrum_kick: 43, enhancer: 44, env_4l4t: 45, env_ad: 46, env_ahd: 47, env_analog: 48, env_follower: 49, env_line2: 50, euclidean_seq: 51, fair_comp: 52, flanger: 53, freq_shifter: 54, gate_and: 55, gate_decoder: 56, gate_delay: 57, gate_or: 58, gate_xor: 59,
  graphic_eq: 60, hd_env: 61, highpass: 62, impulse: 63, juno_vcf: 64, karplus_string: 65, leaky_integrator: 66, lfo: 67, lfo_analog: 68, lfo_sine: 69, lfsr_burst: 70, lfsr_seq: 71, loop_env: 72, low_pass_gate: 73, macro_osc: 74, master_limiter: 75, math_ops: 76, matrix_mixer_4x4: 77, midas_eq: 78, midi_cv: 79,
  midi_monitor: 80, midi_out: 81, minmg_vco: 82, mixer: 83, mixer_8: 84, mod_seq_16: 85, morph_osc_3340: 86, ms2000_ensemble: 87, ms20_vcf: 88, multiladder: 89, multimode_svf: 90, mux8: 91, mux_4: 92, nimbus_granular: 93, noise_gate: 94, noise_gauss: 95, noise_sh: 96, notch_filter: 97, note_to_hz: 98, octave_switch: 99,
  pan_cv: 100, para_eq: 101, pattern_freeze: 102, peak_hold: 103, phaser4: 104, phasor: 105, physical_bar: 106, ping_pong_delay: 107, pink_noise: 108, pitch_shifter: 109, pm_sine: 110, polarizer: 111, ppq2resolution: 112, precision_adder: 113, pulse_stretch: 114, pulse_timer: 115, quad_sine: 116, quad_vca: 117, quantizer: 118, rand_cv: 119,
  rectifier: 120, resonator: 121, reverb_fdn: 122, ring_mod: 123, rotary_speaker: 124, sample_and_hold: 125, sample_player: 126, schmitt_trigger: 127, shimmer_delay: 128, signal_conv: 129, sine_harmonics: 130, slew_glide: 131, slew_limiter: 132, solina_ensemble: 133, spectral_delay: 134, step_counter: 135, step_seq_16: 136, stereo_lp: 137, stereo_vol: 138, stereo_width: 139,
  stomp_drive: 140, sub_octave: 141, supersaw: 142, supersquare: 143, svf_moffatt_12db: 144, sync_saw: 145, sync_square: 146, tape_delay: 147, tb303_vcf: 148, tiar_selfpm: 149, toggle_ff: 150, tri_vco: 151, triggered_buffer: 152, turing_seq: 153, vca: 154, vcf: 155, vco: 156, vocoder: 157, vox_osc: 158, vu_scope: 159,
  wave_shaper: 160, wavefolder: 161, wavetable_osc: 162, window_shape: 163,
});

export const PARAM_KEY_TO_ID = Object.freeze({
  adsr_attack: 1, adsr_decay: 2, adsr_release: 3, adsr_sustain: 4, ahd_delayed_a: 5, ahd_delayed_d: 6, ahd_delayed_delay: 7, allpass_cv_delay: 8, allpass_section_delay: 9, allpass_section_g: 10, ana_kick_decay: 11, ana_kick_drive: 12,
  ana_kick_punch: 13, ana_kick_sat: 14, ana_kick_tune: 15, analog_overdrive_drive: 16, analog_overdrive_mix: 17, analog_overdrive_symmetry: 18, analog_overdrive_tone: 19, attenuverter_atten: 20, attenuverter_mode: 21, attenuverter_offset: 22, audio_in_gain: 23, audio_in_monitor: 24,
  audio_out_level: 25, audio_out_limiter: 26, audio_out_pan: 27, auto_pan_attack: 28, auto_pan_depth: 29, auto_pan_env_depth: 30, auto_pan_env_spd: 31, auto_pan_hold: 32, auto_pan_release: 33, auto_pan_speed: 34, auto_pan_wave: 35, bandpass_pitch: 36,
  bandpass_reso: 37, bbd_delay_mn3207_feedback: 38, bbd_delay_mn3207_mix: 39, bbd_delay_mn3207_mod_depth: 40, bbd_delay_mn3207_time: 41, bernoulli_gate_prob: 42, bitrazer_vcf_cutoff: 43, bitrazer_vcf_drive: 44, bitrazer_vcf_resonance: 45, braids_macro_color: 46, braids_macro_pitch: 47, braids_macro_shape: 48,
  braids_macro_timbre: 49, brds_saw_pitch: 50, cabinet_dist_drive: 51, cabinet_dist_mix: 52, chaos_lfo_chaos: 53, chaos_lfo_damp: 54, chaos_lfo_rate: 55, chorus_depth: 56, chorus_mix: 57, chorus_rate_hz: 58, chorus_d_mix: 59, chorus_d_mode: 60,
  clock_divider_div: 61, clock_multiplier_mult: 62, clock_multiplier_swing: 63, clock_sync_bpm: 64, clock_sync_div: 65, clock_sync_sync_host: 66, combulator_damping: 67, combulator_delay_l: 68, combulator_delay_r: 69, combulator_feedback: 70, combulator_mix: 71, comparator_logic_flipflop_mode: 72,
  comparator_logic_threshold: 73, const_cv_mode: 74, const_cv_value: 75, convolution_attenuation: 76, convolution_decay: 77, convolution_length: 78, crossfader_amount: 79, cv_scenes_preset_1: 80, cv_scenes_preset_2: 81, cv_scenes_preset_3: 82, cv_scenes_preset_4: 83, cv_scenes_preset_5: 84,
  cv_scenes_preset_6: 85, cv_scenes_preset_7: 86, cv_scenes_preset_8: 87, cv_wrap_bits: 88, cz_env8_end: 89, cz_env8_level1: 90, cz_env8_level2: 91, cz_env8_level3: 92, cz_env8_level4: 93, cz_env8_level5: 94, cz_env8_level6: 95, cz_env8_level7: 96,
  cz_env8_level8: 97, cz_env8_rate1: 98, cz_env8_rate2: 99, cz_env8_rate3: 100, cz_env8_rate4: 101, cz_env8_rate5: 102, cz_env8_rate6: 103, cz_env8_rate7: 104, cz_env8_rate8: 105, cz_env8_sustain: 106, decim_delay_bit_reduce: 107, decim_delay_cutoff: 108,
  decim_delay_decimate_pre: 109, decim_delay_downsample: 110, decim_delay_factor_l: 111, decim_delay_factor_r: 112, decim_delay_feed_l: 113, decim_delay_feed_r: 114, decim_delay_filter_type: 115, decim_delay_mix: 116, decim_delay_resonance: 117, decim_delay_time: 118, demux_8_fall: 119, demux_8_rise: 120,
  drift_hub_drift_rate: 121, drift_hub_param_drift: 122, drift_hub_voice_drift: 123, drj_multi_lfo_phase: 124, drj_multi_lfo_rate: 125, drj_multi_lfo_shape: 126, drum_synth_m_decay: 127, drum_synth_m_tune: 128, drum_synth_mix: 129, drum_synth_s_decay: 130, drum_synth_s_tune: 131, dual_multi_wave_amp: 132,
  dual_multi_wave_pitch: 133, dual_multi_wave_pw: 134, dual_multi_wave_unipolar: 135, dual_multi_wave_wave: 136, ducking_delay_feedback: 137, ducking_delay_mix: 138, ducking_delay_ratio: 139, ducking_delay_threshold: 140, ducking_delay_time: 141, dwgs_osc_coarse: 142, dwgs_osc_fine: 143, dwgs_osc_wave: 144,
  edrum_kick_decay: 145, edrum_kick_drive: 146, edrum_kick_punch: 147, edrum_kick_tune: 148, enhancer_bass_freq: 149, enhancer_bass_gain: 150, enhancer_hi_freq: 151, enhancer_hi_gain: 152, enhancer_mid_gain: 153, enhancer_mid_q: 154, enhancer_out_gain: 155, enhancer_solo: 156,
  enhancer_spread: 157, env_4l4t_level1: 158, env_4l4t_level2: 159, env_4l4t_level3: 160, env_4l4t_level4: 161, env_4l4t_repeat: 162, env_4l4t_time1: 163, env_4l4t_time2: 164, env_4l4t_time3: 165, env_4l4t_time4: 166, env_ad_attack: 167, env_ad_decay: 168,
  env_ahd_attack: 169, env_ahd_decay: 170, env_analog_attack: 171, env_analog_decay: 172, env_analog_release: 173, env_analog_sustain: 174, env_follower_attack: 175, env_follower_mode: 176, env_follower_release: 177, env_line2_level0: 178, env_line2_level1: 179, env_line2_level2: 180,
  env_line2_time_a: 181, env_line2_time_b: 182, euclidean_seq_pulses: 183, euclidean_seq_rotation: 184, euclidean_seq_steps: 185, fair_comp_bias_balance: 186, fair_comp_dc_bias_lm: 187, fair_comp_dc_bias_rs: 188, fair_comp_input_gain_lm: 189, fair_comp_input_gain_rs: 190, fair_comp_mode: 191, fair_comp_output_gain_lm: 192,
  fair_comp_output_gain_rs: 193, fair_comp_threshold_lm: 194, fair_comp_threshold_rs: 195, fair_comp_time_const_lm: 196, fair_comp_time_const_rs: 197, flanger_base_delay: 198, flanger_depth_l: 199, flanger_depth_r: 200, flanger_feedback: 201, flanger_phase: 202, flanger_rate: 203, freq_shifter_feedback: 204,
  freq_shifter_lfo_depth: 205, freq_shifter_lfo_rate: 206, freq_shifter_mix: 207, freq_shifter_shift_norm: 208, gate_delay_delay: 209, gate_delay_length: 210, graphic_eq_high: 211, graphic_eq_high_mid: 212, graphic_eq_low: 213, graphic_eq_low_mid: 214, graphic_eq_mid: 215, hd_env_decay: 216,
  highpass_pitch: 217, highpass_reso: 218, juno_vcf_cutoff: 219, juno_vcf_drive: 220, juno_vcf_mode: 221, juno_vcf_resonance: 222, karplus_string_brightness: 223, karplus_string_damping: 224, karplus_string_decay: 225, karplus_string_tune: 226, lfo_bipolar: 227, lfo_phase: 228,
  lfo_rate: 229, lfo_waveform: 230, lfo_analog_bipolar: 231, lfo_analog_delay: 232, lfo_analog_depth: 233, lfo_analog_rate: 234, lfo_analog_slew: 235, lfo_analog_waveform: 236, lfo_sine_rate: 237, loop_env_attack: 238, loop_env_decay: 239, loop_env_release: 240,
  loop_env_sustain: 241, low_pass_gate_attack: 242, low_pass_gate_mode: 243, low_pass_gate_ping: 244, low_pass_gate_release: 245, low_pass_gate_resonance: 246, macro_osc_fund: 247, macro_osc_h2: 248, macro_osc_h3: 249, macro_osc_h4: 250, macro_osc_h5: 251, macro_osc_h6: 252,
  macro_osc_h7: 253, macro_osc_sub: 254, master_limiter_ceiling: 255, master_limiter_enabled: 256, master_limiter_release: 257, math_ops_div_floor: 258, math_ops_invert_b: 259, matrix_mixer_4x4_g11: 260, matrix_mixer_4x4_g12: 261, matrix_mixer_4x4_g13: 262, matrix_mixer_4x4_g14: 263, matrix_mixer_4x4_g21: 264,
  matrix_mixer_4x4_g22: 265, matrix_mixer_4x4_g23: 266, matrix_mixer_4x4_g24: 267, matrix_mixer_4x4_g31: 268, matrix_mixer_4x4_g32: 269, matrix_mixer_4x4_g33: 270, matrix_mixer_4x4_g34: 271, matrix_mixer_4x4_g41: 272, matrix_mixer_4x4_g42: 273, matrix_mixer_4x4_g43: 274, matrix_mixer_4x4_g44: 275, midas_eq_eq_in: 276,
  midas_eq_high_mid_freq: 277, midas_eq_high_mid_gain: 278, midas_eq_high_mid_q: 279, midas_eq_high_shelf_freq: 280, midas_eq_high_shelf_gain: 281, midas_eq_low_freq: 282, midas_eq_low_gain: 283, midas_eq_low_mid_freq: 284, midas_eq_low_mid_gain: 285, midas_eq_low_mid_q: 286, midi_cv_bend_range: 287, midi_cv_channel: 288,
  midi_cv_voices: 289, midi_out_cc_num: 290, midi_out_channel: 291, minmg_vco_coarse: 292, minmg_vco_current: 293, minmg_vco_fine: 294, minmg_vco_fm_amount: 295, minmg_vco_pulse_width: 296, mixer_dc_coupling: 297, mixer_gain_1: 298, mixer_gain_2: 299, mixer_gain_3: 300,
  mixer_gain_4: 301, mixer_master: 302, mixer_8_gain_1: 303, mixer_8_gain_2: 304, mixer_8_gain_3: 305, mixer_8_gain_4: 306, mixer_8_gain_5: 307, mixer_8_gain_6: 308, mixer_8_gain_7: 309, mixer_8_gain_8: 310, mod_seq_16_length: 311, mod_seq_16_mode: 312,
  mod_seq_16_motion: 313, mod_seq_16_rate: 314, mod_seq_16_step1: 315, mod_seq_16_step10: 316, mod_seq_16_step11: 317, mod_seq_16_step12: 318, mod_seq_16_step13: 319, mod_seq_16_step14: 320, mod_seq_16_step15: 321, mod_seq_16_step16: 322, mod_seq_16_step2: 323, mod_seq_16_step3: 324,
  mod_seq_16_step4: 325, mod_seq_16_step5: 326, mod_seq_16_step6: 327, mod_seq_16_step7: 328, mod_seq_16_step8: 329, mod_seq_16_step9: 330, morph_osc_3340_coarse: 331, morph_osc_3340_fine: 332, morph_osc_3340_fm_amount: 333, morph_osc_3340_morph: 334, morph_osc_3340_pulse_width: 335, morph_osc_3340_sub_ratio: 336,
  ms2000_ensemble_depth: 337, ms2000_ensemble_speed: 338, ms20_vcf_cutoff: 339, ms20_vcf_drive: 340, ms20_vcf_mode: 341, ms20_vcf_resonance: 342, multiladder_cutoff: 343, multiladder_resonance: 344, multiladder_spread: 345, multimode_svf_cutoff: 346, multimode_svf_resonance: 347, mux_4_select: 348,
  nimbus_granular_density: 349, nimbus_granular_feedback: 350, nimbus_granular_grain_size: 351, nimbus_granular_mix: 352, nimbus_granular_pitch: 353, noise_gate_attack: 354, noise_gate_hold: 355, noise_gate_mode: 356, noise_gate_punch: 357, noise_gate_range: 358, noise_gate_release: 359, noise_gate_threshold: 360,
  noise_sh_mode: 361, notch_filter_pitch: 362, notch_filter_reso: 363, octave_switch_down: 364, octave_switch_smooth: 365, octave_switch_up: 366, pan_cv_pan: 367, para_eq_fx2: 368, para_eq_gain: 369, para_eq_on: 370, para_eq_pitch: 371, para_eq_reso: 372,
  pattern_freeze_feedback: 373, pattern_freeze_length: 374, pattern_freeze_mix: 375, pattern_freeze_regenerate: 376, peak_hold_decay: 377, peak_hold_threshold: 378, phaser4_depth: 379, phaser4_feedback: 380, phaser4_max_hz: 381, phaser4_min_hz: 382, phaser4_rate_hz: 383, phasor_pitch: 384,
  physical_bar_damping: 385, physical_bar_decay: 386, physical_bar_material: 387, physical_bar_tune: 388, ping_pong_delay_feedback: 389, ping_pong_delay_mix: 390, ping_pong_delay_time: 391, ping_pong_delay_tone: 392, pitch_shifter_fine: 393, pitch_shifter_mix: 394, pitch_shifter_semitones: 395, pm_sine_freq: 396,
  polarizer_inv: 397, precision_adder_gain_a: 398, precision_adder_gain_b: 399, precision_adder_gain_c: 400, precision_adder_offset: 401, pulse_stretch_length: 402, quad_sine_pitch: 403, quad_vca_level_1: 404, quad_vca_level_2: 405, quad_vca_level_3: 406, quad_vca_level_4: 407, quad_vca_response: 408,
  quantizer_scale: 409, quantizer_tonic: 410, rand_cv_range: 411, rand_cv_slew: 412, rectifier_mode: 413, resonator_damping: 414, resonator_frequency: 415, resonator_mix: 416, resonator_mode: 417, resonator_resonance: 418, reverb_fdn_damping: 419, reverb_fdn_decay: 420,
  reverb_fdn_diffusion: 421, reverb_fdn_mix: 422, reverb_fdn_size: 423, ring_mod_drive: 424, ring_mod_freq_norm: 425, ring_mod_lfo_depth: 426, ring_mod_lfo_rate: 427, ring_mod_mix: 428, ring_mod_threshold: 429, ring_mod_waveform: 430, rotary_speaker_accel: 431, rotary_speaker_balance: 432,
  rotary_speaker_distance: 433, rotary_speaker_fast: 434, rotary_speaker_hi_speed: 435, rotary_speaker_lo_speed: 436, sample_and_hold_slew: 437, sample_and_hold_threshold: 438, sample_player_bank: 439, sample_player_decay: 440, sample_player_pitch: 441, sample_player_reverse: 442, sample_player_start: 443, schmitt_trigger_hysteresis: 444,
  shimmer_delay_feedback: 445, shimmer_delay_mix: 446, shimmer_delay_pitch_norm: 447, shimmer_delay_reverb_mix: 448, shimmer_delay_time_norm: 449, signal_conv_mode: 450, sine_harmonics_fifth: 451, sine_harmonics_fourth: 452, sine_harmonics_fund: 453, sine_harmonics_second: 454, sine_harmonics_seventh: 455, sine_harmonics_sixth: 456,
  sine_harmonics_sub: 457, sine_harmonics_third: 458, slew_glide_fall: 459, slew_glide_mode: 460, slew_glide_rise: 461, slew_limiter_slew: 462, solina_ensemble_depth: 463, solina_ensemble_feedback: 464, solina_ensemble_mix: 465, solina_ensemble_mode: 466, solina_ensemble_rate: 467, solina_ensemble_spread: 468,
  spectral_delay_bandwidth: 469, spectral_delay_diffusion: 470, spectral_delay_feedback: 471, spectral_delay_mix: 472, spectral_delay_time: 473, step_counter_maximum: 474, step_seq_16_step1: 475, step_seq_16_step10: 476, step_seq_16_step11: 477, step_seq_16_step12: 478, step_seq_16_step13: 479, step_seq_16_step14: 480,
  step_seq_16_step15: 481, step_seq_16_step16: 482, step_seq_16_step2: 483, step_seq_16_step3: 484, step_seq_16_step4: 485, step_seq_16_step5: 486, step_seq_16_step6: 487, step_seq_16_step7: 488, step_seq_16_step8: 489, step_seq_16_step9: 490, stereo_lp_cutoff: 491, stereo_lp_fx2: 492,
  stereo_lp_resonance: 493, stereo_width_bass_mono: 494, stereo_width_level: 495, stereo_width_width: 496, stomp_drive_drive: 497, stomp_drive_level: 498, stomp_drive_tone: 499, sub_octave_blend: 500, supersaw_detune: 501, supersaw_pitch: 502, supersquare_pitch: 503, svf_moffatt_12db_cutoff: 504,
  svf_moffatt_12db_mode: 505, svf_moffatt_12db_resonance: 506, sync_saw_pitch: 507, sync_square_pitch: 508, tape_delay_feedback: 509, tape_delay_mix: 510, tape_delay_saturation: 511, tape_delay_time: 512, tape_delay_tone: 513, tape_delay_wobble: 514, tb303_vcf_cutoff: 515, tb303_vcf_resonance: 516,
  tiar_selfpm_coarse: 517, tiar_selfpm_fb_amt: 518, tri_vco_pitch: 519, turing_seq_length: 520, turing_seq_prob: 521, turing_seq_range: 522, turing_seq_scale: 523, vca_curve: 524, vca_cv_amount: 525, vca_gain: 526, vcf_cutoff: 527, vcf_cv_amount: 528,
  vcf_drive: 529, vcf_keytrack: 530, vcf_mode: 531, vcf_resonance: 532, vco_coarse: 533, vco_fine: 534, vco_fm_amount: 535, vco_pulse_width: 536, vco_waveform: 537, vocoder_attack_sec: 538, vocoder_band_count: 539, vocoder_formant_shift: 540,
  vocoder_max_hz: 541, vocoder_min_hz: 542, vocoder_release_sec: 543, vocoder_use_internal: 544, vox_osc_fine: 545, vox_osc_formant: 546, vox_osc_vowel: 547, vu_scope_gain: 548, vu_scope_timebase: 549, wave_shaper_gain: 550, wave_shaper_mix: 551, wave_shaper_shape: 552,
  wave_shaper_symmetry: 553, wave_shaper_tone: 554, wavefolder_drive: 555, wavefolder_symmetry: 556, wavefolder_tone: 557, wavefolder_tune: 558, wavetable_osc_bank: 559, wavetable_osc_coarse: 560, wavetable_osc_timbre: 561,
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
    nodes.push({ instanceKey, instanceId: inst.instanceId, moduleIdEnum });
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
