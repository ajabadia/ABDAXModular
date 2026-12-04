/**
 * Emisor de patches .axp para Ksoloti 1.1.0 (logica pura sin dependencias Node).
 */
import { ABD_CUSTOM_AXO_PACK, CUSTOM_PARAM_TYPES } from './abdCustomPack.gen.mjs';

export { ABD_CUSTOM_AXO_PACK };

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const PARAM_TYPES = {
  'osc/brds/saw': { pitch: 'frac32.s.map.pitch' },
  'env/adsr': { a: 'frac32.s.map.klineartime.exp2', d: 'frac32.s.map', s: 'frac32.u.map', r: 'frac32.s.map' },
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
  'drj/lfo/multi_wave': { pitch: 'frac32.s.map.lfopitch', wave: 'int32' },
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
  'env/ad': { a: 'frac32.s.map.klineartime.exp', d: 'frac32.s.map' }, 'env/line 2': { v0: 'frac32.u.map', tA: 'frac32.s.map.klineartime.exp', v1: 'frac32.u.map', tB: 'frac32.s.map.klineartime.exp', v2: 'frac32.u.map' },
  'osc/supersquare': { pitch: 'frac32.s.map.pitch' }, 'jho/filter/lp x2': { pitch: 'frac32.s.map.pitch', Fx2: 'bool32.tgl', reso: 'frac32.u.map.filterq' },
  'osc/supersaw': { pitch: 'frac32.s.map.pitch', detune: 'frac32.u.map' },
  'sel/sel fp 16': {
    b0: 'frac32.u.mapvsl', b1: 'frac32.u.mapvsl', b2: 'frac32.u.mapvsl', b3: 'frac32.u.mapvsl',
    b4: 'frac32.u.mapvsl', b5: 'frac32.u.mapvsl', b6: 'frac32.u.mapvsl', b7: 'frac32.u.mapvsl',
    b8: 'frac32.u.mapvsl', b9: 'frac32.u.mapvsl', b10: 'frac32.u.mapvsl', b11: 'frac32.u.mapvsl',
    b12: 'frac32.u.mapvsl', b13: 'frac32.u.mapvsl', b14: 'frac32.u.mapvsl', b15: 'frac32.u.mapvsl',
  },
  ...CUSTOM_PARAM_TYPES,
};

const OBJECT_UUIDS = {
  'midi/in/keyb mod': 'abcd509d15e7d13d5381203fd2b4d0ac6fe57bb3',
  'osc/brds/saw': 'ed06f020-7e68-4db6-836a-95a85e200cfb',
  'mix/mix 4': 'd464e7be146a755212e37afdb57a018c87b3f54',
  'filter/vcf': '2b0aad6aeb06cc86c5802d2f167e9f281d8c35e1',
  'env/adsr': 'd1dbcc5fa6f87b98a6a91c87fd44acee5e690bac',
  'gain/vca': 'a9f2dcd18043e2f47364e45cb8814f63c2a37c0d',
  'lfo/saw': 'ef2a162678b533c5e46c4e3c0decba17b1862d85',
  'audio/in stereo': '99848ad6d90a8e615e83b2e619cfc806f28e7281',
  'audio/out stereo': 'a1ca7a567f535acc21055669829101d3ee7f0189',
  'sel/sel fp 16': '3d0698411643c13e342d17c8750d68d01689c658',
  'osc/pwm': 'a6b40ff63f161d8bac8ea2eba5b0dbffcf49b472',
};

const COLUMNS = 4;
const COL_WIDTH = 150;
const ROW_HEIGHT = 96;
const MARGIN = 20;

const decimal = (value) => {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  const text = String(rounded);
  return text.includes('.') ? text : `${text}.0`;
};

// Tiempos por objeto: nombre del parametro en el .axo -> unidad del manifiesto.
const TIME_PARAMS = {
  'env/adsr': { a: 's', d: 's', r: 's' }, 'env/ad': { a: 's', d: 's' }, 'env/line 2': { tA: 's', tB: 's' },
  'ksoloti/env/adsr loop': { a: 's', d: 's', r: 's' },
  'timer/delayedpulsedurationm': { delay: 'ms', pulselength: 'ms' },
};
const secondsToSMap = (seconds) => -12 * Math.log2(32 / (440 * Math.max(seconds, 1e-6))) - 5;

const formatParam = (object, type, key, raw) => {
  const value = Number(raw);
  if (!Number.isFinite(value)) return { text: '0.0', clamped: false };
  const timeUnit = TIME_PARAMS[object]?.[key];
  if (timeUnit) {
    const seconds = timeUnit === 'ms' ? value / 1000 : value;
    const mapped = secondsToSMap(seconds);
    const bounded = Math.min(64, Math.max(-64, mapped));
    return { text: decimal(bounded), clamped: bounded !== mapped };
  }
  // Parametros enteros del .axo: el .axp los escribe sin decimales.
  if (type === 'int32' || type === 'bin12' || type === 'bool32.tgl') {
    return { text: String(Math.round(value)), clamped: false };
  }
  // spinner: el objeto lo cuenta en muestras a 48 kHz, el manifiesto en ms.
  if (type === 'spinner') {
    return { text: String(Math.round(value * 48)), clamped: false };
  }
  if (
    type === 'frac32.u.map' ||
    type === 'frac32.u.map.filterq' ||
    type === 'frac32.u.map.gain' ||
    type === 'frac32.u.mapvsl' ||
    type === 'frac32.s.map.ratio'
  ) {
    return { text: decimal(Math.min(63, Math.max(0, value * 63))), clamped: false };
  }
  return { text: decimal(value), clamped: false };
};

export function emitAxp(graph, warnings = [], { axpProfile = 'stock' } = {}) {
  const useCustom = axpProfile === 'abd_custom';
  const modules = graph.modules.map((mod) => {
    const custom = useCustom ? ABD_CUSTOM_AXO_PACK[mod.moduleId] : null;
    return custom ? { ...mod, exportStatus: 'portable', axoloti: custom } : mod;
  }).filter((mod) => mod.exportStatus !== 'desktop_only' && mod.axoloti);
  const byId = new Map(modules.map((mod) => [mod.instanceId, mod]));
  const lines = ['<patch-1.0 appVersion="1.1.0">'];

  modules.forEach((mod, index) => {
    const x = MARGIN + (index % COLUMNS) * COL_WIDTH;
    const y = MARGIN + Math.floor(index / COLUMNS) * ROW_HEIGHT;
    const types = PARAM_TYPES[mod.axoloti.object] ?? {};
    const params = [];
    for (const [key, target] of Object.entries(mod.axoloti.paramMap ?? {})) {
      const type = types[target];
      if (!type || !(key in mod.params)) continue;
      const { text, clamped } = formatParam(mod.axoloti.object, type, target, mod.params[key]);
      if (clamped) {
        warnings.push(`${mod.instanceId} (${mod.axoloti.object}): ${target} fuera del rango del tipo; limitado a ${text}`);
      }
      params.push(`         <${type} name="${escapeXml(target)}" value="${text}"/>`);
    }
    const uuid = mod.axoloti.uuid ?? OBJECT_UUIDS[mod.axoloti.object];
    const uuidAttr = uuid ? ` uuid="${escapeXml(uuid)}"` : '';
    lines.push(`   <obj type="${escapeXml(mod.axoloti.object)}"${uuidAttr} name="${escapeXml(mod.instanceId)}" x="${x}" y="${y}">`);
    if (params.length === 0) {
      lines.push('      <params/>');
    } else {
      lines.push('      <params>', ...params, '      </params>');
    }
    lines.push('      <attribs/>', '   </obj>');
  });

  const nets = new Map();
  for (const cable of graph.cables) {
    const source = byId.get(cable.from.instance);
    const dest = byId.get(cable.to.instance);
    if (!source || !dest) continue;
    const outlet = source.axoloti.portMap?.[cable.from.port];
    const inlet = dest.axoloti.portMap?.[cable.to.port];
    if (!outlet || !inlet) {
      warnings.push(`cable ${cable.id}: sin equivalente Axoloti (${cable.from.port} -> ${cable.to.port}); se omite`);
      continue;
    }
    const key = `${source.instanceId}:${outlet}`;
    if (!nets.has(key)) nets.set(key, { obj: source.instanceId, outlet, dests: [] });
    nets.get(key).dests.push({ obj: dest.instanceId, inlet });
  }

  lines.push('   <nets>');
  for (const net of nets.values()) {
    lines.push('      <net>');
    lines.push(`         <source obj="${escapeXml(net.obj)}" outlet="${escapeXml(net.outlet)}"/>`);
    for (const dest of net.dests) {
      lines.push(`         <dest obj="${escapeXml(dest.obj)}" inlet="${escapeXml(dest.inlet)}"/>`);
    }
    lines.push('      </net>');
  }
  lines.push(
    '   </nets>',
    '   <settings>',
    '      <subpatchmode>no</subpatchmode>',
    '   </settings>',
    '   <notes></notes>',
    '   <windowPos>',
    '      <x>100</x>',
    '      <y>100</y>',
    '      <width>900</width>',
    '      <height>640</height>',
    '   </windowPos>',
    '</patch-1.0>',
    '',
  );
  return lines.join('\n');
}
