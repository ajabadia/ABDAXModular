/**
 * E2E de analisis + sampler: tuner/cv_meter renderizan sus widgets y exportan .axp
 * en perfil visual_thru; user_sampler expone carga WAV en el menu contextual.
 * Uso: node --test scripts/e2e/analysis_and_sampler.e2e.mjs
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startSession, stopSession, createHelpers } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_ANALYSIS || 5406);
let session = null; let page = null; let h = {};
const problems = [];

before(async () => {
  session = await startSession(PORT); page = session.page; h = createHelpers(page);
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error' && !/Failed to load resource|net::ERR/.test(msg.text())) problems.push(`console: ${msg.text()}`); });
});
after(async () => { await stopSession(session); assert.deepEqual(problems, [], 'sin errores de consola/excepcion'); });

async function addModule(moduleId) {
  const beforeCount = await h.countModules();
  await h.openMenu('Rack'); await h.clickMenuAction('addModule');
  const dialog = page.locator('dialog.abd-modal-dialog[open]', { has: page.locator('.mp-panel') });
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  await dialog.locator(`.mp-card[data-module-id="${moduleId}"]`).first().click();
  await h.waitForModuleCount(beforeCount + 1);
}

test('tuner y cv_meter renderizan sus widgets de lectura', async () => {
  for (const id of ['tuner', 'cv_meter']) await addModule(id);
  const tuner = page.locator('.module-chassis[data-module-id="tuner"]').first();
  await tuner.waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(await tuner.locator('.ui-tuner').count() === 1, 'tuner renderiza .ui-tuner');
  assert.ok(await tuner.locator('[data-tuner-note]').count() === 1, 'tuner tiene nota');
  assert.ok(await tuner.locator('[data-tuner-cents]').count() === 1, 'tuner tiene cents');

  const meter = page.locator('.module-chassis[data-module-id="cv_meter"]').first();
  await meter.waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(await meter.locator('.ui-cv-meter').count() === 1, 'cv_meter renderiza .ui-cv-meter');
  assert.ok(await meter.locator('[data-cv-volts]').count() === 1, 'cv_meter tiene volts');
  assert.ok(await meter.locator('[data-cv-range]').count() === 1, 'cv_meter tiene range');

  // legibilidad: valores visibles (no vacios)
  const noteTxt = (await tuner.locator('[data-tuner-note]').textContent())?.trim();
  const vTxt = (await meter.locator('[data-cv-volts]').textContent())?.trim();
  assert.ok(noteTxt && noteTxt.length > 0, 'nota visible');
  assert.ok(vTxt && vTxt.length > 0, 'voltaje visible');
});

test('menu contextual de user_sampler ofrece cargar WAV', async () => {
  await addModule('user_sampler');
  const mod = page.locator('.module-chassis[data-module-id="user_sampler"]').first();
  await mod.waitFor({ state: 'visible', timeout: 10000 });
  await mod.locator('.mod-header__name').click({ button: 'right' });
  const menu = page.locator('.abdm-ctx-menu');
  await menu.waitFor({ state: 'visible', timeout: 5000 });
  const labels = await menu.locator('button').allTextContents();
  const hasLoad = labels.some((t) => /wav/i.test(t) || /cargar/i.test(t) || /load/i.test(t));
  assert.ok(hasLoad, `menu contextual incluye cargar WAV: ${labels.join(' | ')}`);
  await page.keyboard.press('Escape');
});

test('tuner y cv_meter exportan .axp sin errores (visual_thru)', async () => {
  await page.evaluate(() => { window.__abdmAxpProfile = 'visual_thru'; });
  // confirmar que ambos siguen en el rack
  const ids = await page.$$eval('.module-chassis', (els) => els.map((el) => el.dataset.moduleId));
  assert.ok(ids.includes('tuner') && ids.includes('cv_meter'), 'tuner y cv_meter presentes');

  const beforeErrs = problems.length;
  await h.openMenu('Archivo');
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    h.clickMenuAction('exportAxp'),
  ]);
  assert.match(dl.suggestedFilename(), /\.axp$/, 'exporta .axp');
  const axp = fs.readFileSync(await dl.path(), 'utf8');
  assert.ok(axp.startsWith('<patch-1.0'), 'axp valido');
  // no debe haber aviso de bloqueo (export bloqueado no descarga; si descargó, no bloqueó)
  const newErrs = problems.slice(beforeErrs);
  assert.deepEqual(newErrs, [], 'sin errores durante exportacion');
  assert.match(axp, /<nets>/, 'axp contiene la red de cables');
  // Los dos modulos visual_thru dejan puente directo o se omiten sin romper la exportacion.
});
