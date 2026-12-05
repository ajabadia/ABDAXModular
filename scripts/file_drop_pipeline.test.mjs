// Pipeline compartido de entrada de ficheros: stage, selector "Archivo -> Abrir", banco fuera del
// rack, errores con contexto y carga reversible en el historial. Sin DOM real (mount/input falsos).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFileDropPipeline, createPatchLoader, mergeRackAppend } from '../WebUI/src/preview/fileDropPipeline.mjs';
import { HistoryManager } from '../WebUI/src/preview/historyManager.mjs';

const file = (name, text) => ({ name, text: async () => text });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// mount falsa: atributos + contains(), lo justo para lo que usa el handler.
class FakeMount extends EventTarget {
  constructor() { super(); this.attrs = new Map(); this.children = []; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  removeAttribute(name) { this.attrs.delete(name); }
  hasAttribute(name) { return this.attrs.has(name); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  contains(node) { return this.children.includes(node); }
}

class FakeInput extends EventTarget {
  constructor() { super(); this.files = []; this.value = 'x'; }
}

const dragEvent = (type, { types = ['Files'], files = [], relatedTarget = null, altKey = false } = {}) => {
  const event = new Event(type, { cancelable: true });
  event.dataTransfer = { types, files, dropEffect: '' };
  event.relatedTarget = relatedTarget;
  event.altKey = altKey;
  event.preventDefault = () => {};
  event.stopPropagation = () => {};
  return event;
};

const pipelineHarness = (extra = {}) => {
  const calls = { patch: [], bank: [], import: [], notice: [], errors: [], loaded: [], modes: [] };
  const pipeline = createFileDropPipeline({
    loadPatch: (text, opts) => { calls.patch.push([text, opts]); return extra.loadPatchResult; },
    getRackState: () => ({ modules: [] }),
    specsById: new Map(),
    onNotice: (msg) => calls.notice.push(msg),
    openImport: (args) => calls.import.push(args),
    openBank: (args) => calls.bank.push(args),
    onLoadError: (name, errors) => calls.errors.push([name, errors]),
    onLoaded: (name, mode) => { calls.loaded.push(name); calls.modes.push(mode); },
  });
  return { calls, pipeline };
};

test('el stage enruta el banco al gestor en vez de tratarlo como patch', async () => {
  const { calls, pipeline } = pipelineHarness();
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  const text = '{"format":"abdmodbank"}';
  stage.dispatchEvent(dragEvent('drop', { files: [file('banco.abdmodbank', text)] }));
  await tick();
  assert.equal(calls.bank.length, 1, 'el stage debe abrir el gestor de bancos');
  assert.equal(calls.bank[0].initialBank(), text);
  assert.equal(calls.bank[0].persistInitial, false);
  assert.deepEqual(calls.patch, [], 'el banco no debe ir al parser de patches');
  assert.deepEqual(calls.notice, []);
});

test('el stage carga un .abdmod igual que el rack y avisa al cargarlo', async () => {
  const { calls, pipeline } = pipelineHarness({ loadPatchResult: { ok: true } });
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  stage.dispatchEvent(dragEvent('drop', { files: [file('parche.abdmod', '{"format":"abdmod"}')] }));
  await tick();
  assert.deepEqual(calls.patch, [['{"format":"abdmod"}', { fileName: 'parche.abdmod', report: false, mode: 'replace' }]]);
  assert.deepEqual(calls.loaded, ['parche.abdmod']);
});

test('el selector Archivo -> Abrir usa el mismo pipeline (tambien para bancos)', async () => {
  const { calls, pipeline } = pipelineHarness();
  const input = new FakeInput();
  pipeline.bindInput(input);
  input.files = [file('banco.abdmodbank', '{"format":"abdmodbank"}')];
  input.dispatchEvent(new Event('change'));
  await tick();
  assert.equal(input.value, '', 'el input debe limpiarse para poder repetir el mismo fichero');
  assert.equal(calls.bank.length, 1);
  assert.deepEqual(calls.patch, []);
});

test('un patch rechazado por el validador avisa con fichero y errores, sin marcar exito', async () => {
  const { calls, pipeline } = pipelineHarness({ loadPatchResult: { ok: false, errors: ['cable huerfano', 'parametro x'] } });
  const stage = new FakeMount();
  pipeline.bindStage(stage);
  stage.dispatchEvent(dragEvent('drop', { files: [file('roto.abdmod', '{"format":"abdmod"}')] }));
  await tick();
  assert.deepEqual(calls.errors, [['roto.abdmod', ['cable huerfano', 'parametro x']]]);
  assert.deepEqual(calls.loaded, [], 'un patch invalido no debe anunciarse como cargado');
});

test('cargar un patch apila un paso etiquetado y deshacer devuelve el rack anterior', () => {
  const history = new HistoryManager({ maxSteps: 32, coalesceMs: 0 });
  let rack = ['vco_1'];
  const patch = { metadata: { name: 'Nuevo' }, rack: { modules: ['vcf_1'] }, surfaces: {} };
  const load = createPatchLoader({
    parse: () => ({ ok: true, patch }),
    specsById: new Map(),
    applySnapshot: (snapshot) => { rack = snapshot.rack.modules; },
    history,
    snapshot: () => ({ rack: { modules: rack } }),
    notices: { reportLoadFailure: () => {} },
  });
  history.init({ rack: { modules: ['vco_1'] } });
  const res = load('{"format":"abdmod"}', { fileName: 'nuevo.abdmod' });
  assert.equal(res.ok, true);
  assert.deepEqual(rack, ['vcf_1'], 'el patch debe aplicarse');
  assert.equal(history.current.label, 'drop nuevo.abdmod');
  const undone = history.undo();
  assert.deepEqual(undone.state.rack.modules, ['vco_1'], 'Ctrl+Z debe devolver el rack anterior');
  assert.equal(history.getStatus().canUndo, false);
});

test('un patch invalido informa al servicio de avisos y no toca el historial', () => {
  const reported = [];
  let pushes = 0;
  const load = createPatchLoader({
    parse: () => ({ ok: false, errors: ['formato invalido', 'schemaVersion'] }),
    specsById: new Map(),
    applySnapshot: () => { throw new Error('no deberia aplicarse'); },
    history: { push: () => { pushes += 1; } },
    snapshot: () => ({}),
    notices: { reportLoadFailure: (name, errors) => reported.push([name, errors]) },
  });
  const res = load('{"x":1}', { fileName: 'roto.abdmod' });
  assert.equal(res.ok, false);
  assert.deepEqual(reported, [['roto.abdmod', ['formato invalido', 'schemaVersion']]]);
  assert.equal(pushes, 0, 'un patch invalido no debe apilar estado');
});

test('Alt anuncia append en rack y stage; sin Alt ambos reemplazan', async () => {
  const { calls, pipeline } = pipelineHarness({ loadPatchResult: { ok: true } });
  const mount = new FakeMount();
  const stage = new FakeMount();
  pipeline.bindDropTarget(mount);
  pipeline.bindStage(stage);
  mount.dispatchEvent(dragEvent('dragover', { altKey: true }));
  assert.equal(mount.getAttribute('data-drop-mode'), 'append');
  assert.equal(mount.getAttribute('data-drop-hint'), 'Suelta para anadir al rack');
  stage.dispatchEvent(dragEvent('dragover', { altKey: true }));
  assert.equal(stage.getAttribute('data-drop-mode'), 'append', 'el stage avisa igual que el rack');
  stage.dispatchEvent(dragEvent('dragleave'));
  assert.equal(stage.hasAttribute('data-drop-mode'), false, 'salir del stage limpia el aviso');
  mount.dispatchEvent(dragEvent('drop', { files: [file('extra.abdmod', '{}')], altKey: true }));
  await tick();
  assert.equal(calls.patch[0][1].mode, 'append');
  assert.deepEqual(calls.modes, ['append']);
  assert.equal(mount.hasAttribute('data-drop-mode'), false, 'el drop limpia el modo del anillo');
  stage.dispatchEvent(dragEvent('dragover'));
  assert.equal(stage.hasAttribute('data-drop-mode'), false, 'sin Alt el stage no anuncia append');
  stage.dispatchEvent(dragEvent('drop', { files: [file('dos.abdmod', '{}')] }));
  await tick();
  assert.equal(calls.patch[1][1].mode, 'replace', 'sin Alt el stage reemplaza');
});

test('mergeRackAppend renombra instancias en colision y reetiqueta sus cables', () => {
  const current = {
    metadata: { name: 'Base' },
    rack: { modules: [{ instanceId: 'vco_1', moduleId: 'vco' }] },
    cables: [{ id: 'c01', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'vcf_1', port: 'in' } }],
  };
  const incoming = {
    metadata: { name: 'Extra' },
    rack: { modules: [{ instanceId: 'vco_1', moduleId: 'vco' }, { instanceId: 'lfo_1', moduleId: 'lfo' }] },
    cables: [{ id: 'c01', from: { instance: 'vco_1', port: 'out' }, to: { instance: 'lfo_1', port: 'cv' } }],
  };
  const merged = mergeRackAppend(current, incoming);
  assert.deepEqual(merged.rack.modules.map((m) => m.instanceId), ['vco_1', 'vco_1_2', 'lfo_1']);
  assert.equal(merged.metadata.name, 'Base', 'la metadata del rack actual manda');
  assert.equal(merged.cables.length, 2);
  assert.equal(merged.cables[1].id, 'ca1');
  assert.deepEqual(merged.cables[1].from, { instance: 'vco_1_2', port: 'out' });
  assert.deepEqual(merged.cables[1].to, { instance: 'lfo_1', port: 'cv' });
});

test('cargar en modo append apila `append <fichero>` y deshacer deja el rack como estaba', () => {
  const history = new HistoryManager({ maxSteps: 32, coalesceMs: 0 });
  let rack = { rack: { modules: [{ instanceId: 'vco_1', moduleId: 'vco' }] }, cables: [] };
  const patch = { metadata: { name: 'Extra' }, rack: { modules: [{ instanceId: 'vco_1', moduleId: 'vco' }] }, cables: [] };
  const load = createPatchLoader({
    parse: () => ({ ok: true, patch }),
    specsById: new Map(),
    applySnapshot: (state) => { rack = state; },
    history,
    snapshot: () => rack,
    notices: { reportLoadFailure: () => {} },
  });
  history.init(rack);
  load('{}', { fileName: 'extra.abdmod', mode: 'append' });
  assert.deepEqual(rack.rack.modules.map((m) => m.instanceId), ['vco_1', 'vco_1_2']);
  assert.equal(history.current.label, 'append extra.abdmod');
  assert.deepEqual(history.undo().state.rack.modules.map((m) => m.instanceId), ['vco_1']);
});
