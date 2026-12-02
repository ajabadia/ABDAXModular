/**
 * Emisor de patches .axp para Ksoloti 1.1.0.
 * Formato verificado en axoloti-factory/patches (appVersion 1.0.8..1.1.0):
 * los cables son <source obj=".." outlet=".."/> y <dest obj=".." inlet=".."/>.
 * El tipo del objeto es su ruta en la libreria (osc/brds/saw), no el nombre del
 * fichero; los parametros se escriben como <tipo name=".." value=".."/>.
 */
const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Tipo XML de cada parametro, leido de los .axo de la libreria factory. */
const PARAM_TYPES = {
  'osc/brds/saw': { pitch: 'frac32.s.map.pitch' },
  'env/adsr': {
    a: 'frac32.s.map.klineartime.exp2',
    d: 'frac32.s.map',
    s: 'frac32.u.map',
    r: 'frac32.s.map',
  },
  'mix/mix 4': { gain1: 'frac32.u.map', gain2: 'frac32.u.map', gain3: 'frac32.u.map', gain4: 'frac32.u.map' },
  'lfo/saw': { pitch: 'frac32.s.map.lfopitch' },
};

const COLUMNS = 4;
const COL_WIDTH = 150;
const ROW_HEIGHT = 96;
const MARGIN = 20;

/** Estilo decimal de Ksoloti (63.0, -12.0) sin perder resolucion en valores finos. */
const decimal = (value) => {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  const text = String(rounded);
  return text.includes('.') ? text : `${text}.0`;
};

/** Parametros de tiempo: se guardan en la escala s.map del tipo, no en segundos. */
const TIME_PARAMS = { 'env/adsr': ['a', 'd', 'r'] };

/**
 * Inversa exacta de axoloti.realunits.LinearTimeExp, la conversion que usa el
 * patcher de Ksoloti para frac32.s.map.klineartime.exp2 y
 * frac32.s.map.kdecaytime.exp (env/adsr: a, d, r):
 *   ToReal   hz = 440 * 2^((-v + 64 - 69) / 12) / 32 ; t = 1 / hz
 *   FromReal v  = -12 * log2(32 / (440 * t)) - 5
 * Rango util del tipo: -64 = 2,4 ms .. 64 = 3,9 s. Fuera de ahi se satura.
 */
const secondsToSMap = (seconds) => -12 * Math.log2(32 / (440 * Math.max(seconds, 1e-6))) - 5;

/** Devuelve el texto decimal del valor y si hubo que saturarlo al rango del tipo. */
const formatParam = (object, type, key, raw) => {
  const value = Number(raw);
  if (!Number.isFinite(value)) return { text: '0.0', clamped: false };
  if (TIME_PARAMS[object]?.includes(key)) {
    const mapped = secondsToSMap(value);
    const bounded = Math.min(64, Math.max(-64, mapped));
    return { text: decimal(bounded), clamped: bounded !== mapped };
  }
  if (type === 'frac32.u.map') {
    return { text: decimal(Math.min(63, Math.max(0, value * 63))), clamped: false };
  }
  return { text: decimal(value), clamped: false };
};

export function emitAxp(graph, warnings = []) {
  const modules = graph.modules.filter((mod) => mod.exportStatus !== 'desktop_only' && mod.axoloti);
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
    lines.push(`   <obj type="${escapeXml(mod.axoloti.object)}" name="${escapeXml(mod.instanceId)}" x="${x}" y="${y}">`);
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
  lines.push('   </nets>', '</patch-1.0>', '');
  return lines.join('\n');
}
