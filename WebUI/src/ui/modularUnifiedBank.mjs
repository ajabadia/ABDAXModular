/**
 * @file modularUnifiedBank.mjs
 * @brief Adaptador Zero-Iframe para ABDAXModular sobre openUniversalBankManager y Workspace compartido.
 */

import '@abdsynths/shared/styles/components/modal-dialog.css';
import '@abdsynths/shared/components/BankManager/unifiedBank.css';
import { openUniversalBankManager } from '@abdsynths/shared/components';
import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import eurorackCoverUrl from '@abdsynths/shared/assets/models/generic-eurorack.webp';
import {
  bytesToBase64,
  classifyBank,
  createFormatImporterRegistry,
  encodeCoverToWebpDataUrl,
  scanWorkspace,
} from '@abdsynths/bank-manager-workspace';
import {
  MODULAR_BUILT_IN_BANKS,
  MODULAR_SLOT_LIMIT,
  createNewModularBank,
  deleteModularBank,
  exportModularBank,
  exportModularPreset,
  readModularBankPatches,
  saveCurrentRackToBank,
  swapModularUserPresets,
  updateModularUserPreset,
} from './modularBankIoAdapter.mjs';

export function createModularUnifiedBankController({
  getRackState,
  onNotice,
  initialBuiltInId = '',
  driver: customDriver,
  locale = 'es',
} = {}) {
  const modelCatalog = [{
    modelId: 'abd-modular',
    brand: 'ABDSynths',
    modelName: 'ABDModular',
    compatibleModels: ['abd-modular'],
    brandLogoUrl: '',
    modelCoverUrl: eurorackCoverUrl,
  }];
  const scopeModels = ['abd-modular'];
  const driver = customDriver || createWorkspaceStorageDriver();
  const registry = createFormatImporterRegistry();

  const builtInBanks = MODULAR_BUILT_IN_BANKS.map((b) => ({
    relPath: `__builtin__/${b.id}`,
    legacyBankId: b.id,
    fixtureUrl: b.fixtureUrl,
    name: b.name,
    modelId: 'abd-modular',
    brand: 'ABDSynths',
    modelName: 'ABDModular',
    slotLimit: MODULAR_SLOT_LIMIT,
    origin: 'official',
    author: 'ABDSynths',
    tags: b.tags,
    presetFormat: 'native',
    isBuiltIn: true,
  }));

  let handle = null;
  const setStatus = (msg) => { handle?.modal?.setStatus?.(msg); };
  const refresh = async () => {
    try {
      handle?.modal?.setWorkspaceData?.(await scanWorkspace({ driver, registry, scopeModels, modelCatalog }));
    } catch (err) {
      setStatus(`Workspace scan error: ${err?.message || 'failed'}`);
    }
  };

  const importFilesToInbox = async (files) => {
    const list = Array.from(files || []);
    for (const f of list) {
      await driver.writeFileAtomic(`_inbox/${f.name}`, bytesToBase64(new Uint8Array(await f.arrayBuffer())), 'base64');
    }
    await refresh();
    if (list.length) setStatus(`Imported ${list.length} file(s)`);
  };

  const open = () => {
    if (handle) return;
    handle = openUniversalBankManager({
      hostModel: 'abd-modular',
      modelId: 'abd-modular',
      scopeModels,
      bankSlotLimit: MODULAR_SLOT_LIMIT,
      title: 'ABDAXModular — Bank Manager',
      zeroIframe: true,
      lockModel: true,
      hardwareTargets: [],
      hardwareContracts: [],
      modelCatalog,
      modelCoverUrl: eurorackCoverUrl,
      models: [{ id: 'abd-modular', name: 'ABDSynths — ABDModular' }],
      builtInBanks,
      selectedBankRel: initialBuiltInId ? `__builtin__/${initialBuiltInId}` : undefined,
      getBankPresets: (bank) => readModularBankPatches(driver, bank),
      locale,
      encodeCover: encodeCoverToWebpDataUrl,
      onRefresh: refresh,
      onPickFolder: async () => {
        try { await driver.pickBanksRootDir?.(); await refresh(); } catch { /* cancelled */ }
      },
      onLoadSlot: (preset) => {
        const loader = document.getElementById('rack-mount')?.__abdmLoadPatch;
        const patchObj = preset?.patchData?.patch || preset?.patchData;
        if (loader && patchObj) {
          loader(JSON.stringify(patchObj));
          const msg = `Loaded ${preset?.name || 'patch'}`;
          setStatus(msg);
          onNotice?.(msg, 'success');
        }
      },
      onSaveBank: async () => {
        const bank = handle?.modal?.view?.getSelectedBank?.();
        const rel = await saveCurrentRackToBank({ bank, getRackState, driver, refresh, setStatus });
        if (rel) await handle?.modal?.selectBank?.(rel);
      },
      onNewBank: async () => {
        const rel = await createNewModularBank({ driver, refresh, setStatus });
        if (rel) await handle?.modal?.selectBank?.(rel);
        return rel;
      },
      onDeleteBank: (bank) => deleteModularBank({ bank, driver, refresh, setStatus }),
      onExportBank: (bank, presets) => exportModularBank({ bank, presets, setStatus }),
      onExportPreset: (preset, slotIdx) => exportModularPreset({ preset, slotIdx, setStatus }),
      onEditPreset: (bank, slotIdx, patchUpdate) => updateModularUserPreset({ bank, slotIdx, patchUpdate, driver, refresh, setStatus }),
      onSwapPresets: (bank, fromIdx, toIdx) => swapModularUserPresets({ bank, fromIdx, toIdx, driver, refresh, setStatus }),
      onDropFiles: importFilesToInbox,
      onImport: () => new Promise((resolve) => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.accept = '.abdbank,.abdmodbank,.json,.abdmod';
        inp.onchange = async () => { await importFilesToInbox(inp.files); resolve(); };
        inp.click();
      }),
      onSaveProperties: async (payload, bank) => {
        await classifyBank({
          driver,
          relPath: bank.relPath,
          metadata: { ...payload, modelId: 'abd-modular', brand: 'ABDSynths', modelName: 'ABDModular', kind: bank.kind || 'Banks' },
          moveFile: payload.moveFile,
        });
        await refresh();
      },
      onClassifyUnclassified: async (item, payload) => {
        await classifyBank({
          driver,
          relPath: item.relPath,
          metadata: { ...payload, modelId: 'abd-modular', brand: 'ABDSynths', modelName: 'ABDModular', kind: 'Banks' },
          moveFile: payload.moveFile !== false,
        });
        await refresh();
      },
      onOrganize: async (items) => {
        for (const b of items || []) {
          await classifyBank({
            driver,
            relPath: b.relPath,
            metadata: { modelId: 'abd-modular', brand: 'ABDSynths', modelName: 'ABDModular', kind: b.kind || 'Banks', origin: b.origin || 'User', libraryName: b.libraryName },
            moveFile: true,
          });
        }
        await refresh();
      },
      onClose: () => { handle = null; },
    });
    refresh();
  };

  return {
    open,
    close: () => { if (!handle) return; const h = handle; handle = null; h.close(); },
    isOpen: () => handle !== null,
  };
}

export function openModularUnifiedBankModal(options = {}) {
  const ctrl = createModularUnifiedBankController(options);
  ctrl.open();
  return ctrl;
}
