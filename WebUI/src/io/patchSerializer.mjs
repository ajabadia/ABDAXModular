import { resolveExport } from './resolveExport.mjs';
import { ABD_CUSTOM_AXO_PACK, emitAxp } from './emitAxp.mjs';
import { emitPd } from './emitPd.mjs'; import { checkTextParams, normalizeTextParams } from './textParams.mjs';
const asMap = (m) => (m instanceof Map ? m : new Map(Object.entries(m ?? {})));
const hasPort = (spec, direction, portId) => (spec?.ports ?? []).some((p) => p.direction === direction && p.id === portId);
const hasParam = (spec, paramId) => Boolean(spec?.params && Object.hasOwn(spec.params, paramId));

const slugify = (name) => {
  const s = String(name ?? 'patch')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'patch';
};

export function serializeAbdmod({ metadata = {}, engine = {}, modules = [], cables = [], macros = {}, rowWidthHp = 84, surfaces = null } = {}) {
  const now = new Date().toISOString();
  const normModules = modules.map((m) => ({
    instanceId: String(m.instanceId ?? ''),
    moduleId: String(m.moduleId ?? ''),
    row: Number.isFinite(Number(m.row)) ? Number(m.row) : 0,
    hpPos: Number.isFinite(Number(m.hpPos)) ? Number(m.hpPos) : 0,
    skin: m.skin ?? 'inherit',
    lockCustomSkin: Boolean(m.lockCustomSkin),
    pinned: Boolean(m.pinned),
    ...(m.bypassed ? { bypassed: true } : {}),
    ...(m.sampleName ? { sampleName: String(m.sampleName) } : {}),
    ...(m.tuningName ? { tuningName: String(m.tuningName) } : {}),
    ...(Array.isArray(m.tuningTable) ? { tuningTable: Array.from(m.tuningTable) } : {}),
    ...(m.locked ? { locked: true, lockedRow: Number(m.lockedRow ?? 0), lockedCol: Number(m.lockedCol ?? 0) } : {}),
    ...(m.targetRow != null ? { targetRow: Number(m.targetRow) } : {}),
    ...(normalizeTextParams(m.textParams) ? { textParams: normalizeTextParams(m.textParams) } : {}),
    params: { ...(m.params ?? {}) },
  }));

  const normCables = cables.map((c, idx) => ({
    id: String(c.id ?? `c${String(idx + 1).padStart(2, '0')}`),
    from: { instance: String(c.from?.instance ?? ''), port: String(c.from?.port ?? '') },
    to: { instance: String(c.to?.instance ?? ''), port: String(c.to?.port ?? '') },
    color: c.color ?? null,
    normalled: Boolean(c.normalled),
  }));

  const normMacros = {};
  for (const [k, v] of Object.entries(macros ?? {})) {
    const idx = Number(String(k).replace(/^macro_/, ''));
    if (Number.isInteger(idx) && idx >= 1 && idx <= 20 && v?.instanceId && v?.paramId) {
      normMacros[`macro_${idx}`] = { instanceId: String(v.instanceId), paramId: String(v.paramId) };
    }
  }

  return {
    format: 'abdmod',
    schemaVersion: 1,
    metadata: {
      name: String(metadata.name ?? 'Untitled Patch'),
      author: String(metadata.author ?? 'ABD'),
      category: String(metadata.category ?? 'Modular'),
      tags: Array.isArray(metadata.tags) ? metadata.tags.map(String) : [],
      notes: String(metadata.notes ?? ''),
      createdAt: String(metadata.createdAt ?? now),
      modifiedAt: String(metadata.modifiedAt ?? now),
    },
    engine: {
      polyphonyVoices: Number.isFinite(Number(engine.polyphonyVoices)) ? Number(engine.polyphonyVoices) : 1,
      rackSkin: String(engine.rackSkin ?? 'moog'),
    },
    rack: {
      rowWidthHp: Number.isFinite(Number(rowWidthHp)) ? Number(rowWidthHp) : 84,
      modules: normModules,
    },
    cables: normCables,
    ...(Object.keys(normMacros).length > 0 ? { macros: normMacros } : {}),
    ...(surfaces && typeof surfaces === 'object' ? { surfaces } : {}),
  };
}

export const stringifyAbdmod = (patch) => `${JSON.stringify(patch, null, 2)}\n`;

export function parseAndValidateAbdmod(rawTextOrObj, specsById) {
  let raw = rawTextOrObj;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch (err) {
      return { ok: false, errors: [`JSON invalido: ${err.message}`] };
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['El patch debe ser un objeto JSON'] };
  }

  const errors = [];
  const warnings = [];
  const specs = asMap(specsById);

  if (raw.format !== 'abdmod') errors.push(`format invalido: ${String(raw.format)}`);
  if (raw.schemaVersion !== 1) errors.push(`schemaVersion no soportada: ${String(raw.schemaVersion)}`);
  if (!Array.isArray(raw.rack?.modules)) errors.push('rack.modules debe ser un arreglo');
  if (raw.cables !== undefined && !Array.isArray(raw.cables)) errors.push('cables debe ser un arreglo');

  const seenIds = new Set();
  const specByInstance = new Map();
  for (const mod of raw.rack?.modules ?? []) {
    const iid = typeof mod?.instanceId === 'string' ? mod.instanceId.trim() : '';
    if (!iid) {
      errors.push('Modulo sin instanceId valido');
      continue;
    }
    if (seenIds.has(iid)) errors.push(`instanceId duplicado: ${iid}`);
    seenIds.add(iid);

    const mid = typeof mod?.moduleId === 'string' ? mod.moduleId.trim() : '';
    if (!mid || !specs.has(mid)) errors.push(`moduleId desconocido en ${iid}: ${String(mod?.moduleId)}`);
    else specByInstance.set(iid, specs.get(mid));
    checkTextParams(mod?.textParams, iid, specByInstance.get(iid), errors);
  }

  for (const c of raw.cables ?? []) {
    const fInst = c?.from?.instance;
    const tInst = c?.to?.instance;
    if (!fInst || !c?.from?.port || !tInst || !c?.to?.port) {
      errors.push(`Cable ${c?.id ?? '?'} incompleto`);
      continue;
    }
    const fromSpec = specByInstance.get(fInst);
    const toSpec = specByInstance.get(tInst);
    if (!seenIds.has(fInst)) errors.push(`Cable ${c?.id ?? '?'} apunta a origen inexistente: ${fInst}`);
    else if (fromSpec && !hasPort(fromSpec, 'out', c.from.port)) errors.push(`Cable ${c?.id ?? '?'} puerto de salida inexistente en ${fInst}: ${c.from.port}`);
    if (!seenIds.has(tInst)) errors.push(`Cable ${c?.id ?? '?'} apunta a destino inexistente: ${tInst}`);
    else if (toSpec && !hasPort(toSpec, 'in', c.to.port)) errors.push(`Cable ${c?.id ?? '?'} puerto de entrada inexistente en ${tInst}: ${c.to.port}`);
  }

  const validMacros = {};
  for (const [k, v] of Object.entries(raw.macros ?? {})) {
    const iid = typeof v?.instanceId === 'string' ? v.instanceId : '';
    const pid = typeof v?.paramId === 'string' ? v.paramId : '';
    if (!seenIds.has(iid)) {
      errors.push(`Macro ${k} apunta a instancia inexistente: ${iid || '(vacia)'}`);
      continue;
    }
    if (!pid) continue;
    const spec = specByInstance.get(iid);
    if (spec && !hasParam(spec, pid)) {
      errors.push(`Macro ${k} parametro inexistente en ${iid}: ${pid}`);
      continue;
    }
    validMacros[k] = { instanceId: iid, paramId: pid };
  }

  if (errors.length > 0) return { ok: false, errors };

  const patch = serializeAbdmod({
    metadata: raw.metadata,
    engine: raw.engine,
    modules: raw.rack.modules,
    cables: raw.cables ?? [],
    macros: validMacros,
    rowWidthHp: raw.rack.rowWidthHp,
    surfaces: raw.surfaces ?? null,
  });
  return { ok: true, patch, warnings };
}

export function exportPatchText({ patch, catalog, format = 'axp', axpProfile = 'stock' }) {
  const fmt = String(format).toLowerCase();
  if (fmt !== 'axp' && fmt !== 'pd') {
    throw new Error(`Formato de exportacion no soportado: ${format}`);
  }
  const graph = resolveExport({ catalog, patch });
  const warnings = [...graph.warnings];
  const slug = slugify(patch?.metadata?.name);
  // Compatibilidad Axoloti: los `desktop_only` se omiten del .axp; si el perfil abd_custom
  // aporta su .axo, siguen siendo exportables. El resto se lista en los avisos.
  const portable = fmt === 'axp'
    ? graph.modules.filter((m) => m.exportStatus !== 'desktop_only'
      || (axpProfile === 'abd_custom' && Boolean(ABD_CUSTOM_AXO_PACK[m.moduleId])))
    : graph.modules;
  // La lista sale estructurada (no como texto) para que la UI la traduzca en los avisos.
  const omitted = fmt === 'axp'
    ? graph.modules.filter((m) => !portable.includes(m)).map((m) => ({ instanceId: m.instanceId, moduleId: m.moduleId }))
    : [];
  // Sin ningun modulo portable no hay .axp posible: se avisa con `blocked` y no se genera texto.
  const blocked = fmt === 'axp' && graph.modules.length > 0 && portable.length === 0;
  const coveredCustom = fmt === 'axp' && portable.length === graph.modules.length;
  const text = blocked ? '' : fmt === 'axp' ? emitAxp(graph, warnings, { axpProfile }) : emitPd(graph, warnings);
  return {
    // Un .pd no depende del hardware: los desktop_only se emiten desde `allowDesktop` y el texto es valido.
    ok: !blocked && (fmt === 'pd' || graph.status !== 'desktop_only' || coveredCustom),
    blocked,
    omitted,
    text,
    status: coveredCustom ? 'portable' : graph.status,
    warnings,
    filename: `${slug}.${fmt}`,
  };
}
