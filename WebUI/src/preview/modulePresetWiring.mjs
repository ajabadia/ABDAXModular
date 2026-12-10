// Presets de modulo y de patch: se escriben en el directorio de trabajo del host o se descargan si
// no hay host. Recibe las dependencias de `app.mjs` (historial, patch, avisos) para que
// `moduleEditWiring` quede solo con las acciones sobre modulos.

import { t } from '../i18n/abdmI18n.mjs';
import { downloadTextFile } from './rackState.mjs';
import { PRESET_KINDS, buildPatchPreset, presetDir, presetFileName, validatePatchPreset } from '../io/presetStore.mjs';
import { listPresetFiles, readPresetFile, savePresetFile } from '../io/presetFiles.mjs';
import { createPresetPicker } from '../ui/presetPicker.mjs';
import { loadModulePreset, saveModulePreset } from './moduleEditActions.mjs';
import { appendSelection, buildSelectionPreset, pruneSelection, validateSelection } from './selectionPreset.mjs';

/** Aviso correspondiente a un preset de modulo rechazado. */
const presetFailure = (notify, res) => {
  if (res?.reason === 'wrongModule') return notify?.(t('ctx.presetWrongModule', { from: res.from, to: res.to }), 'warning');
  if (res?.reason === 'unknownModule') return notify?.(t('ctx.presetUnknownModule', { moduleId: res.moduleId }), 'error');
  if (res?.reason === 'unknownInstance') return notify?.(t('ctx.presetUnknownInstance', { instanceId: res.instanceId }), 'error');
  return notify?.(t('ctx.presetInvalid', { reason: res?.detail ?? res?.reason ?? '' }), 'error');
};

export function createModulePresetWiring({
  allModules, specsById, commit, notify,
  getBridge, getWorkingDirectory, buildCurrentPatch, loadPatchData, getPatchName,
  getCables, getSelectionIds, selectModules,
} = {}) {
  let picker = null;
  const presetPicker = () => (picker ??= createPresetPicker());

  // Cada tipo de preset tiene su subcarpeta dentro del directorio de trabajo; sin directorio
  // configurado (web recien abierta) o sin host que escriba, el fichero se descarga con el mismo
  // nombre. Asi los presets de modulo, de patch y las selecciones funcionan desde el primer uso.
  const writePreset = async (kind, baseName, text) => {
    const dir = presetDir(kind, getWorkingDirectory?.());
    const fileName = presetFileName(kind, baseName);
    if (!dir) {
      downloadTextFile(fileName, text, 'application/json');
      return notify?.(t('ctx.presetDownloaded', { file: fileName }), 'warning');
    }
    const res = await savePresetFile({ bridge: getBridge?.(), dir, fileName, text });
    if (res.ok) return notify?.(t('ctx.presetSaved', { file: `${dir}/${res.file ?? fileName}` }), 'success');
    if (res.reason === 'unavailable') {
      downloadTextFile(fileName, text, 'application/json');
      return notify?.(t('ctx.presetDownloaded', { file: fileName }), 'warning');
    }
    return notify?.(t('ctx.presetSaveFailed', { reason: res.error ?? t('notice.unknownReason') }), 'error');
  };

  const pickPresetFile = (onText) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (file) onText(file.name, await file.text());
    });
    document.body.append(input);
    input.click();
  };

  // Carga desde el directorio de trabajo: el host enumera la subcarpeta del tipo y se lee el
  // fichero elegido. Sin host que liste (WASM/estatico) queda el selector de fichero de siempre.
  const openStoredPreset = async (kind, onText) => {
    const dir = presetDir(kind, getWorkingDirectory?.());
    if (!dir) {
      const fileName = presetFileName(kind, 'preset');
      return notify?.(t('ctx.presetDownloaded', { file: fileName }), 'error');
    }
    const list = await listPresetFiles({ bridge: getBridge?.(), dir, suffix: PRESET_KINDS[kind].suffix });
    if (list.reason === 'unavailable') return pickPresetFile(onText);
    // Sin carpeta todavia (no se ha guardado ningun preset) la lista sale vacia, no como error.
    if (!list.ok && list.error !== 'missing_dir') return notify?.(t('ctx.presetListFailed', { reason: list.error ?? t('notice.unknownReason') }), 'error');
    presetPicker().open({
      kind, dir, files: list.ok ? list.files : [], onBrowse: () => pickPresetFile(onText),
      onPick: async (file) => {
        const read = await readPresetFile({ bridge: getBridge?.(), dir, fileName: file });
        if (!read.ok) return notify?.(t('ctx.presetLoadFailed', { reason: read.error ?? t('notice.unknownReason') }), 'error');
        onText(file, read.text);
      },
    });
  };

  // Importar un sub-patch: se poda al catalogo, se suma al patch actual (`mergeRackAppend`) y se
  // aplica con el cargador de patches, que deja una sola entrada de historial y sincroniza motor.
  const applySelection = (fileName, text) => {
    const res = validateSelection(text, specsById);
    if (!res.ok) return notify?.(t('ctx.presetInvalid', { reason: res.detail ?? res.reason }), 'error');
    const pruned = pruneSelection(res.selection, specsById);
    if (!pruned.selection.modules.length) return notify?.(t('ctx.selectionEmpty'), 'error');
    if (pruned.missing.length) notify?.(t('ctx.selectionSkipped', { list: [...new Set(pruned.missing)].join(', ') }), 'warning');
    const merged = appendSelection(buildCurrentPatch?.(), pruned.selection);
    const applied = loadPatchData?.(JSON.stringify(merged.patch), { fileName, mode: 'replace' });
    if (applied?.ok === false) return notify?.(t('ctx.presetInvalid', { reason: 'patch' }), 'error');
    selectModules?.(merged.addedIds);
    return notify?.(t('ctx.selectionLoaded', { n: merged.addedIds.length, file: fileName }), 'success');
  };

  return {
    onSaveModulePreset: (id) => {
      const json = saveModulePreset(id, allModules);
      if (!json) return notify?.(t('ctx.presetUnknownInstance', { instanceId: id }), 'error');
      return writePreset('module', id, json);
    },
    onLoadModulePreset: (id) => openStoredPreset('module', (fileName, text) => {
      const res = loadModulePreset(id, allModules, specsById, text);
      if (!res.ok) return presetFailure(notify, res);
      commit?.(`preset ${id}`, () => res);
      notify?.(t('ctx.presetLoaded', { file: fileName }), 'success');
    }),
    onSaveSelection: () => {
      const ids = getSelectionIds?.() ?? [];
      if (!ids.length) return notify?.(t('ctx.selectionNone'), 'warning');
      const name = `${getPatchName?.() || 'patch'}-sel${ids.length}`;
      return writePreset('selection', name, buildSelectionPreset({ name, ids, allModules, cables: getCables?.() ?? [] }));
    },
    // Importar = picker de fichero directo (el nombre del menu lo indica).
    onLoadSelection: () => pickPresetFile(applySelection),
    onSavePatchPreset: () => {
      const name = getPatchName?.() || 'patch';
      return writePreset('patch', name, buildPatchPreset({ name, patch: buildCurrentPatch?.() }));
    },
    onLoadPatchPreset: () => openStoredPreset('patch', (fileName, text) => {
      const res = validatePatchPreset(text, specsById);
      if (!res.ok) return notify?.(t('ctx.presetInvalid', { reason: res.detail }), 'error');
      loadPatchData?.(JSON.stringify(res.preset.patch), { fileName, mode: 'replace' });
      notify?.(t('ctx.presetLoaded', { file: fileName }), 'success');
    }),
  };
}
