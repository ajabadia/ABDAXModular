/**
 * E2E de geometria y desbordamiento visual (Playwright + Chromium): la navbar y los botones no
 * truncan ni se solapan en ES/EN a 1680x960 y 1366x768, el menu Priority+ recoge los items
 * secundarios, y las etiquetas/valores traducidos caben dentro de su modulo.
 * Uso: node --test scripts/e2e/layout_overflow.e2e.mjs  (puertos y variables en session.mjs)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSession, stopSession, createHelpers } from './session.mjs';

const PORT = Number(process.env.ABDM_E2E_PORT_LAYOUT || 5404);
const BUTTONS = ['#abdm-seq-btn', '#abdm-arp-btn', '#abdm-chords-btn', '#abdm-pads-btn', '#abdm-deck-btn', '#abdm-matrix-btn'];
const VIEWPORTS = [[1680, 960], [1366, 768]];

let session = null;
let page = null;
let helpers = {};
let locale = 'es';

before(async () => {
  session = await startSession(PORT);
  page = session.page;
  helpers = createHelpers(page);
});

after(async () => { await stopSession(session); });

const switchLocale = async (next) => {
  if (locale === next) return;
  // Por debajo de 1520 px la navbar se compacta en un unico menu, sin los triggers de idioma.
  await page.setViewportSize({ width: 1680, height: 960 });
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await helpers.openMenu(next === 'en' ? 'Edicion' : 'Edit');
  await helpers.clickMenuAction('locale', next);
  const menuLabel = next === 'en' ? 'File' : 'Archivo';
  await page.waitForFunction((label) => [...document.querySelectorAll('.nav-menu-trigger')]
    .some((el) => el.textContent.trim() === label), menuLabel, { timeout: 10000 });
  locale = next;
};

const navGeometry = () => page.evaluate((ids) => {
  const visible = (el) => Boolean(el) && !el.hidden && el.offsetParent !== null;
  const trunc = (el) => el.scrollWidth > el.clientWidth + 2;
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  };
  const buttons = [];
  for (const id of ids) {
    const el = document.querySelector(id);
    if (!visible(el)) continue;
    buttons.push({ id, text: el.textContent.trim(), truncated: trunc(el), rect: rectOf(el) });
  }
  const slot = document.querySelector('.abdm-nav-right-controls');
  const siblings = slot ? [...slot.querySelectorAll(':scope > button')].filter(visible)
    .map((el) => ({ id: el.id || el.className, text: el.textContent.trim(), truncated: trunc(el), rect: rectOf(el) })) : [];
  return {
    buttons,
    siblings,
    moreVisible: visible(document.querySelector('.nav-overflow-btn')),
    hidden: ids.filter((id) => { const el = document.querySelector(id); return !visible(el); }),
    docWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  };
}, BUTTONS);

const assertNoTruncation = (report, label) => {
  for (const btn of [...report.buttons, ...report.siblings]) {
    assert.equal(btn.truncated, false, `${label}: "${btn.text}" (${btn.id}) trunca su texto`);
  }
};

const assertNoOverlap = (report, label) => {
  const rows = report.siblings.slice().sort((a, b) => a.rect.left - b.rect.left);
  for (let i = 1; i < rows.length; i += 1) {
    const prev = rows[i - 1];
    const cur = rows[i];
    const sameRow = cur.rect.top < prev.rect.bottom - 1 && cur.rect.bottom > prev.rect.top + 1;
    if (!sameRow) continue;
    assert.ok(prev.rect.right <= cur.rect.left + 1,
      `${label}: "${prev.text}" y "${cur.text}" se solapan (${Math.round(prev.rect.right - cur.rect.left)} px)`);
  }
};

for (const [width, height] of VIEWPORTS) {
  test(`navbar en ES a ${width}x${height}: sin truncar ni solapar`, async () => {
    await switchLocale('es');
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const report = await navGeometry();
    assert.equal(report.buttons.length + (report.moreVisible ? report.hidden.length : 0), BUTTONS.length, `faltan botones: ${report.hidden.join(', ')}`);
    if (width >= 1680) assert.equal(report.buttons.length, BUTTONS.length, `faltan botones visibles a ${width}: ${report.hidden.join(', ')}`);
    assertNoTruncation(report, `ES ${width}`);
    assertNoOverlap(report, `ES ${width}`);
  });
}

for (const [width, height] of VIEWPORTS) {
  test(`navbar en EN a ${width}x${height}: sin truncar ni solapar`, async () => {
    await switchLocale('en');
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    const report = await navGeometry();
    assert.equal(report.buttons.length + (report.moreVisible ? report.hidden.length : 0), BUTTONS.length, `faltan botones: ${report.hidden.join(', ')}`);
    if (width >= 1680) assert.equal(report.buttons.length, BUTTONS.length, `faltan botones visibles a ${width}: ${report.hidden.join(', ')}`);
    assertNoTruncation(report, `EN ${width}`);
    assertNoOverlap(report, `EN ${width}`);
  });
}

// Comprueba el ancho pedido: sin scroll horizontal y, si algo no cabe, con menu Priority+ limpio.
const checkOverflow = async (lang, width, height) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(400);
  const report = await navGeometry();
  assert.ok(report.docWidth <= report.innerWidth + 1,
    `${lang} ${width}x${height}: la pagina desborda en horizontal (${report.docWidth} > ${report.innerWidth})`);
  if (!report.moreVisible) {
    assert.deepEqual(report.hidden, [], `${lang} ${width}x${height}: nada oculto y sin boton "..." visible`);
    return;
  }
  await page.locator('.nav-overflow-btn').click();
  const menu = page.locator('.nav-overflow-menu');
  await menu.waitFor({ state: 'visible', timeout: 5000 });
  const data = await page.evaluate(() => {
    const el = document.querySelector('.nav-overflow-menu');
    const r = el.getBoundingClientRect();
    return {
      rect: { left: r.left, right: r.right },
      items: [...el.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim(), truncated: b.scrollWidth > b.clientWidth + 2 })),
    };
  });
  assert.ok(data.items.length > 0, `${lang} ${width}: el menu "..." no recoge ningun item`);
  assert.ok(data.rect.left >= 0 && data.rect.right <= report.innerWidth + 1, `${lang} ${width}: el menu se sale del viewport`);
  for (const item of data.items) assert.equal(item.truncated, false, `${lang} ${width}: el item "${item.text}" del menu trunca`);
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached', timeout: 5000 });
};

test('sin scroll horizontal a 1366 y menu Priority+ limpio tambien cuando recoge items', async () => {
  for (const lang of ['es', 'en']) {
    await switchLocale(lang);
    await checkOverflow(lang, 1366, 768);
    // A 1366 entran los seis botones en ES y EN; a 1100 el menu tiene que recoger de verdad.
    await checkOverflow(lang, 1100, 768);
    assert.equal((await navGeometry()).moreVisible, true, `${lang} 1100: el menu "..." debe aparecer`);
  }
});

const labelOverflows = () => page.evaluate(() => {
  const bad = [];
  for (const chassis of document.querySelectorAll('.module-chassis')) {
    const box = chassis.getBoundingClientRect();
    for (const el of chassis.querySelectorAll('.preview-ctrl__label, .mod-port-label, .port-label, .ui-switch__val, .ui-display__val')) {
      if (!el.offsetParent) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.left < box.left - 0.5 || r.right > box.right + 0.5) {
        bad.push({
          module: chassis.dataset.instanceId, cls: [...el.classList].join('.'), text: el.textContent.trim().slice(0, 24),
          left: Math.round(r.left - box.left), right: Math.round(r.right - box.right),
        });
      }
    }
  }
  return bad.slice(0, 15);
});

// El chasis recorta con overflow:hidden, asi que salirse del borde significa texto cortado.
const describe = (bad, lang, width, height) => bad.map((row) => {
  const side = row.right > 0 ? `${row.right} px por la derecha` : `${Math.abs(row.left)} px por la izquierda`;
  return `${lang} ${width}x${height} .module-chassis[data-instance-id="${row.module}"] .${row.cls} "${row.text}" se sale ${side}`;
}).join(' | ');

const translatedValues = () => page.$$eval('.ui-switch__val, .ui-display__val',
  (els) => [...new Set(els.map((el) => el.textContent.trim()).filter(Boolean))]);

test('las etiquetas y valores traducidos caben dentro de su chasis en ES y EN', async () => {
  const values = {};
  for (const lang of ['es', 'en']) {
    await switchLocale(lang);
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const labels = await page.$$eval('.preview-ctrl__label', (els) => els.filter((el) => el.offsetParent).length);
      assert.ok(labels > 20, `la caratula debe pintar etiquetas (vio ${labels})`);
      values[lang] = await translatedValues();
      const bad = await labelOverflows();
      assert.deepEqual(bad, [], describe(bad, lang, width, height));
    }
  }
  assert.ok(values.es.includes('Encendido'), `falta el valor traducido "Encendido" (vio ${values.es.join(', ')})`);
  assert.ok(!values.en.includes('Encendido'), 'EN: no debe quedar el rotulo en castellano');
  assert.notDeepEqual(values.en, values.es, 'los valores deben cambiar con el idioma');
});
