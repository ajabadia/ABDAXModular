import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { emitPd } from '../WebUI/src/io/emitPd.mjs';
import { importPdToAbdmod } from '../WebUI/src/io/pdImporter.mjs';
import { PD_ALIASES, PD_UNREPRESENTABLE_IN } from '../WebUI/src/io/pdTables.mjs';

// Cada modulo con objeto Pure Data debe poder emitirse cableando todos sus puertos y volver del .pd.
// Es la guarda contra tablas a medias: un puerto que no vuelve delata un indice inventado.
const catalog = new Map(fs.readdirSync(path.resolve('specs/modules'))
  .filter((f) => f.endsWith('.module.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.resolve('specs/modules', f), 'utf8')))
  .map((spec) => [spec.id, spec]));
const withPd = [...catalog.values()].filter((spec) => spec?.export?.puredata?.object);
const objectOf = (spec) => spec.export.puredata.object.split(' ')[0];
const ownersOf = (obj) => withPd.filter((spec) => objectOf(spec) === obj).map((spec) => spec.id);
// Varios modulos comparten objeto Pd (`osc~`, `vcf~`...): el importador elige uno, no puede volver
// al original. Se prueban aparte, comprobando que los puertos devueltos son reales.
const ambiguous = withPd.filter((spec) => ownersOf(objectOf(spec)).length > 1 || (PD_ALIASES[objectOf(spec)] && PD_ALIASES[objectOf(spec)] !== spec.id));
const unique = withPd.filter((spec) => !ambiguous.includes(spec));

const graphFor = (spec) => {
  const ins = (spec.ports ?? []).filter((p) => p.direction === 'in' && !(PD_UNREPRESENTABLE_IN[spec.id] ?? []).includes(p.id));
  const outs = (spec.ports ?? []).filter((p) => p.direction === 'out');
  const base = { moduleId: spec.id, puredata: spec.export.puredata, ports: spec.ports, exportStatus: 'portable' };
  const modules = [{ ...base, instanceId: 'src_1', params: {} }];
  const cables = [];
  if (ins.length === 0 || outs.length === 0) return { modules, cables };
  outs.forEach((out, i) => {
    const dst = `dst_${i + 1}`;
    modules.push({ ...base, instanceId: dst, params: {} });
    cables.push({ id: `c${i}`, from: { instance: 'src_1', port: out.id }, to: { instance: dst, port: ins[i % ins.length].id } });
  });
  return { modules, cables };
};

const roundTrip = (spec) => {
  const graph = graphFor(spec);
  const warnings = [];
  const pd = emitPd(graph, warnings);
  const res = importPdToAbdmod(pd, catalog);
  const index = new Map(res.patch.rack.modules.map((mod, i) => [mod.instanceId, i]));
  return { graph, warnings, res, index };
};

const pairKey = (graph, cable) => `${graph.modules.findIndex((m) => m.instanceId === cable.from.instance)}.${cable.from.port}>${graph.modules.findIndex((m) => m.instanceId === cable.to.instance)}.${cable.to.port}`;

test('los modulos con objeto Pd exclusivo vuelven con sus mismos puertos', () => {
  const failures = [];
  for (const spec of unique) {
    const { graph, warnings, res, index } = roundTrip(spec);
    if (warnings.length > 0) { failures.push(`${spec.id}: emision ${warnings[0]}`); continue; }
    if (res.unsupportedObjects.length > 0) { failures.push(`${spec.id}: sin mapear ${res.unsupportedObjects[0].type}`); continue; }
    if (res.patch.rack.modules.length !== graph.modules.length) { failures.push(`${spec.id}: ${res.patch.rack.modules.length} modulos != ${graph.modules.length}`); continue; }
    if (res.patch.rack.modules[0].moduleId !== spec.id) { failures.push(`${spec.id}: vuelve como ${res.patch.rack.modules[0].moduleId}`); continue; }
    const got = res.patch.cables.map((c) => `${index.get(c.from.instance)}.${c.from.port}>${index.get(c.to.instance)}.${c.to.port}`).sort();
    const want = graph.cables.map((c) => pairKey(graph, c)).sort();
    if (got.join('|') !== want.join('|')) failures.push(`${spec.id}: ${got.join(',')} != ${want.join(',')}`);
  }
  assert.deepEqual(failures, []);
});

test('los modulos con objeto Pd compartido vuelven a un modulo con esos puertos', () => {
  const failures = [];
  for (const spec of ambiguous) {
    const { warnings, res, index } = roundTrip(spec);
    if (warnings.length > 0) { failures.push(`${spec.id}: emision ${warnings[0]}`); continue; }
    for (const cable of res.patch.cables) {
      const from = res.patch.rack.modules[index.get(cable.from.instance)];
      const to = res.patch.rack.modules[index.get(cable.to.instance)];
      const has = (mod, dir, port) => (catalog.get(mod.moduleId)?.ports ?? []).some((p) => p.direction === dir && p.id === port);
      if (!has(from, 'out', cable.from.port)) failures.push(`${spec.id}: ${from.moduleId} no tiene salida ${cable.from.port}`);
      if (!has(to, 'in', cable.to.port)) failures.push(`${spec.id}: ${to.moduleId} no tiene entrada ${cable.to.port}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('los objetos Pd compartidos son una lista conocida', () => {
  assert.deepEqual(ambiguous.map((spec) => spec.id).sort(), ['adsr', 'analog_overdrive', 'bbd_delay_mn3207', 'bitrazer_vcf', 'chorus', 'chorus_d', 'clock_sync', 'cz_env8', 'drift_hub', 'drj_multi_lfo', 'dwgs_osc', 'env_analog', 'juno_vcf', 'lfo', 'math_ops', 'minmg_vco', 'mod_seq_16', 'morph_osc_3340', 'ms20_vcf', 'multimode_svf', 'sample_player', 'spectral_delay', 'tb303_vcf', 'tiar_selfpm', 'user_sampler', 'vca', 'vcf', 'vco', 'vox_osc', 'wavetable_osc']);
});
