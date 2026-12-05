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

/** Resumen puro (sin DOM) del resultado de importAxpToAbdmod/importPdToAbdmod. */
export function buildImportSummary(res, format = 'axp') {
  const info = FORMAT_INFO[format] ?? FORMAT_INFO.axp;
  const mappedCount = res?.mappedCount ?? 0;
  // Los importadores devuelven un .abdmod serializado: modulos en rack.modules y cables en la raiz.
  const modules = res?.patch?.rack?.modules ?? res?.patch?.modules ?? [];
  const cables = res?.patch?.cables ?? res?.patch?.rack?.cables ?? [];
  const unsupported = res?.unsupportedObjects ?? [];
  const warnings = res?.warnings ?? [];
  const canImport = mappedCount > 0;
  const moduleIds = canImport ? modules.map((m) => m.moduleId) : [];
  const cableCount = canImport ? cables.length : 0;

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
    unsupportedText: unsupported.length
      ? t('importModal.unsupported', { n: unsupported.length, types: unsupported.map((o) => o.type).join(', ') })
      : '',
    warningsText: warnings.length ? t('importModal.warnings', { n: warnings.length, list: warnings.join(' | ') }) : '',
  };
}

/** Mensaje de aviso cuando el importador lanza una excepcion. */
export function formatImportError(format, message) {
  const ext = (FORMAT_INFO[format] ?? FORMAT_INFO.axp).ext;
  return t('importModal.error', { ext, reason: message });
}
