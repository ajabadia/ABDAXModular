// Valida el auditor de contratos Roland AIRA.
// Uso: node --test scripts/audit_aira_contracts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AIRA_MAP, DEFAULT_PATHS, auditAira, checkHygiene, readCatalog, readLutModels, renderMarkdown,
} from './audit_aira_contracts.mjs';

const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2), 'utf8');
};

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'abd-aira-'));
  const contractsDir = path.join(root, 'contracts');
  const modelsDir = path.join(root, 'models');
  const modulesDir = path.join(root, 'modules');
  write(path.join(contractsDir, 'roland_aira_submodules.json'), {
    functions: [
      { id: 'filter_24db', name: '01. Ladder Low-Pass Filter (-24dB/Oct)', blockType: 'SpectrumFilter', controls: [{ name: 'Cutoff Frequency' }] },
      { id: 'formant_filter', name: '05. Formant Vocal Filter', blockType: 'SpectrumFilter', controls: [{ name: 'Vowel Morph' }] },
      { id: 'fuzz_germanium', name: '11. Germanium Transistor Fuzz', blockType: 'WaveShaper', controls: [] },
    ],
  });
  write(path.join(contractsDir, 'roland_aira_bitrazer.json'), {
    displayName: 'Roland AIRA Bitrazer Modular (SysEx)',
    midiIdentification: { modelIdHex: '15' },
    functions: [{ id: 'bitcrush_main', name: 'Bit & Sample Rate Crusher', blockType: 'WaveShaper', controls: [{ name: 'Sample Rate (GRF 1)' }] }],
  });
  write(path.join(modelsDir, 'lut_roland_aira_bitrazer_filter.json'), { hardwareName: 'Roland AIRA Bitrazer' });
  write(path.join(modulesDir, 'bitrazer_vcf.module.json'), {
    id: 'bitrazer_vcf',
    metadata: { name: 'ABD Bitrazer VCF', family: 'filter', tags: ['filter', 'lut'] },
    params: { cutoff: { label: 'Cutoff' } },
  });
  return { root, contractsDir, modelsDir, modulesDir, outFile: path.join(root, 'docs', 'cobertura.md') };
}

const fixture = makeFixture();
const report = auditAira(fixture);
const row = (id) => report.rows.find((candidate) => candidate.id === id);

test('el catalogo sintetico detecta modulo, familia y parametros', () => {
  const catalog = readCatalog(fixture.modulesDir);
  assert.equal(catalog.size, 1);
  assert.equal(catalog.get('bitrazer_vcf').family, 'filter');
  assert.equal(catalog.get('bitrazer_vcf').params, 1);
  assert.equal(readCatalog(path.join(fixture.root, 'nope')).size, 0);
  assert.deepEqual(readLutModels(path.join(fixture.root, 'nope')), []);
});

test('el cruce clasifica cubierto, medicion y dsp con su moduleId', () => {
  assert.equal(report.rows.length, AIRA_MAP.length);
  assert.equal(report.rows.length, 31);
  assert.equal(report.summary.inContract, 3);
  assert.equal(report.units.length, 1);

  assert.equal(row('filter_24db').status, 'cubierto');
  assert.deepEqual(row('filter_24db').moduleIds, ['bitrazer_vcf']);
  assert.equal(row('filter_24db').lut, 'lut_roland_aira_bitrazer_filter');
  assert.equal(row('filter_24db').blockType, 'SpectrumFilter');

  assert.equal(row('formant_filter').status, 'medicion');
  assert.deepEqual(row('formant_filter').moduleIds, []);

  assert.equal(row('fuzz_germanium').status, 'dsp');
  assert.equal(row('custom_waveshaper').status, 'dsp');
  assert.match(row('custom_waveshaper').note, /moduleId ausente del catalogo: wavefolder/);
});

test('las unidades sin todos sus modulos bajan a dsp', () => {
  assert.deepEqual(report.units.map((unit) => unit.slug), ['bitrazer']);
  assert.equal(report.units[0].status, 'dsp');
  assert.equal(report.units[0].modelIdHex, '15');
  assert.deepEqual(report.units[0].missing, ['bitcrusher']);
});

test('el informe incluye las tablas, los 31 ids y la hoja de ruta', () => {
  const markdown = renderMarkdown(report);
  for (const entry of AIRA_MAP) assert.ok(markdown.includes(entry[0]), `falta ${entry[0]}`);
  assert.match(markdown, /## Los 31 submodulos/);
  assert.match(markdown, /## Las 4 unidades hardware/);
  assert.match(markdown, /## Hoja de ruta ejecutable/);
  assert.match(markdown, /### AIRA-2 Medicion con abdaudiolab/);
  assert.match(markdown, /\| 01 \| Ladder Low-Pass Filter/);
  const tableRows = markdown.split('\n').filter((line) => AIRA_MAP.some((entry) => line.includes('| ' + entry[0] + ' |')));
  assert.equal(tableRows.length, 31);
});

test('checkHygiene detecta BOM, CRLF, emoji y espacios finales', () => {
  assert.deepEqual(checkHygiene('# ok\n\n| a |\n'), []);
  assert.deepEqual(checkHygiene('\ufeff# ok\n'), ['BOM']);
  assert.deepEqual(checkHygiene('# ok\r\n'), ['CRLF']);
  assert.deepEqual(checkHygiene('# ok \n'), ['espacios finales']);
  assert.deepEqual(checkHygiene('# ok\n'), []);
  assert.notDeepEqual(checkHygiene('# ok'), []);
});

const hasContracts = fs.existsSync(path.join(DEFAULT_PATHS.contractsDir, 'roland_aira_submodules.json'));

test('el informe real cruza los 31 submodulos y las 4 unidades', { skip: !hasContracts && 'sin ABDShared/Contracts' }, () => {
  const real = auditAira();
  assert.equal(real.rows.length, 31);
  assert.equal(real.summary.inContract, 31);
  assert.equal(real.units.length, 4);
  assert.ok(real.summary.catalog > 100);
  const ids = new Set(real.rows.flatMap((item) => item.moduleIds));
  for (const id of ids) assert.ok(readCatalog().has(id), `moduleId inexistente: ${id}`);
  assert.equal(real.rows.find((item) => item.id === 'filter_24db').lut, 'lut_roland_aira_bitrazer_filter');
  assert.equal(real.summary.byStatus.cubierto + real.summary.byStatus.listo + real.summary.pending, 31);
});

const hasDoc = fs.existsSync(DEFAULT_PATHS.outFile);
test('el documento generado esta actualizado y pasa la higiene', { skip: !hasContracts || !hasDoc ? 'sin contratos o documento' : false }, () => {
  const expected = renderMarkdown(auditAira());
  const current = fs.readFileSync(DEFAULT_PATHS.outFile, 'utf8');
  assert.deepEqual(checkHygiene(current), []);
  assert.equal(current, expected);
  assert.ok(current.split('\n').length > 60);
});

test.after(() => fs.rmSync(fixture.root, { recursive: true, force: true }));
