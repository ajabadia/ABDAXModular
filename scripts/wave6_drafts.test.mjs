// Validacion de los borradores de Oleada 6 (pack portable Ksoloti).
// Uso: node --test scripts/wave6_drafts.test.mjs
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';

const LS = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const BACKSLASH = String.fromCharCode(92);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

const schema = JSON.parse(readFileSync('specs/schema/module.schema.json', 'utf-8'));
const index = JSON.parse(readFileSync('specs/ksoloti/ksoloti_index.json', 'utf-8'));

const MODULES = [
  { path: 'specs/wave6/math_ops.module.json', id: 'math_ops', family: 'utility', hp: 4 },
  { path: 'specs/wave6/comparator_logic.module.json', id: 'comparator_logic', family: 'utility', hp: 4 },
  { path: 'specs/wave6/clock_divider.module.json', id: 'clock_divider', family: 'sequencer', hp: 6 },
  { path: 'specs/wave6/step_seq_16.module.json', id: 'step_seq_16', family: 'sequencer', hp: 12 },
  { path: 'specs/wave6/crossfader.module.json', id: 'crossfader', family: 'utility', hp: 6 },
  { path: 'specs/wave6/rectifier.module.json', id: 'rectifier', family: 'fx', hp: 4 },
];

const read = (path) => readFileSync(path, 'utf-8');
const load = (path) => JSON.parse(read(path));
const unescapeHtml = (text) => text.split('&lt;').join('<').split('&gt;').join('>').split('&amp;').join('&');

const TYPE_CHECKS = {
  object: (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
  array: (value) => Array.isArray(value),
  string: (value) => typeof value === 'string',
  number: (value) => typeof value === 'number' && Number.isFinite(value),
  integer: (value) => Number.isInteger(value),
  boolean: (value) => typeof value === 'boolean',
};

function resolveRef(node) {
  if (typeof node?.$ref !== 'string') return node;
  return schema.definitions[node.$ref.replace('#/definitions/', '')];
}

// Subconjunto draft-07 suficiente para module.schema.json ($ref, type, const, enum,
// pattern, minLength, minimum, exclusiveMinimum, multipleOf, required, properties,
// additionalProperties, propertyNames, items).
function checkSchema(value, node, at, errors) {
  const rule = resolveRef(node);
  if (rule === undefined) return errors.push(`${at}: $ref sin resolver`);
  if (rule.const !== undefined && value !== rule.const) errors.push(`${at}: se esperaba ${JSON.stringify(rule.const)}`);
  if (rule.enum && !rule.enum.includes(value)) errors.push(`${at}: valor no permitido ${JSON.stringify(value)}`);
  if (rule.type !== undefined && !TYPE_CHECKS[rule.type](value)) return errors.push(`${at}: tipo esperado ${rule.type}`);
  if (typeof value === 'string') {
    if (rule.pattern && !new RegExp(rule.pattern).test(value)) errors.push(`${at}: no cumple ${rule.pattern}`);
    if (rule.minLength !== undefined && value.length < rule.minLength) errors.push(`${at}: minimo ${rule.minLength} caracteres`);
  }
  if (typeof value === 'number') {
    if (rule.minimum !== undefined && value < rule.minimum) errors.push(`${at}: minimo ${rule.minimum}`);
    if (rule.exclusiveMinimum !== undefined && value <= rule.exclusiveMinimum) errors.push(`${at}: debe superar ${rule.exclusiveMinimum}`);
    if (rule.multipleOf !== undefined && Math.abs(value / rule.multipleOf - Math.round(value / rule.multipleOf)) > 1e-9) {
      errors.push(`${at}: debe ser multiplo de ${rule.multipleOf}`);
    }
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => checkSchema(item, rule.items ?? {}, `${at}[${i}]`, errors));
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  for (const key of rule.required ?? []) if (!(key in value)) errors.push(`${at}.${key}: falta`);
  if (rule.propertyNames?.pattern) {
    for (const key of Object.keys(value)) {
      if (!new RegExp(rule.propertyNames.pattern).test(key)) errors.push(`${at}.${key}: nombre no permitido`);
    }
  }
  for (const [key, item] of Object.entries(value)) {
    if (rule.properties?.[key] !== undefined) checkSchema(item, rule.properties[key], `${at}.${key}`, errors);
    else if (rule.additionalProperties === false) errors.push(`${at}.${key}: propiedad no permitida`);
    else if (typeof rule.additionalProperties === 'object') checkSchema(item, rule.additionalProperties, `${at}.${key}`, errors);
  }
}

// Resuelve "dir/objeto" contra los sourcePath del indice. Los ids del indice vienen
// escapados en HTML (por ejemplo "&gt;" para math/GT.axo), de ahi unescapeHtml.
function axoEntries(objectId) {
  const cut = objectId.lastIndexOf('/');
  const dir = objectId.slice(0, cut);
  const name = objectId.slice(cut + 1);
  return index.filter((entry) => {
    const parts = entry.sourcePath.split(BACKSLASH);
    return parts[parts.length - 2] === dir && unescapeHtml(entry.id) === name;
  });
}

function axoSurface(entries) {
  const ports = new Map();
  const params = new Set();
  for (const entry of entries) {
    for (const port of entry.inlets) ports.set(port.name, (ports.get(port.name) ?? new Set()).add('in'));
    for (const port of entry.outlets) ports.set(port.name, (ports.get(port.name) ?? new Set()).add('out'));
    for (const param of entry.params) if (typeof param.name === 'string') params.add(param.name);
  }
  return { ports, params };
}

function axoErrors(spec) {
  const errors = [];
  const { object, portMap = {}, paramMap = {} } = spec.export.axoloti;
  const entries = axoEntries(object);
  if (entries.length === 0) return [`${object} no esta indexado en ksoloti_index.json`];
  const surface = axoSurface(entries);
  const portsById = new Map(spec.ports.map((port) => [port.id, port.direction]));
  for (const [portId, axoPort] of Object.entries(portMap)) {
    const directions = surface.ports.get(axoPort);
    if (directions === undefined) errors.push(`${object} no expone el puerto "${axoPort}" (${portId})`);
    else if (!directions.has(portsById.get(portId))) errors.push(`"${axoPort}" no respeta la direccion de ${portId}`);
  }
  for (const [paramId, axoParam] of Object.entries(paramMap)) {
    if (!surface.params.has(axoParam)) errors.push(`${object} no expone el parametro "${axoParam}" (${paramId})`);
  }
  return errors;
}

for (const expected of MODULES) {
  const spec = load(expected.path);

  test(`${expected.path}: fichero LF puro, sin BOM y < 200 lineas`, () => {
    const buffer = readFileSync(expected.path);
    assert.ok(!buffer.slice(0, 3).equals(BOM), `BOM detectado en ${expected.path}`);
    assert.ok(!read(expected.path).includes(String.fromCharCode(CR)), `CR detectado en ${expected.path}`);
    const lines = read(expected.path).split(String.fromCharCode(LS)).filter((line) => line !== '');
    assert.ok(lines.length < 200, `${expected.path}: ${lines.length} lineas`);
  });

  test(`${expected.path}: cumple specs/schema/module.schema.json`, () => {
    const structural = [];
    checkSchema(spec, schema, '$', structural);
    const semantic = validateModuleSpec(spec);
    assert.deepEqual(structural, [], `Esquema JSON: ${structural.join('; ')}`);
    assert.deepEqual(semantic, [], `Contrato del manifiesto: ${semantic.join('; ')}`);
  });

  test(`${expected.path}: identidad, familia, HP y perfil portable`, () => {
    assert.equal(spec.id, expected.id);
    assert.equal(spec.metadata.family, expected.family);
    assert.equal(spec.metadata.rack.hp, expected.hp);
    assert.equal(spec.export.profile, 'portable');
    assert.ok(spec.export.axoloti, 'falta export.axoloti');
  });

  test(`${expected.path}: .axo, portMap y paramMap existen en ksoloti_index.json`, () => {
    assert.deepEqual(axoErrors(spec), []);
  });
}

test('rechaza manifiestos invalidos: esquema, .axo, portMap y paramMap', () => {
  const base = load('specs/wave6/step_seq_16.module.json');
  const mutant = (mutate) => { const copy = structuredClone(base); mutate(copy); return copy; };
  const schemaErrors = (spec) => { const errors = []; checkSchema(spec, schema, '$', errors); return errors; };
  const semanticErrors = (spec) => validateModuleSpec(spec);

  const unknownObject = mutant((spec) => { spec.export.axoloti.object = 'math/no existe'; });
  assert.ok(axoErrors(unknownObject).length > 0, 'un .axo inexistente debe fallar');

  const wrongPort = mutant((spec) => { spec.export.axoloti.portMap.cv = 'no_existe'; });
  assert.ok(axoErrors(wrongPort).length > 0, 'un puerto .axo inexistente debe fallar');

  const wrongDirection = mutant((spec) => { spec.export.axoloti.portMap.clock = 'o'; });
  assert.ok(axoErrors(wrongDirection).length > 0, 'un puerto con direccion contraria debe fallar');

  const wrongParam = mutant((spec) => { spec.export.axoloti.paramMap.step1 = 'b99'; });
  assert.ok(axoErrors(wrongParam).length > 0, 'un parametro .axo inexistente debe fallar');

  const wrongFamily = mutant((spec) => { spec.metadata.family = 'mezclador'; });
  assert.ok(schemaErrors(wrongFamily).length > 0, 'una familia fuera del enum debe fallar');

  const forbiddenKey = mutant((spec) => { spec.metadata.extra = true; });
  assert.ok(schemaErrors(forbiddenKey).length > 0, 'una propiedad no permitida debe fallar');

  const unknownParamKey = mutant((spec) => { spec.export.axoloti.paramMap.step17 = 'b16'; });
  assert.ok(semanticErrors(unknownParamKey).length > 0, 'una clave de paramMap inexistente debe fallar');
});
