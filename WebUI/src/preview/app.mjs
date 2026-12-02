import { renderModuleChassis } from './autoFaceplate.mjs';
import { reflowRows } from './rackReflow.mjs';
import { PatchCableManager } from '../rack-kit/cables/patchCableManager.mjs';
import { HistoryManager } from './historyManager.mjs';
import { renderModulePaletteModal } from './modulePalette.mjs';
import { createAudioController } from './audioController.mjs';
import { mountAbdmNavbar } from '../ui/abdmNavbar.mjs';
import { exportPatchText, parseAndValidateAbdmod, serializeAbdmod, stringifyAbdmod } from '../io/patchSerializer.mjs';
import { MODULE_IDS, DEMO_EXTRAS, el, fetchJson, cloneState, nextInstanceId, normalizeModules, downloadTextFile, bindPatchFileEvents } from './rackState.mjs';

export const init = async () => {
  const $ = (id) => document.getElementById(id);
  const stageEl = document.querySelector('.preview-stage');
  const mountEl = $('rack-mount');
  const fileInput = $('patch-file-input');

  const [initFixture, ...specs] = await Promise.all([
    fetchJson('/specs/fixtures/classic_mono_bass.abdmod'),
    ...MODULE_IDS.map((id) => fetchJson(`/specs/modules/${id}.module.json`)),
  ]);

  const specsById = new Map(specs.map((s) => [s.id, s]));
  const activeJacks = new Set();
  const portTypes = new Map();
  let patchMeta = { ...initFixture.metadata };
  let cabinetSkin = initFixture.engine?.rackSkin || 'moog';
  let showNormalled = true;
  let suppressAudioSync = false;
  let diag440 = false;

  const allModules = normalizeModules([...initFixture.rack.modules, ...DEMO_EXTRAS], specsById);
  const registerPorts = (inst) => { for (const p of specsById.get(inst.moduleId)?.ports ?? []) portTypes.set(`${inst.instanceId}.${p.id}`, p.type); };
  allModules.forEach(registerPorts);

  const cabinet = el('div', 'rack-cabinet', { 'data-cabinet-skin': cabinetSkin, 'data-force-cabinet-skin': 'false' });
  const rowsWrap = el('div', 'rack-rows');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'preview-cable-svg');

  const history = new HistoryManager({ maxSteps: 64, coalesceMs: 350 });
  const cableManager = new PatchCableManager({ svg, rackWrap: mountEl, onStateChange: () => { syncUi(); if (!suppressAudioSync) audioCtrl.syncRack(); } });

  const openModal = () => {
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

  const buildCurrentPatch = () => serializeAbdmod({
    metadata: { ...patchMeta, modifiedAt: new Date().toISOString() },
    engine: { polyphonyVoices: 1, rackSkin: cabinetSkin },
    modules: allModules,
    cables: cableManager.cablesArray,
  });

  const loadPatchData = (rawText) => {
    const res = parseAndValidateAbdmod(rawText, specsById);
    if (!res.ok) { navbar.setSubtitle(`Error: ${res.errors[0]}`); return; }
    patchMeta = { ...res.patch.metadata };
    cabinetSkin = res.patch.engine?.rackSkin || cabinetSkin;
    applySnapshotState(res.patch);
    history.init(cloneState(allModules, cableManager.cablesArray));
    navbar.setSubtitle(`${patchMeta.name} (${allModules.length} modulos)`);
  };

  const exportFormat = (format) => {
    const res = exportPatchText({ patch: buildCurrentPatch(), catalog: specsById, format });
    downloadTextFile(res.filename, res.text);
    navbar.setSubtitle(res.warnings[0] || `Exportado ${res.filename}`);
  };

  const navbar = mountAbdmNavbar($('abdm-navbar-host'), {
    onInitPatch: () => loadPatchData(initFixture),
    onOpenPatch: () => fileInput.click(),
    onSavePatch: () => {
      const p = buildCurrentPatch();
      const slug = (p.metadata.name || 'patch').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'patch';
      downloadTextFile(`${slug}.abdmod`, stringifyAbdmod(p), 'application/json');
      navbar.setSubtitle(`Guardado ${slug}.abdmod`);
    },
    onExportAxp: () => exportFormat('axp'),
    onExportPd: () => exportFormat('pd'),
    onUndo: () => applySnapshotState(history.undo()?.state),
    onRedo: () => applySnapshotState(history.redo()?.state),
    onToggleAB: () => {
      const next = history.getStatus().activeSlot === 'B' ? 'A' : 'B';
      if (!history.switchSlot(next)) return;
      const raw = next === 'B' ? history.compareB : history.compareA;
      if (raw) applySnapshotState(history.deserialize(raw));
    },
    onCopyAB: () => { if (history.copyAtoB()) syncUi(); },
    onPanic: () => audioCtrl.panic(),
    onAddModule: openModal,
    onCabinetSkin: (skin) => { if (skin) { cabinetSkin = skin; syncUi(); } },
    onToggleNormalled: () => { showNormalled = !showNormalled; cableManager.setShowNormalled(showNormalled); },
    onToggleCables: () => cableManager.toggleCables(),
    onToggleDiag440: () => { diag440 = !diag440; audioCtrl.setDiagnostic440(diag440); syncUi(); },
  });

  const audioCtrl = createAudioController({
    toggleBtn: $('audio-toggle-btn'), panicBtn: $('panic-btn'), statusEl: $('audio-status'), mountEl,
    getRackState: () => ({ modules: allModules, cables: cableManager.cablesArray, specsById }),
  });

  function syncUi() {
    cabinet.setAttribute('data-cabinet-skin', cabinetSkin);
    mountEl.setAttribute('data-cables-hidden', String(cableManager.cablesHidden));
    activeJacks.clear();
    for (const c of cableManager.cables.values()) { if (!c.normalled || cableManager.showNormalled) { activeJacks.add(c.fromId); activeJacks.add(c.toId); } }
    for (const j of mountEl.querySelectorAll('[data-jack-id]')) j.style.setProperty('--jack-activity', activeJacks.has(j.getAttribute('data-jack-id')) ? '0.92' : '0.25');
    requestAnimationFrame(() => cableManager.render(svg, mountEl));
    navbar.updateState({ ...history.getStatus(), cabinetSkin, showNormalled, cablesHidden: cableManager.cablesHidden, diag440 });
  }

  const measureAvail = () => Math.max(360, stageEl.clientWidth - 96);

  function buildRows(availPx) {
    const rowHp = Math.max(24, Math.floor(availPx / 15));
    rowsWrap.replaceChildren();
    for (const rd of reflowRows(allModules, rowHp * 15, 380, 16)) {
      const row = el('div', 'rack-row-3u');
      row.style.minWidth = `${rowHp * 15}px`;
      row.append(el('div', 'rack-rail-top', { 'aria-hidden': 'true' }), el('div', 'rack-power-bus', { 'aria-hidden': 'true' }));
      for (const inst of rd.instances) {
        const spec = specsById.get(inst.moduleId);
        if (!spec) continue;
        row.append(renderModuleChassis({
          spec,
          instance: { ...inst, activeJacks, skin: inst.skin !== 'inherit' ? inst.skin : undefined },
          onParamChange: (pid, val, meta) => {
            const key = `${inst.instanceId}.${pid}`;
            if (meta?.phase === 'start') { history.beginGesture(key); return; }
            if (meta?.phase === 'end') return;
            inst.params[pid] = val;
            audioCtrl.setParam(inst.instanceId, inst.moduleId, pid, val);
            history.push(cloneState(allModules, cableManager.cablesArray), `param ${pid}`, { coalesceKey: meta?.phase === 'change' ? key : undefined, nowMs: Date.now() });
            syncUi();
          },
          onRemove: () => {
            const idx = allModules.findIndex((m) => m.instanceId === inst.instanceId);
            if (idx < 0) return;
            allModules.splice(idx, 1);
            const kept = cableManager.cablesArray.filter((c) => c.from.instance !== inst.instanceId && c.to.instance !== inst.instanceId);
            suppressAudioSync = true; cableManager.loadInitialState(kept, portTypes); suppressAudioSync = false;
            history.push(cloneState(allModules, kept), `borrar ${inst.instanceId}`, { nowMs: Date.now() });
            buildRows(measureAvail());
            audioCtrl.syncRack();
          },
        }));
      }
      row.append(el('div', 'rack-rail-bottom', { 'aria-hidden': 'true' }));
      rowsWrap.append(row);
    }
    cableManager.jackRegistry.refresh(mountEl);
    syncUi();
  }

  function applySnapshotState(state) {
    if (!state?.rack?.modules) return;
    suppressAudioSync = true;
    allModules.length = 0; allModules.push(...normalizeModules(state.rack.modules, specsById)); allModules.forEach(registerPorts);
    cableManager.loadInitialState(state.cables ?? [], portTypes);
    suppressAudioSync = false;
    buildRows(measureAvail());
    audioCtrl.syncRack();
  }

  cabinet.append(el('div', 'rack-cheeks', { 'aria-hidden': 'true' }), rowsWrap);
  mountEl.append(cabinet, svg);
  cableManager.attach();
  suppressAudioSync = true; cableManager.loadInitialState(initFixture.cables, portTypes); suppressAudioSync = false;
  history.init(cloneState(allModules, cableManager.cablesArray));
  bindPatchFileEvents(stageEl, fileInput, loadPatchData);

  let rafId = 0;
  const onResize = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => buildRows(measureAvail())); };
  window.addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(stageEl);
  buildRows(measureAvail());
  navbar.setSubtitle(`${patchMeta.name} (${allModules.length} modulos)`);
};

init().catch((err) => { console.error(err); });
