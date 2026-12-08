/**
 * Parser puro de afinaciones Scala (.scl) y mapas de teclado (.kbm).
 * Sin dependencias de Node/DOM. Devuelve tablas V/Oct relativas a C4 (MIDI 60 = 0V).
 */

const isComment = (line) => /^\s*!/.test(line);
const clean = (line) => String(line ?? '').replace(/\s+!.*$/, '').trim();

const parsePitch = (token) => {
  const t = clean(token).split(/\s+/)[0];
  if (!t) return NaN;
  if (/^-?\d+\/-?\d+$/.test(t)) { // ratio n/d
    const [n, d] = t.split('/').map(Number);
    if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0 || n <= 0) return NaN;
    return 1200 * Math.log2(n / d);
  }
  if (/^-?\d+\.\d*$/.test(t)) { // cents (has decimal point)
    const c = Number(t);
    return Number.isFinite(c) ? c : NaN;
  }
  if (/^-?\d+$/.test(t)) { // integer without dot: integer ratio (Scala spec) e.g. "2" = 2/1
    const n = Number(t);
    if (!Number.isFinite(n) || n <= 0) return NaN;
    return 1200 * Math.log2(n);
  }
  return NaN;
};

/** Parsea un archivo Scala .scl. Lanza Error con mensaje claro si es invalido. */
export function parseScl(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const items = [];
  for (const line of lines) {
    if (isComment(line)) continue;
    const v = clean(line);
    if (v === '') continue;
    items.push(v);
  }
  if (items.length < 2) throw new Error('scl: missing description or count');
  const description = items[0];
  const countToken = items[1].split(/\s+/)[0];
  if (!/^\d+$/.test(countToken)) throw new Error(`scl: invalid degree count "${items[1]}"`);
  const count = Number(countToken);
  if (count < 0) throw new Error('scl: negative degree count');
  const pitchLines = items.slice(2);
  if (pitchLines.length !== count) {
    throw new Error(`scl: degree count ${count} but found ${pitchLines.length} pitches`);
  }
  const cents = pitchLines.map((line, i) => {
    const c = parsePitch(line);
    if (!Number.isFinite(c)) throw new Error(`scl: invalid pitch "${line}" at degree ${i + 1}`);
    return c;
  });
  for (let i = 1; i < cents.length; i += 1) {
    if (cents[i] <= cents[i - 1]) throw new Error(`scl: pitches must be ascending at degree ${i + 1}`);
  }
  return { description, count, cents };
}

const parseIntLine = (v, label) => {
  const t = clean(v).split(/\s+/)[0];
  if (!/^-?\d+$/.test(t)) throw new Error(`kbm: invalid ${label} "${v}"`);
  return Number(t);
};

const parseFloatLine = (v, label) => {
  const t = clean(v).split(/\s+/)[0];
  if (!/^-?\d+(\.\d+)?$/.test(t)) throw new Error(`kbm: invalid ${label} "${v}"`);
  return Number(t);
};

/** Parsea un mapa de teclado .kbm. Lanza Error con mensaje claro si es invalido. */
export function parseKbm(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const items = [];
  for (const line of lines) {
    if (isComment(line)) continue;
    const v = clean(line);
    if (v === '') continue;
    items.push(v);
  }
  if (items.length < 7) throw new Error('kbm: incomplete header');
  const mapSize = parseIntLine(items[0], 'map size');
  if (mapSize < 0) throw new Error('kbm: negative map size');
  const firstMidi = parseIntLine(items[1], 'first MIDI note');
  const lastMidi = parseIntLine(items[2], 'last MIDI note');
  const middleNote = parseIntLine(items[3], 'middle note');
  const referenceNote = parseIntLine(items[4], 'reference note');
  const referenceFreq = parseFloatLine(items[5], 'reference frequency');
  if (!(referenceFreq > 0)) throw new Error('kbm: reference frequency must be > 0');
  const octaveDegree = parseIntLine(items[6], 'octave degree');
  const mapLines = items.slice(7);
  if (mapLines.length !== mapSize) {
    throw new Error(`kbm: map size ${mapSize} but found ${mapLines.length} entries`);
  }
  const mapping = mapLines.map((line, i) => {
    const t = clean(line).split(/\s+/)[0].toLowerCase();
    if (t === 'x') return null;
    if (!/^-?\d+$/.test(t)) throw new Error(`kbm: invalid map entry "${line}" at ${i}`);
    return Number(t);
  });
  return { mapSize, firstMidi, lastMidi, middleNote, referenceNote, referenceFreq, octaveDegree, mapping };
}

const centsForDegree = (scl, degree) => {
  const n = scl.count;
  if (n === 0) return degree * 1200;
  const octaves = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  const base = idx === 0 ? 0 : scl.cents[idx - 1];
  const octaveCents = scl.cents.length > 0 ? scl.cents[n - 1] : 1200;
  return octaves * octaveCents + base;
};

const defaultKbm = (scl) => {
  const n = Math.max(1, scl.count);
  return {
    mapSize: n, firstMidi: 0, lastMidi: 127, middleNote: 60, referenceNote: 69,
    referenceFreq: 440, octaveDegree: scl.count, mapping: Array.from({ length: n }, (_, i) => i),
  };
};

const resolveDegree = (kbm, note) => {
  if (kbm.mapSize === 0) return note - kbm.middleNote; // linear
  const offset = note - kbm.middleNote;
  const idx = ((offset % kbm.mapSize) + kbm.mapSize) % kbm.mapSize;
  const octaves = Math.floor(offset / kbm.mapSize);
  const mapped = kbm.mapping[idx];
  if (mapped === null || mapped === undefined) return null;
  return octaves * kbm.octaveDegree + mapped;
};

/**
 * Genera una tabla de 128 valores (V/Oct) relativos a C4 (MIDI 60 = 0.0 V).
 * Por defecto mapeo 1:1 con referencia MIDI 69 = 440 Hz si no se pasa .kbm.
 */
export function buildScalaTuningTable(scl, kbm = null) {
  if (!scl || !Array.isArray(scl.cents) || !Number.isFinite(scl.count)) {
    throw new Error('scala: invalid scl');
  }
  const k = kbm ?? defaultKbm(scl);
  const refDegree = resolveDegree(k, k.referenceNote);
  const refCents = refDegree === null ? 0 : centsForDegree(scl, refDegree);
  const c4Degree = resolveDegree(k, 60);
  // Fallback: if C4 unmapped, derive C4 from reference note via 12TET distance.
  const c4Cents = c4Degree !== null
    ? centsForDegree(scl, c4Degree)
    : refCents + (60 - k.referenceNote) * 100;
  const c4Freq = k.referenceFreq * Math.pow(2, (c4Cents - refCents) / 1200);

  const out = new Float32Array(128);
  for (let note = 0; note < 128; note += 1) {
    const deg = resolveDegree(k, note);
    if (deg === null) { out[note] = (note - 60) / 12; continue; } // unmapped -> 12TET fallback
    const cents = centsForDegree(scl, deg);
    const freq = k.referenceFreq * Math.pow(2, (cents - refCents) / 1200);
    out[note] = Math.log2(freq / c4Freq);
  }
  // Force exact anchor at C4 when mapped.
  if (c4Degree !== null) out[60] = 0;
  return out;
}
