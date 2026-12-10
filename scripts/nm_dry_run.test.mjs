// El dry-run recorre tambien los parches parciales: un cable que termina en un bloque sin mapear se
// cuenta como perdido por modulo ausente, y ese parche no puede salir como limpio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditArchive } from './nm_archive_audit.mjs';
import { importDryRun } from './lib/nmDryRun.mjs';

const SPECS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'specs', 'modules');

// Keyboard (#63) -> OscA (#7), los dos mapeados: patch listo, un cable.
const READY = [
  '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
  '[ModuleDump]', '1', '1 63 0 0', '2 7 5 5', '[/ModuleDump]',
  // color, destino 2:2 (entrada), origen 1:0 con flag de salida.
  '[CableDump]', '1', '0 2 2 0 1 0 1', '[/CableDump]', '',
].join('\n');

// OscA (#7) -> bloque #999, que no esta en NM_MODULES: el cable no llega al rack.
const PARTIAL = [
  '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
  '[ModuleDump]', '1', '1 7 5 5', '2 999 0 0', '[/ModuleDump]',
  // el destino es el bloque #999, que no esta en NM_MODULES.
  '[CableDump]', '1', '0 2 0 0 1 0 1', '[/CableDump]', '',
].join('\n');

// NoteSeqA (#15) -> Mixer (#19) por su salida sync, un pin sin ruta de audio: el cable se informa
// en el modal, asi que el dry-run no lo cuenta como perdida (el parche queda limpio).
const INFO = [
  '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]',
  '[ModuleDump]', '1', '1 19 0 0', '2 15 5 5', '[/ModuleDump]',
  '[CableDump]', '1', '0 1 1 0 2 1 1', '[/CableDump]', '',
].join('\n');

function makeFixture(context, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nm-dry-run-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = path.join(dir, 'archive');
  fs.mkdirSync(archive);
  const files = { 'ready.pch': READY, 'partial.pch': PARTIAL, ...extra };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(archive, name), text, 'utf8');
  const result = auditArchive({ dir: archive, modulesXml: path.join(dir, 'no.xml'), specsDir: SPECS });
  return importDryRun({ dir: archive, patches: result.patches, specsDir: SPECS });
}

test('el dry-run intenta los listos y los parciales, no solo los listos', (context) => {
  const dry = makeFixture(context);
  assert.deepEqual(
    [dry.attempted, dry.ready, dry.partial, dry.imported],
    [2, 1, 1, 2],
    'attempted suma listo + parcial y los dos importan',
  );
  assert.equal(dry.invalid, 0);
});

test('el cable hacia un bloque sin mapear suma en cablesToUnsupported y en el desglose', (context) => {
  const dry = makeFixture(context);
  assert.equal(dry.omitted, 0, 'no hay cables entre dos modulos mapeados que descartar');
  assert.equal(dry.cablesToUnsupported, 1);
  assert.equal(dry.lostByTypeId.find((row) => row.typeId === 999)?.cables, 1);
  assert.deepEqual([dry.cables, dry.lost, dry.all], [1, 1, 2]);
});

test('el parche con un bloque sin mapear no cuenta como limpio', (context) => {
  const dry = makeFixture(context);
  assert.deepEqual([dry.clean, dry.withLosses], [1, 1]);
  assert.equal(dry.totalLossPct, 50, 'un cable perdido de dos');
});

test('un cable de pin informativo no cuenta como perdida', (context) => {
  const dry = makeFixture(context, { 'info.pch': INFO });
  assert.deepEqual([dry.attempted, dry.imported], [3, 3]);
  assert.equal(dry.omitted, 0, 'el pin sync se informa, no se pierde');
  assert.equal(dry.lost, 1, 'solo el cable hacia el bloque sin mapear');
  assert.ok(!dry.lostByTypeId.some((row) => row.typeId === 15), 'NoteSeqA no aparece como perdida');
  assert.deepEqual([dry.clean, dry.withLosses], [2, 1]);
});
