import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESET_LIST_ENDPOINT,
  PRESET_READ_ENDPOINT,
  listPresetFiles,
  readPresetFile,
} from '../WebUI/src/io/presetFiles.mjs';

const DIR = 'D:/ABD/Presets/Modules';
const SUFFIX = '.modulepreset.json';

// Sustituye fetch solo durante el test y devuelve las URLs pedidas, para fijar la cascada.
const withFetch = async (impl, fn) => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(String(url)); return impl(String(url)); };
  try {
    return await fn(calls);
  } finally {
    globalThis.fetch = original;
  }
};

const jsonRes = (status, payload) => ({ status, json: async () => payload });
// Vite dev y el preview estatico contestan el index.html de la SPA: 200 pero no JSON.
const htmlRes = (status = 200) => ({ status, json: async () => { throw new SyntaxError('no es JSON'); } });

test('listPresetFiles usa la NativeFunction del host y ordena los nombres', async () => {
  const calls = [];
  const bridge = {
    listWorkingDirFiles: async (dir, suffix) => {
      calls.push([dir, suffix]);
      return { ok: true, files: ['b.modulepreset.json', 'a.modulepreset.json'] };
    },
  };
  const res = await listPresetFiles({ bridge, dir: DIR, suffix: SUFFIX });
  assert.deepEqual(calls, [[DIR, SUFFIX]]);
  assert.deepEqual(res, { ok: true, files: ['a.modulepreset.json', 'b.modulepreset.json'] });
});

test('readPresetFile lee del host y no toca la red', async () => {
  await withFetch(() => { throw new Error('no debe haber HTTP'); }, async (calls) => {
    const bridge = { readWorkingDirFile: async (dir, fileName) => ({ ok: true, file: fileName, text: '{"format":"abdm-module-preset"}' }) };
    const res = await readPresetFile({ bridge, dir: DIR, fileName: 'a.modulepreset.json' });
    assert.deepEqual(res, { ok: true, text: '{"format":"abdm-module-preset"}' });
    assert.deepEqual(calls, []);
  });
});

test('listPresetFiles cae al endpoint cuando el host no contesta', async () => {
  const bridge = { listWorkingDirFiles: async () => null };
  const res = await withFetch(() => jsonRes(200, { ok: true, files: ['a.modulepreset.json'] }), (calls) => {
    return listPresetFiles({ bridge, dir: DIR, suffix: SUFFIX }).then((out) => {
      assert.deepEqual(out, { ok: true, files: ['a.modulepreset.json'] });
      assert.equal(calls.length, 1);
      assert.equal(calls[0], `${PRESET_LIST_ENDPOINT}?dir=${encodeURIComponent(DIR)}&suffix=${encodeURIComponent(SUFFIX)}`);
      return out;
    });
  });
  assert.deepEqual(res, { ok: true, files: ['a.modulepreset.json'] });
});

test('readPresetFile cae al endpoint cuando el host no contesta', async () => {
  const bridge = { readWorkingDirFile: async () => null };
  await withFetch(() => jsonRes(200, { ok: true, file: 'a.modulepreset.json', text: 'contenido' }), async (calls) => {
    const res = await readPresetFile({ bridge, dir: DIR, fileName: 'a.modulepreset.json' });
    assert.deepEqual(res, { ok: true, text: 'contenido' });
    assert.equal(calls[0], `${PRESET_READ_ENDPOINT}?dir=${encodeURIComponent(DIR)}&path=${encodeURIComponent('a.modulepreset.json')}`);
  });
});

test('un 200 sin JSON (Vite/estatico) es unavailable, ni 404 ni 405 de por medio', async () => {
  await withFetch(() => htmlRes(200), async () => {
    assert.deepEqual(await listPresetFiles({ dir: DIR, suffix: SUFFIX }), { ok: false, reason: 'unavailable' });
    assert.deepEqual(await readPresetFile({ dir: DIR, fileName: 'a.modulepreset.json' }), { ok: false, reason: 'unavailable' });
  });
});

test('un fallo de red tambien es unavailable', async () => {
  await withFetch(() => { throw new TypeError('fetch failed'); }, async () => {
    assert.deepEqual(await listPresetFiles({ dir: DIR, suffix: SUFFIX }), { ok: false, reason: 'unavailable' });
    assert.deepEqual(await readPresetFile({ dir: DIR, fileName: 'a.modulepreset.json' }), { ok: false, reason: 'unavailable' });
  });
});

test('un ok:false del host se propaga como error y no se reintenta por HTTP', async () => {
  await withFetch(() => { throw new Error('no debe haber HTTP'); }, async (calls) => {
    const list = await listPresetFiles({ bridge: { listWorkingDirFiles: async () => ({ ok: false, error: 'sin_permiso' }) }, dir: DIR, suffix: SUFFIX });
    assert.deepEqual(list, { ok: false, error: 'sin_permiso' });
    const read = await readPresetFile({ bridge: { readWorkingDirFile: async () => ({ ok: false, error: 'missing_file' }) }, dir: DIR, fileName: 'a.modulepreset.json' });
    assert.deepEqual(read, { ok: false, error: 'missing_file' });
    assert.deepEqual(calls, []);
  });
});

test('sin directorio o sin nombre no se llama ni al host ni al endpoint', async () => {
  await withFetch(() => { throw new Error('no debe haber HTTP'); }, async () => {
    assert.deepEqual(await listPresetFiles({ dir: '' }), { ok: false, error: 'missing_path' });
    assert.deepEqual(await readPresetFile({ dir: DIR }), { ok: false, error: 'missing_path' });
  });
});
