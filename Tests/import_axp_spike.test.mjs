import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseAxp, buildModuleIndex, resolveModuleId, KERNEL_MAP } from '../scripts/import_axp_spike.mjs';

const MODULES_DIR = 'specs/modules';
const idx = buildModuleIndex(MODULES_DIR);

test('resolveModuleId uses KERNEL_MAP correctly', () => {
  assert.equal(resolveModuleId('midi/in/keyb', idx), 'midi_in_keyb');
  assert.equal(resolveModuleId('osc/sine', idx), 'osc_sine');
  assert.equal(resolveModuleId('audio/out stereo', idx), 'audio_out_stereo');
  assert.equal(resolveModuleId('xxxx/nope', idx), null);
});

test('KERNEL_MAP contains expected entries', () => {
  assert.ok(KERNEL_MAP.has('midi/in/keyb'));
  assert.ok(KERNEL_MAP.has('osc/sine'));
  assert.ok(KERNEL_MAP.has('audio/out stereo'));
});

test('parseAxp on inline XML with known types parses objects, wires, and params', async () => {
  const AXP_WITH_CORE = `<patch-1.0 appVersion="1.0.0">
  <obj type="midi/in/keyb" name="keyb1" x="0" y="0">
    <params/>
    <attribs/>
  </obj>
  <obj type="osc/sine" name="osc_1" x="10" y="20">
    <params>
      <frac32.s.map name="pitch" value="0.0"/>
    </params>
    <attribs/>
  </obj>
  <obj type="audio/out stereo" name="dac~_1" x="0" y="30">
    <params/>
    <attribs/>
  </obj>
  <obj type="math/*" name="*_1" x="5" y="5">
    <params/>
    <attribs/>
  </obj>
  <nets>
    <net>
      <source obj="keyb1" outlet="note"/>
      <dest obj="osc_1" inlet="pitch"/>
    </net>
    <net>
      <source obj="osc_1" outlet="wave"/>
      <dest obj="dac~_1" inlet="left"/>
    </net>
    <net>
      <source obj="osc_1" outlet="wave"/>
      <dest obj="dac~_1" inlet="right"/>
    </net>
  </nets>
</patch-1.0>`;

  const patch = parseAxp(AXP_WITH_CORE, idx);
  console.log('parsed modules', patch.modules.length);
  console.log('parsed wires', patch.wires.length);
  console.log('unsupportedObjects', patch.unsupportedObjects.length);
  for (const m of patch.modules) console.log('mod', m.name, m.axpType, m.moduleId);
  console.log('wires:');
  for (const w of patch.wires) {
    console.log('  wire', JSON.stringify(w));
  }
  for (const u of patch.unsupportedObjects) console.log('unsupported', u.type, u.name);

  assert.ok(patch.modules.length >= 3, 'expected at least 3 recognized modules');
  assert.ok(patch.wires.length >= 3, 'expected at least 3 wires');

  const byType = new Map(patch.modules.map(m => [m.axpType, m]));
  assert.ok(byType.has('midi/in/keyb'), 'expected keyb module');
  assert.ok(byType.has('osc/sine'), 'expected osc module');
  assert.ok(byType.has('audio/out stereo'), 'expected dac module');

  const osc = byType.get('osc/sine');
  assert.ok(osc.params && osc.params.length === 1, 'osc_1 should have one mapped param');
  assert.strictEqual(osc.params[0].name, 'pitch');
  assert.strictEqual(osc.params[0].value, 0);

  assert.ok(patch.wires.some(w => w.sourceObj === 'keyb1' && w.destObj === 'osc_1'), 'expected keyb1->osc_1 wire');
  assert.ok(patch.wires.some(w => w.sourceObj === 'osc_1' && w.destObj === 'dac~_1'), 'expected osc_1->dac~_1 wires');

  const unsupportedTypes = new Set(patch.unsupportedObjects.map(o => o.type));
  assert.ok(unsupportedTypes.has('math/*'), 'expected math/* unsupported');
});

test('parseAxp on real tutorial .axp produces validated structure', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = readFileSync(
    'C:/Users/ajaba/ksoloti/1.1.0/axoloti-factory/patches/tutorials/03_gated_keyboard_sine_oscillator.axp',
    'utf-8'
  );

  const patch = parseAxp(raw, idx);
  console.log('parsed modules', patch.modules.length);
  console.log('parsed wires', patch.wires.length);
  console.log('unsupportedObjects', patch.unsupportedObjects.length);
  for (const m of patch.modules) console.log('mod', m.name, m.axpType, m.moduleId);
  console.log('wires:');
  for (const w of patch.wires) {
    console.log('  wire', JSON.stringify(w));
  }
  for (const u of patch.unsupportedObjects) console.log('unsupported', u.type, u.name);

  assert.ok(patch.modules.length > 0, 'expected at least one recognized module');
  const byType = new Map(patch.modules.map(m => [m.axpType, m]));
  assert.ok(byType.has('midi/in/keyb'), 'expected keyb module');
  assert.ok(byType.has('osc/sine'), 'expected osc module');
  assert.ok(byType.has('audio/out stereo'), 'expected dac module');

  const osc = byType.get('osc/sine');
  assert.ok(osc.params && osc.params.length === 1, 'osc_1 should have one mapped param');
  assert.strictEqual(osc.params[0].name, 'pitch');
  assert.strictEqual(osc.params[0].value, 0);

  assert.ok(patch.wires.length >= 2, 'expected at least 2 wires');
  assert.ok(patch.wires.some(w => w.sourceObj === 'keyb1'), 'expected keyb1 source in some wire');
  assert.ok(patch.wires.some(w => w.sourceObj === 'osc_1'), 'expected osc_1 source in some wire');
  assert.ok(patch.wires.some(w => w.destObj === 'osc_1'), 'expected osc_1 dest in some wire');
  assert.ok(patch.wires.some(w => w.destObj === 'dac~_1'), 'expected dac~_1 dest in some wire');

  const unsupportedTypes = new Set(patch.unsupportedObjects.map(o => o.type));
  assert.ok(unsupportedTypes.has('math/*'), 'expected math/* unsupported');
});
