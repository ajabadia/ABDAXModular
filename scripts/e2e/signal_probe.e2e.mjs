import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startSession, stopSession, PORTS } from './session.mjs';

let session, page; const problems = []; const PORT = Number(process.env.ABDM_E2E_PORT_SIGNAL_PROBE ?? (PORTS.selection + 12));

before(async () => { session = await startSession(PORT); page = session.page; page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/.test(m.text())) problems.push(`console: ${m.text()}`); }); });
after(async () => { await stopSession(session); assert.deepEqual(problems, [], 'sin errores de consola ni excepciones'); });

const tooltip = () => page.locator('.signal-probe-tooltip');
const shown = () => page.waitForSelector('.signal-probe-tooltip.is-visible', { timeout: 5000 });
async function hoverJack() { const jack = page.locator('[data-jack-id][data-jack-direction="out"]').first(); await jack.waitFor({ state: 'visible' }); await jack.dispatchEvent('pointerover', { bubbles: true }); await shown(); }
async function leave() { await page.mouse.move(4, 4); await page.evaluate(() => { for (const el of document.querySelectorAll('[data-jack-id],.cable-path')) el.dispatchEvent(new PointerEvent('pointerout', { bubbles: true })); }); await page.waitForFunction(() => !document.querySelector('.signal-probe-tooltip')?.classList.contains('is-visible')); }

test('hover sobre jack y cable muestra tooltip tecnico y limpia target', async () => {
  await hoverJack(); const jackText = await tooltip().innerText(); assert.match(jackText, /Value/); assert.match(jackText, /Type/); assert.match(jackText, /Direction/); assert.match(jackText, /Channels/); assert.match(jackText, /NO SIGNAL|LIVE/); await leave();

  const cable = page.locator('.cable-path[data-cable-id]').first(); assert.ok(await cable.count(), 'hay un cable renderizado'); await cable.dispatchEvent('pointerover', { bubbles: true }); await shown(); const cableText = await tooltip().innerText(); assert.match(cableText, /Audio|CV|Gate|Trig/); assert.match(cableText, /Value/); await leave();
});
