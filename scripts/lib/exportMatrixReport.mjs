// Informes de la matriz de exportacion: texto corto para consola y markdown versionado.
const cell = (value) => String(value === undefined || value === null || value === '' ? '-' : value).replace(/\|/g, '/');
const emitted = (matrix) => matrix.rows.filter((row) => row.axpObject).length;
const pdRows = (matrix) => matrix.rows.filter((row) => row.profile === 'portable' && row.puredata);

export function formatReport(matrix) {
  const desktop = matrix.rows.filter((row) => row.profile === 'desktop_only');
  const lines = [
    `Exportacion: ${matrix.total} modulos (${Object.entries(matrix.profiles).map(([k, v]) => `${k} ${v}`).join(', ')})`,
    `  .axp emitido: ${emitted(matrix)}/${matrix.total}`,
    `  .pd emitido: ${pdRows(matrix).length}/${matrix.total}`,
    `  avisos desktop_only: ${desktop.filter((row) => row.desktopAviso).length}/${desktop.length}`,
    `  excepciones: ${matrix.rows.filter((row) => row.error).length}`,
  ];
  if (matrix.problems.length === 0) lines.push('  indice Ksoloti: ok');
  else {
    lines.push(`  problemas de indice (${matrix.problems.length}):`);
    for (const problem of matrix.problems) lines.push(`    ${problem.moduleId}: ${problem.kind} ${problem.detail}`);
  }
  lines.push(matrix.ok ? 'matriz: ok' : 'matriz: revisar');
  return lines.join('\n');
}

export function formatMarkdown(matrix) {
  const desktop = matrix.rows.filter((row) => row.profile === 'desktop_only');
  const shown = matrix.rows.filter((row) => row.profile !== 'desktop_only');
  const withNotes = matrix.rows.filter((row) => row.notes.length > 0).length;
  const portableProblems = matrix.rows.filter((row) => row.profile === 'portable' && (row.problems.length > 0 || row.error)).length;
  const found = matrix.problems.length === 0
    ? `Sin incidencias: los ${matrix.total} manifiestos resuelven su objeto, inlets y outlets contra \`ksoloti_index.json\`.`
    : `Incidencias (${matrix.problems.length}): ${matrix.problems.map((problem) => `\`${problem.moduleId}\` ${problem.kind} ${problem.detail}`).join('; ')}.`;
  const row = (entry) => `| \`${entry.moduleId}\` | ${entry.profile} | ${cell(entry.axpObject ?? (entry.profile === 'visual_thru' ? 'visual_thru (puenteado)' : 'sin objeto .axp'))} | ${cell(entry.puredata ?? (entry.profile === 'visual_thru' ? 'visual_thru' : 'sin objeto puredata'))} | ${entry.warnings} |`;
  const lines = [
    `# Matriz de exportacion .axp / .pd de los ${matrix.total} modulos`,
    '',
    'Auditoria de `scripts/export_matrix_audit.mjs` sobre `specs/modules/*.module.json`.',
    'Cada modulo se monta en un mini-patch sintetico `midi_cv -> modulo -> audio_out`, se resuelve con',
    '`resolveExport` y se emiten `.axp` (Ksoloti 1.1.0) y `.pd` (Pure Data). Los objetos, inlets y outlets',
    'del XML se contrastan con `specs/ksoloti/ksoloti_index.json` resolviendo el `type` por ruta de',
    '`sourcePath`, id exacto y basename (el indice indexa por nombre de fichero).',
    '',
    '## Resumen',
    '',
    '| Metrica | Resultado |',
    '| --- | --- |',
    `| Modulos auditados | ${matrix.total} |`,
    `| Perfiles | ${Object.entries(matrix.profiles).map(([k, v]) => `${k} ${v}`).join(', ')} |`,
    `| Excepciones | ${matrix.rows.filter((entry) => entry.error).length} |`,
    `| Objeto .axp emitido | ${emitted(matrix)}/${matrix.total} |`,
    `| Objeto .pd emitido | ${pdRows(matrix).length}/${matrix.total} |`,
    `| Avisos desktop_only | ${desktop.filter((entry) => entry.desktopAviso).length}/${desktop.length} |`,
    `| Modulos portable con incidencia de indice | ${portableProblems} |`,
    '',
    '## Hallazgos',
    '',
    found,
    '',
    `Nota: el indice no declara inlets ni outlets en ${withNotes} modulos emitidos; ahi la comprobacion de puertos queda como nota, no como fallo.`,
    '',
    '## Matriz (portable y visual_thru)',
    '',
    '| Modulo | Profile | Objeto .axp | Objeto .pd | Warnings |',
    '| --- | --- | --- | --- | --- |',
    ...shown.map(row),
    '',
    '## desktop_only',
    '',
    `Los ${desktop.length} modulos \`desktop_only\` no emiten objeto a ningun formato: ${desktop.map((entry) => `\`${entry.moduleId}\``).join(', ')}.`,
    '',
    '## Uso',
    '',
    '```',
    'node scripts/export_matrix_audit.mjs',
    'node --test scripts/export_matrix_audit.test.mjs',
    '```',
  ];
  return lines.join('\n') + '\n';
}
