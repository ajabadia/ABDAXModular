// Exportacion del patch a .axp/.pd con el resumen de avisos de compatibilidad en el canal unico.
import { t } from '../i18n/abdmI18n.mjs';
import { exportPatchText } from '../io/patchSerializer.mjs';
import { estimateAxolotiLoad } from '../io/axolotiLoadEstimator.mjs';
import { downloadTextFile } from './rackState.mjs';

// El serializer entrega las instancias omitidas sin texto: el aviso las traduce aqui.
export const omittedLines = (omitted = []) => omitted.map((mod) => t('rack.exportOmittedModule', { instance: mod.instanceId, module: mod.moduleId }));

const axoLoadDetails = (est) => {
  if (!est || est.portableCount === 0) return [t('rack.axoLoadExportNone')];
  return [t('rack.axoLoadExportLine', { dsp: est.dspPct, sdram: est.sdramMb, limit: est.sdramLimitMb, voices: est.voices, max: est.maxVoicesSafe })];
};

export const createExportFormat = ({ buildCurrentPatch, specsById, notices, notify }) => (format) => {
  const patch = buildCurrentPatch();
  const axpProfile = window.__abdmAxpProfile || 'stock';
  const res = exportPatchText({ patch, catalog: specsById, format, axpProfile });
  const details = [...omittedLines(res.omitted), ...(res.warnings ?? [])];
  // 100% incompatible: no se descarga nada y el aviso queda fijo, con la lista de omitidos.
  if (res.blocked) {
    notices.push({ severity: 'error', message: t('rack.exportBlocked'), details, sticky: true });
    return;
  }
  if (format === 'axp') {
    const est = estimateAxolotiLoad({ patch, catalog: specsById, axpProfile });
    if (est.risk === 'tight' || est.risk === 'overload') {
      const sev = est.risk === 'overload' ? 'error' : 'warning';
      notices.push({ severity: sev, message: t('rack.axoLoadExportWarn', { risk: t(`rack.axoLoadRisk.${est.risk}`) }), details: axoLoadDetails(est), sticky: est.risk === 'overload' });
    }
  }
  downloadTextFile(res.filename, res.text);
  if (details.length) {
    notices.push({ severity: 'warning', message: t('rack.exportedWithWarnings', { file: res.filename, n: details.length }), details });
  } else {
    notify(t('rack.exportedFile', { file: res.filename }), 'success');
  }
};