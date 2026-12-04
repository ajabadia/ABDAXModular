import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseAxoMetadata, parseAxpXml } from '../WebUI/src/io/axpImporter.mjs';
import { exportPatchText, serializeAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const PACK_DIR = path.resolve('KsolotiLib/abdsynths');
const EXPECTED = ['juno_vcf', 'tb303_vcf', 'ms20_vcf', 'wavefolder', 'analog_overdrive', 'svf_moffatt_12db', 'low_pass_gate', 'noise_gate', 'cabinet_dist', 'ducking_delay', 'env_4l4t', 'master_limiter', 'decim_delay', 'enhancer', 'combulator', 'vox_osc', 'cz_env8', 'mod_seq_16'];
const HEADERS = {
  noise_gate: 'DspNoiseGate.h',
  cabinet_dist: 'DspMS2000VoiceDistortion.h',
  ducking_delay: 'DspDuckingDelay.h',
  env_4l4t: 'DspNeuronEnvelope.h',
  master_limiter: 'MasterSafetyLimiter.h',
  decim_delay: 'DspDecimDelay.h',
  enhancer: 'DspEnhancer.h',
  combulator: 'DspCombulator.h',
};

test('los 18 objetos abdsynths/*.axo existen y parsean con parseAxoMetadata', () => {
  for (const id of EXPECTED) {
    const file = path.join(PACK_DIR, `${id}.axo`);
    assert.ok(fs.existsSync(file), `Falta ${file}`);
    const xml = fs.readFileSync(file, 'utf8');
    const meta = parseAxoMetadata(xml);
    assert.equal(meta?.id, id);
    assert.ok(meta.inlets.length >= 1, `${id} sin inlets`);
    assert.ok(meta.outlets.length >= 1, `${id} sin outlets`);
    assert.ok(meta.params.length >= 2, `${id} sin params`);
    assert.ok(xml.includes('BUFSIZE') && xml.includes('134217728.0f'), `${id} sin wrapper Q27/BUFSIZE`);
    if (HEADERS[id]) {
      assert.ok(xml.includes(`./dsp_core/${HEADERS[id]}`), `${id} sin include ${HEADERS[id]}`);
      assert.ok(fs.existsSync(path.join(PACK_DIR, 'dsp_core', HEADERS[id])), `${id} sin copia ${HEADERS[id]}`);
    }
  }
});

test('exportPatchText alterna entre perfil stock y Pack ABD Custom', () => {
  const catalog = new Map();
  for (const id of ['vco', 'juno_vcf', 'audio_out']) {
    catalog.set(id, JSON.parse(fs.readFileSync(path.resolve(`specs/modules/${id}.module.json`), 'utf8')));
  }
  const patch = serializeAbdmod({
    metadata: { name: 'Juno Custom Test' },
    modules: [
      { instanceId: 'vco1', moduleId: 'vco', params: { coarse: 0 } },
      { instanceId: 'vcf1', moduleId: 'juno_vcf', params: { cutoff: 0.5, resonance: 0.4, drive: 0.2, mode: 0 } },
      { instanceId: 'out1', moduleId: 'audio_out', params: {} },
    ],
    cables: [
      { id: 'c1', from: { instance: 'vco1', port: 'out' }, to: { instance: 'vcf1', port: 'in' } },
      { id: 'c2', from: { instance: 'vcf1', port: 'out' }, to: { instance: 'out1', port: 'in_l' } },
    ],
  });

  const stockRes = exportPatchText({ patch, catalog, format: 'axp', axpProfile: 'stock' });
  assert.equal(stockRes.ok, false);
  assert.ok(!stockRes.text.includes('abdsynths/juno_vcf'));

  const customRes = exportPatchText({ patch, catalog, format: 'axp', axpProfile: 'abd_custom' });
  assert.equal(customRes.ok, true);
  assert.ok(customRes.text.includes('type="abdsynths/juno_vcf"'));
  assert.ok(customRes.text.includes('obj="vcf1"'));
});

test('un patch con decim_delay, enhancer y combulator exporta .axp parseable con objetos abdsynths/*.axo', () => {
  const catalog = new Map();
  for (const id of ['vco', 'decim_delay', 'enhancer', 'combulator', 'audio_out']) {
    catalog.set(id, JSON.parse(fs.readFileSync(path.resolve(`specs/modules/${id}.module.json`), 'utf8')));
  }
  const patch = serializeAbdmod({
    metadata: { name: 'Custom Pack Export' },
    modules: [
      { instanceId: 'osc', moduleId: 'vco', params: { coarse: 0 } },
      { instanceId: 'dec', moduleId: 'decim_delay', params: { mix: 0.4, time: 0.3 } },
      { instanceId: 'enh', moduleId: 'enhancer', params: { out_gain: 0.6, spread: 0.3 } },
      { instanceId: 'comb', moduleId: 'combulator', params: { mix: 0.5, feedback: 0.4 } },
      { instanceId: 'out', moduleId: 'audio_out', params: {} },
    ],
    cables: [
      { id: 'c1', from: { instance: 'osc', port: 'out' }, to: { instance: 'dec', port: 'in_l' } },
      { id: 'c2', from: { instance: 'dec', port: 'out_l' }, to: { instance: 'enh', port: 'in_l' } },
      { id: 'c3', from: { instance: 'enh', port: 'out_l' }, to: { instance: 'comb', port: 'in_l' } },
      { id: 'c4', from: { instance: 'comb', port: 'out_l' }, to: { instance: 'out', port: 'in_l' } },
    ],
  });
  const exported = exportPatchText({ patch, catalog, format: 'axp', axpProfile: 'abd_custom' });
  assert.equal(exported.ok, true, exported.error);
  const parsed = parseAxpXml(exported.text);
  const types = parsed.objects.map((object) => object.type);
  for (const id of ['decim_delay', 'enhancer', 'combulator']) {
    const object = `abdsynths/${id}`;
    assert.ok(types.includes(object), `falta ${object} en el .axp`);
    assert.ok(fs.existsSync(path.join(PACK_DIR, `${id}.axo`)), `falta ${id}.axo`);
    assert.ok(parsed.objects.some((o) => o.type === object && o.name), `${id} sin instancia`);
  }
  assert.ok(parsed.nets.length >= 3, 'faltan conexiones en el .axp');
});

test('huella SDRAM del pack custom: buffers declarados suman menos de 8 MB', () => {
  const prepare = fs.readFileSync(path.join(PACK_DIR, 'dsp_core', 'DspDecimDelay.h'), 'utf8');
  const ducking = fs.readFileSync(path.join(PACK_DIR, 'dsp_core', 'DspDuckingDelay.h'), 'utf8');
  const comb = fs.readFileSync(path.join(PACK_DIR, 'dsp_core', 'DspCombulator.h'), 'utf8');
  assert.match(prepare, /sampleRate_ \* 4\.6\) \+ 1024/);
  assert.match(ducking, /kMaxDelaySamples = 65536/);
  assert.match(comb, /sampleRate \* 0\.055\)\) \+ 64/);

  const at48k = 48000;
  const floats = {
    decim_delay: 2 * (at48k * 4.6 + 1024),
    ducking_delay: 2 * 65536,
    combulator: 2 * Math.max(5000, Math.ceil(at48k * 0.055) + 64),
  };
  const bytes = Object.fromEntries(Object.entries(floats).map(([id, n]) => [id, n * 4]));
  const total = Object.values(bytes).reduce((sum, n) => sum + n, 0);
  assert.ok(total < 8 * 1024 * 1024, `SDRAM del pack: ${total} bytes`);
  assert.ok(bytes.decim_delay + bytes.combulator < 2 * 1024 * 1024, 'decim_delay + combulator exceden 2 MB');
});

test('generate_axo_pack.mjs --check confirma sincronizacion SSOT con .module.json y ABDShared', () => {
  const out = execFileSync(process.execPath, ['scripts/generate_axo_pack.mjs', '--check'], { encoding: 'utf8' });
  assert.match(out, /axo pack al dia/);
});
