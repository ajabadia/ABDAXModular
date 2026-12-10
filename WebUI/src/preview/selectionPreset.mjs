/* Sub-patches (selecciones) reutilizables: formato `abdm-selection` v1 y las tres operaciones
   puras que lo mueven -extraer lo seleccionado, validar el JSON y sumarlo al patch actual-.
   La suma reutiliza `mergeRackAppend`, la misma logica que un .abdmod arrastrado con Alt: asi no
   hay dos maneras distintas de meter modulos en el rack. Sin DOM, audio ni historial. */

import { mergeRackAppend } from './fileDropPipeline.mjs';
import { cableIssue } from '../io/cableValidate.mjs';

export const SELECTION_FORMAT = 'abdm-selection';
export const SELECTION_VERSION = 1;

/** Cables que solo viven dentro de la seleccion: los dos extremos estan en `ids` y no son implicitos. */
export const internalCables = (cables = [], ids = []) => {
  const inside = new Set(ids);
  return (Array.isArray(cables) ? cables : [])
    .filter((cable) => !cable?.normalled && inside.has(cable?.from?.instance) && inside.has(cable?.to?.instance))
    .map((cable) => ({
      from: { instance: cable.from.instance, port: cable.from.port },
      to: { instance: cable.to.instance, port: cable.to.port },
      color: cable.color ?? null,
    }));
};

// Un bloque reutilizable guarda lo que define el sonido, no donde estaba: row/hpPos/locked/pinned
// se descartan para que el sub-patch se coloque donde el reflow lo necesite al importarlo.
const moduleForSelection = (inst) => ({
  instanceId: inst.instanceId,
  moduleId: inst.moduleId,
  skin: inst.skin ?? 'inherit',
  lockCustomSkin: Boolean(inst.lockCustomSkin),
  params: { ...(inst.params ?? {}) },
});

/** Sub-patch de los modulos indicados, en el orden del rack y con los parametros clonados. */
export const extractSelection = (ids = [], allModules = [], cables = []) => {
  const wanted = new Set(ids);
  const modules = (allModules ?? []).filter((inst) => wanted.has(inst.instanceId)).map(moduleForSelection);
  return {
    format: SELECTION_FORMAT,
    version: SELECTION_VERSION,
    name: '',
    modules,
    cables: internalCables(cables, modules.map((inst) => inst.instanceId)),
  };
};

/** JSON del sub-patch listo para escribir en disco (`Presets/Selections`). */
export const buildSelectionPreset = ({ name = '', ids = [], allModules = [], cables = [] } = {}) => {
  const selection = extractSelection(ids, allModules, cables);
  return `${JSON.stringify({ ...selection, name: String(name ?? '') }, null, 2)}\n`;
};

/** Valida el JSON de un sub-patch. Devuelve `{ ok: true, selection }` o `{ ok:false, reason, detail }`. */
export const validateSelection = (jsonText, specsById) => {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, reason: 'invalid', detail: `JSON: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid', detail: 'objeto JSON' };
  }
  if (parsed.format !== SELECTION_FORMAT) return { ok: false, reason: 'invalid', detail: `format ${String(parsed.format)}` };
  if (parsed.version !== SELECTION_VERSION) return { ok: false, reason: 'invalid', detail: `version ${String(parsed.version)}` };
  const modules = Array.isArray(parsed.modules) ? parsed.modules : null;
  if (!modules?.length) return { ok: false, reason: 'empty', detail: 'modules' };
  if (modules.some((inst) => !inst?.instanceId || !inst?.moduleId)) return { ok: false, reason: 'invalid', detail: 'module' };
  if (parsed.cables !== undefined && !Array.isArray(parsed.cables)) return { ok: false, reason: 'invalid', detail: 'cables' };
  // Con specs se revisan los puertos de los cables internos. Un modulo fuera del catalogo no
  // es un cable roto: lo poda `pruneSelection` y se avisa alli.
  if (specsById) {
    const specs = specsById instanceof Map ? specsById : new Map(Object.entries(specsById));
    const modulesById = new Map(modules.map((m) => [m.instanceId, m]));
    const declared = (inst) => specs.has(modulesById.get(inst)?.moduleId);
    const issue = (parsed.cables ?? [])
      .filter((c) => declared(c?.from?.instance) && declared(c?.to?.instance))
      .map((c) => cableIssue(c, modulesById, specs)).find(Boolean);
    if (issue) return { ok: false, reason: 'invalid', detail: issue };
  }
  return { ok: true, selection: { ...parsed, modules, cables: parsed.cables ?? [] } };
};

/** Deja solo los modulos que existen en el catalogo y los cables entre ellos. */
export const pruneSelection = (selection, specsById) => {
  const all = selection?.modules ?? [];
  const known = all.filter((inst) => specsById?.has?.(inst.moduleId));
  const missing = all.filter((inst) => !specsById?.has?.(inst.moduleId)).map((inst) => inst.moduleId);
  const inside = new Set(known.map((inst) => inst.instanceId));
  const cables = (selection?.cables ?? []).filter((cable) => inside.has(cable?.from?.instance) && inside.has(cable?.to?.instance));
  return { selection: { ...selection, modules: known, cables }, missing };
};

/** Suma el sub-patch al patch actual y devuelve tambien los `instanceId` que acaban de entrar. */
export const appendSelection = (currentPatch, selection) => {
  const before = (currentPatch?.rack?.modules ?? []).length;
  const patch = mergeRackAppend(currentPatch, {
    rack: { modules: selection?.modules ?? [] },
    cables: selection?.cables ?? [],
  });
  return { patch, addedIds: (patch?.rack?.modules ?? []).slice(before).map((inst) => inst.instanceId) };
};
