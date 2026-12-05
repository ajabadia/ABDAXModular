import { exportPatchText, parseAndValidateAbdmod, stringifyAbdmod } from '../io/patchSerializer.mjs';

export function buildAuditDiagnostics({ patch, specsById }) {
  const valid = parseAndValidateAbdmod(patch, specsById);
  const axpRes = exportPatchText({ patch, catalog: specsById, format: 'axp' });
  const modulesReport = (patch?.rack?.modules ?? []).map((inst) => {
    const spec = specsById.get(inst.moduleId);
    const profile = spec?.export?.profile ?? 'unknown';
    return {
      instanceId: inst.instanceId,
      moduleId: inst.moduleId,
      hp: spec?.metadata?.rack?.hp ?? inst.hp ?? 0,
      profile,
    };
  });
  return {
    valid: valid.ok,
    errors: valid.errors ?? [],
    warnings: axpRes.warnings ?? [],
    // La lista de omitidos viaja aparte del texto de avisos desde el serializer.
    axpOmitted: axpRes.omitted ?? [],
    axpBlocked: !axpRes.ok,
    axpStatus: axpRes.status,
    axpText: axpRes.text,
    moduleCount: modulesReport.length,
    cableCount: (patch?.cables ?? []).length,
    modulesReport,
  };
}

export function buildAuditTabs({ patch, specsById, specId }) {
  const specsList = [...specsById.values()];
  const chosenSpec = specsById.get(specId) ?? specsList[0] ?? null;
  const diag = buildAuditDiagnostics({ patch, specsById });
  const pdRes = exportPatchText({ patch, catalog: specsById, format: 'pd' });

  const tabs = new Map([
    ['patch', { id: 'patch', lang: 'json', uri: 'inmemory://abdm/patch.abdmod.json', readOnly: false, text: stringifyAbdmod(patch) }],
    ['spec', { id: 'spec', lang: 'json', uri: 'inmemory://abdm/module.schema-check.json', readOnly: false, text: chosenSpec ? `${JSON.stringify(chosenSpec, null, 2)}\n` : '{}' }],
    ['axp', { id: 'axp', lang: 'xml', uri: 'inmemory://abdm/export.axp.xml', readOnly: true, text: diag.axpText }],
    ['pd', { id: 'pd', lang: 'plaintext', uri: 'inmemory://abdm/export.pd', readOnly: true, text: pdRes.text }],
    ['diag', { id: 'diag', lang: 'json', uri: 'inmemory://abdm/diagnostics.json', readOnly: true, text: `${JSON.stringify({
      valid: diag.valid,
      errors: diag.errors,
      warnings: diag.warnings,
      axpOmitted: diag.axpOmitted,
      axpBlocked: diag.axpBlocked,
      modules: diag.modulesReport,
    }, null, 2)}\n` }],
  ]);

  return { tabs, diag, chosenSpecId: chosenSpec?.id ?? '' };
}
