import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SHARED = path.resolve(ROOT, '..', 'ABDShared', 'Components');
const DOC = path.join(ROOT, 'docs', 'fase2-superficies-midi.md');

const SURFACES = {
  pads: 'Pads/MpcPadModal.js',
  padMatrix: 'Controls/MpcPadMatrix.js',
  arp: 'Arpeggiator/GrooveArpeggiatorModal.js',
  arpContract: 'Arpeggiator/grooveArpeggiatorContract.js',
  deck: 'PerformanceDeck/performanceDeck.js',
  deckStore: 'PerformanceDeck/performanceMapStore.js',
  deckCodec: 'PerformanceDeck/performanceMapCodec.js',
  piano: 'PianoRoll/pianoRollModal.js',
  pianoContract: 'PianoRoll/pianoRollContract.js',
  chord: 'ChordMemory/index.js',
  chordModal: 'ChordMemory/ChordModal.js',
  chordContract: 'ChordMemory/chordModalContract.js',
};

const EXPORTS = {
  pads: ['MpcPadModal'],
  padMatrix: ['MpcPadMatrix', 'DEFAULT_DRUM_KIT'],
  arp: ['GrooveArpeggiatorModal'],
  arpContract: ['ARP_MOTIFS', 'ARP_RATES', 'ARP_PATTERNS', 'DEFAULT_ARP_STATE', 'createDefaultArpSteps'],
  deck: ['PerformanceDeck'],
  deckStore: ['PERF_MACRO_COUNT', 'buildDefaultPerformanceMap', 'assignMacroSlot', 'assignXyAxis', 'applyTargetCurve'],
  deckCodec: ['PERF_MACRO_COUNT', 'serializePerformancePreset', 'deserializePerformancePreset'],
  piano: ['PianoRollModal'],
  pianoContract: ['GRID_DIVISIONS', 'DEFAULT_AUTOMATION_TARGETS', 'serializeSequence', 'parseSequence', 'transposeNotes'],
  chord: ['ChordModal', 'CHORD_ROOT_KEYS', 'CHORD_TYPES', 'DEFAULT_CHORD_STATE', 'createDefaultPolyMap'],
  chordModal: ['ChordModal'],
  chordContract: ['CHORD_ROOT_KEYS', 'CHORD_TYPES', 'DEFAULT_CHORD_STATE', 'createDefaultPolyMap'],
};

const HOOKS = {
  pads: ['onPadTrigger', 'onPadRelease', 'syncPart', 'setBpm', 'highlightNote'],
  arp: ['onParamChange', 'onStepChange', 'onPrintToSeq', 'syncPart', 'setActiveStep'],
  deck: ['onMacroChange', 'onControllerDepthChange', 'onParamChange', 'onMapChange', 'setSlotValue'],
  piano: ['recordNoteOn', 'recordNoteOff', 'getSequence', 'onPatternChange', 'onMotionPlayback'],
  chordModal: ['onParamChange', 'onPolyChange', 'onSendToHw', 'syncState'],
};

const read = (rel) => fs.readFileSync(path.join(SHARED, rel), 'utf8');
const declares = (src, name) => new RegExp(`export\\s+(?:class|const|let|function)\\s+${name}\\b`).test(src);
const reexports = (src, name) => new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`, 's').test(src);
const exportsSymbol = (src, name) => declares(src, name) || reexports(src, name);

test('existen las cinco superficies y sus contratos auxiliares', () => {
  for (const [key, rel] of Object.entries(SURFACES)) {
    assert.ok(fs.existsSync(path.join(SHARED, rel)), `${key}: falta ${rel}`);
  }
});

test('cada fichero exporta los simbolos esperados', () => {
  for (const [key, names] of Object.entries(EXPORTS)) {
    const src = read(SURFACES[key]);
    for (const name of names) {
      assert.ok(exportsSymbol(src, name), `${SURFACES[key]}: falta el export ${name}`);
    }
  }
});

test('los hooks de integracion siguen presentes', () => {
  for (const [key, names] of Object.entries(HOOKS)) {
    const src = read(SURFACES[key]);
    for (const name of names) {
      assert.ok(src.includes(name), `${SURFACES[key]}: falta el hook ${name}`);
    }
  }
});

test('el contrato mantiene 10 slots de deck y 16 macros documentadas', () => {
  assert.match(read(SURFACES.deckCodec), /PERF_MACRO_COUNT\s*=\s*10/);
  const doc = fs.readFileSync(DOC, 'utf8');
  assert.ok(doc.includes('macro_1') && doc.includes('macro_16'), 'el documento debe cubrir macro_1..macro_16');
  assert.ok(doc.includes('assignMacro') && doc.includes('setMacroValue') && doc.includes('onMacroValues'));
});

test('el contrato de acordes conserva 12 raices y 12 tipos', () => {
  const contract = read(SURFACES.chordContract);
  const roots = contract.match(/CHORD_ROOT_KEYS\s*=\s*\[([\s\S]*?)\]/);
  const types = contract.match(/CHORD_TYPES\s*=\s*\[([\s\S]*?)\n\];/);
  assert.ok(roots, 'CHORD_ROOT_KEYS no encontrado');
  assert.ok(types, 'CHORD_TYPES no encontrado');
  assert.equal((roots[1].match(/'[^']+'/g) ?? []).length, 12);
  assert.equal((types[1].match(/\{\s*id:/g) ?? []).length, 12);
});

test('el documento describe la cadena completa hasta el DSP', () => {
  const doc = fs.readFileSync(DOC, 'utf8');
  for (const token of [
    'MpcPadModal', 'GrooveArpeggiatorModal', 'PerformanceDeck', 'PianoRollModal', 'ChordModal',
    'audioController', 'BridgeNative', 'BridgeWasm', 'ModularSession', 'MidiCvModule',
    'assignMacro', 'setMacroValue', 'onMacroValues', 'syncGraph',
  ]) {
    assert.ok(doc.includes(token), `falta ${token} en el contrato`);
  }
});

test('higiene de los ficheros nuevos (LF, sin BOM, test < 200)', () => {
  const files = [DOC, fileURLToPath(import.meta.url)];
  for (const file of files) {
    const raw = fs.readFileSync(file, 'utf8');
    assert.ok(!raw.startsWith('\uFEFF'), `${file}: BOM inesperado`);
    assert.ok(!raw.includes('\r'), `${file}: se esperaba LF puro`);
  }
  const testLines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').replace(/\n$/, '').split('\n').length;
  assert.ok(testLines < 200, `test: ${testLines} lineas (maximo 199)`);
});
