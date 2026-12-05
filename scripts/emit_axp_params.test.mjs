// Regresion: los modulos con parametros deben emitir <params> con el tipo real
// del .axo en su .axp, y los que no tienen parametros deben seguir con <params/>.
// Cubre el perfil stock y el abd_custom (pack de objetos abdsynths/*.axo).
import fs from 'node:fs';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';
import { emitAxp, ABD_CUSTOM_AXO_PACK } from '../WebUI/src/io/emitAxp.mjs';

const MODULES_DIR = 'specs/modules';
const INDEX_PATH = 'specs/ksoloti/ksoloti_index.json';

const loadCatalog = () => {
  const catalog = new Map();
  for (const file of fs.readdirSync(MODULES_DIR)) {
    if (!file.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(`${MODULES_DIR}/${file}`, 'utf8'));
    catalog.set(spec.id, spec);
  }
  return catalog;
};

const catalog = loadCatalog();
const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
const relObject = (path) => String(path).split('\\').join('/').replace(/^.*\/objects\//, '').replace(/\.axo$/, '');

// Tipos declarados por el propio .axo del objeto, leidos del indice Ksoloti.
const axoParamTags = (object) => {
  const entry = index.find((e) => relObject(e.sourcePath) === object);
  assert.ok(entry, `el objeto ${object} no esta en ${INDEX_PATH}`);
  return new Map(entry.params.map((p) => [p.name, p.tag]));
};

// Algunos objetos del indice no listan sus parametros; ahi solo se comprueba el nombre.
const axoParamTagsOrNull = (object) => {
  const entry = index.find((e) => relObject(e.sourcePath) === object);
  if (!entry || !Array.isArray(entry.params) || entry.params.length === 0) return null;
  return new Map(entry.params.map((p) => [p.name, p.tag]));
};

const specOf = (id) => {
  const spec = catalog.get(id);
  assert.ok(spec, `modulo ${id} no encontrado en ${MODULES_DIR}`);
  return spec;
};

const emit = (id, overrides = {}, options = {}) => {
  const spec = specOf(id);
  const params = Object.fromEntries(
    Object.entries(spec.params ?? {}).map(([key, def]) => [key, key in overrides ? overrides[key] : def.default]),
  );
  const patch = { rack: { modules: [{ instanceId: 'm', moduleId: id, params }] }, cables: [] };
  const graph = resolveExport({ catalog, patch });
  return emitAxp(graph, [], options);
};

const objBlock = (xml) => {
  const start = xml.indexOf('<obj ');
  const end = xml.indexOf('</obj>');
  assert.ok(start >= 0 && end > start, 'el .axp no contiene ningun <obj>');
  return xml.slice(start, end + 6);
};

const paramsOf = (xml) => {
  const block = objBlock(xml);
  if (block.includes('<params/>')) return null;
  const match = block.match(/<params>\n([\s\S]*?)\n\s+<\/params>/);
  assert.ok(match, 'el .axp emite <params> en un formato inesperado');
  return [...match[1].matchAll(/<([^\s>]+) name="([^"]+)" value="([^"]+)"\/>/g)]
    .map(([, tag, name, value]) => ({ tag, name, value: Number(value) }));
};

// Todo modulo exportable que declara parametros debe verterlos en su .axp.
const CON_PARAMS = [...catalog.entries()]
  .filter(([, spec]) => spec.export?.profile !== 'desktop_only')
  .filter(([, spec]) => Object.keys(spec.export?.axoloti?.paramMap ?? {}).length > 0)
  .map(([id]) => id)
  .sort();
const SIN_PARAMS = [
  'pink_noise', 'lfsr_burst', 'gate_and', 'gate_xor', 'toggle_ff', 'impulse', 'bitcrusher', 'mux8',
  'gate_or', 'window_shape', 'note_to_hz',
];

test('emitAxp: los modulos con parametros emiten <params> con el tipo del .axo', () => {
  assert.ok(CON_PARAMS.length > 0, 'ningun modulo con parametros exportables');
  for (const id of CON_PARAMS) {
    const spec = specOf(id);
    const object = spec.export.axoloti.object;
    const paramMap = spec.export.axoloti.paramMap ?? {};
    const tags = axoParamTagsOrNull(object);
    const params = paramsOf(emit(id));
    assert.ok(params, `${id}: emite <params/> aunque declara parametros`);
    const declared = Object.keys(spec.params ?? {});
    const mapped = Object.keys(paramMap).filter((key) => declared.includes(key));
    assert.equal(params.length, mapped.length, `${id}: se esperaban ${mapped.length} params en el .axp`);
    for (const key of mapped) {
      const target = paramMap[key];
      assert.ok(target, `${id}: el parametro ${key} no tiene equivalente en el .axo`);
      const emitted = params.find((p) => p.name === target);
      assert.ok(emitted, `${id}: falta el parametro ${target} en el .axp`);
      const axoTag = tags?.get(target);
      // El indice deja el tag sin resolver en algunos parametros del .axo.
      if (axoTag && axoTag !== 'undefined') {
        assert.equal(emitted.tag, axoTag, `${id}: tipo distinto al del .axo para ${target}`);
      }
    }
  }
});

test('emitAxp: los valores del .axp dependen del patch y no de los defaults', () => {
  const notch = (reso) => paramsOf(emit('notch_filter', { reso })).find((p) => p.name === 'reso').value;
  assert.equal(notch(0.25), 15.75);
  assert.equal(notch(0.75), 47.25);

  // El parametro se llama `fund` en el manifiesto y `fundamental` en el .axo.
  const fundamental = (value) => paramsOf(emit('sine_harmonics', { fund: value })).find((p) => p.name === 'fundamental').value;
  assert.equal(fundamental(1), 63);
  assert.equal(fundamental(0.5), 31.5);

  // macro_osc usa el mismo objeto que sine_harmonics con otro nombre de parametro.
  const armonico = (value) => paramsOf(emit('macro_osc', { h2: value })).find((p) => p.name === '2nd').value;
  assert.equal(armonico(0.5), 31.5);
  assert.equal(armonico(0.25), 15.75);

  // Los pasos de step_seq_16 van por el objeto selector deslizante.
  const paso = (value) => paramsOf(emit('step_seq_16', { step1: value })).find((p) => p.name === 'b0').value;
  assert.equal(paso(0.5), 31.5);
  assert.equal(paso(0.1), 6.3);

  const delay = (ms) => paramsOf(emit('gate_delay', { delay: ms })).find((p) => p.name === 'delay').value;
  const corto = delay(100);
  const largo = delay(1000);
  assert.ok(Math.abs(corto - 0.513) < 0.01, `delay 100ms se esperaba ~0.51, salio ${corto}`);
  assert.ok(Math.abs(largo - 40.375) < 0.01, `delay 1000ms se esperaba ~40.38, salio ${largo}`);
  assert.ok(largo > corto, 'un delay mayor debe dar un valor mayor');
});

// Perfil abd_custom: los modulos de escritorio viajan al pack de Ksoloti con sus
// propios objetos `abdsynths/*.axo`, y ahi tambien deben conservar el tipo real.
const PACK_DIR = 'KsolotiLib/abdsynths';
const PACK_IDS = Object.keys(ABD_CUSTOM_AXO_PACK).sort();

const axoFileParamTags = (file) => {
  const block = fs.readFileSync(file, 'utf8').match(/<params>([\s\S]*?)<\/params>/);
  assert.ok(block, `${file}: sin bloque <params>`);
  // <int32.hradio name="x"><MaxValue i="4"/></int32.hradio> y tipos simples con name.
  return new Map([...block[1].matchAll(/<([A-Za-z0-9_.]+)\s+name="([^"]+)"/g)].map(([, tag, name]) => [name, tag]));
};

test('emitAxp abd_custom: los objetos del pack ABD conservan el tipo de su .axo', () => {
  assert.ok(PACK_IDS.length > 0, 'el pack ABD Custom esta vacio');
  for (const id of PACK_IDS) {
    const file = `${PACK_DIR}/${id}.axo`;
    assert.equal(ABD_CUSTOM_AXO_PACK[id].object, `abdsynths/${id}`, `${id}: objeto inesperado en el pack`);
    assert.ok(fs.existsSync(file), `${id}: falta ${file}`);
    const tags = axoFileParamTags(file);
    const xml = emit(id, {}, { axpProfile: 'abd_custom' });
    const type = objBlock(xml).match(/<obj type="([^"]+)"/)?.[1];
    assert.equal(type, `abdsynths/${id}`, `${id}: el perfil abd_custom no usa su objeto del pack`);
    const params = paramsOf(xml);
    assert.ok(params, `${id}: el perfil abd_custom emite <params/> aunque el .axo declara parametros`);
    assert.equal(params.length, tags.size, `${id}: el .axp lleva ${params.length} params y el .axo declara ${tags.size}`);
    for (const [name, tag] of tags) {
      const emitted = params.find((p) => p.name === name);
      assert.ok(emitted, `${id}: falta el parametro ${name} en el perfil abd_custom`);
      assert.equal(emitted.tag, tag, `${id}: ${name} sale como <${emitted.tag}> y su .axo declara <${tag}>`);
    }
  }
});

test('emitAxp: los modulos sin parametros siguen emitiendo <params/>', () => {
  for (const id of SIN_PARAMS) {
    const spec = specOf(id);
    assert.equal(Object.keys(spec.params ?? {}).length, 0, `${id} declara parametros inesperados`);
    const block = objBlock(emit(id));
    assert.ok(block.includes('<params/>'), `${id}: deberia emitir <params/>`);
    assert.ok(!block.includes('<params>'), `${id}: emite <params> sin tener parametros`);
  }
});

test('emitAxp: ningun parametro sale con tipo vacio o sin valor', () => {
  for (const id of [...CON_PARAMS, ...SIN_PARAMS]) {
    const params = paramsOf(emit(id));
    for (const param of params ?? []) {
      assert.ok(/^[a-z0-9.]+$/.test(param.tag), `${id}: tipo sospechoso "${param.tag}" en ${param.name}`);
      assert.notEqual(param.tag, 'undefined');
      assert.ok(Number.isFinite(param.value), `${id}: valor no numerico en ${param.name}`);
      // Los spinner del .axo cuentan muestras (hasta 20000), bin12 es una mascara de
      // doce notas y el resto va en escala frac32.
      const range = { spinner: [1, 20000], bin12: [0, 4095] }[param.tag] ?? [-64, 64];
      const [min, max] = range;
      assert.ok(param.value >= min && param.value <= max, `${id}: ${param.name} fuera de rango (${param.value})`);
    }
  }
});
