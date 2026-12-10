import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseBank, sha256 } from '../WebUI/src/io/bankFormat.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { validateBank } from './bank_spike.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const fixturePath = `${root}/specs/fixtures/mutable_wave29_30_showcase.abdmodbank`;
const bankSchema = JSON.parse(fs.readFileSync(`${root}/specs/schema/bank.schema.json`, 'utf8'));
const moduleDir = `${root}/specs/modules`;
const specs = fs.readdirSync(moduleDir).filter((f) => f.endsWith('.module.json')).map((f) => JSON.parse(fs.readFileSync(`${moduleDir}/${f}`, 'utf8')));
const catalog = new Map(specs.map((s) => [s.id, s]));
const rawText = fs.readFileSync(fixturePath, 'utf8'); const rawBank = JSON.parse(rawText); const bank = parseBank(rawText);

const reachesAudioOut = (patch, startId) => {
  const edges = new Map(patch.rack.modules.map((m) => [m.instanceId, []]));
  for (const c of patch.cables ?? []) edges.get(c.from.instance)?.push(c.to.instance);
  const seen = new Set([startId]); const queue = [startId];
  while (queue.length) { const id = queue.shift(); if (id === 'out' || edges.has(id) && patch.rack.modules.find((m) => m.instanceId === id)?.moduleId === 'audio_out') return true; for (const next of edges.get(id) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); } } return false;
};
const idsIn = (entry) => new Set(entry.patch.rack.modules.map((m) => m.moduleId));
const moduleIn = (entry, moduleId) => entry.patch.rack.modules.find((m) => m.moduleId === moduleId);

test('Oleada29/30 bank: schema + SHA-256 + hygiene + catalogo', () => {
  assert.equal(catalog.size, 234); assert.equal(rawBank.format, 'abdmodbank'); assert.equal(rawBank.schemaVersion, 1); assert.equal(bank.patches.length, 4);
  assert.deepEqual(validateBank(rawBank, bankSchema), []); assert.equal(rawText.includes('\r'), false); assert.equal(rawText.charCodeAt(0) === 0xfeff, false);
  assert.ok(rawBank.metadata.name && rawBank.metadata.author); assert.ok(rawBank.metadata.createdAt && rawBank.metadata.modifiedAt);
  for (const entry of rawBank.patches) {
    assert.match(entry.id, /^[a-z][a-z0-9_]*$/); assert.ok(entry.name && entry.category && entry.tags.length); assert.equal(new Set(entry.tags).size, entry.tags.length); assert.equal(typeof entry.favorite, 'boolean'); assert.equal(typeof entry.axolotiPortable, 'boolean');
    assert.match(entry.sha256, /^[a-f0-9]{64}$/); assert.equal(entry.sha256, crypto.createHash('sha256').update(JSON.stringify(entry.patch)).digest('hex'), entry.id); assert.equal(entry.sha256, sha256(JSON.stringify(entry.patch)), entry.id);
  }
  const self = fs.readFileSync(fileURLToPath(import.meta.url)); const text = self.toString('utf8'); assert.ok(text.split('\n').length - 1 < 200); assert.equal(text.includes('\r'), false); assert.equal(self.subarray(0, 3).equals(Buffer.from([0xef,0xbb,0xbf])), false); assert.equal(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), false);
});

test('4 patches completos: puertos, direcciones, tipos, rangos, salida y modulos Wave29/30', () => {
  const requiredPatchIds = ['mi_elements_frames_reverb', 'mi_edges_blades_vactrol', 'mi_stages_plaits_blades', 'mi_peaks_streams_warps']; assert.deepEqual(bank.patches.map((p) => p.id).sort(), [...requiredPatchIds].sort());
  for (const entry of bank.patches) {
    const patch = entry.patch; const modules = patch.rack.modules; const ids = new Set(); const inputs = new Set(); const checked = parseAndValidateAbdmod(JSON.stringify(patch), catalog); assert.equal(checked.ok, true, `${entry.id}: ${checked.errors?.join('; ')}`);
    assert.ok(modules.some((m) => m.moduleId === 'midi_cv'), `${entry.id}: midi_cv`); assert.ok(modules.some((m) => m.moduleId === 'audio_out'), `${entry.id}: audio_out`);
    for (const m of modules) {
      assert.ok(!ids.has(m.instanceId), `${entry.id}: duplicado ${m.instanceId}`); ids.add(m.instanceId); assert.ok(catalog.has(m.moduleId), `${entry.id}: modulo ${m.moduleId}`); const params = catalog.get(m.moduleId).params ?? {};
      for (const [key, value] of Object.entries(m.params ?? {})) { const def = params[key]; assert.ok(def, `${entry.id}:${m.instanceId}.${key}`); assert.equal(typeof value, 'number'); assert.ok(Number.isFinite(value)); assert.ok(value >= def.min && value <= def.max, `${entry.id}:${m.instanceId}.${key}=${value}`); if (def.step === 1) assert.ok(Number.isInteger(value)); if (def.choices) assert.ok(def.choices.some((c) => c.value === value)); }
    }
    for (const c of patch.cables ?? []) {
      const from = modules.find((m) => m.instanceId === c.from.instance); const to = modules.find((m) => m.instanceId === c.to.instance); assert.ok(from && to, `${entry.id}: cable instancia`); const fp = catalog.get(from.moduleId)?.ports?.find((p) => p.id === c.from.port); const tp = catalog.get(to.moduleId)?.ports?.find((p) => p.id === c.to.port);
      assert.ok(fp && fp.direction === 'out', `${entry.id}: out ${c.from.instance}.${c.from.port}`); assert.ok(tp && tp.direction === 'in', `${entry.id}: in ${c.to.instance}.${c.to.port}`); assert.equal(fp.type, tp.type, `${entry.id}: tipo ${c.from.instance}.${c.from.port}->${c.to.instance}.${c.to.port}`); const slot = `${c.to.instance}.${c.to.port}`; assert.ok(!inputs.has(slot), `${entry.id}: entrada duplicada ${slot}`); inputs.add(slot); assert.ok(c.id);
    }
    const midi = modules.find((m) => m.moduleId === 'midi_cv'); assert.ok(reachesAudioOut(patch, midi.instanceId), `${entry.id}: no alcanza audio_out`);
  }
  const [p1, p2, p3, p4] = requiredPatchIds.map((id) => bank.patches.find((p) => p.id === id));
  for (const id of ['mi_elements', 'mi_frames', 'rngs_reverb']) assert.ok(idsIn(p1).has(id), `Patch1 ${id}`); for (const id of ['mi_edges', 'mi_blades', 'mi_streams']) assert.ok(idsIn(p2).has(id), `Patch2 ${id}`); assert.equal(moduleIn(p2, 'mi_streams').params.mode, 1);
  for (const id of ['mi_stages', 'mi_plaits', 'mi_blades']) assert.ok(idsIn(p3).has(id), `Patch3 ${id}`); assert.equal(moduleIn(p3, 'mi_stages').params.segments, 6); assert.equal(moduleIn(p3, 'mi_stages').params.mode, 2); for (const id of ['mi_peaks', 'mi_streams', 'mi_warps']) assert.ok(idsIn(p4).has(id), `Patch4 ${id}`); assert.ok(moduleIn(p4, 'mi_peaks').params.mode === 1 || moduleIn(p4, 'mi_peaks').params.mode === 3, 'Peaks Drum/LFO');
  const covered = new Set(bank.patches.flatMap((p) => [...idsIn(p)])); for (const id of ['mi_stages', 'mi_blades', 'mi_streams', 'mi_elements', 'mi_frames', 'mi_edges', 'mi_peaks', 'mi_plaits', 'mi_warps', 'rngs_reverb']) assert.ok(covered.has(id), `falta ${id}`);
});
