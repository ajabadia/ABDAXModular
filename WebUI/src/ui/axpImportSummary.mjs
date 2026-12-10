import { t } from '../i18n/abdmI18n.mjs';

const FORMAT_INFO = {
  axp: { ext: '.axp', titleKey: 'importModal.axpTitle', badge: 'AXP' },
  pd: { ext: '.pd', titleKey: 'importModal.pdTitle', badge: 'PD' },
  pch: { ext: '.pch', titleKey: 'importModal.pchTitle', badge: 'PCH' },
};

/** Un texto .pch o .pd presente decide el formato; en caso contrario .axp. */
export function detectImportFormat(pdText, pchText) {
  if (typeof pchText === 'string') return 'pch';
  return typeof pdText === 'string' ? 'pd' : 'axp';
}

const countBy = (items) => {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count }));
};
const withCount = (label, count) => (count > 1 ? `${label} (${count})` : label);
const listGroups = (groups, key) => groups.map((g) => withCount(g[key], g.count)).join(', ');

/** Resumen puro (sin DOM) del resultado de importAxpToAbdmod/importPdToAbdmod. */
export function buildImportSummary(res, format = 'axp') {
  const info = FORMAT_INFO[format] ?? FORMAT_INFO.axp;
  const mappedCount = res?.mappedCount ?? 0;
  // Los importadores devuelven un .abdmod serializado: modulos en rack.modules y cables en la raiz.
  const modules = res?.patch?.rack?.modules ?? res?.patch?.modules ?? [];
  const cables = res?.patch?.cables ?? res?.patch?.rack?.cables ?? [];
  const unsupported = res?.unsupportedObjects ?? [];
  const warnings = res?.warnings ?? [];
  const ignoredByKind = res?.ignoredByKind ?? {};
  const ignoredCount = res?.ignoredCount ?? 0;
  // Pines sin ruta de audio (sync/link/gclk, spectral shape mod): informacion, no advertencia.
  const infoPinLabels = res?.infoPinLabels ?? [];
  const infoList = listGroups(countBy(infoPinLabels), 'label');
  // Los importadores Pd ya agrupan; el resto se agrupa aqui para no repetir un aviso por objeto.
  const unsupportedGroups = res?.unsupportedByType
    ?? countBy(unsupported.map((o) => o.type)).map(({ label, count }) => ({ type: label, count }));
  const warningGroups = res?.warningGroups
    ?? countBy(warnings).map(({ label, count }) => ({ message: label, count }));
  // El bloque de avisos del modal tiene scroll: se listan todos los tipos agrupados.
  const warningList = warningGroups.map((g) => withCount(g.message, g.count)).join(' | ');
  const canImport = mappedCount > 0;
  const moduleIds = canImport ? modules.map((m) => m.moduleId) : [];
  const cableCount = canImport ? cables.length : 0;
  // Los cables que no llegan al patch se explican por causa: perderlos en silencio es el fallo.
  const dropped = res?.dropped ?? {};
  const droppedCount = Object.values(dropped).reduce((n, v) => n + (Number(v) || 0), 0);
  const droppedCauses = Object.entries(dropped).filter(([, n]) => n > 0)
    .map(([key, n]) => `${t(`importModal.dropWhy.${key}`)} (${n})`).join(', ');

  return {
    format,
    ext: info.ext,
    title: t(info.titleKey),
    badge: info.badge,
    canImport,
    mappedCount,
    cableCount,
    moduleIds,
    summaryText: canImport
      ? t('importModal.summaryOk', { modules: mappedCount, cables: cableCount })
      : t('importModal.summaryEmpty', { ext: info.ext }),
    modulesText: canImport ? t('importModal.compatible', { ids: moduleIds.join(', ') }) : '',
    ignoredCount,
    ignoredText: ignoredCount
      ? t('importModal.silenced', {
        n: ignoredCount,
        message: ignoredByKind.message ?? 0,
        gui: ignoredByKind.gui ?? 0,
        directive: ignoredByKind.directive ?? 0,
      })
      : '',
    infoCount: infoPinLabels.length,
    infoText: infoPinLabels.length
      ? t('importModal.infoPins', { n: infoPinLabels.length, list: infoList })
      : '',
    unsupportedText: unsupported.length
      ? t('importModal.unsupported', { n: unsupported.length, types: listGroups(unsupportedGroups, 'type') })
      : '',
    warningsText: warnings.length ? t('importModal.warnings', { n: warnings.length, list: warningList }) : '',
    droppedCount,
    droppedText: droppedCount ? t('importModal.dropped', { n: droppedCount, causes: droppedCauses }) : '',
  };
}

/** Mensaje de aviso cuando el importador lanza una excepcion. */
export function formatImportError(format, message) {
  const ext = (FORMAT_INFO[format] ?? FORMAT_INFO.axp).ext;
  return t('importModal.error', { ext, reason: message });
}
