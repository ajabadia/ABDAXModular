// Auditor de la exportacion .axp (Ksoloti 1.1.0) y .pd (Pure Data) de los
// 55 manifiestos de specs/modules. Solo node:* y los emisores del proyecto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from './export/emitAxp.mjs';
import { emitPd } from './export/emitPd.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PATHS = {
  modulesDir: path.join(root, 'specs', 'modules'),
  indexFile: path.join(root, 'specs', 'ksoloti', 'ksoloti_index.json'),
};

const BACKSLASH = String.fromCharCode(92);
const SOURCE_ID = 'midi_cv';
const SINK_ID = 'audio_out';

export const decodeXml = (text) =>
  String(text)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/** Ruta del objeto relativa a objects/ (oscila entre bibliotecas del indice). */
export const objectPath = (entry) => {
  const source = String(entry.sourcePath ?? '').split(BACKSLASH).join('/');
  const marker = source.lastIndexOf('/objects/');
  const relative = marker >= 0 ? source.slice(marker + 9) : source;
  return relative.replace(/\.axo$/i, '') || entry.id;
};

/** Resuelve un type emitido por ruta, id exacto o basename (el indice usa basenames). */
export function makeIndexResolver(entries) {
  const byPath = new Map();
  const byId = new Map();
  const byBase = new Map();
  const add = (map, key, entry) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  };
  for (const entry of entries) {
    add(byPath, objectPath(entry), entry);
    add(byId, entry.id, entry);
    add(byBase, String(entry.id).split('/').pop(), entry);
  }
  return (type) => {
    const name = decodeXml(String(type));
    return byPath.get(name) ?? byId.get(name) ?? byBase.get(name.split('/').pop()) ?? [];
  };
}

export function parseAxp(xml) {
  const objects = [...xml.matchAll(/<obj type="([^"]+)"[^>]*name="([^"]+)"/g)].map((match) => ({
    type: match[1],
    name: match[2],
  }));
  const sources = [...xml.matchAll(/<source obj="([^"]+)" outlet="([^"]+)"\/>/g)].map((match) => ({
    obj: match[1],
    port: match[2],
  }));
  const dests = [...xml.matchAll(/<dest obj="([^"]+)" inlet="([^"]+)"\/>/g)].map((match) => ({
    obj: match[1],
    port: match[2],
  }));
  return { objects, sources, dests };
}

/** Contraste de un .axp con el indice: type, inlets y outlets. */
export function verifyAxp(xml, resolve) {
  const parsed = parseAxp(xml);
  const problems = [];
  const notes = [];
  const typeOf = new Map(parsed.objects.map((object) => [object.name, object.type]));
  for (const object of parsed.objects) {
    if (resolve(object.type).length === 0) problems.push({ kind: 'type', detail: decodeXml(object.type) });
  }
  const check = (endpoint, field, kind) => {
    const type = typeOf.get(endpoint.obj);
    if (!type) return;
    const candidates = resolve(type);
    if (candidates.length === 0) return;
    const declared = candidates.flatMap((entry) => (entry[field] ?? []).map((port) => port.name));
    if (declared.length === 0) {
      const note = `${decodeXml(type)}: indice sin ${field}`;
      if (!notes.includes(note)) notes.push(note);
      return;
    }
    if (!declared.includes(decodeXml(endpoint.port))) {
      problems.push({ kind, object: endpoint.obj, type: decodeXml(type), detail: decodeXml(endpoint.port) });
    }
  };
  for (const source of parsed.sources) check(source, 'outlets', 'outlet');
  for (const dest of parsed.dests) check(dest, 'inlets', 'inlet');
  return { ...parsed, problems, notes };
}

/** Mini-patch sintetico midi_cv -> modulo -> audio_out, adaptado a fuentes y sumideros. */
export function buildPatch(moduleId, catalog) {
  if (!catalog.has(moduleId)) throw new Error(`modulo desconocido: ${moduleId}`);
  const ports = (manifest) => manifest?.ports ?? [];
  const sourcePort = ports(catalog.get(SOURCE_ID)).find((port) => port.direction === 'out')?.id;
  const sinkPort = ports(catalog.get(SINK_ID)).find((port) => port.direction === 'in')?.id;
  const ins = ports(catalog.get(moduleId)).filter((port) => port.direction === 'in');
  const outs = ports(catalog.get(moduleId)).filter((port) => port.direction === 'out');
  const inlet = ins.find((port) => port.type === 'cv') ?? ins[0];
  const outlet = outs.find((port) => port.type === 'audio') ?? outs[0];
  const modules = [];
  if (moduleId !== SOURCE_ID) modules.push({ instanceId: 'src', moduleId: SOURCE_ID, params: {} });
  modules.push({ instanceId: 'm', moduleId, params: {} });
  if (moduleId !== SINK_ID) modules.push({ instanceId: 'dst', moduleId: SINK_ID, params: {} });
  const cables = [];
  if (inlet) cables.push({ id: 'c_in', from: { instance: 'src', port: sourcePort }, to: { instance: 'm', port: inlet.id } });
  if (outlet) cables.push({ id: 'c_out', from: { instance: 'm', port: outlet.id }, to: { instance: 'dst', port: sinkPort } });
  if (!inlet && outlet) {
    cables.push({ id: 'c_monitor', from: { instance: 'src', port: sourcePort }, to: { instance: 'dst', port: 'in_r' } });
  }
  return { rack: { modules }, cables };
}

export function auditModule(moduleId, { catalog, resolve }) {
  const manifest = catalog.get(moduleId);
  const profile = manifest.export?.profile ?? 'portable';
  const warnings = [];
  let graph = null;
  let axp = '';
  let pd = '';
  let error = null;
  try {
    graph = resolveExport({ catalog, patch: buildPatch(moduleId, catalog) });
    warnings.push(...graph.warnings);
    axp = emitAxp(graph, warnings);
    pd = emitPd(graph, warnings);
  } catch (caught) {
    error = caught.message;
  }
  const verification = verifyAxp(axp, resolve);
  const target = verification.objects.find((object) => object.name === 'm');
  const desktopAviso = profile !== 'desktop_only' || warnings.some((w) => w.includes(moduleId) && w.includes('desktop_only'));
  return {
    moduleId,
    profile,
    axoloti: manifest.export?.axoloti?.object ?? null,
    puredata: manifest.export?.puredata?.object ?? null,
    axpObject: target ? decodeXml(target.type) : null,
    axpObjects: verification.objects.length,
    pdObjects: (pd.match(/^#X obj/gm) ?? []).length,
    warnings: warnings.length,
    problems: error ? [{ kind: 'throw', detail: error }] : verification.problems,
    notes: verification.notes,
    error,
    desktopAviso,
    ok: !error && desktopAviso && (profile !== 'portable' || !manifest.export?.axoloti || (target && !verification.problems.length)),
  };
}

export function auditExports({ modulesDir = DEFAULT_PATHS.modulesDir, indexFile = DEFAULT_PATHS.indexFile } = {}) {
  const catalog = loadCatalog(modulesDir);
  const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
  const resolve = makeIndexResolver(index);
  const rows = [...catalog.keys()].sort().map((moduleId) => auditModule(moduleId, { catalog, resolve }));
  const profiles = rows.reduce((counts, row) => {
    counts[row.profile] = (counts[row.profile] ?? 0) + 1;
    return counts;
  }, {});
  const problems = rows.flatMap((row) => row.problems.map((problem) => ({ moduleId: row.moduleId, ...problem })));
  return { ok: rows.every((row) => row.ok) && problems.length === 0, rows, profiles, problems, total: rows.length };
}

export function formatReport(matrix) {
  const desktop = matrix.rows.filter((row) => row.profile === 'desktop_only');
  const lines = [
    `Exportacion: ${matrix.total} modulos (${Object.entries(matrix.profiles).map(([k, v]) => `${k} ${v}`).join(', ')})`,
    `  .axp emitido: ${matrix.rows.filter((row) => row.axpObject).length}/${matrix.total}`,
    `  .pd emitido: ${matrix.rows.filter((row) => row.profile === 'portable' && row.puredata).length}/${matrix.total}`,
    `  avisos desktop_only: ${desktop.filter((row) => row.desktopAviso).length}/${desktop.length}`,
    `  excepciones: ${matrix.rows.filter((row) => row.error).length}`,
  ];
  if (matrix.problems.length === 0) lines.push('  indice Ksoloti: ok');
  else {
    lines.push(`  problemas de indice (${matrix.problems.length}):`);
    for (const problem of matrix.problems) lines.push(`    ${problem.moduleId}: ${problem.kind} ${problem.detail}`);
  }
  lines.push(matrix.ok ? 'matriz: ok' : 'matriz: revisar');
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const matrix = auditExports();
  console.log(formatReport(matrix));
  process.exit(matrix.ok ? 0 : 1);
}
