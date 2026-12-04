// Audita los objetos .axo originales frente al indice Ksoloti y los manifiestos.
// Solo usa modulos node:*; no escribe en Source/, WebUI/, specs/ ni ROADMAP.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_AXO_ROOT = 'C:/Users/ajaba/Downloads/axoloti/axoloti-master/objects';
export const FALLBACK_AXO_ROOT = 'C:/Users/ajaba/ksoloti/1.1.0/axoloti-factory/objects';
export const INDEX_FILE = path.join(root, 'specs', 'ksoloti', 'ksoloti_index.json');
export const MODULES_DIR = path.join(root, 'specs', 'modules');
export const DOC_FILE = path.join(root, 'docs', 'axoloti-vs-ksoloti.md');

const decodeXml = (value) =>
  String(value)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

export const toPosix = (value) => String(value).split(String.fromCharCode(92)).join('/');
export const code = (value) => String.fromCharCode(96) + value + String.fromCharCode(96);

export function relativeObjectPath(sourcePath) {
  const normalized = toPosix(sourcePath);
  const marker = normalized.lastIndexOf('/objects/');
  const relative = marker >= 0 ? normalized.slice(marker + 9) : normalized;
  return relative.replace(/\.axo$/i, '');
}

function scanAxoFiles(dir, base = dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries)
  {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
    {
      scanAxoFiles(full, base, out);
    }
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.axo'))
    {
      out.push({ full, relativePath: relativeObjectPath(path.relative(base, full)) });
    }
  }
  return out;
}

function sectionBody(text, section) {
  const match = text.match(new RegExp(`<${section}>([\\s\\S]*?)</${section}>`));
  return match ? match[1] : '';
}

function parsePorts(text, section) {
  const ports = [];
  const body = sectionBody(text, section);
  const pattern = /<([A-Za-z0-9_.]+)\b[^>]*\bname="([^"]*)"/g;
  for (const match of body.matchAll(pattern))
  {
    ports.push({ tag: match[1], name: decodeXml(match[2]) });
  }
  return ports.sort((a, b) => a.name.localeCompare(b.name) || a.tag.localeCompare(b.tag));
}

export function parseAxo(file, relativePath) {
  const text = fs.readFileSync(file, 'utf8');
  const opening = text.match(/<obj\.([A-Za-z0-9_.]+)\b[^>]*>/);
  if (!opening) return null;
  const start = text.indexOf(opening[0]);
  const end = text.indexOf(`</obj.${opening[1]}>`, start);
  const block = end >= 0 ? text.slice(start, end) : text.slice(start);
  const idMatch = opening[0].match(/\bid="([^"]*)"/);
  const id = decodeXml(idMatch ? idMatch[1] : path.posix.basename(relativePath));
  return {
    id,
    kind: opening[1],
    relativePath: toPosix(relativePath).replace(/\.axo$/i, ''),
    inlets: parsePorts(block, 'inlets'),
    outlets: parsePorts(block, 'outlets'),
    params: parsePorts(block, 'params'),
  };
}

function addToCatalog(catalog, entry) {
  const add = (map, key) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  };
  add(catalog.byPath, entry.relativePath);
  add(catalog.byId, entry.id);
  add(catalog.byBase, String(entry.id).split('/').pop());
}

export function buildAxoCatalog(axoRoot) {
  const catalog = { byPath: new Map(), byId: new Map(), byBase: new Map(), entries: [], skipped: [] };
  for (const file of scanAxoFiles(axoRoot))
  {
    const entry = parseAxo(file.full, file.relativePath);
    if (!entry)
    {
      catalog.skipped.push(file.relativePath);
      continue;
    }
    catalog.entries.push(entry);
    addToCatalog(catalog, entry);
  }
  return catalog;
}

export function buildIndexCatalog(index) {
  const catalog = { byPath: new Map(), byId: new Map(), byBase: new Map(), entries: [] };
  for (const raw of index)
  {
    const entry = {
      ...raw,
      id: decodeXml(raw.id),
      relativePath: relativeObjectPath(raw.sourcePath),
      inlets: raw.inlets ?? [],
      outlets: raw.outlets ?? [],
      params: raw.params ?? [],
    };
    catalog.entries.push(entry);
    addToCatalog(catalog, entry);
  }
  return catalog;
}

export function resolveObject(catalog, type) {
  const name = decodeXml(String(type ?? ''));
  if (!name) return [];
  return catalog.byPath.get(name) ?? catalog.byId.get(name) ?? catalog.byBase.get(name.split('/').pop()) ?? [];
}

function entryKey(entry) {
  return entry.relativePath;
}

function comparePortList(left, right) {
  const normalize = (ports) => ports.map((port) => `${port.name}:${port.tag}`).sort();
  const a = normalize(left);
  const b = normalize(right);
  return {
    equal: a.length === b.length && a.every((value, index) => value === b[index]),
    missingInAxo: left.filter((port) => !right.some((candidate) => candidate.name === port.name && candidate.tag === port.tag)),
    extraInAxo: right.filter((port) => !left.some((candidate) => candidate.name === port.name && candidate.tag === port.tag)),
  };
}

export function comparePorts(indexEntry, axoEntry) {
  const inlets = comparePortList(indexEntry.inlets, axoEntry.inlets);
  const outlets = comparePortList(indexEntry.outlets, axoEntry.outlets);
  return {
    equal: inlets.equal && outlets.equal,
    inlets,
    outlets,
    missingInAxo: [...inlets.missingInAxo, ...outlets.missingInAxo],
    extraInAxo: [...inlets.extraInAxo, ...outlets.extraInAxo],
  };
}

export function loadPortableModules() {
  return fs.readdirSync(MODULES_DIR)
    .filter((name) => name.endsWith('.module.json'))
    .sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(MODULES_DIR, name), 'utf8')))
    .filter((manifest) => (manifest.export?.profile ?? 'portable') === 'portable');
}

export function listLines(items, formatter = (value) => '- ' + code(value)) {
  return items.length ? items.map(formatter).join('\n') : '- Ninguno.';
}
