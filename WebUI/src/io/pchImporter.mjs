import { serializeAbdmod } from './patchSerializer.mjs';
import { NM_MODULES } from './pchTables.mjs';
import { wireCables } from './pchCables.mjs';
import { cableLosses } from './pchLosses.mjs';
import { splitOmitted } from './pchInfoPins.mjs';
import { extractPchControls, keyQuantToQuantizer } from './pchControls.mjs';

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return catalogSpecs;
  const map = new Map();
  const list = Array.isArray(catalogSpecs) ? catalogSpecs : Object.values(catalogSpecs ?? {});
  for (const s of list) if (s?.id) map.set(s.id, s);
  return map;
};

// [CableDump] guarda 7 enteros por cable: color, modulo/conector/tipo A y modulo/conector/tipo B,
// con tipo 0 = entrada y 1 = salida (formato de PchFileIO de Animatek NME). El area del bloque
// puede venir en una linea propia o pegada delante del primer cable.
export function parsePchText(pchText) {
  // El .pch puede traer CRLF o CR suelto (hay ficheros con "\r\r" entre lineas): normaliza ambos.
  const lines = String(pchText ?? '').replace(/\r\n?/g, '\n').split('\n');
  const modules = [];
  const cables = [];
  const paramsByKey = new Map();
  const namesByKey = new Map();
  let version = '';
  let sec = '';
  let area = '';
  let firstInSec = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      if (line.startsWith('[/')) { sec = ''; area = ''; firstInSec = false; continue; }
      sec = line;
      area = '';
      firstInSec = true;
      continue;
    }
    if (sec === '[Header]') {
      if (line.startsWith('Version=')) version = line.slice(8).trim();
      continue;
    }
    if (sec === '[NameDump]') {
      if (firstInSec) { area = line.split(/\s+/)[0]; firstInSec = false; if (!/^\d+\s+\S/.test(line)) continue; }
      const m = line.match(/^(\d+)\s+(.+)$/);
      if (m) namesByKey.set(`${area}:${m[1]}`, m[2].trim());
      continue;
    }
    const nums = line.split(/\s+/).map(Number);
    if (nums.some((n) => !Number.isFinite(n))) { firstInSec = false; continue; }
    const first = firstInSec;
    firstInSec = false;
    if (sec === '[ModuleDump]') {
      let i = 0;
      if (first) { area = String(nums[0]); i = 1; }
      while (i + 3 < nums.length) {
        modules.push({ area, index: nums[i], typeId: nums[i + 1], x: nums[i + 2], y: nums[i + 3] });
        i += 4;
      }
      continue;
    }
    if (sec === '[CableDump]') {
      let i = 0;
      if (first && (nums.length === 1 || nums.length === 8)) { area = String(nums[0]); i = 1; }
      while (i + 6 < nums.length) {
        cables.push({
          area,
          srcMod: nums[i + 1], srcPin: nums[i + 2], srcType: nums[i + 3],
          dstMod: nums[i + 4], dstPin: nums[i + 5], dstType: nums[i + 6],
        });
        i += 7;
      }
      continue;
    }
    if (sec === '[ParameterDump]') {
      let i = 0;
      if (first) { area = String(nums[0]); i = 1; }
      if (i + 2 < nums.length) {
        paramsByKey.set(`${area}:${nums[i]}`, nums.slice(i + 3, i + 3 + nums[i + 2]));
      }
      continue;
    }
  }
  return { version, modules, cables, paramsByKey, namesByKey };
}

const portAt = (def, dir, pin) => {
  const main = def?.[dir]?.[pin];
  if (main) return { part: 0, port: main };
  const extra = def?.split?.[dir]?.[pin];
  if (extra) return { part: 1, port: extra };
  return null;
};

export function importPchToAbdmod(pchText, catalogSpecs, { name = 'Nord Modular Import' } = {}) {
  const catalog = asCatalog(catalogSpecs);
  const parsed = parsePchText(pchText);
  if (!parsed.modules.length) {
    // Los .pch del editor Nord Modular 2.x (4.033 en el archivo) no son dumps del G1: su ModuleDump
    // no da modulos y antes se confundian con un patch vacio. Si un 2.x trae modulos legibles se
    // importa igual, como cualquier 3.x.
    if (String(parsed.version ?? '').startsWith('Nord Modular patch 2.')) {
      throw new Error(`Archivo .pch de formato antiguo no soportado (${parsed.version}): el importador solo lee Nord Modular G1 patch 3.x, reexporta el parche desde el G1 (Factory/Export)`);
    }
    throw new Error('Archivo .pch sin modulos en [ModuleDump]');
  }

  const keyToInstance = new Map();
  const originModules = new Map(); // instanceId -> moduleId original, incluido vca desdoblado
  const rackModules = [];
  const unsupportedObjects = [];
  const warnings = [];
  const internal = [];
  const counters = {};

  for (const mod of parsed.modules) {
    const key = `${mod.area}:${mod.index}`;
    const def = NM_MODULES[mod.typeId];
    const spec = def ? catalog.get(def.moduleId) : null;
    const splitSpec = def?.split ? catalog.get(def.split.moduleId) : null;
    if (!def || !spec || (def.split && !splitSpec)) {
      const userLabel = parsed.namesByKey.get(key) || `type_${mod.typeId}`;
      unsupportedObjects.push({ type: `${userLabel} (#${mod.typeId})`, typeId: mod.typeId });
      continue;
    }
    const parts = splitSpec ? [spec, splitSpec] : [spec];
    const instanceIds = parts.map((p) => {
      counters[p.id] = (counters[p.id] || 0) + 1;
      return `${p.id}_${counters[p.id]}`;
    });
    const rawVals = parsed.paramsByKey.get(key) || [];
    parts.forEach((part, idx) => {
      const params = {};
      for (const [pId, pDef] of Object.entries(part.params ?? {})) params[pId] = pDef.default;
      if (idx === 0) {
        const rules = def.params || [];
        for (let i = 0; i < Math.min(rawVals.length, rules.length); i++) {
          const rule = rules[i];
          if (!rule) continue;
          const [pId, fn] = rule;
          const pDef = part.params?.[pId];
          if (pDef) params[pId] = Math.max(pDef.min, Math.min(pDef.max, Number(fn(rawVals[i]).toFixed(4))));
        }
        if (mod.typeId === 98 && idx === 0) Object.assign(params, keyQuantToQuantizer(rawVals)); // KeyQuant 12 notas -> quantizer
      }
      rackModules.push({ instanceId: instanceIds[idx], moduleId: part.id, skin: part.metadata.defaultSkin, params });
    });
    keyToInstance.set(key, { def, instances: instanceIds });
    originModules.set(instanceIds[0], def.moduleId); if (instanceIds[1]) originModules.set(instanceIds[1], def.moduleId);
    if (def.split?.internal) {
      const [fromPort, toPort] = def.split.internal;
      internal.push({
        id: `pch_x_${internal.length + 1}`,
        from: { instance: instanceIds[0], port: fromPort },
        to: { instance: instanceIds[1], port: toPort },
        normalled: false,
      });
    }
  }

  const endpoint = (end, dir) => {
    const hit = keyToInstance.get(`${end.area}:${end.mod}`); if (!hit) return null;
    if (dir === 'in' && Number(end.pin) === 1 && hit.def?.moduleId === 'edrum_kick') return { instance: hit.instances[0], port: 'amp' }; // PercOsc pin1 -> VCA automatico
    const found = portAt(hit.def, dir, end.pin);
    if (!found) return null;
    return { instance: hit.instances[found.part], port: found.port };
  };

  const rows = parsed.cables.filter((c) => keyToInstance.has(`${c.area}:${c.srcMod}`) && keyToInstance.has(`${c.area}:${c.dstMod}`));
  const existingInstanceIds = [...originModules.keys()];
  const wired = wireCables(rows, endpoint, { originOfInstance: (instanceId) => originModules.get(instanceId) ?? null, existingInstanceIds });
  const split = splitOmitted(wired.omitted, (area, mod) => keyToInstance.get(`${area}:${mod}`)?.def ?? null);
  warnings.push(...split.warnings);
  const { cablesToUnsupported, lostCablesByTypeId } = cableLosses({
    modules: parsed.modules, cables: parsed.cables, links: keyToInstance, omitted: split.lost,
  });
  const externos = new Set(wired.cables.map((c) => `${c.to.instance}.${c.to.port}`));
  const internos = internal.filter((c) => !externos.has(`${c.to.instance}.${c.to.port}`));
  const rackCables = [...internos, ...wired.cables];
  const cIdx = wired.cables.length;
  const omittedCables = wired.omitted.length;

  const controls = extractPchControls(pchText, keyToInstance, parsed.paramsByKey);
  const surfaces = { ...(controls.midiLearn ? { midiLearn: controls.midiLearn } : {}), ...(controls.deck ? { deck: controls.deck } : {}) };
  const patch = serializeAbdmod({
    metadata: { name, notes: `Importado desde Nord Modular G1 (.pch) — ${rackModules.length} modulos mapeados, ${unsupportedObjects.length} omitidos.` },
    modules: [...rackModules, ...(wired.auxiliaryModules ?? [])], cables: rackCables, macros: controls.macros,
    surfaces: Object.keys(surfaces).length ? surfaces : null,
  });
  return {
    patch, mappedCount: rackModules.length + (wired.auxiliaryModules?.length ?? 0), cableCount: cIdx, internalCables: internos.length, auxiliaryModules: wired.auxiliaryModules?.length ?? 0,
    omittedCables, lostCables: split.lost.length, cablesToUnsupported, lostCablesByTypeId,
    unsupportedObjects, warnings, infoPinLabels: split.info,
  };
}
