// ModifierCableInteraction: mover/clonar la punta de un cable con Ctrl/Shift y delegar en la base.
import test from 'node:test';
import assert from 'node:assert/strict';

// DOM minimo: el SVG del rack no existe en node, pero la clase solo lo usa para el preview.
globalThis.document = { createElementNS: () => ({ setAttribute() {}, remove() {}, isConnected: true }) };
const svg = { querySelector: () => null, appendChild() {} };

const jack = (id, direction) => {
  const el = {
    getAttribute: (key) => (key === 'data-jack-id' ? id : key === 'data-jack-direction' ? direction : null),
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 8, height: 8 }),
    classList: { add() {}, remove() {} },
  };
  el.closest = (selector) => (selector === '[data-jack-id]' ? el : null);
  return el;
};
const JACKS = [jack('vco.out', 'out'), jack('vcf.in', 'in'), jack('lfo.in', 'in')];

const state = { history: [], created: [], disconnected: [], cables: new Map() };
const ORIGINAL = { id: 'vco.out->vcf.in', fromId: 'vco.out', toId: 'vcf.in', color: 'c1', normalled: false };

const manager = {
  cables: state.cables,
  findCableByTo: (toId) => [...state.cables.values()].find((cable) => cable.toId === toId) ?? null,
  disconnectCable: (id) => { state.disconnected.push(id); state.cables.delete(id); },
  createCable: (fromId, toId, color) => {
    state.created.push([fromId, toId, color]);
    const cable = { id: `${fromId}->${toId}`, fromId, toId, color };
    state.cables.set(cable.id, cable);
    return cable;
  },
};

const rackWrap = {
  fallbackJack: JACKS[2],
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 200 }),
  querySelectorAll: (selector) => (selector === '[data-jack-id]' ? JACKS : []),
  querySelector: (selector) => (selector.includes('.target-highlight') ? rackWrap.fallbackJack ?? null : null),
  __abdmPushHistory: (label) => state.history.push(label),
};

const { ModifierCableInteraction } = await import('../WebUI/src/rack-kit/cables/cableInteraction.mjs');
const layer = new ModifierCableInteraction({ manager, rackWrap, svg });

const event = (target, opts = {}) => ({ button: 0, target, clientX: 0, clientY: 0, ...opts });
const reset = () => {
  state.history.length = 0;
  state.created.length = 0;
  state.disconnected.length = 0;
  state.cables.clear();
  state.cables.set(ORIGINAL.id, ORIGINAL);
  rackWrap.fallbackJack = JACKS[2];
};

test('Ctrl + arrastre real mueve la punta a otra entrada conservando fromId', () => {
  reset();
  layer.onPointerDown(event(JACKS[1], { ctrlKey: true, clientX: 100, clientY: 100 }));
  assert.equal(layer.pendingDrag?.mode, 'move', 'el gesto es de movimiento');
  layer.onPointerMove(event(JACKS[1], { ctrlKey: true, clientX: 170, clientY: 150 }));
  assert.deepEqual(state.disconnected, [ORIGINAL.id], 'suelta la punta original al arrastrar de verdad');
  layer.onPointerUp(event(JACKS[2], { ctrlKey: true, clientX: 170, clientY: 150 }));
  assert.deepEqual(state.created, [['vco.out', 'lfo.in', 'c1']], 'reconecta el mismo origen al jack nuevo');
  assert.deepEqual(state.history, ['mover cable'], 'una sola entrada de historial');
  assert.deepEqual([...state.cables.keys()], ['vco.out->lfo.in']);
});

test('Ctrl + soltar fuera de un jack restaura la conexion original sin historial', () => {
  reset();
  rackWrap.fallbackJack = null;
  layer.onPointerDown(event(JACKS[1], { ctrlKey: true, clientX: 100, clientY: 100 }));
  layer.onPointerMove(event(JACKS[1], { ctrlKey: true, clientX: 210, clientY: 210 }));
  assert.deepEqual(state.disconnected, [ORIGINAL.id]);
  layer.onPointerUp(event({ closest: () => null }, { ctrlKey: true, clientX: 260, clientY: 260 }));
  assert.deepEqual(state.created, [['vco.out', 'vcf.in', 'c1']], 'vuelve a su entrada');
  assert.deepEqual(state.history, [], 'el estado no cambia: no hay paso de historial');
  assert.deepEqual([...state.cables.keys()], [ORIGINAL.id]);
});

test('Shift + arrastre clona el cable y deja el original conectado', () => {
  reset();
  layer.onPointerDown(event(JACKS[1], { shiftKey: true, clientX: 100, clientY: 100 }));
  assert.equal(layer.pendingDrag?.mode, 'clone');
  layer.onPointerMove(event(JACKS[1], { shiftKey: true, clientX: 170, clientY: 150 }));
  assert.deepEqual(state.disconnected, [], 'el clon no desconecta nada');
  layer.onPointerUp(event(JACKS[2], { shiftKey: true, clientX: 170, clientY: 150 }));
  assert.deepEqual(state.created, [['vco.out', 'lfo.in', 'c1']]);
  assert.deepEqual(state.history, ['clonar cable']);
  assert.deepEqual([...state.cables.keys()], ['vco.out->vcf.in', 'vco.out->lfo.in']);
});

test('clic con modificador sin arrastre no desconecta ni muta nada', () => {
  reset();
  layer.onPointerDown(event(JACKS[1], { ctrlKey: true, clientX: 100, clientY: 100 }));
  layer.onPointerUp(event(JACKS[1], { ctrlKey: true, clientX: 101, clientY: 100 }));
  assert.deepEqual(state.disconnected, []);
  assert.deepEqual(state.created, []);
  assert.deepEqual(state.history, []);
  assert.deepEqual([...state.cables.keys()], [ORIGINAL.id]);
  assert.equal(layer.pendingDrag, null, 'el gesto se cancela');
});

test('sin modificador delega en la CableInteraction base', () => {
  reset();
  layer.onPointerDown(event(JACKS[0], { clientX: 10, clientY: 10 }));
  assert.equal(layer.pendingDrag?.mode, undefined, 'arrastre normal, sin modo de modificador');
  assert.equal(layer.pendingDrag?.jackId, 'vco.out');
  assert.equal(layer.pendingDrag?.direction, 'out');
  layer.cancelDrag();
  assert.deepEqual(state.created, []);
  assert.deepEqual(state.disconnected, []);
});

test('un cable normalled no entra en el gesto con modificador', () => {
  reset();
  state.cables.clear();
  state.cables.set('n_1->vcf.in', { id: 'n_1->vcf.in', fromId: 'n_1.out', toId: 'vcf.in', color: null, normalled: true });
  layer.onPointerDown(event(JACKS[1], { ctrlKey: true, clientX: 100, clientY: 100 }));
  assert.equal(layer.pendingDrag?.mode, undefined, 'el normalled se deja en paz');
  layer.cancelDrag();
  assert.deepEqual(state.disconnected, []);
});
