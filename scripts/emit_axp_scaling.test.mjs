// Semantica fisica de los parametros del .axp: contrasta lo emitido con las
// conversiones de la propia GUI de Ksoloti 1.1.0 (axoloti.realunits.*).
import fs from 'node:fs';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { resolveExport } from '../WebUI/src/io/resolveExport.mjs';
import { emitAxp } from '../WebUI/src/io/emitAxp.mjs';

const catalog = new Map();
for (const file of fs.readdirSync('specs/modules')) {
  if (!file.endsWith('.module.json')) continue;
  const spec = JSON.parse(fs.readFileSync(`specs/modules/${file}`, 'utf8'));
  catalog.set(spec.id, spec);
}

// Parametros que el .axp acaba escribiendo, con su etiqueta y su valor.
const paramsOf = (id, overrides = {}) => {
  const spec = catalog.get(id);
  const params = Object.fromEntries(Object.entries(spec.params ?? {})
    .map(([key, def]) => [key, key in overrides ? overrides[key] : def.default]));
  const graph = resolveExport({ catalog, patch: { rack: { modules: [{ instanceId: 'm', moduleId: id, params }] }, cables: [] } });
  const xml = emitAxp(graph, []);
  return new Map([...xml.matchAll(/<([a-z0-9.]+) name="([^"]+)" value="([^"]+)"\/>/g)]
    .map(([, tag, name, value]) => [name, { tag, value: Number(value) }]));
};

test('emitAxp: freq de pm_sine cae en la frecuencia que mide Ksoloti', () => {
  // axoloti.realunits.FreqHz: Hz = 24000 * valor / 64, o sea 128 unidades por ciclo
  // y muestra; el manifiesto da el ciclo por muestra (0..0.5).
  const value = (freq) => paramsOf('pm_sine', { freq }).get('freq').value;
  const ksolotiHz = (v) => (24000 * v) / 64;
  for (const freq of [0.001, 0.01, 0.25, 0.5]) {
    const hz = ksolotiHz(value(freq));
    assert.ok(Math.abs(hz - freq * 48000) < 1, `freq ${freq}: Ksoloti leeria ${hz} Hz`);
  }
  assert.equal(paramsOf('pm_sine').get('freq').tag, 'frac32.u.map.freq');
});

test('emitAxp: gain de para_eq cae en la exponencial del objeto jho', () => {
  // jho_filter.h: exp = valor / 128 y a = 10^exp; el DSP usa 10^(gain * 0.5).
  const value = (gain) => paramsOf('para_eq', { gain }).get('gain').value;
  const axoA = (v) => 10 ** (v / 128);
  const dspA = (gain) => 10 ** (gain * 0.5);
  for (const gain of [-1, -0.5, 0, 0.5, 1]) {
    const ratio = axoA(value(gain)) / dspA(gain);
    assert.ok(Math.abs(ratio - 1) < 0.02, `gain ${gain}: Ksoloti da ${axoA(value(gain))} y el DSP ${dspA(gain)}`);
  }
});

test('emitAxp: pitch de los filtros viaja en semitonos, como lo lee Ksoloti', () => {
  // axoloti.realunits.PitchHz: Hz = 440 * 2^((valor - 5) / 12), o sea 1 unidad = 1 semitono.
  const value = (pitch) => paramsOf('bandpass', { pitch }).get('pitch').value;
  for (const semitones of [-24, -12, 0, 7, 24]) {
    const hz = 440 * 2 ** ((value(semitones) - 5) / 12);
    const expected = 440 * 2 ** ((semitones - 5) / 12);
    assert.ok(Math.abs(hz - expected) < 0.5, `pitch ${semitones}: Ksoloti leeria ${hz} Hz`);
  }
});
