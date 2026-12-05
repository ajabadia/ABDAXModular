// Test ligero del endpoint de paquetes de working directory, del fallback al bridge
// nativo y de las comprobaciones bindPort/bindTelemetry del validador.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';
import { customModuleThumbs, loadWorkingDirModules } from '../WebUI/src/preview/workingDirModules.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Manifiesto minimo que pasa validateModuleSpec: lo que un paquete de usuario debe traer.
const validSpec = (id) => ({ schemaVersion: '1.0', id, params: {}, ports: [], export: { profile: 'portable' },
  metadata: { name: id, family: 'utility', version: '1.0.0', rack: { hp: 8 } } });

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

const waitForServer = async (url, tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('el servidor de preview no arranco');
};

test('/__dbg__/working-dir-modules lista paquetes con spec, miniatura y ayuda', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'abdm-wd-'));
  const pkg = path.join(base, 'Modules', 'demo_drive');
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(path.join(pkg, 'demo_drive.module.json'), JSON.stringify({ id: 'demo_drive', schemaVersion: '1.0' }));
  fs.writeFileSync(path.join(pkg, 'thumb.webp'), Buffer.from('5249464657454250', 'hex'));
  fs.writeFileSync(path.join(pkg, 'help.json'), JSON.stringify({ summary: { es: 'demo', en: 'demo' } }));
  // Variante suelta que el escaneo nativo tambien debe aceptar.
  fs.writeFileSync(path.join(base, 'Modules', 'suelto.module.json'), JSON.stringify({ id: 'suelto', schemaVersion: '1.0' }));

  const port = await freePort();
  const child = spawn(process.execPath, [path.join(root, 'scripts', 'dev_preview_server.mjs'), '--port', String(port)], { cwd: root, stdio: 'pipe' });
  const endpoint = (dir) => `http://127.0.0.1:${port}/__dbg__/working-dir-modules?dir=${encodeURIComponent(dir)}`;
  try {
    await waitForServer(`http://127.0.0.1:${port}/__dbg__/resolve`);

    const res = await fetch(endpoint(base));
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    const byId = new Map(data.modules.map((m) => [m.spec.id, m]));
    assert.deepEqual([...byId.keys()].sort(), ['demo_drive', 'suelto']);
    assert.match(byId.get('demo_drive').thumbDataUrl, /^data:image\/webp;base64,/);
    assert.equal(byId.get('demo_drive').help.summary.es, 'demo');
    assert.deepEqual([byId.get('suelto').thumbDataUrl, byId.get('suelto').help], [null, null], 'un .module.json suelto no tiene miniatura ni ayuda');
    assert.deepEqual(await (await fetch(endpoint(path.join(base, 'nope')))).json(), { ok: true, modules: [] });
    assert.deepEqual(await (await fetch(endpoint(''))).json(), { ok: true, modules: [] });
  } finally {
    child.kill();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('el escaneo nativo admite carpeta y .module.json suelto, igual que el preview', () => {
  const header = fs.readFileSync(path.join(root, 'Source', 'Plugin', 'AbdmWebViewHelpers.h'), 'utf8');
  const checks = [
    [/RangedDirectoryIterator\(modulesDir, false, "\*", juce::File::findDirectories\)/, 'falta el escaneo de paquetes en carpeta'],
    [/RangedDirectoryIterator\(modulesDir, false, "\*\.module\.json", juce::File::findFiles\)/, 'falta el escaneo de .module.json sueltos'],
    [/getChildFile\(pkgDir\.getFileName\(\) \+ "\.module\.json"\)/, 'la carpeta debe declarar <nombre>.module.json'],
    // Un suelto no tiene carpeta de assets: se lee con directorio vacio, igual que el server devuelve null.
    [/readModulePackage\(file, \{\}\)/, 'el .module.json suelto debe leerse sin assets'],
  ];
  for (const [re, msg] of checks) assert.match(header, re, msg);
});

test('workingDirModules: el handler del bridge nativo manda sobre el endpoint HTTP', async () => {
  const specsById = new Map();
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { calls.push(url); return { ok: false, status: 404 }; };
  try {
    const entries = [];
    const bridge = {
      loadWorkingDirModules: async (dir) => {
        calls.push(`bridge:${dir}`);
        return { ok: true, modules: [{ spec: validSpec('native_drive'), thumbDataUrl: 'data:image/webp;base64,AA', help: { summary: { es: 'nativo' } } }] };
      },
    };
    const count = await loadWorkingDirModules({ workingDirectory: 'D:/Native', specsById, bridge, onNotice: (entry) => entries.push(entry) });
    assert.deepEqual([count, [...specsById.keys()]], [1, ['native_drive']]);
    assert.deepEqual(calls, ['bridge:D:/Native'], 'no debe consultar el endpoint si el bridge responde');
    assert.equal(customModuleThumbs.get('native_drive'), 'data:image/webp;base64,AA');
    assert.deepEqual(entries.map((e) => e.severity), ['info'], 'un aviso informativo con el recuento');
    assert.match(entries[0].message, /1 modulos de usuario/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('workingDirModules: si el bridge falla o no contesta se usa el endpoint HTTP', async () => {
  const specsById = new Map();
  const calls = [];
  const realFetch = globalThis.fetch;
      globalThis.fetch = async (url) => {
      calls.push(url);
      return { ok: true, json: async () => ({ ok: true, modules: [{ spec: validSpec('server_drive') }] }) };
    };
  try {
    const entries = [];
    const throwing = { loadWorkingDirModules: async () => { throw new Error('handler C++ sin conectar'); } };
    assert.equal(await loadWorkingDirModules({ workingDirectory: 'D:/Fallback', specsById, bridge: throwing, onNotice: (entry) => entries.push(entry) }), 1);
    assert.equal(calls.length, 1);
    assert.match(calls[0], /working-dir-modules\?dir=D%3A%2FFallback$/);
    assert.equal(entries[0].severity, 'error', 'el fallo del host no se silencia');
    assert.match(entries[0].message, /C\+\+ sin conectar/);
    calls.length = 0;
    const silent = { loadWorkingDirModules: async () => null };
    assert.equal(await loadWorkingDirModules({ workingDirectory: 'D:/Silent', specsById, bridge: silent }), 1);
    assert.equal(calls.length, 1, 'un bridge mudo tambien debe caer al endpoint');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('workingDirModules descarta manifiestos invalidos con fichero y motivo', async () => {
  const specsById = new Map();
  const entries = [];
  const realFetch = globalThis.fetch;
  const roto = { ...validSpec('roto'), ui: { controls: [{ id: 'probe', pos: { x: 0, y: 0 }, bindPort: 'nope' }] } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, modules: [{ spec: validSpec('bueno') }, { spec: roto }, { spec: { id: 'sin_schema' } }] }) });
  try {
    const count = await loadWorkingDirModules({ workingDirectory: 'D:/Mixed', specsById, onNotice: (entry) => entries.push(entry) });
    assert.equal(count, 1, 'solo entra el manifiesto valido');
    assert.deepEqual([...specsById.keys()], ['bueno']);
    const warn = entries.filter((e) => e.severity === 'warning');
    assert.deepEqual([warn.length, entries.at(-1).severity], [2, 'info']);
    assert.match(warn[0].message, /roto\.module\.json.*bindPort: no existe el puerto "nope"/);
    assert.match(warn[1].message, /sin_schema\.module\.json.*schemaVersion/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('las denegaciones se avisan; un endpoint ausente o HTML es "sin modulos" en silencio', async () => {
  const entries = [];
  const realFetch = globalThis.fetch;
  const run = (bridge, dir) => loadWorkingDirModules({ workingDirectory: dir, specsById: new Map(), bridge, onNotice: (e) => entries.push(e) });
  try {
    const host = { loadWorkingDirModules: async () => ({ ok: false, error: 'permiso denegado' }) };
    globalThis.fetch = async () => { throw new Error('no deberia consultarse el endpoint'); };
    assert.equal(await run(host, 'D:/Deny'), 0);
    globalThis.fetch = async () => ({ ok: false, status: 403 });
    assert.equal(await run({}, 'D:/Denied'), 0);
    // Vite dev, vite preview y Standalone (sin servidor) caen aqui: no son errores de usuario.
    for (const [dir, mock] of Object.entries({ 'D:/NoEndpoint': async () => ({ ok: false, status: 404 }), 'D:/Spa': async () => ({ ok: true, headers: { get: () => 'text/html' }, json: async () => ({}) }), 'D:/SinRed': async () => { throw new TypeError('Failed to fetch'); } })) {
      globalThis.fetch = mock;
      assert.equal(await run({}, dir), 0, dir);
    }
    assert.deepEqual(entries.map((e) => e.severity), ['error', 'error'], 'solo 403 y denegacion del host avisan');
    assert.match(entries[0].message, /permiso denegado/);
    assert.match(entries[1].message, /HTTP 403/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('un .module.json con id del catalogo se rechaza y no pisa el spec interno', async () => {
  const interno = validSpec('vco');
  const specsById = new Map([['vco', interno]]);
  const entries = [];
  const realFetch = globalThis.fetch;
  const pirata = { ...validSpec('vco'), metadata: { name: 'Pirata', family: 'osc', version: '1.0.0', rack: { hp: 4 } } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, modules: [{ spec: pirata }, { spec: validSpec('nuevo') }] }) });
  try {
    assert.equal(await loadWorkingDirModules({ workingDirectory: 'D:/Pirata', specsById, onNotice: (e) => entries.push(e) }), 1);
    assert.equal(specsById.get('vco'), interno, 'el spec del catalogo no se toca');
    assert.match(`${entries[0].severity}:${entries[0].message}`, /^warning:.*vco\.module\.json.*catalogo/);
    assert.deepEqual([...specsById.keys()].sort(), ['nuevo', 'vco']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('validateModuleSpec rechaza bindPort y bindTelemetry que no existen', () => {
  const spec = JSON.parse(fs.readFileSync(path.join(root, 'specs', 'modules', 'audio_out.module.json'), 'utf8'));
  const control = { id: 'probe', pos: { x: 0, y: 0 }, presentation: { component: 'led' } };
  spec.ui.controls = [control];
  assert.deepEqual(validateModuleSpec(spec), []);
  spec.ui.controls = [{ ...control, bindPort: 'nope' }];
  assert.match(validateModuleSpec(spec).join('\n'), /ui\.controls\[0\]\.bindPort: no existe el puerto "nope"/);
  spec.ui.controls = [{ ...control, bindTelemetry: 'nope' }];
  assert.match(validateModuleSpec(spec).join('\n'), /ui\.controls\[0\]\.bindTelemetry: no existe la telemetria "nope"/);
});
