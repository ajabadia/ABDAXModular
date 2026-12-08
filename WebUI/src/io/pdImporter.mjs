import { serializeAbdmod } from './patchSerializer.mjs';
import { PD_ALIASES, PD_NON_MODULE, PD_PORTS, pdNameForModule, pdPortIndex, verifyPdTables } from './pdTables.mjs';
import { buildCables, pdBusOf, pdPlacement } from './pdRouting.mjs';
import { parsePdText } from './pdParse.mjs';

export { PD_ALIASES, PD_PORTS, parsePdText, pdNameForModule, pdPortIndex, verifyPdTables };

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

// Una linea de delay Pd es un escritor con uno o varios taps lectores: ningun objeto suelto
// es un delay. `delwrite~` sin nombre es el marcador de tape_delay; con nombre es nativo.
const NATIVE_DELAY = new Set(['delwrite~', 'delread~', 'vd~', 'delread4~']);
const isNativeDelay = (obj) => NATIVE_DELAY.has(obj.type)
  && !(obj.type === 'delwrite~' && (obj.args ?? []).length === 0);

const clampParam = (spec, key, val) => {
  const def = spec?.params?.[key];
  if (!def || !Number.isFinite(val)) return undefined;
  return Math.min(def.max, Math.max(def.min, val));
};

function extractPdParams(obj, spec) {
  const args = (obj.args ?? []).map(Number).filter(Number.isFinite);
  if (args.length === 0) return {};
  const out = {};
  const set = (k, v) => { const c = clampParam(spec, k, v); if (c !== undefined) out[k] = c; };
  if (spec.id === 'vco' && args[0] > 0) {
    const semi = 12 * Math.log2(args[0] / 261.625565);
    const coarse = Math.max(-24, Math.min(24, Math.round(semi)));
    set('coarse', coarse);
    set('fine', Math.round((semi - coarse) * 100));
  } else if (spec.id === 'vcf') {
    if (args[0] > 0) set('cutoff', args[0]);
    if (args[1] > 0) set('resonance', Math.min(1, args[1] / 10));
    if (obj.type === 'hip~') set('mode', 2);
    if (obj.type === 'bp~') set('mode', 1);
  } else if (spec.id === 'vca') {
    set('gain', args[0]);
  } else if (spec.id === 'const_cv') {
    set('value', args[0]);
  } else if (spec.id === 'clock_sync' && args[0] > 0) {
    set('bpm', 60000 / args[0]);
  }
  return out;
}

export function importPdToAbdmod(pdText, catalogSpecs) {
  const parsed = parsePdText(pdText);
  const specs = asCatalog(catalogSpecs);
  const byId = new Map(specs.map((s) => [s.id, s]));
  const byPdObj = new Map();
  for (const s of specs) {
    const pdName = s?.export?.puredata?.object?.split(' ')[0];
    if (pdName && !byPdObj.has(pdName)) byPdObj.set(pdName, s);
  }

  const byPdIdx = new Map();
  const used = new Set();
  const modules = [];
  const unsupportedObjects = [];
  const ignoredObjects = [];
  const warnings = [];
  const reject = (type) => {
    unsupportedObjects.push({ name: type, type });
    warnings.push(`objeto Pd no soportado: ${type}`);
  };

  for (const obj of parsed.objects) {
    // s~ / r~ / throw~ / catch~ / s / r son puentes de bus, no modulos del rack.
    if (pdBusOf(obj)) continue;
    if (isNativeDelay(obj)) { reject(obj.type); continue; }
    const spec = byId.get(PD_ALIASES[obj.type]) || byPdObj.get(obj.type);
    if (!spec) {
      // GUI, atomos y directivas sin modulo: no son huecos reales de mapeo.
      if (PD_NON_MODULE.has(obj.type)) {
        ignoredObjects.push({ type: obj.type });
        continue;
      }
      reject(obj.type);
      continue;
    }
    let n = 1;
    let instanceId = `${spec.id}_${n}`;
    while (used.has(instanceId)) { n++; instanceId = `${spec.id}_${n}`; }
    used.add(instanceId);
    byPdIdx.set(obj.index, { instanceId, spec, obj });
    modules.push({ instanceId, moduleId: spec.id, ...pdPlacement(obj), params: extractPdParams(obj, spec) });
  }

  const routed = buildCables({ parsed, byPdIdx });
  // Los mixers automaticos no cuentan como objetos Pd mapeados.
  const mappedCount = modules.length;
  modules.push(...routed.auxiliaryModules);
  warnings.push(...routed.warnings);

  const patch = serializeAbdmod({
    metadata: { name: 'Imported Pure Data Patch', notes: parsed.notes },
    engine: { polyphonyVoices: 1 },
    modules,
    cables: routed.cables,
  });
  return { patch, mappedCount, unsupportedObjects, ignoredObjects, warnings, parsed };
}
