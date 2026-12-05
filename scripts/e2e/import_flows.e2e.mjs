/**
 * E2E de importacion de Nord Modular (.pch): por drop directo y por Archivo -> Importar.
 * Uso: node --test scripts/e2e/*.e2e.mjs  (o este fichero suelto; puertos y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startSession, stopSession, createHelpers, NM_SAMPLES, PORTS } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_IMPORTS || PORTS.imports);

let session = null;
let page = null;
let { countModules, waitForModuleCount, waitForModuleCountChange, dropFile, openMenu, clickMenuAction } = {};

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  ({ countModules, waitForModuleCount, waitForModuleCountChange, dropFile, openMenu, clickMenuAction } = createHelpers(page));
});

after(async () => { await stopSession(session); });

test('un .pch de Nord Modular entra en el rack, resume el importe y Deshacer lo revierte', async () => {
  const text = fs.readFileSync(path.join(NM_SAMPLES, 'FatSquare.pch'), 'utf8');
  const base = await countModules();
  await dropFile('FatSquare.pch', text);
  const summary = page.locator('.abdm-notice', { hasText: 'cables importados' }).first();
  await summary.waitFor({ state: 'visible', timeout: 20000 });
  assert.match(await summary.textContent(), /FatSquare: \d+ modulos y \d+ cables importados/);
  await waitForModuleCountChange(base);
  assert.ok(await countModules() > base, 'el .pch debe sustituir el rack por sus modulos mapeados');
  assert.ok(await page.locator('.cable-path').count() > 0, 'los cables del .pch deben aparecer en el rack');
  const undo = page.locator('.abdm-notice__action--undo').first();
  await undo.waitFor({ state: 'visible', timeout: 5000 });
  await undo.click();
  await waitForModuleCount(base);
  assert.equal(await countModules(), base, 'Deshacer debe volver al rack anterior');
});

// La ruta de menu no pasa por el drop: input file suelto -> modal -> confirmar -> rack + aviso.
test('Archivo -> Importar Nord Modular (.pch) abre el modal, importa y registra el aviso', async () => {
  const file = path.join(NM_SAMPLES, 'B3bigPG+.pch');
  await openMenu('Archivo');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), clickMenuAction('importPch')]);
  await chooser.setFiles(file);
  const dialog = page.locator('dialog.abd-modal-dialog[open]', { hasText: 'IMPORTAR NORD MODULAR (.pch)' });
  await dialog.waitFor({ state: 'visible', timeout: 30000 });
  const modaltxt = await dialog.textContent();
  assert.match(modaltxt, /Se importaran 47 modulos y 74 cables/, 'el modal resume lo que va a entrar');
  await dialog.locator('button', { hasText: 'Importar al Rack' }).click();
  // La ruta de menu avisa por la pill/subtitulo de la navbar (y al log), no con un toast.
  await page.waitForFunction(() => document.querySelector('.brand-subtitle')?.textContent?.includes('Nord Modular importado'), null, { timeout: 30000 });
  assert.match(await page.locator('.brand-subtitle').textContent(), /47 modulos/, 'el aviso resume los modulos');
  await waitForModuleCount(47, 40000);
  assert.ok(await page.locator('.cable-path').count() > 60, 'los cables del .pch deben aparecer en el rack');
  await openMenu('Ayuda');
  await clickMenuAction('noticeLog');
  const log = page.locator('#abdm-notice-log-dialog[open]');
  await log.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await log.textContent(), /Nord Modular importado: 47 modulos/, 'el aviso queda en el registro');
  await log.locator('.abd-modal-close-btn').click();
});
