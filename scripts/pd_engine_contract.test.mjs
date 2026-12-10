import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { cableIssue } from '../WebUI/src/io/cableValidate.mjs';
import { MODULE_ID_TO_ENUM, buildSyncGraphPayload } from '../WebUI/src/preview/wasmSync.mjs';

// `cableIssue` es la regla unica: el importador la aplica al construir el patch y el motor la usa
// para descartar. Este test exige que todo cable que llega al patch resuelva tambien en el motor.
const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));

function assertContract(res, label) {
  const modules = res.patch.rack.modules;
  const cables = res.patch.cables;
  const modulesById = new Map(modules.map((m) => [m.instanceId, m]));
  for (const cable of cables) {
    const reason = cableIssue(cable, modulesById, catalog);
    assert.equal(reason, null, `${label}: ${cable.from.instance}.${cable.from.port} -> ${cable.to.instance}.${cable.to.port} (${reason})`);
  }
  const payload = buildSyncGraphPayload({ modules, cables, specsById: catalog });
  assert.deepEqual(payload.warnings, [], `${label}: el motor descarta cables`);
  assert.equal(payload.wires.length, cables.length, `${label}: el motor no recibe todos los cables`);
  for (const mod of modules) {
    assert.notEqual(MODULE_ID_TO_ENUM[mod.moduleId], undefined, `${label}: ${mod.moduleId} sin enum de motor`);
  }
  return payload;
}

test('los .pd generados desde fixtures portables llegan intactos al motor', () => {
  const dir = path.resolve('specs/fixtures');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.abdmod'));
  let checked = 0;
  for (const file of files) {
    const patch = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const graph = resolveExport({ catalog, patch });
    if (!graph.modules.length || graph.modules.some((m) => m.exportStatus === 'desktop_only')) continue;
    const emitWarnings = [];
    const pd = emitPd(graph, emitWarnings);
    if (emitWarnings.length > 0) continue;
    const res = importPdToAbdmod(pd, catalog);
    assert.deepEqual(res.unsupportedObjects, [], `${file}: objetos Pd sin mapear`);
    assert.deepEqual(res.warnings, [], `${file}: avisos al importar`);
    assertContract(res, file);
    checked += 1;
  }
  assert.ok(checked > 0, 'ningun fixture portable para comprobar el contrato');
});

test('los mixers automaticos, buses y snake~ tambien resuelven en el motor', () => {
  const cases = [
    {
      label: 'mixer',
      lines: [...Array.from({ length: 6 }, (_, i) => `#X obj ${20 + i * 20} 20 osc~ ${110 * (i + 1)};`), '#X obj 320 20 dac~;', ...Array.from({ length: 6 }, (_, i) => `#X connect ${i} 0 6 0;`)],
    },
    {
      label: 'buses',
      lines: ['#X obj 20 20 osc~ 440;', '#X obj 20 60 s~ busX;', '#X obj 120 20 r~ busX;', '#X obj 220 20 dac~;', '#X connect 0 0 1 0;', '#X connect 2 0 3 0;'],
    },
    {
      label: 'snake',
      lines: ['#X obj 20 20 osc~ 440;', '#X obj 120 20 snake~ out;', '#X obj 220 20 dac~;', '#X obj 220 80 dac~;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 1 1 3 0;'],
    },
    {
      label: 'todos los puertos del vco',
      lines: ['#X obj 20 20 osc~ 440;', '#X obj 20 60 osc~ 220;', '#X obj 120 20 vcf~;', '#X connect 0 0 2 0;', '#X connect 0 1 2 1;', '#X connect 1 0 2 0;'],
    },
  ];
  for (const { label, lines } of cases) {
    const res = importPdToAbdmod(['#N canvas 0 0 600 400 12;', ...lines].join('\n'), catalog);
    assert.deepEqual(res.warnings, [], `${label}: avisos al importar`);
    assert.ok(res.patch.cables.length > 0, `${label}: no se conservo ningun cable`);
    assertContract(res, label);
  }
});
