// Helpers del auditor .pch: estado de un typeId y metricas que el auditor no puede cargar sin
// pasar de 200 lineas. Areas Poly (1) / Common (0), valores de [ParameterDump] que el mapeo
// consume por posicion y dumps v3 sin cierre estandar.
import { NM_MODULES } from '../../WebUI/src/io/pchTables.mjs';

// ok = mapeado con su moduleId en el catalogo; unmapped = sin NM_MODULES; catalog = moduleId ausente.
export function statusOf(typeId, ids) {
  const def = NM_MODULES[typeId];
  if (!def) return { reason: 'unmapped', moduleId: '' };
  const ok = [def.moduleId, def.split?.moduleId].filter(Boolean).every((id) => ids.has(id));
  return { reason: ok ? 'ok' : 'catalog', moduleId: def.moduleId };
}

export const bump = (map, key, field) => {
  const row = map.get(key) ?? { patches: 0, occurrences: 0 };
  map.set(key, { ...row, [field]: row[field] + 1 });
};

export const newExtras = () => ({ typeParams: new Map(), poly: 0, common: 0, both: 0, truncated: 0 });

/** Acumula un patch unico ya parseado: areas, truncado y valores de parametros por typeId. */
export function addExtras(acc, parsed, text) {
  const areas = new Set(parsed.modules.map((mod) => String(mod.area)));
  if (areas.has('1')) acc.poly += 1;
  if (areas.has('0')) acc.common += 1;
  if (areas.has('0') && areas.has('1')) acc.both += 1;
  const legacy = String(parsed.version ?? '').startsWith('Nord Modular patch 2.');
  if (parsed.modules.length === 0 && !legacy && !/\[\/ModuleDump\]/i.test(text)) acc.truncated += 1;
  for (const mod of parsed.modules) {
    const rules = (NM_MODULES[mod.typeId]?.params ?? []).filter(Boolean);
    if (!NM_MODULES[mod.typeId]) continue;
    const present = (parsed.paramsByKey.get(`${mod.area}:${mod.index}`) ?? []).length;
    const row = acc.typeParams.get(mod.typeId) ?? { typeId: mod.typeId, applied: 0, present: 0 };
    row.present += present;
    row.applied += Math.min(present, rules.length);
    acc.typeParams.set(mod.typeId, row);
  }
}

export function extrasSummary(acc, top = 15) {
  const all = [...acc.typeParams.values()].map((row) => ({ ...row, discarded: row.present - row.applied }));
  const rows = all.filter((row) => row.discarded > 0).sort((a, b) => b.discarded - a.discarded || a.typeId - b.typeId);
  const applied = all.reduce((sum, row) => sum + row.applied, 0);
  const present = all.reduce((sum, row) => sum + row.present, 0);
  return { poly: acc.poly, common: acc.common, both: acc.both, truncated: acc.truncated, applied, present, rows: rows.slice(0, top) };
}

const pct = (part, total) => (total === 0 ? '0.0' : ((part / total) * 100).toFixed(1));

export function extrasReportLines(extras) {
  if (!extras) return [];
  return [
    '## Areas y fidelidad de parametros',
    '',
    `- Con modulos en area Poly (\`1\`): **${extras.poly}** parches · en Common (\`0\`): **${extras.common}** · en ambas: **${extras.both}**`,
    `- Dumps v3 sin modulos truncados (sin \`[/ModuleDump]\` de cierre): **${extras.truncated}**`,
    `- Valores de \`[ParameterDump]\` que el mapeo consume: **${extras.applied}** de **${extras.present}** (${pct(extras.applied, extras.present)} %); el resto no tiene regla en \`NM_MODULES\``,
    '',
    '### Top 15 de typeId mapeados que mas parametros descartan',
    '',
    '| # | typeId | Nombre | Modulo | Consumidos | Presentes | Descartados | % |',
    '| - | - | - | - | - | - | - | - |',
    ...extras.rows.map((row, i) => {
      const def = NM_MODULES[row.typeId] ?? {};
      return `| ${i + 1} | ${row.typeId} | ${def.label ?? '(sin nombre)'} | ${def.moduleId ?? '-'} | ${row.applied} | ${row.present} | ${row.discarded} | ${pct(row.discarded, row.present)} % |`;
    }),
    '',
    'Consumido = valores que el mapeo aplica por posicion (los que exceden sus reglas se descartan).',
    '',
  ];
}
