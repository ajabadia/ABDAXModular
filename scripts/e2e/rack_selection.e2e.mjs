/**
 * E2E de selecciones del rack (Playwright + Chromium): marquee con borrado en lote y deshacer, y
 * guardado + importacion de un .selectionpreset.json real por el selector de archivos.
 * Uso: node --test scripts/e2e/rack_selection.e2e.mjs  (puerto y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startSession, stopSession, createHelpers, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_SELECTION || PORTS.selection);
const PRESET_FILE = fileURLToPath(new URL('./fixtures/vco_vcf.selectionpreset.json', import.meta.url));
let session = null;
let page = null;
let helpers = {};
const problems = [];

const cableKeys = () => page.evaluate(() => (document.getElementById('rack-mount').__abdmCableManager?.cablesArray ?? [])
  .map((c) => `${c.from.instance}.${c.from.port}->${c.to.instance}.${c.to.port}`));
const selectedIds = () => page.$$eval('.module-chassis[data-selected="true"]',
  (els) => [...new Set(els.map((el) => el.dataset.instanceId))]);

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
  // Importar un sub-patch por el menu necesita directorio de trabajo: sin el, el menu no abre nada.
  // Con el puesto, el preview no lista ficheros (el endpoint no existe) y cae al selector de archivo.
  await page.evaluate(() => localStorage.setItem('abdaxmodular.settings', JSON.stringify({ workingDirectory: 'C:/abdm-e2e' })));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await page.waitForSelector('.module-chassis');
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

test('importar un .selectionpreset.json real anade los modulos al rack sin reemplazarlo, los deja seleccionados y un Ctrl+Z lo revierte', async () => {
  // Sin seleccion, "Guardar seleccion" esta deshabilitado.
  await helpers.openMenu('Archivo');
  assert.equal(await page.locator('button.nav-item[data-action="saveSelection"]').first().isDisabled(), true, 'sin seleccion el item esta deshabilitado');
  await page.keyboard.press('Escape');

  // Guardar una seleccion real (los dos ultimos de la primera fila) descarga el sub-patch con su sufijo.
  await marqueeLastTwo();
  await helpers.openMenu('Archivo');
  await page.waitForFunction(() => Boolean(document.querySelector('button.nav-item[data-action="saveSelection"]')), null, { timeout: 5000 });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.locator('button.nav-item[data-action="saveSelection"]').first().click(),
  ]);
  assert.match(download.suggestedFilename(), /^.+\.selectionpreset\.json$/, 'el sub-patch se descarga con su sufijo');
  await page.waitForFunction(() => document.querySelector('.brand-subtitle')?.textContent?.includes('descargado'), null, { timeout: 10000 });
  await download.cancel().catch(() => {});
  await page.keyboard.press('Escape');

  // Importar ese sobre por el selector de archivos: suma modulos sin reemplazar el rack, los deja
  // seleccionados y un solo Ctrl+Z deshace la importacion y limpia la seleccion.
  const beforeCount = await helpers.countModules();
  await helpers.openMenu('Archivo');
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 20000 });
  await page.locator('button.nav-item[data-action="loadSelection"]').first().click();
  // Con directorio de trabajo el host lista Presets/Selections y abre el selector de presets;
  // su boton "Examinar" es el que lanza el dialogo de fichero. Sin host, el dialogo sale directo.
  const browse = page.locator('#abdm-preset-browse');
  if (await browse.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false)) {
    await browse.click();
  }
  const chooser = await chooserPromise;
  await chooser.setFiles(PRESET_FILE);
  await helpers.waitForModuleCount(beforeCount + 2);
  await page.waitForFunction(() => document.querySelectorAll('.module-chassis[data-selected="true"]').length === 2, null, { timeout: 5000 });
  assert.equal((await selectedIds()).length, 2, 'los modulos entrantes quedan seleccionados');

  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(beforeCount);
  assert.equal((await selectedIds()).length, 0, 'un solo Ctrl+Z deshace la importacion y limpia la seleccion');
  await page.keyboard.press('Escape');
});

test('marquee selecciona dos modulos, Delete los borra en lote y un Ctrl+Z los restaura', async () => {
  const base = await helpers.countModules();
  const baseCables = await cableKeys();
  const ids = await marqueeLastTwo();
  assert.deepEqual((await selectedIds()).sort(), ids);

  await page.keyboard.press('Delete');
  await helpers.waitForModuleCount(base - 2);

  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(base);
  assert.deepEqual((await cableKeys()).sort(), [...baseCables].sort(), 'un solo Ctrl+Z devuelve modulos y cables');
  const restored = await helpers.instanceIds();
  assert.ok(ids.every((id) => restored.includes(id)), 'vuelven los mismos instanceId');
});
