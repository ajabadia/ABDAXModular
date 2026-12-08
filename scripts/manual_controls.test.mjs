import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { clampXy, createXyPad, createPushLatchButton } from '../WebUI/src/ui/xyPadWidget.mjs';

class FakeElement extends EventTarget {
  constructor(tag) { super(); this.tagName = tag; this.style = {}; this.attributes = {}; this.textContent = ''; this.type = ''; this.className = ''; this.tabIndex = 0; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  toggleAttribute(k, on) { if (on) this.attributes[k] = ''; else delete this.attributes[k]; }
  setPointerCapture() {} releasePointerCapture() {}
}
class FakeCanvas extends FakeElement {
  constructor() { super('canvas'); this.width = 0; this.height = 0; this.ctx = { clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, strokeStyle: '', fillStyle: '', lineWidth: 1 }; }
  getContext() { return this.ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width || 120, height: this.height || 96, right: this.width, bottom: this.height }; }
}
const oldDocument = globalThis.document;
globalThis.document = { createElement: (tag) => tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag) };
after(() => { if (oldDocument === undefined) delete globalThis.document; else globalThis.document = oldDocument; });

const ev = (type, props = {}) => Object.assign(new Event(type, { cancelable: true }), props);

test('clampXy normaliza limites, negativos y NaN', () => {
  assert.deepEqual(clampXy(0.25, 0.75), { x: 0.25, y: 0.75 }); assert.deepEqual(clampXy(-1, -0.2), { x: 0, y: 0 }); assert.deepEqual(clampXy(1.4, 2), { x: 1, y: 1 });
  assert.deepEqual(clampXy(NaN, NaN), { x: 0, y: 0 }); assert.deepEqual(clampXy(NaN, 0.5), { x: 0, y: 0.5 }); assert.deepEqual(clampXy(-Infinity, Infinity), { x: 0, y: 1 }); assert.deepEqual(clampXy(Infinity, -Infinity), { x: 1, y: 0 });
});

test('createXyPad emite {x,y} normalizado con puntero y conserva rejilla/cursor', () => {
  const changes = []; const pad = createXyPad({ x: 0.5, y: 0.5, width: 120, height: 96, onChange: (v) => changes.push(v) });
  assert.equal(pad.tagName, 'canvas'); assert.equal(pad.width, 120); assert.equal(pad.height, 96); assert.equal(pad.style.touchAction, 'none'); assert.equal(pad.getAttribute('aria-label'), 'XY Pad');
  pad.dispatchEvent(ev('pointerdown', { clientX: 60, clientY: 48, pointerId: 1 })); assert.deepEqual(changes.at(-1), { x: 0.5, y: 0.5 });
  pad.dispatchEvent(ev('pointermove', { clientX: 120, clientY: 96, pointerId: 1 })); assert.deepEqual(changes.at(-1), { x: 1, y: 1 });
  pad.dispatchEvent(ev('pointermove', { clientX: -50, clientY: 500, pointerId: 1 })); assert.deepEqual(changes.at(-1), { x: 0, y: 1 });
  pad.dispatchEvent(ev('pointerup', { pointerId: 1 })); pad.dispatchEvent(ev('pointermove', { clientX: 30, clientY: 30, pointerId: 1 })); assert.equal(changes.at(-1).x, 0); assert.equal(changes.at(-1).y, 1);
});

test('createPushLatchButton modo momentaneo emite 1 down y 0 up/cancel', () => {
  const values = []; const btn = createPushLatchButton({ label: 'GATE', onChange: (v) => values.push(v) }); assert.equal(btn.textContent, 'GATE');
  btn.dispatchEvent(ev('pointerdown', { pointerId: 2 })); assert.deepEqual(values, [1]); assert.equal(btn.getAttribute('aria-pressed'), 'true');
  btn.dispatchEvent(ev('pointerup', { pointerId: 2 })); assert.deepEqual(values, [1, 0]); assert.equal(btn.getAttribute('aria-pressed'), 'false');
  btn.dispatchEvent(ev('pointerdown', { pointerId: 2 })); btn.dispatchEvent(ev('pointercancel', { pointerId: 2 })); assert.deepEqual(values, [1, 0, 1, 0]);
});

test('createPushLatchButton modo latch conmuta 0/1 por click y respeta active', () => {
  const values = []; const btn = createPushLatchButton({ label: 'HOLD', latch: true, active: false, onChange: (v) => values.push(v) });
  assert.equal(btn.getAttribute('aria-pressed'), 'false'); btn.dispatchEvent(ev('click')); assert.deepEqual(values, [1]); assert.equal(btn.getAttribute('aria-pressed'), 'true'); btn.dispatchEvent(ev('click')); assert.deepEqual(values, [1, 0]);
  const initiallyOn = createPushLatchButton({ latch: true, active: true }); assert.equal(initiallyOn.getAttribute('aria-pressed'), 'true'); initiallyOn.dispatchEvent(ev('click')); assert.equal(initiallyOn.getAttribute('aria-pressed'), 'false');
});
