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
  kick: 'edrum_kick', 'else/kick': 'edrum_kick', 'pan~': 'pan_cv', 'else/pan~': 'pan_cv', 'else/quantizer': 'quantizer', bangdiv: 'clock_divider', 'else/bangdiv': 'clock_divider',
  'xfade~': 'crossfader', 'else/xfade~': 'crossfader', sequencer: 'step_seq_16', 'else/sequencer': 'step_seq_16',
  // Oleadas 16-19: objetos propios para que emisor e importador hagan round-trip sin ambiguedad.
  'additive~': 'sine_harmonics', 'loopadsr~': 'loop_env', 'allpass~': 'allpass_section',
  'graphiceq~': 'graphic_eq', 'tri~': 'tri_vco', 'syncsquare~': 'sync_square',
  'mix8~': 'mixer_8', 'softclip~': 'stomp_drive', 'sine~': 'lfo_sine',
  lfsrseq: 'lfsr_seq', delayedpulse: 'gate_delay', 'lfsrburst~': 'lfsr_burst',
  'notch~': 'notch_filter', 'pink~': 'pink_noise', 'gauss~': 'noise_gauss', stepcount: 'step_counter', burstgate: 'burst_gate', decode8: 'gate_decoder',
  'slewlim~': 'slew_limiter', 'slop~': 'slew_limiter',
  // Oleada 21: nombres unicos para que emisor e importador hagan round-trip sin ambiguedad.
  'bandpass~': 'bandpass', 'highpass~': 'highpass', 'paraeq~': 'para_eq', 'phasorout~': 'phasor', 'ahd~': 'env_ahd', 'gateor~': 'gate_or',
  'scenes~': 'cv_scenes', 'window~': 'window_shape', 'pmsine~': 'pm_sine',
  note2hz: 'note_to_hz',
  // Alias externos frecuentes en patches Pure Data Vanilla/ELSE (siempre tras el canonico para no alterar emitPd).
  'output~': 'audio_out', 'cos~': 'vco', 'sig~': 'const_cv', '-~': 'math_ops', '/~': 'math_ops',
  'tabread4~': 'sample_player', 'tabplay~': 'sample_player',
  metro: 'clock_sync', random: 'rand_cv',
  'freeverb~': 'reverb_fdn', 'rev1~': 'reverb_fdn', 'rev2~': 'reverb_fdn', 'env~': 'env_follower', 'threshold~': 'schmitt_trigger', 'wrap~': 'cv_wrap',
  // Reloj y nota en dominio de senal: `bang~` late cada bloque DSP y `mtof~`/`ftom~`
  // son el mismo conversor que sus versiones de control, sin puertos inventados.
  'bang~': 'clock_sync', 'mtof~': 'signal_conv', 'ftom~': 'signal_conv',
  'biquad~': 'multimode_svf', 'lores~': 'vcf', 'reson~': 'bandpass', buttercoef3: 'buttercoef3', 'expr~': 'expr_audio', 'fexpr~': 'expr_audio',
  // `del` encaja por indice con gate_delay (bang, tiempo): el argumento va al parametro delay y
  // el pulso sale corto. `adsr` no encaja: su inlet 1 es el nivel de pico, no un retrigger.
  del: 'gate_delay', 'rpole~': 'pole_zero', 'rzero~': 'pole_zero', 'rzero_rev~': 'pole_zero', 'cpole~': 'pole_zero_c', 'czero~': 'pole_zero_c', 'czero_rev~': 'pole_zero_c',
  // `rev3~` es la tercera reverb de Pd; solo sus dos primeros canales caben en reverb_fdn.
  'rev3~': 'reverb_fdn', 'tabread~': 'sample_player', 'rfft~': 'rfft', 'rifft~': 'rifft', 'fft~': 'fft_complex', 'ifft~': 'ifft_complex', 'hilbert~': 'hilbert', 'complex-mod~': 'complex_mod', 'bonk~': 'bonk',
  // Matematicas de 1 o 2 entradas: entran en expr_audio con formula fija (pdMathFormulas.mjs).
  'sqrt~': 'expr_audio', 'rsqrt~': 'expr_audio', 'min~': 'expr_audio', 'max~': 'expr_audio',
  'pow~': 'expr_audio', 'dbtorms~': 'expr_audio',
  '+': 'expr_audio', '-': 'expr_audio', '*': 'expr_audio', '/': 'expr_audio', sqrt: 'expr_audio', dbtorms: 'expr_audio', pow: 'expr_audio', max: 'expr_audio', min: 'expr_audio', abs: 'expr_audio', clip: 'expr_audio',
};

export const PD_OUT_OVERRIDE = { '-~': ['diff'], '/~': ['div'] };

// Modo del modulo -> objeto Pd: el importador saca el modo del tipo y el emisor escribe el tipo del modo.
export const PD_MODE_OBJECTS = { pole_zero: ['rpole~', 'rzero~', 'rzero_rev~'], pole_zero_c: ['cpole~', 'czero~', 'czero_rev~'] };

// La clasificacion de huecos de puerto vive en pdPortGaps.mjs (esta tabla llega justa de lineas).
export { pdControlInlet, pdPortGap, pdPortGapCause } from './pdPortGaps.mjs';

// Objetos Pd con mas salidas que su modulo: `vcf~` saca bandpass y lowpass. Solo con la salida 1
// se importa como multimode_svf; sin ella sigue siendo `vcf` para conservar el round-trip de emitPd.
export const PD_MULTI_OUT = { 'vcf~': { moduleId: 'multimode_svf', out: ['out_bp', 'out_lp'] } };

/** Puerto de salida de un objeto Pd: override del objeto, override de su variante o tabla. */
export function pdOutPort(type, moduleId, index) {
  if (type === 'vcf~' && moduleId === PD_MULTI_OUT['vcf~'].moduleId) return PD_MULTI_OUT['vcf~'].out[index];
  return PD_OUT_OVERRIDE[type]?.[index];
}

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
  window_shape: { in: ['phase'], out: ['win'] }, pm_sine: { in: ['freq_cv', 'phase_pm', 'sync'], out: ['out'] },
  note_to_hz: { in: ['pitch'], out: ['hz'] },
  // Modulos que solo entran por alias externo: la tabla explicita evita depender del orden del manifiesto.
  svf_moffatt_12db: { in: ['in', 'cutoff_cv', 'res_cv'], out: ['lp_out', 'bp_out', 'hp_out'] },
  midi_out: { in: ['pitch', 'gate', 'vel', 'cc_in'], out: [] },
  noise_sh: { in: ['trig'], out: ['out'] }, wavefolder: { in: ['in', 'cv'], out: ['out'] },
  analog_overdrive: { in: ['in', 'drive_cv'], out: ['out'] },
  sample_and_hold: { in: ['in', 'trig'], out: ['out', 'vactrol_out'] },
  signal_conv: { in: ['in'], out: ['out'] },
  mux_4: { in: ['in_1', 'in_2', 'in_3', 'in_4', 'sel_cv'], out: ['out'] },
  const_cv: { in: [], out: ['out'] },
  math_ops: { in: ['a', 'b'], out: ['mul', 'div', 'sum', 'diff', 'inv_a', 'inv_b'] },
  sample_player: { in: ['trig', 'pitch_cv', 'start_cv'], out: ['out'] },
  clock_sync: { in: ['reset'], out: ['clk', 'rst', 'run', 'bpm_cv'] },
  rand_cv: { in: ['clock'], out: ['out'] },
  reverb_fdn: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  cv_wrap: { in: ['in'], out: ['out'] }, pole_zero: { in: ['in', 'coef_cv'], out: ['out'] }, pole_zero_c: { in: ['in_re', 'in_im', 'coef_re_cv', 'coef_im_cv'], out: ['out_re', 'out_im'] }, buttercoef3: { in: ['freq', 'norm'], out: ['norm_1', 'norm_2', 'real_1', 'real_2', 'imag_2a', 'imag_2b'] }, expr_audio: { in: ['in', 'in_2'], out: ['out'] }, rfft: { in: ['in'], out: ['re', 'im'] }, rifft: { in: ['re', 'im'], out: ['out'] }, fft_complex: { in: ['re_in', 'im_in'], out: ['re_out', 'im_out'] }, ifft_complex: { in: ['re_in', 'im_in'], out: ['re_out', 'im_out'] }, hilbert: { in: ['in'], out: ['re', 'im'] }, complex_mod: { in: ['a_re', 'a_im', 'b_re', 'b_im'], out: ['re', 'im'] }, bonk: { in: ['in'], out: ['trig', 'vel', 'env'] }, multi_tap_delay: { in: ['in', 'fb_cv'], out: ['out_1', 'out_2', 'out_3', 'out_4', 'mix'] },
};

// Objetos Pd sin modulo posible: GUI y mensaje/datos se separan de los avisos y quedan en `ignoredObjects`.
export const PD_GUI = new Set([
  'cnv', 'bng', 'tgl', 'toggle', 'nbx', 'hsl', 'vsl', 'hradio', 'vradio', 'my_canvas',
  'set-dsp-tgl', 'plot', 'filledpolygon', 'drawpolygon', 'drawnumber', 'drawsymbol', 'drawtext', 'drawcurve',
  'filledcurve', 'all_guis', 'namecanvas', 'gop-abs', 'filter-graph1', 'filter-graph2', 'pd-messages', 'data-array',
  'key', 'keyup', 'keyname', 'floatatom', 'symbolatom', 'listbox',
]);
// `metro`, `random`, `tabplay~`, `readsf~` no van aqui: el importador resuelve el modulo antes de esta tabla.
export const PD_MESSAGE = new Set([
  'b', 'bang', 't', 'trigger', 'f', 'float', 'int', 'symbol', 'list', 'pack', 'unpack', 'route', 'select', 'sel', 'moses',
  'spigot', 'change', 'until', 'value', 'v', 'send', 'receive', 'set', 'append', 'timer', 'delay', 'pipe', 'line',
  'expr', 'text', 'textfile', 'qlist', 'struct', 'pointer', 'scalar', 'element', 'get', 'setsize', 'preset', 'bag',
  'poly', 'clone', 'file', 'soundfiler', 'openpanel', 'savepanel', 'makefilename', 'makenote', 'stripnote', 'netsend',
  'netreceive', 'oscformat', 'oscparse', 'fudiformat', 'fudiparse', 'midiin', 'midiout', 'ctlin', 'ctlout', 'bendin',
  'bendout', 'touchin', 'touchout', 'polytouchin', 'polytouchout', 'pgmin', 'pgmout', 'sysexin', 'midirealtimein',
  'realtime', 'cputime', 'pdcontrol', 'table', 'tabread', 'tabwrite', 'tabread4', 'swap', 'msg', 'template', 'getsize',
]);
export const PD_DIRECTIVE = new Set([
  'print', 'loadbang', 'declare', 'array', 'inlet', 'outlet', 'inlet~', 'outlet~',
]);
export const PD_NON_MODULE = new Set([...PD_GUI, ...PD_MESSAGE, ...PD_DIRECTIVE]);

/** Categoria de un objeto que no debe contar como aviso de mapeo. */
export function pdIgnoredKind(type) {
  const base = String(type ?? '').split('/').pop().replace(/[,\s]+$/, '');
  if (PD_GUI.has(base)) return 'gui';
  if (PD_MESSAGE.has(base)) return 'message';
  if (PD_DIRECTIVE.has(base)) return 'directive';
  return null;
}

// `vline~` no tiene inlets de CV de etapa: el emisor los omite (el importador si los reconoce).
export const PD_UNREPRESENTABLE_IN = { adsr: ['attack_cv', 'decay_cv', 'sustain_cv', 'release_cv'] };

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
