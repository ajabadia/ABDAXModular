// Tablas compartidas por el emisor y el importador Pure Data (.pd).
// PD_ALIASES: nombre de objeto Pd -> id de modulo; el orden decide el nombre emitido.
// PD_PORTS: inlets/outlets en el orden exacto de cada specs/modules/<id>.module.json.

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

export const PD_ALIASES = {
  'osc~': 'vco', 'phasor~': 'vco', 'saw~': 'vco', 'square~': 'vco', 'bl.saw~': 'vco', 'bl.osc~': 'vco',
  lfo: 'lfo', 'else/lfo': 'lfo', 'vcf~': 'vcf', 'lop~': 'vcf', 'bp~': 'vcf', 'hip~': 'vcf', 'svf~': 'svf_moffatt_12db', 'bob~': 'vcf',
  'adsr~': 'adsr', 'else/adsr~': 'adsr', 'vline~': 'adsr', 'line~': 'adsr', '*~': 'vca', 'gain~': 'vca',
  '+~': 'mixer', 'mix~': 'mixer', 'dac~': 'audio_out', 'adc~': 'audio_in', notein: 'midi_cv', noteout: 'midi_out',
  'noise~': 'noise_sh', 'fold~': 'wavefolder', 'else/fold~': 'wavefolder', 'clip~': 'analog_overdrive', 'tanh~': 'analog_overdrive',
  // Las parejas nativas delwrite~/delread~/vd~/delread4~ no se mapean: una linea Pd puede
  // tener varios taps con tiempos distintos y un solo modulo BBD no los representa.
  // `delay~` sigue siendo el objeto canonico de bbd_delay y el que emite emitPd.
  'delay~': 'bbd_delay_mn3207', 'slew~': 'slew_glide', 'lag~': 'slew_glide', 'samphold~': 'sample_and_hold',
  mtof: 'signal_conv', ftom: 'signal_conv', 'mux~': 'mux_4',
  'supersaw~': 'supersaw', 'else/supersaw~': 'supersaw', 'else/vcf~': 'multimode_svf',
  'quad~': 'quad_sine', 'else/quad~': 'quad_sine', schmitt: 'schmitt_trigger', 'else/schmitt': 'schmitt_trigger',
  'syncsaw~': 'sync_saw', 'else/syncsaw~': 'sync_saw', 'plaits~': 'macro_osc', 'else/plaits~': 'macro_osc',
  kick: 'edrum_kick', 'else/kick': 'edrum_kick', 'pan~': 'pan_cv', 'else/pan~': 'pan_cv',
  'else/quantizer': 'quantizer', bangdiv: 'clock_divider', 'else/bangdiv': 'clock_divider',
  'xfade~': 'crossfader', 'else/xfade~': 'crossfader', sequencer: 'step_seq_16', 'else/sequencer': 'step_seq_16',
  // Oleadas 16-19: objetos propios para que emisor e importador hagan round-trip sin ambiguedad.
  'additive~': 'sine_harmonics', 'loopadsr~': 'loop_env', 'allpass~': 'allpass_section',
  'graphiceq~': 'graphic_eq', 'tri~': 'tri_vco', 'syncsquare~': 'sync_square',
  'mix8~': 'mixer_8', 'softclip~': 'stomp_drive', 'sine~': 'lfo_sine',
  lfsrseq: 'lfsr_seq', delayedpulse: 'gate_delay', 'lfsrburst~': 'lfsr_burst',
  'notch~': 'notch_filter', 'pink~': 'pink_noise', 'gauss~': 'noise_gauss',
  stepcount: 'step_counter', burstgate: 'burst_gate', decode8: 'gate_decoder',
  'slewlim~': 'slew_limiter',
  // Oleada 21: nombres unicos para que emisor e importador hagan round-trip sin ambiguedad.
  'bandpass~': 'bandpass', 'highpass~': 'highpass', 'paraeq~': 'para_eq',
  'phasorout~': 'phasor', 'ahd~': 'env_ahd', 'gateor~': 'gate_or',
  'scenes~': 'cv_scenes', 'window~': 'window_shape', 'pmsine~': 'pm_sine',
  note2hz: 'note_to_hz',
  // Alias externos frecuentes en patches Pure Data Vanilla/ELSE (siempre tras el canonico para no alterar emitPd).
  'output~': 'audio_out', 'cos~': 'vco', 'sig~': 'const_cv', '-~': 'math_ops',
  'tabread4~': 'sample_player', 'tabplay~': 'sample_player',
  metro: 'clock_sync', random: 'rand_cv',
  'freeverb~': 'reverb_fdn', 'rev1~': 'reverb_fdn', 'rev2~': 'reverb_fdn',
  'env~': 'env_follower', 'threshold~': 'schmitt_trigger', 'wrap~': 'cv_wrap',
  'biquad~': 'multimode_svf', 'lores~': 'vcf', 'reson~': 'bandpass',
};

export const PD_OUT_OVERRIDE = { '-~': ['diff'] };

export const PD_PORTS = {
  midi_cv: { in: [], out: ['v_oct', 'gate', 'trig', 'vel', 'mod'] },
  audio_in: { in: [], out: ['out_l', 'out_r'] },
  audio_out: { in: ['in_l', 'in_r'], out: [] },
  vco: { in: ['v_oct', 'fm'], out: ['out'] },
  vcf: { in: ['in', 'cutoff_cv', 'res_cv'], out: ['out'] },
  adsr: { in: ['gate', 'retrig', 'attack_cv', 'decay_cv', 'sustain_cv', 'release_cv'], out: ['env_out', 'inv_out'] },
  vca: { in: ['in', 'cv'], out: ['out'] },
  mixer: { in: ['in_1', 'in_2', 'in_3', 'in_4'], out: ['out'] },
  lfo: { in: ['rate_cv', 'reset', 'pw_cv'], out: ['out'] },
  supersaw: { in: ['pitch', 'detune_cv'], out: ['out'] },
  multimode_svf: { in: ['in', 'cutoff_cv', 'reso_cv'], out: ['out_lp', 'out_bp', 'out_hp'] },
  quad_sine: { in: ['pitch', 'fm'], out: ['out_0', 'out_90', 'out_180', 'out_270'] },
  schmitt_trigger: { in: ['in'], out: ['out'] },
  sync_saw: { in: ['pitch', 'sync'], out: ['out'] },
  macro_osc: { in: ['pitch_cv', 'sub_cv'], out: ['out'] },
  edrum_kick: { in: ['trigger', 'pitch_cv'], out: ['out'] },
  pan_cv: { in: ['in', 'cv'], out: ['left', 'right'] },
  ring_mod: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  phaser4: { in: ['in_l', 'in_r', 'center_cv', 'spread_cv'], out: ['out_l', 'out_r'] },
  flanger: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  chorus: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  quantizer: { in: ['in', 'in2'], out: ['out'] },
  comparator_logic: { in: ['a', 'b', 'reset'], out: ['cmp', 'and_out', 'xor_out', 'q'] },
  clock_divider: { in: ['clock', 'reset'], out: ['div2', 'div4', 'div8'] },
  crossfader: { in: ['a', 'b', 'cv'], out: ['out'] },
  rectifier: { in: ['in'], out: ['out'] },
  step_seq_16: { in: ['clock', 'reset'], out: ['cv', 'gate'] },
  attenuverter: { in: ['in', 'in2'], out: ['out', 'out2'] },
  env_follower: { in: ['in'], out: ['out'] },
  bbd_delay_mn3207: { in: ['in', 'time_cv', 'fb_cv'], out: ['out'] },
  slew_glide: { in: ['in', 'in2', 'trig'], out: ['out'] },
  sine_harmonics: { in: ['pitch', 'fund', 'sub', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'sync'], out: ['out'] },
  loop_env: { in: ['gate', 'loop'], out: ['out'] },
  allpass_section: { in: ['in'], out: ['out'] },
  graphic_eq: { in: ['in'], out: ['out'] },
  tri_vco: { in: ['pitch'], out: ['out'] },
  sync_square: { in: ['pitch', 'sync'], out: ['out'] },
  mixer_8: { in: ['bus_in', 'in_1', 'in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'in_8'], out: ['out'] },
  stomp_drive: { in: ['in'], out: ['out'] },
  lfo_sine: { in: ['rate_cv', 'reset', 'phase'], out: ['out'] },
  lfsr_seq: { in: ['trig', 'reset', 'value', 'load'], out: ['out'] },
  gate_delay: { in: ['trig', 'delay_cv', 'length_cv'], out: ['pulse'] },
  lfsr_burst: { in: ['trig'], out: ['out'] },
  notch_filter: { in: ['in'], out: ['out'] },
  pink_noise: { in: [], out: ['out'] },
  noise_gauss: { in: [], out: ['out'] },
  step_counter: { in: ['inc', 'dec', 'reset'], out: ['out', 'carry'] },
  burst_gate: { in: ['start', 'stop', 'pause'], out: ['pulse', 'count'] },
  gate_decoder: { in: ['index'], out: ['o_0', 'o_1', 'o_2', 'o_3', 'o_4', 'o_5', 'o_6', 'o_7', 'chain'] },
  slew_limiter: { in: ['in'], out: ['out'] },
  bandpass: { in: ['in', 'pitch_cv', 'reso_cv'], out: ['out'] },
  highpass: { in: ['in', 'pitch_cv', 'reso_cv'], out: ['out'] },
  para_eq: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  phasor: { in: ['pitch', 'freq'], out: ['phasor'] },
  env_ahd: { in: ['trig', 'attack_cv', 'hold_cv', 'decay_cv'], out: ['env'] },
  gate_or: { in: ['a', 'b'], out: ['out'] },
  cv_scenes: { in: ['sel'], out: ['out'] },
  window_shape: { in: ['phase'], out: ['win'] },
  pm_sine: { in: ['freq_cv', 'phase_pm', 'sync'], out: ['out'] },
  note_to_hz: { in: ['pitch'], out: ['hz'] },
};

// Objetos Pd sin modulo posible: GUI, directivas y puertos de abstraccion. El importador
// los silencia para que los avisos midan huecos reales de mapeo.
export const PD_NON_MODULE = new Set([
  'cnv', 'bng', 'tgl', 'toggle', 'nbx', 'hsl', 'vsl', 'hradio', 'vradio', 'my_canvas',
  'print', 'loadbang', 'declare', 'array', 'inlet', 'outlet', 'inlet~', 'outlet~',
]);

// Inlets que el objeto Pd emitido no tiene: `vline~` solo acepta mensaje y tiempo, asi
// que los CV de etapa del adsr se omiten al exportar (el importador si los reconoce).
export const PD_UNREPRESENTABLE_IN = {
  adsr: ['attack_cv', 'decay_cv', 'sustain_cv', 'release_cv'],
};

/** Objeto Pd que `importPdToAbdmod` vuelve a resolver al mismo modulo (alias primero). */
export function pdNameForModule(moduleId, pdObject) {
  for (const [pdName, id] of Object.entries(PD_ALIASES)) if (id === moduleId) return pdName;
  const name = String(pdObject ?? '').trim();
  return name || null;
}

/** Indice de inlet/outlet que deshace `resolvePdPort`; -1 si el puerto no existe. */
export function pdPortIndex(moduleId, dir, portId, ports = []) {
  const explicit = (PD_PORTS[moduleId]?.[dir] ?? []).indexOf(portId);
  if (explicit >= 0) return explicit;
  return ports.filter((port) => port.direction === dir).findIndex((port) => port.id === portId);
}

export function verifyPdTables(catalogSpecs) {
  const errors = [];
  const byId = new Map(asCatalog(catalogSpecs).map((s) => [s.id, s]));
  for (const [pdName, moduleId] of Object.entries(PD_ALIASES)) {
    if (!byId.has(moduleId)) errors.push(`alias ${pdName}: modulo inexistente ${moduleId}`);
  }
  for (const [moduleId, ports] of Object.entries(PD_PORTS)) {
    const spec = byId.get(moduleId);
    if (!spec) {
      errors.push(`PD_PORTS: modulo inexistente ${moduleId}`);
      continue;
    }
    for (const dir of ['in', 'out']) {
      for (const portId of ports[dir]) {
        const port = (spec.ports ?? []).find((p) => p.id === portId && p.direction === dir);
        if (!port) errors.push(`PD_PORTS ${moduleId}: puerto ${dir} inexistente ${portId}`);
      }
    }
  }
  return errors;
}
