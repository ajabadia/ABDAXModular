// Importador puro de patches Ksoloti/Axoloti (.axp/.axs) y metadatos .axo.
// Sin DOM ni dependencias: funciona en navegador y en scripts node:*.
import { serializeAbdmod } from './patchSerializer.mjs';
import { ABD_CUSTOM_AXO_PACK } from './abdCustomPack.gen.mjs';

const decodeXml = (value) => String(value ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const attrs = (text) => {
  const out = {};
  for (const match of String(text).matchAll(/([A-Za-z_:][\w:.-]*)="([^"]*)"/g)) out[match[1]] = decodeXml(match[2]);
  return out;
};

const block = (xml, tag) => {
  const match = String(xml).match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1] : '';
};

const childObjects = (xml) => [...String(xml).matchAll(/<([A-Za-z0-9_.:-]+)\b([^>]*)\/?>/g)]
  .map((match) => ({ tag: match[1], ...attrs(match[2]) }));

const parseParams = (xml) => {
  const params = {}, types = {};
  for (const child of childObjects(block(xml, 'params'))) {
    if (child.name === undefined) continue;
    const numeric = Number(child.value);
    params[child.name] = child.value !== undefined && Number.isFinite(numeric) ? numeric : child.value;
    types[child.name] = child.tag; // el tag XML es el tipo (frac32.u.map.gain, spinner, int32...)
  }
  return { params, types };
};
export function parseAxpXml(xmlText) {
  const xml = String(xmlText ?? '');
  const objects = [...xml.matchAll(/<obj\b([^>]*)>([\s\S]*?)<\/obj>/gi)].map((match) => {
    const attr = attrs(match[1]), { params, types } = parseParams(match[2]);
    return { id: attr.id ?? attr.name ?? '', name: attr.name ?? attr.id ?? '', type: attr.type ?? '',
      x: Number(attr.x ?? 0) || 0, y: Number(attr.y ?? 0) || 0, params, paramTypes: types,
      attribs: childObjects(block(match[2], 'attribs')) };
  });
  const nets = [...xml.matchAll(/<net\b[^>]*>([\s\S]*?)<\/net>/gi)].map((match) => {
    const src = attrs(match[1].match(/<source\b([^>]*)\/?>/i)?.[1] ?? '');
    const dests = [...match[1].matchAll(/<dest\b([^>]*)\/?>/gi)].map((dest) => attrs(dest[1]));
    return { source: { obj: src.obj ?? '', outlet: src.outlet ?? '' },
      dests: dests.map((dest) => ({ obj: dest.obj ?? '', inlet: dest.inlet ?? '' })) };
  });
  const settings = {};
  for (const child of childObjects(block(xml, 'settings'))) settings[child.tag] = child;
  return { objects, nets, notes: decodeXml(block(xml, 'notes')).trim(), settings };
}

const asCatalog = (catalogSpecs) => (catalogSpecs instanceof Map ? [...catalogSpecs.values()]
  : Array.isArray(catalogSpecs) ? catalogSpecs : Object.values(catalogSpecs ?? {}));

const safeId = (raw, index, used) => {
  const base = String(raw || `obj_${index + 1}`).replace(/[^A-Za-z0-9_.-]+/g, '_') || `obj_${index + 1}`;
  let id = base;
  for (let suffix = 2; used.has(id); suffix++) id = `${base}_${suffix}`;
  used.add(id);
  return id;
};

const AXP_ALIASES = {
  'midi/in/keyb': 'midi_cv', 'midi/in/keyb zone': 'midi_cv', 'audio/in left': 'audio_in', 'audio/in right': 'audio_in',
  'audio/out left': 'audio_out', 'audio/out right': 'audio_out', 'lfo/sine': 'lfo', 'lfo/square': 'lfo', 'lfo/saw': 'lfo', 'lfo/tri': 'lfo',
  'mix/mix 1': 'mixer', 'mix/mix 2': 'mixer', 'mix/mix 3': 'mixer', 'mix/mix 4 g': 'mixer', 'mix/mix 8': 'mixer',
  'fx/chorus': 'chorus', 'fx/flanger': 'chorus', 'env/adsr m': 'adsr', 'env/ad': 'adsr', 'env/d': 'adsr', 'env/hd': 'adsr',
  'osc/saw': 'vco', 'osc/sine': 'vco', 'osc/square': 'vco', 'osc/tri': 'vco', 'osc/pwm': 'vco', 'osc/brds/csaw': 'vco',
  'osc/brds/triangle': 'vco', 'osc/brds/square': 'vco', 'osc/brds/wavetable': 'wavetable_osc',
  'filter/lp m': 'vcf', 'filter/vcf3': 'vcf', 'filter/lp': 'vcf', 'filter/hp m': 'vcf', 'filter/bp m': 'vcf', 'filter/svf': 'svf_moffatt_12db',
  'delay/echo': 'bbd_delay_mn3207', 'delay/echo fdbk': 'bbd_delay_mn3207', 'dist/hard': 'analog_overdrive', 'dist/tanh': 'analog_overdrive',
  'math/+': 'math_ops', 'math/-': 'math_ops', 'math/gain': 'attenuverter', 'noise/pink': 'noise_sh', 'noise/gaussian': 'noise_sh',
};
// Varios manifiestos comparten tipo .axo: el XML no los distingue, se elige el nativo portable.
const AXP_CANONICAL = { 'osc/brds/saw': 'vco' };
const PORT_FALLBACK = {
  in: { pitch: 'v_oct', note: 'v_oct', freq: 'cutoff_cv', frequency: 'cutoff_cv', reso: 'res_cv', in1: 'in_1', in2: 'in_2', in3: 'in_3', in4: 'in_4', i1: 'in_1', i2: 'in_2', i3: 'in_3', i4: 'in_4', left: 'in_l', right: 'in_r', a: 'cv', v: 'in', trig: 'trigger', rst: 'reset' },
  out: { wave: 'out', o: 'out', out: 'out', result: 'out', mix: 'out', env: 'env_out', gate2: 'gate', note: 'v_oct', velocity: 'vel', left: 'out_l', right: 'out_r' },
};
// Cada modulo puede declarar el objeto stock y/o su variante abdsynths/* del pack custom.
const axoVariants = (spec) => [spec?.export?.axoloti, ABD_CUSTOM_AXO_PACK?.[spec?.id]]
  .filter((axo, index, list) => axo?.object && list.findIndex((item) => item?.object === axo.object) === index);
const resolveAxpPort = (entry, dir, axoPort) => {
  const exact = Object.entries(entry.axo?.portMap ?? {}).find(([, axo]) => axo === axoPort)?.[0];
  if (exact) return exact; // el .axp guarda el nombre del puerto .axo, no el del manifiesto
  const cand = PORT_FALLBACK[dir]?.[axoPort] || axoPort;
  return (entry.spec.ports ?? []).find((p) => p.direction === dir && p.id === cand)?.id;
};

// Deshace la escala con la que emitAxp escribe cada tipo XML, usando las unidades del manifiesto.
const SCALED_PARAM_TYPES = new Set(['frac32.u.map', 'frac32.u.map.filterq', 'frac32.u.map.gain', 'frac32.s.map.ratio']);
const invertParam = (tag, value, definition) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return value;
  const units = definition?.units;
  if ((units === 's' || units === 'ms') && String(tag).startsWith('frac32.s.map')) {
    const seconds = 32 / (440 * 2 ** (-(value + 5) / 12));
    return Number((units === 'ms' ? seconds * 1000 : seconds).toFixed(4));
  }
  if (tag === 'spinner') return value / 48;
  if (SCALED_PARAM_TYPES.has(tag)) return Number((value / 63).toFixed(4));
  return value;
};

export function importAxpToAbdmod(xmlText, catalogSpecs) {
  const parsed = parseAxpXml(xmlText);
  const specs = asCatalog(catalogSpecs);
  const byObject = new Map();
  const byId = new Map();
  for (const spec of specs) {
    if (spec?.id) byId.set(spec.id, spec);
    for (const axo of axoVariants(spec)) {
      if (!byObject.has(axo.object)) byObject.set(axo.object, []);
      byObject.get(axo.object).push({ spec, axo });
    }
  }
  const entryOf = (type) => {
    const list = byObject.get(type) ?? [], alias = byId.get(AXP_ALIASES[type]);
    return list.find((entry) => entry.spec.id === AXP_CANONICAL[type]) ?? list.find((entry) => entry.spec.export?.profile !== 'desktop_only')
      ?? list[0] ?? (alias ? { spec: alias, axo: alias.export?.axoloti ?? ABD_CUSTOM_AXO_PACK?.[alias.id] ?? null } : null);
  };

  const used = new Set(); // el orden del documento es el que emitAxp escribio
  const byName = new Map();
  const modules = [];
  const unsupportedObjects = [];
  const warnings = [];
  for (const [index, object] of parsed.objects.entries()) {
    const entry = entryOf(object.type);
    if (!entry) {
      unsupportedObjects.push({ name: object.name, type: object.type });
      warnings.push(`objeto no soportado: ${object.type} (${object.name})`);
      continue;
    }
    const { spec, axo } = entry;
    const instanceId = safeId(object.name || object.id, index, used);
    byName.set(object.name, { instanceId, axo, object });
    byName.set(object.id, { instanceId, axo, object });
    const params = {};
    for (const [paramId, axoName] of Object.entries(axo?.paramMap ?? {})) {
      if (!Object.hasOwn(object.params, axoName)) continue;
      params[paramId] = invertParam(object.paramTypes?.[axoName], object.params[axoName], spec.params?.[paramId]);
    }
    modules.push({
      instanceId,
      moduleId: spec.id,
      row: Math.max(0, Math.floor(object.y / 96)),
      hpPos: Math.max(0, Math.round(object.x / 20)),
      params,
    });
  }

  const cables = [];
  for (const net of parsed.nets) {
    const source = byName.get(net.source.obj);
    if (!source) continue;
    const fromPort = resolveAxpPort(source, 'out', net.source.outlet);
    for (const dest of net.dests) {
      const target = byName.get(dest.obj);
      if (!target) continue;
      const toPort = resolveAxpPort(target, 'in', dest.inlet);
      if (!fromPort || !toPort) {
        warnings.push(`cable sin puerto equivalente: ${net.source.obj}.${net.source.outlet} -> ${dest.obj}.${dest.inlet}`);
        continue;
      }
      cables.push({
        id: `c${String(cables.length + 1).padStart(2, '0')}`,
        from: { instance: source.instanceId, port: fromPort },
        to: { instance: target.instanceId, port: toPort },
      });
    }
  }

  const midi = modules.find((module) => module.moduleId === 'midi_cv');
  const voices = Number(midi?.params?.voices);
  const patch = serializeAbdmod({
    metadata: { name: 'Imported Ksoloti Patch', notes: parsed.notes },
    engine: { polyphonyVoices: Number.isFinite(voices) ? Math.min(16, Math.max(1, voices)) : 1 },
    modules,
    cables,
  });
  return { patch, mappedCount: modules.length, unsupportedObjects, warnings, parsed };
}

export function parseAxoMetadata(xmlText) {
  const xml = String(xmlText ?? '');
  const opening = xml.match(/<obj\.([A-Za-z0-9_.]+)\b([^>]*)>/i);
  if (!opening) return null;
  const attr = attrs(opening[2]);
  const portList = (tag) => childObjects(block(xml, tag)).filter((entry) => entry.name !== undefined)
    .map((entry) => ({ name: entry.name, type: entry.tag, description: entry.description ?? '' }));
  return {
    id: attr.id ?? '',
    kind: opening[1],
    inlets: portList('inlets'),
    outlets: portList('outlets'),
    params: portList('params'),
    attribs: childObjects(block(xml, 'attribs')),
  };
}
