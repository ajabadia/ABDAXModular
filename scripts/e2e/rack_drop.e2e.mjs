/**
 * E2E real del drag & drop universal del rack (Playwright + Chromium).
 *
 * Suelta un fichero de cada formato sobre #rack-mount con un DataTransfer nativo y comprueba el
 * efecto en la UI:
 *   .abdmod      -> el patch se carga en el rack
 *   .abdmodbank  -> se abre el gestor de bancos con el banco ya cargado
 *   .axp / .pd   -> se abre el confirmador de importacion UNA sola vez
 *   desconocido  -> aviso en la barra, sin abrir nada
 *
 * Uso: node --test scripts/e2e/*.e2e.mjs  (o este fichero suelto; puertos y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { exportPatchText } from '../../WebUI/src/io/patchSerializer.mjs';
import { loadCatalog } from '../export/resolveExportGraph.mjs';
import { startSession, stopSession, createHelpers, sleep, FIXTURES, MODULES_DIR, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_DROP || PORTS.drop);
const PATCH_SLUG = 'dub_chord_echo';

const readFixture = (file) => fs.readFileSync(path.join(FIXTURES, file), 'utf8');
// Mismo exportador que usa la app, para que el .axp/.pd soltado sea contenido real.
const exportFixtureAs = (format) => exportPatchText({
  patch: JSON.parse(readFixture(`${PATCH_SLUG}.abdmod`)), catalog: loadCatalog(MODULES_DIR), format,
}).text;

let session = null;
let page = null;
let dropFile = null;
let countModules = null;

const openDialogs = () => page.locator('dialog.abd-modal-dialog[open]');
const subtitle = () => page.textContent('.brand-subtitle');
const closeDialogs = async () => {
  for (const btn of await page.locator('dialog.abd-modal-dialog[open] .abd-modal-close-btn').all()) await btn.click();
  await openDialogs().first().waitFor({ state: 'detached' }).catch(() => {});
};
const dialogWithTitle = (title) => page.locator('dialog.abd-modal-dialog[open]', { has: page.locator('h2.abd-modal-title', { hasText: title }) });

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  ({ dropFile, countModules } = createHelpers(page));
});

after(async () => { await stopSession(session); });

test('un .abdmod soltado sobre el rack carga ese patch', async () => {
  const patch = JSON.parse(readFixture(`${PATCH_SLUG}.abdmod`));
  const expectedIds = patch.rack.modules.map((m) => m.instanceId).sort();
  assert.ok(expectedIds.length > 0);
  const { highlighted } = await dropFile(`${PATCH_SLUG}.abdmod`, JSON.stringify(patch));
  assert.equal(highlighted, 'true', 'dragover debe marcar la zona de drop');
  await page.waitForFunction((ids) => {
    const actual = [...document.querySelectorAll('.module-chassis')].map((el) => el.dataset.instanceId).sort();
    return actual.length === ids.length && actual.every((id, i) => id === ids[i]);
  }, expectedIds, { timeout: 15000 });
  assert.match(await subtitle(), new RegExp(patch.metadata.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal((await subtitle()).includes('Formato no soportado'), false);
});

test('un .abdmod con Alt se suma al rack sin sustituirlo', async () => {
  const patch = JSON.parse(readFixture(`${PATCH_SLUG}.abdmod`));
  const before = await page.$$eval('.module-chassis', (els) => els.map((el) => el.dataset.instanceId));
  assert.ok(before.length > 0, 'el rack debe tener modulos antes del append');
  const { mode, highlighted } = await dropFile(`${PATCH_SLUG}.abdmod`, JSON.stringify(patch), { altKey: true });
  assert.equal(mode, 'append', 'Alt debe anunciar el modo append en el anillo');
  assert.equal(highlighted, 'true');
  await page.waitForFunction((n) => document.querySelectorAll('.module-chassis').length === n,
    before.length + patch.rack.modules.length, { timeout: 15000 });
  const after = await page.$$eval('.module-chassis', (els) => els.map((el) => el.dataset.instanceId));
  assert.deepEqual(after.slice(0, before.length), before, 'los modulos previos deben seguir intactos');
  assert.equal(new Set(after).size, after.length, 'los instanceId no pueden repetirse');
  const added = after.slice(before.length);
  for (const id of added) assert.equal(before.includes(id), false, `el append reutilizo el id ${id}`);
  assert.ok(added.some((id) => id.endsWith('_2')), 'las instancias que colisionan deben renombrarse con sufijo');
  const noticeText = await page.evaluate(() => [...document.querySelectorAll('.notice, .toast, [class*="notice"]')]
    .map((el) => el.textContent.trim()).join(' '));
  assert.match(noticeText.toLowerCase(), /anadido al rack/);
});

test('un .abdmodbank abre el gestor con el banco cargado y sin guardarlo', async () => {
  const bankText = readFixture('factory_essentials.abdmodbank');
  const bank = JSON.parse(bankText);
  await dropFile('factory_essentials.abdmodbank', bankText);
  const modal = dialogWithTitle('BANCOS (.abdmodbank)');
  await modal.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(await openDialogs().count(), 1, 'el banco abre una sola modal');
  assert.equal(await modal.locator('input[placeholder="Nombre del banco"]').inputValue(), bank.metadata.name);
  assert.match(await modal.textContent(), new RegExp(`${bank.patches.length} / ${bank.patches.length}`));
  assert.match(await subtitle(), /Banco cargado en memoria/);
  await closeDialogs();
});

for (const [format, title] of [['axp', 'IMPORTAR KSOLOTI (.axp)'], ['pd', 'IMPORTAR PURE DATA (.pd)']]) {
  test(`un .${format} abre el confirmador de importacion una sola vez`, async () => {
    const text = exportFixtureAs(format);
    assert.ok(text.length > 100, `el exportador debe producir un .${format} real`);
    await dropFile(`${PATCH_SLUG}.${format}`, text);
    await dialogWithTitle(title).waitFor({ state: 'visible', timeout: 15000 });
    await sleep(300);
    assert.equal(await dialogWithTitle(title).count(), 1, 'el stage no debe abrir una segunda modal');
    assert.equal(await openDialogs().count(), 1, 'no debe quedar ninguna otra modal abierta');
    assert.ok(await dialogWithTitle(title).locator('button', { hasText: 'Importar al Rack' }).isVisible());
    await closeDialogs();
  });
}

test('un formato desconocido avisa y no toca el rack', async () => {
  const before = await countModules();
  await dropFile('notas.txt', 'esto no es un patch');
  await page.waitForFunction(() => /Formato no soportado/.test(document.querySelector('.brand-subtitle')?.textContent || ''), null, { timeout: 10000 });
  assert.match(await subtitle(), /Formato no soportado: notas\.txt/);
  assert.equal(await openDialogs().count(), 0);
  assert.equal(await countModules(), before);
});
