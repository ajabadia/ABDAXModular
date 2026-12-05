import '../../../../ABDShared/Assets/styles/components/buttons.css';
import '../../../../ABDShared/Assets/styles/components/controls.css';
import '../../../../ABDShared/Assets/styles/components/widgets.css';
import '../../../../ABDShared/Components/PerformanceDeck/performanceDeck.css';
import '../../../../ABDShared/Components/PerformanceDeck/performanceParamPicker.css';
import { PerformanceDeck } from '../../../../ABDShared/Components/PerformanceDeck/performanceDeck.js';

const TECH_PARAM_IDS = new Set([
  'channel', 'voices', 'bend_range', 'sync_host', 'dc_coupling',
  'flipflop_mode', 'use_internal', 'monitor', 'limiter', 'tonic', 'scale',
]);

const buildRackDeckSpec = () => {
  const parameters = [];
  const mods = [...document.querySelectorAll('.module-chassis[data-instance-id]')];
  const counts = {};
  for (const m of mods) counts[m.dataset.moduleId || ''] = (counts[m.dataset.moduleId || ''] || 0) + 1;
  const seen = {};
  const groupNames = new Map();
  for (const m of mods) {
    const mid = m.dataset.moduleId || '';
    const base = m.querySelector('.mod-header__name, .mod-header-title, .mod-title')?.textContent?.trim() || m.dataset.instanceId || 'Rack';
    seen[mid] = (seen[mid] || 0) + 1;
    groupNames.set(m.dataset.instanceId, counts[mid] > 1 ? `${base} #${seen[mid]}` : base);
  }
  for (const el of document.querySelectorAll('.preview-ctrl[data-param-id]')) {
    const id = el.dataset.paramId;
    if (!id) continue;
    const paramKey = id.split(':')[1] || id;
    if (TECH_PARAM_IDS.has(paramKey) || el.querySelector('select, input[type="checkbox"]')) continue;
    const mod = el.closest('[data-instance-id]');
    const group = groupNames.get(mod?.dataset.instanceId) || mod?.dataset.instanceId || 'Rack';
    const moduleId = mod?.dataset.moduleId || '';
    const name = el.querySelector('.preview-ctrl__label, label')?.textContent?.trim() || paramKey;
    parameters.push({ id, name, shortName: name.slice(0, 12).toUpperCase(), group, moduleId, type: 'continuous', automatable: true, min: 0, max: 1, default: 0.5 });
  }
  return { id: 'abd_modular_rack', name: 'ABDAXModular Rack', parameters };
};

const ensurePulseStyle = () => {
  if (document.getElementById('abdm-deck-pulse-style')) return;
  const s = document.createElement('style');
  s.id = 'abdm-deck-pulse-style';
  s.textContent = `
    @keyframes abdm-pulse-red { 0%,100% { box-shadow: 0 0 0 0 rgba(239,68,68,.55); border-color: #ef4444; color: #fca5a5; } 50% { box-shadow: 0 0 12px 2px rgba(239,68,68,.85); } }
    @keyframes abdm-pulse-amber { 0%,100% { box-shadow: 0 0 0 0 rgba(245,158,11,.55); border-color: #f59e0b; color: #fcd34d; } 50% { box-shadow: 0 0 12px 2px rgba(245,158,11,.85); } }
    .abd-perf-deck [data-act="edit"].abdm-deck-edit--empty { animation: abdm-pulse-red 1.3s ease-in-out infinite; }
    .abd-perf-deck [data-act="edit"].abdm-deck-edit--partial { animation: abdm-pulse-amber 1.5s ease-in-out infinite; }
  `;
  document.head.appendChild(s);
};

export function mountAbdmDeckSurface({ audioCtrl } = {}) {
  const btn = document.getElementById('abdm-deck-btn');
  if (!btn || btn.dataset.deckBound === '1') return null;
  btn.dataset.deckBound = '1';
  ensurePulseStyle();

  let deck = null;
  let lastSpec = null;
  let pendingState = null;
  const syncEditPulse = () => {
    const editBtn = deck?.el?.querySelector('[data-act="edit"]');
    if (!editBtn || !deck?.map) return;
    const slots = Array.isArray(deck.map.macros) ? deck.map.macros : [];
    const assigned = slots.filter((m) => m && m.enabled && m.targets?.[0]?.paramId).length;
    editBtn.classList.toggle('abdm-deck-edit--empty', assigned === 0);
    editBtn.classList.toggle('abdm-deck-edit--partial', assigned > 0 && assigned < slots.length);
  };

  const syncMacros = (map) => {
    if (!map?.macros) return;
    for (let i = 0; i < Math.min(20, map.macros.length); i++) {
      const m = map.macros[i];
      const fullId = m?.enabled ? m.targets?.[0]?.paramId : '';
      const [instanceId, paramId] = String(fullId || '').split(':');
      const pSpec = lastSpec?.parameters?.find((p) => p.id === fullId);
      if (instanceId && paramId) audioCtrl?.assignMacro?.(i + 1, instanceId, pSpec?.moduleId || '', paramId);
      else audioCtrl?.assignMacro?.(i + 1, '', '', '');
    }
  };

  audioCtrl?.onMacroValues?.((updates) => {
    if (!deck || !Array.isArray(updates)) return;
    for (const u of updates) {
      const idx = Number(u.macroIndex) - 1;
      if (idx >= 0 && idx < 22) deck.setSlotValue?.(idx, Number(u.value ?? 0));
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!deck?.learnTarget) return;
    const ctrl = e.target?.closest?.('.preview-ctrl[data-param-id]');
    if (ctrl?.dataset.paramId) deck.completeLearn?.(ctrl.dataset.paramId);
  }, true);

  btn.addEventListener('click', () => {
    if (deck?.isOpen) { deck.close(); return; }
    lastSpec = buildRackDeckSpec();
    if (!deck) {
      deck = new PerformanceDeck(document.body, {
        spec: lastSpec,
        ...(pendingState?.map ? { map: pendingState.map, values: pendingState.values || {} } : {}),
        layout: 'modeless',
        domPrefix: 'abdm-deck',
        inlineEdit: true,
        expandableRows: true,
        hasVoiceLimit: false,
        hasStickToolbar: true,
        stickOptions: { variant: 'nuke-orb', size: 200, hasRecorder: false, showHeader: false, showLayers: false, readout: true },
        onMapChange: (nextMap) => { syncMacros(nextMap); requestAnimationFrame(syncEditPulse); },
        onParamChange: (fullId, normVal, slotIdx) => {
          const domCtrl = document.querySelector(`[data-param-id="${fullId}"]`);
          const phys = domCtrl?._fromNorm ? domCtrl._fromNorm(normVal) : normVal;
          domCtrl?._syncExternal?.(phys);
          if (slotIdx >= 0 && slotIdx < 16 && (deck?.map?.macros?.[slotIdx]?.targets?.length ?? 0) <= 1) {
            audioCtrl?.setMacroValue?.(slotIdx + 1, normVal);
            if (audioCtrl?.isNative?.()) return;
          }
          const [instanceId, paramId] = String(fullId || '').split(':');
          const pSpec = lastSpec?.parameters?.find((p) => p.id === fullId);
          if (instanceId && paramId) audioCtrl?.setParam?.(instanceId, pSpec?.moduleId || '', paramId, phys);
        },
      });
      deck.el.addEventListener('contextmenu', (ev) => {
        const card = ev.target?.closest?.('[data-slot-card]');
        if (!card) return;
        ev.preventDefault();
        ev.stopPropagation();
        const slotIdx = Number(card.dataset.slotCard);
        if (Number.isInteger(slotIdx) && slotIdx >= 0) {
          window.__abdmArmMidiLearn?.({ kind: 'deck', slotIdx }, `Deck Slot ${slotIdx + 1}`);
        }
      });
      deck.el.addEventListener('click', () => requestAnimationFrame(syncEditPulse));
    } else {
      deck.setEngineContext?.({ spec: lastSpec });
    }
    deck.open();
    requestAnimationFrame(syncEditPulse);
  });

  (window.__abdmSurfaces ??= {}).deck = {
    exportState: () => (deck?.map ? { map: deck.map, values: deck.values || {} } : pendingState),
    importState: (s) => {
      pendingState = s || null;
      if (!deck) return;
      if (s?.map) deck.setEngineContext?.({ map: s.map, values: s.values || {} });
      else { lastSpec = buildRackDeckSpec(); deck.setEngineContext?.({ spec: lastSpec, map: null, values: {} }); }
      requestAnimationFrame(syncEditPulse);
    },
    setSlotValue: (idx, v) => deck?.setSlotValue?.(idx, v),
  };
  return { getDeck: () => deck };
}
