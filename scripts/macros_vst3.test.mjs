import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildModuleMacroMap, findMacroForParam, pruneMacrosForInstance, setMacroSlot } from '../WebUI/src/ui/macroContextMenu.mjs';
import { serializeAbdmod, parseAndValidateAbdmod, stringifyAbdmod } from '../WebUI/src/io/patchSerializer.mjs';
import { buildSyncGraphPayload, createInstanceKeyRegistry, getParamNameFromEnum } from '../WebUI/src/preview/wasmSync.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specsById = new Map(
  fs.readdirSync(path.join(root, 'specs', 'modules'))
    .filter((n) => n.endsWith('.module.json'))
    .map((n) => JSON.parse(fs.readFileSync(path.join(root, 'specs', 'modules', n), 'utf8')))
    .map((s) => [s.id, s]),
);

test('setMacroSlot, findMacroForParam y pruneMacrosForInstance gestionan las 16 macros sin duplicados', () => {
  const map = {};
  setMacroSlot(map, 3, 'vcf_1', 'cutoff');
  setMacroSlot(map, 7, 'vco_1', 'fm_amount');
  assert.equal(findMacroForParam(map, 'vcf_1', 'cutoff'), 3);
  setMacroSlot(map, 5, 'vcf_1', 'cutoff');
  assert.equal(map.macro_3, undefined);
  assert.equal(findMacroForParam(map, 'vcf_1', 'cutoff'), 5);
  assert.deepEqual(buildModuleMacroMap(map, 'vcf_1'), { cutoff: 5 });
  const pruned = pruneMacrosForInstance(map, 'vco_1');
  assert.deepEqual(pruned, [7]);
  assert.equal(map.macro_7, undefined);
});

test('patchSerializer preserva macros VST3 validas y buildSyncGraphPayload las exporta', () => {
  const patch = serializeAbdmod({
    metadata: { name: 'Macro Test' },
    modules: [{ instanceId: 'vcf_1', moduleId: 'vcf', params: { cutoff: 800 } }],
    cables: [],
    macros: { macro_1: { instanceId: 'vcf_1', paramId: 'cutoff' } },
  });
  const round = parseAndValidateAbdmod(stringifyAbdmod(patch), specsById);
  assert.equal(round.ok, true);
  assert.deepEqual(round.patch.macros, { macro_1: { instanceId: 'vcf_1', paramId: 'cutoff' } });

  const reg = createInstanceKeyRegistry();
  const payload = buildSyncGraphPayload({
    modules: round.patch.rack.modules,
    cables: [],
    specsById,
    keyRegistry: reg,
    macroMap: round.patch.macros,
    getNorm01: () => 0.5,
  });
  assert.equal(payload.macros.length, 1);
  assert.equal(payload.macros[0].macroIndex, 1);
  assert.equal(reg.findByKey(payload.macros[0].instanceKey), 'vcf_1');
  assert.equal(getParamNameFromEnum('vcf', payload.macros[0].paramId), 'cutoff');
});

test('macroContextMenu.mjs y rackKnobTooltip.mjs cumplen <200 lineas, LF, sin BOM, 0 emojis y 0 __JUCE__', () => {
  for (const rel of ['WebUI/src/ui/macroContextMenu.mjs', 'WebUI/src/ui/rackKnobTooltip.mjs']) {
    const buf = fs.readFileSync(path.join(root, rel));
    assert.equal(buf[0] === 0xef, false, rel);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, rel);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${rel} lineas: ${lines}`);
    assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false, rel);
    assert.equal(text.includes('__JUCE__'), false, rel);
  }
});
