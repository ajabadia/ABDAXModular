// Auditoria profunda de los fixtures: tipos de senal de todos los cables, rangos
// [min, max] de todos los parametros, y round-trip .axp/.pd de los patches portables.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBank } from '../WebUI/src/io/bankFormat.mjs';
import { parseAndValidateAbdmod, exportPatchText } from '../WebUI/src/io/patchSerializer.mjs';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';
import { parseAxpXml, importAxpToAbdmod } from '../WebUI/src/io/axpImporter.mjs';
import { parsePdText, importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = path.join(root, 'specs', 'fixtures');
const modulesDir = path.join(root, 'specs', 'modules');

const catalog = new Map();
for (const file of fs.readdirSync(modulesDir)) {
  if (!file.endsWith('.module.json')) continue;
  const spec = JSON.parse(fs.readFileSync(path.join(modulesDir, file), 'utf8'));
  catalog.set(spec.id, spec);
}
const readFixture = (file) => JSON.parse(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
const abdmodFiles = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.abdmod')).sort();
const bankFiles = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.abdmodbank')).sort();

const patches = new Map();
for (const file of abdmodFiles) {
  const res = parseAndValidateAbdmod(readFixture(file), catalog);
  assert.equal(res.ok, true, `${file}: ${res.errors?.join('; ')}`);
  patches.set(file, res.patch);
}
const graphOf = (patch) => resolveExport({ catalog, patch });
const portable = abdmodFiles.filter((file) => graphOf(patches.get(file)).status !== 'desktop_only');

// Un destino de audio solo acepta audio; un destino de control acepta cualquier
// senal control (cv/gate/trig) y ademas audio como modulacion a velocidad de audio.
const SIGNAL_TYPES = new Set(['audio', 'cv', 'gate', 'trig']);
const isCompatible = (from, to) => {
  if (!SIGNAL_TYPES.has(from) || !SIGNAL_TYPES.has(to)) return false;
  if (to === 'audio') return from === 'audio';
  if (to === 'cv') return true;
  return from === 'cv' || from === 'gate' || from === 'trig';
};

test('los 15 fixtures .abdmod y los 4 .abdmodbank estan presentes', () => {
  assert.equal(abdmodFiles.length, 15, `fixtures: ${abdmodFiles.join(', ')}`);
  assert.deepEqual(bankFiles, [
    'factory_essentials.abdmodbank',
    'ksoloti_portable_showcase.abdmodbank',
    'mutable_showcase.abdmodbank',
    'mutable_wave29_30_showcase.abdmodbank',
  ]);
  assert.equal(portable.length, 10, `portables: ${portable.join(', ')}`);
});

test('todos los cables de los 15 fixtures unen puertos reales y senales compatibles', () => {
  let checked = 0;
  for (const [file, patch] of patches) {
    const byInstance = new Map(patch.rack.modules.map((mod) => [mod.instanceId, mod]));
    for (const cable of patch.cables) {
      const src = byInstance.get(cable.from.instance);
      const dst = byInstance.get(cable.to.instance);
      assert.ok(src && dst, `${file}: cable ${cable.id} apunta a una instancia inexistente`);
      const srcSpec = catalog.get(src.moduleId);
      const dstSpec = catalog.get(dst.moduleId);
      assert.ok(srcSpec && dstSpec, `${file}: cable ${cable.id} usa un modulo sin manifiesto`);
      const outPort = (srcSpec.ports ?? []).find((p) => p.id === cable.from.port);
      const inPort = (dstSpec.ports ?? []).find((p) => p.id === cable.to.port);
      assert.ok(outPort, `${file}: ${cable.from.instance}.${cable.from.port} no es una salida de ${src.moduleId}`);
      assert.ok(inPort, `${file}: ${cable.to.instance}.${cable.to.port} no es una entrada de ${dst.moduleId}`);
      assert.equal(outPort.direction, 'out', `${file}: ${cable.from.port} no declara direction out`);
      assert.equal(inPort.direction, 'in', `${file}: ${cable.to.port} no declara direction in`);
      assert.ok(
        isCompatible(outPort.type, inPort.type),
        `${file}: cable ${cable.id} conecta ${outPort.type} -> ${inPort.type}`,
      );
      checked++;
    }
  }
  assert.ok(checked > 150, `solo ${checked} cables revisados`);
  assert.equal(isCompatible('audio', 'audio'), true);
  assert.equal(isCompatible('cv', 'gate'), true);
  assert.equal(isCompatible('audio', 'gate'), false, 'la matriz debe rechazar audio en una entrada de gate');
  assert.equal(isCompatible('audio', 'trig'), false);
  assert.equal(isCompatible('cv', 'audio'), false);
});

test('cada parametro de los 15 fixtures existe y cabe en su rango [min, max]', () => {
  let checked = 0;
  for (const [file, patch] of patches) {
    for (const mod of patch.rack.modules) {
      const spec = catalog.get(mod.moduleId);
      assert.ok(spec, `${file}: ${mod.moduleId} ausente del catalogo`);
      for (const [key, value] of Object.entries(mod.params ?? {})) {
        const def = spec.params?.[key];
        assert.ok(def, `${file}: ${mod.moduleId}.${key} no existe en el manifiesto`);
        assert.ok(Number.isFinite(def.min) && Number.isFinite(def.max), `${mod.moduleId}.${key}: rango no numerico`);
        assert.ok(def.min <= def.max, `${mod.moduleId}.${key}: min ${def.min} > max ${def.max}`);
        assert.equal(typeof value, 'number', `${file}: ${mod.moduleId}.${key} no es numerico`);
        assert.ok(
          value >= def.min && value <= def.max,
          `${file}: ${mod.moduleId}.${key}=${value} fuera de [${def.min}, ${def.max}]`,
        );
        checked++;
      }
    }
  }
  assert.ok(checked > 400, `solo ${checked} parametros revisados`);
});

test('los 10 fixtures portables exportan .axp valido sin perder parametros', () => {
  let mapped = 0;
  for (const file of portable) {
    const patch = patches.get(file);
    const graph = graphOf(patch);
    const res = exportPatchText({ patch, catalog, format: 'axp' });
    assert.equal(res.ok, true, `${file}: la exportacion .axp no es portable`);
    const xml = parseAxpXml(res.text);
    assert.ok(xml.objects.length > 0, `${file}: el .axp no contiene objetos`);
    const byName = new Map(xml.objects.map((obj) => [obj.name, obj]));
    assert.equal(byName.size, xml.objects.length, `${file}: nombres de objeto duplicados en el .axp`);
    for (const mod of graph.modules) {
      const obj = byName.get(mod.instanceId);
      assert.ok(obj, `${file}: el .axp pierde el objeto ${mod.instanceId} (${mod.moduleId})`);
      assert.ok(obj.type && obj.type !== 'undefined', `${file}: ${mod.instanceId} sin type`);
      const paramMap = mod.axoloti?.paramMap ?? {};
      for (const [key, axoName] of Object.entries(paramMap)) {
        if (!(key in (catalog.get(mod.moduleId)?.params ?? {}))) continue;
        assert.ok(
          Object.hasOwn(obj.params, axoName),
          `${file}: ${mod.instanceId} pierde ${key} (${axoName}) en el .axp`,
        );
        assert.ok(Number.isFinite(obj.params[axoName]), `${file}: ${mod.instanceId}.${axoName} sin valor numerico`);
        mapped++;
      }
    }
    const back = importAxpToAbdmod(res.text, catalog);
    assert.deepEqual(back.unsupportedObjects, [], `${file}: objetos sin reimportar`);
    assert.equal(back.patch.rack.modules.length, xml.objects.length, `${file}: reimporta otro numero de modulos`);
  }
  assert.ok(mapped > 100, `solo ${mapped} parametros mapeados revisados`);
});

test('los 15 fixtures exportan un .pd valido y reimportable', () => {
  for (const [file, patch] of patches) {
    const res = exportPatchText({ patch, catalog, format: 'pd' });
    assert.match(res.text, /^#N canvas \d+ \d+ \d+ \d+ \d+;/, `${file}: falta la cabecera canvas`);
    const doc = parsePdText(res.text);
    assert.ok(doc.objects.length > 0, `${file}: el .pd no contiene objetos`);
    for (const obj of doc.objects) assert.ok(obj.type && !obj.type.startsWith('#'), `${file}: objeto Pd invalido`);
    for (const connection of doc.connects) {
      for (const index of [connection.srcObj, connection.dstObj]) {
        assert.ok(index >= 0 && index < doc.objects.length, `${file}: #X connect a un objeto inexistente`);
      }
    }
    const back = importPdToAbdmod(res.text, catalog);
    assert.equal(back.patch.rack.modules.length, doc.objects.length, `${file}: el .pd pierde modulos al reimportar`);
    assert.equal(back.patch.cables.length, doc.connects.length, `${file}: el .pd pierde cables al reimportar`);
    assert.equal(parseAndValidateAbdmod(back.patch, catalog).ok, true, `${file}: el .pd reimportado no valida`);
  }
});

test('los 4 bancos validan y sus presets conservan la portabilidad declarada', () => {
  const expected = {
    'factory_essentials.abdmodbank': { count: 10, portable: 5 },
    'ksoloti_portable_showcase.abdmodbank': { count: 5, portable: 5 },
    'mutable_showcase.abdmodbank': { count: 6, portable: 0 },
    'mutable_wave29_30_showcase.abdmodbank': { count: 4, portable: 0 },
  };
  for (const file of bankFiles) {
    const bank = parseBank(fs.readFileSync(path.join(fixturesDir, file), 'utf8'));
    assert.equal(bank.patches.length, expected[file].count, `${file}: numero de presets inesperado`);
    let portableCount = 0;
    for (const entry of bank.patches) {
      const checked = parseAndValidateAbdmod(entry.patch, catalog);
      assert.equal(checked.ok, true, `${file}/${entry.name}: ${checked.errors?.join('; ')}`);
      const isPortable = graphOf(checked.patch).status !== 'desktop_only';
      assert.equal(entry.axolotiPortable, isPortable, `${file}/${entry.name}: axolotiPortable no coincide con el patch`);
      if (isPortable) portableCount++;
    }
    assert.equal(portableCount, expected[file].portable, `${file}: portables inesperados`);
  }
});
