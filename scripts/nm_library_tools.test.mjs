import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  cleanName, classifyPatch, digest, indexDir, normalize, run as runSync, walk,
} from './sync_nm_library.mjs';
import {
  applyDedupe, groupFiles, planDedupe, rankFile, readSiteTitles, run as runDedupe,
} from './dedupe_nm_library.mjs';

const pch = (tag) => `[Header]\nVersion=3.0\n[ModuleDump]\n1 7 10 ${tag}\n`;
const crlf = (text) => text.replace(/\n/g, '\r\n');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nm-lib-'));
const write = (dir, file, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};
const index = (dir) => indexDir(walk(dir));

test('normalize y digest igualan CRLF, espacios finales y espacios sobrantes de linea', () => {
  assert.equal(digest(pch(1)), digest(crlf(pch(1))));
  assert.equal(digest(pch(1)), digest(pch(1).replace('1 7 10 1', '1 7 10 1   ')));
  assert.equal(digest(pch(1)) === digest(pch(2)), false);
  assert.equal(normalize('\r\n a \t\r\n'), 'a');
});

test('cleanName quita caracteres ilegales y puntos o espacios finales', () => {
  assert.equal(cleanName('My/Patch: 1*'), 'My_Patch_ 1_');
  assert.equal(cleanName('Patch...'), 'Patch');
  assert.equal(cleanName(''), 'patch');
});

test('walk e indexDir recorren subcarpetas e ignoran lo que no es .pch', () => {
  const dir = tmp();
  write(dir, 'archive/a/Kick.pch', pch(1));
  write(dir, 'archive/b/Kick.pch', crlf(pch(1)));
  write(dir, 'archive/b/Snare.pch', pch(2));
  write(dir, 'archive/notas.txt', 'x');
  const files = walk(path.join(dir, 'archive'));
  assert.equal(files.length, 3);
  const idx = index(path.join(dir, 'archive'));
  assert.equal(idx.count, 3);
  assert.equal(idx.byHash.size, 2);
  assert.equal(idx.byName.get('kick').size, 1);
  assert.ok(idx.byHash.has(digest(pch(2))));
});

test('classifyPatch distingue archive, library, contenido repetido, nuevo y colision', () => {
  const base = { archive: { byName: new Map(), byHash: new Map() }, library: { byName: new Map(), byHash: new Map() }, used: new Map() };
  assert.equal(classifyPatch({ ...base, text: 'sin dump', id: 'i1', title: 'X' }).kind, 'sin_moduledump');

  const inArchive = {
    archive: { byName: new Map([['kick', new Set([digest(pch(1))])]]), byHash: new Map([[digest(pch(1)), '/a/Kick.pch']]) },
    library: { byName: new Map(), byHash: new Map() }, used: new Map(),
  };
  assert.equal(classifyPatch({ ...inArchive, text: pch(1), id: 'i2', title: 'Kick' }).kind, 'ya_en_archive');

  const inLibrary = { ...base, library: { byName: new Map([['kick', new Set([digest(pch(1))])]]), byHash: new Map() } };
  assert.equal(classifyPatch({ ...inLibrary, text: pch(1), id: 'i3', title: 'Kick' }).kind, 'ya_en_library');

  const byHash = { ...base, library: { byName: new Map(), byHash: new Map([[digest(pch(1)), '/l/Kick--abcdef12.pch']]) } };
  const repeated = classifyPatch({ ...byHash, text: pch(1), id: 'i4', title: 'Otra cosa' });
  assert.equal(repeated.kind, 'ya_en_library');
  assert.equal(repeated.file, 'Kick--abcdef12.pch');

  const otherName = { ...base, archive: { byName: new Map(), byHash: new Map([[digest(pch(1)), '/a/Otro.pch']]) } };
  assert.equal(classifyPatch({ ...otherName, text: pch(1), id: 'i5', title: 'Kick' }).kind, 'mismo_contenido_otro_nombre');

  assert.equal(classifyPatch({ ...base, text: pch(1), id: 'i6', title: 'Kick' }).kind, 'nuevo');

  const conflict = classifyPatch({ ...base, used: new Map([['kick', digest(pch(2))]]), text: pch(1), id: 'abcdef1234', title: 'Kick' });
  assert.equal(conflict.kind, 'nuevo');
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.file, 'Kick--abcdef12.pch');
});

test('run del sync clasifica, escribe solo lo nuevo e informa; segunda pasada no duplica', async () => {
  const root = tmp();
  const library = path.join(root, 'library');
  const archive = path.join(root, 'archive');
  fs.mkdirSync(library);
  write(archive, 'set/One.pch', pch(1));
  write(library, 'Two.pch', pch(2));
  write(library, 'nmeditor_patches_metadata.json', JSON.stringify({ patches: [
    { id: 'id-one', title: 'One', patchType: 'g1' },
    { id: 'id-two', title: 'Two', patchType: 'g1' },
    { id: 'id-three', title: 'Three', patchType: 'g1' },
    { id: 'id-bad', title: 'Bad', patchType: 'g1' },
  ] }));
  const replies = { 'id-one': pch(1), 'id-two': pch(2), 'id-three': pch(3), 'id-bad': 'no dump' };
  const fetchText = async (url) => replies[url.split('/').pop()];

  assert.equal(await runSync(['--library', library, '--archive', archive], { fetchText }), 0);
  const report = JSON.parse(fs.readFileSync(path.join(library, 'nmeditor_sync_report.json'), 'utf8'));
  assert.equal(report.stats.identicalArchive, 1);
  assert.equal(report.stats.identicalLibrary, 1);
  assert.equal(report.stats.downloaded, 1);
  assert.equal(report.stats.noModuleDump, 1);
  assert.equal(report.stats.failed, 0);
  assert.equal(fs.readFileSync(path.join(library, 'Three.pch'), 'utf8'), pch(3));

  assert.equal(await runSync(['--library', library, '--archive', archive], { fetchText }), 0);
  const second = JSON.parse(fs.readFileSync(path.join(library, 'nmeditor_sync_report.json'), 'utf8'));
  assert.equal(second.stats.downloaded, 0);
  assert.equal(second.stats.identicalLibrary, 2);

  assert.equal(await runSync(['--dry', '--library', library, '--archive', archive], { fetchText }), 0);
  // One vivia ya en archive y Bad no trae [ModuleDump]: solo se bajo Three sobre Two.
  assert.equal(fs.readdirSync(library).filter((f) => f.endsWith('.pch')).length, 2);
  assert.equal(await runSync(['--archive', archive], { fetchText }), 2);
});

test('groupFiles agrupa por contenido ignorando CRLF y planDedupe elige el nombre canonico', () => {
  const dir = tmp();
  write(dir, 'El-AlOnA\'dam.pch', pch(1));
  write(dir, 'El-Al on A\'dam.pch', crlf(pch(1)));
  write(dir, 'X--abcdef12.pch', pch(2));
  write(dir, 'X.pch', pch(2));
  write(dir, '2Filter_3Chorus_.pch', pch(3));
  write(dir, '2Filter3ChorusPa.pch', pch(3));
  write(dir, 'README.txt', 'x');

  const grouped = groupFiles(dir);
  assert.equal(grouped.files.length, 6);
  assert.equal(grouped.groups.size, 3);

  const siteTitles = new Set(['el-al on a\'dam', 'el-alona\'dam', 'x', '2filter3choruspa', '2filter_3chorus_']);
  const plan = planDedupe({ dir, siteTitles });
  assert.equal(plan.removed.length, 3);
  const kept = plan.removed.map((item) => item.keep).sort();
  assert.deepEqual(kept, ['2Filter3ChorusPa.pch', 'El-Al on A\'dam.pch', 'X.pch']);
  assert.equal(plan.removed.reduce((n, item) => n + item.deleted.length, 0), 3);

  assert.equal(rankFile('X--abcdef12.pch', siteTitles)[1], 1);
  assert.equal(rankFile('X.pch', siteTitles)[0], 0);
});

test('applyDedupe borra los perdedores, escribe informe y es idempotente', () => {
  const dir = tmp();
  write(dir, 'Kick--01020304.pch', pch(1));
  write(dir, 'Kick.pch', pch(1));
  write(dir, 'Snare.pch', pch(2));

  const result = applyDedupe({ dir, siteTitles: new Set(['kick']) });
  assert.equal(result.after, 2);
  assert.equal(fs.existsSync(path.join(dir, 'Kick--01020304.pch')), false);
  assert.equal(fs.existsSync(path.join(dir, 'Kick.pch')), true);
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'nmeditor_dedupe_report.json'), 'utf8'));
  assert.equal(report.before, 3);
  assert.equal(report.after, 2);
  assert.deepEqual(report.groups, [{ keep: 'Kick.pch', deleted: ['Kick--01020304.pch'] }]);
  assert.equal(planDedupe({ dir, siteTitles: new Set(['kick']) }).removed.length, 0);
});

test('run del dedupe en seco no borra y readSiteTitles sanea los titulos', () => {
  const dir = tmp();
  write(dir, 'A.pch', pch(1));
  write(dir, 'A--abcdef12.pch', pch(1));
  write(dir, 'nmeditor_patches_metadata.json', JSON.stringify({ patches: [{ title: 'A' }] }));
  assert.deepEqual([...readSiteTitles(path.join(dir, 'nmeditor_patches_metadata.json'))], ['a']);
  assert.equal(runDedupe(['--library', dir]), 0);
  assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.pch')).length, 2);
  assert.equal(fs.existsSync(path.join(dir, 'nmeditor_dedupe_report.json')), false);
  assert.equal(runDedupe([]), 2);
  assert.equal(runDedupe(['--library', dir, '--apply']), 0);
  assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.pch')).length, 1);
});
