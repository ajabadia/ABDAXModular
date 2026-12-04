import { serializeAbdmod } from './patchSerializer.mjs';

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

const PD_ALIASES = {
  'osc~': 'vco', 'phasor~': 'vco', 'saw~': 'vco', 'square~': 'vco', 'bl.saw~': 'vco', 'bl.osc~': 'vco',
  lfo: 'lfo', 'else/lfo': 'lfo', 'vcf~': 'vcf', 'lop~': 'vcf', 'bp~': 'vcf', 'hip~': 'vcf', 'svf~': 'svf_moffatt_12db', 'bob~': 'vcf',
  'adsr~': 'adsr', 'else/adsr~': 'adsr', 'vline~': 'adsr', 'line~': 'adsr', '*~': 'vca', 'gain~': 'vca',
  '+~': 'mixer', 'mix~': 'mixer', 'dac~': 'audio_out', 'adc~': 'audio_in', notein: 'midi_cv', noteout: 'midi_out',
  'noise~': 'noise_sh', 'fold~': 'wavefolder', 'else/fold~': 'wavefolder', 'clip~': 'analog_overdrive', 'tanh~': 'analog_overdrive',
  'delay~': 'bbd_delay_mn3207', 'slew~': 'slew_glide', 'lag~': 'slew_glide', 'samphold~': 'sample_and_hold',
  mtof: 'signal_conv', ftom: 'signal_conv', 'mux~': 'mux_4',
  'supersaw~': 'supersaw', 'else/supersaw~': 'supersaw', 'else/vcf~': 'multimode_svf',
  'quad~': 'quad_sine', 'else/quad~': 'quad_sine', schmitt: 'schmitt_trigger', 'else/schmitt': 'schmitt_trigger',
  'syncsaw~': 'sync_saw', 'else/syncsaw~': 'sync_saw', 'plaits~': 'macro_osc', 'else/plaits~': 'macro_osc',
  kick: 'edrum_kick', 'else/kick': 'edrum_kick', 'pan~': 'pan_cv', 'else/pan~': 'pan_cv',
  'else/quantizer': 'quantizer', bangdiv: 'clock_divider', 'else/bangdiv': 'clock_divider',
  'xfade~': 'crossfader', 'else/xfade~': 'crossfader', sequencer: 'step_seq_16', 'else/sequencer': 'step_seq_16',
};

const PD_PORTS = {
  midi_cv: { in: [], out: ['v_oct', 'vel', 'gate'] },
  vco: { in: ['v_oct', 'fm'], out: ['out'] },
  vcf: { in: ['in', 'cutoff_cv', 'res_cv'], out: ['out'] },
  adsr: { in: ['gate'], out: ['env_out'] },
  vca: { in: ['in', 'cv'], out: ['out'] },
  mixer: { in: ['in_1', 'in_2', 'in_3', 'in_4'], out: ['out'] },
  lfo: { in: ['rate_cv'], out: ['out'] },
  audio_in: { in: [], out: ['out_l', 'out_r'] },
  audio_out: { in: ['in_l', 'in_r'], out: [] },
  supersaw: { in: ['pitch', 'detune_cv'], out: ['out'] },
  multimode_svf: { in: ['in', 'cutoff_cv', 'reso_cv'], out: ['out_lp', 'out_bp', 'out_hp'] },
  quad_sine: { in: ['pitch', 'fm'], out: ['out_0', 'out_90', 'out_180', 'out_270'] },
  schmitt_trigger: { in: ['in'], out: ['out'] },
  sync_saw: { in: ['pitch', 'sync'], out: ['out'] },
  macro_osc: { in: ['pitch_cv', 'sub_cv'], out: ['out'] },
  edrum_kick: { in: ['trigger', 'pitch_cv'], out: ['out'] },
  pan_cv: { in: ['in', 'cv'], out: ['left', 'right'] },
  ring_mod: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  phaser4: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  flanger: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  chorus: { in: ['in_l', 'in_r'], out: ['out_l', 'out_r'] },
  quantizer: { in: ['in', 'in2'], out: ['out'] },
  comparator_logic: { in: ['a', 'b', 'reset'], out: ['cmp', 'and_out', 'xor_out', 'q'] },
  clock_divider: { in: ['clock', 'reset'], out: ['div2', 'div4', 'div8'] },
  crossfader: { in: ['a', 'b', 'cv'], out: ['out'] },
  rectifier: { in: ['in'], out: ['out'] },
  step_seq_16: { in: ['clock', 'reset'], out: ['cv', 'gate'] },
  attenuverter: { in: ['in', 'in2'], out: ['out', 'out2'] },
  env_follower: { in: ['in'], out: ['out'] },
};

export { PD_ALIASES, PD_PORTS };

/** Objeto Pd que `importPdToAbdmod` vuelve a resolver al mismo modulo (alias primero). */
export function pdNameForModule(moduleId, pdObject) {
  for (const [pdName, id] of Object.entries(PD_ALIASES)) if (id === moduleId) return pdName;
  const name = String(pdObject ?? '').trim();
  return name || null;
}

/** Indice de inlet/outlet que deshace `resolvePdPort`; -1 si el puerto no existe. */
export function pdPortIndex(moduleId, dir, portId, ports = []) {
  const explicit = (PD_PORTS[moduleId]?.[dir] ?? []).indexOf(portId);
  if (explicit >= 0) return explicit;
  return ports.filter((port) => port.direction === dir).findIndex((port) => port.id === portId);
}

export function verifyPdTables(catalogSpecs) {
  const errors = [];
  const byId = new Map(asCatalog(catalogSpecs).map((s) => [s.id, s]));
  for (const [pdName, moduleId] of Object.entries(PD_ALIASES)) {
    if (!byId.has(moduleId)) errors.push(`alias ${pdName}: modulo inexistente ${moduleId}`);
  }
  for (const [moduleId, ports] of Object.entries(PD_PORTS)) {
    const spec = byId.get(moduleId);
    if (!spec) {
      errors.push(`PD_PORTS: modulo inexistente ${moduleId}`);
      continue;
    }
    for (const dir of ['in', 'out']) {
      for (const portId of ports[dir]) {
        const port = (spec.ports ?? []).find((p) => p.id === portId && p.direction === dir);
        if (!port) errors.push(`PD_PORTS ${moduleId}: puerto ${dir} inexistente ${portId}`);
      }
    }
  }
  return errors;
}

export function parsePdText(pdText) {
  const statements = String(pdText ?? '').replace(/\r\n/g, '\n').split(/;\s*(?:\n|$)/);
  const objects = [];
  const connects = [];
  const comments = [];
  let depth = 0;

  for (const raw of statements) {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    const tok = line.split(' ');
    if (tok[0] === '#N' && tok[1] === 'canvas') { depth++; continue; }
    if (tok[0] === '#X' && tok[1] === 'restore') { depth = Math.max(0, depth - 1); continue; }
    if (depth > 1) continue;
    if (tok[0] === '#X' && tok[1] === 'obj' && tok.length >= 5) {
      objects.push({ index: objects.length, x: Number(tok[2]) || 0, y: Number(tok[3]) || 0, type: tok[4], args: tok.slice(5) });
    } else if (tok[0] === '#X' && tok[1] === 'connect' && tok.length >= 6) {
      connects.push({ srcObj: Number(tok[2]), srcOut: Number(tok[3]), dstObj: Number(tok[4]), dstIn: Number(tok[5]) });
    } else if (tok[0] === '#X' && tok[1] === 'text' && tok.length >= 5) {
      comments.push(tok.slice(4).join(' '));
    }
  }
  return { objects, connects, notes: comments.join('\n').trim() };
}

const resolvePdPort = (entry, dir, idx) => {
  const explicit = PD_PORTS[entry.spec.id]?.[dir]?.[idx];
  if (explicit) return explicit;
  const list = (entry.spec.ports ?? []).filter((p) => p.direction === dir);
  return list[idx]?.id;
};

export function importPdToAbdmod(pdText, catalogSpecs) {
  const parsed = parsePdText(pdText);
  const specs = asCatalog(catalogSpecs);
  const byId = new Map(specs.map((s) => [s.id, s]));
  const byPdObj = new Map();
  for (const s of specs) {
    const pdName = s?.export?.puredata?.object?.split(' ')[0];
    if (pdName && !byPdObj.has(pdName)) byPdObj.set(pdName, s);
  }

  const byPdIdx = new Map();
  const used = new Set();
  const modules = [];
  const unsupportedObjects = [];
  const warnings = [];

  for (const obj of parsed.objects) {
    const spec = byId.get(PD_ALIASES[obj.type]) || byPdObj.get(obj.type);
    if (!spec) {
      unsupportedObjects.push({ name: obj.type, type: obj.type });
      warnings.push(`objeto Pd no soportado: ${obj.type}`);
      continue;
    }
    let n = 1;
    let instanceId = `${spec.id}_${n}`;
    while (used.has(instanceId)) { n++; instanceId = `${spec.id}_${n}`; }
    used.add(instanceId);
    byPdIdx.set(obj.index, { instanceId, spec, obj });
    modules.push({
      instanceId,
      moduleId: spec.id,
      row: Math.max(0, Math.floor(obj.y / 90)),
      hpPos: Math.max(0, Math.round(obj.x / 24)),
      params: {},
    });
  }

  const cables = [];
  for (const conn of parsed.connects) {
    const source = byPdIdx.get(conn.srcObj);
    const target = byPdIdx.get(conn.dstObj);
    if (!source || !target) continue;
    const fromPort = resolvePdPort(source, 'out', conn.srcOut);
    const toPort = resolvePdPort(target, 'in', conn.dstIn);
    if (!fromPort || !toPort) {
      warnings.push(`cable Pd sin puerto equivalente: ${source.obj.type}[${conn.srcOut}] -> ${target.obj.type}[${conn.dstIn}]`);
      continue;
    }
    cables.push({
      id: `c${String(cables.length + 1).padStart(2, '0')}`,
      from: { instance: source.instanceId, port: fromPort },
      to: { instance: target.instanceId, port: toPort },
    });
  }

  const patch = serializeAbdmod({
    metadata: { name: 'Imported Pure Data Patch', notes: parsed.notes },
    engine: { polyphonyVoices: 1 },
    modules,
    cables,
  });
  return { patch, mappedCount: modules.length, unsupportedObjects, warnings, parsed };
}
