/**
 * E2E de los flujos del rack (Playwright + Chromium): Alt+drop, error de carga con "Ver",
 * registro de avisos y cambio de idioma en el BankManager.
 * Uso: node --test scripts/e2e/*.e2e.mjs  (o este fichero suelto; puertos y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startSession, stopSession, createHelpers, FIXTURES, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_APP || PORTS.app);
const PATCH_SLUG = 'dub_chord_echo';
const ROTO = {
  format: 'abdmod', formatVersion: '1.0', metadata: { name: 'Roto' },
  rack: { modules: [{ instanceId: 'roto_1', moduleId: 'modulo_fantasma' }], cables: [] }, cables: [],
};

let session = null;
let page = null;
let { countModules, instanceIds, waitForModuleCount, dropFile, openMenu, clickMenuAction, openSubmenu } = {};

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  ({ countModules, instanceIds, waitForModuleCount, dropFile, openMenu, clickMenuAction, openSubmenu } = createHelpers(page));
});

after(async () => { await stopSession(session); });

test('Alt + drop suma el patch al rack sin colisiones y Deshacer vuelve al conteo original', async () => {
  const text = fs.readFileSync(path.join(FIXTURES, `${PATCH_SLUG}.abdmod`), 'utf8');
  const patch = JSON.parse(text);
  const base = await countModules();
  const { mode } = await dropFile(`${PATCH_SLUG}.abdmod`, text, { altKey: true });
  assert.equal(mode, 'append', 'el dragover con Alt debe anunciar append');
  const expected = base + patch.rack.modules.length;
  await waitForModuleCount(expected);
  const ids = await instanceIds();
  assert.equal(new Set(ids).size, ids.length, 'las instancias fusionadas no pueden repetir id');
  const undo = page.locator('.abdm-notice__action--undo');
  await undo.waitFor({ state: 'visible', timeout: 5000 });
  await undo.click();
  await waitForModuleCount(base);
  assert.equal(await countModules(), base);
});

test('un .abdmod roto avisa con el fichero y Ver abre los errores de carga del drawer', async () => {
  const before = await countModules();
  await dropFile('roto.abdmod', JSON.stringify(ROTO));
  const notice = page.locator('.abdm-notice--error', { hasText: 'roto.abdmod' });
  await notice.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await countModules(), before, 'un patch invalido no toca el rack');
  await page.locator('.abdm-notice__action--view').first().click();
  const drawer = page.locator('.abdm-audit-drawer');
  await drawer.waitFor({ state: 'visible', timeout: 40000 });
  await page.waitForFunction(() => document.querySelector('.abdm-audit-tab[data-active]')?.textContent?.includes('Errores de carga'), null, { timeout: 40000 });
  const item = page.locator('.abdm-load-errors__item[data-file="roto.abdmod"]');
  await item.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await item.textContent(), /modulo_fantasma|no existe|desconocido/i);
  await page.locator('.abdm-audit-btn', { hasText: 'Cerrar' }).first().click();
});

test('Ayuda -> Registro de avisos muestra el log de la sesion', async () => {
  await openMenu('Ayuda');
  await clickMenuAction('noticeLog');
  const dialog = page.locator('#abdm-notice-log-dialog[open]');
  await dialog.waitFor({ state: 'visible', timeout: 10000 });
  const entries = dialog.locator('.abdm-notice-log li');
  assert.ok(await entries.count() > 0, 'el log debe tener avisos de la sesion');
  assert.match(await dialog.textContent(), /roto\.abdmod/, 'el error de carga queda registrado');
  await dialog.locator('.abd-modal-close-btn').click();
});

test('el cambio ES <-> EN llega al BankManager (fabrica, busqueda y facetas)', async () => {
  await openMenu('Edicion');
  await openSubmenu('Idioma');
  await clickMenuAction('locale', 'en');
  await openMenu('File');
  await clickMenuAction('openBankManager');
  const dialog = page.locator('dialog.abd-modal-dialog[open]');
  await dialog.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(await dialog.locator('input[placeholder="Search preset, category or tag..."]').count(), 1, 'la busqueda debe estar en ingles');
  assert.equal(await dialog.locator('button', { hasText: 'Factory bank' }).count(), 1, 'la faceta de fabrica debe estar en ingles');
  assert.equal(await dialog.locator('option', { hasText: 'All categories' }).count(), 1);
  await dialog.locator('.abd-modal-close-btn').click();

  await openMenu('Edit');
  await openSubmenu('Language');
  await clickMenuAction('locale', 'es');
  await openMenu('Archivo');
  await clickMenuAction('openBankManager');
  const dialogEs = page.locator('dialog.abd-modal-dialog[open]');
  await dialogEs.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(await dialogEs.locator('button', { hasText: 'Banco de fabrica' }).count(), 1, 'vuelve el rotulo en castellano');
  assert.equal(await dialogEs.locator('input[placeholder="Buscar preset, categoria o tag..."]').count(), 1);
  await dialogEs.locator('.abd-modal-close-btn').click();
});

// Cambio de idioma por el menu real: los rotulos del menu van en el idioma vigente.
test('los titulos del rack y el badge de perfil siguen al idioma ES <-> EN', async () => {
  const rackTitle = (id) => page.locator(`.module-chassis[data-module-id="${id}"] .mod-header__name`).first().textContent();
  const profileBadge = async () => {
    await openMenu('Rack');
    await clickMenuAction('addModule');
    // La paleta previa queda en el DOM al cerrarse: se busca solo dentro de la modal abierta.
    const dialog = page.locator('dialog.abd-modal-dialog[open]', { has: page.locator('.mp-panel') });
    const badge = dialog.locator('.mp-card[data-module-id="vco"] .mp-card__portrait-badge');
    await badge.waitFor({ state: 'visible', timeout: 10000 });
    const text = (await badge.textContent()).trim();
    await dialog.locator('.abd-modal-close-btn').first().click();
    await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    return text;
  };

  await page.waitForFunction(() => document.querySelector('.module-chassis[data-module-id="mixer"] .mod-header__name')?.textContent === 'Mezclador 4:1', null, { timeout: 10000 });
  assert.equal(await rackTitle('mixer'), 'Mezclador 4:1', 'el chasis usa moduleNames.<id> en ES');
  assert.equal(await rackTitle('vcf'), 'VCF (Escalera)');
  assert.equal(await profileBadge(), 'Portatil', 'el badge portable aparece traducido en ES');

  await openMenu('Edicion');
  await openSubmenu('Idioma');
  await clickMenuAction('locale', 'en');
  await page.waitForFunction(() => document.querySelector('.module-chassis[data-module-id="mixer"] .mod-header__name')?.textContent === 'Mixer 4:1', null, { timeout: 10000 });
  assert.equal(await rackTitle('mixer'), 'Mixer 4:1', 'al cambiar a EN el chasis recupera el nombre ingles');
  assert.equal(await rackTitle('vcf'), 'VCF (Ladder)');
  assert.equal(await profileBadge(), 'Portable', 'el badge portable vuelve al rotulo ingles');

  await openMenu('Edit');
  await openSubmenu('Language');
  await clickMenuAction('locale', 'es');
  await page.waitForFunction(() => document.querySelector('.module-chassis[data-module-id="mixer"] .mod-header__name')?.textContent === 'Mezclador 4:1', null, { timeout: 10000 });
  assert.equal(await rackTitle('mixer'), 'Mezclador 4:1', 'regresa al castellano desde EN');
  assert.equal(await profileBadge(), 'Portatil', 'el badge vuelve a traducirse en ES');
});

// Diccionario de etiquetas (labelsEs/labelsEn): parametros y puertos del rack.
test('las etiquetas de parametro y puerto del rack se traducen y siguen al idioma', async () => {
  const vcf = '.module-chassis[data-module-id="vcf"]';
  const paramText = (paramId) => page.locator(`${vcf} [data-param-id$=":${paramId}"] .preview-ctrl__label`).first().textContent();
  const portTexts = () => page.locator(vcf).first().locator('.mod-port-label').allTextContents();
  const waitLabel = (text) => page.waitForFunction((t) => [...document.querySelectorAll('.module-chassis[data-module-id="vcf"] .preview-ctrl__label')].some((el) => el.textContent === t), text, { timeout: 10000 });
  // Valor de un switch (choices) y botones del navbar: ambos muestran la etiqueta traducida.
  const choiceText = () => page.locator('.module-chassis[data-module-id="audio_out"] [data-param-id$=":limiter"] .ui-switch__val').first().textContent();
  const navTexts = () => page.locator('#abdm-seq-btn, #abdm-arp-btn, #abdm-chords-btn, #abdm-pads-btn, #abdm-deck-btn, #abdm-matrix-btn').allTextContents();

  await waitLabel('Corte');
  assert.equal(await paramText('cutoff'), 'Corte', 'Cutoff sale del diccionario en ES');
  assert.equal(await paramText('mode'), 'Modo');
  assert.deepEqual(await portTexts(), ['IN', 'Corte', 'RESO', 'V/OCT', 'OUT'], 'puertos traducidos y siglas intactas');
  assert.match(await choiceText(), /^(Apagado|Encendido)$/, 'el valor del switch sale del diccionario de choices');
  assert.deepEqual(await navTexts(), ['Sec', 'Arp', 'Acordes', '16 Pads', 'Deck', 'Matriz'], 'botones del navbar en ES');

  await openMenu('Edicion');
  await openSubmenu('Idioma');
  await clickMenuAction('locale', 'en');
  await waitLabel('Cutoff');
  assert.equal(await paramText('cutoff'), 'Cutoff', 'la etiqueta se repinta al pasar a EN');
  assert.deepEqual(await portTexts(), ['IN', 'CUTOFF', 'RESO', 'V/OCT', 'OUT']);
  assert.match(await choiceText(), /^(Off|On)$/, 'el valor del switch vuelve al ingles');
  assert.deepEqual(await navTexts(), ['Seq', 'Arp', 'Chords', '16 Pads', 'Deck', 'Matrix'], 'botones del navbar en EN');

  await openMenu('Edit');
  await openSubmenu('Language');
  await clickMenuAction('locale', 'es');
  await waitLabel('Corte');
  assert.equal((await portTexts())[1], 'Corte', 'vuelve al castellano desde EN');
  assert.match(await choiceText(), /^(Apagado|Encendido)$/, 'el valor vuelve al castellano');
});
