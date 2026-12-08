import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, readPatch, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from './export/emitAxp.mjs';
import { emitPd } from './export/emitPd.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const fixture = path.join(root, 'specs', 'fixtures', 'classic_mono_bass.abdmod');
const resolveFixture = () => resolveExport({ catalog, patch: readPatch(fixture) });
const ends = (graph) => graph.cables.map((c) => `${c.from.instance}.${c.from.port}>${c.to.instance}.${c.to.port}`);

/** Comprueba balance de etiquetas, atributos entrecomillados y entidades XML. */
function assertWellFormed(xml, label) {
  const stack = [];
  let consumed = 0;
  const tag = /<(\/?)([A-Za-z][\w.:-]*)((?:\s+[\w.:-]+="[^"<>]*")*)\s*(\/?)>/g;
  for (const match of xml.matchAll(tag)) {
    assert.equal(/[<>]/.test(xml.slice(consumed, match.index)), false, `${label}: markup suelto`);
    consumed = match.index + match[0].length;
    const [, closing, name, , selfClosing] = match;
    if (selfClosing) continue;
    if (closing) assert.equal(stack.pop(), name, `${label}: cierre de ${name} desbalanceado`);
    else stack.push(name);
  }
  assert.equal(/[<>]/.test(xml.slice(consumed)), false, `${label}: markup final suelto`);
  assert.deepEqual(stack, [], `${label}: etiquetas sin cerrar`);
  assert.equal(/(^|[^&])&(?!(amp|lt|gt|quot|apos);)/.test(xml), false, `${label}: & sin escapar`);
  assert.match(xml, /^<patch-1\.0[^>]*>/, `${label}: raiz inesperada`);
}

test('el fixture resuelve como visual_bypass y puentea el VU', () => {
  const graph = resolveFixture();
  assert.equal(graph.status, 'visual_bypass');
  assert.equal(graph.modules.some((mod) => mod.instanceId === 'm_vu'), false);
  assert.equal(graph.modules.length, 7);
  const paths = ends(graph);
  assert.ok(paths.includes('m_vca.out>m_out.in_l'), 'falta el puente a in_l');
  assert.ok(paths.includes('m_vca.out>m_out.in_r'), 'falta el puente a in_r');
  assert.equal(paths.some((entry) => entry.includes('m_vu')), false, 'quedan cables del VU');
  assert.equal(graph.warnings.some((warning) => warning.includes('m_vu')), true, 'sin aviso del puente');
});

test('un cable manual sustituye al normalizado sin duplicar', () => {
  const patch = {
    rack: {
      modules: [
        { instanceId: 'a', moduleId: 'vco', row: 0, hpPos: 0, params: {} },
        { instanceId: 'b', moduleId: 'mixer', row: 0, hpPos: 10, params: {} },
        { instanceId: 'c', moduleId: 'vca', row: 0, hpPos: 18, params: {} },
      ],
    },
    cables: [
      { id: 'n1', from: { instance: 'a', port: 'out' }, to: { instance: 'b', port: 'in_1' }, normalled: true },
      { id: 'm1', from: { instance: 'c', port: 'out' }, to: { instance: 'b', port: 'in_1' }, normalled: false },
      { id: 'm2', from: { instance: 'a', port: 'out' }, to: { instance: 'b', port: 'in_2' }, normalled: false },
    ],
  };
  const graph = resolveExport({ catalog, patch });
  const intoIn1 = graph.cables.filter((cable) => cable.to.instance === 'b' && cable.to.port === 'in_1');
  assert.equal(intoIn1.length, 1, 'la entrada debe tener un unico cable');
  assert.equal(intoIn1[0].id, 'm1', 'debe ganar el cable manual');
  assert.equal(graph.cables.length, 2);
  assert.equal(graph.status, 'compatible');
  assert.equal(graph.warnings.some((warning) => warning.includes('sustituye')), true);
});

test('un modulo desktop_only bloquea el estado y avisa', () => {
  const desktop = structuredClone(catalog.get('vco'));
  desktop.export = { ...desktop.export, profile: 'desktop_only' };
  const synthetic = new Map(catalog).set('vco_desktop', desktop);
  const patch = {
    rack: { modules: [{ instanceId: 'd1', moduleId: 'vco_desktop', row: 0, hpPos: 0, params: {} }] },
    cables: [],
  };
  const graph = resolveExport({ catalog: synthetic, patch });
  assert.equal(graph.status, 'desktop_only');
  assert.equal(graph.modules[0].exportStatus, 'desktop_only');
  assert.equal(graph.warnings.some((warning) => warning.includes('desktop_only')), true, 'sin motivo explicito');
});

test('el .axp es XML bien formado, con objetos reales y sin el VU', () => {
  const graph = resolveFixture();
  const xml = emitAxp(graph);
  assertWellFormed(xml, 'axp');
  for (const id of [
    'osc/brds/saw',
    'filter/vcf',
    'gain/vca',
    'audio/out stereo',
    'env/adsr m',
    'midi/in/keyb mod',
    'mix/mix 4',
  ]) {
    assert.ok(xml.includes(`type="${id}"`), `falta el objeto ${id}`);
  }
  assert.equal(xml.includes('vu_scope'), false, 'el VU no debe exportarse');
  assert.equal(xml.includes('name="m_vu"'), false, 'la instancia del VU no debe existir');
  assert.match(xml, /<source obj="m_vca" outlet="o"\/>/, 'el VCA debe salir por su outlet real');
  assert.match(xml, /<dest obj="m_out" inlet="left"\/>/, 'falta el destino izquierdo');
  assert.match(xml, /<dest obj="m_out" inlet="right"\/>/, 'falta el destino derecho');
  assert.match(xml, /<frac32\.s\.map\.pitch name="pitch" value="-12\.0"\/>/, 'falta el parametro de tono');
});

test('los tiempos del ADSR se emiten en la escala del tipo, no en segundos', () => {
  const graph = resolveFixture();
  const xml = emitAxp(graph);
  const value = (name) => Number(xml.match(new RegExp(`name="${name}" value="(-?[\\d.]+)"`))[1]);
  // Inverse de axoloti.realunits.LinearTimeExp: v -> hz -> segundos.
  const toSeconds = (v) => 1 / ((440 * 2 ** ((-v + 64 - 69) / 12)) / 32);

  assert.equal(value('a'), -39.35, 'ataque de 0.01 s en la escala s.map');
  for (const [name, expected] of [['a', 0.01], ['d', 0.3], ['r', 0.4]]) {
    const seconds = toSeconds(value(name));
    assert.ok(Math.abs(seconds - expected) / expected < 0.001, `${name}: ${seconds} s en vez de ${expected} s`);
  }

  const slow = {
    rack: { modules: [{ instanceId: 'e1', moduleId: 'adsr', row: 0, hpPos: 0, params: { attack: 15 } }] },
    cables: [],
  };
  const warnings = [];
  const slowXml = emitAxp(resolveExport({ catalog, patch: slow }), warnings);
  assert.match(slowXml, /name="a" value="64\.0"/, 'fuera de rango debe saturar al maximo del tipo');
  assert.equal(warnings.some((warning) => warning.includes('fuera del rango')), true, 'sin aviso de saturacion');
});

test('el .pd emite canvas, objetos y conexiones coherentes', () => {
  const graph = resolveFixture();
  const pd = emitPd(graph);
  assert.match(pd, /^#N canvas 0 0 800 500 12;$/m);
  const objects = pd.match(/^#X obj .*;$/gm) ?? [];
  const connects = pd.match(/^#X connect .*;$/gm) ?? [];
  assert.ok(objects.length >= 6, `pocos objetos: ${objects.length}`);
  assert.ok(connects.length >= 5, `pocas conexiones: ${connects.length}`);
  for (const line of connects) {
    const parsed = line.match(/^#X connect (\d+) (\d+) (\d+) (\d+);$/);
    assert.ok(parsed, `conexion mal formada: ${line}`);
    const [, source, outlet, dest, inlet] = parsed.map(Number);
    assert.ok(source < objects.length && dest < objects.length, `objeto fuera de rango: ${line}`);
    const count = (module, direction) => module.ports.filter((port) => port.direction === direction).length;
    assert.ok(outlet >= 0 && outlet < count(graph.modules[source], 'out'), `outlet fuera de rango: ${line}`);
    assert.ok(inlet >= 0 && inlet < count(graph.modules[dest], 'in'), `inlet fuera de rango: ${line}`);
  }
});

test('los ficheros cumplen <200 lineas, LF, sin BOM y sin emojis', () => {
  const files = [
    '../ABDShared/Styles/rack-kit/styles/module-chassis.css',
    'specs/fixtures/classic_mono_bass.abdmod',
    'scripts/export/resolveExportGraph.mjs',
    'scripts/export/emitAxp.mjs',
    'scripts/export/emitPd.mjs',
    'scripts/export_patch.mjs',
    'scripts/export_patch.test.mjs',
  ];
  for (const relative of files) {
    const buffer = fs.readFileSync(path.join(root, relative));
    assert.equal(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf, false, `${relative}: lleva BOM`);
    const text = buffer.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative}: usa CRLF`);
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${relative}: ${lines} lineas`);
    assert.equal(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text), false, `${relative}: lleva emoji`);
  }
});
