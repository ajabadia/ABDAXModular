// Humo del .pch en la UI: el stage lo detecta, lo convierte con el catalogo real y resume modulos
// omitidos y avisos; un .pch sin modulos compatibles falla con el nombre del fichero.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFileDropPipeline } from '../WebUI/src/preview/fileDropPipeline.mjs';
import { importPchFile, pchSummaryText } from '../WebUI/src/preview/pchImportFlow.mjs';
import { getLocale, setLocale } from '../WebUI/src/i18n/abdmI18n.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE = path.join(ROOT, 'docs', 'temp', 'nm_samples', 'CommonFBlues.pch');
const file = (name, text) => ({ name, text: async () => text });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const loadCatalog = () => {
  const dir = path.join(ROOT, 'specs', 'modules');
  const map = new Map();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

// mount falsa: atributos y contains(), lo justo para el handler de la zona de drop.
class FakeMount extends EventTarget {
  constructor() { super(); this.attrs = new Map(); this.children = []; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  removeAttribute(name) { this.attrs.delete(name); }
  hasAttribute(name) { return this.attrs.has(name); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  contains(node) { return this.children.includes(node); }
}

const dropEvent = (files) => {
  const event = new Event('drop', { cancelable: true });
  event.dataTransfer = { types: ['Files'], files, dropEffect: '' };
  event.altKey = false;
  event.relatedTarget = null;
  event.preventDefault = () => {};
  event.stopPropagation = () => {};
  return event;
};

const harness = () => {
  const calls = { patch: [], notice: [], errors: [], loaded: [] };
  const pipeline = createFileDropPipeline({
    loadPatch: (text, opts) => { calls.patch.push([text, opts]); return { ok: true }; },
    getRackState: () => ({ modules: [] }),
    specsById: loadCatalog(),
    onNotice: (msg) => calls.notice.push(msg),
    onLoadError: (name, errors) => calls.errors.push([name, errors]),
    onLoaded: (name) => calls.loaded.push(name),
    openImport: () => {},
    openBank: () => {},
  });
  return { calls, pipeline };
};

test('soltar un .pch lo importa y resume modulos omitidos y avisos', async () => {
  const { calls, pipeline } = harness();
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  stage.dispatchEvent(dropEvent([file('CommonFBlues.pch', fs.readFileSync(SAMPLE, 'utf8'))]));
  await tick();
  assert.equal(calls.patch.length, 1, 'el .pch debe pasar por el pipeline como patch');
  const [patchText, opts] = calls.patch[0];
  assert.equal(opts.fileName, 'CommonFBlues.pch');
  assert.equal(opts.report, false, 'el drop ya avisa con el resumen: sin doble reporte');
  const patch = JSON.parse(patchText);
  assert.ok(patch.rack.modules.length > 0 && patch.cables.length > 0, 'debe traer modulos y cables');
  assert.equal(calls.notice.length, 1);
  // +mixer +cables automaticos; los pines sync/link/spectral shape mod ya no inventan cable
  assert.match(calls.notice[0], /^CommonFBlues: 58 modulos y 88 cables importados; \d+ avisos$/);
  assert.deepEqual(calls.loaded, ['CommonFBlues.pch']);
  assert.deepEqual(calls.errors, []);
});

test('detecta el .pch por la cabecera [ModuleDump] aunque el fichero no lleve extension', async () => {
  const { calls, pipeline } = harness();
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  stage.dispatchEvent(dropEvent([file('parche-nord.txt', fs.readFileSync(SAMPLE, 'utf8'))]));
  await tick();
  assert.equal(calls.patch.length, 1, 'la cabecera basta para entrar por la ruta .pch');
  assert.equal(calls.patch[0][1].fileName, 'parche-nord.txt');
  assert.match(calls.notice[0], /\d+ modulos y \d+ cables importados/);
  assert.deepEqual(calls.errors, []);
});

test('un .pch sin modulos compatibles falla con el nombre del fichero', async () => {
  const { calls, pipeline } = harness();
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  const vacio = '[Header]\nVersion=Nord Modular patch 3.0\n[/Header]\n';
  stage.dispatchEvent(dropEvent([file('vacio.pch', vacio)]));
  await tick();
  assert.deepEqual(calls.patch, [], 'no debe intentar cargar un patch vacio');
  assert.equal(calls.errors.length, 1);
  assert.equal(calls.errors[0][0], 'vacio.pch');
  assert.match(calls.errors[0][1][0], /sin modulos/);
  assert.deepEqual(calls.loaded, []);
});

test('el resumen del .pch cambia de idioma con el locale activo', () => {
  const catalog = loadCatalog();
  const txt = fs.readFileSync(SAMPLE, 'utf8');
  const res = { patch: { metadata: { name: 'Parche' } }, mappedCount: 4, cableCount: 3,
    unsupportedObjects: [{ type: 'Constant' }], warnings: ['aviso'] };
  const previous = getLocale();
  try {
    setLocale('es');
    const es = importPchFile(txt, 'CommonFBlues.pch', catalog);
    assert.match(es.summary, /^CommonFBlues: \d+ modulos y \d+ cables importados/);
    assert.equal(pchSummaryText(res), 'Parche: 4 modulos y 3 cables importados'
      + '; 1 sin equivalencia (Constant); 1 avisos');
    setLocale('en');
    const en = importPchFile(txt, 'CommonFBlues.pch', catalog);
    assert.match(en.summary, /^CommonFBlues: \d+ modules and \d+ cables imported/);
    assert.doesNotMatch(en.summary, /modulos y|importados/);
    assert.equal(pchSummaryText(res), 'Parche: 4 modules and 3 cables imported'
      + '; 1 without equivalent (Constant); 1 warnings');
  } finally {
    setLocale(previous);
  }
});

test('un .pch 2.10 falla como formato antiguo con el nombre del fichero', async () => {
  const { calls, pipeline } = harness();
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  const legacy = [
    '[Header]',
    'Info=Clavia Nord Modular patch file',
    'Version=Nord Modular patch 2.10',
    '[/Header]',
    '[ModuleDump]',
    '0',
    '[/ModuleDump]',
    '',
  ].join('\r\r');
  stage.dispatchEvent(dropEvent([file('viejo.pch', legacy)]));
  await tick();
  assert.deepEqual(calls.patch, [], 'no debe intentar cargar un patch 2.x');
  assert.equal(calls.errors.length, 1);
  assert.equal(calls.errors[0][0], 'viejo.pch');
  assert.match(calls.errors[0][1][0], /formato antiguo no soportado \(Nord Modular patch 2\.10\)/);
  assert.doesNotMatch(calls.errors[0][1][0], /sin modulos/);
  assert.deepEqual(calls.loaded, []);
});
