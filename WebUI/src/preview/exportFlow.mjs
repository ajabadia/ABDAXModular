// Exportacion del patch a .axp/.pd con el resumen de avisos de compatibilidad en el canal unico.
import { t } from '../i18n/abdmI18n.mjs';
import { exportPatchText } from '../io/patchSerializer.mjs';
import { downloadTextFile } from './rackState.mjs';

// El serializer entrega las instancias omitidas sin texto: el aviso las traduce aqui.
export const omittedLines = (omitted = []) => omitted.map((mod) => t('rack.exportOmittedModule', { instance: mod.instanceId, module: mod.moduleId }));

export const createExportFormat = ({ buildCurrentPatch, specsById, notices, notify }) => (format) => {
  const res = exportPatchText({ patch: buildCurrentPatch(), catalog: specsById, format, axpProfile: window.__abdmAxpProfile || 'stock' });
  const details = [...omittedLines(res.omitted), ...(res.warnings ?? [])];
  // 100% incompatible: no se descarga nada y el aviso queda fijo, con la lista de omitidos.
  if (res.blocked) {
    notices.push({ severity: 'error', message: t('rack.exportBlocked'), details, sticky: true });
    return;
  }
  downloadTextFile(res.filename, res.text);
  if (details.length) {
    notices.push({ severity: 'warning', message: t('rack.exportedWithWarnings', { file: res.filename, n: details.length }), details });
    return;
  }
  notify(t('rack.exportedFile', { file: res.filename }), 'success');
};
