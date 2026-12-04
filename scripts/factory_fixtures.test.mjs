import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { validateBank } from './bank_spike.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { parseBank, serializeBank, sha256 } from '../WebUI/src/io/bankFormat.mjs';
import { FACTORY_BANK_URL, SHOWCASE_BANK_URL, loadFactoryBankText, loadShowcaseBankText } from '../WebUI/src/ui/bankModalHelpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureDir = path.join(root, 'specs', 'fixtures');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const schema = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'schema', 'bank.schema.json'), 'utf8'));
const BANK = path.join(fixtureDir, 'factory_essentials.abdmodbank');
const SHOWCASE_BANK = path.join(fixtureDir, 'ksoloti_portable_showcase.abdmodbank');
const CATEGORIES = ['Bass', 'Lead', 'Pad', 'Percussion', 'Experimental', 'Dub'];
const FACTORY_FIXTURES = ['acid_sync_gate', 'classic_mono_bass', 'cz_dwgs_keys', 'dub_chord_echo', 'fm_metallic_perc', 'lfo_sweep_pad', 'pwm_acid_lead', 'supersaw_trance_pad', 'vox_formant_choir', 'west_coast_fold'];
const SHOWCASE_FIXTURES = ['additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq'];
const fixtureFiles = fs.readdirSync(fixtureDir).filter((f) => f.endsWith('.abdmod')).sort();
const read = (slug) => JSON.parse(fs.readFileSync(path.join(fixtureDir, `${slug}.abdmod`), 'utf8'));

test('los 15 patches validan y usan modulos, puertos y parametros reales', () => {
  assert.deepEqual(fixtureFiles.map((file) => file.replace(/\.abdmod$/, '')), [...FACTORY_FIXTURES, ...SHOWCASE_FIXTURES].sort(), 'faltan fixtures');
  for (const file of fixtureFiles) {
    const slug = file.replace(/\.abdmod$/, '');
    const bytes = fs.readFileSync(path.join(fixtureDir, file));
    assert.equal(bytes.toString('utf8').includes('\r'), false, `${slug}: CRLF`);
    const parsed = parseAndValidateAbdmod(bytes.toString('utf8'), catalog);
    assert.equal(parsed.ok, true, `${slug} invalido: ${parsed.errors?.join(', ')}`);
    const patch = parsed.patch;

    const specs = new Map();
    for (const mod of patch.rack.modules) {
      const spec = catalog.get(mod.moduleId);
      assert.ok(spec, `${slug}: moduleId desconocido ${mod.moduleId}`);
      specs.set(mod.instanceId, spec);
      for (const [key, value] of Object.entries(mod.params ?? {})) {
        const definition = spec.params?.[key];
        assert.ok(definition, `${slug}: ${mod.moduleId} no tiene el parametro ${key}`);
        if (typeof definition.min === 'number') {
          assert.ok(value >= definition.min && value <= definition.max, `${slug}: ${mod.moduleId}.${key} fuera de rango`);
        }
      }
    }

    const inputs = new Set();
    for (const cable of patch.cables) {
      const source = specs.get(cable.from.instance);
      const target = specs.get(cable.to.instance);
      const outPort = source.ports.find((p) => p.id === cable.from.port && p.direction === 'out');
      const inPort = target.ports.find((p) => p.id === cable.to.port && p.direction === 'in');
      assert.ok(outPort, `${slug}: ${cable.id} sale de un puerto inexistente ${cable.from.port}`);
      assert.ok(inPort, `${slug}: ${cable.id} entra en un puerto inexistente ${cable.to.port}`);
      const slot = `${cable.to.instance}.${cable.to.port}`;
      assert.equal(inputs.has(slot), false, `${slug}: entrada con mas de un cable: ${slot}`);
      inputs.add(slot);
      if (inPort.type === 'audio') {
        assert.equal(outPort.type, 'audio', `${slug}: ${cable.id} alimenta audio con ${outPort.type}`);
      }
    }

    const out = patch.rack.modules.filter((m) => m.moduleId === 'audio_out');
    assert.equal(out.length, 1, `${slug}: debe existir un audio_out`);
    for (const port of ['in_l', 'in_r']) {
      assert.ok(inputs.has(`${out[0].instanceId}.${port}`), `${slug}: audio_out.${port} sin conectar`);
    }
    assert.ok(String(patch.metadata.category ?? '').trim(), `${slug}: sin categoria`);
    if (SHOWCASE_FIXTURES.includes(slug)) {
      assert.equal(patch.rack.modules.every((mod) => catalog.get(mod.moduleId).export?.profile === 'portable'), true, `${slug}: modulo no portable`);
      assert.notEqual(resolveExport({ catalog, patch }).status, 'desktop_only', `${slug}: no exporta a Axoloti`);
    }
  }
});

test('factory_essentials.abdmodbank pasa bankFormat y el esquema bank.schema.json', () => {
  const text = fs.readFileSync(BANK, 'utf8');
  assert.equal(text.includes('\r'), false, 'el banco usa CRLF');
  const raw = JSON.parse(text);
  assert.equal(raw.format, 'abdmodbank');
  assert.equal(raw.schemaVersion, 1);
  assert.deepEqual(validateBank(raw, schema), [], 'el banco incumple bank.schema.json');

  const bank = parseBank(text);
  assert.equal(bank.metadata.name, 'Factory Essentials');
  assert.match(bank.metadata.createdAt, /Z$/);
  assert.equal(bank.patches.length, 10);
  assert.deepEqual(bank.patches.map((entry) => entry.id), FACTORY_FIXTURES);

  for (const entry of bank.patches) {
    const source = read(entry.id);
    assert.deepEqual(entry.patch, source, `${entry.id}: el patch viaja sin transformar`);
    assert.equal(entry.name, source.metadata.name);
    assert.ok(CATEGORIES.includes(entry.category), `${entry.id}: categoria fuera del banco de fabrica`);
    assert.ok(entry.tags.length > 0, `${entry.id}: sin tags`);
    assert.equal(new Set(entry.tags).size, entry.tags.length, `${entry.id}: tags duplicadas`);
    assert.equal(entry.sha256, sha256(JSON.stringify(source)), `${entry.id}: sha256 no coincide`);
    const expected = resolveExport({ catalog, patch: entry.patch }).status !== 'desktop_only';
    assert.equal(entry.axolotiPortable, expected, `${entry.id}: axolotiPortable no coincide con export.profile`);
  }

  const byId = new Map(bank.patches.map((entry) => [entry.id, entry]));
  for (const slug of ['supersaw_trance_pad', 'west_coast_fold', 'cz_dwgs_keys', 'vox_formant_choir', 'acid_sync_gate']) {
    assert.ok(byId.has(slug), `falta el patch nuevo ${slug}`);
  }
  assert.equal(byId.get('classic_mono_bass').axolotiPortable, true);
  assert.equal(byId.get('supersaw_trance_pad').axolotiPortable, true, 'el pad trance debe ser 100% portable');
  assert.equal(byId.get('dub_chord_echo').axolotiPortable, false);
  assert.equal(bank.patches.filter((entry) => entry.axolotiPortable).length, 5, 'deben quedar 5 portables y 5 desktop');
  assert.equal(serializeBank(bank), text, 'el banco no esta en forma canonica');
});

test('ksoloti_portable_showcase.abdmodbank es 100 % portable y canonico', () => {
  const text = fs.readFileSync(SHOWCASE_BANK, 'utf8');
  assert.equal(text.includes('\r'), false, 'el banco usa CRLF');
  const raw = JSON.parse(text);
  assert.equal(raw.format, 'abdmodbank');
  assert.deepEqual(validateBank(raw, schema), [], 'el banco incumple bank.schema.json');
  const bank = parseBank(text);
  assert.equal(bank.metadata.name, 'Ksoloti Portable Showcase');
  assert.deepEqual(bank.patches.map((entry) => entry.id), [...SHOWCASE_FIXTURES].sort());
  for (const entry of bank.patches) {
    const source = read(entry.id);
    assert.deepEqual(entry.patch, source, `${entry.id}: el patch viaja sin transformar`);
    assert.equal(entry.axolotiPortable, true, `${entry.id}: debe ser portable`);
    assert.equal(entry.sha256, sha256(JSON.stringify(source)), `${entry.id}: sha256 no coincide`);
    assert.notEqual(resolveExport({ catalog, patch: entry.patch }).status, 'desktop_only', `${entry.id}: no exporta a Axoloti`);
  }
  assert.equal(serializeBank(bank), text, 'el banco no esta en forma canonica');
});

test('vite.config copia los fixtures .abdmod y .abdmodbank al dist empaquetado', () => {
  const vite = fs.readFileSync(path.join(root, 'vite.config.mjs'), 'utf8');
  const fixturesCopy = vite.match(/copyFiltered\(\s*path\.join\(specsRoot, 'fixtures'\),[\s\S]*?\);/)?.[0] ?? '';
  assert.ok(fixturesCopy, 'no se encontro la copia de specs/fixtures en closeBundle');
  assert.ok(fixturesCopy.includes("path.join(distRoot, 'specs', 'fixtures')"), 'destino dist inesperado');
  assert.ok(fixturesCopy.includes(".endsWith('.abdmod')"), 'no copia los patches .abdmod');
  assert.ok(fixturesCopy.includes(".endsWith('.abdmodbank')"), 'no copia el banco de fabrica .abdmodbank');
});

test('BankManager carga el banco de fabrica desde la ruta que sirve Vite', async () => {
  assert.equal(FACTORY_BANK_URL, './specs/fixtures/factory_essentials.abdmodbank');
  assert.equal(FACTORY_BANK_URL.startsWith('/'), false, 'debe ser relativa para builds empaquetados');
  assert.ok(fs.existsSync(path.join(root, ...FACTORY_BANK_URL.split('/').filter(Boolean))), 'la ruta no existe en disco');

  const calls = [];
  const text = await loadFactoryBankText(async (url) => {
    calls.push(url);
    return { ok: true, status: 200, text: async () => fs.readFileSync(BANK, 'utf8') };
  });
  assert.deepEqual(calls, [FACTORY_BANK_URL], 'debe descargar exactamente el banco de fabrica');
  assert.equal(text, fs.readFileSync(BANK, 'utf8'));
  assert.equal(parseBank(text).patches.length, 10);

  assert.equal(SHOWCASE_BANK_URL, './specs/fixtures/ksoloti_portable_showcase.abdmodbank');
  const showcaseCalls = [];
  const showcaseText = await loadShowcaseBankText(async (url) => {
    showcaseCalls.push(url);
    return { ok: true, status: 200, text: async () => fs.readFileSync(SHOWCASE_BANK, 'utf8') };
  });
  assert.deepEqual(showcaseCalls, [SHOWCASE_BANK_URL], 'debe descargar exactamente el banco showcase');
  const showcase = parseBank(showcaseText);
  assert.equal(showcase.patches.length, SHOWCASE_FIXTURES.length);
  assert.ok(showcase.patches.every((entry) => entry.axolotiPortable === true), 'el showcase debe ser 100 % portable');

  await assert.rejects(
    () => loadFactoryBankText(async () => ({ ok: false, status: 404 })),
    /404/,
    'un 404 debe convertirse en un error con estado',
  );
});
