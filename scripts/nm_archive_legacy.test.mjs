// Los .pch con Version=Nord Modular patch 2.x no son dumps v3: el auditor los cuenta como formato
// antiguo y los deja fuera de los porcentajes, en vez de mezclarlos con los parciales. Un dump v3 sin
// modulos es otro caso (vacio) y se cuenta aparte.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditArchive } from './nm_archive_audit.mjs';
import { importDryRun } from './lib/nmDryRun.mjs';
import { NM_MODULES } from '../WebUI/src/io/pchTables.mjs';

const legacyPch = [
  '[Header]', 'Info=Clavia Nord Modular patch file', 'Version=Nord Modular patch 2.10', '[/Header]',
  '[Module 1]', 'Type=1', 'Name=DLXsounds', '[/Module 1]', '',
].join('\n');

const emptyV3 = [
  '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]', '[ModuleDump]', '1 ', '[/ModuleDump]', '',
].join('\n');

const readyV3 = [
  '[Header]', 'Version=Nord Modular patch 3.0', '[/Header]', '[ModuleDump]', '1', '1 7 0 0', '[/ModuleDump]', '',
].join('\n');

test('separa el formato 2.x del dump v3 vacio y no los cuenta como parciales', (context) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nm-legacy-'));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const archive = path.join(dir, 'archive');
  const specs = path.join(dir, 'specs');
  fs.mkdirSync(archive);
  fs.mkdirSync(specs);
  const ids = new Set(Object.values(NM_MODULES).flatMap((def) => [def.moduleId, def.split?.moduleId]).filter(Boolean));
  for (const id of ids) fs.writeFileSync(path.join(specs, `${id}.module.json`), JSON.stringify({ id, metadata: { defaultSkin: 'default' }, params: {} }), 'utf8');
  fs.writeFileSync(path.join(archive, 'legacy.pch'), legacyPch, 'utf8');
  fs.writeFileSync(path.join(archive, 'vacio.pch'), emptyV3, 'utf8');
  fs.writeFileSync(path.join(archive, 'ready.pch'), readyV3, 'utf8');

  const result = auditArchive({ dir: archive, modulesXml: path.join(dir, 'no.xml'), specsDir: specs });
  const dry = importDryRun({ dir: archive, patches: result.patches, specsDir: specs });
  assert.deepEqual([dry.imported, dry.failed, dry.invalid, dry.totalLossPct, dry.omitted, dry.clean], [1, 0, 0, 0, 0, 1]);
  const s = result.summary;
  assert.deepEqual(
    [s.unique, s.withModules, s.legacy, s.blank, s.empty, s.partial, s.ready100, s.readyPct],
    [3, 1, 1, 1, 2, 0, 1, 100],
  );
});
