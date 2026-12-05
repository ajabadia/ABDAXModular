#!/usr/bin/env node
// Indexa y audita la coleccion local de .pch del Nord Modular G1 (solo lectura).
// Uso: node scripts/nm_archive_audit.mjs [--dir <carpeta>] [--out <json>] [--report <md>] [--modules-xml <xml>]

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsePchText } from '../WebUI/src/io/pchImporter.mjs';
import { NM_MODULES } from '../WebUI/src/io/pchTables.mjs';
import { buildReport } from './lib/nmReport.mjs';
import { importDryRun } from './lib/nmDryRun.mjs';
import { baselineOf, diffBaseline, readBaseline, writeBaseline } from './lib/nmBaseline.mjs';
import { addExtras, bump, extrasSummary, newExtras, statusOf } from './lib/nm_audit_helpers.mjs';

export { statusOf };

export { buildReport };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESOURCES = path.resolve(ROOT, '..', '_RESOURCES', 'nord modular');
export const DEFAULTS = Object.freeze({
  dir: path.join(RESOURCES, 'archive'),
  out: path.join(RESOURCES, 'nm_archive_index.json'),
  report: path.join(ROOT, 'docs', 'nord-modular-top-faltantes.md'),
  modulesXml: path.join(RESOURCES, 'Animatek-NME-main', 'data', 'modules.xml'),
  baseline: path.join(ROOT, 'scripts', 'fixtures', 'nm_dry_run_baseline.json'),
});
const FLAGS = { '--dir': 'dir', '--out': 'out', '--report': 'report', '--modules-xml': 'modulesXml', '--baseline': 'baseline' };
const USAGE = 'uso: node scripts/nm_archive_audit.mjs [--dir <carpeta>] [--out <json>] [--report <md>] [--modules-xml <xml>] [--baseline <json>] [--check] [--update-baseline]';

const posix = (file) => String(file).split(path.sep).join('/');

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  (entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.isFile() && /\.pch$/i.test(entry.name) ? [path.join(dir, entry.name)] : [])).sort();

// Dos .pch son el mismo patch aunque cambien CRLF, espacios de linea o el salto final.
export const normalizePch = (text) =>
  String(text).replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim()).join('\n').trim();
export const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const decodeXml = (value) =>
  value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** typeId del G1 -> { name, category } segun modules.xml de Animatek NME. */
export function loadModuleNames(xmlPath) {
  const names = new Map();
  if (!xmlPath || !fs.existsSync(xmlPath)) return names;
  for (const tag of fs.readFileSync(xmlPath, 'utf8').matchAll(/<module\b[^>]*>/g)) {
    const index = /\bindex="(\d+)"/.exec(tag[0]);
    const name = /\bname="([^"]*)"/.exec(tag[0]);
    if (!index || !name) continue;
    const category = /\bcategory="([^"]*)"/.exec(tag[0]);
    names.set(Number(index[1]), { name: decodeXml(name[1]), category: category ? decodeXml(category[1]) : '' });
  }
  return names;
}

/** ids del catalogo real (specs/modules/*.module.json). */
export function catalogIds(specsDir = path.join(ROOT, 'specs', 'modules')) {
  return new Set(fs.readdirSync(specsDir).filter((f) => f.endsWith('.module.json')).map((f) => JSON.parse(fs.readFileSync(path.join(specsDir, f), 'utf8')).id));
}

/** Mapeos de NM_MODULES cuyo moduleId ya no existe en el catalogo. */
export function mappingGaps(ids) {
  const gaps = (typeId, def) => [def.moduleId, def.split?.moduleId].filter((id) => id && !ids.has(id)).map((id) => `#${typeId} ${def.label ?? ''} -> ${id}`.trim());
  return Object.entries(NM_MODULES).flatMap(([typeId, def]) => gaps(typeId, def));
}


export function auditArchive({ dir, modulesXml = DEFAULTS.modulesXml, specsDir } = {}) {
  if (!dir || !fs.existsSync(dir)) throw new Error(`no existe la carpeta de .pch: ${dir}`);
  const ids = catalogIds(specsDir); // un mapeo roto no aborta: sale como motivo 'catalog' y el preflight lo caza
  const files = walk(dir);
  const names = loadModuleNames(modulesXml);
  const unique = new Map();
  const missing = new Map();
  const extras = newExtras();
  let duplicates = 0;
  for (const file of files) {
    const text = normalizePch(fs.readFileSync(file, 'utf8'));
    const hash = sha256(text);
    if (unique.has(hash)) { duplicates += 1; continue; }
    const parsed = parsePchText(text);
    addExtras(extras, parsed, text);
    const typeIds = parsed.modules.map((mod) => mod.typeId);
    const reasons = typeIds.map((typeId) => statusOf(typeId, ids).reason);
    const absent = [...new Set(typeIds.filter((_, i) => reasons[i] !== 'ok'))].sort((a, b) => a - b);
    const legacy = String(parsed.version ?? '').startsWith('Nord Modular patch 2.');
    for (const [i, typeId] of typeIds.entries()) if (reasons[i] !== 'ok') bump(missing, typeId, 'occurrences');
    for (const typeId of absent) bump(missing, typeId, 'patches');
    const relative = path.relative(dir, file);
    unique.set(hash, {
      path: posix(relative),
      category: relative.includes(path.sep) ? relative.split(path.sep)[0] : '(raiz)',
      hash,
      modules: typeIds.length,
      mappedCount: reasons.filter((reason) => reason === 'ok').length,
      missingTypeIds: absent,
      cableCount: parsed.cables.length,
      legacy,
      ready100: absent.length === 0 && typeIds.length > 0,
    });
  }

  const patches = [...unique.values()];
  const ready = patches.filter((entry) => entry.ready100).length;
  const empty = patches.filter((entry) => entry.modules === 0).length;
  const legacy = patches.filter((entry) => entry.legacy).length;
  const withModules = patches.length - empty;
  const total = (key) => patches.reduce((acc, entry) => acc + entry[key], 0);
  const labelOf = (typeId) => names.get(typeId) ?? { name: '(sin nombre)', category: '' };
  const rankedMissing = [...missing.entries()]
    .map(([typeId, row]) => ({ typeId, ...statusOf(typeId, ids), ...labelOf(typeId), ...row }))
    .sort((a, b) => b.patches - a.patches || b.occurrences - a.occurrences || a.typeId - b.typeId);

  return {
    dir: posix(dir),
    summary: {
      files: files.length,
      unique: patches.length,
      duplicates,
      ready100: ready,
      partial: patches.length - ready - empty,
      empty,
      legacy,
      blank: empty - legacy,
      withModules,
      readyPct: withModules === 0 ? 0 : Number(((ready / withModules) * 100).toFixed(1)),
      modules: total('modules'),
      mappedModules: total('mappedCount'),
      cables: total('cableCount'),
      missingTypeIds: rankedMissing.length,
      missingUnmapped: rankedMissing.filter((row) => row.reason === 'unmapped').length,
      missingCatalog: rankedMissing.filter((row) => row.reason === 'catalog').length,
      supportedTypeIds: Object.keys(NM_MODULES).length,
    },
    rankedMissing,
    extras: extrasSummary(extras),
    patches,
  };
}

export function run(argv) {
  const options = { ...DEFAULTS };
  let mode = 'write';
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--help' || flag === '-h') { console.log(USAGE); return 0; }
    if (flag === '--check') { mode = 'check'; continue; }
    if (flag === '--update-baseline') { mode = 'update'; continue; }
    const key = FLAGS[flag];
    const value = argv[i + 1];
    if (!key) { console.error(`argumento no reconocido: ${flag}\n${USAGE}`); return 2; }
    if (value === undefined || value.startsWith('--')) { console.error(`falta el valor de ${flag}`); return 2; }
    options[key] = path.resolve(value);
    i += 1;
  }

  const result = auditArchive({ dir: options.dir, modulesXml: options.modulesXml });
  const dryRun = importDryRun({ dir: options.dir, patches: result.patches });
  const numbers = `dry-run: ${dryRun.imported}/${dryRun.attempted} importan (${dryRun.invalid} no validan)`
    + ` · perdida total ${dryRun.lost}/${dryRun.all} cables (${dryRun.totalLossPct} %: ${dryRun.omitted} entre mapeados + ${dryRun.cablesToUnsupported} sin mapear) · sin perdidas ${dryRun.clean}`;
  if (mode === 'update') {
    writeBaseline(options.baseline, dryRun);
    console.log(`baseline: ${posix(options.baseline)}\n  ${numbers}`);
    return 0;
  }
  if (mode === 'check') {
    let actual = null;
    let expected = null;
    try { actual = baselineOf(dryRun); expected = readBaseline(options.baseline); } catch { actual = null; }
    if (actual === null) {
      console.error(`no se pudo leer el baseline ${posix(options.baseline)}; crealo con --update-baseline`);
      return 2;
    }
    const changes = diffBaseline(actual, expected);
    const hash = `desglose por typeId sha256 ${actual.typeIdDigest}`;
    if (!changes.length) { console.log(`baseline al dia · ${hash} · ${numbers}`); return 0; }
    console.error(`dry-run distinto del baseline (${changes.length} cambios):`);
    console.error(`  ${hash} (antes ${expected.typeIdDigest ?? 'sin hash'})`);
    for (const line of changes) console.error(`  ${line}`);
    return 1;
  }
  const index = { source: result.dir, generatedAt: new Date().toISOString(), summary: result.summary, rankedMissing: result.rankedMissing, dryRun, patches: result.patches };
  fs.mkdirSync(path.dirname(options.out), { recursive: true });
  fs.writeFileSync(options.out, `${JSON.stringify(index, null, 2)}\n`, 'utf8');
  fs.mkdirSync(path.dirname(options.report), { recursive: true });
  fs.writeFileSync(options.report, buildReport({ ...result, dryRun }), 'utf8');

  const s = result.summary;
  console.log(`pch: ${s.files} ficheros, ${s.unique} unicos (${s.duplicates} duplicados) · 100% soportados: ${s.ready100} (${s.readyPct} %)`
    + ` · ${s.missingTypeIds} typeId sin cubrir: ${s.missingUnmapped} sin mapear, ${s.missingCatalog} mapeado a un moduleId ausente`);
  console.log(`  ${numbers}`);
  console.log(`  indice:  ${posix(options.out)}\n  informe: ${posix(options.report)}`);
  return 0;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = run(process.argv.slice(2));
