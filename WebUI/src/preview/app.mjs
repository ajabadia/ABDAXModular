import { renderModuleChassis, toNorm } from './autoFaceplate.mjs'; import { applyModuleTitles, applySpecLabels } from './uiFaceplate.mjs';
import { reflowRows } from './rackReflow.mjs';
import { attachHeaderReorderDrag, reorderModules } from './moduleReorder.mjs';
import { createModuleEditWiring, deferredModuleEditHandlers } from './moduleEditWiring.mjs';
import { createExportFormat } from './exportFlow.mjs';
import { PatchCableManager } from '../rack-kit/cables/patchCableManager.mjs';
import { ModifierCableInteraction } from '../rack-kit/cables/cableInteraction.mjs';
import { HistoryManager } from './historyManager.mjs';
import { renderModulePaletteModal } from './modulePalette.mjs';
import { createAudioController } from './audioController.mjs';
import { mountAbdmNavbar } from '../ui/abdmNavbar.mjs';
import { createAbdmSettingsModal } from '../ui/abdmSettingsModal.mjs';
import { applyMacroUpdatesToDom, buildModuleMacroMap, createMacroMenuHandler } from '../ui/macroContextMenu.mjs';
import { mountRackKnobTooltip } from '../ui/rackKnobTooltip.mjs';
import { mountRackZoom } from './rackZoom.mjs'; import { mountRackMinimap } from './rackMinimap.mjs'; import { mountSignalProbeTooltip } from './signalProbeTooltip.mjs'; import { mountAxoLoadIndicator } from './axolotiLoadUi.mjs'; import { mountCpuMeter } from './cpuMeterUi.mjs';
import { createNoticeLogModal, createPatchNotesModal, createShortcutsModal } from '../ui/abdmInfoModals.mjs';
import { mountAbdmKeyboardDock } from '../ui/keyboardDock.mjs';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';
import { parseAndValidateAbdmod, serializeAbdmod, stringifyAbdmod } from '../io/patchSerializer.mjs'; import { validateSnapshotCables } from '../io/cableValidate.mjs';
import { MODULE_IDS, DEMO_EXTRAS, el, fetchJson, cloneState, normalizeModules, downloadTextFile, installInteractionGuards, createModuleItemHandlers, openAddModuleModal, createLazyAuditController } from './rackState.mjs';
import { traceInit, failInit } from './initTrace.mjs';
import { loadWorkingDirModules } from './workingDirModules.mjs';
import { createFileDropPipeline, createPatchLoader } from './fileDropPipeline.mjs';
import { createNoticeService } from '../ui/noticeService.mjs';
import { recordLoadErrors, requestShowLoadErrors } from '../audit/loadErrorsPanel.mjs';
import { runBounceExport } from '../ui/bounceModal.mjs'; import { createLiveRecording } from './liveRecording.mjs';

export const init = async () => { traceInit('started');
  const $ = (id) => document.getElementById(id);
  const stageEl = document.querySelector('.preview-stage');
  const mountEl = $('rack-mount');
  const fileInput = $('patch-file-input');
  const measureAvail = () => Math.max(360, stageEl.clientWidth - 96);

  const [initFixture, ...specs] = await Promise.all([
    fetchJson('/specs/fixtures/classic_mono_bass.abdmod'),
    ...MODULE_IDS.map((id) => fetchJson(`/specs/modules/${id}.module.json`)),
  ]);
  traceInit('fixtures+specs', `${specs.length} specs`);
  const specsById = new Map(specs.map((s) => [s.id, s]));
  const activeJacks = new Set();
  const portTypes = new Map();
  let patchMeta = { ...initFixture.metadata };
  let cabinetSkin = initFixture.engine?.rackSkin || 'moog';
  let showNormalled = true;
  let suppressAudioSync = false;
  let diag440 = false;

  const macroMap = {};
  const allModules = normalizeModules([...initFixture.rack.modules, ...DEMO_EXTRAS], specsById);
  const registerPorts = (inst) => { for (const p of specsById.get(inst.moduleId)?.ports ?? []) portTypes.set(`${inst.instanceId}.${p.id}`, p.type); };
  allModules.forEach(registerPorts);

  const cabinet = el('div', 'rack-cabinet', { 'data-cabinet-skin': cabinetSkin, 'data-force-cabinet-skin': 'false' });
  const rowsWrap = el('div', 'rack-rows');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'preview-cable-svg');

  const history = new HistoryManager({ maxSteps: 64, coalesceMs: 350 });
  const cableManager = new PatchCableManager({ svg, rackWrap: mountEl, onStateChange: () => { syncUi(); if (!suppressAudioSync) audioCtrl.syncRack(); } }); cableManager.interaction = new ModifierCableInteraction({ manager: cableManager, rackWrap: mountEl, svg });
  const setStatusSubtitle = () => navbar.setSubtitle(`${patchMeta.name} (${t('rack.modulesCount', { n: allModules.length })})`);
  const openModal = (insertAt = null) => openAddModuleModal({ specsById, renderModulePaletteModal, allModules, registerPorts, cableManager, portTypes, history, buildRows, measureAvail, audioCtrl, insertAt });

  const getPolyVoices = () => Math.min(window.__abdmMaxVoices ?? 16, Math.max(1, Math.min(16, Math.round(allModules.find((m) => m.moduleId === 'midi_cv')?.params?.voices ?? 1)))); const buildCurrentPatch = () => serializeAbdmod({ metadata: { ...patchMeta, modifiedAt: new Date().toISOString() }, engine: { polyphonyVoices: getPolyVoices(), rackSkin: cabinetSkin }, modules: allModules, cables: cableManager.cablesArray, macros: macroMap, surfaces: Object.fromEntries(Object.entries(window.__abdmSurfaces || {}).map(([k, v]) => [k, v?.exportState?.()]).filter(([, s]) => s)) });

  const notices = createNoticeService();
  // Canal unico: lo que se ve en la pill se registra en el log de sesion, sin crear un toast aparte.
  const notify = (message, severity = 'info') => { notices.record(message, severity); navbar.setSubtitle(message); };
  const loadPatchData = createPatchLoader({ parse: parseAndValidateAbdmod, specsById, applySnapshot: applySnapshotState, history, snapshot: () => cloneState(allModules, cableManager.cablesArray, macroMap, patchMeta), notices,
    onLoaded: (patch) => { patchMeta = { ...patch.metadata }; cabinetSkin = patch.engine?.rackSkin || cabinetSkin; setStatusSubtitle(); } });

  const exportFormat = createExportFormat({ buildCurrentPatch, specsById, notices, notify }); const moduleEditsRef = { current: null };

  let settingsModal = null; let notesModal = null;
  const shortcutsModal = createShortcutsModal(); const noticeLogModal = createNoticeLogModal({ getLog: () => notices.getLog(), onClear: () => notices.clearLog() });
  const navbar = mountAbdmNavbar($('abdm-navbar-host'), {
    onInitPatch: () => loadPatchData(initFixture),
    onLoadExample: (slug) => fetchJson(`/specs/fixtures/${slug}.abdmod`).then(loadPatchData).catch((e) => notify(e.message, 'error')),
    onOpenPatch: () => fileInput.click(),
    onSavePatch: () => {
      const p = buildCurrentPatch();
      const slug = (p.metadata.name || 'patch').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'patch';
      downloadTextFile(`${slug}.abdmod`, stringifyAbdmod(p), 'application/json');
      notify(t('rack.savedFile', { file: `${slug}.abdmod` }), 'success');
    },
    onExportAxp: () => exportFormat('axp'),
    onExportPd: () => exportFormat('pd'),
    onExportWav: () => runBounceExport({ buildCurrentPatch, specsById, notify }),
    onToggleRecord: () => liveRecording.toggle(),
    onUndo: () => applySnapshotState(history.undo()?.state),
    onRedo: () => applySnapshotState(history.redo()?.state),
    onToggleAB: () => {
      const next = history.getStatus().activeSlot === 'B' ? 'A' : 'B';
      if (!history.switchSlot(next)) return;
      const raw = next === 'B' ? history.compareB : history.compareA;
      if (raw) applySnapshotState(history.deserialize(raw));
    },
    onCopyAB: () => { if (history.copyAtoB()) syncUi(); },
    onSettings: () => settingsModal?.toggle(),
    onLocaleChange: (loc) => { audioCtrl.bridge?.updateSystemSettings?.({ locale: loc }); setStatusSubtitle(); },
    onSchemeChange: (sch) => audioCtrl.bridge?.updateSystemSettings?.({ colorScheme: sch }),
    onPanic: () => audioCtrl.panic(),
    onAddModule: openModal,
    ...deferredModuleEditHandlers(moduleEditsRef),
    onPatchNotes: () => notesModal?.toggle(),
    onShortcuts: () => shortcutsModal.open(), onNoticeLog: () => noticeLogModal.open(), onNotice: (msg, sev) => notify(msg, sev),
    onCabinetSkin: (skin) => { if (skin) { cabinetSkin = skin; syncUi(); } },
    onAxpProfile: (p) => { window.__abdmAxpProfile = p || 'stock'; axoLoad.refresh(); syncUi(); },
    onToggleNormalled: () => { showNormalled = !showNormalled; cableManager.setShowNormalled(showNormalled); }, onToggleCables: () => cableManager.toggleCables(),
    onToggleSignalPulse: () => cableManager.setSignalPulse(!cableManager.signalPulse), onCableTension: (v) => cableManager.setCableTension(v),
    onToggleSignal: (sig) => {
      const group = sig === 'gate' ? ['gate', 'trig', 'clock'] : [sig];
      cableManager.setSignalVisible(group, cableManager.hiddenTypes.has(sig));
    },
    onToggleDiag440: () => { diag440 = !diag440; if (!audioCtrl.setDiagnostic440(diag440)) notify(t('status.diag440NativeOnly'), 'warning'); syncUi(); },
    onToggleAudit: () => auditCtrl.toggle(), onZoomReset: () => mountEl.__abdmRackZoom?.reset(), onToggleMinimap: () => { const open = mountEl.__abdmRackMinimap?.toggle(); if (open !== undefined) navbar.updateState({ minimapOpen: open }); }, onToggleCpuMeter: () => cpuMeter.toggle(),
  });

  const liveRecording = createLiveRecording({ getBridge: () => audioCtrl.bridge, getDefaultName: () => patchMeta.name, getLocale: () => navbar.getLocale?.() || 'es', onStateChange: (next) => navbar.updateState(next), onError: (err) => notify(t('status.recordFailed', { reason: err?.message ?? String(err) }), 'error') });
  const axoLoad = mountAxoLoadIndicator(() => ({ patch: buildCurrentPatch(), catalog: specsById, axpProfile: window.__abdmAxpProfile || 'stock' }));
  const audioCtrl = createAudioController({ toggleBtn: $('audio-toggle-btn'), panicBtn: $('panic-btn'), statusEl: $('audio-status'), mountEl, getRackState: () => ({ modules: allModules, cables: cableManager.cablesArray, specsById, macroMap }), onNotice: (msg, sev) => notify(msg, sev), onStateChange: (audioState, nativeMode) => navbar.updateState({ audioRunning: audioState === 'running', nativeMode }) });
  const cpuMeter = mountCpuMeter({ mountEl, getKeyRegistry: () => audioCtrl.keyRegistry, getBridge: () => audioCtrl, onToggleChange: (on) => navbar.updateState({ cpuMeterEnabled: on }) }); audioCtrl.onTelemetry((tel) => cpuMeter.update(tel));
  const knobTooltip = mountRackKnobTooltip({ mountEl, getModules: () => allModules, getSpecsById: () => specsById, getMacroMap: () => macroMap }); mountSignalProbeTooltip({ mountEl, audioCtrl }); mountEl.__abdmRackZoom = mountRackZoom({ mountEl, onChange: () => syncUi() }); mountEl.__abdmRackMinimap = mountRackMinimap({ mountEl, stageEl, zoomCtl: mountEl.__abdmRackZoom });
  audioCtrl.onMacroValues((updates) => applyMacroUpdatesToDom({ mountEl, allModules, updates }));
  const onOpenMacroMenu = createMacroMenuHandler({ macroMap, toNorm, audioCtrl, history, allModules, cableManager, cloneState, buildRows, measureAvail, setNotice: (m) => notify(m), onBeforeOpen: () => knobTooltip.hide() });

  const applyWorkingDir = () => loadWorkingDirModules({ workingDirectory: audioCtrl.bridge?.loadLocalSettingsFallback?.().workingDirectory ?? '', specsById, onUpdated: () => buildRows(measureAvail()), bridge: audioCtrl.bridge, onNotice: (entry) => (entry.severity === 'info' ? notify(entry.message) : notices.push(entry)) });
  settingsModal = createAbdmSettingsModal({ bridge: audioCtrl.bridge, getSampleRate: audioCtrl.getSampleRate, getScheme: navbar.getScheme, onSchemeChange: (s) => navbar.setScheme(s), onNotice: (msg, sev) => notify(msg, sev), onCommitted: applyWorkingDir });
  audioCtrl.bridge?.onSystemSettings?.((next) => { settingsModal?.syncFromHost(next); applyWorkingDir(); }); applyWorkingDir();
  const auditCtrl = createLazyAuditController({ isNative: audioCtrl.isNative, buildCurrentPatch, specsById, loadPatchData, onSpecApplied: () => buildRows(measureAvail()), onNotice: (msg, sev) => notify(msg, sev), loadingText: () => t('auditDrawer.loading') });
  notesModal = createPatchNotesModal({ getMeta: () => patchMeta, onNotice: (msg, sev) => notify(msg, sev), onApply: (next) => {
    patchMeta = { ...patchMeta, ...next };
    history.push(cloneState(allModules, cableManager.cablesArray, macroMap, patchMeta), 'notas patch', { nowMs: Date.now() });
    setStatusSubtitle(); auditCtrl.refreshIfOpen();
  } });
  installInteractionGuards({ onOpenSettings: () => settingsModal?.toggle(), onPatchNotes: () => notesModal?.toggle(), onToggleAudit: () => auditCtrl.toggle(), onDuplicateModule: () => { if (moduleEditsRef.current?.getSelectionIds?.().length) return moduleEditsRef.current.onDuplicateSelection(); const id = moduleEditsRef.current?.getLastModuleId(); if (id) moduleEditsRef.current.onDuplicateModule(id); }, onDuplicateModuleWithCables: () => { const id = moduleEditsRef.current?.getLastModuleId(); if (id) moduleEditsRef.current.onDuplicateModuleWithCables(id); }, onToggleBypass: () => moduleEditsRef.current?.onToggleBypass(moduleEditsRef.current?.getLastModuleId()), onToggleCpuMeter: () => cpuMeter.toggle() });
  onLocaleChange(() => { setStatusSubtitle(); axoLoad.refresh(); cpuMeter.refreshLabels(); applyModuleTitles(rowsWrap, (id) => specsById.get(id)); applySpecLabels(rowsWrap, (id) => specsById.get(id)); });

  function syncUi() {
    cabinet.setAttribute('data-cabinet-skin', cabinetSkin);
    mountEl.setAttribute('data-cables-hidden', String(cableManager.cablesHidden)); mountEl.setAttribute('data-poly-voices', String(getPolyVoices()));
    activeJacks.clear();
    for (const c of cableManager.cables.values()) {
      const pt = portTypes.get(c.fromId) || 'audio';
      if ((!c.normalled || cableManager.showNormalled) && !cableManager.hiddenTypes.has(pt)) { activeJacks.add(c.fromId); activeJacks.add(c.toId); }
    }
    for (const j of mountEl.querySelectorAll('[data-jack-id]')) j.style.setProperty('--jack-activity', activeJacks.has(j.getAttribute('data-jack-id')) ? '0.92' : '0.25');
    requestAnimationFrame(() => { cableManager.render(svg, mountEl); mountEl.__abdmRackSelection?.refresh?.(); mountEl.__abdmRackMinimap?.refresh?.(); });
    axoLoad.refresh();
    navbar.updateState({ ...history.getStatus(), cabinetSkin, showNormalled, cablesHidden: cableManager.cablesHidden, signalPulse: cableManager.signalPulse, cableTension: cableManager.cableTension, hiddenSignals: cableManager.hiddenTypes, diag440, isNative: audioCtrl.isNative(), zoom: mountEl.__abdmRackZoom?.label?.() ?? '100%', minimapOpen: mountEl.__abdmRackMinimap?.isOpen?.() ?? false });
    auditCtrl.refreshIfOpen();
  }

  function buildRows(availPx) {
    const rowHp = Math.max(24, Math.floor(availPx / 15));
    rowsWrap.replaceChildren();
    for (const rd of reflowRows(allModules, rowHp * 15, 380, 16)) {
      const row = el('div', 'rack-row-3u'); row.style.minWidth = `${rowHp * 15}px`;
      row.append(el('div', 'rack-rail-top', { 'aria-hidden': 'true' }), el('div', 'rack-power-bus', { 'aria-hidden': 'true' }));
      for (const inst of rd.instances) {
        const spec = specsById.get(inst.moduleId); if (!spec) continue;
        const handlers = createModuleItemHandlers({ inst, spec, macroMap, toNorm, allModules, cableManager, portTypes, history, audioCtrl, buildRows, measureAvail, syncUi, setSuppressSync: (v) => { suppressAudioSync = v; }, onOpenMacroMenu, onKnobLiveUpdate: knobTooltip.updateLive });
        row.append(renderModuleChassis({ spec, instance: { ...inst, activeJacks, skin: inst.skin !== 'inherit' ? inst.skin : undefined }, macroByParam: buildModuleMacroMap(macroMap, inst.instanceId), ...handlers }));
      }
      row.append(el('div', 'rack-rail-bottom', { 'aria-hidden': 'true' })); rowsWrap.append(row);
    }
    cableManager.jackRegistry.refresh(mountEl); syncUi();
  }

  function applySnapshotState(state) {
    if (!state?.rack?.modules) return;
    const restored = validateSnapshotCables(state.cables ?? [], state.rack.modules, specsById); if (restored.dropped.length) notify(t('notice.snapshotCablesDropped', { n: restored.dropped.length, reason: restored.dropped[0].reason }), 'warning');
    suppressAudioSync = true;
    allModules.length = 0; allModules.push(...normalizeModules(state.rack.modules, specsById)); allModules.forEach(registerPorts);
    Object.keys(macroMap).forEach((k) => delete macroMap[k]); Object.assign(macroMap, state.macros ?? {});
    if (state.metadata) patchMeta = { ...patchMeta, ...state.metadata };
    cableManager.loadInitialState(restored.cables, portTypes);
    suppressAudioSync = false;
    buildRows(measureAvail()); setStatusSubtitle(); audioCtrl.syncRack();
  }

  cabinet.append(el('div', 'rack-cheeks', { 'aria-hidden': 'true' }), rowsWrap);
  mountEl.__abdmModules = allModules; mountEl.__abdmLoadPatch = loadPatchData; mountEl.__abdmSpecsById = specsById; mountEl.__abdmAudioCtrl = audioCtrl; mountEl.__abdmGetSelection = () => moduleEditsRef.current?.getSelectionIds?.() ?? [];
  mountEl.append(cabinet, svg);
  cableManager.attach();
  const pushSnap = (label) => history.push(cloneState(allModules, cableManager.cablesArray, macroMap, patchMeta), label, { nowMs: Date.now() }); mountEl.__abdmPushHistory = pushSnap;
  moduleEditsRef.current = createModuleEditWiring({ mountEl, allModules, specsById, registerPorts, portTypes, cableManager, notify, loadPatchData, buildCurrentPatch, getBridge: () => audioCtrl.bridge, getWorkingDirectory: () => audioCtrl.bridge?.loadLocalSettingsFallback?.().workingDirectory ?? '', getPatchName: () => patchMeta.name, onSelectionChange: (sel) => navbar.updateState({ selectionCount: sel.modules.length }), onSetModuleSample: (id, s) => audioCtrl.setModuleSample(id, s), commit: (label, mutate) => { const res = mutate(); if (!res) return null; pushSnap(label); buildRows(measureAvail()); audioCtrl.syncRack(); return res; }, onInsertAt: openModal });
  attachHeaderReorderDrag({ rowsWrap, ...deferredModuleEditHandlers(moduleEditsRef), onToggleLock: (id) => { const m = allModules.find((x) => x.instanceId === id); if (!m) return false; m.locked = !m.locked; const cEl = rowsWrap.querySelector(`[data-instance-id="${id}"]`); const rEl = cEl?.closest('.rack-row-3u'); const rIdx = rEl ? [...rowsWrap.querySelectorAll('.rack-row-3u')].indexOf(rEl) : 0; const cIdx = rEl && cEl ? [...rEl.querySelectorAll('.module-chassis')].indexOf(cEl) : 0; if (m.locked) { m.lockedRow = Math.max(0, rIdx); m.lockedCol = Math.max(0, cIdx); } else { delete m.lockedRow; delete m.lockedCol; } pushSnap(`lock ${id}`); buildRows(measureAvail()); return m.locked; }, onTogglePin: (id) => { const m = allModules.find((x) => x.instanceId === id); if (!m) return false; const rEl = rowsWrap.querySelector(`[data-instance-id="${id}"]`)?.closest('.rack-row-3u'); const rIdx = rEl ? [...rowsWrap.querySelectorAll('.rack-row-3u')].indexOf(rEl) : 0; if (m.targetRow == null) m.targetRow = rIdx + 1; else delete m.targetRow; pushSnap(`pin ${id}`); buildRows(measureAvail()); return m.targetRow != null; }, onReorder: (fromId, toId, after, dropRowIdx) => { const next = reorderModules(allModules, fromId, toId, after), fm = allModules.find((x) => x.instanceId === fromId); if ((!fm || dropRowIdx < 0 || fm.targetRow === dropRowIdx) && next.every((m, i) => m === allModules[i])) return; if (fm && dropRowIdx >= 0) fm.targetRow = dropRowIdx; allModules.length = 0; allModules.push(...next); pushSnap(`mover ${fromId}`); buildRows(measureAvail()); } });
  suppressAudioSync = true; cableManager.loadInitialState(initFixture.cables, portTypes); suppressAudioSync = false;
  history.init(cloneState(allModules, cableManager.cablesArray, macroMap, patchMeta));
  const pipeline = createFileDropPipeline({ loadPatch: loadPatchData, getRackState: () => ({ modules: allModules, cables: cableManager.cablesArray, specsById, macroMap }), specsById, onNotice: (msg, sev) => notify(msg, sev), onSummary: (msg) => notices.push({ severity: 'info', message: msg }), onLoadError: (file, errors) => { recordLoadErrors(file, errors); notices.reportLoadFailure(file, errors, { onView: () => { if (!requestShowLoadErrors()) auditCtrl.toggle(); } }); }, onLoaded: (file, mode) => notices.push({ severity: 'success', message: t(mode === 'append' ? 'rack.appendDone' : 'notice.loadDone', { file }), actions: [{ id: 'undo', label: t('menu.edit.undo'), run: () => applySnapshotState(history.undo()?.state) }] }) });
  pipeline.bindDropTarget(mountEl); pipeline.bindStage(stageEl); pipeline.bindInput(fileInput);
  mountAbdmKeyboardDock({ audioCtrl, onNotice: (msg, sev) => notify(msg, sev) });
  // Reflow con debounce por timer: rAF se suspende con la ventana oculta y el rack se quedaba con el ancho viejo.
  let resizeTimer = 0; const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => buildRows(measureAvail()), 60); };
  window.addEventListener('resize', onResize); new ResizeObserver(onResize).observe(stageEl); document.addEventListener('visibilitychange', () => { if (!document.hidden) onResize(); }); buildRows(measureAvail()); setStatusSubtitle(); document.body.classList.add('is-ready');
};
window.addEventListener('unhandledrejection', (e) => { console.error('[unhandled rejection]', e.reason); }); window.onerror = (msg, src, line, col, err) => { console.error('[window.onerror]', msg, src, line, col, err && err.stack && err.stack.slice(0, 300)); };
init().then(() => traceInit('completed')).catch((err) => { throw failInit(err); });
