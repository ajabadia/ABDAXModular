import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { bankEntry, buildBank, searchBank, sha256, validateBank } from './bank_spike.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'schema', 'bank.schema.json'), 'utf8'));
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const fixtureDir = path.join(root, 'specs', 'fixtures');
// Set fijo de 5 fixtures: verifica la mecanica del banco sin depender del banco de fabrica.
const FIXTURE_SLUGS = ['classic_mono_bass', 'dub_chord_echo', 'fm_metallic_perc', 'lfo_sweep_pad', 'pwm_acid_lead'];
const fixturePaths = FIXTURE_SLUGS.map((slug) => path.join(fixtureDir, `${slug}.abdmod`));
const NOW = new Date('2026-12-03T09:00:00Z');
const bank = buildBank({
  files: fixturePaths,
  catalog,
  name: 'Fixtures Bank',
  author: 'ABD',
  description: 'Banco de prueba',
  now: NOW,
});

test('el banco agrupa los 5 fixtures con ids, metadatos y patch .abdmod completo', () => {
  assert.equal(bank.format, 'abdmodbank');
  assert.equal(bank.schemaVersion, 1);
  assert.deepEqual(bank.metadata, {
    name: 'Fixtures Bank',
    author: 'ABD',
    description: 'Banco de prueba',
    createdAt: '2026-12-03T09:00:00.000Z',
    modifiedAt: '2026-12-03T09:00:00.000Z',
  });
  assert.deepEqual(
    bank.patches.map((entry) => entry.id),
    ['classic_mono_bass', 'dub_chord_echo', 'fm_metallic_perc', 'lfo_sweep_pad', 'pwm_acid_lead'],
    'las fichas deben salir ordenadas por id',
  );
  for (const entry of bank.patches) {
    const source = JSON.parse(fs.readFileSync(path.join(fixtureDir, `${entry.id}.abdmod`), 'utf8'));
    assert.equal(entry.name, source.metadata.name);
    assert.equal(entry.category, source.metadata.category);
    assert.deepEqual(entry.tags, source.metadata.tags);
    assert.equal(entry.favorite, false);
    assert.equal(entry.patch.format, 'abdmod');
    assert.equal(entry.patch.schemaVersion, 1);
    assert.deepEqual(entry.patch, source, 'el patch debe viajar completo y sin transformar');
  }
});

test('el sha256 de cada ficha coincide con los bytes reales del .abdmod', () => {
  for (const entry of bank.patches) {
    const bytes = fs.readFileSync(path.join(fixtureDir, `${entry.id}.abdmod`));
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.equal(entry.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
    assert.equal(entry.sha256, sha256(bytes));
  }
  assert.notEqual(bank.patches[0].sha256, bank.patches[1].sha256);
});

test('axolotiPortable sigue resolveExport: fixtures hardware-ready y dub_chord_echo no', () => {
  for (const entry of bank.patches) {
    const expected = resolveExport({ catalog, patch: entry.patch }).status !== 'desktop_only';
    assert.equal(entry.axolotiPortable, expected, `${entry.id}: axolotiPortable no coincide con resolveExport`);
  }
  const hardwareReady = ['classic_mono_bass', 'fm_metallic_perc', 'lfo_sweep_pad', 'pwm_acid_lead'];
  for (const entry of bank.patches.filter((item) => hardwareReady.includes(item.id))) {
    assert.equal(entry.axolotiPortable, true, `${entry.id}: se esperaba exportable`);
  }
  assert.equal(bank.patches.find((entry) => entry.id === 'dub_chord_echo').axolotiPortable, false);
  const text = JSON.stringify({
    format: 'abdmod',
    schemaVersion: 1,
    metadata: { name: 'Chorus Solo', category: 'FX', tags: [] },
    rack: { rowWidthHp: 84, modules: [{ instanceId: 'm_fx', moduleId: 'chorus', row: 0, hpPos: 0, params: {} }] },
    cables: [],
  });
  const desktopCatalog = new Map(catalog);
  desktopCatalog.set('chorus', JSON.parse(fs.readFileSync(path.join(root, 'specs', 'wave4', 'chorus.module.json'), 'utf8')));
  assert.equal(bankEntry({ file: 'chorus_solo.abdmod', text, catalog: desktopCatalog }).axolotiPortable, false);
});

test('busqueda por query (nombre y tags), categoria y flags de favorito/axoloti', () => {
  const ids = (entries) => entries.map((entry) => entry.id);
  assert.deepEqual(ids(searchBank(bank, { query: 'bass' })), ['classic_mono_bass', 'fm_metallic_perc']);
  assert.deepEqual(ids(searchBank(bank, { query: 'METALLIC' })), ['fm_metallic_perc']);
  assert.deepEqual(ids(searchBank(bank, { query: 'ladder' })), ['classic_mono_bass'], 'las tags entran en query');
  assert.deepEqual(ids(searchBank(bank, { query: 'mono ladder' })), ['classic_mono_bass']);
  assert.deepEqual(ids(searchBank(bank, { query: 'acid', category: 'Lead' })), ['pwm_acid_lead']);
  assert.deepEqual(ids(searchBank(bank, { query: 'acid', category: 'bass' })), []);
  assert.deepEqual(ids(searchBank(bank, { query: 'pad', category: 'pad' })), ['lfo_sweep_pad']);
  assert.deepEqual(ids(searchBank(bank, { query: 'no-existe' })), []);

  const marked = structuredClone(bank);
  marked.patches.find((entry) => entry.id === 'lfo_sweep_pad').favorite = true;
  marked.patches.find((entry) => entry.id === 'pwm_acid_lead').axolotiPortable = false;
  assert.deepEqual(ids(searchBank(marked, { onlyFavorites: true })), ['lfo_sweep_pad']);
  assert.deepEqual(
    ids(searchBank(marked, { onlyPortable: true })),
    ['classic_mono_bass', 'fm_metallic_perc', 'lfo_sweep_pad'],
  );
  assert.deepEqual(ids(searchBank(marked, { query: 'pad', onlyFavorites: true })), ['lfo_sweep_pad']);
});

test('el banco generado valida contra specs/schema/bank.schema.json', () => {
  assert.deepEqual(validateBank(bank, schema), []);
});

test('el validador rechaza sha256 roto, campos ausentes, extras y tipos erroneos', () => {
  const corrupt = structuredClone(bank);
  corrupt.patches[0].sha256 = 'abc123';
  assert.ok(validateBank(corrupt, schema).some((error) => error.includes('sha256')));

  const missing = structuredClone(bank);
  delete missing.patches[1].name;
  assert.ok(validateBank(missing, schema).some((error) => error.includes('name')));

  const extra = structuredClone(bank);
  extra.patches[0].extra = true;
  assert.ok(validateBank(extra, schema).some((error) => error.includes('extra')));

  const wrongType = structuredClone(bank);
  wrongType.patches[2].favorite = 'yes';
  assert.ok(validateBank(wrongType, schema).some((error) => error.includes('favorite')));

  const wrongVersion = structuredClone(bank);
  wrongVersion.schemaVersion = 2;
  assert.ok(validateBank(wrongVersion, schema).some((error) => error.includes('schemaVersion')));

  const repeated = structuredClone(bank);
  repeated.patches[0].tags.push(repeated.patches[0].tags[0]);
  assert.ok(validateBank(repeated, schema).length > 0, 'tags duplicadas deben fallar');
});

test('schema y scripts nuevos: LF puro, sin BOM y por debajo de 200 lineas', () => {
  for (const relative of ['specs/schema/bank.schema.json', 'scripts/bank_spike.mjs', 'scripts/bank_spike.test.mjs']) {
    const bytes = fs.readFileSync(path.join(root, relative));
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative} usa CRLF`);
    assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false, `${relative} tiene BOM`);
    if (relative.endsWith('.mjs')) {
      assert.ok(text.split('\n').length - 1 < 200, `${relative} supera las 200 lineas`);
    }
  }
});
