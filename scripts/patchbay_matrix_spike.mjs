// Spike de PatchbayMatrix (Fase 2): modelo matricial out x in de un patch denso y edicion de
// cables con la regla de maximo 1 cable por entrada. Solo node:* y el resolutor comun.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, readPatch } from './export/resolveExportGraph.mjs';

export const SIGNAL_TYPES = ['audio', 'cv', 'gate', 'trig'];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const portKey = (end) => `${end.instance}.${end.port}`;

/** Acepta { instance, port } o "instancia.puerto" (los puertos pueden llevar puntos). */
const asEnd = (ref) => {
  if (typeof ref === 'string') {
    const [instance, ...rest] = ref.split('.');
    return { instance, port: rest.join('.') };
  }
  return { instance: String(ref?.instance ?? ''), port: String(ref?.port ?? '') };
};

const specOf = (catalog, moduleId) => {
  if (!catalog) return null;
  return catalog instanceof Map ? catalog.get(moduleId) ?? null : catalog[moduleId] ?? null;
};

/** Modulos en orden de rack: fila, hpPos y, como desempate, orden de declaracion. */
const rackOrder = (patch) =>
  (patch?.rack?.modules ?? [])
    .map((mod, index) => ({ ...mod, index }))
    .sort((a, b) => a.row - b.row || a.hpPos - b.hpPos || a.index - b.index);

/** Descriptor de cada puerto (salida o entrada) en orden de rack; el Map conserva ese orden. */
function portIndex(patch, catalog, direction) {
  const index = new Map();
  for (const mod of rackOrder(patch)) {
    const spec = specOf(catalog, mod.moduleId);
    for (const port of spec?.ports ?? []) {
      if (port.direction !== direction) continue;
      index.set(`${mod.instanceId}.${port.id}`, {
        key: `${mod.instanceId}.${port.id}`,
        instanceId: mod.instanceId,
        moduleId: mod.moduleId,
        moduleName: spec?.metadata?.name ?? mod.moduleId,
        portId: port.id,
        label: port.label ?? port.id,
        signalType: port.type ?? 'unknown',
      });
    }
  }
  return index;
}

/**
 * Matriz out x in de un patch. Los ejes solo incluyen puertos con cable visible, asi que
 * `rows.length` x `columns.length` es el tamano real a pintar y no el producto de todos los jacks.
 * `conflicts` y `orphans` se calculan sobre el patch completo, nunca sobre la vista filtrada.
 */
export function buildMatrixModel(patch, catalog, { signalType = null, moduleId = null } = {}) {
  const outputs = portIndex(patch, catalog, 'out');
  const inputs = portIndex(patch, catalog, 'in');
  const all = [];
  const orphans = [];
  for (const cable of patch?.cables ?? []) {
    const from = asEnd(cable?.from);
    const to = asEnd(cable?.to);
    const row = outputs.get(portKey(from));
    const column = inputs.get(portKey(to));
    if (!row || !column) {
      orphans.push({ id: cable?.id ?? null, from, to, reason: row ? 'destino fuera del catalogo' : 'origen fuera del catalogo' });
      continue;
    }
    all.push({
      row: row.key,
      column: column.key,
      from,
      to,
      connected: true,
      normalled: Boolean(cable?.normalled),
      signalType: row.signalType,
      cableId: cable?.id ?? null,
    });
  }

  const byInput = new Map();
  for (const cell of all) {
    if (!byInput.has(cell.column)) byInput.set(cell.column, []);
    byInput.get(cell.column).push(cell.cableId);
  }
  const conflicts = [...byInput]
    .filter(([, cableIds]) => cableIds.length > 1)
    .map(([column, cableIds]) => ({ column, signalType: inputs.get(column).signalType, cableIds }));

  const cells = all.filter(
    (cell) =>
      (!signalType || cell.signalType === signalType) &&
      (!moduleId || cell.from.instance === moduleId || cell.to.instance === moduleId),
  );
  const usedRows = new Set(cells.map((cell) => cell.row));
  const usedColumns = new Set(cells.map((cell) => cell.column));
  return {
    filters: { signalType, moduleId },
    rows: [...outputs.values()].filter((row) => usedRows.has(row.key)),
    columns: [...inputs.values()].filter((column) => usedColumns.has(column.key)),
    cells,
    conflicts,
    orphans,
    counts: {
      cables: (patch?.cables ?? []).length,
      cells: cells.length,
      normalled: cells.filter((cell) => cell.normalled).length,
      conflicts: conflicts.length,
      orphans: orphans.length,
    },
  };
}

const sameEnd = (end, ref) => end?.instance === ref.instance && end?.port === ref.port;

/** Siguiente id libre cNN a partir del mayor sufijo numerico existente. */
function nextCableId(cables) {
  const top = cables.reduce((max, cable) => {
    const match = /^c(\d+)$/.exec(String(cable?.id ?? ''));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `c${String(top + 1).padStart(2, '0')}`;
}

/**
 * Alterna una celda sin mutar el patch: si el cable from->to ya existe lo desconecta; si no,
 * lo crea sustituyendo cualquier cable previo en ese destino (manual o normalled).
 * `catalog` es obligatorio: sin specs no se puede validar que los puertos existan ni su direccion,
 * y un puerto inventado acabaria en un cable que el motor nunca resolveria.
 * Devuelve { action, cables, removed, cable } con el nuevo estado inmutable de cables.
 */
export function toggleMatrixCell(patch, fromRef, toRef, { color = null, catalog = null } = {}) {
  const from = asEnd(fromRef);
  const to = asEnd(toRef);
  if (!catalog) throw new Error('toggleMatrixCell necesita el catalogo para validar puertos');
  const modulesById = new Map((patch?.rack?.modules ?? []).map((mod) => [mod.instanceId, mod.moduleId]));
  for (const end of [from, to]) {
    if (!end.instance || !end.port) throw new Error(`extremo invalido: ${portKey(end)}`);
    if (!modulesById.has(end.instance)) throw new Error(`instancia desconocida: ${end.instance}`);
  }
  if (portKey(from) === portKey(to)) throw new Error(`un puerto no se conecta consigo mismo: ${portKey(from)}`);
  for (const [end, direction] of [[from, 'out'], [to, 'in']]) {
    const ports = specOf(catalog, modulesById.get(end.instance))?.ports ?? [];
    if (!ports.some((port) => port.direction === direction && port.id === end.port)) {
      throw new Error(`puerto de ${direction === 'out' ? 'salida' : 'entrada'} desconocido: ${portKey(end)}`);
    }
  }

  const cables = patch?.cables ?? [];
  const isCell = (cable) => sameEnd(cable?.from, from) && sameEnd(cable?.to, to);
  if (cables.some(isCell)) {
    const removed = cables.filter(isCell);
    return {
      action: 'disconnected',
      cables: cables.filter((cable) => !isCell(cable)),
      removed: removed.map((cable) => cable?.id ?? null),
      cable: null,
    };
  }
  const replaced = cables.filter((cable) => sameEnd(cable?.to, to));
  const cable = { id: nextCableId(cables), from, to, color, normalled: false };
  return {
    action: replaced.length ? 'replaced' : 'connected',
    cables: [...cables.filter((cable) => !sameEnd(cable?.to, to)), cable],
    removed: replaced.map((entry) => entry?.id ?? null),
    cable,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
  for (const name of ['classic_mono_bass', 'lfo_sweep_pad']) {
    const patch = readPatch(path.join(root, 'specs', 'fixtures', `${name}.abdmod`));
    const model = buildMatrixModel(patch, catalog);
    const { cells, cables, normalled, conflicts } = model.counts;
    console.log(`${name}: ${cells}/${cables} cables en matriz, ${normalled} normalled, ${conflicts} conflictos`);
    console.log(`  vista ${model.rows.length} salidas x ${model.columns.length} entradas`);
    for (const type of SIGNAL_TYPES) {
      console.log(`  ${type.padEnd(5)} ${buildMatrixModel(patch, catalog, { signalType: type }).counts.cells} celdas`);
    }
  }
}
