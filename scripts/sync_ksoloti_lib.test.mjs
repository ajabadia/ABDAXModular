import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAxo } from './ksoloti_axo_parser.mjs';
import { WRAPPERS, lintEmbeddedHeader, syncKsolotiLib } from './sync_ksoloti_lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIMITIVES = path.join(root, 'Source/DSP/Primitives');
const HEADERS = ['abd_wavefolder.hpp', 'abd_bob_filter.hpp', 'abd_slew.hpp'];
const readHeader = (name) => fs.readFileSync(path.join(PRIMITIVES, name), 'utf8');
const tmpDir = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const clean = (dir) => fs.rmSync(dir, { recursive: true, force: true });
const readManifest = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
const namesOf = (manifest, direction) =>
  manifest.ports.filter((port) => port.direction === direction).map((port) => port.id);

test('las 3 cabeceras de Source/DSP/Primitives pasan el lint de portabilidad', () => {
  for (const name of HEADERS) {
    const result = lintEmbeddedHeader(readHeader(name), name);
    assert.deepEqual(result.errors, [], `${name}: ${JSON.stringify(result.errors)}`);
    assert.equal(result.ok, true);
    assert.equal(result.filename, name);
  }
});

test('lintEmbeddedHeader rechaza double, std::clamp, <vector> y malloc(', () => {
  const source = [
    '#pragma once',
    '#include <cmath>',
    '#include <vector>',
    'inline double f(double x) { return std::clamp(x, 0.0f, 1.0f); }',
    'void* p = malloc(16);',
    'void g() { throw 1; auto* q = new int[4]; }',
  ].join('\n');
  const { ok, errors } = lintEmbeddedHeader(source, 'bad.hpp');
  assert.equal(ok, false);
  const rules = new Set(errors.map((error) => error.rule));
  for (const rule of ['double', 'std::clamp', 'stl', 'malloc', 'throw', 'new']) {
    assert.equal(rules.has(rule), true, `no detecta ${rule}`);
  }
  assert.equal(errors.some((error) => error.line === 2), false, '<cmath> no debe marcarse');
  assert.deepEqual(errors.filter((error) => error.rule === 'stl').map((error) => error.text), ['<vector>']);
  assert.deepEqual(errors.filter((error) => error.rule === 'malloc').map((error) => error.line), [5]);
});

test('el lint ignora comentarios de linea y de bloque', () => {
  const source = [
    '#pragma once',
    '// double, std::clamp, <vector>, malloc(, new y throw con 0.5',
    '/* heredado de Pd: double x = 0.25; malloc(8); */',
    '/*',
    '   throw 2; <iostream> 1e-3',
    '*/',
    'constexpr float kGain = 0.5f; // 1.0 double fuera de codigo',
  ].join('\n');
  assert.deepEqual(lintEmbeddedHeader(source, 'comentarios.hpp').errors, []);
});

test('rechaza literales flotantes sin sufijo f y acepta 0.5f / 1e-3f / 2.0F', () => {
  const bad = lintEmbeddedHeader('float a = 0.5; float b = 1e-3; float c = 2.0f;', 'literal.hpp');
  assert.deepEqual(bad.errors.map((error) => error.text), ['0.5', '1e-3']);
  assert.equal(bad.errors.every((error) => error.rule === 'float-suffix'), true);
  assert.equal(lintEmbeddedHeader('float a = 0.5f; float b = 1e-3f; float c = 2.0F; float d[4] = {0.0f};', 'ok.hpp').ok, true);
});

test('syncKsolotiLib genera dsp_core/*.hpp y los .axo parseables en un directorio temporal', () => {
  const out = tmpDir('abdsynths-sync-');
  try {
    const report = syncKsolotiLib({ outDir: out, dryRun: false });
    const coreDir = path.join(out, 'abdsynths', 'dsp_core');
    assert.equal(report.dryRun, false);
    for (const name of HEADERS) {
      assert.equal(fs.existsSync(path.join(coreDir, name)), true, `${name} no copiada`);
    }
    assert.equal(fs.readFileSync(path.join(coreDir, 'abd_wavefolder.hpp'), 'utf8'), readHeader('abd_wavefolder.hpp'));
    const axoFiles = fs.readdirSync(path.join(out, 'abdsynths')).filter((name) => name.endsWith('.axo')).sort();
    assert.deepEqual(axoFiles, ['slew_glide.axo', 'wavefolder.axo']);
    for (const wrapper of WRAPPERS) {
      const xml = fs.readFileSync(path.join(out, 'abdsynths', `${wrapper.id}.axo`), 'utf8');
      const [obj] = parseAxo(xml, 'abdsynths');
      const manifest = readManifest(wrapper.manifest);
      assert.equal(obj.id, wrapper.id);
      assert.equal(xml.includes(`<include>./dsp_core/${wrapper.header}</include>`), true);
      assert.deepEqual(obj.inlets.map((port) => port.name), namesOf(manifest, 'in'), `${wrapper.id}: inlets`);
      assert.deepEqual(obj.outlets.map((port) => port.name), namesOf(manifest, 'out'), `${wrapper.id}: outlets`);
      const args = (wrapper.params ?? Object.keys(manifest.params)).join(', ');
      assert.deepEqual(obj.params.map((param) => param.name), args.split(', '), `${wrapper.id}: params`);
      assert.equal(xml.includes(`core.setParamsNormalized(${args});`), true, `${wrapper.id}: krate no encaja con la firma`);
      assert.equal(report.written.includes(path.join(out, 'abdsynths', `${wrapper.id}.axo`)), true);
    }
    assert.equal(report.written.length, HEADERS.length + WRAPPERS.length);
  } finally {
    clean(out);
  }
});

test('el wrapper de wavefolder solo pasa drive a setParamsNormalized', () => {
  const out = tmpDir('abdsynths-signature-');
  try {
    syncKsolotiLib({ outDir: out });
    const libDir = path.join(out, 'abdsynths');
    const wavefolder = fs.readFileSync(path.join(libDir, 'wavefolder.axo'), 'utf8');
    const [obj] = parseAxo(wavefolder, 'abdsynths');
    assert.deepEqual(obj.params.map((param) => param.name), ['drive']);
    assert.equal(wavefolder.includes('core.setParamsNormalized(drive);'), true);
    assert.equal(wavefolder.includes('int32_t param_drive;'), true);
    for (const gone of ['symmetry', 'tone', 'tune']) {
      assert.equal(wavefolder.includes(`param_${gone}`), false, `${gone} no debe llegar al .axo`);
    }
    // El manifiesto del plugin de escritorio no se toca: sigue siendo la fuente de los 4 params.
    assert.deepEqual(Object.keys(readManifest(WRAPPERS[0].manifest).params), ['drive', 'symmetry', 'tone', 'tune']);
    const slew = fs.readFileSync(path.join(libDir, 'slew_glide.axo'), 'utf8');
    assert.equal(slew.includes('core.setParamsNormalized(rise, fall, mode);'), true);
  } finally {
    clean(out);
  }
});

test('dryRun no escribe nada y agrega los avisos de coste al informe', () => {
  const src = tmpDir('abdsynths-dry-src-');
  const out = tmpDir('abdsynths-dry-');
  try {
    fs.writeFileSync(path.join(src, 'cost.hpp'), '#pragma once\ninline float f(const float* in, float* out, int n) {\n  for (int i = 0; i < n; ++i) {\n    out[i] = std::sin(in[i]);\n  }\n}\n', 'utf8');
    const report = syncKsolotiLib({ sourceDir: src, outDir: out, dryRun: true, audioLoops: true });
    assert.equal(report.dryRun, true);
    assert.deepEqual(report.written, []);
    assert.equal(report.headers.reduce((total, header) => total + header.warnings.length, 0), 1);
    assert.equal(fs.existsSync(path.join(out, 'abdsynths')), false, 'dryRun creo directorios');
    assert.equal(report.planned.length, 1, 'solo se planifica la cabecera del sourceDir temporal');
    assert.deepEqual(report.axo, [], 'sin las cabeceras de los wrappers no se planifica ningun .axo');
  } finally {
    clean(out);
  }
});

test('un .hpp no portable aborta la sincronizacion sin escribir en disco', () => {
  const src = tmpDir('abdsynths-src-');
  const out = tmpDir('abdsynths-out-');
  try {
    fs.writeFileSync(path.join(src, 'bad.hpp'), '#pragma once\nstatic double f(double x) { return x * 0.5; }\n', 'utf8');
    assert.throws(() => syncKsolotiLib({ sourceDir: src, outDir: out }), /lint de portabilidad fallido/);
    assert.equal(fs.existsSync(path.join(out, 'abdsynths')), false);
  } finally {
    clean(src);
    clean(src);
    clean(out);
  }
});

test('los nucleos reales salen limpios: el seno rapido no usa libm y el pow de slew es k-rate', () => {
  const source = readHeader('abd_wavefolder.hpp');
  assert.equal(source.includes('std::floor'), false, 'el wrap debe resolverse con cast a int');
  const wavefolder = lintEmbeddedHeader(source, 'abd_wavefolder.hpp', { audioLoops: true });
  assert.deepEqual(wavefolder.errors, []);
  assert.deepEqual(wavefolder.warnings, []);
  const slew = lintEmbeddedHeader(readHeader('abd_slew.hpp'), 'abd_slew.hpp', { audioLoops: true });
  assert.deepEqual(slew.warnings, [], 'std::pow de setParamsNormalized es k-rate');
  assert.deepEqual(lintEmbeddedHeader(source, 'abd_wavefolder.hpp').warnings, []);
});

test('audioLoops avisa de pow/floor/sin/cos/exp dentro de bucles y funciones alcanzadas por muestra', () => {
  const source = [
    '#pragma once',
    'class X {',
    '    void setParams(float g) noexcept { level_ = std::pow(g, 2.0f); }',
    '    inline float helper(float x) noexcept { return std::floor(x) + std::sin(x) + std::cos(x); }',
    '    inline float tick(float x) noexcept { return helper(x); }',
    '    void processBlock(const float* in, float* out, int n) noexcept {',
    '        for (int i = 0; i < n; ++i) {',
    '            out[i] = tick(in[i]) * level_ + std::pow(0.5f, in[i]) * std::exp(-in[i]);',
    '        }',
    '    }',
    '};',
  ].join('\n');
  const { errors, warnings } = lintEmbeddedHeader(source, 'loop.hpp', { audioLoops: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.map((warning) => warning.rule), ['floor-in-audio-loop', 'sin-in-audio-loop', 'cos-in-audio-loop', 'pow-in-audio-loop', 'exp-in-audio-loop']);
  assert.deepEqual(warnings.map((warning) => warning.line), [4, 4, 4, 8, 8]);
  assert.deepEqual(lintEmbeddedHeader(source, 'loop.hpp').warnings, []);
});

test('scripts nuevos: LF puro, sin BOM y por debajo de 200 lineas', () => {
  for (const relative of ['scripts/sync_ksoloti_lib.mjs', 'scripts/sync_ksoloti_lib.test.mjs', 'scripts/lib/audio_loop_lint.mjs']) {
    const bytes = fs.readFileSync(path.join(root, relative));
    const text = bytes.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative} usa CRLF`);
    assert.equal(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), false, `${relative} tiene BOM`);
    assert.ok(text.split('\n').length - 1 < 200, `${relative} supera las 200 lineas`);
  }
});
