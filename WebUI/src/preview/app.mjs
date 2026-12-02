import { renderModuleChassis } from './autoFaceplate.mjs';
import { reflowRows } from './rackReflow.mjs';
import { PatchCableManager } from '../rack-kit/cables/patchCableManager.mjs';
import { HistoryManager } from './historyManager.mjs';
import { renderModulePaletteModal } from './modulePalette.mjs';
import { createAudioController } from './audioController.mjs';
import { MODULE_IDS, DEMO_EXTRAS, el, fetchJson, cloneState, nextInstanceId, normalizeModules } from './rackState.mjs';

export const init = async () => {
  const $ = (id) => document.getElementById(id);
  const statusEl = $('patch-status');
  const stageEl = document.querySelector('.preview-stage');
  const mountEl = $('rack-mount');
  const skinSelect = $('cabinet-skin');
  const normalledBtn = $('toggle-normalled');
  const cablesBtn = $('toggle-cables');
  const undoBtn = $('undo-btn');
  const redoBtn = $('redo-btn');
  const abBtn = $('ab-btn');
  const abCopyBtn = $('ab-copy-btn');

  const [patch, ...specs] = await Promise.all([
    fetchJson('/specs/fixtures/classic_mono_bass.abdmod'),
    ...MODULE_IDS.map((id) => fetchJson(`/specs/modules/${id}.module.json`)),
  ]);

  const specsById = new Map(specs.map((s) => [s.id, s]));
  const activeJacks = new Set();
  const portTypes = new Map();
  let cabinetSkin = patch.engine?.rackSkin || 'moog';
  let showNormalled = true;
  let suppressAudioSync = false;

  const allModules = normalizeModules([...patch.rack.modules, ...DEMO_EXTRAS], specsById);
  const registerPorts = (inst) => {
    for (const p of specsById.get(inst.moduleId)?.ports ?? []) portTypes.set(`${inst.instanceId}.${p.id}`, p.type);
  };
  allModules.forEach(registerPorts);

  const cabinet = el('div', 'rack-cabinet', { 'data-cabinet-skin': cabinetSkin, 'data-force-cabinet-skin': 'false' });
  const rowsWrap = el('div', 'rack-rows');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'preview-cable-svg');

  const history = new HistoryManager({ maxSteps: 64, coalesceMs: 350 });
  const cableManager = new PatchCableManager({
    svg,
    rackWrap: mountEl,
    onStateChange: () => { syncToolbar(); if (!suppressAudioSync) audioCtrl.syncRack(); },
  });

  const audioCtrl = createAudioController({
    toggleBtn: $('audio-toggle-btn'),
    panicBtn: $('panic-btn'),
    statusEl: $('audio-status'),
    mountEl,
    getRackState: () => ({ modules: allModules, cables: cableManager.cablesArray, specsById }),
  });

  function syncToolbar() {
    skinSelect.value = cabinetSkin;
    cabinet.setAttribute('data-cabinet-skin', cabinetSkin);
    normalledBtn.setAttribute('aria-pressed', String(showNormalled));
    normalledBtn.textContent = showNormalled ? 'Normalled: Visibles' : 'Normalled: Ocultos';
    cablesBtn.setAttribute('aria-pressed', String(!cableManager.cablesHidden));
    mountEl.setAttribute('data-cables-hidden', String(cableManager.cablesHidden));
    activeJacks.clear();
    for (const c of cableManager.cables.values()) {
      if (c.normalled && !cableManager.showNormalled) continue;
      activeJacks.add(c.fromId);
      activeJacks.add(c.toId);
    }
    for (const j of mountEl.querySelectorAll('[data-jack-id]')) {
      j.style.setProperty('--jack-activity', activeJacks.has(j.getAttribute('data-jack-id')) ? '0.92' : '0.25');
    }
    requestAnimationFrame(() => cableManager.render(svg, mountEl));
    const st = history.getStatus();
    undoBtn.disabled = !st.canUndo;
    redoBtn.disabled = !st.canRedo;
    abBtn.setAttribute('aria-pressed', String(st.activeSlot === 'B'));
    abCopyBtn.disabled = !st.hasCompareB;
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
            history.push(cloneState(allModules, cableManager.cablesArray), `param ${pid}`, {
              coalesceKey: meta?.phase === 'change' ? key : undefined,
              nowMs: Date.now(),
            });
            syncToolbar();
          },
          onRemove: () => {
            const idx = allModules.findIndex((m) => m.instanceId === inst.instanceId);
            if (idx < 0) return;
            allModules.splice(idx, 1);
            const kept = cableManager.cablesArray.filter((c) => c.from.instance !== inst.instanceId && c.to.instance !== inst.instanceId);
            suppressAudioSync = true;
            cableManager.loadInitialState(kept, portTypes);
            suppressAudioSync = false;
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
    syncToolbar();
  }

  function applySnapshotState(state) {
    if (!state?.rack?.modules) return;
    suppressAudioSync = true;
    allModules.length = 0;
    allModules.push(...normalizeModules(state.rack.modules, specsById));
    allModules.forEach(registerPorts);
    cableManager.loadInitialState(state.cables ?? [], portTypes);
    suppressAudioSync = false;
    buildRows(measureAvail());
    audioCtrl.syncRack();
  }

  cabinet.append(el('div', 'rack-cheeks', { 'aria-hidden': 'true' }), rowsWrap);
  mountEl.append(cabinet, svg);
  cableManager.attach();
  suppressAudioSync = true;
  cableManager.loadInitialState(patch.cables, portTypes);
  suppressAudioSync = false;
  history.init(cloneState(allModules, cableManager.cablesArray));

  skinSelect.addEventListener('change', () => { cabinetSkin = skinSelect.value; syncToolbar(); });
  normalledBtn.addEventListener('click', () => { showNormalled = !showNormalled; cableManager.setShowNormalled(showNormalled); });
  cablesBtn.addEventListener('click', () => cableManager.toggleCables());
  $('add-module').addEventListener('click', () => {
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
  });

  undoBtn.addEventListener('click', () => applySnapshotState(history.undo()?.state));
  redoBtn.addEventListener('click', () => applySnapshotState(history.redo()?.state));
  abBtn.addEventListener('click', () => {
    const nextSlot = abBtn.getAttribute('aria-pressed') === 'true' ? 'A' : 'B';
    if (!history.switchSlot(nextSlot)) return;
    const raw = nextSlot === 'B' ? history.compareB : history.compareA;
    if (raw) applySnapshotState(history.deserialize(raw));
  });
  abCopyBtn.addEventListener('click', () => { if (history.copyAtoB()) syncToolbar(); });

  let rafId = 0;
  const onResize = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => buildRows(measureAvail())); };
  window.addEventListener('resize', onResize);
  new ResizeObserver(onResize).observe(stageEl);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undoBtn.click(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redoBtn.click(); }
  });

  buildRows(measureAvail());
  statusEl.textContent = `${patch.metadata.name} · reflow responsive 3U · ${allModules.length} modulos`;
};

init().catch((err) => { const se = document.getElementById('patch-status'); if (se) se.textContent = `Error: ${err.message}`; });
