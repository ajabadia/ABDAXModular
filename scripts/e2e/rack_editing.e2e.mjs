/**
 * E2E de edicion del rack (Playwright + Chromium): init/randomize por modulo, randomize general con
 * Undo, duplicar y duplicar-con-cables, insercion rapida en hueco, zoom + minimapa, seleccion
 * multiple con Delete en lote y guardado de sub-patches.
 * Uso: node --test scripts/e2e/rack_editing.e2e.mjs  (puerto y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSession, stopSession, createHelpers, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_RACK_EDIT || PORTS.rackEdit);
let session = null;
let page = null;
let helpers = {};
const problems = [];

const modules = () => page.evaluate(() => document.getElementById('rack-mount').__abdmModules
  .map((m) => ({ id: m.instanceId, moduleId: m.moduleId, params: { ...m.params } })));
const cableKeys = () => page.evaluate(() => (document.getElementById('rack-mount').__abdmCableManager?.cablesArray ?? [])
  .map((c) => `${c.from.instance}.${c.from.port}->${c.to.instance}.${c.to.port}`));
const specDefaults = (moduleId) => page.evaluate((mid) => {
  const spec = document.getElementById('rack-mount').__abdmSpecsById.get(mid);
  return Object.fromEntries(Object.entries(spec.params ?? {}).map(([key, def]) => [key, def.default]));
}, moduleId);
const serialize = () => page.evaluate(() => JSON.stringify(document.getElementById('rack-mount').__abdmModules
  .map((m) => ({ id: m.instanceId, moduleId: m.moduleId, params: { ...m.params } }))));

const chassis = (id) => `.module-chassis[data-instance-id="${id}"]`;
// El nombre de la cabecera abre el modal de ayuda del modulo: para seleccionar se usa el HP.
const selectModule = (id) => page.locator(`${chassis(id)} .mod-header__hp`).click();
const openModuleMenu = async (id) => {
  await page.locator(`${chassis(id)} .mod-header__name`).click({ button: 'right' });
  await page.locator('.abdm-ctx-menu').waitFor({ state: 'visible', timeout: 5000 });
};
const pickModuleMenu = (label) => page.locator('.abdm-ctx-menu button', { hasText: label }).first().click();

// Marquee sobre los dos ultimos modulos de la primera fila, arrancando en el hueco de su derecha.
const marqueeLastTwo = async () => {
  const row = page.locator('.rack-row-3u').first();
  const rowBox = await row.boundingBox();
  const boxes = await row.locator('.module-chassis').evaluateAll((els) => els.slice(-2).map((el) => {
    const r = el.getBoundingClientRect();
    return { id: el.dataset.instanceId, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }));
  assert.equal(boxes.length, 2, 'la primera fila necesita dos modulos');
  const [first, last] = boxes;
  await page.mouse.move(Math.min(rowBox.x + rowBox.width - 8, last.right + 12), first.top + (first.bottom - first.top) / 2);
  await page.mouse.down();
  // Los chasis se solapan 1 px en el borde: se entra 6 px para no arrastrar al modulo anterior.
  await page.mouse.move(first.left + 6, first.top + 6, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelectorAll('.module-chassis[data-selected="true"]').length === 2, null, { timeout: 5000 });
  return [first.id, last.id].sort();
};

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  helpers = createHelpers(page);
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    // Los 404 de miniaturas/asset son ruido de red, no fallos de la app.
    if (msg.type() === 'error' && !/Failed to load resource|net::ERR/.test(msg.text())) problems.push(`console: ${msg.text()}`);
  });
});

after(async () => {
  await stopSession(session);
  assert.deepEqual(problems, [], 'sin errores de consola ni excepciones durante la sesion');
});

test('randomize por modulo cambia parametros e Initialize los devuelve al default', async () => {
  const target = (await modules()).find((m) => m.moduleId === 'vcf' && Object.keys(m.params).length > 1);
  assert.ok(target, 'el fixture debe traer un vcf con parametros');
  const defaults = await specDefaults(target.moduleId);

  await openModuleMenu(target.id);
  await pickModuleMenu('Aleatorizar');
  await page.waitForFunction(([id, prev]) => {
    const inst = document.getElementById('rack-mount').__abdmModules.find((m) => m.instanceId === id);
    return JSON.stringify(inst.params) !== prev;
  }, [target.id, JSON.stringify(target.params)], { timeout: 10000 });

  await openModuleMenu(target.id);
  await pickModuleMenu('Inicializar');
  assert.deepEqual((await modules()).find((m) => m.id === target.id).params, defaults, 'Initialize vuelve a los defaults del manifiesto');
});

test('Randomize general entra en historial y Ctrl+Z lo deshace', async () => {
  const before = await serialize();
  await helpers.openMenu('Edicion');
  await helpers.clickMenuAction('randomizeAll');
  await page.waitForFunction((prev) => JSON.stringify(document.getElementById('rack-mount').__abdmModules.map((m) => ({ id: m.instanceId, moduleId: m.moduleId, params: { ...m.params } }))) !== prev, before, { timeout: 10000 });

  await page.keyboard.press('Control+z');
  await page.waitForFunction((prev) => JSON.stringify(document.getElementById('rack-mount').__abdmModules.map((m) => ({ id: m.instanceId, moduleId: m.moduleId, params: { ...m.params } }))) === prev, before, { timeout: 10000 });
});

test('Ctrl+D duplica el modulo y Ctrl+Shift+D replica sus cables de entrada', async () => {
  const list = await modules();
  const base = await helpers.countModules();
  await selectModule(list[0].id);
  await page.keyboard.press('Control+d');
  await helpers.waitForModuleCount(base + 1);
  assert.equal(await helpers.countModules(), base + 1);

  const cables = await cableKeys();
  const withInput = (await modules()).find((m) => cables.some((key) => key.split('->')[1].startsWith(`${m.id}.`)));
  assert.ok(withInput, 'el fixture debe tener algun modulo con entrada cableada');
  const inputCount = cables.filter((key) => key.split('->')[1].startsWith(`${withInput.id}.`)).length;
  const beforeCount = await helpers.countModules();

  await selectModule(withInput.id);
  await page.keyboard.press('Control+Shift+d');
  await helpers.waitForModuleCount(beforeCount + 1);
  assert.equal((await cableKeys()).length, cables.length + inputCount, `los ${inputCount} cables de entrada se replican`);

  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(beforeCount);
});

test('doble clic en un hueco abre la paleta e inserta el modulo en esa posicion', async () => {
  const base = await helpers.countModules();
  const row = page.locator('.rack-row-3u').first();
  const rowBox = await row.boundingBox();
  const last = await row.locator('.module-chassis').last().boundingBox();

  await page.mouse.dblclick(Math.min(rowBox.x + rowBox.width - 10, last.x + last.width + 24), last.y + last.height / 2);
  const dialog = page.locator('dialog.abd-modal-dialog[open]', { has: page.locator('.mp-panel') });
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  await dialog.locator('.mp-card[data-module-id="vco"]').first().click();
  await helpers.waitForModuleCount(base + 1);

  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(base);
});

test('Ctrl++ acerca el zoom, el boton lo resetea y el minimapa navega el rack', async () => {
  await page.keyboard.press('Control+=');
  await page.waitForFunction(() => document.getElementById('rack-zoom-btn').textContent === '110%', null, { timeout: 5000 });

  await helpers.openMenu('Rack');
  await helpers.clickMenuAction('toggleMinimap');
  const minimap = page.locator('.rack-minimap');
  await minimap.waitFor({ state: 'visible', timeout: 5000 });
  assert.ok(await page.locator('.rack-minimap__module').count() > 0, 'el minimapa pinta un bloque por modulo');

  const before = await page.locator('#rack-mount').evaluate((el) => el.style.transform);
  await page.locator('.rack-minimap__frame').click({ position: { x: 6, y: 6 } });
  await page.waitForFunction((prev) => document.getElementById('rack-mount').style.transform !== prev, before, { timeout: 5000 });

  await helpers.openMenu('Rack');
  await helpers.clickMenuAction('toggleMinimap');
  await minimap.waitFor({ state: 'hidden', timeout: 5000 });

  await page.locator('#rack-zoom-btn').click();
  await page.waitForFunction(() => document.getElementById('rack-zoom-btn').textContent === '100%', null, { timeout: 5000 });
  assert.equal(await page.locator('#rack-mount').evaluate((el) => el.style.transform), 'translate(0px, 0px) scale(1)', 'el reset vuelve a 100% sin desplazamiento');
});

test('marquee selecciona dos modulos, Delete los borra en lote y un Ctrl+Z los restaura', async () => {
  const base = await helpers.countModules();
  const baseCables = await cableKeys();
  const ids = await marqueeLastTwo();
  assert.deepEqual((await page.$$eval('.module-chassis[data-selected="true"]', (els) => els.map((el) => el.dataset.instanceId))).sort(), ids);

  await page.keyboard.press('Delete');
  await helpers.waitForModuleCount(base - 2);

  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(base);
  assert.deepEqual((await cableKeys()).sort(), [...baseCables].sort(), 'un solo Ctrl+Z devuelve modulos y cables');
  const restored = await helpers.instanceIds();
  assert.ok(ids.every((id) => restored.includes(id)), 'vuelven los mismos instanceId');
});

test('Archivo -> Guardar seleccion... descarga el sub-patch sin directorio configurado', async () => {
  await helpers.openMenu('Archivo');
  assert.equal(await page.locator('button.nav-item[data-action="saveSelection"]').first().isDisabled(), true, 'sin seleccion el item esta deshabilitado');
  await page.keyboard.press('Escape');

  await marqueeLastTwo();
  await helpers.openMenu('Archivo');
  await page.waitForFunction(() => {
    const item = document.querySelector('button.nav-item[data-action="saveSelection"]');
    return Boolean(item) && !item.disabled;
  }, null, { timeout: 5000 });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.locator('button.nav-item[data-action="saveSelection"]').first().click(),
  ]);
  assert.match(download.suggestedFilename(), /^.+\.selectionpreset\.json$/, 'el sub-patch se descarga con su sufijo');
  await page.waitForFunction(() => document.querySelector('.brand-subtitle')?.textContent?.includes('descargado'), null, { timeout: 10000 });
  await download.cancel().catch(() => {});
});
