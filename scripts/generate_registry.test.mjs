import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { FAMILIES, PORT_DIRECTIONS, PORT_TYPES, PROFILES, SKINS, TELEMETRY_KINDS } from './lib/specRules.mjs';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';
import { REPO_ROOT, SPEC_DIR, CPP_OUTPUT, TS_OUTPUT, loadSpecs, buildOutputs, validateSpecs } from './generate_registry.mjs';

const FOUNDERS = [
  'adsr', 'ahd_delayed', 'allpass_cv', 'allpass_section', 'ana_kick', 'analog_overdrive', 'attenuverter', 'audio_in', 'audio_in_8', 'audio_out', 'audio_out_8', 'auto_pan',
  'bandpass', 'bbd_delay_mn3207', 'bernoulli_gate', 'bitcrusher', 'bitrazer_vcf', 'blank_panel', 'bonk', 'braids_macro', 'brds_blown', 'brds_bowed', 'brds_csaw', 'brds_feedbackfm', 'brds_fluted', 'brds_fm', 'brds_plucked',
  'brds_saw', 'brds_sawswarm', 'brds_struckbell', 'brds_vosim', 'brds_vowel', 'brds_wavetables', 'burst_gate', 'buttercoef3', 'cabinet_dist', 'chaos_lfo', 'chord_gen', 'chorus', 'chorus_d', 'clds',
  'clock_divider', 'clock_multiplier', 'clock_sync', 'combulator', 'comparator_logic', 'complex_mod', 'const_cv', 'convolution', 'crossfader', 'cv_accumulator', 'cv_meter',
  'cv_scenes', 'cv_wrap', 'cz_env8', 'decim_delay', 'delta', 'demux_8', 'drift_hub', 'drj_glide_fast', 'drj_multi_lfo', 'drj_sin_ph_b', 'drum_synth', 'dual_multi_wave',
  'dual_scope', 'ducking_delay', 'dwgs_osc', 'edrum_kick', 'enhancer', 'env_4l4t', 'env_ad', 'env_ahd', 'env_analog', 'env_follower',
  'env_line2', 'euclidean_seq', 'expr_audio', 'fair_comp', 'fft_analyzer', 'fft_complex', 'fft_filter', 'filter_bank', 'flanger', 'freq_shifter', 'gate_and', 'gate_decoder', 'gate_delay',
  'gate_or', 'gate_xor', 'graphic_eq', 'hd_env', 'highpass', 'hilbert', 'ifft_complex', 'impulse', 'juno_vcf', 'karplus_string', 'keyb_split', 'leaky_integrator',
  'lfo', 'lfo_analog', 'lfo_sine', 'lfsr_burst', 'lfsr_seq', 'loop_env', 'low_pass_gate', 'macro_osc', 'master_limiter', 'math_ops',
  'matrix_mixer_4x4', 'mi_beads', 'mi_blades', 'mi_edges', 'mi_elements', 'mi_frames', 'mi_grids', 'mi_marbles', 'mi_peaks', 'mi_plaits', 'mi_ripples', 'mi_stages', 'mi_streams', 'mi_tides', 'mi_warps', 'midas_eq', 'midi_cv', 'midi_monitor',
  'midi_out', 'minmg_vco', 'mixer', 'mixer_8', 'mod_seq_16', 'morph_osc_3340', 'ms2000_ensemble', 'ms20_vcf', 'mseg', 'multi_tap_delay', 'multiladder',
  'multimode_svf', 'mux8', 'mux_4', 'nimbus_granular', 'noise_gate', 'noise_gauss', 'noise_sh', 'notch_filter', 'note_detect', 'note_to_hz',
  'octave_switch', 'pan_cv', 'para_eq', 'partial_gen', 'pattern_freeze', 'pattern_gen', 'peak_hold', 'phaser4', 'phasor', 'physical_bar',
  'ping_pong_delay', 'pink_noise', 'pitch_shifter', 'pm_sine', 'polarizer', 'pole_zero', 'pole_zero_c', 'poly_merge', 'poly_split', 'poly_spread', 'poly_sum', 'ppq2resolution',
  'precision_adder', 'pulse_stretch', 'pulse_timer', 'quad_sine', 'quad_vca', 'quantizer', 'rand_cv', 'rectifier', 'resonator', 'reverb_fdn', 'rfft', 'rifft',
  'ring_mod', 'rngs_chorus', 'rngs_ensemble', 'rngs_reverb', 'rotary_speaker', 'sample_and_hold', 'sample_player', 'schmitt_trigger', 'seq_switch_1_4', 'seq_switch_4_1', 'shimmer_delay', 'signal_conv',
  'sine_harmonics', 'slew_glide', 'slew_limiter', 'solina_ensemble', 'spectral_delay', 'step_counter', 'step_seq_16', 'stereo_lp', 'stereo_vol', 'stereo_width',
  'stomp_drive', 'sub_octave', 'supersaw', 'supersquare', 'svf_moffatt_12db', 'sync_saw', 'sync_square', 'tape_delay', 'tb303_vcf', 'tiar_fold', 'tiar_lphp1', 'tiar_selfpm',
  'toggle_ff', 'tri_vco', 'triggered_buffer', 'tuner', 'turing_seq', 'user_sampler', 'vca', 'vcf', 'vco', 'vocal_filter',
  'vocoder', 'vox_osc', 'vu_scope', 'wave_shaper', 'wavefolder', 'wavetable_osc', 'window_shape', 'xy_pad',
];
const SPECS = loadSpecs();
const SCHEMA = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'specs', 'schema', 'module.schema.json'), 'utf8'));

const clone = (id) => structuredClone(SPECS.find((spec) => spec.id === id));
const errorsOf = (spec) => validateModuleSpec(spec).join('\n');
const cli = (args) => spawnSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'generate_registry.mjs'), ...args], { encoding: 'utf8' });

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

test('los 216 manifiestos del catalogo validan sin errores', () => {
  assert.deepEqual(SPECS.map((spec) => spec.id).sort(), FOUNDERS);
  assert.deepEqual(validateSpecs(SPECS), []);
  for (const spec of SPECS) assert.deepEqual(validateModuleSpec(spec), [], spec.id);
});

test('rechaza min mayor o igual que max', () => {
  const spec = clone('vco');
  spec.params.coarse.min = 24;
  assert.match(errorsOf(spec), /params\.coarse: min \(24\) debe ser menor que max \(24\)/);
});

test('rechaza un default fuera de rango', () => {
  const spec = clone('vco');
  spec.params.coarse.default = 99;
  assert.match(errorsOf(spec), /params\.coarse\.default: 99 queda fuera de \[-24, 24\]/);
});

test('rechaza un id de puerto duplicado', () => {
  const spec = clone('vco');
  spec.ports.push({ ...spec.ports[0] });
  assert.match(errorsOf(spec), /id de puerto duplicado: v_oct/);
});

test('rechaza visual_thru sin bypassBridge o con puertos inexistentes', () => {
  const missing = clone('vu_scope');
  delete missing.export.bypassBridge;
  assert.match(errorsOf(missing), /export\.bypassBridge: es obligatorio con el perfil visual_thru/);

  const ghost = clone('vu_scope');
  ghost.export.bypassBridge = { fromIn: 'nope', toOut: 'ghost' };
  assert.match(errorsOf(ghost), /export\.bypassBridge\.fromIn: no existe el puerto "nope"/);
  assert.match(errorsOf(ghost), /export\.bypassBridge\.toOut: no existe el puerto "ghost"/);

  const reversed = clone('vu_scope');
  reversed.export.bypassBridge = { fromIn: 'thru', toOut: 'in' };
  assert.match(errorsOf(reversed), /export\.bypassBridge\.fromIn: el puerto "thru" no es una entrada/);
});

test('rechaza un bloque ui fuera de la rejilla de 5 px', () => {
  const spec = clone('vco');
  spec.ui = {
    layout: { gridSnap: 5, containers: [{ id: 'main', label: 'VCO', pos: { x: 7, y: 10 }, size: { w: 140, h: 370 } }] },
    controls: [{ id: 'knob_coarse', bind: 'coarse', pos: { x: 40, y: 35 }, presentation: { container: 'main', component: 'knob' } }],
  };
  assert.match(errorsOf(spec), /ui\.layout\.containers\[0\]\.pos\.x: 7 no es un entero no negativo multiplo de 5 px/);
  spec.ui.layout.containers[0].pos.x = 5;
  assert.deepEqual(validateModuleSpec(spec), []);
});

test('el esquema y las constantes del validador declaran los mismos valores', () => {
  assert.deepEqual(SCHEMA.definitions.metadata.properties.family.enum, FAMILIES);
  assert.deepEqual(SCHEMA.definitions.skin.enum, SKINS);
  assert.deepEqual(SCHEMA.definitions.export.properties.profile.enum, PROFILES);
  assert.deepEqual(SCHEMA.definitions.port.properties.direction.enum, PORT_DIRECTIONS);
  assert.deepEqual(SCHEMA.definitions.port.properties.type.enum, PORT_TYPES);
  assert.deepEqual(SCHEMA.definitions.telemetry.properties.kind.enum, TELEMETRY_KINDS);
});

test('el validador exige todas las claves obligatorias del esquema', () => {
  const cases = [
    ['raiz', 'vco', (spec) => spec, SCHEMA.required],
    ['metadata', 'vco', (spec) => spec.metadata, SCHEMA.definitions.metadata.required],
    ['param', 'vco', (spec) => spec.params.waveform, ['label', 'min', 'max', 'default']],
    ['port', 'vco', (spec) => spec.ports[0], SCHEMA.definitions.port.required],
    ['telemetry', 'vu_scope', (spec) => spec.telemetry[0], SCHEMA.definitions.telemetry.required],
    ['export', 'vco', (spec) => spec.export, SCHEMA.definitions.export.required],
  ];
  for (const [label, id, pick, keys] of cases) {
    for (const key of keys) {
      const spec = clone(id);
      delete pick(spec)[key];
      assert.ok(errorsOf(spec).includes(key), `${label}.${key} deberia ser obligatorio`);
    }
  }
});

test('la generacion es determinista, LF y sin BOM', () => {
  const first = buildOutputs(SPECS);
  const second = buildOutputs(SPECS);
  for (const [index, output] of first.entries()) {
    assert.equal(output.file, second[index].file);
    assert.equal(output.content, second[index].content);
    assert.ok(output.content.endsWith('\n'), `${output.file}: falta el salto final`);
    assert.ok(!output.content.includes('\r'), `${output.file}: contiene CR`);
    assert.ok(!output.content.startsWith('\uFEFF'), `${output.file}: contiene BOM`);
  }
  assert.ok(first[0].content.includes('namespace abd::axmod::spec'));
  assert.ok(first[1].content.includes('export const MODULE_CATALOG'));
});

test('ningun script alcanza 200 lineas ni usa CRLF', () => {
  const files = walk(path.join(REPO_ROOT, 'scripts')).filter((file) => file.endsWith('.mjs') || file.endsWith('.ts'));
  assert.ok(files.length >= 4);
  for (const file of files) {
    const bytes = fs.readFileSync(file);
    const text = bytes.toString('utf8');
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `${file}: ${lines} lineas`);
    assert.ok(!text.includes('\r'), `${file}: contiene CRLF`);
    assert.notEqual(bytes[0], 0xef, `${file}: empieza con BOM`);
  }
});

test('--check pasa en limpio sobre el repositorio', () => {
  const result = cli(['--check']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /registry al dia/);
});

test('--check falla con codigo distinto de 0 si los generados estan desfasados', (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'abdmod-registry-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.cpSync(path.join(REPO_ROOT, SPEC_DIR), path.join(root, SPEC_DIR), { recursive: true });

  const generated = cli(['--root', root]);
  assert.equal(generated.status, 0, generated.stderr);
  const target = path.join(root, CPP_OUTPUT);
  assert.ok(fs.existsSync(target), 'no se genero el header C++');
  assert.ok(fs.existsSync(path.join(root, TS_OUTPUT)), 'no se genero el catalogo TS');

  fs.appendFileSync(target, '// desfase\n');
  const stale = cli(['--check', '--root', root]);
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /registry desactualizado/);
  assert.match(stale.stderr, /ModuleSpecs\.gen\.h/);

  fs.writeFileSync(target, buildOutputs(loadSpecs(root))[0].content, 'utf8');
  assert.equal(cli(['--check', '--root', root]).status, 0);
});
