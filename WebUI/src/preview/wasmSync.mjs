export const MODULE_ID_TO_ENUM = Object.freeze({
  adsr: 0,
  audio_in: 1,
  audio_out: 2,
  clock_sync: 3,
  lfo: 4,
  midi_cv: 5,
  mixer: 6,
  vca: 7,
  vcf: 8,
  vco: 9,
  vu_scope: 10,
});

export const PARAM_KEY_TO_ID = Object.freeze({
  adsr_attack: 1,
  adsr_decay: 2,
  adsr_release: 3,
  adsr_sustain: 4,
  audio_in_gain: 5,
  audio_in_monitor: 6,
  audio_out_level: 7,
  audio_out_limiter: 8,
  audio_out_pan: 9,
  clock_sync_bpm: 10,
  clock_sync_div: 11,
  clock_sync_sync_host: 12,
  lfo_bipolar: 13,
  lfo_phase: 14,
  lfo_rate: 15,
  lfo_waveform: 16,
  midi_cv_bend_range: 17,
  midi_cv_channel: 18,
  midi_cv_voices: 19,
  mixer_dc_coupling: 20,
  mixer_gain_1: 21,
  mixer_gain_2: 22,
  mixer_gain_3: 23,
  mixer_gain_4: 24,
  mixer_master: 25,
  vca_curve: 26,
  vca_cv_amount: 27,
  vca_gain: 28,
  vcf_cutoff: 29,
  vcf_cv_amount: 30,
  vcf_drive: 31,
  vcf_keytrack: 32,
  vcf_mode: 33,
  vcf_resonance: 34,
  vco_coarse: 35,
  vco_fine: 36,
  vco_fm_amount: 37,
  vco_pulse_width: 38,
  vco_waveform: 39,
  vu_scope_gain: 40,
  vu_scope_timebase: 41,
});

export function getModuleEnumId(moduleId) {
  return Object.hasOwn(MODULE_ID_TO_ENUM, moduleId) ? MODULE_ID_TO_ENUM[moduleId] : -1;
}

export function getParamEnumId(moduleId, paramId) {
  const key = `${moduleId}_${paramId}`;
  return Object.hasOwn(PARAM_KEY_TO_ID, key) ? PARAM_KEY_TO_ID[key] : 0;
}

export function getPortLocalIndex(spec, portId, direction) {
  if (!spec || !Array.isArray(spec.ports)) return -1;
  let idx = 0;
  for (const p of spec.ports) {
    if (p.direction !== direction) continue;
    if (p.id === portId) return idx;
    idx += 1;
  }
  return -1;
}

export function createInstanceKeyRegistry() {
  const keys = new Map();
  let nextKey = 1;
  return {
    get(instanceId) {
      return keys.get(instanceId) ?? 0;
    },
    getOrAssign(instanceId) {
      if (!instanceId) return 0;
      const existing = keys.get(instanceId);
      if (existing) return existing;
      const assigned = nextKey++;
      keys.set(instanceId, assigned);
      return assigned;
    },
    size() {
      return keys.size;
    },
  };
}

export function buildSyncGraphPayload({
  modules = [],
  cables = [],
  specsById,
  keyRegistry = createInstanceKeyRegistry(),
  includeNormalled = true,
}) {
  const nodes = [];
  const moduleByInstance = new Map();
  let audioInKey = 0;
  let audioOutKey = 0;

  for (const inst of modules) {
    const moduleIdEnum = getModuleEnumId(inst.moduleId);
    if (moduleIdEnum < 0) continue;
    const instanceKey = keyRegistry.getOrAssign(inst.instanceId);
    if (!instanceKey) continue;
    nodes.push({ instanceKey, moduleIdEnum });
    moduleByInstance.set(inst.instanceId, inst);
    if (!audioInKey && inst.moduleId === 'audio_in') audioInKey = instanceKey;
    if (!audioOutKey && inst.moduleId === 'audio_out') audioOutKey = instanceKey;
  }

  const manualTargets = new Set();
  for (const c of cables) {
    if (!c?.normalled && c?.to?.instance && c?.to?.port) {
      manualTargets.add(`${c.to.instance}.${c.to.port}`);
    }
  }

  const wires = [];
  for (const c of cables) {
    const isNormalled = Boolean(c?.normalled);
    if (isNormalled && !includeNormalled) continue;
    const fromInst = moduleByInstance.get(c?.from?.instance);
    const toInst = moduleByInstance.get(c?.to?.instance);
    if (!fromInst || !toInst) continue;
    const targetId = `${toInst.instanceId}.${c.to.port}`;
    if (isNormalled && manualTargets.has(targetId)) continue;

    const fromKey = keyRegistry.get(fromInst.instanceId);
    const toKey = keyRegistry.get(toInst.instanceId);
    const fromPort = getPortLocalIndex(specsById?.get(fromInst.moduleId), c.from.port, 'out');
    const toPort = getPortLocalIndex(specsById?.get(toInst.moduleId), c.to.port, 'in');
    if (fromKey > 0 && toKey > 0 && fromPort >= 0 && toPort >= 0) {
      wires.push({ fromKey, fromPort, toKey, toPort, normalled: isNormalled });
    }
  }

  const params = [];
  for (const inst of modules) {
    const instanceKey = keyRegistry.get(inst.instanceId);
    if (!instanceKey || !inst.params) continue;
    for (const [paramName, rawVal] of Object.entries(inst.params)) {
      const paramId = getParamEnumId(inst.moduleId, paramName);
      const val = Number(rawVal);
      if (paramId > 0 && Number.isFinite(val)) {
        params.push({ instanceKey, paramId, value: val });
      }
    }
  }

  return { nodes, wires, params, audioInKey, audioOutKey };
}
