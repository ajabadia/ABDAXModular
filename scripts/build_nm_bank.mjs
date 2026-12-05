#!/usr/bin/env node
// Construye un banco .abdmodbank con parches Nord Modular G1 que se convierten al 100 %.
// Uso: node scripts/build_nm_bank.mjs [--dir <carpeta .pch>] [--index <json>] [--out <ruta>]
//        [--limit N] [--name <texto>] [--author <texto>] [--description <texto>]
//        [--clean-only] [--categories <a,b,c>] [--title-list <json>] [--dry]
// Solo lectura sobre _RESOURCES/nord modular y WebUI/src/io: el banco se escribe fuera de git.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { createBank, serializeBank } from '../WebUI/src/io/bankFormat.mjs';
import { validateBank } from './bank_spike.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RESOURCES = path.resolve(ROOT, '..', '_RESOURCES', 'nord modular'); // solo lectura
export const DEFAULTS = Object.freeze({
  index: path.join(RESOURCES, 'nm_library_index.json'), out: path.join(RESOURCES, 'nm_library_ready.abdmodbank'),
  limit: 50, name: 'Nord Modular G1 (100 % portable)', author: 'ABD',
  description: 'Seleccion de parches Nord Modular G1 cuyos modulos existen todos en el catalogo ABDModular.',
});
// Familias en el orden del reparto equilibrado; las palabras deciden a que familia va cada titulo.
export const FAMILIES = Object.freeze(['Bass', 'Lead', 'Pad', 'Percussion', 'FX', 'Seq', 'Synth']);
const CATEGORIES = [
  ['Bass', /bass|sub|808|b3|moog/i],
  ['Lead', /lead|solo|acid|pluck|arp/i],
  ['Pad', /pad|string|choir|atmosph|ambien|drone|texture|swe/i],
  ['Percussion', /drum|perc|kick|snare|\bhat|clap|tom|conga|shaker|rim/i],
  ['FX', /fx|effect|noise|glitch|weird|chaos|random|vocal|vocoder|delay|reverb|ring|dist/i],
  ['Seq', /seq|sequence|step|pattern|generat|rhythm/i],
];
/** Familia del patch segun palabras del titulo; lo que no encaja queda en Synth. */
export function classify(title) {
  const text = String(title ?? '');
  for (const [name, pattern] of CATEGORIES) if (pattern.test(text)) return name;
  return 'Synth';
}
const titleOf = (file) => path.basename(file, path.extname(file)).replace(/--[0-9a-f]{8}$/i, '') || 'Nord Patch';
// Mismo slug que bankFormat usa para el id: dos titulos distintos pueden colisionar ahi.
const slugOf = (value) => String(value ?? 'patch').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^([0-9])/, 'p$1') || 'patch';
export const normalizeTitle = (text) => String(text ?? '').toLowerCase().replace(/--[0-9a-f]{8}$/i, '')
  .replace(/\.pch$/i, '').replace(/\s+/g, ' ').trim();

/** Catalogo real: specs/modules/*.module.json indexado por id. */
export function loadCatalog(specsDir = path.join(ROOT, 'specs', 'modules')) {
  const catalog = new Map();
  for (const file of fs.readdirSync(specsDir).filter((f) => f.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.join(specsDir, file), 'utf8'));
    if (spec?.id) catalog.set(spec.id, spec);
  }
  return catalog;
}

/** Candidatos desde un indice; guarda la perdida declarada si el indice ya la trae. */
function candidatesFromIndex(indexPath) {
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  const items = (index.patches ?? []).filter((e) => e.ready100 === true && e.path).map((e) => ({
    file: path.join(index.source, e.path), title: titleOf(e.path), folder: e.category,
    declaredLoss: e.cablesLost ?? e.omittedCables ?? e.cableLoss,
  }));
  return { dir: index.source, items, source: 'indice ' + indexPath };
}
const walkPch = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory()
  ? walkPch(path.join(dir, e.name)) : e.isFile() && e.name.toLowerCase().endsWith('.pch') ? [path.join(dir, e.name)] : [])).sort();
function candidatesFromDir(dir) {
  return { dir, items: walkPch(dir).map((file) => ({ file, title: titleOf(file) })), source: 'carpeta ' + dir };
}

/** Titulos de un JSON de colecciones: array, {titles|names|patches} o {collections:[{patches}]}.
 *  Los nombres de coleccion no cuentan como titulos: solo los parches que cuelgan de ellas. */
export function loadTitles(file) {
  const out = new Set();
  const add = (v) => {
    if (typeof v === 'string') out.add(normalizeTitle(v));
    else if (v && typeof v === 'object') add(v.title ?? v.name);
  };
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(add);
    if (!v || typeof v !== 'object') return add(v);
    for (const key of ['titles', 'names', 'patches']) if (Array.isArray(v[key])) v[key].forEach(add);
    for (const key of ['collections', 'items']) if (Array.isArray(v[key])) v[key].forEach(walk);
  };
  walk(JSON.parse(fs.readFileSync(file, 'utf8')));
  return out;
}
/** Reparte el cupo entre familias, en el orden pedido, para que el banco no sea monotematico. */
export function pickSpread(items, limit, order = FAMILIES) {
  const buckets = new Map();
  for (const item of items) {
    const category = item.category ?? classify(item.title);
    if (!buckets.has(category)) buckets.set(category, []);
    buckets.get(category).push({ ...item, category });
  }
  const flow = order.filter((name) => buckets.has(name));
  const picked = [];
  while (picked.length < limit && flow.some((name) => buckets.get(name).length > 0)) {
    for (const name of flow) {
      if (picked.length >= limit) break;
      if (buckets.get(name).length > 0) picked.push(buckets.get(name).shift());
    }
  }
  return picked;
}

/** Convierte los candidatos, descarta los que no salen limpios y devuelve banco + texto. */
export function buildBank({
  items, limit = DEFAULTS.limit, name = DEFAULTS.name, author = DEFAULTS.author,
  description = DEFAULTS.description, catalog = loadCatalog(), now = new Date(),
  cleanOnly = false, categories = FAMILIES, titles = null,
} = {}) {
  const wanted = titles ? items.filter((item) => titles.has(normalizeTitle(titleOf(item.file)))) : items;
  const usedIds = new Set();
  const patches = [];
  const skipped = [];
  // Con --clean-only el filtro real esta al convertir, asi que se recorre la cola entera hasta
  // juntar `limit` parches limpios en vez de quedarse corto con los primeros elegidos.
  const queue = pickSpread(wanted, cleanOnly ? wanted.length : limit, categories);
  for (const item of queue) {
    if (patches.length >= limit) break;
    const title = titleOf(item.file);
    const drop = (reason) => skipped.push({ title, reason });
    if (cleanOnly && Number(item.declaredLoss) > 0) { drop(`${item.declaredLoss} cables perdidos (indice)`); continue; }
    let converted;
    try { converted = importPchToAbdmod(fs.readFileSync(item.file, 'utf8'), catalog, { name: title }); }
    catch (error) { drop(error.message); continue; }
    if (converted.unsupportedObjects.length > 0) { drop(`${converted.unsupportedObjects.length} modulos sin equivalente`); continue; }
    if (cleanOnly && converted.omittedCables !== 0) { drop(`${converted.omittedCables} cables perdidos`); continue; }
    const check = parseAndValidateAbdmod(converted.patch, catalog);
    if (check.ok !== true) { drop(`no valida: ${(check.errors ?? []).slice(0, 2).join(' | ')}`); continue; }
    const baseName = converted.patch.metadata.name;
    let name2 = baseName;
    for (let n = 2; usedIds.has(slugOf(name2)); n += 1) name2 = `${baseName} ${n}`;
    converted.patch.metadata.name = name2;
    usedIds.add(slugOf(name2));
    const family = item.category ?? classify(title);
    patches.push({ patch: converted.patch, category: family, tags: [String(family).toLowerCase(), 'nord'] });
  }
  const bank = createBank({ name, author, description, patches, catalog, now });
  return { bank, text: serializeBank(bank), skipped };
}

export function validateBankText(text, schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'specs', 'schema', 'bank.schema.json'), 'utf8'))) {
  const errors = validateBank(JSON.parse(text), schema);
  if (errors.length > 0) throw new Error(`banco invalido: ${errors.slice(0, 5).join(' | ')}`);
  return true;
}
const USAGE = 'uso: node scripts/build_nm_bank.mjs [--dir <carpeta .pch>] [--index <json>] [--out <ruta>] [--limit N] '
  + '[--name <texto>] [--author <texto>] [--description <texto>] [--clean-only] [--categories <a,b,c>] [--title-list <json>] [--dry]';
const FLAGS = {
  '--dir': 'dir', '--index': 'index', '--out': 'out', '--limit': 'limit', '--name': 'name',
  '--author': 'author', '--description': 'description', '--categories': 'categories', '--title-list': 'titleList',
};

export function run(argv = process.argv.slice(2)) {
  const options = { ...DEFAULTS };
  const extra = { cleanOnly: false, categories: [...FAMILIES], titles: null };
  let dir = '';
  let dry = false;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry') { dry = true; continue; }
    if (flag === '--clean-only') { extra.cleanOnly = true; continue; }
    if (flag === '--help' || flag === '-h') { console.log(USAGE); return 0; }
    const key = FLAGS[flag];
    const value = argv[i + 1];
    if (!key) { console.error(`argumento no reconocido: ${flag}\n${USAGE}`); return 2; }
    if (value === undefined || value.startsWith('--')) { console.error(`falta el valor de ${flag}`); return 2; }
    if (key === 'dir') dir = path.resolve(value);
    else if (key === 'limit') options.limit = Number(value);
    else if (key === 'categories') extra.categories = value.split(',').map((s) => s.trim()).filter(Boolean);
    else if (key === 'titleList') extra.titles = loadTitles(path.resolve(value));
    else options[key] = value;
    i += 1;
  }
  if (!Number.isInteger(options.limit) || options.limit < 1) { console.error('--limit debe ser un entero >= 1'); return 2; }
  if (!extra.categories.length) { console.error('--categories necesita al menos una familia'); return 2; }
  const origin = dir || options.index;
  if (!fs.existsSync(origin)) { console.error(`no existe la fuente: ${origin}`); return 1; }
  const source = dir ? candidatesFromDir(dir) : candidatesFromIndex(options.index);
  const { bank, text, skipped } = buildBank({
    items: source.items, limit: options.limit, name: options.name, author: options.author,
    description: options.description, ...extra,
  });
  validateBankText(text);
  const byCategory = bank.patches.reduce((acc, entry) => ({ ...acc, [entry.category]: (acc[entry.category] ?? 0) + 1 }), {});
  console.log(`fuente: ${source.source} (${source.items.length} candidatos)`);
  console.log(`banco: ${bank.patches.length} parches · ${Object.entries(byCategory).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (extra.cleanOnly) console.log('filtro: solo 100 % de modulos y 0 cables perdidos');
  if (skipped.length > 0) console.log(`omitidos: ${skipped.length} (${skipped.slice(0, 3).map((s) => s.title + ': ' + s.reason).join('; ')})`);
  if (dry) { console.log('dry: no se escribe nada'); return 0; }
  fs.mkdirSync(path.dirname(options.out), { recursive: true });
  fs.writeFileSync(options.out, text, 'utf8');
  console.log(`escrito: ${options.out}`);
  return 0;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = run();
