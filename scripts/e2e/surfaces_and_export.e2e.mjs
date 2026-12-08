/**
 * E2E de las superficies de interpretacion y la exportacion desde la UI (Playwright + Chromium):
 * PatchbayMatrix sobre el rack activo, 16 Pads y Seq abiertos desde la barra superior, y el
 * guardado .abdmod / export .axp de Archivo comprobando la descarga real.
 * Uso: node --test scripts/e2e/surfaces_and_export.e2e.mjs  (puertos y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startSession, stopSession, createHelpers, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_SURFACES || PORTS.surfaces);

let session = null;
let page = null;
let { openMenu, clickMenuAction } = {};
const pageErrors = [];
const consoleErrors = [];

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  ({ openMenu, clickMenuAction } = createHelpers(page));
  page.on('pageerror', (error) => pageErrors.push(String(error?.message ?? error)));
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
});

after(async () => {
  // El navegador emite "ResizeObserver loop completed..." como window.onerror cuando una modal
  // cambia de tamano en el mismo frame; no es un fallo de la app, asi que se descarta solo ese.
  const benign = /ResizeObserver loop (completed|limit exceeded)/;
  const errors = [...pageErrors, ...consoleErrors].filter((text) => !benign.test(text));
  await stopSession(session);
  assert.deepEqual(errors, [], 'la sesion no debe dejar errores en pageerror ni console.error');
});

test('PatchbayMatrix se abre desde la barra, pinta la matriz del rack y se cierra limpia', async () => {
  const modules = await page.locator('.module-chassis').count();
  const cables = await page.locator('.cable-path').count();
  assert.ok(modules > 0, 'el rack de arranque debe tener modulos');
  assert.ok(cables > 0, 'el rack de arranque debe tener cables');

  await page.locator('#abdm-matrix-btn').click();
  const dialog = page.locator('dialog.abd-modal-dialog[open]', { hasText: 'PATCHBAY MATRIX' });
  await dialog.waitFor({ state: 'visible', timeout: 10000 });

  const table = dialog.locator('table');
  await table.waitFor({ state: 'visible', timeout: 10000 });
  const shape = await table.evaluate((el) => ({
    rows: el.querySelectorAll('tbody tr').length,
    cols: el.querySelectorAll('thead tr th').length - 1,
    dots: el.querySelectorAll('tbody td span').length,
  }));
  assert.ok(shape.rows > 0, 'la matriz debe listar las salidas del rack');
  assert.ok(shape.cols > 0, 'la matriz debe listar las entradas del rack');
  assert.ok(shape.dots > 0, 'los cables activos deben verse como puntos');

  const corner = await dialog.locator('th').first().textContent();
  assert.match(corner, /OUT.*IN/i, 'la esquina rotula salidas frente a entradas');

  await page.locator('#abdm-matrix-btn').click();
  await dialog.waitFor({ state: 'hidden', timeout: 10000 });
});

test('16 Pads y Seq se abren y cierran desde la barra superior sin fallos', async () => {
  await page.locator('#abdm-pads-btn').click();
  const pads = page.locator('dialog.abd-pad-dialog[open]');
  await pads.waitFor({ state: 'visible', timeout: 10000 });
  const padCount = await pads.locator('[class*="pad"]:not([class*="pad-"])').count();
  assert.ok(padCount >= 16, `la rejilla debe tener al menos 16 pads (vio ${padCount})`);
  assert.match(await pads.textContent(), /PADS/i, 'el modal se titula en castellano');
  await page.locator('#abdm-pads-btn').click();
  await pads.waitFor({ state: 'hidden', timeout: 10000 });

  await page.locator('#abdm-seq-btn').click();
  const seq = page.locator('dialog.abd-pianoroll-dialog[open]');
  await seq.waitFor({ state: 'visible', timeout: 10000 });
  const grid = await seq.locator('[class*="piano"], .pr-grid, canvas').count();
  assert.ok(grid > 0, 'el secuenciador debe pintar su rejilla');
  assert.match(await seq.textContent(), /PPQ|SECUENCIADOR|piano/i, 'el modal se titula y muestra el compas');
  await page.locator('#abdm-seq-btn').click();
  await seq.waitFor({ state: 'hidden', timeout: 10000 });
});

test('Archivo guarda el .abdmod y exporta el .axp con descarga real', async () => {
  await openMenu('Archivo');
  const [abdmod] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    clickMenuAction('savePatch'),
  ]);
  assert.match(abdmod.suggestedFilename(), /\.abdmod$/, 'el guardado propone un .abdmod');
  const abdmodPath = await abdmod.path();
  const abdmodText = fs.readFileSync(abdmodPath, 'utf8');
  assert.equal(abdmodText.trim()[0], '{', 'el .abdmod es JSON');
  const patch = JSON.parse(abdmodText);
  assert.ok(Array.isArray(patch.rack?.modules) && patch.rack.modules.length > 0, 'el patch lleva el rack');
  assert.ok(Array.isArray(patch.cables) && patch.cables.length > 0, 'el patch lleva sus cables');

  await openMenu('Archivo');
  const [axp] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    clickMenuAction('exportAxp'),
  ]);
  assert.match(axp.suggestedFilename(), /\.axp$/, 'la exportacion propone un .axp');
  const axpPath = await axp.path();
  const axpText = fs.readFileSync(axpPath, 'utf8');
  assert.ok(axpText.startsWith('<patch-1.0'), `el .axp empieza por <patch-1.0: ${axpText.slice(0, 40)}`);
  assert.match(axpText, /<nets>/, 'el .axp lleva su red de cables');
});
