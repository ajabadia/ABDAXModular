// Enrutado del drag & drop del rack: extensiones, sniffing por contenido, enrutado de
// los seis casos de `drop` y feedback de zona activa. Las modales se inyectan: sin DOM real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRackDropHandler, detectDropFormat } from '../WebUI/src/preview/rackDropHandler.mjs';

const file = (name, text) => ({ name, text: async () => text });

const harness = () => {
  // `order` registra el orden real de efectos: loadPatch escribe estado que el aviso no debe pisar.
  const calls = { patch: [], import: [], bank: [], notice: [], order: [] };
  const handler = createRackDropHandler({
    loadPatch: (text) => { calls.patch.push(text); calls.order.push('patch'); },
    getRackState: () => ({ modules: [] }),
    specsById: new Map(),
    onNotice: (msg) => { calls.notice.push(msg); calls.order.push('notice'); },
    openImport: (args) => calls.import.push(args),
    openBank: (args) => calls.bank.push(args),
  });
  return { calls, handler };
};

// mount falsa: atributos + contains(), lo justo para lo que usa el handler.
class FakeMount extends EventTarget {
  constructor() { super(); this.attrs = new Map(); this.children = []; }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  removeAttribute(name) { this.attrs.delete(name); }
  hasAttribute(name) { return this.attrs.has(name); }
  contains(node) { return this.children.includes(node); }
}

const dragEvent = (type, { types = ['Files'], files = [], relatedTarget = null } = {}) => {
  const event = new Event(type, { cancelable: true });
  event.dataTransfer = { types, files, dropEffect: '' };
  event.relatedTarget = relatedTarget;
  event.spies = { prevented: 0, stopped: 0 };
  event.preventDefault = () => { event.spies.prevented += 1; };
  event.stopPropagation = () => { event.spies.stopped += 1; };
  return event;
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// Un drop con ficheros se reclama (para que el stage no lo abra dos veces) y limpia la zona.
const assertConsumed = (mount, drop, label = '') => {
  const tag = label ? `${label}: ` : '';
  assert.equal(drop.spies.prevented, 1, `${tag}sin preventDefault`);
  assert.equal(drop.spies.stopped, 1, `${tag}sin stopPropagation`);
  assert.equal(mount.hasAttribute('data-drop-active'), false, `${tag}no limpia la zona`);
};

// Simula el arrastre completo: dragover que marca la zona y drop con el fichero.
const dropFile = async (handler, name, text) => {
  const mount = new FakeMount();
  const unbind = handler.bind(mount);
  mount.dispatchEvent(dragEvent('dragover'));
  const drop = dragEvent('drop', { files: [file(name, text)] });
  mount.dispatchEvent(drop);
  await tick();
  unbind();
  return { mount, drop };
};

test('detectDropFormat reconoce las cinco extensiones y no depende de mayusculas', () => {
  assert.equal(detectDropFormat('patch.abdmod'), 'abdmod');
  assert.equal(detectDropFormat('PATCH.ABDMOD'), 'abdmod');
  assert.equal(detectDropFormat('factory.abdmodbank'), 'bank');
  assert.equal(detectDropFormat('kpatch.axp'), 'axp');
  assert.equal(detectDropFormat('legacy.axs'), 'axp');
  assert.equal(detectDropFormat('pure.pd'), 'pd');
  assert.equal(detectDropFormat('notas.txt', 'hola'), '');
  assert.equal(detectDropFormat('', ''), '');
});

test('detectDropFormat adivina por contenido cuando no hay extension conocida', () => {
  assert.equal(detectDropFormat('sin_extension', '#N canvas 0 0 800 500 12;'), 'pd');
  assert.equal(detectDropFormat('x.xml', '  <patch-1.0 appVersion="1.1.0">'), 'axp');
  assert.equal(detectDropFormat('x.xml', '<axolotl version="1.0">'), 'axp');
  assert.equal(detectDropFormat('banco.json', '{ "format": "abdmodbank", "schemaVersion": 1 }'), 'bank');
  assert.equal(detectDropFormat('parche.json', '{ "format": "abdmod", "schemaVersion": 1 }'), 'abdmod');
  // La extension manda sobre el contenido.
  assert.equal(detectDropFormat('parche.abdmod', '#N canvas 0 0 800 500 12;'), 'abdmod');
});

test('dropear un .abdmod carga el patch sin abrir modales y limpia la zona', async () => {
  const { calls, handler } = harness();
  const { mount, drop } = await dropFile(handler, 'parche.abdmod', '{"format":"abdmod"}');
  assert.deepEqual(calls.patch, ['{"format":"abdmod"}']);
  assert.equal(calls.import.length + calls.bank.length + calls.notice.length, 0);
  assertConsumed(mount, drop);
});

test('dropear un .abdmodbank abre el gestor en memoria y limpia la zona', async () => {
  const { calls, handler } = harness();
  const text = '{"format":"abdmodbank"}';
  const { mount, drop } = await dropFile(handler, 'banco.abdmodbank', text);
  assert.equal(calls.bank.length, 1);
  assert.equal(calls.bank[0].persistInitial, false, 'el drop no debe guardar el banco');
  assert.equal(calls.bank[0].initialBank(), text);
  assert.deepEqual(calls.bank[0].getRackState(), { modules: [] });
  assert.equal(calls.patch.length + calls.import.length, 0);
  assertConsumed(mount, drop);
});

test('.axp, .axs y .pd van al importador y el confirm entrega el patch', async () => {
  const cases = [
    ['kpatch.axp', '<patch-1.0 appVersion="1.1.0"></patch-1.0>', 'xmlText'],
    ['legacy.axs', '<axolotl version="1.0"/>', 'xmlText'],
    ['pure.pd', '#N canvas 0 0 800 500 12;', 'pdText'],
  ];
  for (const [name, text, key] of cases) {
    const { calls, handler } = harness();
    const { mount, drop } = await dropFile(handler, name, text);
    assert.equal(calls.import.length, 1, `${name}: sin importador`);
    assert.equal(calls.import[0][key], text, `${name}: ${key}`);
    assert.equal(calls.import[0][key === 'pdText' ? 'xmlText' : 'pdText'], undefined, `${name}: texto cruzado`);
    assertConsumed(mount, drop, name);
    calls.import[0].onConfirm({ patch: { format: 'abdmod' } });
    assert.deepEqual(calls.patch, [JSON.stringify({ format: 'abdmod' })] , `${name}: el confirm no carga el patch`);
  }
});

test('un formato desconocido avisa, no abre nada y no secuestra el drop', async () => {
  const { calls, handler } = harness();
  const { mount, drop } = await dropFile(handler, 'foto.png', 'binario');
  assert.deepEqual(calls.notice, ['Formato no soportado: foto.png']);
  assert.equal(calls.patch.length + calls.import.length + calls.bank.length, 0);
  // Sigue reclamando el evento para que el stage no reciba el binario, y limpia la zona.
  assertConsumed(mount, drop);
});

test('el arrastre externo marca la zona y dragleave solo la limpia al salir del rack', async () => {
  const { handler } = harness();
  const mount = new FakeMount();
  const unbind = handler.bind(mount);
  const child = new FakeMount();
  mount.children.push(child);

  const over = dragEvent('dragover');
  mount.dispatchEvent(over);
  assert.equal(mount.attrs.get('data-drop-active'), 'true');
  assert.equal(over.spies.prevented, 1, 'dragover sin preventDefault: el navegador no deja soltar');
  assert.equal(over.dataTransfer.dropEffect, 'copy');

  mount.dispatchEvent(dragEvent('dragleave', { relatedTarget: child }));
  assert.equal(mount.hasAttribute('data-drop-active'), true, 'salir hacia un hijo no debe apagar la zona');
  mount.dispatchEvent(dragEvent('dragleave'));
  assert.equal(mount.hasAttribute('data-drop-active'), false);

  unbind();
  const after = dragEvent('dragover');
  mount.dispatchEvent(after);
  assert.equal(after.spies.prevented, 0, 'unbind deja listeners vivos');
  assert.equal(mount.hasAttribute('data-drop-active'), false);
});

test('un arrastre interno sin ficheros no se intercepta', () => {
  const { handler } = harness();
  const mount = new FakeMount();
  const unbind = handler.bind(mount);
  const over = dragEvent('dragover', { types: ['text/plain'] });
  mount.dispatchEvent(over);
  assert.equal(over.spies.prevented, 0);
  assert.equal(over.spies.stopped, 0);
  assert.equal(mount.hasAttribute('data-drop-active'), false);
  unbind();
});

test('soltar varios ficheros carga el primero y avisa de los ignorados', async () => {
  const casos = [[['uno.abdmod', 'dos.abdmod', 'tres.pd'], 'Solo se carga uno.abdmod: 2 ficheros mas ignorados'], [['uno.abdmod', 'dos.abdmod'], 'Solo se carga uno.abdmod: 1 fichero mas ignorado']];
  for (const [nombres, aviso] of casos) {
    const { calls, handler } = harness();
    const mount = new FakeMount(); const unbind = handler.bind(mount);
    mount.dispatchEvent(dragEvent('dragover'));
    const drop = dragEvent('drop', { files: nombres.map((n, i) => file(n, `{"format":"abdmod","id":${i + 1}}`)) });
    mount.dispatchEvent(drop);
    await tick();
    assert.deepEqual(calls.patch, ['{"format":"abdmod","id":1}'], 'solo debe cargarse el primero');
    assert.equal(calls.import.length + calls.bank.length, 0, 'el resto del lote no debe abrir nada');
    assert.deepEqual(calls.notice, [aviso]);
    assert.deepEqual(calls.order, ['patch', 'notice'], 'el aviso del lote debe ir despues de cargar el patch');
    assertConsumed(mount, drop);
    unbind();
  }
});

test('sin fichero el drop no rompe ni avisa', async () => {
  const { calls, handler } = harness();
  const mount = new FakeMount(); const unbind = handler.bind(mount);
  const drop = dragEvent('drop', { files: [] });
  mount.dispatchEvent(drop);
  await tick();
  assert.equal(drop.spies.prevented, 1);
  assert.equal(calls.notice.length, 0);
  assert.equal(calls.patch.length + calls.import.length + calls.bank.length, 0);
  unbind();
});
