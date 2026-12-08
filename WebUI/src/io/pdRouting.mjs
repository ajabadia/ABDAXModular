// Resuelve los cables de un .pd: puertos por indice, buses de senal inalambricos
// ([s~]/[r~]/[throw~]/[catch~]) y mixers automaticos ante colisiones de entrada.
// Los buses de control [s]/[r] solo se reconocen para no reportarlos como no soportados:
// un mensaje de control no es un CV y cablearlos inventa modularidad que el parche no tiene.
import { PD_OUT_OVERRIDE, PD_PORTS } from './pdTables.mjs';

const BUS_DIR = new Map([
  ['s~', 'send'], ['send~', 'send'], ['throw~', 'send'],
  ['r~', 'recv'], ['receive~', 'recv'], ['catch~', 'recv'],
  ['s', 'control'], ['send', 'control'], ['r', 'control'], ['receive', 'control'],
]);

/** Bus Pd: { dir, name } para senal, { dir: 'control' } para [s]/[r]; null si no es un bus. */
export function pdBusOf(obj) {
  const dir = BUS_DIR.get(obj?.type);
  if (!dir) return null;
  return dir === 'control' ? { dir } : { dir, name: String(obj.args?.[0] ?? '').trim() };
}

const resolvePdPort = (entry, dir, idx) => {
  if (dir === 'out') {
    const ov = PD_OUT_OVERRIDE[entry.obj.type]?.[idx];
    if (ov) return ov;
  }
  const explicit = PD_PORTS[entry.spec.id]?.[dir]?.[idx];
  if (explicit) return explicit;
  return (entry.spec.ports ?? []).filter((p) => p.direction === dir)[idx]?.id;
};

const keyOf = (end) => `${end.instance}:${end.port}`;
const copy = (end) => ({ instance: end.instance, port: end.port });
/** Fila y hueco de rack derivados de las coordenadas del objeto Pd. */
export const pdPlacement = (obj) => ({ row: Math.max(0, Math.floor((obj?.y ?? 0) / 90)), hpPos: Math.max(0, Math.round((obj?.x ?? 0) / 24)) });

/**
 * Devuelve { cables, auxiliaryModules, warnings }. Los buses no generan modulos: sus conexiones
 * se emparejan por nombre y, si varias fuentes caen en la misma entrada, se intercalan mixers.
 */
export function buildCables({ parsed, byPdIdx }) {
  const warnings = [];
  const feed = new Map();
  const buses = new Map();
  const receives = [];
  const objects = new Map(parsed.objects.map((obj) => [obj.index, obj]));
  const missing = (srcObj, dstObj, conn) => warnings.push(`cable Pd sin puerto equivalente: ${srcObj.type}[${conn.srcOut}] -> ${dstObj.type}[${conn.dstIn}]`);

  const add = (src, dst, where) => {
    const key = keyOf(dst);
    const slot = feed.get(key) ?? { dst: copy(dst), sources: [], at: where };
    slot.sources.push(copy(src));
    feed.set(key, slot);
  };

  for (const conn of parsed.connects) {
    const srcObj = objects.get(conn.srcObj);
    const dstObj = objects.get(conn.dstObj);
    if (!srcObj || !dstObj) continue;
    const srcBus = pdBusOf(srcObj);
    const dstBus = pdBusOf(dstObj);
    const src = byPdIdx.get(conn.srcObj);
    const dst = byPdIdx.get(conn.dstObj);

    if (dstBus?.dir === 'send' && dstBus.name) {
      const fromPort = src && resolvePdPort(src, 'out', conn.srcOut);
      if (fromPort) {
        const list = buses.get(dstBus.name) ?? [];
        list.push({ instance: src.instanceId, port: fromPort });
        buses.set(dstBus.name, list);
      }
      continue;
    }
    if (srcBus?.dir === 'recv' && srcBus.name) {
      if (!dst) continue;
      const toPort = resolvePdPort(dst, 'in', conn.dstIn);
      if (!toPort) { missing(srcObj, dstObj, conn); continue; }
      receives.push({ name: srcBus.name, dst: { instance: dst.instanceId, port: toPort }, at: pdPlacement(dstObj) });
      continue;
    }
    if (srcBus || dstBus) continue;
    if (!src || !dst) continue;
    const fromPort = resolvePdPort(src, 'out', conn.srcOut);
    const toPort = resolvePdPort(dst, 'in', conn.dstIn);
    if (!fromPort || !toPort) { missing(srcObj, dstObj, conn); continue; }
    add({ instance: src.instanceId, port: fromPort }, { instance: dst.instanceId, port: toPort }, pdPlacement(dstObj));
  }
  for (const recv of receives) for (const source of buses.get(recv.name) ?? []) add(source, recv.dst, recv.at);

  const cables = [];
  const auxiliaryModules = [];
  let mixerSeq = 0;
  const emit = (from, to) => cables.push({
    id: `c${String(cables.length + 1).padStart(2, '0')}`, from: copy(from), to: copy(to),
  });
  const newMixer = (where, order) => {
    const instanceId = `pd_mixer_${++mixerSeq}`;
    auxiliaryModules.push({
      instanceId, moduleId: 'mixer', row: where.row, hpPos: where.hpPos + 1 + order,
      params: { gain_1: 1, gain_2: 1, gain_3: 1, gain_4: 1, master: 1 },
    });
    return instanceId;
  };
  // Un solo mixer cubre 4 fuentes; a partir de ahi se encadena su salida en in_1 del siguiente.
  const mix = (sources, dst, where) => {
    if (sources.length === 1) { emit(sources[0], dst); return; }
    const queue = sources.slice();
    let carry = null;
    let order = 0;
    while (queue.length > 0) {
      const mixer = newMixer(where, order++);
      let slot = 1;
      if (carry) { emit(carry, { instance: mixer, port: 'in_1' }); slot = 2; }
      while (slot <= 4 && queue.length > 0) { emit(queue.shift(), { instance: mixer, port: `in_${slot}` }); slot += 1; }
      carry = { instance: mixer, port: 'out' };
    }
    emit(carry, dst);
  };
  for (const slot of feed.values()) mix(slot.sources, slot.dst, slot.at);

  return { cables, auxiliaryModules, warnings };
}
