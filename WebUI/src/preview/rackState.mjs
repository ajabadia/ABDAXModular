import { openAxpImportConfirmModal } from '../ui/axpImportModal.mjs';
import { detectDropFormat } from './rackDropHandler.mjs'; // unico sitio con el sniffing de formatos

export const MODULE_IDS = [
  'adsr', 'ahd_delayed', 'allpass_cv', 'allpass_section', 'ana_kick', 'analog_overdrive', 'attenuverter', 'audio_in', 'audio_in_8', 'audio_out', 'audio_out_8', 'auto_pan', 'bandpass', 'bbd_delay_mn3207', 'bernoulli_gate', 'bitcrusher',
  'bitrazer_vcf', 'blank_panel', 'bonk', 'braids_macro', 'brds_blown', 'brds_bowed', 'brds_csaw', 'brds_feedbackfm', 'brds_fluted', 'brds_fm', 'brds_plucked', 'brds_saw', 'brds_sawswarm', 'brds_struckbell', 'brds_vosim', 'brds_vowel',
  'brds_wavetables', 'burst_gate', 'buttercoef3', 'cabinet_dist', 'chaos_lfo', 'chord_gen', 'chorus', 'chorus_d', 'clds', 'clock_divider', 'clock_multiplier', 'clock_sync', 'combulator', 'comparator_logic', 'complex_mod', 'const_cv',
  'convolution', 'crossfader', 'cv_accumulator', 'cv_meter', 'cv_scenes', 'cv_wrap', 'cz_env8', 'decim_delay', 'delta', 'demux_8', 'drift_hub', 'drj_glide_fast', 'drj_multi_lfo', 'drj_sin_ph_b', 'drum_synth', 'dual_multi_wave',
  'dual_scope', 'ducking_delay', 'dwgs_osc', 'edrum_kick', 'enhancer', 'env_4l4t', 'env_ad', 'env_ahd', 'env_analog', 'env_follower', 'env_line2', 'euclidean_seq', 'expr_audio', 'fair_comp', 'fft_analyzer', 'fft_complex',
  'fft_filter', 'filter_bank', 'flanger', 'freq_shifter', 'gate_and', 'gate_decoder', 'gate_delay', 'gate_or', 'gate_xor', 'graphic_eq', 'hd_env', 'highpass', 'hilbert', 'ifft_complex', 'impulse', 'juno_vcf',
  'karplus_string', 'keyb_split', 'leaky_integrator', 'lfo', 'lfo_analog', 'lfo_sine', 'lfsr_burst', 'lfsr_seq', 'loop_env', 'low_pass_gate', 'macro_osc', 'master_limiter', 'math_ops', 'matrix_mixer_4x4', 'mi_beads', 'mi_blades',
  'mi_edges', 'mi_elements', 'mi_frames', 'mi_grids', 'mi_marbles', 'mi_peaks', 'mi_plaits', 'mi_ripples', 'mi_stages', 'mi_streams', 'mi_tides', 'mi_warps', 'midas_eq', 'midi_cv', 'midi_monitor', 'midi_out',
  'minmg_vco', 'mixer', 'mixer_8', 'mod_seq_16', 'morph_osc_3340', 'ms2000_ensemble', 'ms20_vcf', 'mseg', 'multi_tap_delay', 'multiladder', 'multimode_svf', 'mux8', 'mux_4', 'nimbus_granular', 'noise_gate', 'noise_gauss',
  'noise_sh', 'notch_filter', 'note_detect', 'note_to_hz', 'octave_switch', 'pan_cv', 'para_eq', 'partial_gen', 'pattern_freeze', 'pattern_gen', 'peak_hold', 'phaser4', 'phasor', 'physical_bar', 'ping_pong_delay', 'pink_noise',
  'pitch_shifter', 'pm_sine', 'polarizer', 'pole_zero', 'pole_zero_c', 'poly_merge', 'poly_split', 'poly_spread', 'poly_sum', 'ppq2resolution', 'precision_adder', 'pulse_stretch', 'pulse_timer', 'quad_sine', 'quad_vca', 'quantizer',
  'rand_cv', 'rectifier', 'resonator', 'reverb_fdn', 'rfft', 'rifft', 'ring_mod', 'rngs_chorus', 'rngs_ensemble', 'rngs_reverb', 'rotary_speaker', 'sample_and_hold', 'sample_player', 'schmitt_trigger', 'seq_switch_1_4', 'seq_switch_4_1',
  'shimmer_delay', 'signal_conv', 'sine_harmonics', 'slew_glide', 'slew_limiter', 'solina_ensemble', 'spectral_delay', 'step_counter', 'step_seq_16', 'stereo_lp', 'stereo_vol', 'stereo_width', 'stomp_drive', 'sub_octave', 'supersaw', 'supersquare',
  'svf_moffatt_12db', 'sync_saw', 'sync_square', 'tape_delay', 'tb303_vcf', 'tiar_fold', 'tiar_lphp1', 'tiar_selfpm', 'toggle_ff', 'tri_vco', 'triggered_buffer', 'tuner', 'turing_seq', 'user_sampler', 'vca', 'vcf',
  'vco', 'vocal_filter', 'vocoder', 'vox_osc', 'vu_scope', 'wave_shaper', 'wavefolder', 'wavetable_osc', 'window_shape', 'xy_pad',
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
  params: { ...(inst.params ?? {}) }, ...(inst.tuningName ? { tuningName: String(inst.tuningName) } : {}), ...(Array.isArray(inst.tuningTable) ? { tuningTable: Array.from(inst.tuningTable) } : {}),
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
    const text = await f.text();
    const format = detectDropFormat(f.name, text);
    if (format !== 'axp' && format !== 'pd') return onText(text);
    openAxpImportConfirmModal({ ...(format === 'pd' ? { pdText: text } : { xmlText: text }), specsById: document.getElementById('rack-mount')?.__abdmSpecsById, onConfirm: (res) => onText(JSON.stringify(res.patch)) });
  };
  fileInput?.addEventListener('change', async () => { const f = fileInput.files?.[0]; fileInput.value = ''; await loadAny(f); });
  stageEl?.addEventListener('dragover', (e) => e.preventDefault());
  stageEl?.addEventListener('drop', async (e) => { e.preventDefault(); await loadAny(e.dataTransfer?.files?.[0]); });
};

export const installInteractionGuards = ({ onOpenSettings, onToggleAudit, onPatchNotes, onDuplicateModule, onDuplicateModuleWithCables, onToggleBypass, onToggleCpuMeter } = {}) => {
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
    } else if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'd' || e.key === 'D')) { if (!isEditable(e.target)) { e.preventDefault(); (e.shiftKey ? onDuplicateModuleWithCables : onDuplicateModule)?.(); } } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'b' || e.key === 'B')) { if (!isEditable(e.target)) { e.preventDefault(); onToggleBypass?.(); } } else if (e.key === 'F3' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { e.preventDefault(); onToggleCpuMeter?.(); }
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
  onTextParamChange: (pid, text) => { const value = String(text ?? '').slice(0, spec?.params?.[pid]?.maxLength ?? 1024); inst.textParams = { ...(inst.textParams ?? {}), [pid]: value }; audioCtrl.setTextParam(inst.instanceId, inst.moduleId, pid, value); history.push(cloneState(allModules, cableManager.cablesArray, macroMap), `texto ${pid}`, { nowMs: Date.now() }); },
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

export const openAddModuleModal = ({ specsById, renderModulePaletteModal, allModules, registerPorts, cableManager, portTypes, history, buildRows, measureAvail, audioCtrl, insertAt = null }) => {
  let modal = null;
  modal = renderModulePaletteModal([...specsById.values()], {
    onClose: () => modal?.remove(),
    getSpecs: () => [...specsById.values()],
    onSelect: (spec) => {
      if (spec) {
        const inst = { instanceId: nextInstanceId(allModules, spec.id), moduleId: spec.id, skin: 'inherit', lockCustomSkin: false, params: {}, hp: spec.metadata.rack.hp ?? 8, pinned: false };
        // Insercion en hueco: el indice llega desde el rack; sin el, el modulo va al final.
        allModules.splice(Number.isInteger(insertAt) ? Math.max(0, Math.min(allModules.length, insertAt)) : allModules.length, 0, inst);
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
