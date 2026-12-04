import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ABDM_RACK_KIT = path.join(path.resolve(HERE, '..'), 'WebUI', 'src', 'rack-kit');
const SHARED_RACK_KIT = path.resolve(HERE, '..', '..', 'ABDShared', 'Styles', 'rack-kit');

const CSS_FILES = [
  'styles/index.css',
  'styles/rack-tokens.css',
  'styles/cabinet-3u.css',
  'styles/module-chassis.css',
  'themes/moog.css',
  'themes/doepfer.css',
  'themes/industrial.css',
];
const STRUCTURAL = ['styles/cabinet-3u.css', 'styles/module-chassis.css'];
const THEMES = ['themes/moog.css', 'themes/doepfer.css', 'themes/industrial.css'];
const LAYERS = {
  'styles/rack-tokens.css': 'abd.rack.tokens',
  'styles/cabinet-3u.css': 'abd.rack.layout',
  'styles/module-chassis.css': 'abd.rack.chassis',
  'themes/moog.css': 'abd.rack.themes',
  'themes/doepfer.css': 'abd.rack.themes',
  'themes/industrial.css': 'abd.rack.themes',
};
const GEOMETRY = ['--rack-hp', '--rack-row-height', '--rack-rail-height', '--rack-screw-size'];

const resolveRackKitFile = (relative) => {
  const local = path.join(ABDM_RACK_KIT, relative);
  return fs.existsSync(local) ? local : path.join(SHARED_RACK_KIT, relative);
};
const read = (relative) => fs.readFileSync(resolveRackKitFile(relative), 'utf8');
const lineCount = (text) => text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
const declaredTokens = (text) => new Set([...text.matchAll(/^\s*(--(?:cab|mod)-[a-z0-9-]+)\s*:/gm)].map((match) => match[1]));

test('existen las siete hojas, con menos de 200 lineas, LF puro y sin BOM', () => {
  for (const relative of CSS_FILES) {
    const file = resolveRackKitFile(relative);
    assert.ok(fs.existsSync(file), `falta ${relative}`);
    const bytes = fs.readFileSync(file);
    assert.notEqual(bytes[0], 0xef, `${relative}: empieza con BOM`);
    const text = bytes.toString('utf8');
    assert.ok(!text.includes('\r'), `${relative}: contiene CRLF`);
    const lines = lineCount(text);
    assert.ok(lines > 0 && lines < 200, `${relative}: ${lines} lineas`);
  }
});

test('cero emojis en las hojas del rack-kit', () => {
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
  for (const relative of CSS_FILES) {
    const match = read(relative).match(EMOJI);
    assert.equal(match, null, `${relative}: emoji ${match && match[0]}`);
  }
});

test('cero colores literales en las hojas estructurales', () => {
  const COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
  for (const relative of STRUCTURAL) {
    const text = read(relative);
    const match = text.match(COLOR);
    assert.equal(match, null, `${relative}: color literal ${match && match[0]}`);
  }
});

test('los tres temas definen el contrato completo de --cab-* y --mod-*', () => {
  const tokens = read('styles/rack-tokens.css');
  for (const geometry of GEOMETRY) {
    assert.ok(tokens.includes(`${geometry}:`), `rack-tokens.css: falta ${geometry}`);
  }
  const contract = declaredTokens(tokens);
  assert.ok(contract.size >= 29, `contrato incompleto: ${contract.size} tokens`);
  for (const relative of THEMES) {
    const theme = declaredTokens(read(relative));
    const missing = [...contract].filter((token) => !theme.has(token));
    const extra = [...theme].filter((token) => !contract.has(token));
    assert.deepEqual(missing, [], `${relative}: faltan ${missing.join(', ')}`);
    assert.deepEqual(extra, [], `${relative}: sobran ${extra.join(', ')}`);
  }
});

test('cero !important y cero restos de filas 1U / upper-rack / lower-rack', () => {
  for (const relative of CSS_FILES) {
    const text = read(relative);
    assert.equal(text.includes('!important'), false, `${relative}: usa !important`);
    assert.equal(/\b1u\b/i.test(text), false, `${relative}: menciona 1U`);
    assert.equal(/upper-rack|lower-rack/i.test(text), false, `${relative}: menciona filas antiguas`);
  }
});

test('cada hoja vive en su capa y el indice declara el orden completo', () => {
  for (const [relative, layer] of Object.entries(LAYERS)) {
    assert.match(read(relative), new RegExp(`@layer ${layer.replace(/\./g, '\\.')}\\b`), `${relative}: sin @layer ${layer}`);
  }
  const index = read('styles/index.css');
  assert.match(index, /@layer abd\.rack\.tokens, abd\.rack\.themes, abd\.rack\.layout, abd\.rack\.chassis, abd\.rack\.overrides;/);
  for (const relative of CSS_FILES.filter((entry) => entry !== 'styles/index.css')) {
    assert.ok(index.includes(path.basename(relative)), `index.css: no importa ${relative}`);
  }
});

test('el chasis usa la fisica proporcional y el contrato de senal', () => {
  const chassis = read('styles/module-chassis.css');
  assert.ok(chassis.includes('--mod-elev-height'), 'sin elevacion proporcional');
  assert.ok(chassis.includes('--knob-rotation'), 'sin marcador rotatorio');
  assert.ok(chassis.includes('--jack-signal-color'), 'sin color de senal por jack');
  assert.ok(chassis.includes('--jack-activity'), 'sin actividad de telemetria');
  assert.ok(chassis.includes('--mod-out-badge-bg') && chassis.includes('--mod-out-badge-ink'), 'sin sello de salida');
});

test('el clip de la tuerca no recorta la sombra ni el glow del LED', () => {
  const chassis = read('styles/module-chassis.css');
  assert.equal(/\.mod-jack\s*\{[^}]*clip-path/s.test(chassis), false, '.mod-jack: el clip debe vivir en la tuerca');
  assert.match(chassis, /\.mod-jack\s*\{[^}]*filter:\s*drop-shadow\(/s, '.mod-jack: la sombra debe quedarse en el contenedor como drop-shadow');
  assert.equal(/\.mod-jack\s*\{[^}]*box-shadow/s.test(chassis), false, '.mod-jack: nada de box-shadow en el contenedor');
  assert.match(chassis, /\.mod-jack::before\s*\{[^}]*clip-path/s, '.mod-jack::before: falta la forma de la tuerca');
  assert.match(chassis, /\.mod-jack::after\s*\{[^}]*--jack-signal-color/s, '.mod-jack::after: falta el LED');
});
