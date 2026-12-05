// Ranking de desbloqueo sobre los missingTypeIds del indice: cuantos patches estan a uno, dos y tres
// bloques, que bloque unico desbloquea mas y cuanto sube el listo al cubrir los N primeros. Un patch
// con varios bloques pendientes cuenta una sola vez y solo cuando todos los suyos estan cubiertos.
export function unlockRanking(patches = [], { top = 6 } = {}) {
  const pending = patches.filter((patch) => Array.isArray(patch.missingTypeIds) && patch.missingTypeIds.length > 0);
  const distance = { one: 0, two: 0, three: 0, beyond: 0 };
  const single = new Map();
  for (const patch of pending) {
    const count = patch.missingTypeIds.length;
    if (count === 1) {
      distance.one += 1;
      const typeId = patch.missingTypeIds[0];
      single.set(typeId, (single.get(typeId) ?? 0) + 1);
    } else if (count === 2) distance.two += 1;
    else if (count === 3) distance.three += 1;
    else distance.beyond += 1;
  }
  const ranking = [...single.entries()]
    .map(([typeId, patches]) => ({ typeId, patches }))
    .sort((a, b) => b.patches - a.patches || a.typeId - b.typeId);
  const chosen = ranking.slice(0, top).map((row) => row.typeId);
  const ready = patches.filter((patch) => patch.ready100).length;
  const covered = (ids) => {
    if (ids.length === 0) return 0;
    const set = new Set(ids);
    return pending.filter((patch) => patch.missingTypeIds.every((typeId) => set.has(typeId))).length;
  };
  const steps = chosen.map((typeId, index) => ({ typeId, unlocked: covered(chosen.slice(0, index + 1)) }));
  const gain = covered(chosen);
  // Conjunto greedy: en cada paso el bloque que mas patches nuevos cierra, no el mas frecuente.
  const candidates = [...new Set(pending.flatMap((patch) => patch.missingTypeIds))].sort((a, b) => a - b);
  const plan = [];
  const picked = new Set();
  let closed = 0;
  while (plan.length < top) {
    let best = null;
    let bestClosed = closed;
    for (const typeId of candidates) {
      if (picked.has(typeId)) continue;
      const count = covered([...picked, typeId]);
      if (count > bestClosed) { best = typeId; bestClosed = count; }
    }
    if (best === null) break;
    picked.add(best);
    plan.push({ typeId: best, added: bestClosed - closed, closed: bestClosed });
    closed = bestClosed;
  }
  return {
    pending: pending.length, distance, ranking, chosen, steps, ready, gain, readyAfter: ready + gain,
    plan, planGain: closed, planReady: ready + closed, coverageOf: covered,
  };
}

/** Lineas markdown del ranking, para el informe del auditor. */
export function unlockReportLines({ patches = [], rankedMissing = [], summary = {} } = {}, { top = 6 } = {}) {
  const stats = unlockRanking(patches, { top });
  const info = new Map(rankedMissing.map((row) => [row.typeId, row]));
  const base = summary.withModules ?? patches.length;
  const pctOf = (value, total) => (total === 0 ? '0.0' : ((value / total) * 100).toFixed(1));
  const coverageOf = (typeId) => info.get(typeId)?.patches ?? 0;
  const singleOf = (typeId) => stats.ranking.find((row) => row.typeId === typeId)?.patches ?? 0;
  const nameOf = (typeId) => `${info.get(typeId)?.name ?? '(sin nombre)'} (#${typeId})`;
  const d = stats.distance;
  const rows = stats.plan.map((step, index) => {
    const row = info.get(step.typeId) ?? {};
    return `| ${index + 1} | ${step.typeId} | ${row.name ?? '(sin nombre)'} | ${row.category || '-'} | ${coverageOf(step.typeId)} | ${step.added} | ${stats.ready + step.closed} |`;
  });
  const byCoverage = rankedMissing.slice(0, top).map((row) => row.typeId);
  const coverageGain = stats.coverageOf(byCoverage);
  const planIds = stats.plan.map((step) => step.typeId);
  const coverTop = rankedMissing[0];
  const doneTop = stats.ranking[0];
  const contrast = coverTop && doneTop && coverTop.typeId !== doneTop.typeId
    ? `- Cobertura no es desbloqueo: ${nameOf(coverTop.typeId)} sale primero por cobertura (${coverTop.patches} patches) pero solo ${singleOf(coverTop.typeId)} estan a un bloque (${pctOf(singleOf(coverTop.typeId), coverTop.patches)} %); ${nameOf(doneTop.typeId)} completa mas (${doneTop.patches}) con ${coverageOf(doneTop.typeId)} de cobertura (${pctOf(doneTop.patches, coverageOf(doneTop.typeId))} %).`
    : `- Cobertura y desbloqueo coinciden en ${coverTop ? nameOf(coverTop.typeId) : 'ningun bloque'}: ${coverTop?.patches ?? 0} patches de cobertura y ${singleOf(coverTop?.typeId)} a un bloque.`;
  return [
    '## Ranking de desbloqueo',
    '',
    `- Patches a un bloque de estar completos: **${d.one}** (${pctOf(d.one, base)} %) · a dos **${d.two}** · a tres **${d.three}** · a cuatro o mas **${d.beyond}** · con algun bloque pendiente **${stats.pending}**`,
    '',
    '| # | typeId | Nombre | Categoria | Cobertura | Cierra | Listo acumulado |',
    '| - | - | - | - | - | - | - |',
    ...rows,
    '',
    `- Mejor conjunto (greedy, ${planIds.length} bloques): \`${planIds.join(', ') || 'ninguno'}\` → listo **${stats.planReady}** (**+${stats.planGain}**)`,
    `- Los ${stats.chosen.length} con mas desbloqueo por si solos (${stats.chosen.join(', ') || 'ninguno'}): **${stats.readyAfter}** (+${stats.gain})`,
    `- Ordenando solo por frecuencia (${byCoverage.join(', ') || 'ninguno'}): **${stats.ready + coverageGain}** (+${coverageGain})`,
    contrast,
    '- Un patch con varios bloques pendientes cuenta una sola vez, cuando ya estan todos cubiertos.',
    '',
  ];
}
