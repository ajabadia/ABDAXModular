// Etiquetas descriptivas de parametros, puertos y valores (choices) del rack (EN).
// Mismas claves que labelsEs.mjs, una a una: el helper cae a la original si falta.
// Si el valor solo cambia la caja, el helper devuelve la cadena original del spec.

export const LABELS = {
  morph: 'Morph', crossfade: 'Crossfade', segments: 'Segments', mod: 'Mod',
  exciter: 'Exciter', damp: 'Damp', position: 'Position', space: 'Space', frame: 'Frame',
  tri_bits: 'Tri Bits', lfsr_mode: 'LFSR', p1_a: 'P1 A', p1_b: 'P1 B', p2_a: 'P2 A', p2_b: 'P2 B',
  // Envolventes y tiempos
  attack: 'Attack', decay: 'Decay', sustain: 'Sustain', release: 'Release',
  hold: 'Hold', time: 'Time', delay: 'Delay', predelay: 'Predelay',
  'pre-delay': 'Pre-delay', rate: 'Rate', speed: 'Speed', rise: 'Rise',
  fall: 'Fall', length: 'Length', duration: 'Duration', glide: 'Glide',
  slew: 'Slew', lag: 'Lag', start: 'Start', loop: 'Loop',
  'decay time': 'Decay Time', 'attack time': 'Attack Time',
  'release time': 'Release Time', 'gate length': 'Gate Length',

  // Nivel y mezcla
  level: 'Level', gain: 'Gain', mix: 'Mix', blend: 'Blend', pan: 'Pan',
  spread: 'Spread', width: 'Width', amount: 'Amount', input: 'Input', output: 'Output',
  'input gain': 'Input Gain', 'output level': 'Output Level',
  'dry/wet': 'Dry/Wet', dry: 'Dry', wet: 'Wet', send: 'Send', return: 'Return',
  'high gain': 'High Gain', 'mid gain': 'Mid Gain', 'low gain': 'Low Gain',

  // Filtro y tono
  cutoff: 'Cutoff', resonance: 'Resonance', frequency: 'Frequency', freq: 'Freq',
  tone: 'Tone', timbre: 'Timbre', brightness: 'Brightness', damping: 'Damping',
  filter: 'Filter', 'filter type': 'Filter Type', type: 'Type', curve: 'Curve',
  'high freq': 'High Freq', 'mid freq': 'Mid Freq',
  'low freq': 'Low Freq', 'key tracking': 'Key Tracking', keytrack: 'Keytrack',

  // Oscilador y afinacion
  pitch: 'Pitch', tune: 'Tune', detune: 'Detune', coarse: 'Coarse', fine: 'Fine',
  shape: 'Shape', waveform: 'Waveform', wave: 'Wave', 'pulse width': 'Pulse Width',
  symmetry: 'Symmetry', skew: 'Skew', octave: 'Octave', interval: 'Interval',
  transpose: 'Transpose', semitone: 'Semitone', harmonics: 'Harmonics',
  harmonic: 'Harmonic', fold: 'Fold', sub: 'Sub',

  // Modulacion y control
  depth: 'Depth', feedback: 'Feedback', drive: 'Drive',
  saturation: 'Saturation', modulation: 'Modulation', 'mod depth': 'Mod Depth',
  'lfo rate': 'LFO Rate', 'lfo depth': 'LFO Depth', 'fm amt': 'FM Amt',
  'cv amt': 'CV Amt', 'cv amount': 'CV Amount', bias: 'Bias', polarity: 'Polarity',
  offset: 'Offset', phase: 'Phase', rotation: 'Rotation', smoothing: 'Smoothing',

  // Secuenciacion y ritmo
  steps: 'Steps', 'step count': 'Step Count', pulses: 'Pulses', probability: 'Probability',
  division: 'Division', range: 'Range', scale: 'Scale', channel: 'Channel',
  mode: 'Mode', bank: 'Bank', count: 'Count', threshold: 'Threshold', 'gate time': 'Gate Time',
  reset: 'Reset', sync: 'Sync', swing: 'Swing', shuffle: 'Shuffle',

  // Espacio, dinamica y utilidades
  ratio: 'Ratio', knee: 'Knee', punch: 'Punch', size: 'Size', density: 'Density',
  diffusion: 'Diffusion', texture: 'Texture', reverse: 'Reverse', freeze: 'Freeze',
  bypass: 'Bypass', algorithm: 'Algorithm', multiplier: 'Multiplier',
  quantize: 'Quantize', spacing: 'Spacing', grain: 'Grain',

  // Wave 25
  'gain a': 'Gain A', 'gain b': 'Gain B', 'gain c': 'Gain C',
  'bass mono': 'Bass Mono', 'octave up': 'Octave Up', 'octave down': 'Octave Down',

  // Valores de parametro (choices) de displays, switches y tooltips
  lowpass: 'Lowpass', highpass: 'Highpass', bandpass: 'Bandpass', notch: 'Notch',
  sine: 'Sine', saw: 'Saw', square: 'Square', triangle: 'Triangle', pulse: 'Pulse',
  'full wave': 'Full Wave', 'half wave': 'Half Wave', white: 'White', pink: 'Pink',
  rampup: 'RampUp', rampdown: 'RampDown', random: 'Random', linear: 'Linear',
  exponential: 'Exponential', smooth: 'Smooth', ducker: 'Ducker', chromatic: 'Chromatic',
  major: 'Major', minor: 'Minor', pentatonic: 'Pentatonic', forward: 'Forward',
  backward: 'Backward', bounce: 'Bounce', endless: 'Endless', transient: 'Transient',
  bipolar: 'Bipolar', unipolar: 'Unipolar', 'bipolar invert': 'Bipolar Invert',
  'bipolar to unipolar': 'Bipolar to Unipolar', 'unipolar to bipolar': 'Unipolar to Bipolar',
  'v/oct to hz norm': 'V/Oct to Hz norm', 'set/reset': 'Set/Reset',
  off: 'Off', on: 'On', step: 'Step', toggle: 'Toggle', thru: 'Thru', limiter: 'Limiter',
  'pass through': 'Pass Through', fast: 'Fast', slow: 'Slow', audio: 'Audio', host: 'Host',
  pre: 'Pre', post: 'Post',
  voice1: 'Voice1', voice2: 'Voice2', voice3: 'Voice3', voice4: 'Voice4',
};
