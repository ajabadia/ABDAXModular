// Lineas de delay de Pd: un `delwrite~` con nombre y sus lectores (`delread~`, `delread4~`, `vd~`).
// Una linea no es un objeto suelto: se importa como un unico delay con la entrada del escritor y
// la salida del lector principal. Los taps extra no tienen puerto equivalente y se avisan aparte.
export const DELAY_MODULE_ID = 'bbd_delay_mn3207';
const WRITER = 'delwrite~';
const READERS = new Set(['delread~', 'delread4~', 'vd~']);

export const delayNameOf = (obj) => String(obj?.args?.[0] ?? '').trim();
export const isDelayObject = (obj) => obj?.type === WRITER || READERS.has(obj?.type);

/**
 * { lines, extra }: `lines` agrupa por nombre solo las lineas con escritor y al menos un lector;
 * `extra` son los taps que no se pueden representar (uno de los lectores queda como principal).
 */
export function planDelayLines(objects) {
  const byName = new Map();
  for (const obj of objects) {
    if (!isDelayObject(obj)) continue;
    const name = delayNameOf(obj);
    if (!name) continue;
    const line = byName.get(name) ?? { name, writer: null, readers: [] };
    if (obj.type === WRITER) line.writer ??= obj;
    else line.readers.push(obj);
    byName.set(name, line);
  }
  const lines = new Map();
  const extra = [];
  for (const line of byName.values()) {
    if (!line.writer || line.readers.length === 0) continue;
    const [primary, ...taps] = line.readers;
    lines.set(line.name, { ...line, primary, taps });
    for (const tap of taps) extra.push({ name: line.name, type: tap.type });
  }
  return { lines, extra };
}

/** Tiempo del tap principal en ms; el parametro `time` del delay va de 0 a 1 (1 s). */
export function delayTimeParam(reader) {
  const ms = Number(reader?.args?.[1]);
  if (!Number.isFinite(ms) || ms <= 0) return undefined;
  return Math.min(1, ms / 1000);
}
