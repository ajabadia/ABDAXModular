/**
 * Tablas estaticas del emisor .axp: tipos reales de parametro por objeto .axo,
 * uuid de los objetos mas usados y unidades de tiempo de las envolventes.
 */
import { CUSTOM_PARAM_TYPES } from './abdCustomPack.gen.mjs';

export const PARAM_TYPES = {
  'osc/brds/saw': { pitch: 'frac32.s.map.pitch' },
  'env/adsr': { a: 'frac32.s.map.klineartime.exp2', d: 'frac32.s.map', s: 'frac32.u.map', r: 'frac32.s.map' },
  // Variante con CV por etapa: a/d/r son s.map simple en el .axo de fabrica.
  'env/adsr m': { a: 'frac32.s.map', d: 'frac32.s.map', s: 'frac32.u.map', r: 'frac32.s.map' },
  'mix/mix 4': { gain1: 'frac32.u.map', gain2: 'frac32.u.map', gain3: 'frac32.u.map', gain4: 'frac32.u.map' },
  'lfo/saw': { pitch: 'frac32.s.map.lfopitch' },
  'jho/filter/notch': { pitch: 'frac32.s.map.pitch', reso: 'frac32.u.map.filterq' },
  'timer/delayedpulsedurationm': { delay: 'frac32.s.map.klineartime.exp', pulselength: 'frac32.s.map.klineartime.exp' },
  'cpwitz/osc/sine harmonics': { sub: 'frac32.u.map', fundamental: 'frac32.u.map', '2nd': 'frac32.u.map', '3rd': 'frac32.u.map', '4th': 'frac32.u.map', '5th': 'frac32.u.map', '6th': 'frac32.u.map', '7th': 'frac32.u.map' },
  'mix/mix 8 g': { gain1: 'frac32.u.map.gain', gain2: 'frac32.u.map.gain', gain3: 'frac32.u.map.gain', gain4: 'frac32.u.map.gain', gain5: 'frac32.u.map.gain', gain6: 'frac32.u.map.gain', gain7: 'frac32.u.map.gain', gain8: 'frac32.u.map.gain' },
  'cpwitz/demux/demux smooth 8': { risetime: 'frac32.u.map', falltime: 'frac32.u.map' },
  'filter/eq5hq': { low: 'int32', lowmid: 'int32', mid: 'int32', highmid: 'int32', high: 'int32' },
  'filter/allpass': { g: 'frac32.s.map.ratio', delay: 'spinner' },
  'dist/slew': { slew: 'frac32.u.map' },
  'logic/counter2': { maximum: 'int32' },
  'dist/schmitttrigger': { hysteresis: 'frac32.u.map' },
  'osc/tri': { pitch: 'frac32.s.map.pitch' },
  'osc/square sync': { pitch: 'frac32.s.map.pitch' },
  'lfo/sine r': { pitch: 'frac32.s.map.lfopitch' },
  'ksoloti/env/adsr loop': { a: 'frac32.s.map.klineartime.exp2', d: 'frac32.s.map', s: 'frac32.u.map', r: 'frac32.s.map' },
  'drj/lfo/multi_wave': { pitch: 'frac32.s.map.lfopitch', pw: 'frac32.u.map.ratio', amp: 'frac32.s.map', unipolar: 'bool32.tgl', wave: 'int32' },
  'drj/osc/quad_sine': { pitch: 'frac32.s.map.pitch' },
  'delay/echo fdbk mix': { mix: 'frac32.u.map', feedback: 'frac32.u.map' },
  'echo fdbk mix': { mix: 'frac32.u.map', feedback: 'frac32.u.map' },
  'filter/multimode svf m': { pitch: 'frac32.s.map.pitch', reso: 'frac32.u.map.filterq' },
  'harmony/note scale': { b12: 'bin12' },
  'math/glide': { time: 'frac32.u.map' },
  'mix/mix 2': { gain1: 'frac32.u.map', gain2: 'frac32.u.map' },
  'osc/saw sync': { pitch: 'frac32.s.map.pitch' },
  'osc/sine': { pitch: 'frac32.s.map.pitch' },
  'osc/sine harmonics': { sub: 'frac32.u.map', fundamental: 'frac32.u.map', '2nd': 'frac32.u.map', '3rd': 'frac32.u.map', '4th': 'frac32.u.map', '5th': 'frac32.u.map', '6th': 'frac32.u.map', '7th': 'frac32.u.map' },
  'env/ad': { a: 'frac32.s.map.klineartime.exp', d: 'frac32.s.map' },
  'env/line 2': { v0: 'frac32.u.map', tA: 'frac32.s.map.klineartime.exp', v1: 'frac32.u.map', tB: 'frac32.s.map.klineartime.exp', v2: 'frac32.u.map' },
  'osc/supersquare': { pitch: 'frac32.s.map.pitch' },
  'jho/filter/lp x2': { pitch: 'frac32.s.map.pitch', Fx2: 'bool32.tgl', reso: 'frac32.u.map.filterq' },
  'osc/supersaw': { pitch: 'frac32.s.map.pitch', detune: 'frac32.u.map' },
  'sel/sel fp 16': {
    b0: 'frac32.u.mapvsl', b1: 'frac32.u.mapvsl', b2: 'frac32.u.mapvsl', b3: 'frac32.u.mapvsl',
    b4: 'frac32.u.mapvsl', b5: 'frac32.u.mapvsl', b6: 'frac32.u.mapvsl', b7: 'frac32.u.mapvsl',
    b8: 'frac32.u.mapvsl', b9: 'frac32.u.mapvsl', b10: 'frac32.u.mapvsl', b11: 'frac32.u.mapvsl',
    b12: 'frac32.u.mapvsl', b13: 'frac32.u.mapvsl', b14: 'frac32.u.mapvsl', b15: 'frac32.u.mapvsl',
  },
  'filter/bp m': { pitch: 'frac32.s.map.pitch', reso: 'frac32.u.map.filterq' },
  'filter/hp m': { pitch: 'frac32.s.map.pitch', reso: 'frac32.u.map.filterq' },
  'jho/filter/para x2': { pitch: 'frac32.s.map.pitch', Fx2: 'bool32.tgl', reso: 'frac32.u.map.filterq', gain: 'frac32.s.map', ON: 'bool32.tgl' },
  'osc/phasor': { pitch: 'frac32.s.map.pitch' },
  'env/ahd lin m': { a: 'frac32.s.map.klineartime.exp', d: 'frac32.s.map.klineartime.exp' },
  'sel/sel dial 8': {
    v0: 'frac32.u.map', v1: 'frac32.u.map', v2: 'frac32.u.map', v3: 'frac32.u.map',
    v4: 'frac32.u.map', v5: 'frac32.u.map', v6: 'frac32.u.map', v7: 'frac32.u.map',
  },
  'osc/sine lin': { freq: 'frac32.u.map.freq' },
  'math/wrap': { bits: 'spinner' },
  'jho/filter/allpass m': { delay: 'spinner' },
  'phi/mix/inv cf1cv': { inv: 'frac32.s.map' },
  'timer/pulselength': { delay: 'frac32.s.map.klineartime.exp' },
  'env/hd lin m': { d: 'frac32.s.map.klineartime.exp' },
  'cpwitz/env/ahd-delayed': { delay: 'frac32.s.map.klineartime.exp', a: 'frac32.s.map.kdecaytime.exp', d: 'frac32.s.map.kdecaytime.exp' },
  'osc/brds/sawswarm': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/vosim': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/fm': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/feedbackfm': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/plucked': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/struckbell': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/blown': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/bowed': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/csaw': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/fluted': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/vowel': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'osc/brds/wavetables': { pitch: 'frac32.s.map.pitch', timbre: 'frac32.u.map', color: 'frac32.u.map' },
  'fx/clds/clds': { position: 'frac32.u.map', size: 'frac32.u.map', pitch: 'frac32.s.map.pitch', density: 'frac32.u.map', texture: 'frac32.u.map', mix: 'frac32.u.map', spread: 'frac32.u.map', feedback: 'frac32.u.map', reverb: 'frac32.u.map', playmode: 'int32.hradio', mono: 'bool32.tgl', lofi: 'bool32.tgl', silence: 'bool32.tgl', bypass: 'bool32.tgl' },
  'drj/math/glide_fast': { time: 'frac32.s.map.klineartime.exp2' },
  'drj/lfo/phase_sine': { pitch: 'frac32.s.map.lfopitch' },
  'fx/rngs/chorus': { amount: 'frac32.u.map', depth: 'frac32.u.map' },
  'fx/rngs/ensemble': { amount: 'frac32.u.map', depth: 'frac32.u.map' },
  'tiar/dist/fold': { gain: 'frac32.u.map' },
  'tiar/filter/lphp1': { pitch: 'frac32.s.map.pitch' },
  'fx/rngs/reverb': { amount: 'frac32.u.map', time: 'frac32.u.map', diffusion: 'frac32.u.map', gain: 'frac32.u.map', lowpass: 'frac32.u.map' },
  ...CUSTOM_PARAM_TYPES,
};

export const OBJECT_UUIDS = {
  'midi/in/keyb mod': 'abcd509d15e7d13d5381203fd2b4d0ac6fe57bb3',
  'osc/brds/saw': 'ed06f020-7e68-4db6-836a-95a85e200cfb',
  'mix/mix 4': 'd464e7be146a755212e37afdb57a018c87b3f54',
  'filter/vcf': '2b0aad6aeb06cc86c5802d2f167e9f281d8c35e1',
  'env/adsr': 'd1dbcc5fa6f87b98a6a91c87fd44acee5e690bac',
  'env/adsr m': '98bd39fb828c392b28126d259cb5175e6f6ea34b',
  'gain/vca': 'a9f2dcd18043e2f47364e45cb8814f63c2a37c0d',
  'lfo/saw': 'ef2a162678b533c5e46c4e3c0decba17b1862d85',
  'audio/in stereo': '99848ad6d90a8e615e83b2e619cfc806f28e7281',
  'audio/out stereo': 'a1ca7a567f535acc21055669829101d3ee7f0189',
  'sel/sel fp 16': '3d0698411643c13e342d17c8750d68d01689c658',
  'osc/pwm': 'a6b40ff63f161d8bac8ea2eba5b0dbffcf49b472',
};

// Tiempos por objeto: nombre del parametro en el .axo -> unidad del manifiesto.
export const TIME_PARAMS = {
  'env/adsr': { a: 's', d: 's', r: 's' }, 'env/adsr m': { a: 's', d: 's', r: 's' },
  'env/ad': { a: 's', d: 's' }, 'env/line 2': { tA: 's', tB: 's' },
  'env/ahd lin m': { a: 's', d: 's' },
  'ksoloti/env/adsr loop': { a: 's', d: 's', r: 's' },
  'timer/delayedpulsedurationm': { delay: 'ms', pulselength: 'ms' },
  'timer/pulselength': { delay: 's' },
  'env/hd lin m': { d: 's' },
  'cpwitz/env/ahd-delayed': { delay: 's', a: 's', d: 's' },
};

// Atributos spinner que NO son tiempos: el .axp los recibe tal cual, sin pasar a muestras.
export const RAW_SPINNER_PARAMS = { 'math/wrap': ['bits'] };

export const COLUMNS = 4;
export const COL_WIDTH = 150;
export const ROW_HEIGHT = 96;
export const MARGIN = 20;
