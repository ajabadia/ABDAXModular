import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFormatImporterRegistry } from '../../ABDBankManager/packages/workspace/src/index.js';
import {
  MODULAR_BUILT_IN_BANKS,
  MODULAR_SLOT_LIMIT,
  createNewModularBank,
  deleteModularBank,
  readModularBankPatches,
  saveCurrentRackToBank,
  swapModularUserPresets,
  updateModularUserPreset,
} from '../WebUI/src/ui/modularBankIoAdapter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMemDriver() {
  const files = new Map();
  return {
    files,
    async writeFileAtomic(relPath, content) { files.set(relPath, String(content)); return { ok: true }; },
    async readFile(relPath) { return files.has(relPath) ? { ok: true, content: files.get(relPath) } : { ok: false }; },
    async deleteFile(relPath) { files.delete(relPath); return { ok: true }; },
    async deleteItem(relPath) { files.delete(relPath); return { ok: true }; },
  };
}

test('formatImporterRegistry detects factory_essentials.abdmodbank as abd-modular with metadata fallback', () => {
  const registry = createFormatImporterRegistry();
  const fixturePath = path.join(ROOT, 'specs', 'fixtures', 'factory_essentials.abdmodbank');
  const bytes = new Uint8Array(fs.readFileSync(fixturePath));
  const raw = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  const decoded = registry.decodeFile(bytes, { name: 'factory_essentials.abdmodbank', ext: '.abdmodbank' });
  assert.equal(decoded.formatId, 'abdmodbank');
  assert.equal(decoded.modelId, 'abd-modular');
  assert.equal(decoded.confidence, 'high');
  assert.equal(decoded.bankName, raw.metadata.name);
  assert.equal(decoded.author, raw.metadata.author);
  assert.equal(decoded.description, raw.metadata.description);
});

test('modularBankIoAdapter parses all 4 MODULAR_BUILT_IN_BANKS fixtures into preset rows', async () => {
  const driver = createMemDriver();
  const localFetch = async (url) => {
    const clean = url.replace(/^\.\//, '');
    const full = path.join(ROOT, clean);
    return { ok: true, status: 200, async text() { return fs.readFileSync(full, 'utf8'); } };
  };
  for (const bankMeta of MODULAR_BUILT_IN_BANKS) {
    const rows = await readModularBankPatches(driver, { ...bankMeta, isBuiltIn: true }, localFetch);
    assert.ok(rows.length > 0, `${bankMeta.id} should return preset rows`);
    assert.equal(typeof rows[0].name, 'string');
    assert.equal(rows[0].slotLabel, '001');
  }
});

test('modularBankIoAdapter handles user .abdbank CRUD, slotLimit enforcement, and factory read-only protection', async () => {
  const driver = createMemDriver();
  const statuses = [];
  const setStatus = (msg) => statuses.push(msg);

  const relPath = await createNewModularBank({ driver, setStatus });
  assert.match(relPath, /^ABDSynths\/ABDModular\/Banks\/User\/abdmodular-user-\d+\.abdbank$/);

  const adsrSpec = JSON.parse(fs.readFileSync(path.join(ROOT, 'specs', 'modules', 'adsr.module.json'), 'utf8'));
  const specsById = new Map([['adsr', adsrSpec]]);
  const getRack = (name) => () => ({
    patchMeta: { name },
    specsById,
    modules: [{ instanceId: 'env1', moduleId: 'adsr', row: 0, hpPos: 0, params: {} }],
    cables: [],
    macroMap: {},
  });

  const userBank = { relPath, name: 'Test User Bank', slotLimit: MODULAR_SLOT_LIMIT, isBuiltIn: false };
  await saveCurrentRackToBank({ bank: userBank, getRackState: getRack('First Bass'), driver, setStatus });
  await saveCurrentRackToBank({ bank: userBank, getRackState: getRack('Second Lead'), driver, setStatus });

  let rows = await readModularBankPatches(driver, userBank);
  assert.equal(rows.length, 2);

  // Enforce slotLimit guard
  const overLimit = await updateModularUserPreset({ bank: userBank, slotIdx: MODULAR_SLOT_LIMIT, patchUpdate: { name: 'Bad' }, driver, setStatus });
  assert.equal(overLimit, false);
  assert.ok(statuses.at(-1).includes(String(MODULAR_SLOT_LIMIT)));

  await updateModularUserPreset({ bank: userBank, slotIdx: 0, patchUpdate: { name: 'Renamed First', isFavorite: true }, driver, setStatus });
  await swapModularUserPresets({ bank: userBank, fromIdx: 0, toIdx: 1, driver, setStatus });
  rows = await readModularBankPatches(driver, userBank);
  assert.equal(rows[1].name, 'Renamed First');
  assert.equal(rows[1].isFavorite, true);

  // Factory bank delete refused; user bank delete succeeds
  assert.equal(await deleteModularBank({ bank: { relPath: '__builtin__/factory_essentials', name: 'Factory', isBuiltIn: true }, driver, setStatus }), false);
  assert.equal(await deleteModularBank({ bank: userBank, driver, setStatus }), true);
  assert.equal(driver.files.has(relPath), false);
});
