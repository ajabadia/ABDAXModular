// Tabla G1 (.pch) -> modulos ABDAXModular. Orden de conectores y parametros tomado de
// Animatek-NME-main/data/modules.xml (Nord Modular G1, OS 3.3): el indice de cada array es el
// connector/parameter index del modulo G1.
// [ParameterDump] no guarda los parametros custom de display ("freq display units", class="custom"):
// medido en las 8 muestras, el numero de valores coincide con los parametros reales del xml, asi que
// el indice 0 del dump es el primer parametro real (freq coarse, freq, level...), no el display.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const inRange = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 127);

export const nmScale = {
  uni: (v) => inRange(v) / 127,
  bi: (v) => (inRange(v) - 64) / 63,
  semi: (v, min = -24, max = 24) => clamp(Math.round(inRange(v) - 64), min, max),
  hz: (v, min = 20, max = 18000) => clamp(min * ((max / min) ** (inRange(v) / 127)), min, max),
  timeSec: (v, min = 0.001, max = 10) => clamp(min * ((max / min) ** (inRange(v) / 127)), min, max),
  lfoHz: (v, min = 0.05, max = 25) => clamp(min * ((max / min) ** (inRange(v) / 127)), min, max),
  // Los parametros discretos (waveform, filter type) guardan su valor tal cual (0..maxValue), no 0..127.
  raw: (v, max = 127) => clamp(Math.round(inRange(v)), 0, max),
  dB: (v) => clamp((inRange(v) - 64) / 63 * 9, -9, 9),
  detune: (v) => clamp((inRange(v) - 64) / 63 * 50, -100, 100),
};

const S = nmScale;
// 16 pasos de un secuenciador del G1 -> step1..16 de step_seq_16, cuyos valores ya son CV 0..1.
const steps16 = Array.from({ length: 16 }, (_, i) => [`step${i + 1}`, S.uni]);
// EventSeq guarda estados de compuerta (0/1): el paso se importa como valor 0/1, la unica forma
// de conservar la figura del patron en step_seq_16 (su salida de compuerta pulsa en cada reloj,
// asi que el ritmo del EventSeq viaja por la salida cv).
const gates16 = Array.from({ length: 16 }, (_, i) => [`step${i + 1}`, (v) => (Math.round(inRange(v)) > 0 ? 1 : 0)]);
// [paramId, escala] por parameter index del G1; null cuando el parametro no tiene equivalente.
export const NM_MODULES = {
  1: { moduleId: 'midi_cv', label: 'Keyboard', out: ['v_oct', 'gate', 'vel', 'vel'], params: [] },
  63: { moduleId: 'midi_cv', label: 'KeyboardPatch', out: ['v_oct', 'gate', 'vel', 'vel'], params: [] },
  2: { moduleId: 'audio_in', label: 'AudioIn', out: ['out_l', 'out_r'], params: [] },
  127: { moduleId: 'audio_in', label: 'PolyAreaIn', out: ['out_l', 'out_r'], params: [] },
  4: { moduleId: 'audio_out', label: '2-Output', in: ['in_l', 'in_r'], params: [['level', S.uni]] },
  5: { moduleId: 'audio_out', label: '1-Output', in: ['in_l'], params: [['level', S.uni]] },
  7: { moduleId: 'vco', label: 'OscA', in: ['sync', 'fm', 'v_oct', 'fm', 'pwm'], out: ['out', 'sub_out'], params: [['coarse', S.semi], ['fine', S.detune], null, ['pulse_width', S.uni], ['waveform', (v) => S.raw(v, 3)], null, null, ['fm_amount', S.uni]] },
  8: { moduleId: 'vco', label: 'OscB', in: ['fm', 'v_oct', 'fm', 'pwm'], out: ['out', 'sub_out'], params: [['coarse', S.semi], ['fine', S.detune], null, ['waveform', (v) => S.raw(v, 3)], null, null, ['fm_amount', S.uni], ['pulse_width', S.uni]] },
  9: { moduleId: 'vco', label: 'OscC', in: ['fm', 'v_oct', 'amp_cv'], out: ['out', 'sub_out'], params: [['coarse', S.semi], ['fine', S.detune], null, null, ['fm_amount', S.uni]] },
  11: { moduleId: 'vco', label: 'OscSlvC', in: ['v_oct', 'fm'], out: ['out'], params: [['coarse', S.semi], ['fine', S.detune]] },
  13: { moduleId: 'vco', label: 'OscSlvE', in: ['v_oct', 'fm', 'amp_cv'], out: ['out'], params: [['coarse', S.semi], ['fine', S.detune], ['fm_amount', S.uni]] },
  14: { moduleId: 'vco', label: 'OscSlvA', in: ['v_oct', 'fm', 'sync', 'amp_cv'], out: ['out'], params: [['coarse', S.semi], ['fine', S.detune], ['waveform', (v) => S.raw(v, 3)], ['fm_amount', S.uni]] },
  85: { moduleId: 'pm_sine', label: 'OscSlvFM', in: ['freq_cv', 'phase_pm', 'sync'], out: ['out'], params: [['freq', (v) => S.uni(v) * 0.25]] },
  96: { moduleId: 'vox_osc', label: 'FormantOsc', in: ['pitch', 'pitch', 'formant_cv'], out: ['out', null], params: [null, ['fine', S.detune]] },
  // Sus dos moduladores de tono van a puertos distintos: si ambos apuntan a v_oct gana el primero
  // y el segundo cable se descarta por entrada ocupada.
  97: { moduleId: 'vco', label: 'MasterOsc', in: ['v_oct', 'fm'], out: ['sub_out'], params: [['coarse', S.semi], ['fine', S.detune], null, null, ['fm_amount', S.uni]] },
  106: { moduleId: 'sine_harmonics', label: 'OscSineBank', in: ['pitch', 'fund', 'sync', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7'], out: ['out'], params: [null, ['fund', S.uni], ['sub', S.uni], ['second', S.uni], ['third', S.uni]] },
  107: { moduleId: 'vco', label: 'SpectralOsc', in: ['fm', 'v_oct', 'v_oct', null], out: ['out', 'sub_out'], info: { in: { 3: 'spectral shape mod' } }, params: [['coarse', S.semi], ['fine', S.detune], null, null, null, null, ['fm_amount', S.uni]] },
  17: { moduleId: 'step_seq_16', label: 'EventSeq', in: ['clock', 'reset'], out: ['gate', 'gate', null, null], info: { out: { 2: 'sync', 3: 'link' } }, params: [null, null, null, null, ...gates16] },
  18: { moduleId: 'crossfader', label: 'X-Fade', in: ['a', 'b', 'cv'], out: ['out'], params: [null, ['amount', S.uni]] },
  19: { moduleId: 'mixer', label: 'Mixer (3)', in: ['in_1', 'in_2', 'in_3'], out: ['out'], params: [['gain_1', S.uni], ['gain_2', S.uni], ['gain_3', S.uni]] },
  40: { moduleId: 'mixer_8', label: 'Mixer (8)', in: ['in_1', 'in_2', 'in_3', 'in_4', 'in_5', 'in_6', 'in_7', 'in_8'], out: ['out'], params: [['gain_1', S.uni], ['gain_2', S.uni], ['gain_3', S.uni], ['gain_4', S.uni], ['gain_5', S.uni], ['gain_6', S.uni], ['gain_7', S.uni], ['gain_8', S.uni]] },
  66: { moduleId: 'mixer', label: 'ControlMixer', in: ['in_1', 'in_2'], out: ['out'], params: [null, ['gain_1', S.uni], null, ['gain_2', S.uni]] },
  44: { moduleId: 'vca', label: 'GainControl', in: ['cv', 'in'], out: ['out'], params: [] },
  // ADSR y AD-Env del G1 son envolvente + VCA: el .pch usa sus conectores de audio (in/out).
  // Se expanden a dos modulos ABD con un cable interno env -> cv para no perder esa ruta.
  20: { moduleId: 'adsr', label: 'ADSR', in: [null, 'gate', 'retrig', null], out: ['env_out', null], params: [null, ['attack', S.timeSec], ['decay', S.timeSec], ['sustain', S.uni], ['release', S.timeSec]], split: { moduleId: 'vca', in: { 0: 'in', 3: 'cv' }, out: { 1: 'out' }, internal: ['env_out', 'cv'] } },
  23: { moduleId: 'adsr', label: 'Mod-Env', in: ['gate', 'retrig', 'attack_cv', 'decay_cv', 'sustain_cv', 'release_cv', null, null], out: ['env_out', null], params: [['attack', S.timeSec], ['decay', S.timeSec], ['sustain', S.uni], ['release', S.timeSec]], split: { moduleId: 'vca', in: { 6: 'in', 7: 'cv' }, out: { 1: 'out' }, internal: ['env_out', 'cv'] } },
  84: { moduleId: 'env_ad', label: 'AD-Env', in: ['trig', null, null], out: ['env', null], params: [['attack', S.timeSec], ['decay', S.timeSec]], split: { moduleId: 'vca', in: { 1: 'in', 2: 'cv' }, out: { 1: 'out' }, internal: ['env', 'cv'] } },
  46: { moduleId: 'env_ahd', label: 'AHD', in: ['trig', 'attack_cv', 'hold_cv', 'decay_cv', null, null], out: ['env', null], params: [['attack', S.timeSec], ['hold', (v) => S.uni(v) * 10], ['decay', S.timeSec]], split: { moduleId: 'vca', in: { 4: 'in', 5: 'cv' }, out: { 1: 'out' }, internal: ['env', 'cv'] } },
  71: { moduleId: 'env_follower', label: 'EnvFollower', in: ['in'], out: ['out'], params: [['attack', S.uni], ['release', S.uni]] },
  21: { moduleId: 'fair_comp', label: 'Compressor', in: ['in_l', 'in_r', 'sidechain'], out: ['out_l', 'out_r'], params: [null, null, ['threshold_lm', (v) => S.raw(v, 42) / 42]] },
  105: { moduleId: 'noise_gate', label: 'Expander', in: ['in_l', 'in_r', null], out: ['out_l', 'out_r'], params: [['attack', S.uni], ['release', S.uni]] },
  24: { moduleId: 'lfo', label: 'LFOA', in: ['rate_cv', 'reset'], out: ['out', 'out'], params: [['rate', S.lfoHz], null, ['waveform', (v) => S.raw(v, 4)], null, null, null, ['phase', S.uni]] },
  25: { moduleId: 'lfo', label: 'LFOB', in: ['rate_cv', 'reset', 'pw_cv'], out: ['out', 'out'], params: [['rate', S.lfoHz], null, ['phase', S.uni], ['pw', S.uni]] },
  26: { moduleId: 'lfo', label: 'LFOC', in: ['rate_cv'], out: ['out', 'out'], params: [['rate', S.lfoHz], null, ['waveform', (v) => S.raw(v, 4)]] },
  28: { moduleId: 'lfo', label: 'LFOSlvC', in: ['rate_cv'], out: ['out'], params: [['rate', S.lfoHz]] },
  29: { moduleId: 'lfo', label: 'LFOSlvD', in: ['rate_cv'], out: ['out'], params: [['rate', S.lfoHz]] },
  30: { moduleId: 'lfo', label: 'LFOSlvE', in: ['rate_cv'], out: ['out'], params: [['rate', S.lfoHz]] },
  80: { moduleId: 'lfo', label: 'LFOSlvA', in: ['reset', 'rate_cv'], out: ['out'], params: [['rate', S.lfoHz]] },
  31: { moduleId: 'noise_sh', label: 'Noise', out: ['out'], params: [['mode', S.uni]] },
  33: { moduleId: 'rand_cv', label: 'ClkRndGen', in: ['clock'], out: ['out'], params: [] },
  34: { moduleId: 'rand_cv', label: 'RndStepGen', in: ['clock'], out: ['out'], params: [] },
  37: { moduleId: 'gate_delay', label: 'LogicDelay', in: ['trig'], out: ['pulse'], params: [['delay', (v) => S.timeSec(v, 0.001, 2) * 1000]] },
  39: { moduleId: 'slew_limiter', label: 'Smooth', in: ['in'], out: ['out'], params: [['slew', S.uni]] },
  47: { moduleId: 'pan_cv', label: 'Pan', in: ['in', 'cv'], out: ['left', 'right'], params: [null, ['pan', S.uni]] },
  48: { moduleId: 'slew_glide', label: 'PortamentoA', in: ['in', 'trig'], out: ['out'], params: [['rise', S.uni]] },
  49: { moduleId: 'multimode_svf', label: 'FilterD', in: ['cutoff_cv', 'in'], out: ['out_hp', 'out_bp', 'out_lp'], params: [['cutoff', S.uni], null, ['resonance', S.uni]] },
  50: { moduleId: 'multimode_svf', label: 'FilterC', in: ['in'], out: ['out_lp', 'out_bp', 'out_hp'], params: [['cutoff', S.uni], ['resonance', S.uni]] },
  51: { moduleId: 'vcf', label: 'FilterE', in: ['cutoff_cv', 'res_cv', 'in', 'v_oct'], out: ['out'], params: [['mode', (v) => S.raw(v, 3)], null, ['cv_amount', S.bi], ['cutoff', S.hz], ['keytrack', S.uni], null, ['resonance', S.uni]] },
  86: { moduleId: 'vcf', label: 'FilterA', in: ['in'], out: ['out'], params: [['cutoff', S.hz]] },
  87: { moduleId: 'vcf', label: 'FilterB', in: ['in'], out: ['out'], params: [['cutoff', S.hz]] },
  92: { moduleId: 'vcf', label: 'FilterF', in: ['cutoff_cv', 'v_oct', 'in'], out: ['out'], params: [['cutoff', S.hz], ['keytrack', S.uni], ['resonance', S.uni], ['cv_amount', S.bi]] },
  53: { moduleId: 'sample_and_hold', label: 'Sample&Hold', in: ['trig', 'in'], out: ['out'], params: [] },
  54: { moduleId: 'quantizer', label: 'Quantizer', in: ['in'], out: ['out'], params: [] },
  57: { moduleId: 'polarizer', label: 'InvLevShift', in: ['in'], out: ['out'], params: [null, ['inv', S.bi]] },
  59: { moduleId: 'comparator_logic', label: 'CompareLev', in: ['a'], out: ['cmp'], params: [['threshold', S.uni]] },
  62: { moduleId: 'analog_overdrive', label: 'Overdrive', in: ['in', 'drive_cv'], out: ['out'], params: [null, ['drive', S.uni]] },
  68: { moduleId: 'clock_sync', label: 'ClkGen', in: ['reset'], out: ['clk', 'clk', 'run', 'rst'], params: [] },
  73: { moduleId: 'gate_and', label: 'LogicProc', in: ['a', 'b'], out: ['out'], params: [] },
  74: { moduleId: 'wavefolder', label: 'WaveWrap', in: ['in', 'cv'], out: ['out'], params: [null, ['drive', S.uni]] },
  78: { moduleId: 'bbd_delay_mn3207', label: 'Delay', in: ['in', 'time_cv'], out: ['out', 'out'], params: [null, ['time', S.uni]] },
  83: { moduleId: 'wave_shaper', label: 'Shaper', in: ['in_l'], out: ['out_l'], params: [['shape', S.uni]] },
  90: { moduleId: 'step_seq_16', label: 'NoteSeqB', in: ['clock', 'reset'], out: ['cv', 'gate', 'gate', 'gate'], params: steps16 },
  91: { moduleId: 'step_seq_16', label: 'CtrlSeq', in: ['clock', 'reset'], out: ['cv', 'gate', 'gate'], params: steps16 },
  94: { moduleId: 'chorus', label: 'StereoChorus', in: ['in_l'], out: ['out_l', 'out_r'], params: [['rate_hz', (v) => S.lfoHz(v, 0.1, 8)], ['depth', S.uni]] },
  95: { moduleId: 'edrum_kick', label: 'PercOsc', in: ['trigger', null, 'pitch_cv'], out: ['out'], params: [['tune', S.uni], null, ['decay', S.uni], ['punch', S.uni]] },
  58: { moduleId: 'drum_synth', label: 'DrumSynth', in: ['trig', 'vel', 'pitch'], out: ['out'], params: [['m_tune', S.semi], ['s_tune', S.semi], ['m_decay', S.uni], ['s_decay', S.uni]] },
  43: { moduleId: 'const_cv', label: 'Constant', in: [], out: ['out'], params: [['value', S.bi], ['mode', (v) => S.raw(v, 1)]] },
  102: { moduleId: 'phaser4', label: 'Phaser', in: ['in_l', 'center_cv', 'spread_cv'], out: ['out_l'], params: [['rate_hz', (v) => S.lfoHz(v, 0.1, 10)], null, null, null, null, ['feedback', S.uni], null, null, null, ['depth', S.uni]] },
  103: { moduleId: 'graphic_eq', label: 'EqMid', in: ['in'], out: ['out'], params: [null, ['mid', S.dB]] },
  104: { moduleId: 'graphic_eq', label: 'EqShelving', in: ['in'], out: ['out'], params: [null, ['low', S.dB]] },
  108: { moduleId: 'vocoder', label: 'Vocoder', in: ['mod_l', 'carrier_l'], out: ['out_l'], params: [] },
  117: { moduleId: 'ring_mod', label: 'RingMod', in: ['in_l', 'in_r', 'mix_cv'], out: ['out_l'], params: [null, ['mix', S.uni]] },
  118: { moduleId: 'bitcrusher', label: 'Digitizer', in: ['in_l', 'rate_cv', 'in_r'], out: ['out'], params: [] },
  // Bloques del Top 20 de docs/nord-modular-top-faltantes.md, verificados contra modules.xml.
  // Los parametricos sin equivalente G1 se cortan del array (o quedan null). Algunas entradas son
  // solo estructurales: conservan conectores porque el dump no guarda el estado que las haria fieles
  // (#35 sin entrada de trig, #70 sin parametro de inversion, #75/#98 notas como mascara, #110 rate).
  // Multi-Env es envolvente + VCA como ADSR: el audio se conserva con un vca y un cable interno.
  52: { moduleId: 'env_4l4t', label: 'Multi-Env', in: ['gate', null, null], out: ['out', null], params: [['level1', S.uni], ['level2', S.uni], ['level3', S.uni], ['level4', S.uni], ['time1', S.uni], ['time2', S.uni], ['time3', S.uni], ['time4', S.uni]], split: { moduleId: 'vca', in: { 1: 'in', 2: 'cv' }, out: { 1: 'out' }, internal: ['out', 'cv'] } },
  81: { moduleId: 'vca', label: 'Amplifier', in: ['in'], out: ['out'], params: [['gain', S.uni]] },
  69: { moduleId: 'clock_divider', label: 'ClkDiv', in: ['clock', 'reset'], out: ['div2'], params: [['div', (v) => clamp(Math.round(inRange(v)) + 1, 2, 8)]] },
  10: { moduleId: 'vco', label: 'OscSlvB', in: ['v_oct', 'pwm'], out: ['out'], params: [['coarse', S.semi], ['fine', S.detune], ['pulse_width', S.uni]] },
  12: { moduleId: 'vco', label: 'OscSlvD', in: ['v_oct', 'fm'], out: ['out'], params: [['coarse', S.semi], ['fine', S.detune], ['fm_amount', S.uni]] },
  // Diode del G1: 0 = pass through, 1 = half wave, 2 = full wave. En el catalogo el bypass es la
  // tercera opcion (2), asi que el valor se reordena a 2/0/1 sin tocar los dos modos historicos.
  82: { moduleId: 'rectifier', label: 'Diode', in: ['in'], out: ['out'], params: [['mode', (v) => { const n = S.raw(v, 2); return n === 0 ? 2 : n - 1; }]] },
  98: { moduleId: 'quantizer', label: 'KeyQuant', in: ['in'], out: ['out'], params: [] },
  75: { moduleId: 'quantizer', label: 'NoteQuant', in: ['in'], out: ['out'], params: [] },
  76: { moduleId: 'attenuverter', label: 'OnOff', in: ['in'], out: ['out'], params: [['atten', S.uni]] },
  110: { moduleId: 'rand_cv', label: 'RandomGen', in: ['clock'], out: ['out'], params: [] },
  115: { moduleId: 'vca', label: 'NoteVelScal', in: ['in', 'cv'], out: ['out'], params: [['cv_amount', S.uni], ['gain', S.uni], null, ['curve', S.uni]] },
  65: { moduleId: 'clock_sync', label: 'MIDIGlobal', in: [], out: ['clk', 'rst', 'run'], params: [] },
  79: { moduleId: 'mux_4', label: '4-1Switch', in: ['in_1', 'in_2', 'in_3', 'in_4'], out: ['out'], params: [['select', (v) => S.raw(v, 3)]] },
  35: { moduleId: 'lfsr_burst', label: 'RndPulsGen', in: [], out: ['out'], params: [] },
  38: { moduleId: 'pulse_stretch', label: 'Pulse', in: ['trig'], out: ['pulse'], params: [['length', (v) => S.timeSec(v, 0.001, 2)]] },
  15: { moduleId: 'step_seq_16', label: 'NoteSeqA', in: ['clock', 'reset'], out: ['cv', null, null, null], info: { out: { 1: 'sync', 2: 'link', 3: 'gclk' } }, params: steps16 },
  61: { moduleId: 'analog_overdrive', label: 'Clip', in: ['in', 'drive_cv'], out: ['out'], params: [null, ['drive', S.uni], ['symmetry', (v) => S.raw(v, 1)]] },
  70: { moduleId: 'polarizer', label: 'LogicInv', in: ['in'], out: ['out'], params: [] },
  3: { moduleId: 'audio_out', label: '4Output', in: ['in_l', 'in_r', 'in_l', 'in_r'], out: [], params: [['level', S.uni]] },
  16: { moduleId: 'slew_glide', label: 'PortamentoB', in: ['in', 'trig'], out: ['out'], params: [['rise', S.uni]] },
  27: { moduleId: 'lfo', label: 'LFOSlvB', in: ['rate_cv'], out: ['out'], params: [['rate', S.lfoHz]] },
  36: { moduleId: 'gate_delay', label: 'PosEdgeDelay', in: ['trig'], out: ['pulse'], params: [['delay', (v) => S.timeSec(v, 0.001, 2) * 1000]] },
  64: { moduleId: 'pulse_stretch', label: 'NegEdgeDelay', in: ['trig'], out: ['pulse'], params: [['length', (v) => S.timeSec(v, 0.001, 2)]] },
  72: { moduleId: 'attenuverter', label: 'NoteScaler', in: ['in'], out: ['out'], params: [['offset', S.bi]] },
  77: { moduleId: 'clock_divider', label: 'ClkDivFix', in: ['clock', 'reset'], out: ['div2', 'div4', 'div8'], params: [] },
  88: { moduleId: 'demux_8', label: '1-4Switch', in: ['in'], out: ['o_0', 'o_1', 'o_2', 'o_3'], params: [] },
  89: { moduleId: 'comparator_logic', label: 'CompareAB', in: ['a', 'b'], out: ['cmp'], params: [] },
  111: { moduleId: 'attenuverter', label: 'LevMult', in: ['in'], out: ['out'], params: [['atten', S.bi]] },
  112: { moduleId: 'attenuverter', label: 'LevAdd', in: ['in'], out: ['out'], params: [['offset', S.bi]] },
  113: { moduleId: 'pan_cv', label: '1to2Fade', in: ['in'], out: ['left', 'right'], params: [['pan', S.uni]] },
  114: { moduleId: 'crossfader', label: '2to1Fade', in: ['a', 'b'], out: ['out'], params: [['amount', S.uni]] },
  22: { moduleId: 'partial_gen', label: 'PartialGen', in: ['in'], out: ['out'], params: [['partials', (v) => 1 + S.raw(v, 31)]] },
  32: { moduleId: 'filter_bank', label: 'FilterBank', in: ['in'], out: ['out'], params: [['b50', S.uni], ['b75', S.uni], ['b110', S.uni], ['b170', S.uni], ['b250', S.uni], ['b380', S.uni], ['b570', S.uni], ['b850', S.uni], ['b1300', S.uni], ['b1900', S.uni], ['b2900', S.uni], ['b4200', S.uni], ['b6400', S.uni], ['b8300', S.uni], ['bypass', (v) => S.raw(v, 1)]] },
  45: { moduleId: 'vocal_filter', label: 'VocalFilter', in: ['in', 'vowel_cv', 'freq_cv'], out: ['out'], params: [['vowel_l', (v) => S.raw(v, 8)], ['vowel_m', (v) => S.raw(v, 8)], ['vowel_r', (v) => S.raw(v, 8)], ['in_gain', (v) => S.uni(v) * 2], ['vowel_sel', S.uni], ['vowel_mod', S.bi], ['freq', (v) => 0.25 + S.uni(v) * 3.75], ['freq_mod', S.bi], ['resonance', S.uni]] },
  67: { moduleId: 'note_detect', label: 'NoteDetect', in: [], out: ['gate', 'vel', 'rel_vel'], params: [['note', (v) => S.raw(v, 127)]] },
  99: { moduleId: 'pattern_gen', label: 'PatternGen', in: ['clock', 'reset', 'bank_cv'], out: ['out'], params: [['pattern', (v) => S.raw(v, 127)], ['bank', (v) => S.raw(v, 3)], ['low_delta', S.uni], ['step', S.uni], ['mono', (v) => S.raw(v, 1)]] },
  100: { moduleId: 'keyb_split', label: 'KeybSplit', in: ['note_in', 'gate_in', 'vel_in'], out: ['note_out', 'gate_out', 'vel_out'], params: [['lower', (v) => S.raw(v, 127)], ['upper', (v) => S.raw(v, 127)]] },
};
