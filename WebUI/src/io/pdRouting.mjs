// Resuelve los cables de un .pd: puertos por indice, buses de senal inalambricos
// ([s~]/[r~]/[throw~]/[catch~]) y mixers automaticos ante colisiones de entrada.
// Los buses [s]/[r] solo se reconocen para no reportarlos: un mensaje de control no es un CV.
import { PD_PORTS, pdControlInlet, pdOutPort, pdPortGap } from './pdTables.mjs';
import { cableIssue } from './cableValidate.mjs';

const BUS_DIR = new Map([
  ['s~', 'send'], ['send~', 'send'], ['throw~', 'send'], ['tabsend~', 'send'],
  ['r~', 'recv'], ['receive~', 'recv'], ['catch~', 'recv'], ['tabreceive~', 'recv'],
  ['s', 'control'], ['send', 'control'], ['r', 'control'], ['receive', 'control'],
]);

const SNAKE_MODES = new Set(['in', 'out', 'pick', 'sum', 'split']);
// `--no-snake` del audit apaga el bus `snake~`; el canal de un bundle es su inlet/outlet.
let snakeAsBus = true;
export const setSnakeAsBus = (on) => { snakeAsBus = on !== false; };
/** Bus Pd: { dir, name } para senal, { dir } para [s]/[r] y [snake~]; null si no es un bus. */
export function pdBusOf(obj) {
  if (snakeAsBus && obj?.type === 'snake~') return { dir: 'snake', kind: SNAKE_MODES.has(obj.args?.[0]) ? obj.args[0] : 'in' };
  const dir = BUS_DIR.get(obj?.type);
  if (!dir) return null;
  return dir === 'control' ? { dir } : { dir, name: String(obj.args?.[0] ?? '').trim() };
}

const resolvePdPort = (entry, dir, idx) => {
  if (pdControlInlet(entry.obj.type, dir, idx)) return null;
  // `portMap` cambia el indice de una instancia concreta (el lector de delay: su inlet 0 es tiempo).
  const mapped = entry.portMap?.[dir]?.[idx];
  if (mapped) return mapped;
  if (dir === 'out') {
    const ov = pdOutPort(entry.obj.type, entry.spec.id, idx);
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

// `snake~` empaqueta senal multicanal: `in` junta canales, `out`/`sum`/`pick` los sacan y el
// bundle viaja por un cable como `s~`/`r~`. El reparto inlet a inlet inventaba cross-talk.
const snakeRoleOf = (kind) => (kind === 'in' ? 'send' : kind === 'split' ? 'link' : 'recv');
const snakeAddrOf = ({ objects, connects }) => {
  const map = new Map();
  let seq = 0;
  for (const obj of objects) {
    const bus = pdBusOf(obj);
    if (bus?.dir !== 'snake') continue;
    const role = snakeRoleOf(bus.kind);
    map.set(obj.index, { kind: bus.kind, role, name: role === 'send' ? `__snake_${seq++}` : null });
  }
  // Un cordon `in` -> `out`/`sum`/`pick` (o `in` -> `split` -> `out`) nombra el bundle del consumidor.
  for (let pass = 0; pass < 3; pass += 1) {
    for (const conn of connects) {
      const from = map.get(conn.srcObj);
      const to = map.get(conn.dstObj);
      if (!from?.name || from.role === 'recv' || !to || to.name || to.role === 'send') continue;
      to.name = from.name;
    }
  }
  let free = 0;
  for (const entry of map.values()) if (!entry.name) entry.name = `__snake_free_${free++}`;
  return map;
};

/** { cables, auxiliaryModules, warnings }: los buses no generan modulos y sus conexiones se
 * emparejan por nombre; si varias fuentes caen en la misma entrada se intercalan mixers. */
export function buildCables({ parsed, byPdIdx, specsById = null }) {
  const warnings = [];
  // Motivo de cada conector que no llega al rack: es lo que mide la metrica de cables.
  const dropped = { unmapped: 0, port: 0, multichannel: 0, noOutlet: 0, controlInlet: 0, busTarget: 0, busSource: 0, controlBus: 0, dangling: 0 };
  const droppedPorts = [];
  // Todo cable que sale de aqui pasa por `cableIssue`: el patch no puede llevar un puerto inventado.
  const modulesById = new Map();
  for (const entry of byPdIdx.values()) modulesById.set(entry.instanceId, { instanceId: entry.instanceId, moduleId: entry.spec.id });
  const feed = new Map();
  const buses = new Map();
  const receives = [];
  const snakeAddr = snakeAddrOf(parsed);
  let snakeLinks = 0;
  const objects = new Map(parsed.objects.map((obj) => [obj.index, obj]));
  const dropGap = (srcObj, dstObj, conn, opts) => {
    const gap = pdPortGap({ srcObj, dstObj, conn, outPort: null, inPort: null, ...opts });
    dropped[gap.cause] += 1; droppedPorts.push(gap.entry); warnings.push(gap.message);
  };
  const add = (src, dst, where) => {
    const key = keyOf(dst);
    const slot = feed.get(key) ?? { dst: copy(dst), sources: [], at: where };
    slot.sources.push(copy(src));
    feed.set(key, slot);
  };

  for (const conn of parsed.connects) {
    const srcObj = objects.get(conn.srcObj);
    const dstObj = objects.get(conn.dstObj);
    if (!srcObj || !dstObj) { dropped.dangling += 1; continue; }
    const srcBus = pdBusOf(srcObj);
    const dstBus = pdBusOf(dstObj);
    const src = byPdIdx.get(conn.srcObj);
    const dst = byPdIdx.get(conn.dstObj);

    // `snake~` empaqueta canales: el bundle viaja por cable y se nombra como un bus mas.
    if (dstBus?.dir === 'snake' || srcBus?.dir === 'snake') {
      const srcSnake = srcBus?.dir === 'snake' ? snakeAddr.get(conn.srcObj) : null;
      const dstSnake = dstBus?.dir === 'snake' ? snakeAddr.get(conn.dstObj) : null;
      // El cordon que lleva el bundle de `in`/`split` a otro `snake~` es el enlace, no un cable.
      if (srcSnake && srcSnake.role !== 'recv' && dstSnake) { snakeLinks += 1; continue; }
      if (dstSnake) {
        const fromPort = src ? resolvePdPort(src, 'out', conn.srcOut) : null;
        if (!fromPort) { if (src) dropGap(srcObj, dstObj, conn, { side: 'out' }); else dropped.busSource += 1; continue; }
        const ch = dstSnake.role === 'send' ? conn.dstIn : 0;
        const key = `${dstSnake.name}#${ch}`;
        buses.set(key, [...(buses.get(key) ?? []), { instance: src.instanceId, port: fromPort }]);
        continue;
      }
      if (srcSnake.role !== 'recv') { dropped.busSource += 1; continue; } // bundle a una entrada mono
      if (!dst) { dropped.busTarget += 1; continue; }
            const toPort = resolvePdPort(dst, 'in', conn.dstIn);
      if (!toPort) { dropGap(srcObj, dstObj, conn, { side: 'in' }); continue; }

      const target = { instance: dst.instanceId, port: toPort };
      const at = pdPlacement(dstObj);
      if (srcSnake.kind === 'sum') {
        for (const [key, list] of buses) if (key.startsWith(`${srcSnake.name}#`)) for (const source of list) add(source, target, at);
        continue;
      }
      receives.push({ name: `${srcSnake.name}#${conn.srcOut}`, dst: target, at });
      continue;
    }
    if (dstBus?.dir === 'send' && dstBus.name) {
      const fromPort = src && resolvePdPort(src, 'out', conn.srcOut);
      if (!fromPort) { if (src) dropGap(srcObj, dstObj, conn, { side: 'out' }); else dropped.busSource += 1; continue; }
      const list = buses.get(dstBus.name) ?? [];
      list.push({ instance: src.instanceId, port: fromPort });
      buses.set(dstBus.name, list);
      continue;
    }
    if (srcBus?.dir === 'recv' && srcBus.name) {
      if (!dst) { dropped.busTarget += 1; continue; }
      const toPort = resolvePdPort(dst, 'in', conn.dstIn);
      if (!toPort) { dropGap(srcObj, dstObj, conn, { side: 'in' }); continue; }
      receives.push({ name: srcBus.name, dst: { instance: dst.instanceId, port: toPort }, at: pdPlacement(dstObj) });
      continue;
    }
    if (srcBus || dstBus) { dropped.controlBus += 1; continue; }
    if (!src || !dst) { dropped.unmapped += 1; continue; }
    const fromPort = resolvePdPort(src, 'out', conn.srcOut);
    const toPort = resolvePdPort(dst, 'in', conn.dstIn);
    if (!fromPort || !toPort) {
      // El lado que falla y su causa salen juntos: `port` pide tocar PD_PORTS, el resto no.
      dropGap(srcObj, dstObj, conn, { outPort: fromPort, inPort: toPort });
      continue;
    }
    add({ instance: src.instanceId, port: fromPort }, { instance: dst.instanceId, port: toPort }, pdPlacement(dstObj));
  }
  for (const recv of receives) for (const source of buses.get(recv.name) ?? []) add(source, recv.dst, recv.at);

  const cables = [];
  const auxiliaryModules = [];
  let mixerSeq = 0;
  const emit = (from, to) => {
    if (specsById) {
      const reason = cableIssue({ from, to }, modulesById, specsById);
      if (reason) { warnings.push(`cable Pd sin equivalente: ${reason}`); dropped.port += 1; return; }
    }
    cables.push({ id: `c${String(cables.length + 1).padStart(2, '0')}`, from: copy(from), to: copy(to) });
  };
  const newMixer = (where, order) => {
    const instanceId = `pd_mixer_${++mixerSeq}`;
    auxiliaryModules.push({
      instanceId, moduleId: 'mixer', row: where.row, hpPos: where.hpPos + 1 + order,
      params: { gain_1: 1, gain_2: 1, gain_3: 1, gain_4: 1, master: 1 },
    });
    modulesById.set(instanceId, { instanceId, moduleId: 'mixer' });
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

  const busLinks = receives.reduce((n, recv) => n + (buses.get(recv.name)?.length ?? 0), 0) + snakeLinks;
  return { cables, auxiliaryModules, warnings, busLinks, dropped, droppedPorts };
}
