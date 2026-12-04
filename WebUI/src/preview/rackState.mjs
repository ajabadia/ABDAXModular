import { openAxpImportConfirmModal } from '../ui/axpImportModal.mjs';

export const MODULE_IDS = [
  'adsr', 'allpass_section', 'analog_overdrive', 'attenuverter', 'audio_in', 'audio_out', 'auto_pan', 'bbd_delay_mn3207',
  'bitcrusher', 'bitrazer_vcf', 'brds_saw', 'burst_gate', 'cabinet_dist', 'chorus', 'chorus_d', 'clock_divider',
  'clock_sync', 'combulator', 'comparator_logic', 'convolution', 'crossfader', 'cz_env8', 'decim_delay', 'delta',
  'demux_8', 'drift_hub', 'drj_multi_lfo', 'ducking_delay', 'dwgs_osc', 'edrum_kick', 'enhancer', 'env_4l4t',
  'env_ad', 'env_analog', 'env_follower', 'env_line2', 'fair_comp', 'flanger', 'freq_shifter', 'gate_and',
  'gate_decoder', 'gate_delay', 'gate_xor', 'graphic_eq', 'impulse', 'juno_vcf', 'lfo', 'lfo_analog',
  'lfo_sine', 'lfsr_burst', 'lfsr_seq', 'loop_env', 'low_pass_gate', 'macro_osc', 'master_limiter', 'math_ops',
  'midas_eq', 'midi_cv', 'midi_monitor', 'midi_out', 'minmg_vco', 'mixer', 'mixer_8', 'mod_seq_16',
  'morph_osc_3340', 'ms2000_ensemble', 'ms20_vcf', 'multimode_svf', 'mux8', 'mux_4', 'nimbus_granular', 'noise_gate',
  'noise_gauss', 'noise_sh', 'notch_filter', 'pan_cv', 'pattern_freeze', 'phaser4', 'pink_noise', 'pitch_shifter',
  'quad_sine', 'quantizer', 'rand_cv', 'rectifier', 'resonator', 'reverb_fdn', 'ring_mod', 'rotary_speaker',
  'sample_and_hold', 'sample_player', 'schmitt_trigger', 'shimmer_delay', 'signal_conv', 'sine_harmonics', 'slew_glide', 'slew_limiter',
  'solina_ensemble', 'spectral_delay', 'step_counter', 'step_seq_16', 'stereo_lp', 'stomp_drive', 'supersaw', 'supersquare',
  'svf_moffatt_12db', 'sync_saw', 'sync_square', 'tape_delay', 'tb303_vcf', 'tiar_selfpm', 'toggle_ff', 'tri_vco',
  'vca', 'vcf', 'vco', 'vocoder', 'vox_osc', 'vu_scope', 'wave_shaper', 'wavefolder',
  'wavetable_osc',
];

export const DEMO_EXTRAS = ['lfo', 'vco', 'vcf'].map((mid, i) => ({
  instanceId: `demo_${mid}_${i}`,
  moduleId: mid,
  skin: ['doepfer', 'industrial', 'moog'][i],
  lockCustomSkin: i === 2,
  params: {},
}));

export const el = (tag, cls, attrs = {}) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

export const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
  return res.json();
};

export const cloneState = (modules, cables, macros = {}, metadata = null) => ({
  ...(metadata ? { metadata: { ...metadata } } : {}),
  rack: { modules: modules.map((m) => ({ ...m, params: { ...(m.params ?? {}) } })) },
  cables: cables.map((c) => ({
    from: { ...c.from },
    to: { ...c.to },
    color: c.color ?? null,
    normalled: Boolean(c.normalled),
  })),
  macros: Object.fromEntries(Object.entries(macros ?? {}).map(([k, v]) => [k, { ...v }])),
});

export const nextInstanceId = (modules, base) => {
  const used = new Set(modules.map((m) => m.instanceId));
  let n = 1;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
};

export const normalizeModules = (rawList, specsById) => rawList.map((inst) => ({
  instanceId: inst.instanceId,
  moduleId: inst.moduleId,
  skin: inst.skin ?? 'inherit',
  lockCustomSkin: Boolean(inst.lockCustomSkin),
  params: { ...(inst.params ?? {}) },
  hp: specsById.get(inst.moduleId)?.metadata.rack.hp ?? 8,
  pinned: Boolean(inst.pinned),
}));

export const downloadTextFile = (filename, content, mimeType = 'text/plain;charset=utf-8') => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const bindPatchFileEvents = (stageEl, fileInput, onText) => {
  const loadAny = async (f) => {
    if (!f) return;
    const txt = await f.text();
    const specs = document.getElementById('rack-mount')?.__abdmSpecsById;
    if (/\.(axp|axs)$/i.test(f.name) || /^\s*<(patch|axolotl)/i.test(txt)) { openAxpImportConfirmModal({ xmlText: txt, specsById: specs, onConfirm: (res) => onText(JSON.stringify(res.patch)) }); return; }
    if (/\.pd$/i.test(f.name) || /^\s*#N\s+canvas\b/i.test(txt)) { openAxpImportConfirmModal({ pdText: txt, specsById: specs, onConfirm: (res) => onText(JSON.stringify(res.patch)) }); return; }
    onText(txt);
  };
  fileInput?.addEventListener('change', async () => { const f = fileInput.files?.[0]; fileInput.value = ''; await loadAny(f); });
  stageEl?.addEventListener('dragover', (e) => e.preventDefault());
  stageEl?.addEventListener('drop', async (e) => { e.preventDefault(); await loadAny(e.dataTransfer?.files?.[0]); });
};

export const installInteractionGuards = ({ onOpenSettings, onToggleAudit, onPatchNotes } = {}) => {
  const isEditable = (node) => Boolean(node?.closest?.('input, textarea, select, [contenteditable="true"], .monaco-editor'));
  document.addEventListener('contextmenu', (e) => { if (!isEditable(e.target)) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key === ',') {
      e.preventDefault();
      onOpenSettings?.();
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      onPatchNotes?.();
    } else if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      onToggleAudit?.();
    }
  });
};

export const createModuleItemHandlers = ({ inst, spec, macroMap, toNorm, allModules, cableManager, portTypes, history, audioCtrl, buildRows, measureAvail, syncUi, setSuppressSync, onOpenMacroMenu, onKnobLiveUpdate }) => ({
  onParamChange: (pid, val, meta) => {
    const key = `${inst.instanceId}.${pid}`;
    if (meta?.phase === 'start') { history.beginGesture(key); return; }
    if (meta?.phase === 'end') return;
    inst.params[pid] = val;
    const sendVal = (inst.moduleId === 'midi_cv' && pid === 'voices')
      ? Math.min(Math.max(1, Math.round(val)), window.__abdmMaxVoices ?? 16)
      : val;
    if (inst.moduleId === 'midi_cv' && pid === 'voices') document.getElementById('rack-mount')?.setAttribute('data-poly-voices', String(sendVal));
    onKnobLiveUpdate?.(inst.instanceId, inst.moduleId, pid, sendVal);
    audioCtrl.setParam(inst.instanceId, inst.moduleId, pid, sendVal);
    for (let i = 1; i <= 16; i++) {
      const m = macroMap?.[`macro_${i}`];
      if (m?.instanceId === inst.instanceId && m?.paramId === pid) {
        const def = spec?.params?.[pid];
        if (def && toNorm) audioCtrl.setMacroValue?.(i, toNorm(def, val));
      }
    }
    history.push(cloneState(allModules, cableManager.cablesArray, macroMap), `param ${pid}`, { coalesceKey: meta?.phase === 'change' ? key : undefined, nowMs: Date.now() });
    syncUi();
  },
  onParamContextMenu: (pid, _val, ev) => onOpenMacroMenu?.({ inst, spec, paramId: pid, ev }),
  onRemove: () => {
    const idx = allModules.findIndex((m) => m.instanceId === inst.instanceId);
    if (idx < 0) return;
    allModules.splice(idx, 1);
    for (let i = 1; i <= 16; i++) {
      if (macroMap?.[`macro_${i}`]?.instanceId === inst.instanceId) { delete macroMap[`macro_${i}`]; audioCtrl.assignMacro?.(i, '', '', '', -1); }
    }
    const kept = cableManager.cablesArray.filter((c) => c.from.instance !== inst.instanceId && c.to.instance !== inst.instanceId);
    setSuppressSync?.(true);
    cableManager.loadInitialState(kept, portTypes);
    setSuppressSync?.(false);
    history.push(cloneState(allModules, kept, macroMap), `borrar ${inst.instanceId}`, { nowMs: Date.now() });
    buildRows(measureAvail());
    audioCtrl.syncRack();
  },
});

export const openAddModuleModal = ({ specsById, renderModulePaletteModal, allModules, registerPorts, cableManager, portTypes, history, buildRows, measureAvail, audioCtrl }) => {
  let modal = null;
  modal = renderModulePaletteModal([...specsById.values()], {
    onClose: () => modal?.remove(),
    onSelect: (spec) => {
      if (spec) {
        const inst = { instanceId: nextInstanceId(allModules, spec.id), moduleId: spec.id, skin: 'inherit', lockCustomSkin: false, params: {}, hp: spec.metadata.rack.hp ?? 8, pinned: false };
        allModules.push(inst);
        registerPorts(inst);
        cableManager.portTypes = new Map(portTypes);
        history.push(cloneState(allModules, cableManager.cablesArray), `agregar ${spec.id}`, { nowMs: Date.now() });
        buildRows(measureAvail());
        audioCtrl.syncRack();
      }
      modal?.remove();
    },
  });
};

export const createLazyAuditController = ({ isNative, buildCurrentPatch, specsById, loadPatchData, onSpecApplied, onNotice, loadingText }) => {
  let promise = null;
  let instance = null;
  const ensureDrawer = async () => {
    if (!promise) {
      onNotice?.(loadingText());
      promise = Promise.all([import('../audit/monacoAuditDrawer.mjs'), import('../audit/specEditorActions.mjs')]).then(([m, act]) =>
        m.createMonacoAuditDrawer({
          getPatch: buildCurrentPatch, getSpecsById: () => specsById, onApplyPatch: loadPatchData, onNotice,
          onApplySpec: (jsonText) => act.applyModuleSpecJson({ jsonText, specsById, onApplied: onSpecApplied, onNotice }),
        }),
      );
    }
    instance = await promise;
    return instance;
  };
  const ctrl = {
    async toggle() { if (!isNative()) (await ensureDrawer()).toggle(); },
    async openSpec(id) { if (!isNative()) (await ensureDrawer()).openSpec(id); },
    refreshIfOpen: () => instance?.refreshIfOpen(),
  };
  if (typeof window !== 'undefined' && !isNative()) window.__abdmOpenSpecEditor = (id) => ctrl.openSpec(id);
  return ctrl;
};
