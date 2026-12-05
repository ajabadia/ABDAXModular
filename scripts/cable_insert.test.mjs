// Auto-insercion de modulo sobre cable: puertos compatibles, plan de recableado y hit-test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cablePoints, findInsertablePorts, nearestCable, planCableInsert } from '../WebUI/src/preview/cableInsert.mjs';
import { computeCablePath } from '../WebUI/src/rack-kit/cables/cableRenderer.mjs';

const VCF = {
  id: 'vcf',
  ports: [
    { id: 'in', direction: 'in', type: 'audio' },
    { id: 'cutoff_cv', direction: 'in', type: 'cv' },
    { id: 'out', direction: 'out', type: 'audio' },
  ],
};
const VCA = {
  id: 'vca',
  ports: [
    { id: 'cv', direction: 'in', type: 'cv' },
    { id: 'in_l', direction: 'in', type: 'audio' },
    { id: 'in_r', direction: 'in', type: 'audio' },
    { id: 'out_l', direction: 'out', type: 'audio' },
    { id: 'out_r', direction: 'out', type: 'audio' },
  ],
};
const ONLY_IN = { id: 'meter', ports: [{ id: 'in', direction: 'in', type: 'audio' }] };
const CABLE = { id: 'vco.out->mix.in', fromId: 'vco.out', toId: 'mix.in', color: null, normalled: false };

test('findInsertablePorts toma el primer par entrada/salida del mismo tipo', () => {
  assert.deepEqual(findInsertablePorts(VCF, 'audio'), { input: 'in', output: 'out' });
  assert.deepEqual(findInsertablePorts(VCA, 'audio'), { input: 'in_l', output: 'out_l' }, 'los primeros, no los ultimos');
});

test('findInsertablePorts distingue audio de cv', () => {
  assert.equal(findInsertablePorts(VCF, 'cv'), null, 'tiene entrada cv pero no salida cv');
  assert.equal(findInsertablePorts({ id: 'x', ports: [{ id: 'a', direction: 'in', type: 'cv' }, { id: 'b', direction: 'out', type: 'gate' }] }, 'cv'), null);
  assert.deepEqual(findInsertablePorts({ id: 'y', ports: [{ id: 'a', direction: 'in', type: 'cv' }, { id: 'b', direction: 'out', type: 'cv' }] }, 'cv'), { input: 'a', output: 'b' });
});

test('findInsertablePorts sin salida, sin puertos o sin spec devuelve null', () => {
  assert.equal(findInsertablePorts(ONLY_IN, 'audio'), null);
  assert.equal(findInsertablePorts({ id: 'z', ports: [] }, 'audio'), null);
  assert.equal(findInsertablePorts({ id: 'z' }, 'audio'), null);
  assert.equal(findInsertablePorts(null, 'audio'), null);
});

test('planCableInsert propone A -> nuevo.in y nuevo.out -> B', () => {
  const plan = planCableInsert({ cable: CABLE, instanceId: 'vcf_2', spec: VCF, signalType: 'audio' });
  assert.deepEqual(plan, {
    inputId: 'in',
    outputId: 'out',
    links: [
      { fromId: 'vco.out', toId: 'vcf_2.in' },
      { fromId: 'vcf_2.out', toId: 'mix.in' },
    ],
  });
});

test('planCableInsert rechaza cables normalled, incompletos o modulos incompatibles', () => {
  assert.equal(planCableInsert({ cable: { ...CABLE, normalled: true }, instanceId: 'vcf_2', spec: VCF, signalType: 'audio' }), null);
  assert.equal(planCableInsert({ cable: { id: 'solo-from', fromId: 'vco.out' }, instanceId: 'vcf_2', spec: VCF, signalType: 'audio' }), null);
  assert.equal(planCableInsert({ cable: CABLE, instanceId: '', spec: VCF, signalType: 'audio' }), null);
  assert.equal(planCableInsert({ cable: CABLE, instanceId: 'lfo_1', spec: ONLY_IN, signalType: 'audio' }), null);
  assert.equal(planCableInsert({ cable: CABLE, instanceId: 'vco_9', spec: VCF, signalType: 'cv' }), null, 'sin salida cv');
  assert.equal(planCableInsert({}), null);
});

// Curva colgante de `cableRenderer.mjs`: P1/P2 a media X y caida `max(24, sag * 0.65)` desde su
// extremo. Cable horizontal de 96 px (8 tramos) para que el indice 4 sea exactamente t = 0.5.
const CABLE_HORIZONTAL = { fromPos: { x: 0, y: 0 }, toPos: { x: 96, y: 0 }, sag: 0 };
const CABLE_HUNDIDO = { ...CABLE_HORIZONTAL, sag: 100 };

test('cablePoints ancla los extremos al fromPos/toPos del cable', () => {
  const points = cablePoints(CABLE_HORIZONTAL);
  assert.deepEqual(points[0], CABLE_HORIZONTAL.fromPos);
  assert.deepEqual(points[points.length - 1], CABLE_HORIZONTAL.toPos);
});

// B(0.5) = (P0 + 3*P1 + 3*P2 + P3) / 8; con la misma caida en P1/P2 el centro baja 0.75 * drop.
test('cablePoints cuelga del centro con caida max(24, sag * 0.65)', () => {
  assert.equal(cablePoints(CABLE_HORIZONTAL)[4].y, 18, 'caida minima de 24 px (0.75 * 24)');
  assert.equal(cablePoints(CABLE_HUNDIDO)[4].y, 48.75, 'sag 100 -> caida 65 px (0.75 * 65)');
  assert.equal(cablePoints(CABLE_HORIZONTAL)[4].x, 48, 'P1/P2 a media X: el centro no se desplaza');
});

const CUBIC_NUMBER = /-?\d+(?:\.\d+)?/g;

/** Anclajes del `d` de `computeCablePath`: `M P0 C P1, P2, P3`. */
const cubicOf = (d) => {
  const n = d.match(CUBIC_NUMBER).map(Number);
  return [{ x: n[0], y: n[1] }, { x: n[2], y: n[3] }, { x: n[4], y: n[5] }, { x: n[6], y: n[7] }];
};

const cubicAt = ([p0, c1, c2, p1], t) => {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
};

/** Mayor desvio, en px, entre los puntos muestreados y la curva que dibuja ABDShared. */
const maxDeviation = (d, points) => {
  const cubic = cubicOf(d);
  const steps = points.length - 1;
  return Math.max(...points.map((p, i) => {
    const q = cubicAt(cubic, i / steps);
    return Math.hypot(p.x - q.x, p.y - q.y);
  }));
};

// Si ABDShared cambia la caida o la media X del cable, cablePoints se desviaria en silencio.
test('cablePoints sigue la curva del cableRenderer de ABDShared', () => {
  const fromPos = { x: 10, y: 6 };
  for (const [toPos, sag] of [[{ x: 106, y: 30 }, 0], [{ x: 10, y: 90 }, 0], [{ x: 106, y: 30 }, 100], [{ x: 130, y: 6 }, 40]]) {
    const d = computeCablePath(fromPos.x, fromPos.y, toPos.x, toPos.y, sag);
    assert.ok(maxDeviation(d, cablePoints({ fromPos, toPos, sag })) < 0.1, `sag ${sag}: ${d}`);
  }
});

test('cablePoints reparte las muestras por longitud y las acota a 4..24 tramos', () => {
  assert.equal(cablePoints(CABLE_HORIZONTAL).length, 9, '96 px -> 8 tramos');
  assert.equal(cablePoints({ ...CABLE_HORIZONTAL, toPos: { x: 2, y: 0 } }).length, 5, 'cables cortos: minimo 4 tramos');
  assert.equal(cablePoints({ ...CABLE_HORIZONTAL, toPos: { x: 4000, y: 0 } }).length, 25, 'cables largos: maximo 24 tramos');
});

test('nearestCable elige el cable dentro del umbral y el mas cercano', () => {
  const candidates = [
    { id: 'lejano', points: [{ x: 100, y: 100 }] },
    { id: 'cerca', points: [{ x: 40, y: 40 }, { x: 46, y: 44 }] },
  ];
  assert.equal(nearestCable(candidates, { x: 47, y: 45 }), 'cerca');
  assert.equal(nearestCable(candidates, { x: 200, y: 200 }), null, 'fuera de umbral');
  assert.equal(nearestCable([], { x: 0, y: 0 }), null);
  assert.equal(nearestCable([{ id: 'vacio' }], { x: 0, y: 0 }), null);
});

test('nearestCable respeta maxDistance y desempata por distancia', () => {
  const a = { id: 'a', points: [{ x: 0, y: 0 }] };
  const b = { id: 'b', points: [{ x: 0, y: 6 }] };
  assert.equal(nearestCable([a, b], { x: 0, y: 5 }, 4), 'b', 'solo b entra en el radio');
  assert.equal(nearestCable([a, b], { x: 0, y: 2.5 }, 20), 'a', 'a gana por 0.5 px');
});
