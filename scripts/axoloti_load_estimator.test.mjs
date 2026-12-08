import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateAxolotiLoad } from '../WebUI/src/io/axolotiLoadEstimator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSpec = (id) => JSON.parse(fs.readFileSync(path.join(root, 'specs/modules', `${id}.module.json`), 'utf8'));

const makeCatalog = (ids) => new Map(ids.map((id) => [id, readSpec(id)]));

test('patch ligero portable (classic_mono_bass) => ok', () => {
  const patch = JSON.parse(fs.readFileSync(path.join(root, 'specs/fixtures/classic_mono_bass.abdmod'), 'utf8'));
  const catalog = makeCatalog(['midi_cv', 'vco', 'mixer', 'vcf', 'adsr', 'vca', 'vu_scope', 'audio_out']);
  const est = estimateAxolotiLoad({ patch, catalog });
  assert.equal(est.risk, 'ok');
  assert.equal(est.desktopOnlyCount, 0);
  assert.ok(est.portableCount >= 6); // vu_scope es visual_thru
  assert.ok(est.dspPct > 0 && est.dspPct < 85);
  assert.ok(est.sdramMb < 1);
  assert.ok(est.maxVoicesSafe >= 1);
});

test('subir polyphonyVoices 1->8->16 aumenta DSP y acaba en tight/overload', () => {
  const base = JSON.parse(fs.readFileSync(path.join(root, 'specs/fixtures/classic_mono_bass.abdmod'), 'utf8'));
  const catalog = makeCatalog(['midi_cv', 'vco', 'mixer', 'vcf', 'adsr', 'vca', 'vu_scope', 'audio_out']);
  const v1 = estimateAxolotiLoad({ patch: { ...base, engine: { ...base.engine, polyphonyVoices: 1 } }, catalog });
  const v8 = estimateAxolotiLoad({ patch: { ...base, engine: { ...base.engine, polyphonyVoices: 8 } }, catalog });
  const v16 = estimateAxolotiLoad({ patch: { ...base, engine: { ...base.engine, polyphonyVoices: 16 } }, catalog });
  assert.ok(v8.dspPct > v1.dspPct);
  assert.ok(v16.dspPct > v8.dspPct);
  assert.ok(v8.sdramMb >= v1.sdramMb);
  assert.ok(['tight', 'overload'].includes(v16.risk));
  assert.ok(v16.maxVoicesSafe <= v8.maxVoicesSafe || v8.maxVoicesSafe <= 16);
  assert.ok(v16.maxVoicesSafe < 16);
});

test('patch 100% desktop_only => incompatible', () => {
  const patch = {
    format: 'abdmod', schemaVersion: 1, engine: { polyphonyVoices: 1 },
    rack: { modules: [
      { instanceId: 'm1', moduleId: 'reverb_fdn', params: {} },
      { instanceId: 'm2', moduleId: 'minmg_vco', params: {} },
    ], cables: [] },
  };
  const catalog = makeCatalog(['reverb_fdn', 'minmg_vco']);
  const est = estimateAxolotiLoad({ patch, catalog });
  assert.equal(est.risk, 'incompatible');
  assert.equal(est.portableCount, 0);
  assert.equal(est.desktopOnlyCount, 2);
  assert.equal(est.maxVoicesSafe, 0);
});

test('SDRAM de delay/reverb portable respeta limite 8 MB y escala', () => {
  // bbd_delay_mn3207 es portable (echo fdbk mix) -> debe aportar SDRAM; reverb_fdn es desktop_only (se ignora)
  const delaySpec = readSpec('bbd_delay_mn3207');
  const revSpec = readSpec('reverb_fdn');
  assert.equal(delaySpec.export.profile, 'portable');
  assert.equal(revSpec.export.profile, 'desktop_only');
  const catalog = new Map([['bbd_delay_mn3207', delaySpec], ['reverb_fdn', revSpec]]);
  const mk = (n) => ({ format: 'abdmod', schemaVersion: 1, engine: { polyphonyVoices: 1 }, rack: { modules: Array.from({ length: n }, (_, i) => ({ instanceId: `d${i}`, moduleId: 'bbd_delay_mn3207', params: {} })), cables: [] } });
  const one = estimateAxolotiLoad({ patch: mk(1), catalog });
  const many = estimateAxolotiLoad({ patch: mk(20), catalog });
  assert.ok(one.sdramMb > 0);
  assert.ok(many.sdramMb > one.sdramMb);
  assert.ok(many.sdramMb <= 8 || many.risk === 'overload');
  // el desktop_only no suma
  const mixed = estimateAxolotiLoad({ patch: { format: 'abdmod', schemaVersion: 1, engine: { polyphonyVoices: 1 }, rack: { modules: [{ instanceId: 'd1', moduleId: 'bbd_delay_mn3207', params: {} }, { instanceId: 'r1', moduleId: 'reverb_fdn', params: {} }], cables: [] } }, catalog });
  assert.equal(mixed.sdramMb, one.sdramMb);
  assert.equal(mixed.desktopOnlyCount, 1);
  assert.equal(mixed.portableCount, 1);
});