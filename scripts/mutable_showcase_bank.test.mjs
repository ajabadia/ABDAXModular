import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseBank } from '../WebUI/src/io/bankFormat.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { validateBank } from './bank_spike.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const fixturePath = `${root}/specs/fixtures/mutable_showcase.abdmodbank`;
const bankSchema = JSON.parse(fs.readFileSync(`${root}/specs/schema/bank.schema.json`, 'utf8'));
const moduleDir = `${root}/specs/modules`;
const specs = fs.readdirSync(moduleDir).filter((f) => f.endsWith('.module.json')).map((f) => JSON.parse(fs.readFileSync(`${moduleDir}/${f}`, 'utf8')));
const catalog = new Map(specs.map((s) => [s.id, s]));
const rawText = fs.readFileSync(fixturePath, 'utf8');
const rawBank = JSON.parse(rawText);
const bank = parseBank(rawText);

const instanceOf = (patch, id) => patch.rack.modules.find((m) => m.instanceId === id);
const reachesAudioOut = (patch, startId) => {
  const edges = new Map(patch.rack.modules.map((m) => [m.instanceId, []]));
  for (const c of patch.cables ?? []) edges.get(c.from.instance)?.push(c.to.instance);
  const seen = new Set([startId]); const queue = [startId];
  while (queue.length) { const id = queue.shift(); if (id === 'out' || instanceOf(patch, id)?.moduleId === 'audio_out') return true; for (const next of edges.get(id) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); } }
  return false;
};

test('banco schema + sha256 + higiene + catalogo actual de 201 modulos', () => {
  assert.equal(catalog.size, 201); assert.equal(bank.patches.length >= 6 && bank.patches.length <= 8, true); assert.equal(bank.patches.length, 6);
  assert.deepEqual(validateBank(rawBank, bankSchema), []); assert.equal(rawText.includes('\r'), false); assert.equal(rawText.charCodeAt(0) === 0xfeff, false);
  assert.equal(rawBank.format, 'abdmodbank'); assert.equal(rawBank.schemaVersion, 1); assert.ok(rawBank.metadata.name); assert.ok(rawBank.metadata.author);
  for (const entry of rawBank.patches) {
    assert.match(entry.id, /^[a-z][a-z0-9_]*$/); assert.ok(entry.name && entry.category && entry.tags.length); assert.equal(new Set(entry.tags).size, entry.tags.length);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/); assert.equal(entry.sha256, crypto.createHash('sha256').update(JSON.stringify(entry.patch)).digest('hex'), entry.id); assert.equal(typeof entry.favorite, 'boolean');
  }
  const testPath = fileURLToPath(import.meta.url); const bytes = fs.readFileSync(testPath); const text = bytes.toString('utf8');
  assert.ok(text.split('\n').length - 1 < 200); assert.equal(text.includes('\r'), false); assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef,0xbb,0xbf])), false); assert.equal(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), false);
});

test('patches validos: midi_cv + audio_out + puertos/direccion/tipos + params en rango', () => {
  for (const entry of bank.patches) {
    const patch = entry.patch; const modules = patch.rack.modules; const ids = new Set(); const inputs = new Set();
    const checked = parseAndValidateAbdmod(JSON.stringify(patch), catalog); assert.equal(checked.ok, true, `${entry.id}: ${checked.errors?.join('; ')}`);
    assert.ok(modules.some((m) => m.moduleId === 'midi_cv'), `${entry.id}: midi_cv`); assert.ok(modules.some((m) => m.moduleId === 'audio_out'), `${entry.id}: audio_out`);
    for (const m of modules) {
      assert.ok(!ids.has(m.instanceId), `${entry.id}: instancia duplicada ${m.instanceId}`); ids.add(m.instanceId); assert.ok(catalog.has(m.moduleId), `${entry.id}: modulo ${m.moduleId}`);
      const spec = catalog.get(m.moduleId); const params = spec.params ?? {};
      for (const [key, value] of Object.entries(m.params ?? {})) {
        const def = params[key]; assert.ok(def, `${entry.id}:${m.instanceId} param inventado ${key}`); assert.equal(typeof value, 'number'); assert.ok(Number.isFinite(value)); assert.ok(value >= def.min && value <= def.max, `${entry.id}:${m.instanceId}.${key}=${value} fuera [${def.min},${def.max}]`);
        if (def.step === 1) assert.ok(Number.isInteger(value), `${entry.id}:${m.instanceId}.${key} entero`); if (def.choices) assert.ok(def.choices.some((c) => c.value === value), `${entry.id}:${m.instanceId}.${key} choice`);
      }
    }
    for (const c of patch.cables ?? []) {
      const from = modules.find((m) => m.instanceId === c.from.instance); const to = modules.find((m) => m.instanceId === c.to.instance); assert.ok(from && to, `${entry.id}: cable instancia`);
      const fp = catalog.get(from.moduleId)?.ports?.find((p) => p.id === c.from.port); const tp = catalog.get(to.moduleId)?.ports?.find((p) => p.id === c.to.port);
      assert.ok(fp, `${entry.id}: puerto out inventado ${c.from.instance}.${c.from.port}`); assert.ok(tp, `${entry.id}: puerto in inventado ${c.to.instance}.${c.to.port}`); assert.equal(fp.direction, 'out', `${entry.id}: direccion out`); assert.equal(tp.direction, 'in', `${entry.id}: direccion in`); assert.equal(fp.type, tp.type, `${entry.id}: tipo ${c.from.instance}.${c.from.port}->${c.to.instance}.${c.to.port}`);
      const slot = `${c.to.instance}.${c.to.port}`; assert.ok(!inputs.has(slot), `${entry.id}: entrada duplicada ${slot}`); inputs.add(slot); assert.ok(c.id);
    }
    const midi = modules.find((m) => m.moduleId === 'midi_cv'); assert.ok(reachesAudioOut(patch, midi.instanceId), `${entry.id}: midi_cv no alcanza audio_out`);
  }
});

test('módulos recientes y Mutable Instruments cubiertos; patches originales coherentes', () => {
  const required = ['mi_marbles','mi_plaits','mi_ripples','rngs_reverb','mi_grids','drum_synth','mi_warps','mi_tides','brds_feedbackfm','pm_sine','mseg','dual_scope','xy_pad','chord_gen','fft_analyzer','tuner','poly_spread','poly_sum','midi_cv','audio_out'];
  const covered = new Set(bank.patches.flatMap((e) => e.patch.rack.modules.map((m) => m.moduleId))); for (const id of required) assert.ok(covered.has(id), `falta ${id}`);
  assert.ok(!rawText.includes('accent_out') || catalog.get('mi_grids').ports.some((p) => p.id === 'accent_out'), 'sin puertos inventados');
});
