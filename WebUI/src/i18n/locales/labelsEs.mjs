// Etiquetas descriptivas de parametros, puertos y valores (choices) del rack (ES).
// Las siglas Eurorack universales (IN, OUT, CV, V/OCT, FM, PWM, TRIG, CLK, GATE,
// RST, L, R, A, B, X, Y, Z) no aparecen aqui: el helper devuelve la original.
// Las claves son la etiqueta inglesa en minusculas (ver labelsEn.mjs).

export const LABELS = {
  morph: 'Morph', crossfade: 'Crossfade', segments: 'Segmentos', mod: 'Mod',
  exciter: 'Excitador', damp: 'Amortiguacion', position: 'Posicion', space: 'Space', frame: 'Frame',
  tri_bits: 'Tri Bits', lfsr_mode: 'LFSR', p1_a: 'P1 A', p1_b: 'P1 B', p2_a: 'P2 A', p2_b: 'P2 B',
  // Envolventes y tiempos
  attack: 'Ataque', decay: 'Decaim.', sustain: 'Sost.', release: 'Liber.',
  hold: 'Retencion', time: 'Tiempo', delay: 'Retardo', predelay: 'Pre-retardo',
  'pre-delay': 'Pre-retardo', rate: 'Velocidad', speed: 'Velocidad', rise: 'Subida',
  fall: 'Caida', length: 'Longitud', duration: 'Duracion', glide: 'Deslizamiento',
  slew: 'Pendiente', lag: 'Retardo', start: 'Inicio', loop: 'Bucle',
  'decay time': 'Tiempo de decaimiento', 'attack time': 'Tiempo de ataque',
  'release time': 'Tiempo de liberacion', 'gate length': 'Longitud de puerta',

  // Nivel y mezcla
  level: 'Nivel', gain: 'Ganancia', mix: 'Mezcla', blend: 'Mezcla', pan: 'Pan',
  spread: 'Dispersion', width: 'Ancho', amount: 'Cant.', input: 'Entrada', output: 'Salida',
  'input gain': 'Ganancia de entrada', 'output level': 'Nivel de salida',
  'dry/wet': 'Seco/Mezcla', dry: 'Seco', wet: 'Mezcla', send: 'Envio', return: 'Retorno',
  'high gain': 'Ganancia aguda', 'mid gain': 'Ganancia media', 'low gain': 'Ganancia grave',

  // Filtro y tono
  cutoff: 'Corte', resonance: 'Resonancia', frequency: 'Frecuencia', freq: 'Frecuencia',
  tone: 'Tono', timbre: 'Timbre', brightness: 'Brillo', damping: 'Amortiguacion',
  filter: 'Filtro', 'filter type': 'Tipo de filtro', type: 'Tipo', curve: 'Curva',
  'high freq': 'Frecuencia aguda', 'mid freq': 'Frecuencia media',
  'low freq': 'Frecuencia grave', 'key tracking': 'Seguim. de tecla', keytrack: 'Seguim.',

  // Oscilador y afinacion
  pitch: 'Altura', tune: 'Afinacion', detune: 'Desafinacion', coarse: 'Grueso', fine: 'Fino',
  shape: 'Forma', waveform: 'Forma de onda', wave: 'Onda', 'pulse width': 'Ancho de pulso',
  symmetry: 'Simetria', skew: 'Inclinacion', octave: 'Octava', interval: 'Intervalo',
  transpose: 'Transposicion', semitone: 'Semitono', harmonics: 'Armonicos',
  harmonic: 'Armonico', fold: 'Plegado', sub: 'Suboctava',

  // Modulacion y control
  depth: 'Profundidad', feedback: 'Realimentacion', drive: 'Satur.',
  saturation: 'Satur.', modulation: 'Modulacion', 'mod depth': 'Profundidad de mod',
  'lfo rate': 'Velocidad LFO', 'lfo depth': 'Profundidad LFO', 'fm amt': 'Cant. FM',
  'cv amt': 'Cant. CV', 'cv amount': 'Cant. CV', bias: 'Polarizacion', polarity: 'Polaridad',
  offset: 'Desplazamiento', phase: 'Fase', rotation: 'Rotacion', smoothing: 'Suavizado',

  // Secuenciacion y ritmo
  steps: 'Pasos', 'step count': 'Numero de pasos', pulses: 'Pulsos', probability: 'Probabilidad',
  division: 'Division', range: 'Rango', scale: 'Escala', channel: 'Canal',
  mode: 'Modo', bank: 'Banco', count: 'Cuenta', threshold: 'Umbral', 'gate time': 'Tiempo de puerta',
  reset: 'Reinicio', sync: 'Sincronia', swing: 'Balanceo', shuffle: 'Reparto',

  // Espacio, dinamica y utilidades
  ratio: 'Relacion', knee: 'Rodilla', punch: 'Impacto', size: 'Tamano', density: 'Densidad',
  diffusion: 'Difusion', texture: 'Textura', reverse: 'Inverso', freeze: 'Congelado',
  bypass: 'Derivacion', algorithm: 'Algoritmo', multiplier: 'Multiplicador',
  quantize: 'Cuantizacion', spacing: 'Espaciado', grain: 'Grano',

  // Oleada 25
  'gain a': 'Gan. A', 'gain b': 'Gan. B', 'gain c': 'Gan. C',
  'bass mono': 'Graves Mono', 'octave up': 'Oct. Arriba', 'octave down': 'Oct. Abajo',

  // Valores de parametro (choices) de displays, switches y tooltips
  lowpass: 'Pasa bajo', highpass: 'Pasa alto', bandpass: 'Pasa banda', notch: 'Rechazo',
  sine: 'Senoide', saw: 'Sierra', square: 'Cuadrada', triangle: 'Triangular', pulse: 'Pulso',
  'full wave': 'Onda completa', 'half wave': 'Media onda', white: 'Blanco', pink: 'Rosa',
  rampup: 'Rampa asc.', rampdown: 'Rampa desc.', random: 'Aleatorio', linear: 'Lineal',
  exponential: 'Exponencial', smooth: 'Suave', ducker: 'Atenuador', chromatic: 'Cromatico',
  major: 'Mayor', minor: 'Menor', pentatonic: 'Pentatonica', forward: 'Hacia delante',
  backward: 'Hacia atras', bounce: 'Rebote', endless: 'Infinito', transient: 'Transitorio',
  bipolar: 'Bipolar', unipolar: 'Unipolar', 'bipolar invert': 'Bipolar invertido',
  'bipolar to unipolar': 'Bipolar a unipolar', 'unipolar to bipolar': 'Unipolar a bipolar',
  'v/oct to hz norm': 'V/Oct a Hz norm', 'set/reset': 'Set/Reset',
  off: 'Apagado', on: 'Encendido', step: 'Paso', toggle: 'Alternar', thru: 'Dir.', limiter: 'Lim.',
  'pass through': 'Paso directo', fast: 'Rapido', slow: 'Lento', audio: 'Audio', host: 'Host',
  pre: 'Pre', post: 'Post',
  voice1: 'Voz1', voice2: 'Voz2', voice3: 'Voz3', voice4: 'Voz4',
};
