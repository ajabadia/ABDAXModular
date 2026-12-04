// Validacion de los borradores de Oleada 7 (expansion portable Ksoloti).
// Uso: node --test scripts/wave7_drafts.test.mjs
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
  { path: 'specs/wave7/macro_osc.module.json', id: 'macro_osc', family: 'osc', hp: 10 },
  { path: 'specs/wave7/edrum_kick.module.json', id: 'edrum_kick', family: 'osc', hp: 8 },
  { path: 'specs/wave7/pan_cv.module.json', id: 'pan_cv', family: 'utility', hp: 6 },
  { path: 'specs/wave7/stomp_drive.module.json', id: 'stomp_drive', family: 'fx', hp: 6 },
  { path: 'specs/wave7/rand_cv.module.json', id: 'rand_cv', family: 'utility', hp: 6 },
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

// Resuelve "dir/objeto" contra los sourcePath del indice; los ids del indice vienen
// escapados en HTML (por ejemplo "&gt;" para math/GT.axo).
function axoEntries(objectId) {
  const cut = objectId.lastIndexOf('/');
  const dir = objectId.slice(0, cut);
  const name = objectId.slice(cut + 1);
  return index.filter((entry) => {
    const parts = entry.sourcePath.split(BACKSLASH);
    return parts[parts.length - 2] === dir && unescapeHtml(entry.id) === name;
  });
}

function axoErrors(spec) {
  const errors = [];
  const { object, portMap = {}, paramMap = {} } = spec.export.axoloti;
  const entries = axoEntries(object);
  if (entries.length === 0) return [`${object} no esta indexado en ksoloti_index.json`];
  const ports = new Map();
  const params = new Set();
  for (const entry of entries) {
    for (const port of entry.inlets) ports.set(port.name, (ports.get(port.name) ?? new Set()).add('in'));
    for (const port of entry.outlets) ports.set(port.name, (ports.get(port.name) ?? new Set()).add('out'));
    for (const param of entry.params) if (typeof param.name === 'string') params.add(param.name);
  }
  const directionsById = new Map(spec.ports.map((port) => [port.id, port.direction]));
  for (const [portId, axoPort] of Object.entries(portMap)) {
    const directions = ports.get(axoPort);
    if (directions === undefined) errors.push(`${object} no expone el puerto "${axoPort}" (${portId})`);
    else if (!directions.has(directionsById.get(portId))) errors.push(`"${axoPort}" no respeta la direccion de ${portId}`);
  }
  for (const [paramId, axoParam] of Object.entries(paramMap)) {
    if (!params.has(axoParam)) errors.push(`${object} no expone el parametro "${axoParam}" (${paramId})`);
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
