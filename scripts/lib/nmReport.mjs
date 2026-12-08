// Informe markdown del auditor de la coleccion .pch: cifras, ranking de desbloqueo y top de bloques.
// Vive fuera de nm_archive_audit.mjs para que el auditor no tenga que comprimirse contra el limite de
// 200 lineas; el texto generado es el mismo que producia buildReport dentro del auditor.
import { unlockReportLines } from './nmUnlock.mjs';
import { NM_MODULES } from '../../WebUI/src/io/pchTables.mjs';
import { extrasReportLines } from './nm_audit_helpers.mjs';

export function buildReport(result, { top = 20, generatedAt = new Date().toISOString().slice(0, 10) } = {}) {
  const s = result.summary;
  const share = (count) => (s.withModules === 0 ? '0.0' : ((count / s.withModules) * 100).toFixed(1));
  const motivo = (row) => (row.reason === 'catalog' ? `moduleId ausente: \`${row.moduleId}\`` : 'sin mapear');
  const dry = result.dryRun;
  const cleanPct = !dry || dry.attempted === 0 ? '0.0' : ((dry.clean / dry.attempted) * 100).toFixed(1);
  const lost = dry?.lostByTypeId ?? [];
  const lostTotal = dry?.lost ?? 0;
  const g1Name = new Map((result.rankedMissing ?? []).map((row) => [row.typeId, row.name]));
  const stateOf = (def) => (def ? 'puerto' : 'sin mapear');
  const lostRows = lost.slice(0, 10).map((row, i) => {
    const def = NM_MODULES[row.typeId];
    const name = def?.label ?? g1Name.get(row.typeId) ?? '(sin nombre)';
    return `| ${i + 1} | ${row.typeId} | ${name} | ${stateOf(def)} | ${row.cables} | ${row.patches} |`;
  });
  const lostTop = lost.slice(0, 10).reduce((sum, row) => sum + row.cables, 0);
  const lostSection = !dry || lostRows.length === 0 ? [] : [
    '### Cables perdidos por bloque',
    '',
    '| # | typeId | Nombre | Motivo | Cables | Parches |',
    '| - | - | - | - | - | - |',
    ...lostRows,
    '',
    `Los ${lostRows.length} bloques de la tabla suman **${lostTop}** de **${lostTotal}** cables perdidos en los ${dry.imported} parches que importan`,
    '`sin mapear`: el bloque no esta en `NM_MODULES` y se caen todos sus cables. `puerto`: el bloque esta mapeado pero un conector de su tabla no tiene equivalente, asi que el cable se descarta.',
    '',
  ];
  const dryRunLines = !dry ? [] : [
    '## Dry-run de importacion',
    '',
    `- Importan y validan: **${dry.imported - dry.invalid}** de **${dry.attempted}** parches con modulos (**${dry.ready}** listos + **${dry.partial}** parciales) · fallan al importar **${dry.failed}** · no validan **${dry.invalid}**${dry.invalidExamples.length ? ` (p. ej. \`${dry.invalidExamples[0].path}\`)` : ''}`,
    '- La validacion relee el .abdmod serializado con `parseAndValidateAbdmod` y su catalogo; un parcial se valida con los modulos que si llegan.',
    ...(dry.invalid > 0 ? [`- Errores de validacion mas repetidos: ${dry.errorTop.map(([message, n]) => `${n}x ${message}`).join(' · ')}`] : []),
    `- Cables: conservados **${dry.cables}** · perdidos **${dry.omitted}** entre modulos mapeados y **${dry.cablesToUnsupported}** por modulos sin mapear · perdida total **${dry.lost}** de **${dry.all}** (**${dry.totalLossPct} %**; cada cable omitido entre mapeados deja una advertencia)`,
    `- Sin perder ningun cable: **${dry.clean}** (${cleanPct} % de los ${dry.attempted} importados) · con perdidas: **${dry.withLosses}**`,
    '',
    ...lostSection,
  ];
  const rows = result.rankedMissing.slice(0, top).map((row, i) =>
    `| ${i + 1} | ${row.typeId} | ${row.name} | ${row.category || '-'} | ${motivo(row)} | ${row.patches} | ${row.occurrences} | ${share(row.patches)} % |`);
  // Con el catalogo completo la tabla no tiene filas: una tabla vacia confunde, se dice en una linea.
  const missingLines = result.rankedMissing.length === 0
    ? [
      '## Bloques G1 sin mapear',
      '',
      `No queda ningun bloque del G1 sin mapear: \`NM_MODULES\` cubre los ${s.supportedTypeIds} typeId vistos en la coleccion.`,
      '',
    ]
    : [
      `## Top ${top} de bloques G1 que mas se repiten y faltan`,
      '',
      '| # | typeId | Nombre | Categoria | Motivo | Patches unicos | Apariciones | % de patches |',
      '| - | - | - | - | - | - | - | - |',
      ...rows,
      '',
      'Cada patch cuenta una sola vez por bloque (presencia), y las apariciones suman todas las instancias.',
      '',
    ];
  return [
    '# Nord Modular G1: bloques que faltan por implementar',
    '',
    `Generado por \`scripts/nm_archive_audit.mjs\` el ${generatedAt} sobre \`${result.dir}\`.`,
    'Solo lectura sobre la coleccion local; el indice deduplicado se escribe fuera de git.',
    '',
    '## Cifras reales',
    '',
    `- Ficheros \`.pch\`: **${s.files}** · unicos (SHA-256 normalizado): **${s.unique}** (${s.duplicates} duplicados)`,
    `- Con modulos en \`[ModuleDump]\`: **${s.withModules}** · sin modulos **${s.empty}** (${s.legacy} en formato 2.x, ${s.blank} con dump v3 vacio): fuera del alcance del importador, no cuentan en porcentajes ni en parciales`,
    `- Con el 100 % de sus modulos soportados: **${s.ready100}** (${s.readyPct} % de los parches con modulos) · el dry-run importa los ${s.withModules} parches con modulos, tambien los parciales`,
    `- Parciales, con algun modulo sin cubrir: **${s.partial}** (${share(s.partial)} %)`,
    `- Modulos vistos: **${s.modules}** · mapeados a ABDModular: **${s.mappedModules}** · cables: **${s.cables}**`,
    `- \`typeId\` sin cubrir: **${s.missingTypeIds}** · sin mapear **${s.missingUnmapped}** · mapeado a un moduleId ausente **${s.missingCatalog}**`,
    `  (la tabla \`NM_MODULES\` cubre ${s.supportedTypeIds} typeIds del G1)`,
    '',
    ...extrasReportLines(result.extras),
    ...unlockReportLines(result),
    ...dryRunLines,
    ...missingLines,
  ].join('\n');
}
