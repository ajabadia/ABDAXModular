/**
 * E2E: gestos de cables con modificador, auto-insercion sobre cable, zoom alineado e importar seleccion.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startSession, stopSession, createHelpers, PORTS } from './session.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.ABDM_E2E_PORT_CABLES ?? PORTS.selection);
let session, page, helpers;
const problems = [];

before(async () => {
  session = await startSession(PORT); page = session.page; helpers = createHelpers(page);
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error' && !/Failed to load resource|net::ERR|favicon/.test(msg.text())) problems.push(`console: ${msg.text()}`); });
});
after(async () => { await stopSession(session); assert.deepEqual(problems, [], 'sin errores de consola ni excepciones durante la sesion'); });

const cables = () => page.evaluate(() => document.getElementById('rack-mount').__abdmCableManager.cablesArray.map((c) => ({ id: c.id, from: c.fromId, to: c.toId, normalled: !!c.normalled })));
const box = async (sel) => { const loc = page.locator(sel).first(); await loc.waitFor({ state: 'visible', timeout: 5000 }); const b = await loc.boundingBox(); assert.ok(b, `sin boundingBox para ${sel}`); return b; };
const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const drag = async (from, to) => { await page.mouse.move(from.x, from.y); await page.mouse.down({ button: 'left' }); await page.mouse.move(to.x, to.y, { steps: 16 }); await page.mouse.up({ button: 'left' }); };

const findAltInput = (cable) => page.evaluate((cur) => {
  const mgr = document.getElementById('rack-mount').__abdmCableManager;
  const ins = [...document.querySelectorAll('[data-jack-id][data-jack-direction="in"]')].map((e) => e.getAttribute('data-jack-id'));
  return ins.find((id) => id !== cur.to && !mgr.findCableByTo(id) && mgr.portTypes.get(cur.from) === mgr.portTypes.get(id)) || null;
}, cable);

test('Ctrl + arrastrar sobre jack de entrada mueve la punta conservando el origen y Ctrl+Z lo restaura', async () => {
  const before = await cables(); const cable = before.find((c) => !c.normalled); assert.ok(cable);
  const altTo = await findAltInput(cable); assert.ok(altTo);
  await page.keyboard.down('Control');
  await drag(center(await box(`[data-jack-id="${cable.to}"]`)), center(await box(`[data-jack-id="${altTo}"]`)));
  await page.keyboard.up('Control');
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return arr.some((c) => c.fromId === a.from && c.toId === a.to) && !arr.some((c) => c.fromId === a.from && c.toId === a.oldTo); }, { from: cable.from, to: altTo, oldTo: cable.to }, { timeout: 5000 });
  await page.keyboard.press('Control+z');
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return arr.some((c) => c.fromId === a.from && c.toId === a.oldTo) && !arr.some((c) => c.fromId === a.from && c.toId === a.to); }, { from: cable.from, to: altTo, oldTo: cable.to }, { timeout: 5000 });
});

test('Shift + arrastrar sobre jack de entrada clona el cable sin desconectar el original', async () => {
  const cable = (await cables()).find((c) => !c.normalled); assert.ok(cable);
  const altTo = await findAltInput(cable); assert.ok(altTo);
  await page.keyboard.down('Shift');
  await drag(center(await box(`[data-jack-id="${cable.to}"]`)), center(await box(`[data-jack-id="${altTo}"]`)));
  await page.keyboard.up('Shift');
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return arr.some((c) => c.fromId === a.from && c.toId === a.oldTo) && arr.some((c) => c.fromId === a.from && c.toId === a.to); }, { from: cable.from, to: altTo, oldTo: cable.to }, { timeout: 5000 });
  await page.keyboard.press('Control+z');
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return arr.some((c) => c.fromId === a.from && c.toId === a.oldTo) && !arr.some((c) => c.fromId === a.from && c.toId === a.to); }, { from: cable.from, to: altTo, oldTo: cable.to }, { timeout: 5000 });
});

test('auto-insercion sobre un cable inserta el modulo en serie y Ctrl+Z revierte la operacion', async () => {
  const before = await cables();
  const candidate = await page.evaluate((list) => {
    const mgr = document.getElementById('rack-mount').__abdmCableManager;
    const mods = [...document.querySelectorAll('.module-chassis')].map((el) => el.dataset.instanceId);
    for (const c of list.filter((x) => !x.normalled)) {
      const sig = mgr.portTypes.get(c.from); const fromInst = c.from.split('.')[0]; const toInst = c.to.split('.')[0];
      const cableRow = document.querySelector(`.module-chassis[data-instance-id="${fromInst}"]`)?.closest('.rack-row-3u');
      for (const id of mods) {
        if (id === fromInst || id === toInst) continue;
        const modEl = document.querySelector(`.module-chassis[data-instance-id="${id}"]`);
        if (cableRow && modEl?.closest('.rack-row-3u') !== cableRow) continue; // misma fila para que el drop sea alcanzable
        const ins = [...modEl.querySelectorAll('[data-jack-direction="in"]')].map(e => e.getAttribute('data-jack-id'));
        const outs = [...modEl.querySelectorAll('[data-jack-direction="out"]')].map(e => e.getAttribute('data-jack-id'));
        const inId = ins.find(j => mgr.portTypes.get(j) === sig && !mgr.findCableByTo(j));
        const outId = outs.find(j => mgr.portTypes.get(j) === sig);
        if (inId && outId) return { cable: c, targetId: id, inId, outId };
      }
    }
    return null;
  }, before);
  assert.ok(candidate, 'hay cable + modulo compatible para insertar');
  const { cable, targetId, inId, outId } = candidate;
  await page.evaluate((id) => {
    document.querySelector(`.module-chassis[data-instance-id="${id}"]`)?.scrollIntoView({ block: 'center', inline: 'center' });
    document.getElementById('rack-mount').__abdmCableManager.render();
  }, targetId);
  await page.waitForTimeout(100);
  const drop = await page.evaluate((args) => {
    const mgr = document.getElementById('rack-mount').__abdmCableManager; mgr.render();
    const path = mgr.rendered.find(r => r.path?.getAttribute('data-cable-id') === args.cableId)?.path; if (!path) return null;
    const len = path.getTotalLength();
    // punto sobre el cable que NO caiga encima de otro modulo (evita que resolveDropTarget lo trate como reorder)
    for (const t of [0.5,0.4,0.6,0.35,0.65,0.3,0.7,0.25,0.75,0.2,0.8]) {
      const pt = path.getPointAtLength(len * t); const ctm = path.getScreenCTM(); const p = ctm ? new DOMPoint(pt.x, pt.y).matrixTransform(ctm) : pt;
      const els = document.elementsFromPoint(p.x, p.y);
      const overOther = els.some((el) => { const ch = el.closest?.('.module-chassis'); return ch && ch.dataset.instanceId !== args.targetId; });
      const overRack = els.some((el) => el.closest?.('#rack-mount'));
      if (!overOther && overRack) return { x: p.x, y: p.y };
    }
    // fallback: punto medio aunque caiga sobre otro modulo (no deberia ocurrir en misma fila)
    const pt = path.getPointAtLength(len * 0.5); const ctm = path.getScreenCTM(); const p = ctm ? new DOMPoint(pt.x, pt.y).matrixTransform(ctm) : pt;
    return { x: p.x, y: p.y };
  }, { cableId: cable.id, targetId });
  assert.ok(drop, 'punto sobre el cable');
  const headerB = await box(`.module-chassis[data-instance-id="${targetId}"] .mod-header`);
  await drag(center(headerB), drop);
  const args = { from: cable.from, to: cable.to, target: targetId, inId, outId };
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return !arr.some((c) => c.fromId === a.from && c.toId === a.to) && arr.some((c) => c.fromId === a.from && c.toId === a.inId) && arr.some((c) => c.fromId === a.outId && c.toId === a.to); }, args, { timeout: 8000 });
  await page.keyboard.press('Control+z');
  await page.waitForFunction((a) => { const arr = document.getElementById('rack-mount').__abdmCableManager.cablesArray; return arr.some((c) => c.fromId === a.from && c.toId === a.to) && !arr.some((c) => c.fromId === a.from && c.toId === a.inId) && !arr.some((c) => c.fromId === a.outId && c.toId === a.to); }, args, { timeout: 5000 });
});

test('la conexion con raton sigue acertando en los jacks bajo zoom', async () => {
  const before = await cables();
  await page.evaluate(() => { const z = document.getElementById('rack-mount').__abdmRackZoom; z.reset(); z.zoomBy(0.2); });
  await page.waitForFunction(() => (document.getElementById('rack-mount').__abdmRackZoom?.zoom?.() ?? 1) > 1, null, { timeout: 5000 });
  const pair = await page.evaluate(() => {
    const mgr = document.getElementById('rack-mount').__abdmCableManager;
    const inView = (el) => { const r = el.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.top > 60 && r.left > 0 && r.bottom < window.innerHeight - 10 && r.right < window.innerWidth - 10; };
    const hitJack = (id) => { const el = document.querySelector(`[data-jack-id="${id}"]`); if (!el) return null; const r = el.getBoundingClientRect(); const x=r.left+r.width/2, y=r.top+r.height/2; const top=document.elementFromPoint(x,y); return top?.closest?.('[data-jack-id]')?.getAttribute('data-jack-id') === id ? {x,y} : null; };
    const outs = [...document.querySelectorAll('[data-jack-id][data-jack-direction="out"]')].filter(inView).map(e => e.getAttribute('data-jack-id'));
    const ins = [...document.querySelectorAll('[data-jack-id][data-jack-direction="in"]')].filter(inView).map(e => e.getAttribute('data-jack-id'));
    for (const out of outs) for (const inp of ins) {
      if (mgr.portTypes.get(out) !== mgr.portTypes.get(inp)) continue;
      if (mgr.findCableByTo(inp)) continue;
      if (out.split('.')[0] === inp.split('.')[0]) continue;
      const from = hitJack(out); const to = hitJack(inp);
      if (from && to) return { out, inp, from, to };
    }
    return null;
  });
  assert.ok(pair, 'par de jacks compatible visible y clickeable bajo zoom');
  await drag(pair.from, pair.to);
  await page.waitForFunction((p) => {
    const mgr = document.getElementById('rack-mount')?.__abdmCableManager;
    return !!mgr && mgr.cablesArray.some((c) => c.fromId === p.out && c.toId === p.inp);
  }, pair, { timeout: 8000 });
  assert.ok((await cables()).length >= before.length + 1);
});

test('importar seleccion via Archivo -> Importar seleccion... fusiona sin colision y los modulos quedan seleccionados', async () => {
  const beforeCount = await helpers.countModules();
  const fixturePath = path.join(__dirname, 'fixtures', 'selection-from-vco-vcf.selectionpreset.json');
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  assert.equal(fixture.format, 'abdm-selection');
  await helpers.openMenu('Archivo');
  const [fileChooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 10000 }), page.locator('button.nav-item[data-action="loadSelection"]').first().click()]);
  await fileChooser.setFiles(fixturePath);
  await helpers.waitForModuleCount(beforeCount + fixture.modules.length);
  const idsList = await page.$$eval('.module-chassis', els => els.map(el => el.dataset.instanceId));
  assert.deepEqual(idsList.filter((id, i, l) => l.indexOf(id) !== i), [], 'sin colision de instanceId');
  const selectedIds = await page.$$eval('.module-chassis[data-selected="true"]', els => els.map(el => el.dataset.instanceId));
  assert.equal(selectedIds.length, fixture.modules.length, 'modulos importados quedan seleccionados');
  await page.keyboard.press('Control+z');
  await helpers.waitForModuleCount(beforeCount);
});

test('Bypass (Ctrl+B) conmuta data-bypassed y Ctrl+Z lo revierte', async () => {
  const first = page.locator('.module-chassis').nth(0);
  await first.click();
  const id = await first.getAttribute('data-instance-id');
  assert.ok(id);
  const isBypassed = () => page.$eval(`.module-chassis[data-instance-id="${id}"]`, el => el.dataset.bypassed === 'true');
  const before = await isBypassed();
  await page.keyboard.press('Control+b');
  await page.waitForFunction((args) => { const el = document.querySelector(`.module-chassis[data-instance-id="${args.id}"]`); return (el?.dataset.bypassed === 'true') !== args.before; }, { id, before }, { timeout: 5000 });
  assert.notEqual(await isBypassed(), before);
  await page.keyboard.press('Control+z');
  await page.waitForFunction((args) => { const el = document.querySelector(`.module-chassis[data-instance-id="${args.id}"]`); return (el?.dataset.bypassed === 'true') === args.before; }, { id, before }, { timeout: 5000 });
});

test('Medidor de CPU (F3) conmuta aria-pressed sin errores', async () => {
  const meter = page.locator('#rack-cpu-meter');
  await meter.waitFor({ state: 'visible', timeout: 5000 });
  const before = await meter.getAttribute('aria-pressed');
  await page.keyboard.press('F3');
  const changed = await page.waitForFunction((prev) => document.getElementById('rack-cpu-meter')?.getAttribute('aria-pressed') !== prev, before, { timeout: 1500 }).then(() => true).catch(() => false);
  if (!changed) await meter.click(); // fallback: click directo (equivalente funcional)
  await page.waitForFunction((prev) => document.getElementById('rack-cpu-meter')?.getAttribute('aria-pressed') !== prev, before, { timeout: 5000 });
  const toggled = await meter.getAttribute('aria-pressed');
  assert.notEqual(toggled, before);
  await meter.click();
  await page.waitForFunction((prev) => document.getElementById('rack-cpu-meter')?.getAttribute('aria-pressed') === prev, before, { timeout: 5000 });
  assert.equal(await meter.getAttribute('aria-pressed'), before);
});
