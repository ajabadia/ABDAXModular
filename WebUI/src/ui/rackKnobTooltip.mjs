import { attachUnitKitTooltip } from '@abdsynths/shared/components';
import { t, paramLabel } from '../i18n/abdmI18n.mjs';
import { formatParamValue } from '../preview/autoFaceplate.mjs';
import { moduleDisplayName } from '../preview/uiFaceplate.mjs';
import { findMacroForParam } from './macroContextMenu.mjs';
import { createModuleHelpModal } from './moduleHelpModal.mjs';

export function mountRackKnobTooltip({ mountEl, getModules, getSpecsById, getMacroMap } = {}) {
  const resolveMeta = (compoundId) => {
    const idx = String(compoundId || '').indexOf(':');
    if (idx <= 0) return null;
    const instanceId = compoundId.slice(0, idx);
    const paramId = compoundId.slice(idx + 1);
    const inst = getModules?.()?.find((m) => m.instanceId === instanceId);
    const spec = inst ? getSpecsById?.()?.get(inst.moduleId) : null;
    const def = spec?.params?.[paramId];
    if (!def) return null;

    const current = inst.params?.[paramId] ?? def.default;
    const modName = moduleDisplayName(spec);
    const macroNum = findMacroForParam(getMacroMap?.(), instanceId, paramId);
    const rows = [
      { key: t('macros.range'), val: `${formatParamValue(def, def.min)} .. ${formatParamValue(def, def.max)}` },
      { key: t('macros.defaultLabel'), val: formatParamValue(def, def.default) },
    ];
    if (macroNum > 0) rows.push({ key: t('macros.vst3Macro'), val: `M${macroNum}`, tone: 'accent' });

    return {
      title: `${modName} · ${paramLabel(def.label)}`,
      value: formatParamValue(def, current),
      rows,
    };
  };

  const tooltip = attachUnitKitTooltip(mountEl, { showDelay: 180, hideDelay: 100, resolveMeta });
  const headerTooltip = attachUnitKitTooltip(mountEl, {
    selector: '.mod-header__name',
    getId: (el) => el.closest('[data-module-id]')?.getAttribute('data-module-id') || '',
    showDelay: 220,
    hideDelay: 100,
    resolveMeta: (moduleId) => {
      const spec = getSpecsById?.()?.get(moduleId);
      if (!spec) return null;
      const pKey = `palette.profiles.${spec.export.profile}`;
      const pTxt = t(pKey);
      return {
        title: moduleDisplayName(spec),
        image: `/assets/modules/${spec.id}.webp`,
        rows: [{ key: `${spec.metadata.rack.hp} HP`, val: pTxt === pKey ? spec.export.profile : pTxt }],
        description: spec.metadata.description ?? '',
      };
    },
  });

  const helpModal = createModuleHelpModal({ getSpecsById });
  mountEl?.addEventListener('click', (e) => {
    const titleEl = e.target?.closest?.('.mod-header__name');
    const modId = titleEl?.closest?.('[data-module-id]')?.getAttribute('data-module-id');
    if (modId) { headerTooltip.hide(); helpModal.open(modId); }
  });

  return {
    updateLive(instanceId, moduleId, paramId, value) {
      const def = getSpecsById?.()?.get(moduleId)?.params?.[paramId];
      if (def) tooltip.updateLive(`${instanceId}:${paramId}`, formatParamValue(def, value));
    },
    hide: () => { tooltip.hide(); headerTooltip.hide(); },
    destroy: () => { tooltip.destroy(); headerTooltip.destroy(); helpModal.destroy(); },
  };
}
