/** E2E de bloques creativos E/F: render, .axp visual_thru y grabacion WAV en navegador real. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSession, stopSession, createHelpers } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_CREATIVE || 5407);
const CREATIVE_MODULES = ['dual_scope', 'fft_analyzer', 'seq_switch_1_4', 'mseg', 'chord_gen', 'xy_pad', 'blank_panel'];
let session = null; let page = null; let h = {};
const problems = [];

before(async () => {
  session = await startSession(PORT); page = session.page; h = createHelpers(page);
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console: ${msg.text()}`); });
});
after(async () => { await stopSession(session); assert.deepEqual(problems, [], 'sin errores de consola ni excepciones'); });

async function addModule(moduleId) {
  const beforeCount = await h.countModules();
  await h.openMenu('Rack'); await h.clickMenuAction('addModule');
  const dialog = page.locator('dialog.abd-modal-dialog[open]', { has: page.locator('.mp-panel') });
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  await dialog.locator(`.mp-card[data-module-id="${moduleId}"]`).first().click({ force: true });
  await h.waitForModuleCount(beforeCount + 1);
  await page.keyboard.press('Escape');
}

test('bloques E/F se añaden al rack y renderizan sin errores', async () => {
  for (const moduleId of CREATIVE_MODULES) await addModule(moduleId);
  const ids = await page.$$eval('.module-chassis', (els) => els.map((el) => el.dataset.moduleId));
  for (const moduleId of CREATIVE_MODULES) assert.ok(ids.includes(moduleId), `${moduleId} añadido`);
  assert.ok(await page.locator('.module-chassis[data-module-id="dual_scope"] canvas[data-analysis-canvas="dual_scope"]').count() === 1);
  assert.ok(await page.locator('.module-chassis[data-module-id="fft_analyzer"] canvas[data-analysis-canvas="fft_analyzer"]').count() === 1);
});

test('dual_scope y fft_analyzer exportan limpiamente en .axp visual_thru', async () => {
  await page.evaluate(() => { window.__abdmAxpProfile = 'visual_thru'; });
  const beforeErrors = problems.length;
  await h.openMenu('Archivo');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), h.clickMenuAction('exportAxp')]);
  assert.match(download.suggestedFilename(), /\.axp$/);
  // download devuelve artefacto real; los errores de exportacion van por consola/notices, no por excepcion silenciosa
  const downloadedPath = await download.path(); assert.ok(downloadedPath, 'download .axp guardado');
  const fs = await import('node:fs'); const axp = fs.readFileSync(downloadedPath, 'utf8');
  assert.ok(axp.startsWith('<patch-1.0'), 'axp valido'); assert.match(axp, /<nets>/);
  assert.deepEqual(problems.slice(beforeErrors), [], 'sin errores nuevos al exportar');
});

test('#record-wav alterna aria-pressed, descarga y detiene sin errores', async () => {
  const audio = page.locator('#audio-toggle-btn'); const record = page.locator('#record-wav');
  await record.waitFor({ state: 'visible', timeout: 5000 });
  await audio.click(); await page.waitForTimeout(2500); // arrancar WASM/contexto real
  const pressedBefore = (await record.getAttribute('aria-pressed')) === 'true';
  if (pressedBefore) { const [d] = await Promise.all([page.waitForEvent('download'), record.click()]); await d.path(); } // reset defensivo
  assert.equal(await record.getAttribute('aria-pressed'), 'false');

  const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
  const errorsBefore = problems.length;
  await record.click();
  const startBtn = page.locator('dialog.abd-modal-dialog [data-start]');
  await startBtn.waitFor({ state: 'visible', timeout: 5000 });
  await startBtn.click();
  await page.waitForFunction(() => document.getElementById('record-wav')?.getAttribute('aria-pressed') === 'true', null, { timeout: 5000 });
  await page.waitForTimeout(300);
  await record.click(); // detener descarga
  await page.waitForFunction(() => document.getElementById('record-wav')?.getAttribute('aria-pressed') === 'false', null, { timeout: 5000 });
  const download = await downloadPromise; assert.match(download.suggestedFilename(), /\.wav$/); assert.ok(await download.path());
  assert.deepEqual(problems.slice(errorsBefore), [], 'sin errores de consola ni excepcion');
});
