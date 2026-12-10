// Reglas args -> params de pole_zero y pole_zero_c (rpole~, rzero~, rzero_rev~ y
// cpole~, czero~, czero_rev~). Uso: node --test scripts/pd_pole_zero_args.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';

const loadCatalog = () => {
  const dir = path.resolve('specs/modules');
  const map = new Map();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.module.json'))) {
    const spec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    map.set(spec.id, spec);
  }
  return map;
};

const catalog = loadCatalog();
const importPd = (lines) => importPdToAbdmod(['#N canvas 0 0 600 400 12;', ...lines].join('\n'), catalog);

test('defaults de las specs iguales a Pd: coeficiente 0 cuando falta el argumento', () => {
  // Pd src/d_filter.c: sigrpole_new recibe 0 por A_DEFFLOAT y sigcpole_new recibe
  // (re, im) = (0, 0) por A_DEFFLOAT, A_DEFFLOAT. Con un solo arg, im queda en 0.
  assert.equal(catalog.get('pole_zero').params.coef.default, 0);
  assert.equal(catalog.get('pole_zero_c').params.coef_re.default, 0);
  assert.equal(catalog.get('pole_zero_c').params.coef_im.default, 0);
});

test('cero y reverso sin argumentos: modo 1 o 2 y coeficiente 0 (regresion del importador)', () => {
  // Un rzero~ sin args se importo como polo (modo 0) porque el modo se leia solo con args.
  const res = importPd([
    '#X obj 10 10 rzero~;',
    '#X obj 10 40 rzero_rev~;',
    '#X obj 10 70 czero~;',
    '#X obj 10 100 czero_rev~;',
  ]);
  assert.deepEqual(res.unsupportedObjects, []);
  const real = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero');
  const complex = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero_c');
  assert.deepEqual(real.map((m) => m.params.mode), [1, 2]);
  assert.deepEqual(complex.map((m) => m.params.mode), [1, 2]);
  const realCoef = catalog.get('pole_zero').params.coef.default;
  const reDefault = catalog.get('pole_zero_c').params.coef_re.default;
  const imDefault = catalog.get('pole_zero_c').params.coef_im.default;
  for (const mod of real) assert.equal(mod.params.coef ?? realCoef, 0);
  for (const mod of complex) {
    assert.equal(mod.params.coef_re ?? reDefault, 0);
    assert.equal(mod.params.coef_im ?? imDefault, 0);
  }
});

test('pole_zero: el tipo fija el modo, el primer arg es el coeficiente y se limita a [-1, 1]', () => {
  const res = importPd([
    '#X obj 10 10 rpole~;',
    '#X obj 10 40 rpole~ 0.884295;',
    '#X obj 10 70 rpole~ 1.4;',
    '#X obj 10 100 rzero~;',
    '#X obj 10 130 rzero_rev~ 0.5;',
  ]);
  assert.deepEqual(res.unsupportedObjects, []);
  const [r0, r1, r2, z0, zr] = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero');
  assert.equal(r0.params.mode, 0); // rpole~ sin args: polo, coeficiente por defecto 0
  assert.equal('coef' in r0.params, false);
  assert.equal(r1.params.coef, 0.884295);
  assert.equal(r2.params.coef, 1); // 1.4 se limita al rango estable
  assert.equal(z0.params.mode, 1); // rzero~ sin args no se convierte en polo
  assert.equal('coef' in z0.params, false);
  assert.deepEqual([zr.params.mode, zr.params.coef], [2, 0.5]);
});

test('pole_zero_c: dos args dan coef_re y coef_im; un solo arg deja coef_im en 0', () => {
  const res = importPd([
    '#X obj 10 10 cpole~ 0.935322 0.0998846;',
    '#X obj 10 40 cpole~ 0.9;',
    '#X obj 10 70 czero~;',
    '#X obj 10 100 czero_rev~ 0.9;',
  ]);
  assert.deepEqual(res.unsupportedObjects, []);
  const [c0, c1, cz, czr] = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero_c');
  assert.deepEqual([c0.params.mode, c0.params.coef_re, c0.params.coef_im], [0, 0.935322, 0.0998846]);
  assert.deepEqual([c1.params.mode, c1.params.coef_re], [0, 0.9]);
  assert.equal('coef_im' in c1.params, false);
  assert.equal(catalog.get('pole_zero_c').params.coef_im.default, 0); // el DSP arranca en 0
  assert.equal(cz.params.mode, 1);
  assert.equal('coef_re' in cz.params, false);
  assert.deepEqual([czr.params.mode, czr.params.coef_re], [2, 0.9]);
});

test('la distribucion medida se reproduce: rpole~ 3 de 22 y cpole~ 5 de 26', () => {
  // Medido el 2026-12-09 en _RESOURCES/puredata. El patch sintetico repite las cifras
  // para que la prueba no dependa del corpus externo.
  const rpoleArgs = [0.884295, 0.93538, 0.9];
  const cpoleArgs = [' 0.9 0.4', ' 0.935322 0.0998846', ' 0.935322 -0.0998846', ' 0.96559 0.05592', ' 0.96559 -0.05592'];
  const lines = [];
  for (let i = 0; i < 22; i += 1) lines.push(`#X obj 10 ${10 + i * 12} rpole~${i < 3 ? ` ${rpoleArgs[i]}` : ''};`);
  for (let i = 0; i < 26; i += 1) lines.push(`#X obj 300 ${10 + i * 12} cpole~${i < 5 ? cpoleArgs[i] : ''};`);
  const res = importPd(lines);
  assert.deepEqual(res.unsupportedObjects, []);
  const real = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero' && m.params.mode === 0);
  const complex = res.patch.rack.modules.filter((m) => m.moduleId === 'pole_zero_c' && m.params.mode === 0);
  assert.equal(real.length, 22);
  assert.deepEqual(real.filter((m) => 'coef' in m.params).map((m) => m.params.coef), rpoleArgs);
  assert.equal(complex.length, 26);
  // Los cinco cpole~ del corpus llevan el par completo; uno suelto se cubre en su propia prueba.
  assert.equal(complex.filter((m) => 'coef_re' in m.params).length, 5);
  assert.equal(complex.filter((m) => 'coef_im' in m.params).length, 5);
});

test('el .pd escribe el objeto del modo y no lo pierde al volver', () => {
  // Antes el emisor usaba el alias canonico (rpole~ / cpole~) para los tres modos, asi que un
  // cero exportado volvia como polo. `allowDesktop` mantiene estos objetos en el .pd.
  for (const [moduleId, names] of Object.entries({ pole_zero: ['rpole~', 'rzero~', 'rzero_rev~'], pole_zero_c: ['cpole~', 'czero~', 'czero_rev~'] })) {
    const spec = catalog.get(moduleId);
    names.forEach((name, mode) => {
      const graph = {
        modules: [{ instanceId: `${moduleId}_1`, moduleId, params: { mode }, puredata: spec.export.puredata, ports: spec.ports, exportStatus: 'desktop_only' }],
        cables: [],
      };
      const pd = emitPd(graph, []);
      assert.match(pd, new RegExp(`^#X obj \\d+ \\d+ ${name};$`, 'm'), `${moduleId} modo ${mode} no escribe ${name}`);
      const res = importPd([`#X obj 10 10 ${name};`]);
      assert.equal(res.patch.rack.modules[0].moduleId, moduleId);
      assert.equal(res.patch.rack.modules[0].params.mode, mode);
    });
  }
});

test('cero y reverso: 14 de 69 con argumentos, y los 55 sin args quedan en su modo', () => {
  // Medido el 2026-12-09 en _RESOURCES/puredata: rzero~ 24 (11 con args), czero~ 15 (1),
  // rzero_rev~ 17 (1) y czero_rev~ 13 (1). Los valores con args son -1, 1 y el par 0.9/0.4.
  const lines = [];
  for (let i = 0; i < 24; i += 1) lines.push(`#X obj 10 ${10 + i * 4} rzero~${i < 11 ? (i < 8 ? ' -1' : ' 1') : ''};`);
  for (let i = 0; i < 15; i += 1) lines.push(`#X obj 200 ${10 + i * 4} czero~${i === 0 ? ' 0.9 0.4' : ''};`);
  for (let i = 0; i < 17; i += 1) lines.push(`#X obj 400 ${10 + i * 4} rzero_rev~${i < 1 ? ' 1' : ''};`);
  for (let i = 0; i < 13; i += 1) lines.push(`#X obj 600 ${10 + i * 4} czero_rev~${i < 1 ? ' 0.9 0.4' : ''};`);
  const res = importPd(lines);
  assert.deepEqual(res.unsupportedObjects, []);
  const mods = res.patch.rack.modules;
  const zero = mods.filter((m) => m.moduleId === 'pole_zero' && m.params.mode === 1);
  const rev = mods.filter((m) => m.moduleId === 'pole_zero' && m.params.mode === 2);
  const czero = mods.filter((m) => m.moduleId === 'pole_zero_c' && m.params.mode === 1);
  const creverse = mods.filter((m) => m.moduleId === 'pole_zero_c' && m.params.mode === 2);
  assert.deepEqual([zero.length, rev.length, czero.length, creverse.length], [24, 17, 15, 13]);
  assert.equal(zero.filter((m) => 'coef' in m.params).length, 11);
  assert.deepEqual([...new Set(zero.filter((m) => 'coef' in m.params).map((m) => m.params.coef))].sort(), [-1, 1]);
  assert.deepEqual([rev.filter((m) => 'coef' in m.params).length], [1]);
  const withArgs = czero.filter((m) => 'coef_re' in m.params);
  assert.equal(withArgs.length, 1);
  assert.deepEqual(withArgs.map((m) => [m.params.coef_re, m.params.coef_im]), [[0.9, 0.4]]);
  assert.equal(creverse.filter((m) => 'coef_re' in m.params).length, 1);
});

test('el ancho de caja de Pd no es un argumento del objeto', () => {
  // `czero~, f 14` no lleva coeficiente 14: la coma abre el ancho de caja, como en Pd.
  const res = importPd([
    '#X obj 10 10 czero~, f 14;',
    '#X obj 10 40 rpole~, f 5;',
    '#X obj 10 70 rzero~ 0.9, f 7;',
    '#X obj 10 100 t f f, f 9;',
  ]);
  const [cz, rp, rz] = res.patch.rack.modules;
  assert.equal('coef_re' in cz.params, false);
  assert.equal(cz.params.mode, 1); // czero~ sin args
  assert.equal('coef' in rp.params, false);
  assert.equal(rz.params.coef, 0.9); // el coeficiente real se conserva
  assert.equal(res.unsupportedObjects.some((o) => o.type === 'f'), false);
});

test('un coeficiente fuera de [-1, 1] se limita al rango estable', () => {
  // Pd acepta cualquier coeficiente y un polo con |a| >= 1 crece sin limite. En el rack el
  // mando se queda en [-1, 1]; esta prueba fija la diferencia con el original.
  const res = importPd([
    '#X obj 10 10 rpole~ 2;',
    '#X obj 10 40 rzero~ -3;',
    '#X obj 10 70 cpole~ 1.4 -2;',
    '#X obj 10 100 czero~ 14 0.4;',
  ]);
  const [rp, rz, cp, cz] = res.patch.rack.modules;
  assert.equal(rp.params.coef, 1);
  assert.equal(rz.params.coef, -1);
  assert.deepEqual([cp.params.coef_re, cp.params.coef_im], [1, -1]);
  assert.deepEqual([cz.params.coef_re, cz.params.coef_im], [1, 0.4]);
});
