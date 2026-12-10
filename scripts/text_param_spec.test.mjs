// Parametro de texto en el manifiesto: validacion y tablas generadas (sin wasm ni export).
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';
import { emitCppSpecs } from './lib/emitCppSpecs.mjs';
import { emitTsCatalog } from './lib/emitTsCatalog.mjs';
import { loadSpecs } from './generate_registry.mjs';

const specWith = (param) => ({
  schemaVersion: '1.0',
  id: 'expr_test',
  metadata: { name: 'Expr Test', family: 'utility', version: '1.0.0', rack: { hp: 4 } },
  params: { formula: param },
  ports: [
    { id: 'in', label: 'IN', direction: 'in', type: 'audio' },
    { id: 'out', label: 'OUT', direction: 'out', type: 'audio' },
  ],
  export: { profile: 'desktop_only' },
});

const TEXT = { type: 'text', label: 'Formula', default: '$v1', maxLength: 64 };
const errorsOf = (param) => validateModuleSpec(specWith(param)).join('\n');
const cpp = () => emitCppSpecs([specWith(TEXT)]);
const ts = () => emitTsCatalog([specWith(TEXT)]);

test('un parametro de texto valida con label, default y maxLength', () => {
  assert.deepEqual(validateModuleSpec(specWith(TEXT)), []);
  assert.deepEqual(validateModuleSpec(specWith({ type: 'text', label: 'Formula', default: '' })), []);
});

test('rechaza texto con min, opciones o maxLength fuera de rango', () => {
  assert.match(errorsOf({ ...TEXT, min: 0 }), /params\.formula\.min: no aplica a un parametro de texto/);
  assert.match(errorsOf({ ...TEXT, choices: [{ label: 'A', value: 0 }] }), /params\.formula\.choices: no aplica/);
  assert.match(errorsOf({ ...TEXT, maxLength: 0 }), /params\.formula\.maxLength: se esperaba un entero entre 1 y 1024/);
  assert.match(errorsOf({ ...TEXT, maxLength: 4.5 }), /params\.formula\.maxLength/);
});

test('maxLength solo aplica al texto y el default cabe en el', () => {
  const numeric = { min: 0, max: 1, default: 0.5, maxLength: 8 };
  assert.match(errorsOf(numeric), /params\.formula\.maxLength: solo aplica a un parametro de texto/);
  assert.match(errorsOf({ type: 'text', label: 'Formula', default: 'abcde', maxLength: 4 }), /params\.formula\.default: no puede pasar de 4 caracteres/);
  assert.match(errorsOf({ type: 'text', label: 'Formula', default: 'a\u0000b' }), /params\.formula\.default: no admite el caracter NUL/);
});

test('rechaza default no textual, default ausente y type desconocido', () => {
  assert.match(errorsOf({ ...TEXT, default: 440 }), /params\.formula\.default: se esperaba texto/);
  assert.match(errorsOf({ type: 'text', label: 'Formula' }), /params\.formula\.default: se esperaba texto/);
  assert.match(errorsOf({ ...TEXT, type: 'blob' }), /params\.formula\.type: unico tipo admitido: "text"/);
});

test('el header generado da a los textos su propia tabla y su propio enum', () => {
  const header = cpp();
  assert.match(header, /enum class TextParamId : std::uint16_t\n\{\n    none = 0,\n    expr_test_formula = 1,/);
  assert.match(header, /std::array<ParamSpec, 0> kParams/);
  assert.match(header, /std::array<TextParamSpec, 1> kTextParams/);
  assert.match(header, /\{ TextParamId::expr_test_formula, ModuleId::expr_test, "formula", "Formula", "\$v1", 64 \},/);
  assert.match(header, /static_assert\(kTextParams\.size\(\) == 1\);/);
  assert.equal(header.split('\n').some((line) => line.trim().startsWith('ParamId::expr_test_formula')), false);
});

test('el catalogo TS emite textParams aparte y no toca los numericos', () => {
  const catalog = ts();
  assert.match(catalog, /export interface TextParamSpec/);
  assert.match(catalog, /readonly textParams\?: readonly TextParamSpec\[\];/);
  assert.match(catalog, /textParams: Object\.freeze\(\[/);
  assert.match(catalog, /Object\.freeze\(\{ id: "formula", label: "Formula", default: "\$v1", maxLength: 64 \}\),/);
  assert.doesNotMatch(catalog, /id: "formula", label: "Formula", min:/);
});

test('un catalogo sin textos no emite la lista textParams ni filas nuevas', () => {
  const numeric = loadSpecs().find((spec) => spec.id === 'vco');
  const catalog = emitTsCatalog([numeric]);
  assert.doesNotMatch(catalog, /textParams: Object\.freeze/);
  assert.match(emitCppSpecs([numeric]), /std::array<TextParamSpec, 0> kTextParams/);
});
