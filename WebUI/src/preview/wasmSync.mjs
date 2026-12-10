import { getModuleEnumId, getParamEnumId, getParamNameFromEnum, getTextParamEnumId } from './wasmSyncTables.mjs';
export { MODULE_ID_TO_ENUM, PARAM_KEY_TO_ID, TEXT_PARAM_KEY_TO_ID, getModuleEnumId, getParamEnumId, getParamNameFromEnum, getTextParamEnumId } from './wasmSyncTables.mjs';
import { cableIssue } from '../io/cableValidate.mjs';

export function getPortLocalIndex(spec, portId, direction) {
  if (!spec || !Array.isArray(spec.ports)) return -1;
  let idx = 0;
  for (const p of spec.ports) {
    if (p.direction !== direction) continue;
    if (p.id === portId) return idx;
    idx += 1;
  }
  return -1;
}

export function createInstanceKeyRegistry() {
  const keys = new Map();
  const reverse = new Map();
  let nextKey = 1;
  return {
    get(instanceId) { return keys.get(instanceId) ?? 0; },
    findByKey(instanceKey) { return reverse.get(instanceKey) ?? ''; },
    getOrAssign(instanceId) {
      if (!instanceId) return 0;
      const existing = keys.get(instanceId);
      if (existing) return existing;
      const assigned = nextKey++;
      keys.set(instanceId, assigned);
      reverse.set(assigned, instanceId);
      return assigned;
    },
    size() { return keys.size; },
  };
}

export function buildSyncGraphPayload({
  modules = [],
  cables = [],
  specsById,
  keyRegistry = createInstanceKeyRegistry(),
  includeNormalled = true,
  macroMap = {},
  getNorm01 = null,
  routing = null,
}) {
  const nodes = [];
  // Cables descartados con su motivo: un puerto inventado no debe desaparecer sin aviso.
  const warnings = [];
  const moduleByInstance = new Map();
  const unknown = new Set();
  let audioInKey = 0;
  let audioOutKey = 0;

  for (const inst of modules) {
    const moduleIdEnum = getModuleEnumId(inst.moduleId);
    if (moduleIdEnum < 0) { unknown.add(inst.instanceId); continue; }
    const instanceKey = keyRegistry.getOrAssign(inst.instanceId);
    if (!instanceKey) continue;
    nodes.push({ instanceKey, instanceId: inst.instanceId, moduleIdEnum, bypassed: Boolean(inst.bypassed) });
    moduleByInstance.set(inst.instanceId, inst);
    if (!audioInKey && inst.moduleId === 'audio_in') audioInKey = instanceKey;
    if (!audioOutKey && (inst.moduleId === 'audio_out' || inst.moduleId === 'audio_out_8')) audioOutKey = instanceKey;
  }

  // Resuelve un cable a indices del motor; null si una instancia o un puerto no existen.
  const resolved = (c) => {
    const from = moduleByInstance.get(c?.from?.instance); const to = moduleByInstance.get(c?.to?.instance);
    if (!from || !to) return null;
    const fromKey = keyRegistry.get(from.instanceId); const toKey = keyRegistry.get(to.instanceId);
    const fromPort = getPortLocalIndex(specsById?.get(from.moduleId), c.from.port, 'out');
    const toPort = getPortLocalIndex(specsById?.get(to.moduleId), c.to.port, 'in');
    return fromKey > 0 && toKey > 0 && fromPort >= 0 && toPort >= 0 ? { fromKey, fromPort, toKey, toPort } : null;
  };

  // Mismo criterio que el resto de la app (`cableIssue`), con un codigo estable por aviso y
  // distinguiendo un modulo fuera del motor de una instancia fuera del rack.
  const issueOf = (c) => {
    if (unknown.has(c?.from?.instance) || unknown.has(c?.to?.instance)) return 'modulo_sin_equivalente';
    const reason = cableIssue(c, moduleByInstance, specsById);
    if (!reason) return null;
    if (reason.startsWith('modulo fuera')) return 'fuera_del_rack';
    return reason.includes('puerto') ? 'puerto_no_resoluble' : 'cable_incompleto';
  };
  const warn = (code, c) => warnings.push({ code, cable: { from: { ...c?.from }, to: { ...c?.to } } });

  const manualTargets = new Set();
  // Un cable manual que no resuelve no puede silenciar el normalled que ocupa ese destino.
  for (const c of cables) if (!c?.normalled && !issueOf(c)) manualTargets.add(`${c.to.instance}.${c.to.port}`);

  const wires = [];
  const seen = new Set();
  for (const c of cables) {
    const isNormalled = Boolean(c?.normalled);
    if (isNormalled && !includeNormalled) continue;
    const code = issueOf(c);
    if (code) { warn(code, c); continue; }
    // `cableIssue` ya valido instancias y puertos: los indices del motor existen.
    const ends = resolved(c);
    const key = `${ends.fromKey}.${ends.fromPort}>${ends.toKey}.${ends.toPort}`;
    // Dos cables al mismo puerto del motor no suman dos veces: se conserva el primero.
    if (seen.has(key)) { warn('cable_duplicado', c); continue; }
    seen.add(key);
    if (isNormalled && manualTargets.has(`${c.to.instance}.${c.to.port}`)) continue;
    wires.push({ ...ends, normalled: isNormalled });
  }

  const params = [];
  for (const inst of modules) {
    const instanceKey = keyRegistry.get(inst.instanceId);
    if (!instanceKey || !inst.params) continue;
    for (const [paramName, rawVal] of Object.entries(inst.params)) {
      const paramId = getParamEnumId(inst.moduleId, paramName);
      const val = Number(rawVal);
      if (paramId > 0 && Number.isFinite(val)) {
        params.push({ instanceKey, paramId, value: val });
      }
    }
  }

  // Texto (p. ej. la formula de expr~): viaja aparte de los floats y no se compila aqui.
  const textParams = [];
  for (const inst of modules) {
    const instanceKey = keyRegistry.get(inst.instanceId);
    if (!instanceKey || !inst.textParams) continue;
    for (const [paramName, rawText] of Object.entries(inst.textParams)) {
      const textParamId = getTextParamEnumId(inst.moduleId, paramName);
      if (textParamId > 0 && typeof rawText === 'string') {
        textParams.push({ instanceKey, textParamId, text: rawText });
      }
    }
  }

  const macros = [];
  for (const [k, target] of Object.entries(macroMap ?? {})) {
    const macroIndex = Number(String(k).replace(/^macro_/, ''));
    const inst = moduleByInstance.get(target?.instanceId);
    if (!inst || !(macroIndex >= 1 && macroIndex <= 16)) continue;
    const instanceKey = keyRegistry.get(inst.instanceId);
    const paramId = getParamEnumId(inst.moduleId, target.paramId);
    if (instanceKey > 0 && paramId > 0) {
      const def = specsById?.get(inst.moduleId)?.params?.[target.paramId];
      const val = inst.params?.[target.paramId] ?? def?.default;
      const norm01 = getNorm01 && def ? getNorm01(def, val) : -1;
      macros.push({ macroIndex, instanceKey, paramId, norm01 });
    }
  }

  return { nodes, wires, params, textParams, macros, routing, audioInKey, audioOutKey, warnings };
}
