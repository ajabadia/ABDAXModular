// Valida los cables de un snapshot contra el rack restaurado y las specs. Un puerto
// inventado (historial manipulado o snapshot de una version anterior) no debe entrar en
// el estado sin rastro: se descarta y se informa en vez de perderse en silencio.

const portsOf = (spec, dir) => (spec?.ports ?? []).filter((p) => p.direction === dir).map((p) => p.id);

/** Motivo por el que el cable no resuelve, o null si es valido. */
export function cableIssue(cable, modulesById, specsById) {
  const from = cable?.from ?? {};
  const to = cable?.to ?? {};
  if (!from.instance || !from.port) return 'sin origen';
  if (!to.instance || !to.port) return 'sin destino';
  const fromInst = modulesById.get(from.instance);
  const toInst = modulesById.get(to.instance);
  if (!fromInst) return `modulo fuera del rack: ${from.instance}`;
  if (!toInst) return `modulo fuera del rack: ${to.instance}`;
  if (!portsOf(specsById?.get(fromInst.moduleId), 'out').includes(from.port)) {
    return `puerto de salida inexistente: ${fromInst.moduleId}.${from.port}`;
  }
  if (!portsOf(specsById?.get(toInst.moduleId), 'in').includes(to.port)) {
    return `puerto de entrada inexistente: ${toInst.moduleId}.${to.port}`;
  }
  return null;
}

/** { cables, dropped } con los cables que resuelven y los descartados con su motivo. */
export function validateSnapshotCables(cables, modules, specsById) {
  const modulesById = new Map((modules ?? []).map((m) => [m.instanceId, m]));
  const kept = [];
  const dropped = [];
  for (const cable of cables ?? []) {
    const reason = cableIssue(cable, modulesById, specsById);
    if (reason) dropped.push({ cable, reason });
    else kept.push(cable);
  }
  return { cables: kept, dropped };
}
