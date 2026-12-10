/** Emisor de patches .axp para Ksoloti 1.1.0 (logica pura sin dependencias Node). */
import { ABD_CUSTOM_AXO_PACK } from './abdCustomPack.gen.mjs';
import { COLUMNS, COL_WIDTH, MARGIN, OBJECT_UUIDS, PARAM_TYPES, RAW_SPINNER_PARAMS, ROW_HEIGHT, TIME_PARAMS } from './emitAxpTables.mjs';

export { ABD_CUSTOM_AXO_PACK };

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&apos;');

const decimal = (value) => {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  const text = String(rounded);
  return text.includes('.') ? text : `${text}.0`;
};

const secondsToSMap = (seconds) => -12 * Math.log2(32 / (440 * Math.max(seconds, 1e-6))) - 5;

// Tipos normalizados 0..1 que el .axp escribe escalados a 63.
const SCALED_TYPES = new Set([
  'frac32.u.map',
  'frac32.u.map.filterq',
  'frac32.u.map.gain',
  'frac32.u.mapvsl',
  'frac32.s.map.ratio',
]);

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
  if (type === 'int32' || type === 'int32.hradio' || type === 'bin12' || type === 'bool32.tgl') {
    return { text: String(Math.round(value)), clamped: false };
  }
  // spinner: el objeto lo cuenta en muestras a 48 kHz, el manifiesto en ms.
  if (type === 'spinner') {
    const raw = RAW_SPINNER_PARAMS[object]?.includes(key) === true;
    return { text: String(Math.round(raw ? value : value * 48)), clamped: false };
  }
  // frac32.u.map.freq: Ksoloti mide 0..64 como 0..Nyquist (FreqHz = 24000 * v / 64),
  // asi que un ciclo por muestra son 128 unidades; con el x63 general el objeto
  // osc/sine lin sonaba a la mitad de la frecuencia pedida.
  if (type === 'frac32.u.map.freq') {
    const units = Math.min(64, Math.max(0, value * 128));
    return { text: decimal(units), clamped: false };
  }
  if (SCALED_TYPES.has(type)) {
    return { text: decimal(Math.min(63, Math.max(0, value * 63))), clamped: false };
  }
  // Bipolar normalizado (-1..1): el .axp lo escribe en la escala -63..63.
  if (type === 'frac32.s.map') {
    return { text: decimal(Math.min(63, Math.max(-63, value * 63))), clamped: false };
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
    if (mod.axoloti.object === 'wave/play fn stereo' && mod.sampleName) {
      lines.push('      <attribs>', `         <file name="fn" fileName="${escapeXml(mod.sampleName)}"/>`, '      </attribs>', '   </obj>');
    } else {
      lines.push('      <attribs/>', '   </obj>');
    }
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
