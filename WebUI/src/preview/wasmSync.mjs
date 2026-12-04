export const MODULE_ID_TO_ENUM = Object.freeze({
  adsr: 0, allpass_section: 1, analog_overdrive: 2, attenuverter: 3, audio_in: 4, audio_out: 5, auto_pan: 6, bbd_delay_mn3207: 7, bitcrusher: 8, bitrazer_vcf: 9,
  brds_saw: 10, burst_gate: 11, cabinet_dist: 12, chorus: 13, chorus_d: 14, clock_divider: 15, clock_sync: 16, combulator: 17, comparator_logic: 18, convolution: 19,
  crossfader: 20, cz_env8: 21, decim_delay: 22, delta: 23, demux_8: 24, drift_hub: 25, drj_multi_lfo: 26, ducking_delay: 27, dwgs_osc: 28, edrum_kick: 29,
  enhancer: 30, env_4l4t: 31, env_ad: 32, env_analog: 33, env_follower: 34, env_line2: 35, fair_comp: 36, flanger: 37, freq_shifter: 38, gate_and: 39,
  gate_decoder: 40, gate_delay: 41, gate_xor: 42, graphic_eq: 43, impulse: 44, juno_vcf: 45, lfo: 46, lfo_analog: 47, lfo_sine: 48, lfsr_burst: 49,
  lfsr_seq: 50, loop_env: 51, low_pass_gate: 52, macro_osc: 53, master_limiter: 54, math_ops: 55, midas_eq: 56, midi_cv: 57, midi_monitor: 58, midi_out: 59,
  minmg_vco: 60, mixer: 61, mixer_8: 62, mod_seq_16: 63, morph_osc_3340: 64, ms2000_ensemble: 65, ms20_vcf: 66, multimode_svf: 67, mux8: 68, mux_4: 69,
  nimbus_granular: 70, noise_gate: 71, noise_gauss: 72, noise_sh: 73, notch_filter: 74, pan_cv: 75, pattern_freeze: 76, phaser4: 77, pink_noise: 78, pitch_shifter: 79,
  quad_sine: 80, quantizer: 81, rand_cv: 82, rectifier: 83, resonator: 84, reverb_fdn: 85, ring_mod: 86, rotary_speaker: 87, sample_and_hold: 88, sample_player: 89,
  schmitt_trigger: 90, shimmer_delay: 91, signal_conv: 92, sine_harmonics: 93, slew_glide: 94, slew_limiter: 95, solina_ensemble: 96, spectral_delay: 97, step_counter: 98, step_seq_16: 99,
  stereo_lp: 100, stomp_drive: 101, supersaw: 102, supersquare: 103, svf_moffatt_12db: 104, sync_saw: 105, sync_square: 106, tape_delay: 107, tb303_vcf: 108, tiar_selfpm: 109,
  toggle_ff: 110, tri_vco: 111, vca: 112, vcf: 113, vco: 114, vocoder: 115, vox_osc: 116, vu_scope: 117, wave_shaper: 118, wavefolder: 119,
  wavetable_osc: 120,
});

export const PARAM_KEY_TO_ID = Object.freeze({
  adsr_attack: 1, adsr_decay: 2, adsr_release: 3, adsr_sustain: 4, allpass_section_delay: 5, allpass_section_g: 6, analog_overdrive_drive: 7, analog_overdrive_mix: 8, analog_overdrive_symmetry: 9, analog_overdrive_tone: 10,
  attenuverter_atten: 11, attenuverter_mode: 12, attenuverter_offset: 13, audio_in_gain: 14, audio_in_monitor: 15, audio_out_level: 16, audio_out_limiter: 17, audio_out_pan: 18, auto_pan_attack: 19, auto_pan_depth: 20,
  auto_pan_env_depth: 21, auto_pan_env_spd: 22, auto_pan_hold: 23, auto_pan_release: 24, auto_pan_speed: 25, auto_pan_wave: 26, bbd_delay_mn3207_feedback: 27, bbd_delay_mn3207_mix: 28, bbd_delay_mn3207_mod_depth: 29, bbd_delay_mn3207_time: 30,
  bitrazer_vcf_cutoff: 31, bitrazer_vcf_drive: 32, bitrazer_vcf_resonance: 33, brds_saw_pitch: 34, cabinet_dist_drive: 35, cabinet_dist_mix: 36, chorus_depth: 37, chorus_mix: 38, chorus_rate_hz: 39, chorus_d_mix: 40,
  chorus_d_mode: 41, clock_divider_div: 42, clock_sync_bpm: 43, clock_sync_div: 44, clock_sync_sync_host: 45, combulator_damping: 46, combulator_delay_l: 47, combulator_delay_r: 48, combulator_feedback: 49, combulator_mix: 50,
  comparator_logic_flipflop_mode: 51, comparator_logic_threshold: 52, convolution_attenuation: 53, convolution_decay: 54, convolution_length: 55, crossfader_amount: 56, cz_env8_end: 57, cz_env8_level1: 58, cz_env8_level2: 59, cz_env8_level3: 60,
  cz_env8_level4: 61, cz_env8_level5: 62, cz_env8_level6: 63, cz_env8_level7: 64, cz_env8_level8: 65, cz_env8_rate1: 66, cz_env8_rate2: 67, cz_env8_rate3: 68, cz_env8_rate4: 69, cz_env8_rate5: 70,
  cz_env8_rate6: 71, cz_env8_rate7: 72, cz_env8_rate8: 73, cz_env8_sustain: 74, decim_delay_bit_reduce: 75, decim_delay_cutoff: 76, decim_delay_decimate_pre: 77, decim_delay_downsample: 78, decim_delay_factor_l: 79, decim_delay_factor_r: 80,
  decim_delay_feed_l: 81, decim_delay_feed_r: 82, decim_delay_filter_type: 83, decim_delay_mix: 84, decim_delay_resonance: 85, decim_delay_time: 86, demux_8_fall: 87, demux_8_rise: 88, drift_hub_drift_rate: 89, drift_hub_param_drift: 90,
  drift_hub_voice_drift: 91, drj_multi_lfo_phase: 92, drj_multi_lfo_rate: 93, drj_multi_lfo_shape: 94, ducking_delay_feedback: 95, ducking_delay_mix: 96, ducking_delay_ratio: 97, ducking_delay_threshold: 98, ducking_delay_time: 99, dwgs_osc_coarse: 100,
  dwgs_osc_fine: 101, dwgs_osc_wave: 102, edrum_kick_decay: 103, edrum_kick_drive: 104, edrum_kick_punch: 105, edrum_kick_tune: 106, enhancer_bass_freq: 107, enhancer_bass_gain: 108, enhancer_hi_freq: 109, enhancer_hi_gain: 110,
  enhancer_mid_gain: 111, enhancer_mid_q: 112, enhancer_out_gain: 113, enhancer_solo: 114, enhancer_spread: 115, env_4l4t_level1: 116, env_4l4t_level2: 117, env_4l4t_level3: 118, env_4l4t_level4: 119, env_4l4t_repeat: 120,
  env_4l4t_time1: 121, env_4l4t_time2: 122, env_4l4t_time3: 123, env_4l4t_time4: 124, env_ad_attack: 125, env_ad_decay: 126, env_analog_attack: 127, env_analog_decay: 128, env_analog_release: 129, env_analog_sustain: 130,
  env_follower_attack: 131, env_follower_mode: 132, env_follower_release: 133, env_line2_level0: 134, env_line2_level1: 135, env_line2_level2: 136, env_line2_time_a: 137, env_line2_time_b: 138, fair_comp_bias_balance: 139, fair_comp_dc_bias_lm: 140,
  fair_comp_dc_bias_rs: 141, fair_comp_input_gain_lm: 142, fair_comp_input_gain_rs: 143, fair_comp_mode: 144, fair_comp_output_gain_lm: 145, fair_comp_output_gain_rs: 146, fair_comp_threshold_lm: 147, fair_comp_threshold_rs: 148, fair_comp_time_const_lm: 149, fair_comp_time_const_rs: 150,
  flanger_base_delay: 151, flanger_depth_l: 152, flanger_depth_r: 153, flanger_feedback: 154, flanger_phase: 155, flanger_rate: 156, freq_shifter_feedback: 157, freq_shifter_lfo_depth: 158, freq_shifter_lfo_rate: 159, freq_shifter_mix: 160,
  freq_shifter_shift_norm: 161, gate_delay_delay: 162, gate_delay_length: 163, graphic_eq_high: 164, graphic_eq_high_mid: 165, graphic_eq_low: 166, graphic_eq_low_mid: 167, graphic_eq_mid: 168, juno_vcf_cutoff: 169, juno_vcf_drive: 170,
  juno_vcf_mode: 171, juno_vcf_resonance: 172, lfo_bipolar: 173, lfo_phase: 174, lfo_rate: 175, lfo_waveform: 176, lfo_analog_bipolar: 177, lfo_analog_delay: 178, lfo_analog_depth: 179, lfo_analog_rate: 180,
  lfo_analog_slew: 181, lfo_analog_waveform: 182, lfo_sine_rate: 183, loop_env_attack: 184, loop_env_decay: 185, loop_env_release: 186, loop_env_sustain: 187, low_pass_gate_attack: 188, low_pass_gate_mode: 189, low_pass_gate_ping: 190,
  low_pass_gate_release: 191, low_pass_gate_resonance: 192, macro_osc_fund: 193, macro_osc_h2: 194, macro_osc_h3: 195, macro_osc_h4: 196, macro_osc_h5: 197, macro_osc_h6: 198, macro_osc_h7: 199, macro_osc_sub: 200,
  master_limiter_ceiling: 201, master_limiter_enabled: 202, master_limiter_release: 203, math_ops_div_floor: 204, math_ops_invert_b: 205, midas_eq_eq_in: 206, midas_eq_high_mid_freq: 207, midas_eq_high_mid_gain: 208, midas_eq_high_mid_q: 209, midas_eq_high_shelf_freq: 210,
  midas_eq_high_shelf_gain: 211, midas_eq_low_freq: 212, midas_eq_low_gain: 213, midas_eq_low_mid_freq: 214, midas_eq_low_mid_gain: 215, midas_eq_low_mid_q: 216, midi_cv_bend_range: 217, midi_cv_channel: 218, midi_cv_voices: 219, midi_out_cc_num: 220,
  midi_out_channel: 221, minmg_vco_coarse: 222, minmg_vco_current: 223, minmg_vco_fine: 224, minmg_vco_fm_amount: 225, minmg_vco_pulse_width: 226, mixer_dc_coupling: 227, mixer_gain_1: 228, mixer_gain_2: 229, mixer_gain_3: 230,
  mixer_gain_4: 231, mixer_master: 232, mixer_8_gain_1: 233, mixer_8_gain_2: 234, mixer_8_gain_3: 235, mixer_8_gain_4: 236, mixer_8_gain_5: 237, mixer_8_gain_6: 238, mixer_8_gain_7: 239, mixer_8_gain_8: 240,
  mod_seq_16_length: 241, mod_seq_16_mode: 242, mod_seq_16_motion: 243, mod_seq_16_rate: 244, mod_seq_16_step1: 245, mod_seq_16_step10: 246, mod_seq_16_step11: 247, mod_seq_16_step12: 248, mod_seq_16_step13: 249, mod_seq_16_step14: 250,
  mod_seq_16_step15: 251, mod_seq_16_step16: 252, mod_seq_16_step2: 253, mod_seq_16_step3: 254, mod_seq_16_step4: 255, mod_seq_16_step5: 256, mod_seq_16_step6: 257, mod_seq_16_step7: 258, mod_seq_16_step8: 259, mod_seq_16_step9: 260,
  morph_osc_3340_coarse: 261, morph_osc_3340_fine: 262, morph_osc_3340_fm_amount: 263, morph_osc_3340_morph: 264, morph_osc_3340_pulse_width: 265, morph_osc_3340_sub_ratio: 266, ms2000_ensemble_depth: 267, ms2000_ensemble_speed: 268, ms20_vcf_cutoff: 269, ms20_vcf_drive: 270,
  ms20_vcf_mode: 271, ms20_vcf_resonance: 272, multimode_svf_cutoff: 273, multimode_svf_resonance: 274, mux_4_select: 275, nimbus_granular_density: 276, nimbus_granular_feedback: 277, nimbus_granular_grain_size: 278, nimbus_granular_mix: 279, nimbus_granular_pitch: 280,
  noise_gate_attack: 281, noise_gate_hold: 282, noise_gate_mode: 283, noise_gate_punch: 284, noise_gate_range: 285, noise_gate_release: 286, noise_gate_threshold: 287, noise_sh_mode: 288, notch_filter_pitch: 289, notch_filter_reso: 290,
  pan_cv_pan: 291, pattern_freeze_feedback: 292, pattern_freeze_length: 293, pattern_freeze_mix: 294, pattern_freeze_regenerate: 295, phaser4_depth: 296, phaser4_feedback: 297, phaser4_max_hz: 298, phaser4_min_hz: 299, phaser4_rate_hz: 300,
  pitch_shifter_fine: 301, pitch_shifter_mix: 302, pitch_shifter_semitones: 303, quad_sine_pitch: 304, quantizer_scale: 305, quantizer_tonic: 306, rand_cv_range: 307, rand_cv_slew: 308, rectifier_mode: 309, resonator_damping: 310,
  resonator_frequency: 311, resonator_mix: 312, resonator_mode: 313, resonator_resonance: 314, reverb_fdn_damping: 315, reverb_fdn_decay: 316, reverb_fdn_diffusion: 317, reverb_fdn_mix: 318, reverb_fdn_size: 319, ring_mod_drive: 320,
  ring_mod_freq_norm: 321, ring_mod_lfo_depth: 322, ring_mod_lfo_rate: 323, ring_mod_mix: 324, ring_mod_threshold: 325, ring_mod_waveform: 326, rotary_speaker_accel: 327, rotary_speaker_balance: 328, rotary_speaker_distance: 329, rotary_speaker_fast: 330,
  rotary_speaker_hi_speed: 331, rotary_speaker_lo_speed: 332, sample_and_hold_slew: 333, sample_and_hold_threshold: 334, sample_player_bank: 335, sample_player_decay: 336, sample_player_pitch: 337, sample_player_reverse: 338, sample_player_start: 339, schmitt_trigger_hysteresis: 340,
  shimmer_delay_feedback: 341, shimmer_delay_mix: 342, shimmer_delay_pitch_norm: 343, shimmer_delay_reverb_mix: 344, shimmer_delay_time_norm: 345, signal_conv_mode: 346, sine_harmonics_fifth: 347, sine_harmonics_fourth: 348, sine_harmonics_fund: 349, sine_harmonics_second: 350,
  sine_harmonics_seventh: 351, sine_harmonics_sixth: 352, sine_harmonics_sub: 353, sine_harmonics_third: 354, slew_glide_fall: 355, slew_glide_mode: 356, slew_glide_rise: 357, slew_limiter_slew: 358, solina_ensemble_depth: 359, solina_ensemble_feedback: 360,
  solina_ensemble_mix: 361, solina_ensemble_mode: 362, solina_ensemble_rate: 363, solina_ensemble_spread: 364, spectral_delay_bandwidth: 365, spectral_delay_diffusion: 366, spectral_delay_feedback: 367, spectral_delay_mix: 368, spectral_delay_time: 369, step_counter_maximum: 370,
  step_seq_16_step1: 371, step_seq_16_step10: 372, step_seq_16_step11: 373, step_seq_16_step12: 374, step_seq_16_step13: 375, step_seq_16_step14: 376, step_seq_16_step15: 377, step_seq_16_step16: 378, step_seq_16_step2: 379, step_seq_16_step3: 380,
  step_seq_16_step4: 381, step_seq_16_step5: 382, step_seq_16_step6: 383, step_seq_16_step7: 384, step_seq_16_step8: 385, step_seq_16_step9: 386, stereo_lp_cutoff: 387, stereo_lp_fx2: 388, stereo_lp_resonance: 389, stomp_drive_drive: 390,
  stomp_drive_level: 391, stomp_drive_tone: 392, supersaw_detune: 393, supersaw_pitch: 394, supersquare_pitch: 395, svf_moffatt_12db_cutoff: 396, svf_moffatt_12db_mode: 397, svf_moffatt_12db_resonance: 398, sync_saw_pitch: 399, sync_square_pitch: 400,
  tape_delay_feedback: 401, tape_delay_mix: 402, tape_delay_saturation: 403, tape_delay_time: 404, tape_delay_tone: 405, tape_delay_wobble: 406, tb303_vcf_cutoff: 407, tb303_vcf_resonance: 408, tiar_selfpm_coarse: 409, tiar_selfpm_fb_amt: 410,
  tri_vco_pitch: 411, vca_curve: 412, vca_cv_amount: 413, vca_gain: 414, vcf_cutoff: 415, vcf_cv_amount: 416, vcf_drive: 417, vcf_keytrack: 418, vcf_mode: 419, vcf_resonance: 420,
  vco_coarse: 421, vco_fine: 422, vco_fm_amount: 423, vco_pulse_width: 424, vco_waveform: 425, vocoder_attack_sec: 426, vocoder_band_count: 427, vocoder_formant_shift: 428, vocoder_max_hz: 429, vocoder_min_hz: 430,
  vocoder_release_sec: 431, vocoder_use_internal: 432, vox_osc_fine: 433, vox_osc_formant: 434, vox_osc_vowel: 435, vu_scope_gain: 436, vu_scope_timebase: 437, wave_shaper_gain: 438, wave_shaper_mix: 439, wave_shaper_shape: 440,
  wave_shaper_symmetry: 441, wave_shaper_tone: 442, wavefolder_drive: 443, wavefolder_symmetry: 444, wavefolder_tone: 445, wavefolder_tune: 446, wavetable_osc_bank: 447, wavetable_osc_coarse: 448, wavetable_osc_timbre: 449,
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
