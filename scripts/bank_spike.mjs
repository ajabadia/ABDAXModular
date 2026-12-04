// Spike del gestor de bancos .abdmodbank (Fase 2): construccion, integridad sha256,
// readiness de export y busqueda/filtrado. Solo dependencias node:* y el resolutor comun.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';

export const BANK_FORMAT = 'abdmodbank';
export const BANK_SCHEMA_VERSION = 1;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const slugOf = (file) => path.basename(file).replace(/\.abdmod$/i, '').toLowerCase();

export const sha256 = (content) => crypto.createHash('sha256').update(content).digest('hex');

/** Ficha de banco de un patch: copia metadatos, huella del fichero y portabilidad hardware. */
export function bankEntry({ file = 'patch.abdmod', text, bytes = Buffer.from(text, 'utf8'), catalog, favorite = false }) {
  const patch = JSON.parse(text);
  const metadata = patch.metadata ?? {};
  const tags = Array.isArray(metadata.tags) ? [...metadata.tags] : [];
  return {
    id: slugOf(file),
    name: metadata.name ?? slugOf(file),
    category: metadata.category ?? 'Uncategorized',
    tags,
    favorite: favorite === true || tags.includes('favorite'),
    sha256: sha256(bytes),
    axolotiPortable: resolveExport({ catalog, patch }).status !== 'desktop_only',
    patch,
  };
}

/** Construye el .abdmodbank con las fichas ordenadas por id y fechas deterministas si se pasan. */
export function buildBank({
  files,
  catalog,
  name = 'ABD Modular Bank',
  author = 'ABD',
  description = 'Banco generado por bank_spike',
  now = new Date(),
  favorites = [],
} = {}) {
  const patches = files
    .map((file) => {
      const bytes = fs.readFileSync(file);
      return bankEntry({
        file,
        bytes,
        text: bytes.toString('utf8'),
        catalog,
        favorite: favorites.includes(slugOf(file)),
      });
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const stamp = now.toISOString();
  return {
    format: BANK_FORMAT,
    schemaVersion: BANK_SCHEMA_VERSION,
    metadata: { name, author, description, createdAt: stamp, modifiedAt: stamp },
    patches,
  };
}

/** Busqueda por texto (nombre + tags, todos los terminos) con filtros de categoria y flags. */
export function searchBank(bank, { query = '', category = null, onlyFavorites = false, onlyPortable = false } = {}) {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  return (bank?.patches ?? []).filter((entry) => {
    const haystack = `${entry.name} ${(entry.tags ?? []).join(' ')}`.toLowerCase();
    if (terms.some((term) => !haystack.includes(term))) return false;
    if (category && String(entry.category).toLowerCase() !== String(category).toLowerCase()) return false;
    if (onlyFavorites && entry.favorite !== true) return false;
    if (onlyPortable && entry.axolotiPortable !== true) return false;
    return true;
  });
}

const typeOk = (value, type) => {
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
};

/** Validador del subconjunto draft-07 que usa bank.schema.json (sin dependencias externas). */
export function validateBank(value, schema, at = '$', errors = []) {
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${at}: se esperaba ${JSON.stringify(schema.const)}`);
  }
  if (schema.type && !typeOk(value, schema.type)) {
    errors.push(`${at}: se esperaba tipo ${schema.type}`);
    return errors;
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${at}: longitud ${value.length} < ${schema.minLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${at}: no cumple ${schema.pattern}`);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${at}: ${value} < ${schema.minimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.uniqueItems) {
      const seen = new Set();
      value.forEach((item, i) => {
        const key = JSON.stringify(item);
        if (seen.has(key)) errors.push(`${at}[${i}]: elemento duplicado`);
        seen.add(key);
      });
    }
    if (schema.items) value.forEach((item, i) => validateBank(item, schema.items, `${at}[${i}]`, errors));
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push(`${at}.${key}: falta`);
    }
    const properties = schema.properties ?? {};
    for (const [key, child] of Object.entries(value)) {
      if (properties[key]) validateBank(child, properties[key], `${at}.${key}`, errors);
      else if (schema.additionalProperties === false) errors.push(`${at}.${key}: propiedad no declarada`);
    }
  }
  return errors;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dir = path.join(root, 'specs', 'fixtures');
  const files = fs.readdirSync(dir).filter((file) => file.endsWith('.abdmod')).map((file) => path.join(dir, file));
  const bank = buildBank({ files, catalog: loadCatalog(path.join(root, 'specs', 'modules')) });
  console.log(`${bank.format} v${bank.schemaVersion}: ${bank.patches.length} patches (${bank.metadata.name})`);
  for (const entry of bank.patches) {
    console.log(`  ${entry.id.padEnd(20)} ${entry.category.padEnd(12)} axoloti=${entry.axolotiPortable} sha256=${entry.sha256.slice(0, 12)}...`);
  }
}
