// Pines del G1 sin ruta de audio (sync/link/gclk de los secuenciadores, spectral shape mod del
// SpectralOsc): se pierden a proposito y salen como informacion, no como advertencia, sin inventar
// modulos en el rack. El resto de cables omitidos sigue avisando.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importPchToAbdmod } from '../WebUI/src/io/pchImporter.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SPECS_DIR = path.join(ROOT, 'specs', 'modules');

function loadCatalog() {
  const map = new Map();
  for (const f of fs.readdirSync(SPECS_DIR)) {
    if (!f.endsWith('.module.json')) continue;
    const spec = JSON.parse(fs.readFileSync(path.join(SPECS_DIR, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
}

// `cables` son [destino, pin, origen, pin]; el pin del origen es una salida.
function makePch({ modules, cables = [] }) {
  const rows = [
    '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
    '[ModuleDump]', '1', ...modules.map(([index, typeId]) => `${index} ${typeId} 0 0`), '[/ModuleDump]',
    '[CableDump]', '1',
    ...cables.map(([dst, dstPin, src, srcPin]) => `0 ${dst} ${dstPin} 0 ${src} ${srcPin} 1`),
    '[/CableDump]', '',
  ];
  return rows.join('\n');
}

test('los pines secundarios del G1 se informan sin avisar ni crear modulos', () => {
  const pch = makePch({
    modules: [[1, 19], [2, 15], [3, 107], [4, 17]],
    cables: [
      [1, 0, 2, 1], // NoteSeqA sync -> mixer
      [1, 1, 4, 3], // EventSeq link -> mixer
      [3, 3, 1, 0], // mixer -> SpectralOsc spectral shape mod
      [1, 4, 2, 0], // NoteSeqA cv -> pin del mixer que no existe
    ],
  });
  const res = importPchToAbdmod(pch, loadCatalog(), { name: 'info' });
  assert.equal(res.omittedCables, 4);
  assert.deepEqual([...res.infoPinLabels].sort(), ['link', 'spectral shape mod', 'sync']);
  assert.equal(res.warnings.length, 1, 'solo el pin inexistente avisa');
  assert.match(res.warnings[0], /omitido:/);
  assert.equal(res.lostCables, 1, 'solo el cable que avisa cuenta como perdida');
  assert.deepEqual(Object.keys(res.lostCablesByTypeId).map(Number), [19], 'los pines informativos no se atribuyen como perdida');
  const patch = typeof res.patch === 'string' ? JSON.parse(res.patch) : res.patch;
  const modules = patch.rack?.modules ?? patch.modules ?? [];
  assert.equal(modules.length, 4, 'no se inventa ningun modulo para un pin omitido');
  assert.deepEqual(modules.map((m) => m.moduleId).sort(), ['mixer', 'step_seq_16', 'step_seq_16', 'vco']);
});
