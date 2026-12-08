// ABDAXModular — acciones de edicion por modulo: init, randomize, duplicar y presets.
// Logica de negocio pura (sin DOM, audio ni historial) para que preview y UI la compartan.

const clampRange = (value, min, max) => Math.max(Number(min), Math.min(Number(max), value));

const isParamMap = (params) => Boolean(params) && typeof params === 'object' && !Array.isArray(params);

const paramsOf = (spec) => (isParamMap(spec?.params) ? spec.params : null);

const pickDiscrete = (def) => {
  if (!Array.isArray(def.options) || def.options.length === 0) return def.default;
  return def.options[Math.floor(Math.random() * def.options.length)];
};

const randomParamValue = (def) => {
  if (Array.isArray(def.options)) return pickDiscrete(def);
  if (!Number.isFinite(def.min) || !Number.isFinite(def.max)) return def.default;
  const span = Math.max(0, Number(def.max) - Number(def.min));
  const step = Number(def.step);
  const value = Number.isFinite(step) && step > 0
    ? Number(def.min) + Math.round(Math.random() * (span / step)) * step
    : Number(def.min) + Math.random() * span;
  return clampRange(value, def.min, def.max);
};

/**
 * Aleatorizadores propios por moduleId: reciben (inst, paramId, def) y devuelven el valor o
 * `undefined` para usar el aleatorizador generico. Punto de extension sin duplicar logica.
 */
export const moduleRandomizers = new Map();

export function randomizeModuleInstance(inst, specsById) {
  const params = paramsOf(specsById?.get(inst.moduleId));
  if (!params) return false;
  const custom = moduleRandomizers.get(inst.moduleId);
  for (const [pid, def] of Object.entries(params)) {
    inst.params[pid] = custom?.(inst, pid, def) ?? randomParamValue(def);
  }
  return true;
}

export function randomizeModule(instanceId, allModules, specsById) {
  const inst = allModules.find((m) => m.instanceId === instanceId);
  if (!inst || !randomizeModuleInstance(inst, specsById)) return null;
  return inst;
}

export function initModule(instanceId, allModules, specsById) {
  const inst = allModules.find((m) => m.instanceId === instanceId);
  const params = paramsOf(specsById?.get(inst?.moduleId));
  if (!inst || !params) return null;
  for (const [pid, def] of Object.entries(params)) inst.params[pid] = def.default;
  return inst;
}

export function duplicateModule(instanceId, allModules, specsById) {
  const src = allModules.find((m) => m.instanceId === instanceId);
  const spec = specsById?.get(src?.moduleId);
  if (!src || !spec) return null;
  const base = spec.id || src.moduleId;
  const used = new Set(allModules.map((m) => m.instanceId));
  let n = 1;
  while (used.has(`${base}_${n}`)) n += 1;
  const clone = {
    instanceId: `${base}_${n}`,
    moduleId: src.moduleId,
    skin: src.skin ?? 'inherit',
    lockCustomSkin: Boolean(src.lockCustomSkin),
    params: { ...(src.params ?? {}) },
    hp: spec.metadata?.rack?.hp ?? 8,
    pinned: Boolean(src.pinned),
  };
  allModules.push(clone);
  return clone;
}

/**
 * Clona el modulo y replica cada cable de entrada (`to.instance === instanceId`) al puerto
 * equivalente del clon conservando el mismo origen. Los normalled (implicitos) no se replican.
 * Devuelve `{ clone, cables }` con los cables a crear, o `null` si el modulo no existe.
 */
export function duplicateModuleWithInputCables(instanceId, allModules, specsById, cables = []) {
  const clone = duplicateModule(instanceId, allModules, specsById);
  if (!clone) return null;
  const mirrored = (Array.isArray(cables) ? cables : [])
    .filter((c) => c?.to?.instance === instanceId && c?.from?.instance && !c.normalled)
    .map((c) => ({
      from: { instance: c.from.instance, port: c.from.port },
      to: { instance: clone.instanceId, port: c.to.port },
      color: c.color ?? null,
    }));
  return { clone, cables: mirrored };
}

export const MODULE_PRESET_FORMAT = 'abdm-module-preset';
export const MODULE_PRESET_VERSION = 1;

const PRESET_FIELDS = new Set(['format', 'version', 'moduleId', 'params', 'name', 'createdAt']);

/** Valida el JSON de un preset de modulo. Devuelve `{ ok: true, preset }` o `{ ok: false, reason, detail }`. */
export const validateModulePreset = (jsonText) => {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, reason: 'invalid', detail: `JSON: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid', detail: 'objeto JSON' };
  }
  if (parsed.format !== MODULE_PRESET_FORMAT) {
    return { ok: false, reason: 'invalid', detail: `format ${String(parsed.format)}` };
  }
  if (parsed.version !== MODULE_PRESET_VERSION) {
    return { ok: false, reason: 'invalid', detail: `version ${String(parsed.version)}` };
  }
  if (typeof parsed.moduleId !== 'string' || !parsed.moduleId.trim()) {
    return { ok: false, reason: 'invalid', detail: 'moduleId' };
  }
  if (!isParamMap(parsed.params)) {
    return { ok: false, reason: 'invalid', detail: 'params' };
  }
  const unknown = Object.keys(parsed).filter((key) => !PRESET_FIELDS.has(key));
  if (unknown.length) return { ok: false, reason: 'invalid', detail: `campo ${unknown[0]}` };
  return { ok: true, preset: parsed };
};

/**
 * Aplica un preset a una instancia concreta. Solo escribe los parametros que la spec declara y
 * completa con los valores por defecto los que falten; si el preset viene de otro modulo no toca nada.
 */
export function loadModulePreset(instanceId, allModules, specsById, jsonText) {
  const res = validateModulePreset(jsonText);
  if (!res.ok) return res;
  const { preset } = res;
  const target = allModules.find((m) => m.instanceId === instanceId);
  if (!target) return { ok: false, reason: 'unknownInstance', instanceId };
  if (preset.moduleId !== target.moduleId) {
    return { ok: false, reason: 'wrongModule', from: preset.moduleId, to: target.moduleId };
  }
  const defs = paramsOf(specsById?.get(target.moduleId));
  if (!defs) return { ok: false, reason: 'unknownModule', moduleId: target.moduleId };
  const params = {};
  for (const [pid, def] of Object.entries(defs)) {
    const raw = preset.params[pid];
    if (raw === undefined) params[pid] = def.default;
    else if (Array.isArray(def.options)) params[pid] = raw;
    else params[pid] = Number.isFinite(Number(raw)) ? Number(raw) : def.default;
  }
  target.params = params;
  return { ok: true, instanceId: target.instanceId, moduleId: target.moduleId };
}

/** Modulos que sobreviven a un borrado en lote, conservando orden y referencias. */
export function withoutModules(allModules = [], ids = []) {
  const doomed = new Set(ids);
  return allModules.filter((inst) => !doomed.has(inst.instanceId));
}

/** Ids de los cables que tocan alguno de los modulos del lote (`from` o `to`). */
export function cableIdsTouching(cables = [], ids = []) {
  const doomed = new Set(ids);
  return cables
    .filter((cable) => doomed.has(cable?.from?.instance) || doomed.has(cable?.to?.instance))
    .map((cable) => cable.id);
}

/** Ids unicos de los cables a borrar: los elegidos mas los que tocan algun modulo del lote. */
export function cablesToDelete(allCables = [], { modules = [], cables = [] } = {}) {
  return [...new Set([...cables, ...cableIdsTouching(allCables, modules)])];
}

/** Clona el lote en orden reutilizando `duplicateModule`; devuelve solo los clones creados. */
export function duplicateModules(ids = [], allModules, specsById) {
  return ids.map((id) => duplicateModule(id, allModules, specsById)).filter(Boolean);
}

export function toggleModuleBypass(instanceId, allModules) {
  const inst = allModules.find((m) => m.instanceId === instanceId);
  if (!inst) return null;
  inst.bypassed = !inst.bypassed;
  return inst;
}
export function toggleModulesBypass(ids = [], allModules) {
  const targets = ids.map((id) => allModules.find((m) => m.instanceId === id)).filter(Boolean);
  if (!targets.length) return null;
  const next = !targets.every((m) => Boolean(m.bypassed));
  for (const m of targets) m.bypassed = next;
  return targets;
}
export function saveModulePreset(instanceId, allModules) {
  const target = allModules.find((m) => m.instanceId === instanceId);
  if (!target) return null;
  return JSON.stringify({ format: MODULE_PRESET_FORMAT, version: MODULE_PRESET_VERSION, moduleId: target.moduleId, params: { ...(target.params ?? {}) } }, null, 2) + '\n';
}
