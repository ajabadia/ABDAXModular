import { t } from '../i18n/abdmI18n.mjs';
import { appendSelection, buildSelectionPreset, pruneSelection, validateSelection } from './selectionPreset.mjs';
import { downloadTextFile } from './rackState.mjs';

const pickFile = () => new Promise((resolve) => {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json,.selectionpreset.json';
  input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
  input.click();
});

export function createSelectionWiring({ allModules, cableManager, specsById, buildCurrentPatch, loadPatchData, getPatchName, notify, history, cloneState, macroMap, patchMetaRef }) {
  const onSaveSelection = () => {
    const ids = allModules.filter((m) => m.__selected).map((m) => m.instanceId);
    // fallback: DOM selection
    const domIds = ids.length ? ids : [...document.querySelectorAll('.module-chassis[data-selected="true"]')].map((el) => el.dataset.instanceId).filter(Boolean);
    if (!domIds.length) { notify?.(t('ctx.selectionNone'), 'warning'); return; }
    const name = `${getPatchName?.() || 'patch'}-sel${domIds.length}`;
    const text = buildSelectionPreset({ name, ids: domIds, allModules, cables: cableManager?.cablesArray ?? [] });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'selection';
    downloadTextFile(`${slug}.selectionpreset.json`, text, 'application/json');
    notify?.(t('ctx.presetSaved', { file: `${slug}.selectionpreset.json` }), 'success');
  };

  const onLoadSelection = async () => {
    const file = await pickFile();
    if (!file) return;
    const text = await file.text();
    const res = validateSelection(text, specsById);
    if (!res.ok) { notify?.(t('ctx.presetInvalid', { reason: res.detail ?? res.reason }), 'error'); return; }
    const pruned = pruneSelection(res.selection, specsById);
    if (!pruned.selection.modules.length) { notify?.(t('ctx.selectionEmpty'), 'error'); return; }
    if (pruned.missing.length) notify?.(t('ctx.selectionSkipped', { list: [...new Set(pruned.missing)].join(', ') }), 'warning');
    const merged = appendSelection(buildCurrentPatch?.(), pruned.selection);
    const applied = loadPatchData?.(JSON.stringify(merged.patch), { fileName: file.name, mode: 'replace' });
    if (applied?.ok === false) { notify?.(t('ctx.presetInvalid', { reason: 'patch' }), 'error'); return; }
    // select imported modules
    requestAnimationFrame(() => {
      const set = new Set(merged.addedIds);
      for (const el of document.querySelectorAll('.module-chassis[data-instance-id]')) {
        if (set.has(el.dataset.instanceId)) el.setAttribute('data-selected', 'true');
        else el.removeAttribute('data-selected');
      }
      const mount = document.getElementById('rack-mount');
      mount?.__abdmRackSelection?.setSelection?.(merged.addedIds);
    });
    notify?.(t('ctx.selectionLoaded', { n: merged.addedIds.length, file: file.name }), 'success');
  };

  return { onSaveSelection, onLoadSelection };
}
