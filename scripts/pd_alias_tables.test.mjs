import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PD_ALIASES, PD_PORTS, pdIgnoredKind } from '../WebUI/src/io/pdTables.mjs';
import { verifyPdTables } from '../WebUI/src/io/pdVerify.mjs';

// `metro`, `random`, `tabplay~` y `readsf~` se colaron como objetos ignorados o sin tabla y sus
// cables se perdian en silencio. Estas guardas son genericas: cualquier alias nuevo que apunte a
// un modulo inexistente, sin PD_PORTS o tapado por las tablas de ignorados rompe aqui.
const loadCatalog = () => {
  const dir = path.resolve('specs/modules');
  const map = new Map();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

const aliases = Object.entries(PD_ALIASES);
const targets = [...new Set(Object.values(PD_ALIASES))].sort();

test('cada alias Pd resuelve a una spec existente en specs/modules', () => {
  const catalog = loadCatalog();
  const missing = aliases.filter(([, moduleId]) => !catalog.has(moduleId)).map(([pdName, moduleId]) => `${pdName} -> ${moduleId}`);
  assert.deepEqual(missing, [], `alias sin spec: ${missing.join(', ')}`);
});

test('cada alias Pd tiene tabla de puertos explicita', () => {
  const withoutTable = targets.filter((moduleId) => !PD_PORTS[moduleId]);
  assert.deepEqual(withoutTable, [], `alias sin PD_PORTS: ${withoutTable.join(', ')}`);
  for (const moduleId of targets) {
    for (const dir of ['in', 'out']) {
      assert.ok(Array.isArray(PD_PORTS[moduleId][dir]), `${moduleId}: falta la lista de puertos ${dir}`);
    }
  }
});

test('la tabla de cada alias solo declara puertos que existen en su spec', () => {
  const catalog = loadCatalog();
  for (const moduleId of targets) {
    const spec = catalog.get(moduleId);
    for (const dir of ['in', 'out']) {
      for (const portId of PD_PORTS[moduleId][dir]) {
        const found = (spec.ports ?? []).some((port) => port.id === portId && port.direction === dir);
        assert.ok(found, `${moduleId}: puerto ${dir} inexistente en la spec: ${portId}`);
      }
    }
  }
  assert.deepEqual(verifyPdTables(catalog), []);
});

test('del entra como gate_delay por indice y adsr sigue fuera', () => {
  // El `adsr` de Pd (abstraccion del libro de Puckette) entra por trigger, nivel de pico,
  // attack, decay, sustain y release: el inlet 1 es el pico, no un retrigger, y el sustain va
  // en porcentaje. `del` si encaja: bang y tiempo ocupan los inlets 0 y 1 de gate_delay.
  assert.equal(PD_ALIASES.adsr, undefined);
  assert.equal(PD_ALIASES.del, 'gate_delay');
});

test('ningun alias queda tapado por las tablas de objetos ignorados', () => {
  const shadowed = Object.keys(PD_ALIASES).filter((pdName) => pdIgnoredKind(pdName) !== null);
  assert.deepEqual(shadowed, [], `alias clasificado como ignorado: ${shadowed.join(', ')}`);
});
