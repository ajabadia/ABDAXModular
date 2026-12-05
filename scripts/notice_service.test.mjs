// Servicio de avisos: cola, dedupe, aria-live, auto-ocultado, acciones, log de sesion y errores
// de carga con contexto. Se usa un documento falso: el servicio solo entra por createElement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoticeLog, createNoticeService } from '../WebUI/src/ui/noticeService.mjs';

class FakeEl {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attrs = new Map();
    this.className = '';
    this.style = {};
    this.textContent = '';
    this.listeners = new Map();
    this.parent = null;
  }
  appendChild(child) { this.children.push(child); child.parent = this; return child; }
  append(...nodes) { for (const node of nodes) this.appendChild(node); }
  replaceChildren(...nodes) { this.children = []; for (const node of nodes) this.appendChild(node); }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  addEventListener(type, fn) { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  click() { for (const fn of this.listeners.get('click') ?? []) fn({ type: 'click', target: this }); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
}

const fakeDoc = () => { const body = new FakeEl('body'); return { body, createElement: (tag) => new FakeEl(tag) }; };
const texts = (node) => [node.textContent, ...node.children.map((c) => c.textContent)].filter(Boolean);
const byClass = (node, cls) => [node, ...node.children].filter((n) => n.className.includes(cls));

test('la zona de avisos es aria-live polite con role status', () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc, autoHideMs: 0 });
  const root = notices.getRoot();
  assert.equal(root.getAttribute('role'), 'status');
  assert.equal(root.getAttribute('aria-live'), 'polite');
  assert.equal(doc.body.children.includes(root), true, 'la zona debe colgar del body');
  notices.destroy();
});

test('un error es sticky, lleva su severidad y no se auto-oculta', async () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc, autoHideMs: 1 });
  notices.push({ severity: 'error', message: 'Fallo grave' });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(notices.list().length, 1, 'un error no debe desaparecer solo');
  const item = notices.getRoot().children[0];
  assert.equal(item.getAttribute('data-severity'), 'error');
  assert.equal(item.className.includes('abdm-notice--error'), true);
  notices.destroy();
});

test('un aviso efimero se auto-oculta y la deduplicacion sube el contador', async () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc, autoHideMs: 5 });
  notices.push({ message: 'Patch cargado' });
  notices.push({ message: 'Patch cargado' });
  assert.equal(notices.list().length, 1, 'el mismo aviso no debe apilarse');
  assert.equal(notices.list()[0].count, 2);
  assert.match(texts(notices.getRoot().children[0]).join(' '), /Patch cargado \(x2\)/);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(notices.list().length, 0, 'el aviso efimero debe desaparecer');
  notices.destroy();
});

test('las acciones se ejecutan y cierran el aviso; el log guarda la sesion', () => {
  const doc = fakeDoc();
  let undone = 0;
  const notices = createNoticeService({ doc });
  notices.push({ severity: 'success', message: 'Lote listo', actions: [{ id: 'undo', label: 'Deshacer', run: () => { undone += 1; } }] });
  notices.push({ severity: 'info', message: 'Segundo' });
  const button = byClass(notices.getRoot().children[0], 'abdm-notice__action--undo')[0];
  button.click();
  assert.equal(undone, 1, 'la accion no se ejecuto');
  assert.equal(notices.list().length, 1, 'la accion debe cerrar su aviso');
  const log = notices.getLog();
  assert.equal(log.length, 2);
  assert.deepEqual(log.map((e) => e.severity), ['success', 'info']);
  notices.clearLog();
  assert.equal(notices.getLog().length, 0);
  notices.destroy();
});

test('el boton de cerrar usa el aria-label traducido y descarta el aviso', () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc });
  notices.push({ severity: 'warning', message: 'Ojo' });
  const close = byClass(notices.getRoot().children[0], 'abdm-notice__close')[0];
  assert.equal(close.getAttribute('aria-label'), 'Cerrar aviso');
  close.click();
  assert.equal(notices.list().length, 0);
  notices.destroy();
});

test('reportLoadFailure da fichero, razon y el resto de errores dentro del aviso', () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc });
  notices.reportLoadFailure('roto.abdmod', ['cable huerfano', 'parametro fuera de rango', 'modulo desconocido']);
  const [notice] = notices.list();
  assert.equal(notice.severity, 'error');
  assert.equal(notice.message, 'Error al abrir roto.abdmod: cable huerfano +2 errores');
  assert.deepEqual(notice.details, ['parametro fuera de rango', 'modulo desconocido']);
  const detail = notices.getRoot().children[0].children[0].children[0];
  assert.equal(detail.className, 'abdm-notice__detail');
  assert.deepEqual(detail.children.map((li) => li.textContent), notice.details);
  notices.destroy();
});

test('dos fallos con el mismo titular y distinto detalle no comparten la lista', () => {
  const notices = createNoticeService({ doc: fakeDoc() });
  notices.reportLoadFailure('roto.abdmod', ['cable huerfano', 'parametro fuera de rango', 'modulo desconocido']);
  notices.reportLoadFailure('roto.abdmod', ['cable huerfano', 'puerto duplicado', 'telemetria rota']);
  const [uno, dos] = notices.list();
  assert.equal(uno.message, dos.message, 'mismo titular: mismo fichero y misma primera razon');
  assert.deepEqual(uno.details, ['parametro fuera de rango', 'modulo desconocido']);
  assert.deepEqual(dos.details, ['puerto duplicado', 'telemetria rota']);
  assert.equal(dos.count, 1, 'no debe reutilizar el aviso anterior');
  const listas = notices.getRoot().children.map((el) => byClass(byClass(el, 'abdm-notice__text')[0], 'abdm-notice__detail')[0]?.children.map((li) => li.textContent));
  assert.deepEqual(listas, [uno.details, dos.details], 'cada aviso pinta su propia lista');
  notices.reportLoadFailure('roto.abdmod', ['cable huerfano', 'puerto duplicado', 'telemetria rota']);
  assert.equal(notices.list()[1].count, 2, 'un fallo identico si se deduplica');
  notices.destroy();
});

test('un unico error no lleva sufijo ni lista de detalle', () => {
  const notices = createNoticeService({ doc: fakeDoc() });
  notices.reportLoadFailure('uno.abdmod', ['formato invalido']);
  const [notice] = notices.list();
  assert.equal(notice.message, 'Error al abrir uno.abdmod: formato invalido');
  assert.deepEqual(notice.details, []);
  assert.equal(notices.getRoot().children[0].children[0].children.length, 0, 'sin detalle no se pinta lista');
  notices.destroy();
});

test('el log de sesion respeta el limite y conserva el orden', () => {
  const log = createNoticeLog(2);
  log.add({ id: 1, message: 'a' });
  log.add({ id: 2, message: 'b' });
  log.add({ id: 3, message: 'c' });
  assert.deepEqual(log.list().map((e) => e.message), ['b', 'c']);
  log.clear();
  assert.deepEqual(log.list(), []);
});

test('record deja el aviso en el log sin pintar toast (canal de la pill)', () => {
  const doc = fakeDoc();
  const notices = createNoticeService({ doc });
  notices.record('Banco cargado: User', 'info');
  notices.record('Error banco: roto', 'error');
  notices.record('');
  const log = notices.getLog();
  assert.deepEqual(log.map((e) => [e.severity, e.message]), [['info', 'Banco cargado: User'], ['error', 'Error banco: roto']]);
  assert.deepEqual(notices.list(), [], 'el log no debe crear avisos visibles');
  assert.deepEqual(notices.getLog().length, 2, 'un mensaje vacio no ensucia el log');
  notices.destroy();
});

test('record normaliza una severidad desconocida a info', () => {
  const notices = createNoticeService({ doc: fakeDoc() });
  notices.record('aviso raro', 'fatal');
  assert.equal(notices.getLog()[0].severity, 'info');
  notices.destroy();
});
