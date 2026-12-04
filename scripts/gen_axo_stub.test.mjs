import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAxo } from './ksoloti_axo_parser.mjs';
import { APP_VERSION, axoUuid, generateAxo } from './gen_axo_stub.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WAVEFOLDER = {
  manifest: 'specs/wave5/wavefolder.module.json',
  className: 'abd::dsp::Wavefolder',
  header: '../dsp_core/abd_wavefolder.hpp',
};
const SLEW = {
  manifest: 'specs/modules/slew_glide.module.json',
  className: 'abd::dsp::SlewLimiter',
  header: '../dsp_core/abd_slew.hpp',
};
const readManifest = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const PORT_TAG = {
  in: { audio: 'frac32buffer', cv: 'frac32', gate: 'bool32.risingfalling', trig: 'bool32.risingfalling' },
  out: { audio: 'frac32buffer', cv: 'frac32', gate: 'bool32', trig: 'bool32' },
};
// parseAxo solo lee el primer atributo de cada puerto (name), asi que description vuelve vacia.
const expectedPorts = (manifest, direction) =>
  manifest.ports
    .filter((port) => port.direction === direction)
    .map((port) => ({ tag: PORT_TAG[direction][port.type], name: port.id, description: '' }));
// parseAxo registra solo tag y name en <params>.
const expectedParams = (manifest) =>
  Object.entries(manifest.params).map(([name]) => ({ tag: 'frac32.u.map', name }));

const generated = {
  wavefolder: generateAxo(WAVEFOLDER),
  slew: generateAxo(SLEW),
};

test('los .axo de wavefolder y slew_glide parsean y conservan inlets, outlets y params', () => {
  for (const [key, config] of Object.entries({ wavefolder: WAVEFOLDER, slew: SLEW })) {
    const parsed = parseAxo(generated[key], 'abdsynths');
    assert.ok(Array.isArray(parsed) && parsed.length === 1, `${key}: parseAxo no devuelve un objeto`);
    const manifest = readManifest(config.manifest);
    const [obj] = parsed;
    assert.equal(obj.id, manifest.id);
    assert.deepEqual(obj.inlets, expectedPorts(manifest, 'in'), `${key}: inlets alterados`);
    assert.deepEqual(obj.outlets, expectedPorts(manifest, 'out'), `${key}: outlets alterados`);
    assert.deepEqual(obj.params, expectedParams(manifest), `${key}: params alterados`);
  }
});

test('wavefolder usa frac32buffer en audio, frac32 en CV y frac32.u.map en sus 4 params', () => {
  const [obj] = parseAxo(generated.wavefolder, 'abdsynths');
  assert.deepEqual(obj.inlets.map((port) => port.tag), ['frac32buffer', 'frac32']);
  assert.deepEqual(obj.outlets.map((port) => port.tag), ['frac32buffer']);
  assert.deepEqual(obj.params.map((param) => param.name), ['drive', 'symmetry', 'tone', 'tune']);
});

test('slew_glide usa bool32.risingfalling para el trig y frac32 de salida', () => {
  const [obj] = parseAxo(generated.slew, 'abdsynths');
  assert.deepEqual(obj.inlets, [
    { tag: 'frac32', name: 'in', description: '' },
    { tag: 'frac32', name: 'in2', description: '' },
    { tag: 'bool32.risingfalling', name: 'trig', description: '' },
  ]);
  assert.deepEqual(obj.outlets, [{ tag: 'frac32', name: 'out', description: '' }]);
});

test('incluye la cabecera compartida y los bloques Q27 con __SSAT', () => {
  for (const xmlText of Object.values(generated)) {
    assert.match(xmlText, /<includes>\s*<include>\.\/dsp_core\/abd_(wavefolder|slew)\.hpp<\/include>\s*<\/includes>/);
    assert.equal(xmlText.includes('<code.declaration>'), true);
    assert.equal(xmlText.includes('<code.init>'), true);
    assert.equal(xmlText.includes('<code.krate>'), true);
    assert.equal(xmlText.includes('<code.srate>'), true);
    assert.equal(xmlText.includes('134217728.0f'), true);
    assert.equal(xmlText.includes('kQ27ToFloat'), true);
    assert.match(xmlText, /__SSAT\(\(int32_t\)\(out_f\[(?:i|15)\] \* 134217728\.0f\), 28\)/);
  }
  assert.match(generated.wavefolder, /<include>\.\/dsp_core\/abd_wavefolder\.hpp<\/include>/);
  assert.match(generated.slew, /<include>\.\/dsp_core\/abd_slew\.hpp<\/include>/);
  assert.equal(generated.wavefolder.includes('abd::dsp::Wavefolder core;'), true);
  assert.equal(generated.slew.includes('abd::dsp::SlewLimiter core;'), true);
});

test('raiz objdefs, version Ksoloti declarada y XML LF con salto final', () => {
  for (const xmlText of Object.values(generated)) {
    assert.equal(xmlText.startsWith('<objdefs>\n'), true, 'la raiz debe ser <objdefs> que parsea Ksoloti');
    assert.equal(xmlText.trimEnd().endsWith('</objdefs>'), true);
    assert.equal(xmlText.includes(APP_VERSION), true);
    assert.equal(xmlText.includes('\r'), false);
    assert.equal(xmlText.endsWith('\n'), true);
  }
});

test('uuid determinista por modulo, clase y cabecera', () => {
  const again = generateAxo(WAVEFOLDER);
  assert.equal(again, generated.wavefolder, 'misma entrada, mismo XML');
  const uuid = axoUuid('wavefolder', WAVEFOLDER.className, WAVEFOLDER.header);
  assert.match(uuid, /^[a-f0-9]{40}$/);
  assert.equal(generated.wavefolder.includes(`uuid="${uuid}"`), true);
  assert.notEqual(uuid, axoUuid('wavefolder', 'abd::dsp::Otro', WAVEFOLDER.header));
  assert.notEqual(uuid, axoUuid('wavefolder', WAVEFOLDER.className, '../dsp_core/otro.hpp'));
});

test('acepta el manifiesto ya parseado y normaliza rutas de include', () => {
  const fromObject = generateAxo({ ...WAVEFOLDER, manifest: readManifest(WAVEFOLDER.manifest) });
  assert.equal(fromObject, generated.wavefolder);
  assert.equal(generateAxo({ ...WAVEFOLDER, header: 'dsp_core/abd_wavefolder.hpp' }), generated.wavefolder);
  assert.equal(generateAxo({ ...WAVEFOLDER, header: './dsp_core/abd_wavefolder.hpp' }), generated.wavefolder);
  assert.throws(() => generateAxo({ manifest: { id: 'x', metadata: {} }, className: 'A', header: 'a.hpp' }), /ports/);
});

test('scripts nuevos: LF puro, sin BOM y por debajo de 200 lineas', () => {
  for (const relative of ['scripts/gen_axo_stub.mjs', 'scripts/gen_axo_stub.test.mjs']) {
    const bytes = fs.readFileSync(path.join(root, relative));
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative} usa CRLF`);
    assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false, `${relative} tiene BOM`);
    assert.ok(text.split('\n').length - 1 < 200, `${relative} supera las 200 lineas`);
  }
});
