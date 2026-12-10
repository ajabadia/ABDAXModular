// Los avisos del sync son `{ code, cable }`: el codigo es estable y la UI decide como mostrarlo.
export const SYNC_WARNING_LABELS = Object.freeze({
  fuera_del_rack: 'modulo fuera del rack', modulo_sin_equivalente: 'modulo sin equivalente en el motor',
  puerto_no_resoluble: 'puerto no resoluble', cable_incompleto: 'cable incompleto', cable_duplicado: 'cable duplicado',
});

/** Texto del aviso: "codigo: origen.puerto -> destino.puerto". */
export function syncWarningText(warning) {
  const from = warning?.cable?.from ?? {};
  const to = warning?.cable?.to ?? {};
  const cable = `${from.instance ?? '?'}.${from.port ?? '?'} -> ${to.instance ?? '?'}.${to.port ?? '?'}`;
  return `${SYNC_WARNING_LABELS[warning?.code] ?? 'aviso'}: ${cable}`;
}
