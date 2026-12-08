import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBank, sha256 } from '../WebUI/src/io/bankFormat.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { validateBank } from './bank_spike.mjs';
import { buildBank, classify, loadCatalog, loadTitles, pickSpread, run, validateBankText } from './build_nm_bank.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SAMPLES = path.join(ROOT, 'docs', 'temp', 'nm_samples');
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'specs', 'schema', 'bank.schema.json'), 'utf8'));
const catalog = loadCatalog();

const sampleItems = () => fs.readdirSync(SAMPLES)
  .filter((file) => file.toLowerCase().endsWith('.pch'))
  .map((file) => ({ file: path.join(SAMPLES, file), title: path.basename(file, '.pch') }));

test('classify reparte los titulos del G1 por familia', () => {
  assert.equal(classify('FME-Bass'), 'Bass');
  assert.equal(classify('AmbiensOrgWAP'), 'Pad');
  assert.equal(classify('CrazyVocoder'), 'FX');
  assert.equal(classify('StepChain'), 'Seq');
  assert.equal(classify('Song Without A Name'), 'Synth');
});

test('pickSpread alterna familias en vez de agotar una sola', () => {
  const items = ['Bass A', 'Bass B', 'Bass C', 'Pad A', 'Pad B', 'FX A', 'FX B'].map((title) => ({ file: title + '.pch', title }));
  const picked = pickSpread(items, 5);
  const counts = picked.reduce((acc, item) => ({ ...acc, [item.category]: (acc[item.category] ?? 0) + 1 }), {});
  assert.equal(picked.length, 5);
  assert.deepEqual(counts, { Bass: 2, Pad: 2, FX: 1 });
});

test('buildBank convierte las muestras reales y respeta el limite', () => {
  const { bank, text, skipped } = buildBank({ items: sampleItems(), limit: 5, catalog });
  assert.equal(skipped.length, 0);
  assert.equal(bank.patches.length, 5);
  assert.equal(parseBank(text).patches.length, 5);
  assert.deepEqual(validateBank(JSON.parse(text), SCHEMA), []);
  for (const entry of bank.patches) {
    assert.equal(entry.patch.format, 'abdmod');
    assert.equal(entry.patch.rack.modules.length > 0, true);
  }
});

test('cada preset del banco valida contra el catalogo y conserva su sha256', () => {
  const { text } = buildBank({ items: sampleItems(), limit: 6, catalog });
  const bank = parseBank(text);
  assert.equal(bank.patches.length, 6);
  for (const entry of bank.patches) {
    const check = parseAndValidateAbdmod(entry.patch, catalog);
    assert.equal(check.ok, true, `patch invalido ${entry.id}: ${(check.errors ?? []).join(' | ')}`);
    assert.equal(entry.sha256, sha256(JSON.stringify(entry.patch)), `sha256 alterado en ${entry.id}`);
    assert.match(entry.id, /^[a-z][a-z0-9_]*$/);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  }
});

test('run escribe el .abdmodbank en --out y el fichero pasa parseBank + esquema', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-bank-'));
  const out = path.join(dir, 'samples.abdmodbank');
  try {
    const code = run(['--dir', SAMPLES, '--out', out, '--limit', '4']);
    assert.equal(code, 0);
    const text = fs.readFileSync(out, 'utf8');
    const bank = parseBank(text);
    assert.equal(bank.patches.length, 4);
    assert.equal(bank.format, 'abdmodbank');
    assert.deepEqual(validateBank(JSON.parse(text), SCHEMA), []);
    assert.equal(validateBankText(text), true);
    for (const entry of bank.patches) {
      assert.equal(parseAndValidateAbdmod(entry.patch, catalog).ok, true);
      assert.equal(entry.sha256, sha256(JSON.stringify(entry.patch)));
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('buildBank descarta las fuentes ilegibles en vez de romper el banco', () => {
  const { bank, skipped } = buildBank({ items: [{ file: path.join(ROOT, 'no-existe.pch'), title: 'Fantasma' }], limit: 3, catalog });
  assert.equal(bank.patches.length, 0);
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /ENOENT|no such file/i);
});

test('cleanOnly deja solo las muestras al 100 % sin cables perdidos', () => {
  const { bank, skipped } = buildBank({ items: sampleItems(), limit: 8, catalog, cleanOnly: true });
  const names = bank.patches.map((entry) => entry.patch.metadata.name).sort();
  assert.deepEqual(names, ['B3bigPG+', 'CommonThief', 'CrazyVocoder', 'FME-Bass', 'FatSquare']);
  assert.equal(skipped.length, 3, 'las muestras con cables perdidos quedan fuera');
  for (const entry of skipped) assert.match(entry.reason, /cables perdidos/);
});

test('una perdida declarada por el indice descarta el candidato antes de convertirlo', () => {
  const items = [{ ...sampleItems()[0], declaredLoss: 2 }, ...sampleItems().slice(1)];
  const { bank, skipped } = buildBank({ items, limit: 2, catalog, cleanOnly: true });
  assert.equal(skipped.filter((entry) => /indice/.test(entry.reason)).length, 1);
  assert.ok(bank.patches.every((entry) => entry.id !== 'ambiensorwap'), 'el declarado no entra');
});

test('categories limita y equilibra el reparto por familia', () => {
  const { bank } = buildBank({ items: sampleItems(), limit: 8, catalog, categories: ['Bass', 'Pad'] });
  const families = bank.patches.map((entry) => entry.category);
  assert.deepEqual([...new Set(families)].sort(), ['Bass', 'Pad'], 'no se cuela ninguna otra familia');
  const count = (name) => families.filter((f) => f === name).length;
  assert.deepEqual([count('Bass'), count('Pad')], [2, 1], 'alterna y no agota una familia antes de la otra');
});

test('title-list cruza los titulos de una coleccion real', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-titles-'));
  const file = path.join(dir, 'collections.json');
  try {
    fs.writeFileSync(file, JSON.stringify({ collections: [{ name: 'G1 Factory presets', patches: ['FATSQUARE.pch'] }] }));
    const titles = loadTitles(file);
    const { bank } = buildBank({ items: sampleItems(), limit: 8, catalog, titles });
    assert.deepEqual(bank.patches.map((entry) => entry.patch.metadata.name), ['FatSquare']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('run falla con codigo 1 cuando la fuente no existe', () => {
  const out = path.join(os.tmpdir(), 'no-deberia-escribirse.abdmodbank');
  assert.equal(run(['--dir', path.join(ROOT, 'docs', 'temp', 'no-existe-esa-carpeta'), '--out', out]), 1);
  assert.equal(fs.existsSync(out), false);
});
