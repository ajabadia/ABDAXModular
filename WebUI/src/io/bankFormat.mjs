export const BANK_FORMAT = 'abdmodbank';
export const BANK_SCHEMA_VERSION = 1;

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;

export function sha256(text) {
  const bytes = new TextEncoder().encode(String(text));
  const length = bytes.length;
  const total = (((length + 9 + 63) >> 6) << 6) >>> 0;
  const buffer = new Uint8Array(total);
  buffer.set(bytes);
  buffer[length] = 0x80;
  const view = new DataView(buffer.buffer);
  view.setUint32(total - 8, Math.floor(length / 0x20000000));
  view.setUint32(total - 4, (length << 3) >>> 0);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + k) >>> 0;
  }
  return h.map((v) => v.toString(16).padStart(8, '0')).join('');
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const slug = (value) => String(value ?? 'patch').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^([0-9])/, 'p$1') || 'patch';
const tags = (value) => [...new Set((Array.isArray(value) ? value : []).map(String).filter(Boolean))];
const same = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

function profileOf(module, catalog) {
  const spec = catalog instanceof Map ? catalog.get(module?.moduleId) : catalog?.[module?.moduleId];
  return module?.export?.profile ?? module?.profile ?? spec?.export?.profile ?? null;
}

export function isPatchPortable(patch, catalog) {
  return (patch?.rack?.modules ?? []).every((module) => {
    const profile = profileOf(module, catalog);
    if (profile) return profile === 'portable';
    return module?.portable !== false && module?.axolotiPortable !== false;
  });
}

function entryOf(input, options = {}, catalog) {
  const source = input?.patch ?? input;
  if (!source || typeof source !== 'object') throw new Error('Patch invalido');
  const metadata = source.metadata ?? {};
  const id = slug(input?.id ?? metadata.id ?? input?.name ?? metadata.name);
  return {
    id,
    name: String(input?.name ?? metadata.name ?? id),
    category: String(options.category ?? input?.category ?? metadata.category ?? 'Uncategorized'),
    tags: tags(options.tags ?? input?.tags ?? metadata.tags),
    favorite: Boolean(options.favorite ?? input?.favorite),
    sha256: sha256(JSON.stringify(source)),
    axolotiPortable: options.axolotiPortable ?? input?.axolotiPortable ?? isPatchPortable(source, catalog),
    patch: clone(source),
  };
}

const stampOf = (value) => {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  if (Number.isNaN(date.getTime())) throw new Error('Fecha invalida');
  return date.toISOString();
};

function sortPatches(bank) {
  bank.patches.sort((a, b) => a.id.localeCompare(b.id));
  return bank;
}

export function createBank({ name = 'ABD Modular Bank', author = 'ABD', description = '', patches = [], catalog, modules, now = new Date() } = {}) {
  const stamp = stampOf(now);
  const bank = {
    format: BANK_FORMAT,
    schemaVersion: BANK_SCHEMA_VERSION,
    metadata: { name: String(name), author: String(author), description: String(description), createdAt: stamp, modifiedAt: stamp },
    patches: [],
  };
  const seen = new Set();
  for (const patch of patches) {
    const entry = entryOf(patch, {}, catalog ?? modules);
    if (seen.has(entry.id)) throw new Error(`Patch duplicado: ${entry.id}`);
    seen.add(entry.id);
    bank.patches.push(entry);
  }
  return sortPatches(bank);
}

export function serializeBank(bank) {
  const output = {
    format: BANK_FORMAT,
    schemaVersion: BANK_SCHEMA_VERSION,
    metadata: {
      name: String(bank?.metadata?.name ?? 'ABD Modular Bank'),
      author: String(bank?.metadata?.author ?? 'ABD'),
      description: String(bank?.metadata?.description ?? ''),
      createdAt: String(bank?.metadata?.createdAt ?? stampOf(new Date())),
      modifiedAt: String(bank?.metadata?.modifiedAt ?? bank?.metadata?.createdAt ?? stampOf(new Date())),
    },
    patches: (bank?.patches ?? []).map((entry) => ({
      id: String(entry.id),
      name: String(entry.name),
      category: String(entry.category),
      tags: tags(entry.tags),
      favorite: entry.favorite === true,
      sha256: sha256(JSON.stringify(entry.patch)),
      axolotiPortable: entry.axolotiPortable === true,
      patch: clone(entry.patch),
    })),
  };
  return `${JSON.stringify(output, null, 2)}\n`;
}

export function parseBank(jsonText) {
  let raw;
  try { raw = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText; } catch (error) { throw new Error(`JSON invalido: ${error.message}`); }
  if (!raw || raw.format !== BANK_FORMAT) throw new Error(`Formato invalido: ${String(raw?.format)}`);
  if (raw.schemaVersion !== BANK_SCHEMA_VERSION) throw new Error(`schemaVersion no soportada: ${String(raw.schemaVersion)}`);
  if (!Array.isArray(raw.patches)) throw new Error('patches debe ser un arreglo');
  const parsed = createBank({
    name: raw.metadata?.name, author: raw.metadata?.author, description: raw.metadata?.description,
    patches: raw.patches, now: raw.metadata?.createdAt,
  });
  parsed.metadata.modifiedAt = String(raw.metadata?.modifiedAt ?? parsed.metadata.createdAt);
  parsed.patches = raw.patches.map((source) => {
    const entry = entryOf(source, { axolotiPortable: source.axolotiPortable === true });
    if (entry.sha256 !== source.sha256) throw new Error(`sha256 no coincide en ${entry.id}`);
    return entry;
  });
  return sortPatches(parsed);
}

export function queryBank(bank, { query = '', category = null, tag = null, onlyFavorites = false, onlyPortable = false } = {}) {
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  const wantedTags = (Array.isArray(tag) ? tag : tag ? [tag] : []).map((value) => String(value).toLowerCase());
  return (bank?.patches ?? []).filter((entry) => {
    const haystack = `${entry.id} ${entry.name} ${entry.category} ${(entry.tags ?? []).join(' ')}`.toLowerCase();
    if (terms.some((term) => !haystack.includes(term))) return false;
    if (category && !same(entry.category, category)) return false;
    if (wantedTags.some((wanted) => !(entry.tags ?? []).some((item) => same(item, wanted)))) return false;
    if (onlyFavorites && entry.favorite !== true) return false;
    if (onlyPortable && entry.axolotiPortable !== true) return false;
    return true;
  });
}

export function upsertBankPatch(bank, patch, { category, tags: nextTags, favorite, axolotiPortable, catalog, now = new Date() } = {}) {
  const candidate = slug(patch?.id ?? patch?.patch?.metadata?.id ?? patch?.patch?.metadata?.name ?? patch?.metadata?.id ?? patch?.metadata?.name);
  const current = (bank.patches ?? []).find((entry) => same(entry.id, candidate));
  const entry = entryOf(patch, { category: category ?? current?.category, tags: nextTags ?? current?.tags, favorite: favorite ?? current?.favorite, axolotiPortable }, catalog);
  const index = bank.patches.findIndex((item) => item.id === entry.id);
  if (index >= 0) bank.patches[index] = entry; else bank.patches.push(entry);
  bank.metadata.modifiedAt = stampOf(now);
  return sortPatches(bank);
}

export function toggleFavorite(bank, patchId) {
  const entry = (bank.patches ?? []).find((item) => same(item.id, patchId));
  if (entry) {
    entry.favorite = !entry.favorite;
    bank.metadata.modifiedAt = stampOf(new Date());
  }
  return bank;
}

export function removeBankPatch(bank, patchId) {
  const before = bank.patches.length;
  bank.patches = bank.patches.filter((entry) => !same(entry.id, patchId));
  if (bank.patches.length !== before) bank.metadata.modifiedAt = stampOf(new Date());
  return bank;
}
