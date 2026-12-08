// Cableado de las acciones por modulo: historial/DOM/motor los pone `app.mjs` via `commit`; la
// logica de negocio vive en moduleEditActions y los presets en modulePresetWiring.

import { t } from '../i18n/abdmI18n.mjs';
import { cablesToDelete, duplicateModule, duplicateModuleWithInputCables, duplicateModules, initModule, randomizeModule, toggleModuleBypass, toggleModulesBypass, withoutModules } from './moduleEditActions.mjs';
import { createModulePresetWiring } from './modulePresetWiring.mjs';
import { createSelectionWiring } from './selectionWiring.mjs';
import { mountRackSelection } from './rackSelection.mjs';
import { bindQuickInsert } from './quickInsert.mjs';
import { planCableInsert, sampleRenderedCables } from './cableInsert.mjs';
import { decodeWavHeaderAndSamples } from '../io/wavCodec.mjs';
import { loadScalaTuning } from './scalaTuningLoad.mjs';

// Handlers que la UI (navbar y menu contextual) consulta antes de que exista el cableado.
const DELEGATED = [
  'onRandomizeAll', 'onInitModule', 'onRandomizeModule', 'onDuplicateModule', 'onDuplicateModuleWithCables',
  'onInsertOnCable', 'onToggleBypass', 'onLoadModulePreset', 'onSaveModulePreset', 'onLoadModuleSample', 'onSavePatchPreset', 'onLoadPatchPreset',
  'onLoadScalaTuning', 'onResetScalaTuning',
  'onSaveSelection', 'onLoadSelection',
];

/** Despachadores diferidos: `app.mjs` crea el cableado al final del init y la UI los consulta aqui. */
export const deferredModuleEditHandlers = (ref) => Object.fromEntries(DELEGATED.map((name) => [name, (...args) => ref.current?.[name](...args)]));

export function createModuleEditWiring({
  mountEl, allModules, specsById, registerPorts, portTypes, cableManager,
  commit, notify, getBridge, getWorkingDirectory, buildCurrentPatch, loadPatchData, getPatchName, onInsertAt, onSelectionChange, onSetModuleSample,
} = {}) {
  const lastModuleId = { current: null };
  // Browser de modulos en hueco (el arrastre con modificador ya lo instala app.mjs antes de attach).
  bindQuickInsert({ rowsWrap: mountEl?.querySelector?.('.rack-rows') ?? null, getModules: () => allModules, onInsertAt });
  mountEl?.addEventListener('pointerdown', (e) => {
    const hit = e.target?.closest?.('[data-instance-id]');
    if (hit?.dataset?.instanceId) lastModuleId.current = hit.dataset.instanceId;
  }, true);

  // Copia el modulo (opcionalmente con sus cables de entrada) en una sola entrada de historial.
  const duplicate = (id, withInputCables) => {
    const res = withInputCables
      ? duplicateModuleWithInputCables(id, allModules, specsById, cableManager?.cablesArray ?? [])
      : { clone: duplicateModule(id, allModules, specsById), cables: [] };
    const clone = res?.clone;
    if (!clone) return null;
    registerPorts?.(clone);
    if (cableManager) cableManager.portTypes = new Map(portTypes);
    for (const c of res.cables) cableManager?.createCable(`${c.from.instance}.${c.from.port}`, `${c.to.instance}.${c.to.port}`, c.color);
    lastModuleId.current = clone.instanceId;
    return commit?.(`duplicar ${id}`, () => clone);
  };

  // Seleccion multiple de modulos y cables: el lote entra en historial y motor por el mismo
  // `commit` de app.mjs, asi que borrar diez cables deja una sola entrada de Undo.
  const selection = mountRackSelection({
    mountEl,
    getModules: () => allModules,
    getCables: () => cableManager?.cablesArray ?? [],
    getCableSamples: () => sampleRenderedCables(cableManager),
    onSelectionChange,
    onDelete: ({ modules, cables }) => {
      const doomed = cablesToDelete(cableManager?.cablesArray ?? [], { modules, cables });
      const keep = withoutModules(allModules, modules);
      if (!doomed.length && keep.length === allModules.length) return null;
      const label = `borrar ${modules.length} modulos${cables.length ? ` + ${cables.length} cables` : ''}`;
      return commit?.(label, () => {
        for (const cableId of doomed) cableManager?.disconnectCable?.(cableId);
        if (keep.length !== allModules.length) { allModules.length = 0; allModules.push(...keep); }
        selection.setCables([]);
        selection.setSelection([]);
        return doomed;
      });
    },
  });
  if (selection) mountEl.__abdmRackSelection = selection;

  const onDuplicateSelection = () => {
    const ids = selection?.ids?.() ?? [];
    if (!ids.length) return null;
    return commit?.(`duplicar ${ids.length} modulos`, () => {
      const clones = duplicateModules(ids, allModules, specsById);
      if (!clones.length) return null;
      if (cableManager) cableManager.portTypes = new Map(portTypes);
      for (const clone of clones) registerPorts?.(clone);
      selection?.setSelection?.(clones.map((clone) => clone.instanceId));
      lastModuleId.current = clones[clones.length - 1].instanceId;
      return clones;
    });
  };

  return {
    ...createModulePresetWiring({ allModules, specsById, commit, notify, getBridge, getWorkingDirectory, buildCurrentPatch, loadPatchData, getPatchName, getCables: () => cableManager?.cablesArray ?? [], getSelectionIds: () => selection?.ids?.() ?? [], selectModules: (ids) => selection?.setSelection?.(ids) }),
    onInitModule: (id) => commit?.(`init ${id}`, () => initModule(id, allModules, specsById)),
    onLoadModuleSample: (id) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.wav,audio/wav'; inp.style.display = 'none';
      inp.addEventListener('change', async () => {
        const f = inp.files?.[0]; inp.remove(); if (!f) return;
        try {
          const decoded = decodeWavHeaderAndSamples(await f.arrayBuffer());
          const left = decoded.channels?.[0];
          if (!left?.length) throw new Error('sin muestras');
          const right = decoded.channels?.[1] ?? left;
          onSetModuleSample?.(id, { left, right, sampleRate: decoded.sampleRate, fileName: f.name });
          commit?.(`wav ${id}`, () => { const m = allModules.find((x) => x.instanceId === id); if (m) m.sampleName = f.name; return m; });
          notify?.(t('ctx.wavLoaded', { file: f.name, sr: decoded.sampleRate }), 'success');
        } catch (err) {
          notify?.(t('ctx.wavLoadFailed', { reason: err?.message ?? String(err) }), 'error');
        }
      });
      document.body.append(inp); inp.click();
    },
    onLoadScalaTuning: (id) => {
      loadScalaTuning({
        onApply: ({ tuningName, tuningTable }) => {
          const applied = commit?.(`scala ${id}`, () => {
            const m = allModules.find((x) => x.instanceId === id && x.moduleId === 'quantizer');
            if (!m) return null;
            m.tuningName = tuningName; m.tuningTable = tuningTable;
            return m;
          });
          if (applied) notify?.(t('ctx.scalaLoaded', { tuning: tuningName }), 'success');
        },
        onError: (err) => notify?.(t('ctx.scalaLoadFailed', { reason: err?.message ?? String(err) }), 'error'),
      });
    },
    onResetScalaTuning: (id) => commit?.(`reset tuning ${id}`, () => {
      const m = allModules.find((x) => x.instanceId === id && x.moduleId === 'quantizer');
      if (!m || (!m.tuningName && !m.tuningTable)) return null;
      delete m.tuningName; delete m.tuningTable;
      return m;
    }),
    onToggleBypass: (id) => {
      const sel = selection?.ids?.() ?? [];
      if (sel.length && (!id || sel.includes(id))) return commit?.('bypass seleccion', () => toggleModulesBypass(sel, allModules));
      return id ? commit?.(`bypass ${id}`, () => toggleModuleBypass(id, allModules)) : null;
    },
    onRandomizeModule: (id) => commit?.(`randomize ${id}`, () => randomizeModule(id, allModules, specsById)),
    // Randomize-all usa el mismo camino por modulo y deja una sola entrada de historial.
    onRandomizeAll: () => commit?.('randomize all', () => {
      const changed = allModules.map((m) => m.instanceId).filter((id) => randomizeModule(id, allModules, specsById));
      return changed.length ? changed : null;
    }),
    onDuplicateModule: (id) => duplicate(id, false),
    // Duplicar con cables de entrada: replica cada cable cuyo destino es el modulo original.
    onDuplicateModuleWithCables: (id) => duplicate(id, true),
    // Auto-insercion sobre un cable: recablea A -> nuevo -> B en una sola entrada de historial.
    onInsertOnCable: (instanceId, cableId) => {
      const cable = cableManager?.cables?.get?.(cableId);
      const inst = allModules.find((m) => m.instanceId === instanceId);
      const plan = planCableInsert({ cable, instanceId, spec: specsById?.get(inst?.moduleId), signalType: portTypes?.get(cable?.fromId) });
      if (!plan) return notify?.(t('ctx.cableInsertNoPorts', { moduleId: inst?.moduleId ?? instanceId }), 'warning');
      if (cableManager?.findCableByTo?.(`${instanceId}.${plan.inputId}`)) return notify?.(t('ctx.cableInsertBusyPort', { instance: instanceId, port: plan.inputId }), 'warning');
      return commit?.(`insertar ${instanceId}`, () => {
        cableManager?.disconnectCable?.(cable.id);
        for (const link of plan.links) cableManager?.createCable?.(link.fromId, link.toId);
        return plan;
      });
    },
    getLastModuleId: () => lastModuleId.current,
    getSelectionIds: () => selection?.ids?.() ?? [],
    onDuplicateSelection,
  };
}
