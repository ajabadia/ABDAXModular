/* Auto-insercion de un modulo sobre un cable existente: puertos compatibles, plan de recableado y
   cable candidato bajo el puntero. La distancia se mide sobre el bezier colgante que ya expone
   `manager.rendered` (fromPos/toPos/sag): unos px de tolerancia sin `getPointAtLength` por
   cada pointermove, que obligaba al navegador a medir todos los `<path>` del rack. */

const MAX_PICK_DISTANCE = 14;
const MAX_SAMPLES = 24;

const sameSignal = (port, signalType) => Boolean(port) && port.type === signalType;

/** Primer puerto de entrada y primer puerto de salida del mismo tipo que la senal del cable. */
export const findInsertablePorts = (spec, signalType) => {
  const ports = Array.isArray(spec?.ports) ? spec.ports : [];
  const input = ports.find((p) => p?.direction === 'in' && sameSignal(p, signalType));
  const output = ports.find((p) => p?.direction === 'out' && sameSignal(p, signalType));
  return input && output ? { input: input.id, output: output.id } : null;
};

/** Recableado `A -> nuevo.in` + `nuevo.out -> B`, o `null` si el modulo no sirve para esa senal. */
export const planCableInsert = ({ cable, instanceId, spec, signalType } = {}) => {
  if (!cable?.fromId || !cable?.toId || cable.normalled || !instanceId) return null;
  const ports = findInsertablePorts(spec, signalType);
  if (!ports) return null;
  return {
    inputId: ports.input,
    outputId: ports.output,
    links: [
      { fromId: cable.fromId, toId: `${instanceId}.${ports.input}` },
      { fromId: `${instanceId}.${ports.output}`, toId: cable.toId },
    ],
  };
};

/** Cable mas cercano al puntero a partir de polilineas ya muestreadas. */
export const nearestCable = (candidates = [], point, maxDistance = MAX_PICK_DISTANCE) => {
  let best = null;
  for (const candidate of candidates) {
    for (const p of candidate?.points ?? []) {
      const distance = Math.hypot(p.x - point.x, p.y - point.y);
      if (distance <= maxDistance && (!best || distance < best.distance)) best = { id: candidate.id, distance };
    }
  }
  return best?.id ?? null;
};

/** Puntos del bezier colgante `fromPos -> toPos` con la caida `sag` que dibuja cableRenderer:
    P1/P2 a media altura mas `max(24, sag * 0.65)`. Solo aritmetica, sin tocar el DOM. */
export const cablePoints = ({ fromPos, toPos, sag }, maxSamples = MAX_SAMPLES) => {
  const drop = Math.max(24, Number(sag) * 0.65);
  const midX = (fromPos.x + toPos.x) / 2;
  const c1 = { x: (fromPos.x + midX) / 2, y: fromPos.y + drop };
  const c2 = { x: (toPos.x + midX) / 2, y: toPos.y + drop };
  const span = Math.hypot(toPos.x - fromPos.x, toPos.y - fromPos.y);
  const steps = Math.min(maxSamples, Math.max(4, Math.ceil(span / 12)));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    points.push({
      x: a * fromPos.x + b * c1.x + c * c2.x + d * toPos.x,
      y: a * fromPos.y + b * c1.y + c * c2.y + d * toPos.y,
    });
  }
  return points;
};

/** Cables ya renderizados con sus puntos en px del rack (sin leer la geometria del svg). */
export const sampleRenderedCables = (manager) => (manager?.rendered ?? []).map((entry) => {
  const id = entry?.path?.getAttribute?.('data-cable-id');
  if (!id || !entry.fromPos || !entry.toPos) return null;
  return { id, points: cablePoints(entry) };
}).filter(Boolean);

export const pickCableUnderPointer = (manager, rackWrap, clientX, clientY) => {
  if (!rackWrap?.getBoundingClientRect) return null;
  const rect = rackWrap.getBoundingClientRect();
  return nearestCable(sampleRenderedCables(manager), { x: clientX - rect.left, y: clientY - rect.top });
};
