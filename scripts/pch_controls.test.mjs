import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from './export/resolveExportGraph.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLES = path.join(ROOT, 'docs', 'temp', 'nm_samples');

test('importPchToAbdmod mapea [KnobMapDump] al Deck (macros) y [CtrlMapDump] a midiLearn', () => {
  const catalog = loadCatalog(path.join(ROOT, 'specs', 'modules'));
  const txt = fs.readFileSync(path.join(SAMPLES, 'AmbiensOrgWAP.pch'), 'utf8');
  const res = importPchToAbdmod(txt, catalog, { name: 'AmbiensOrgWAP' });
  const v = parseAndValidateAbdmod(JSON.stringify(res.patch), catalog);
  assert.equal(v.ok, true, (v.errors || []).join('; '));
  const macros = res.patch.macros || {};
  assert.ok(Object.keys(macros).length > 0, 'debe poblar macro_1..16 desde [KnobMapDump]');
  const modIds = new Set(res.patch.rack.modules.map((m) => m.instanceId));
  for (const [k, m] of Object.entries(macros)) {
    assert.match(k, /^macro_([1-9]|1[0-9]|20)$/);
    assert.ok(modIds.has(m.instanceId), `${k} apunta a instancia existente`);
  }
  const cc = res.patch.surfaces?.midiLearn?.bindings || [];
  assert.ok(cc.length > 0, 'debe poblar bindings MIDI CC desde [CtrlMapDump]');
  assert.equal(cc[0].target.kind, 'param');
  assert.ok(res.patch.surfaces?.deck?.map?.macros?.length >= 16, 'KnobMap 15..17 expande filas del Deck');
});

test('extractPchControls mapea [MorphMapDump] en slots 0..3 con min/max/invert y knobs hasta slot 21', () => {
  const synthPch = [
    '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
    '[ModuleDump]', '1', '2 7 0 0', '3 51 10 0', '[/ModuleDump]',
    '[ParameterDump]', '1', '2 7 10 64 64 0 90 3 127 22 0 44 0', '3 51 7 0 0 0 64 0 0 32', '[/ParameterDump]',
    '[MorphMapDump]', '32 0 0 0', '1 2 3 0 20 1 3 6 0 -32', '[/MorphMapDump]',
    '[KnobMapDump]', '1 3 3 17', '[/KnobMapDump]', '',
  ].join('\n');
  const catalog = loadCatalog(path.join(ROOT, 'specs', 'modules'));
  const res = importPchToAbdmod(synthPch, catalog, { name: 'MorphTest' });
  const deck = res.patch.surfaces?.deck;
  assert.ok(deck && deck.map.macros.length === 22, 'hwIdx 17 expande el Deck a 3 filas (22 slots)');
  assert.equal(deck.values['slot:0'], 32 / 127);
  assert.equal(deck.map.macros[0].targets.length, 2, 'Morph 1 agrupa los 2 destinos');
  assert.equal(deck.map.macros[0].targets[0].invert, false);
  assert.equal(deck.map.macros[0].targets[1].invert, true);
  assert.equal(deck.map.macros[21].enabled, true, 'hwIdx 17 cae en slot 21 (fila 3)');
});
