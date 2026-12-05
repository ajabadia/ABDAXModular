import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAbdmMenus } from '../WebUI/src/ui/abdmMenus.mjs';
import { serializeAbdmod, parseAndValidateAbdmod, stringifyAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specsById = new Map(
  fs.readdirSync(path.join(root, 'specs', 'modules'))
    .filter((n) => n.endsWith('.module.json'))
    .map((n) => JSON.parse(fs.readFileSync(path.join(root, 'specs', 'modules', n), 'utf8')))
    .map((s) => [s.id, s]),
);

test('abdmMenus incluye Patch Notes (Ctrl+T) y Keyboard Shortcuts', () => {
  const menus = buildAbdmMenus(false, { isNative: true });
  const rack = menus.find((m) => m.items?.some((it) => it.action === 'patchNotes'));
  const help = menus.find((m) => m.items?.some((it) => it.action === 'shortcuts'));
  assert.ok(rack.items.some((it) => it.action === 'patchNotes' && it.shortcut === 'Ctrl+T'));
  assert.ok(help.items.some((it) => it.action === 'shortcuts'));
});

test('patchSerializer conserva metadata.notes editable', () => {
  const patch = serializeAbdmod({
    metadata: { name: 'Bass Notes', author: 'AJ', category: 'Bass', notes: 'Linea 1\nLinea 2' },
    modules: [{ instanceId: 'vco_1', moduleId: 'vco', params: {} }],
    cables: [],
  });
  const round = parseAndValidateAbdmod(stringifyAbdmod(patch), specsById);
  assert.equal(round.ok, true);
  assert.equal(round.patch.metadata.notes, 'Linea 1\nLinea 2');
  assert.equal(round.patch.metadata.author, 'AJ');
});

test('abdmInfoModals.mjs cumple <200 lineas, LF, sin BOM, 0 emojis y 0 __JUCE__', () => {
  const buf = fs.readFileSync(path.join(root, 'WebUI', 'src', 'ui', 'abdmInfoModals.mjs'));
  assert.equal(buf[0] === 0xef, false);
  const text = buf.toString('utf8');
  assert.equal(text.includes('\r'), false);
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  assert.ok(lines < 200, `lineas: ${lines}`);
  assert.equal(/[\u{1F000}-\u{1FAFF}]/u.test(text), false);
  assert.equal(text.includes('__JUCE__'), false);
});
