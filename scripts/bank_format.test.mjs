import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  BANK_FORMAT, BANK_SCHEMA_VERSION, createBank, serializeBank, parseBank, queryBank,
  upsertBankPatch, toggleFavorite, removeBankPatch, isPatchPortable, sha256,
} from '../WebUI/src/io/bankFormat.mjs';
import { validateBank } from './bank_spike.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const schema = JSON.parse(fs.readFileSync(`${root}/specs/schema/bank.schema.json`, 'utf8'));
const file = fileURLToPath(new URL('../WebUI/src/io/bankFormat.mjs', import.meta.url));
const NOW = new Date('2026-12-03T12:00:00Z');
const patch = (name, category, tags, modules, extra = {}) => ({
  format: 'abdmod', schemaVersion: 1,
  metadata: { name, category, tags },
  engine: { polyphonyVoices: 4 },
  rack: { rowWidthHp: 84, modules },
  cables: [],
  ...extra,
});
const bass = patch('Mono Bass', 'Bass', ['ladder', 'mono'], [
  { instanceId: 'm1', moduleId: 'vco', profile: 'portable', params: {} },
]);
const lead = patch('Acid Lead', 'Lead', ['acid'], [
  { instanceId: 'm1', moduleId: 'vco', export: { profile: 'portable' }, params: {} },
]);
const convolution = patch('Convolution FX', 'FX', ['reverb'], [
  { instanceId: 'm1', moduleId: 'convolution', profile: 'desktop_only', params: {} },
]);
const catalog = new Map([['vco', { export: { profile: 'portable' } }], ['convolution', { export: { profile: 'desktop_only' } }]]);

test('crea el banco con metadatos, ids, sha256 y portabilidad de los modulos', () => {
  const bank = createBank({ name: 'Bank', author: 'ABD', description: 'Prueba', patches: [lead, bass, convolution], now: NOW });
  assert.equal(bank.format, BANK_FORMAT);
  assert.equal(bank.schemaVersion, BANK_SCHEMA_VERSION);
  assert.deepEqual(bank.metadata, {
    name: 'Bank', author: 'ABD', description: 'Prueba',
    createdAt: '2026-12-03T12:00:00.000Z', modifiedAt: '2026-12-03T12:00:00.000Z',
  });
  assert.deepEqual(bank.patches.map((entry) => entry.id), ['acid_lead', 'convolution_fx', 'mono_bass']);
  for (const entry of bank.patches) {
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.equal(entry.sha256, crypto.createHash('sha256').update(JSON.stringify(entry.patch)).digest('hex'));
  }
  assert.deepEqual(bank.patches.map((entry) => entry.axolotiPortable), [true, false, true]);
  assert.equal(isPatchPortable(convolution, catalog), false);
  assert.equal(isPatchPortable({ rack: { modules: [{ moduleId: 'convolution' }] } }, catalog), false, 'usa el catalogo si el patch no trae perfil');
  assert.equal(sha256('abc'), crypto.createHash('sha256').update('abc').digest('hex'));
});

test('serializeBank y parseBank hacen round-trip sin perder patches ni hashes', () => {
  const bank = createBank({ name: 'Round Trip', author: 'ABD', patches: [bass, convolution], now: NOW });
  const text = serializeBank(bank);
  assert.ok(text.endsWith('\n'));
  assert.equal(JSON.parse(text).format, 'abdmodbank');
  const parsed = parseBank(text);
  assert.deepEqual(parsed, bank);
  assert.equal(serializeBank(parsed), text);
  assert.equal(parsed.patches.find((entry) => entry.id === 'convolution_fx').axolotiPortable, false, 'parseBank conserva la portabilidad serializada');
  assert.throws(() => parseBank(text.replace('"abdmodbank"', '"other"')), /Formato invalido/);
  const corrupt = JSON.parse(text);
  corrupt.patches[0].sha256 = '0'.repeat(64);
  assert.throws(() => parseBank(JSON.stringify(corrupt)), /sha256 no coincide/);
});

test('queryBank filtra por texto, categoria, tag, favoritos y portabilidad', () => {
  const bank = createBank({ name: 'Query', author: 'ABD', patches: [bass, lead, convolution], catalog, now: NOW });
  const ids = (entries) => entries.map((entry) => entry.id);
  assert.deepEqual(ids(queryBank(bank, { query: 'acid' })), ['acid_lead']);
  assert.deepEqual(ids(queryBank(bank, { query: 'ladder mono' })), ['mono_bass']);
  assert.deepEqual(ids(queryBank(bank, { category: 'lead' })), ['acid_lead']);
  assert.deepEqual(ids(queryBank(bank, { tag: 'reverb' })), ['convolution_fx']);
  assert.deepEqual(ids(queryBank(bank, { tag: ['mono', 'ladder'] })), ['mono_bass']);
  assert.deepEqual(ids(queryBank(bank, { onlyPortable: true })), ['acid_lead', 'mono_bass']);
  toggleFavorite(bank, 'mono_bass');
  assert.deepEqual(ids(queryBank(bank, { onlyFavorites: true })), ['mono_bass']);
  assert.deepEqual(ids(queryBank(bank, { query: 'bass', onlyPortable: true, category: 'bass' })), ['mono_bass']);
  assert.deepEqual(ids(queryBank(bank, { query: 'bass', onlyPortable: true, category: 'lead' })), []);
  assert.deepEqual(ids(queryBank(bank, { tag: 'acid', onlyPortable: false })), ['acid_lead']);
});

test('upsertBankPatch agrega y actualiza; toggleFavorite y removeBankPatch mutan el banco', () => {
  const bank = createBank({ name: 'Edit', author: 'ABD', patches: [bass], catalog, now: NOW });
  upsertBankPatch(bank, lead, { category: 'Lead', tags: ['acid', 'live'], favorite: true, axolotiPortable: false, catalog, now: new Date('2026-12-03T13:00:00Z') });
  assert.deepEqual(bank.patches.map((entry) => entry.id), ['acid_lead', 'mono_bass']);
  assert.equal(bank.metadata.modifiedAt, '2026-12-03T13:00:00.000Z');
  assert.deepEqual(bank.patches[0].tags, ['acid', 'live']);
  assert.equal(bank.patches[0].favorite, true);
  assert.equal(bank.patches[0].axolotiPortable, false, 'respeta la portabilidad explicita del llamador');

  upsertBankPatch(bank, lead, { category: 'Lead FX', catalog, now: new Date('2026-12-03T14:00:00Z') });
  assert.equal(bank.patches.length, 2, 'actualizar no duplica');
  assert.equal(bank.patches[0].category, 'Lead FX');
  assert.deepEqual(bank.patches[0].tags, ['acid', 'live'], 'conserva tags al actualizar');
  assert.equal(bank.patches[0].favorite, true, 'conserva favorito al actualizar');

  toggleFavorite(bank, 'acid_lead');
  assert.equal(bank.patches[0].favorite, false);
  toggleFavorite(bank, 'mono_bass');
  assert.equal(bank.patches[1].favorite, true);
  assert.deepEqual(queryBank(bank, { onlyFavorites: true }).map((entry) => entry.id), ['mono_bass']);

  removeBankPatch(bank, 'acid_lead');
  assert.deepEqual(bank.patches.map((entry) => entry.id), ['mono_bass']);
  assert.equal(bank.patches.length, 1);
});

test('serializeBank valida contra specs/schema/bank.schema.json', () => {
  const bank = createBank({ name: 'Schema Bank', author: 'ABD', patches: [bass, lead, convolution], catalog, now: NOW });
  assert.deepEqual(validateBank(JSON.parse(serializeBank(bank)), schema), []);
});

test('higiene: menos de 200 lineas, LF puro y sin BOM', () => {
  for (const relative of ['WebUI/src/io/bankFormat.mjs', 'scripts/bank_format.test.mjs']) {
    const bytes = fs.readFileSync(`${root}/${relative}`);
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative} usa CRLF`);
    assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false, `${relative} tiene BOM`);
    assert.ok(text.split('\n').length - 1 < 200, `${relative} supera 200 lineas`);
  }
  const source = fs.readFileSync(file, 'utf8');
  assert.equal(/from\s+['"](?:node:)?(?:fs|path|dom)/.test(source), false, 'no debe depender de fs/path/DOM');
  assert.equal(/\b(document|window)\b/.test(source), false, 'no debe tocar DOM');
});
