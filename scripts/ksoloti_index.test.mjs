// Tests del indexador XML Ksoloti/Axoloti.
// Helpers y fixtures en scripts/ksoloti_index_helpers.mjs.
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { execPath, env } from 'node:process';
import { strict as assert } from 'node:assert';
import { parseAxo } from './index_ksoloti_objects.mjs';
import { bomCheck, lfCheck, lineLimit, NOISE_FIXTURE, GLIDE_FIXTURE, MIX2_FIXTURE } from './ksoloti_index_helpers.mjs';
const ROOT = 'C:/Users/ajaba/ksoloti/1.1.0';
const INDEX = 'specs/ksoloti/ksoloti_index.json';
test('parseAxo: noise fixture extrae inlets/outlets/params/attribs', () => {
  const items = Array.isArray(parseAxo(NOISE_FIXTURE, 'test-fixture-lib')) ? parseAxo(NOISE_FIXTURE, 'test-fixture-lib') : [parseAxo(NOISE_FIXTURE, 'test-fixture-lib')];
  const item = items.find((i) => i.id === 'noise');
  assert.ok(item, 'no se encontro item con id "noise"');
  assert.strictEqual(item.id, 'noise');
  assert.strictEqual(item.library, 'test-fixture-lib');
  assert.strictEqual(item.description, 'white noise generator');
  assert.deepStrictEqual(item.inlets, [{ tag: 'frac32', name: 'in', description: 'input signal' }]);
  assert.deepStrictEqual(item.outlets, [{ tag: 'frac32', name: 'out', description: 'output signal' }]);
  assert.deepStrictEqual(item.params, [{ tag: 'frac32', name: 'p' }]);
  assert.deepStrictEqual(item.attribs, [{ tag: 'combo', name: 'a' }]);
});
test('parseAxo: glide fixture extrae inlets/outlets/params', () => {
  const items = Array.isArray(parseAxo(GLIDE_FIXTURE, 'test-fixture-lib')) ? parseAxo(GLIDE_FIXTURE, 'test-fixture-lib') : [parseAxo(GLIDE_FIXTURE, 'test-fixture-lib')];
  const item = items.find((i) => i.id === 'glide');
  assert.ok(item, 'no se encontro item con id "glide"');
  assert.strictEqual(item.id, 'glide');
  assert.strictEqual(item.description, 'exponential smooth with enable');
  assert.deepStrictEqual(item.inlets, [
    { tag: 'frac32', name: 'in', description: 'input' },
    { tag: 'bool32', name: 'en', description: 'enable' },
  ]);
  assert.deepStrictEqual(item.outlets, [{ tag: 'frac32', name: 'out', description: 'output' }]);
  assert.deepStrictEqual(item.params, [{ tag: 'frac32.u.map', name: 'time' }]);
  assert.deepStrictEqual(item.attribs, []);
});
test('parseAxo: mix 2 fixture (obj.normal simple)', () => {
  const items = Array.isArray(parseAxo(MIX2_FIXTURE, 'test-fixture-lib')) ? parseAxo(MIX2_FIXTURE, 'test-fixture-lib') : [parseAxo(MIX2_FIXTURE, 'test-fixture-lib')];
  const item = items.find((i) => i.id === 'mix 2');
  assert.ok(item, 'no se encontro item con id "mix 2"');
  assert.strictEqual(item.id, 'mix 2');
  assert.strictEqual(item.description, '2 input k-rate mixer');
  assert.ok(item.inlets.length >= 3, 'se esperaban al menos 3 inlets');
  assert.strictEqual(item.inlets.find((i) => i.name === 'bus_in').tag, 'frac32');
  assert.strictEqual(item.inlets.find((i) => i.name === 'in1').tag, 'frac32');
  assert.strictEqual(item.inlets.find((i) => i.name === 'in2').tag, 'frac32');
  assert.strictEqual(item.outlets.length, 1);
  assert.strictEqual(item.outlets[0].name, 'out');
  assert.strictEqual(item.params.length, 2);
  assert.strictEqual(item.params.find((p) => p.name === 'gain1').tag, 'frac32.u.map');
  assert.strictEqual(item.params.find((p) => p.name === 'gain2').tag, 'frac32.u.map');
});
test('ksoloti_index.json existe, cumple reglas de linea/BOM y contiene los 5 objetos objetivo con puertos correctos', () => {
  bomCheck(INDEX);
  lfCheck(INDEX);
  lineLimit(INDEX, 200);
  const idx = JSON.parse(readFileSync(INDEX, 'utf-8'));
  assert.ok(Array.isArray(idx), 'se esperaba un array');
  assert.ok(idx.length > 0, 'se esperaba al menos un item');
  const byId = new Map();
  for (const item of idx) {
    const key = item.library + '\x00' + item.id;
    if (!byId.has(key)) byId.set(key, []);
    byId.get(key).push(item);
  }
  const uniformEntry = byId.get('axoloti-factory\x00uniform').find((u) => u.sourcePath.endsWith('noise/uniform.axo'));
  assert.ok(uniformEntry, 'no se encontro noise/uniform.axo en index');
  assert.strictEqual(uniformEntry.outlets.length, 1);
  assert.strictEqual(uniformEntry.outlets[0].name, 'wave');
  assert.ok(uniformEntry.outlets[0].tag.startsWith('frac32buffer'), 'tag esperado frac32buffer/frac32buffer.bipolar');
  const sampleholdEntry = byId.get('axoloti-factory\x00samplehold').find((s) => s.sourcePath.includes('dist/samplehold.axo'));
  assert.ok(sampleholdEntry, 'no se encontro dist/samplehold.axo en index');
  assert.ok(sampleholdEntry.inlets.length >= 2, 'se esperaban al menos 2 inlets en dist/samplehold');
  assert.strictEqual(sampleholdEntry.inlets.find((i) => i.name === 'in').name, 'in');
  assert.strictEqual(sampleholdEntry.inlets.find((i) => i.name === 's_h').name, 's_h');
  assert.strictEqual(sampleholdEntry.outlets.length, 1);
  assert.strictEqual(sampleholdEntry.outlets[0].name, 'out');
  const glideEntry = byId.get('axoloti-factory\x00glide').find((g) => g.sourcePath.endsWith('math/glide.axo'));
  assert.ok(glideEntry, 'no se encontro math/glide.axo en index');
  assert.strictEqual(glideEntry.inlets.length, 2);
  assert.strictEqual(glideEntry.inlets.find((i) => i.name === 'in').name, 'in');
  assert.strictEqual(glideEntry.inlets.find((i) => i.name === 'en').name, 'en');
  assert.strictEqual(glideEntry.outlets.length, 1);
  assert.strictEqual(glideEntry.outlets[0].name, 'out');
  assert.strictEqual(glideEntry.params.length, 1);
  assert.strictEqual(glideEntry.params[0].name, 'time');
  const noteScaleEntry = byId.get('axoloti-factory\x00note scale').find((n) => n.sourcePath.endsWith('harmony/note scale.axo'));
  assert.ok(noteScaleEntry, 'no se encontro harmony/note scale.axo en index');
  assert.strictEqual(noteScaleEntry.inlets.length, 4);
  assert.strictEqual(noteScaleEntry.inlets.find((i) => i.name === 'note').name, 'note');
  assert.strictEqual(noteScaleEntry.inlets.find((i) => i.name === 'tonic').name, 'tonic');
  assert.strictEqual(noteScaleEntry.inlets.find((i) => i.name === 'offset').name, 'offset');
  assert.strictEqual(noteScaleEntry.inlets.find((i) => i.name === 'latch').name, 'latch');
  assert.strictEqual(noteScaleEntry.outlets.length, 1);
  assert.strictEqual(noteScaleEntry.outlets[0].name, 'note');
  assert.strictEqual(noteScaleEntry.params.length, 1);
  assert.strictEqual(noteScaleEntry.params[0].name, 'b12');
  const followerEntry = byId.get('axoloti-factory\x00follower').find((f) => f.sourcePath.endsWith('env/follower.axo'));
  assert.ok(followerEntry, 'no se encontro env/follower.axo en index');
  assert.strictEqual(followerEntry.inlets.length, 1);
  assert.strictEqual(followerEntry.inlets[0].name, 'in');
  assert.ok(followerEntry.inlets[0].tag.startsWith('frac32buffer'), 'tag esperado frac32buffer');
  assert.strictEqual(followerEntry.outlets.length, 1);
  assert.strictEqual(followerEntry.outlets[0].name, 'amp');
  assert.strictEqual(followerEntry.outlets[0].tag, 'frac32.positive');
  assert.strictEqual(followerEntry.attribs.length, 1);
  assert.strictEqual(followerEntry.attribs[0].name, 'time');
  assert.strictEqual(followerEntry.attribs[0].tag, 'combo');
  const mix2 = byId.get('axoloti-factory\x00mix 2');
  assert.ok(mix2 && mix2.length >= 2, 'se esperaban al menos 2 entries para mix 2');
  const mix2K = mix2.find((m) => m.sourcePath.endsWith('mix/mix 2.axo') && m.inlets.some((i) => i.tag === 'frac32'));
  assert.ok(mix2K, 'no se encontro mix 2 k-rate entry');
  assert.strictEqual(mix2K.inlets.length, 3);
  assert.strictEqual(mix2K.inlets.find((i) => i.name === 'bus_in').name, 'bus_in');
  assert.strictEqual(mix2K.inlets.find((i) => i.name === 'in1').name, 'in1');
  assert.strictEqual(mix2K.inlets.find((i) => i.name === 'in2').name, 'in2');
  assert.strictEqual(mix2K.outlets.length, 1);
  assert.strictEqual(mix2K.outlets[0].name, 'out');
  assert.strictEqual(mix2K.params.length, 2);
  assert.strictEqual(mix2K.params.find((p) => p.name === 'gain1').name, 'gain1');
  assert.strictEqual(mix2K.params.find((p) => p.name === 'gain2').name, 'gain2');
});
test('scripts/index_ksoloti_objects.mjs cumple reglas LF/BOM/lineas (<200)', () => {
  bomCheck('scripts/index_ksoloti_objects.mjs');
  lfCheck('scripts/index_ksoloti_objects.mjs');
  lineLimit('scripts/index_ksoloti_objects.mjs', 200);
});
test('parseAxo sobre archivos reales registra los puertos esperados', () => {
  const uniform = parseAxo(readFileSync(join(ROOT, 'axoloti-factory', 'objects', 'noise', 'uniform.axo'), 'utf8'), 'axoloti-factory');
  const arr = Array.isArray(uniform) ? uniform : [uniform];
  const target = arr.find((e) => e.id === 'noise/uniform');
  assert.ok(target, 'noise/uniform no encontrado entre los objetos parseados');
  assert.deepEqual(target.inlets, [], 'noise/uniform tiene inlets aunque no deberia');
  assert.deepEqual(target.params, [], 'noise/uniform tiene params aunque no deberia');
  const wave = target.outlets.find((o) => o.name === 'wave');
  assert.ok(wave, 'noise/uniform no tiene outlet wave');
  assert.equal(wave.tag, 'frac32buffer.bipolar', 'el outlet wave no es frac32buffer.bipolar');
  const sh = parseAxo(readFileSync(join(ROOT, 'axoloti-factory', 'objects', 'dist', 'samplehold.axo'), 'utf8'), 'axoloti-factory');
  const shArr = Array.isArray(sh) ? sh : [sh];
  const shTarget = shArr.find((e) => e.id === 'dist/samplehold');
  assert.ok(shTarget, 'dist/samplehold no encontrado');
  assert.ok(shTarget.inlets.length >= 2, 'dist/samplehold no tiene los inlets esperados');
  assert.ok(shTarget.inlets.some((i) => i.name === 'in'), 'dist/samplehold falta inlet in');
  assert.ok(shTarget.inlets.some((i) => i.name === 's_h'), 'dist/samplehold falta inlet s_h');
  assert.ok(shTarget.outlets.some((o) => o.name === 'out'), 'dist/samplehold falta outlet out');
});
test('index_ksoloti_objects.mjs produce salida JSON bien formada con --limit y --out', () => {
  const tmpOut = join(tmpdir(), 'ksoloti_index_draft.json');
  const result = spawnSync(execPath, [
    join('scripts', 'index_ksoloti_objects.mjs'),
    '--root', ROOT,
    '--limit', '30',
    '--out', tmpOut,
  ], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(tmpOut), 'no se escribio el archivo temporal de indice');
  const text = readFileSync(tmpOut, 'utf8');
  try {
    assert.ok(!text.includes('\r'), 'salida contiene CRLF');
    assert.ok(text.endsWith('\n'), 'salida no termina en salto de linea');
    assert.notEqual(text.charCodeAt(0), 0xEF, 'salida empieza con BOM');
    const parsed = JSON.parse(text);
    assert.ok(Array.isArray(parsed), 'la salida no es un array');
    assert.ok(parsed.length > 0, 'el limite bajo no produce entradas');
    assert.ok(parsed.length <= 30, 'el limite no se respeta en la salida');
    assert.ok(parsed.length >= 20, 'el limite produce pocas entradas para el reconteo');
    const ids = parsed.map((e) => e.id);
    assert.ok(new Set(ids).size === ids.length, 'hay ids duplicados en la salida limitada');
    for (const e of parsed) {
      assert.ok(typeof e.library === 'string' && e.library.length > 0, 'entry sin library');
      assert.ok(typeof e.id === 'string' && e.id.length > 0, 'entry sin id');
      assert.ok(Array.isArray(e.inlets), 'entry sin inlets array');
      assert.ok(Array.isArray(e.outlets), 'entry sin outlets array');
      assert.ok(Array.isArray(e.params), 'entry sin params array');
      assert.ok(Array.isArray(e.attribs), 'entry sin attribs array');
    }
    const libs = new Set(parsed.map((e) => e.library));
    assert.ok(libs.has('axoloti-factory'), 'falta entradas de axoloti-factory');
    assert.ok(libs.has('ksoloti-objects'), 'falta entradas de ksoloti-objects');
  } finally {
    try { rmSync(tmpOut, { force: true }); } catch { /* nop */ }
  }
});
