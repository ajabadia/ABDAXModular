import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importAxpToAbdmod, parseAxpXml, parseAxoMetadata } from '../WebUI/src/io/axpImporter.mjs';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from './export/emitAxp.mjs';
import { buildPatch } from './export_matrix_audit.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));

test('round-trip de un .axp emitido por el exportador del repo', () => {
  const graph = resolveExport({ catalog, patch: buildPatch('vcf', catalog) });
  const xml = emitAxp(graph, []);
  const imported = importAxpToAbdmod(xml, catalog);

  assert.equal(imported.mappedCount, 3);
  assert.deepEqual(imported.patch.rack.modules.map((module) => module.moduleId).sort(), ['audio_out', 'midi_cv', 'vcf']);
  assert.equal(imported.patch.rack.modules.length, 3);
  assert.ok(imported.patch.cables.length >= 2);
  assert.deepEqual(imported.unsupportedObjects, []);
  assert.equal(imported.patch.format, 'abdmod');
  assert.equal(imported.patch.schemaVersion, 1);
  for (const cable of imported.patch.cables) {
    assert.ok(imported.patch.rack.modules.some((module) => module.instanceId === cable.from.instance));
    assert.ok(imported.patch.rack.modules.some((module) => module.instanceId === cable.to.instance));
  }
});

test('los objetos desconocidos no lanzan y quedan en unsupportedObjects', () => {
  const xml = [
    '<patch-1.0 appVersion="1.1.0">',
    '  <obj type="weird/unknown" name="mystery" x="12" y="34"><params/></obj>',
    '  <nets/>',
    '</patch-1.0>',
  ].join('\n');
  const imported = importAxpToAbdmod(xml, catalog);
  assert.equal(imported.mappedCount, 0);
  assert.deepEqual(imported.unsupportedObjects, [{ name: 'mystery', type: 'weird/unknown' }]);
  assert.equal(imported.patch.rack.modules.length, 0);
  assert.ok(imported.warnings.some((warning) => warning.includes('weird/unknown')));
});

test('parseAxpXml extrae objetos, redes, notas y settings', () => {
  const xml = [
    '<patch-1.0 appVersion="1.1.0">',
    '  <obj type="filter/vcf" name="f" x="10.5" y="20">',
    '    <params><frac32.s.map name="frequency" value="42"/></params>',
    '    <attribs><objref name="table"/></attribs>',
    '  </obj>',
    '  <nets><net><source obj="f" outlet="out"/><dest obj="d" inlet="left"/><dest obj="d" inlet="right"/></net></nets>',
    '  <settings><subpatchmode>no</subpatchmode></settings>',
    '  <notes>hello &amp; goodbye</notes>',
    '</patch-1.0>',
  ].join('\n');
  const parsed = parseAxpXml(xml);
  assert.equal(parsed.objects.length, 1);
  assert.equal(parsed.objects[0].id, 'f');
  assert.equal(parsed.objects[0].x, 10.5);
  assert.equal(parsed.objects[0].params.frequency, 42);
  assert.deepEqual(parsed.objects[0].attribs, [{ tag: 'objref', name: 'table' }]);
  assert.deepEqual(parsed.nets[0], {
    source: { obj: 'f', outlet: 'out' },
    dests: [{ obj: 'd', inlet: 'left' }, { obj: 'd', inlet: 'right' }],
  });
  assert.equal(parsed.notes, 'hello & goodbye');
  assert.equal(parsed.settings.subpatchmode.tag, 'subpatchmode');
});

test('parseAxoMetadata lee una definicion .axo real de fixture', () => {
  const xml = [
    '<objdefs appVersion="1.0.11">',
    '  <obj.normal id="saw" uuid="ed06f020-7e68-4db6-836a-95a85e200cfb">',
    '    <inlets><frac32.bipolar name="pitch" description="pitch"/></inlets>',
    '    <outlets><frac32buffer.bipolar name="wave" description="sine wave"/></outlets>',
    '    <params><frac32.s.map.pitch name="pitch"/></params>',
    '    <attribs><objref name="table"/><spinner name="length" DefaultValue="512"/></attribs>',
    '  </obj.normal>',
    '</objdefs>',
  ].join('\n');
  const meta = parseAxoMetadata(xml);
  assert.equal(meta.id, 'saw');
  assert.equal(meta.kind, 'normal');
  assert.deepEqual(meta.inlets, [{ name: 'pitch', type: 'frac32.bipolar', description: 'pitch' }]);
  assert.deepEqual(meta.outlets, [{ name: 'wave', type: 'frac32buffer.bipolar', description: 'sine wave' }]);
  assert.deepEqual(meta.params, [{ name: 'pitch', type: 'frac32.s.map.pitch', description: '' }]);
  assert.equal(meta.attribs[0].name, 'table');
  assert.equal(meta.attribs[1].DefaultValue, '512');
});

test('higiene: menos de 200 lineas, LF puro y sin BOM', () => {
  for (const relative of ['WebUI/src/io/axpImporter.mjs', 'scripts/axp_importer.test.mjs']) {
    const buffer = fs.readFileSync(path.join(root, relative));
    assert.equal(buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf, false, `${relative}: BOM`);
    const text = buffer.toString('utf8');
    assert.equal(text.includes('\r'), false, `${relative}: CRLF`);
    assert.ok(text.split('\n').length - (text.endsWith('\n') ? 1 : 0) < 200, `${relative}: demasiadas lineas`);
  }
});
