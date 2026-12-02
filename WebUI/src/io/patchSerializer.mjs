import { resolveExport } from './resolveExport.mjs';
import { emitAxp } from './emitAxp.mjs';
import { emitPd } from './emitPd.mjs';

const asMap = (m) => (m instanceof Map ? m : new Map(Object.entries(m ?? {})));

const slugify = (name) => {
  const s = String(name ?? 'patch')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'patch';
};

export function serializeAbdmod({ metadata = {}, engine = {}, modules = [], cables = [], rowWidthHp = 84 } = {}) {
  const now = new Date().toISOString();
  const normModules = modules.map((m) => ({
    instanceId: String(m.instanceId ?? ''),
    moduleId: String(m.moduleId ?? ''),
    row: Number.isFinite(Number(m.row)) ? Number(m.row) : 0,
    hpPos: Number.isFinite(Number(m.hpPos)) ? Number(m.hpPos) : 0,
    skin: m.skin ?? 'inherit',
    lockCustomSkin: Boolean(m.lockCustomSkin),
    pinned: Boolean(m.pinned),
    params: { ...(m.params ?? {}) },
  }));

  const normCables = cables.map((c, idx) => ({
    id: String(c.id ?? `c${String(idx + 1).padStart(2, '0')}`),
    from: { instance: String(c.from?.instance ?? ''), port: String(c.from?.port ?? '') },
    to: { instance: String(c.to?.instance ?? ''), port: String(c.to?.port ?? '') },
    color: c.color ?? null,
    normalled: Boolean(c.normalled),
  }));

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
  }

  for (const c of raw.cables ?? []) {
    const fInst = c?.from?.instance;
    const tInst = c?.to?.instance;
    if (!fInst || !c?.from?.port || !tInst || !c?.to?.port) {
      errors.push(`Cable ${c?.id ?? '?'} incompleto`);
      continue;
    }
    if (!seenIds.has(fInst)) errors.push(`Cable ${c?.id ?? '?'} apunta a origen inexistente: ${fInst}`);
    if (!seenIds.has(tInst)) errors.push(`Cable ${c?.id ?? '?'} apunta a destino inexistente: ${tInst}`);
  }

  if (errors.length > 0) return { ok: false, errors };

  const patch = serializeAbdmod({
    metadata: raw.metadata,
    engine: raw.engine,
    modules: raw.rack.modules,
    cables: raw.cables ?? [],
    rowWidthHp: raw.rack.rowWidthHp,
  });
  return { ok: true, patch, warnings };
}

export function exportPatchText({ patch, catalog, format = 'axp' }) {
  const fmt = String(format).toLowerCase();
  if (fmt !== 'axp' && fmt !== 'pd') {
    throw new Error(`Formato de exportacion no soportado: ${format}`);
  }
  const graph = resolveExport({ catalog, patch });
  const warnings = [...graph.warnings];
  const text = fmt === 'axp' ? emitAxp(graph, warnings) : emitPd(graph, warnings);
  const slug = slugify(patch?.metadata?.name);
  return {
    ok: graph.status !== 'desktop_only',
    text,
    status: graph.status,
    warnings,
    filename: `${slug}.${fmt}`,
  };
}
